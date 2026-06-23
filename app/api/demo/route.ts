import { db } from "@/db";
import { demoTrades, users } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { getQuote } from "@/lib/market";
import { enforce } from "@/lib/rate-limit";
import { parseJson, num, oneOf, intId, str, ValidationError } from "@/lib/validate";
import { log } from "@/lib/logger";
import { and, eq, sql } from "drizzle-orm";

const START_BALANCE = 10000;

// Practice trading — settles against users.demoBalance only. No real funds.
export async function POST(req: Request) {
  const limited = enforce(req, "demo", 40, 60_000);
  if (limited) return limited;
  try {
    const user = await requireUser();
    const body = await parseJson(req);
    const action = oneOf(body.action ?? "open", "Action", ["open", "close", "reset"] as const);

    // --- Reset virtual balance & clear practice trades ---
    if (action === "reset") {
      await db.delete(demoTrades).where(eq(demoTrades.userId, user.id));
      await db.update(users).set({ demoBalance: String(START_BALANCE) }).where(eq(users.id, user.id));
      return Response.json({ ok: true, demoBalance: START_BALANCE });
    }

    // --- Close a practice trade ---
    if (action === "close") {
      const id = intId(body.id, "Trade");
      const rows = await db.select().from(demoTrades).where(and(eq(demoTrades.id, id), eq(demoTrades.userId, user.id))).limit(1);
      const t = rows[0];
      if (!t || t.status !== "open") return Response.json({ error: "Trade not found" }, { status: 404 });
      const q = getQuote(t.symbol);
      const price = q?.price ?? Number(t.entryPrice);
      const dir = t.side === "buy" ? 1 : -1;
      const pnl = (price - Number(t.entryPrice)) * Number(t.size) * dir;
      await db.update(demoTrades).set({ status: "closed", pnl: pnl.toFixed(2), closedAt: new Date() }).where(eq(demoTrades.id, id));
      // Return margin +/- pnl to the virtual balance.
      await db.update(users).set({ demoBalance: sql`${users.demoBalance} + ${(Number(t.margin) + pnl).toFixed(2)}` }).where(eq(users.id, user.id));
      return Response.json({ ok: true, pnl });
    }

    // --- Open a practice trade ---
    const symbol = str(body.symbol, "Symbol", { max: 30 });
    const side = oneOf(body.side, "Side", ["buy", "sell"] as const);
    const size = num(body.size, "Size", { min: 0.00000001, max: 1e9 });
    const leverage = Math.round(num(body.leverage ?? 10, "Leverage", { min: 1, max: 125 }));
    const stopLoss = body.stopLoss ? num(body.stopLoss, "Stop loss", { min: 0, max: 1e12 }) : null;
    const takeProfit = body.takeProfit ? num(body.takeProfit, "Take profit", { min: 0, max: 1e12 }) : null;

    const quote = getQuote(symbol);
    if (!quote) return Response.json({ error: "Market unavailable" }, { status: 400 });
    const margin = (size * quote.price) / leverage;
    if (margin <= 0) throw new ValidationError("Invalid order size");

    const fresh = await db.select().from(users).where(eq(users.id, user.id)).limit(1);
    const bal = Number(fresh[0]?.demoBalance ?? 0);
    if (bal < margin) return Response.json({ error: "Insufficient practice balance. Reset your demo to refill." }, { status: 400 });

    await db.update(users).set({ demoBalance: (bal - margin).toFixed(2) }).where(eq(users.id, user.id));
    const [t] = await db.insert(demoTrades).values({
      userId: user.id, symbol, side, size: size.toFixed(8), entryPrice: quote.price.toFixed(8),
      leverage, margin: margin.toFixed(2),
      stopLoss: stopLoss ? stopLoss.toFixed(8) : null, takeProfit: takeProfit ? takeProfit.toFixed(8) : null,
      status: "open",
    }).returning();
    log.audit("demo_trade_opened", { userId: user.id, tradeId: t.id, symbol, side });
    return Response.json({ ok: true, trade: t });
  } catch (e) {
    if (e instanceof ValidationError) return Response.json({ error: e.message }, { status: e.status });
    if (e instanceof Error && e.message === "UNAUTHORIZED") return Response.json({ error: "Unauthorized" }, { status: 401 });
    log.error("demo_error", e);
    return Response.json({ error: "Practice trade failed" }, { status: 500 });
  }
}
