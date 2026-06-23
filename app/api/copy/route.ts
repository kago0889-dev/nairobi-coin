import { db } from "@/db";
import { traders, copyFollows } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { debitAvailable, creditAvailable } from "@/lib/wallet";
import { enforce } from "@/lib/rate-limit";
import { parseJson, intId, num, oneOf, ValidationError } from "@/lib/validate";
import { log } from "@/lib/logger";
import { stopCopy } from "@/lib/settle";
import { eq, sql } from "drizzle-orm";

export async function POST(req: Request) {
  const limited = enforce(req, "copy", 20, 60_000);
  if (limited) return limited;
  try {
    const user = await requireUser();
    const body = await parseJson(req);
    const action = oneOf(body.action, "Action", ["follow", "stop"] as const);

    if (action === "stop") {
      const followId = intId(body.followId, "Follow id");
      // Settle accrued P/L, return capital, then decrement follower count.
      const result = await stopCopy(user.id, followId);
      if (!result.ok) return Response.json({ error: result.error }, { status: 400 });
      const rows = await db.select().from(copyFollows).where(eq(copyFollows.id, followId)).limit(1);
      if (rows[0]) {
        await db.update(traders).set({ followers: sql`GREATEST(${traders.followers} - 1, 0)` }).where(eq(traders.id, rows[0].traderId));
      }
      return Response.json({ ok: true, returned: result.returned });
    }

    const traderId = intId(body.traderId, "Trader id");
    const amt = num(body.allocation, "Allocation", { min: 5, max: 100_000_000 });
    const rows = await db.select().from(traders).where(eq(traders.id, traderId)).limit(1);
    const trader = rows[0];
    if (!trader) return Response.json({ error: "Trader not found" }, { status: 404 });
    const minCopy = Number(trader.minCopy);
    if (amt < minCopy) {
      return Response.json({ error: `Minimum to copy ${trader.name} is $${minCopy.toFixed(2)}` }, { status: 400 });
    }

    const ok = await debitAvailable(user.id, "USDT", amt);
    if (!ok) return Response.json({ error: "Insufficient USDT balance" }, { status: 400 });

    try {
      await db.insert(copyFollows).values({
        userId: user.id,
        traderId: trader.id,
        allocation: amt.toFixed(2),
        status: "active",
      });
      await db.update(traders).set({ followers: sql`${traders.followers} + 1` }).where(eq(traders.id, trader.id));
      log.audit("copy_started", { userId: user.id, traderId, allocation: amt });
      return Response.json({ ok: true });
    } catch (inner) {
      await creditAvailable(user.id, "USDT", amt);
      throw inner;
    }
  } catch (e) {
    if (e instanceof ValidationError) return Response.json({ error: e.message }, { status: e.status });
    if (e instanceof Error && e.message === "UNAUTHORIZED") {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }
    log.error("copy_error", e);
    return Response.json({ error: "Copy action failed. Please try again." }, { status: 500 });
  }
}
