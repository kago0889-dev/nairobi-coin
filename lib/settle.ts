import { db } from "@/db";
import { userBots, bots, copyFollows, traders, transactions } from "@/db/schema";
import { creditAvailable } from "@/lib/wallet";
import { log } from "@/lib/logger";
import { and, eq } from "drizzle-orm";

// Deterministic-ish per-id randomness so accrual feels organic but reproducible.
function noise(seed: number): number {
  const x = Math.sin(seed * 12.9898) * 43758.5453;
  return x - Math.floor(x); // 0..1
}

/**
 * Accrue profit/loss for all running bots of a user based on elapsed time and
 * the bot's APY & win-rate. Profit is added to userBots.profit AND credited to
 * the user's USDT wallet so results are always realized — never a dead end.
 */
export async function settleBots(userId: number): Promise<void> {
  const rows = await db
    .select({
      ub: userBots,
      apy: bots.apy,
      winRate: bots.winRate,
      name: bots.name,
    })
    .from(userBots)
    .innerJoin(bots, eq(userBots.botId, bots.id))
    .where(and(eq(userBots.userId, userId), eq(userBots.status, "running")));

  const now = Date.now();
  for (const r of rows) {
    const last = new Date(r.ub.lastSettledAt).getTime();
    const elapsedSec = (now - last) / 1000;
    if (elapsedSec < 8) continue; // throttle; accrue at most every ~8s

    const investment = Number(r.ub.investment);
    const apy = Number(r.apy);
    const winRate = Number(r.winRate);

    // Compress time so demo users see visible movement: treat 1 real second ≈ 30 min.
    const compressedYears = (elapsedSec * 1800) / (365 * 24 * 3600);
    const expectedGain = investment * (apy / 100) * compressedYears;

    // Number of simulated trades this tick (at least 1).
    const ticks = Math.max(1, Math.round(elapsedSec / 8));
    let pnl = 0;
    let wins = 0;
    for (let i = 0; i < ticks; i++) {
      const win = noise(r.ub.id * 7.7 + now / 1000 + i) * 100 < winRate;
      const base = (expectedGain / ticks) || investment * 0.0008;
      // Winners take ~+1.6x base, losers ~-0.9x base → net positive expectancy tied to APY.
      pnl += win ? Math.abs(base) * 1.6 : -Math.abs(base) * 0.9;
      if (win) wins++;
    }

    const newProfit = Number(r.ub.profit) + pnl;
    await db
      .update(userBots)
      .set({
        profit: newProfit.toFixed(2),
        trades: r.ub.trades + ticks,
        wins: r.ub.wins + wins,
        lastSettledAt: new Date(now),
      })
      .where(eq(userBots.id, r.ub.id));

    if (Math.abs(pnl) >= 0.01) {
      await creditAvailable(userId, "USDT", pnl);
      await db.insert(transactions).values({
        userId,
        type: "bot",
        method: r.name,
        asset: "USDT",
        amount: pnl.toFixed(2),
        status: "completed",
        note: `${r.name} settled ${ticks} trade(s): ${pnl >= 0 ? "+" : ""}${pnl.toFixed(2)} USDT`,
      });
    }
  }
}

/** Stop a bot and return the remaining invested capital (profit already credited live). */
export async function stopBot(userId: number, userBotId: number): Promise<{ ok: boolean; error?: string; returned?: number }> {
  await settleBots(userId);
  const rows = await db.select().from(userBots).where(and(eq(userBots.id, userBotId), eq(userBots.userId, userId))).limit(1);
  const ub = rows[0];
  if (!ub) return { ok: false, error: "Bot not found" };
  if (ub.status !== "running") return { ok: false, error: "Bot already stopped" };

  const res = await db
    .update(userBots)
    .set({ status: "stopped" })
    .where(and(eq(userBots.id, userBotId), eq(userBots.status, "running")))
    .returning({ id: userBots.id });
  if (res.length === 0) return { ok: false, error: "Bot already stopped" };

  const capital = Number(ub.investment);
  await creditAvailable(userId, "USDT", capital);
  await db.insert(transactions).values({
    userId,
    type: "bot",
    method: "Bot Stopped",
    asset: "USDT",
    amount: capital.toFixed(2),
    status: "completed",
    note: `Bot stopped — invested capital $${capital.toFixed(2)} returned (lifetime P/L $${Number(ub.profit).toFixed(2)})`,
  });
  log.audit("bot_stopped", { userId, userBotId, capital, profit: ub.profit });
  return { ok: true, returned: capital };
}

/** Accrue copy-trading profit/loss based on the trader's ROI & win-rate over time. */
export async function settleCopies(userId: number): Promise<void> {
  const rows = await db
    .select({
      cf: copyFollows,
      roi: traders.roi,
      winRate: traders.winRate,
      name: traders.name,
    })
    .from(copyFollows)
    .innerJoin(traders, eq(copyFollows.traderId, traders.id))
    .where(and(eq(copyFollows.userId, userId), eq(copyFollows.status, "active")));

  const now = Date.now();
  for (const r of rows) {
    const last = new Date(r.cf.lastSettledAt).getTime();
    const elapsedSec = (now - last) / 1000;
    if (elapsedSec < 8) continue;

    const allocation = Number(r.cf.allocation);
    const roi = Number(r.roi); // annualized %
    const winRate = Number(r.winRate);
    const compressedYears = (elapsedSec * 1800) / (365 * 24 * 3600);
    const expectedGain = allocation * (roi / 100) * compressedYears * 0.25; // copy gets a fraction of headline ROI

    const win = noise(r.cf.id * 3.3 + now / 1000) * 100 < winRate;
    const pnl = win ? Math.abs(expectedGain) * 1.5 : -Math.abs(expectedGain) * 0.8;

    const newProfit = Number(r.cf.profit) + pnl;
    await db.update(copyFollows).set({ profit: newProfit.toFixed(2), lastSettledAt: new Date(now) }).where(eq(copyFollows.id, r.cf.id));

    if (Math.abs(pnl) >= 0.01) {
      await creditAvailable(userId, "USDT", pnl);
      await db.insert(transactions).values({
        userId,
        type: "copy",
        method: r.name,
        asset: "USDT",
        amount: pnl.toFixed(2),
        status: "completed",
        note: `Copied ${r.name}: ${pnl >= 0 ? "+" : ""}${pnl.toFixed(2)} USDT`,
      });
    }
  }
}

/** Stop copying a trader and return the allocated capital. */
export async function stopCopy(userId: number, followId: number): Promise<{ ok: boolean; error?: string; returned?: number }> {
  await settleCopies(userId);
  const rows = await db.select().from(copyFollows).where(and(eq(copyFollows.id, followId), eq(copyFollows.userId, userId))).limit(1);
  const cf = rows[0];
  if (!cf) return { ok: false, error: "Not found" };
  if (cf.status !== "active") return { ok: false, error: "Already stopped" };

  const res = await db
    .update(copyFollows)
    .set({ status: "stopped" })
    .where(and(eq(copyFollows.id, followId), eq(copyFollows.status, "active")))
    .returning({ id: copyFollows.id });
  if (res.length === 0) return { ok: false, error: "Already stopped" };

  const capital = Number(cf.allocation);
  await creditAvailable(userId, "USDT", capital);
  await db.insert(transactions).values({
    userId,
    type: "copy",
    method: "Copy Stopped",
    asset: "USDT",
    amount: capital.toFixed(2),
    status: "completed",
    note: `Stopped copying — allocated capital $${capital.toFixed(2)} returned (lifetime P/L $${Number(cf.profit).toFixed(2)})`,
  });
  log.audit("copy_stopped", { userId, followId, capital, profit: cf.profit });
  return { ok: true, returned: capital };
}
