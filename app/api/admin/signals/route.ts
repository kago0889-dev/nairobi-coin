import { db } from "@/db";
import { signals } from "@/db/schema";
import { requireAdmin } from "@/lib/admin";
import { parseJson, intId, num, str, oneOf, ValidationError } from "@/lib/validate";
import { generateDailySignals } from "@/lib/autoSignals";
import { log } from "@/lib/logger";
import { eq } from "drizzle-orm";

// Create a new signal (admin publishes it to all users).
export async function POST(req: Request) {
  try {
    await requireAdmin();
    const body = await parseJson(req);
    const action = oneOf(body.action ?? "create", "Action", ["create", "close", "cancel", "auto"] as const);

    if (action === "auto") {
      const result = await generateDailySignals(true); // force a fresh batch now
      return Response.json({ ok: true, ...result });
    }

    if (action === "create") {
      const symbol = str(body.symbol, "Symbol", { max: 30 });
      const market = str(body.market ?? "Crypto", "Market", { max: 30 });
      const side = oneOf(body.side, "Action", ["buy", "sell", "hold"] as const);
      const confidence = Math.round(num(body.confidence ?? 70, "Confidence", { min: 1, max: 100 }));
      const entry = num(body.entry, "Entry", { min: 0.00000001, max: 1e12 });
      const stopLoss = num(body.stopLoss, "Stop loss", { min: 0.00000001, max: 1e12 });
      const takeProfit = num(body.takeProfit, "Take profit", { min: 0.00000001, max: 1e12 });
      const strategy = str(body.strategy ?? "", "Strategy", { required: false, max: 50 });
      const reasoning = str(body.reasoning, "Reasoning", { min: 5, max: 2000 });
      const tier = oneOf(body.tier ?? "free", "Tier", ["free", "premium"] as const);

      // Auto risk:reward (reward distance / risk distance).
      const risk = Math.abs(entry - stopLoss);
      const reward = Math.abs(takeProfit - entry);
      const rr = risk > 0 ? `1:${(reward / risk).toFixed(1)}` : "—";

      const [created] = await db.insert(signals).values({
        symbol, market, action: side, confidence,
        entry: entry.toFixed(8), stopLoss: stopLoss.toFixed(8), takeProfit: takeProfit.toFixed(8),
        riskReward: rr, strategy, reasoning, tier, status: "active", outcome: "pending",
      }).returning();
      log.audit("signal_created", { id: created.id, symbol, side });
      return Response.json({ ok: true, signal: created });
    }

    const id = intId(body.id, "Signal");
    if (action === "cancel") {
      await db.update(signals).set({ status: "cancelled", closedAt: new Date() }).where(eq(signals.id, id));
      return Response.json({ ok: true });
    }

    // close: record the outcome
    const outcome = oneOf(body.outcome, "Outcome", ["win", "loss", "breakeven"] as const);
    const rows = await db.select().from(signals).where(eq(signals.id, id)).limit(1);
    const s = rows[0];
    if (!s) return Response.json({ error: "Signal not found" }, { status: 404 });

    // Result % from entry → SL/TP depending on outcome & side.
    const entry = Number(s.entry);
    const tp = Number(s.takeProfit);
    const sl = Number(s.stopLoss);
    const dir = s.action === "buy" ? 1 : -1;
    let resultPct = 0;
    if (outcome === "win") resultPct = ((tp - entry) / entry) * 100 * dir;
    else if (outcome === "loss") resultPct = ((sl - entry) / entry) * 100 * dir;

    await db.update(signals).set({
      status: "closed", outcome, resultPct: resultPct.toFixed(2), closedAt: new Date(),
    }).where(eq(signals.id, id));
    log.audit("signal_closed", { id, outcome, resultPct });
    return Response.json({ ok: true });
  } catch (e) {
    if (e instanceof ValidationError) return Response.json({ error: e.message }, { status: e.status });
    if (e instanceof Error && e.message === "FORBIDDEN") return Response.json({ error: "Forbidden" }, { status: 403 });
    log.error("admin_signal_error", e);
    return Response.json({ error: "Action failed" }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    await requireAdmin();
    const { id } = await req.json();
    await db.delete(signals).where(eq(signals.id, Number(id)));
    return Response.json({ ok: true });
  } catch (e) {
    if (e instanceof Error && e.message === "FORBIDDEN") return Response.json({ error: "Forbidden" }, { status: 403 });
    return Response.json({ error: "Delete failed" }, { status: 500 });
  }
}
