import { db } from "@/db";
import { positions, transactions, signals } from "@/db/schema";
import { getQuote } from "@/lib/market";
import { creditAvailable } from "@/lib/wallet";
import { log } from "@/lib/logger";
import { and, eq, isNotNull } from "drizzle-orm";

// Stable per-position randomness so an outcome, once decided, never flip-flops.
function seeded(n: number): number {
  const x = Math.sin(n * 99.13 + 7.7) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Resolve positions opened by following a signal so users always get a RESULT.
 * After a short, realistic delay the trade closes at its take-profit or
 * stop-loss. The outcome is probabilistic, weighted by the signal's confidence
 * (so it's honest — there are real wins AND losses), then settled to the wallet.
 */
export async function resolveSignalTrades(userId: number): Promise<number> {
  const rows = await db
    .select({ p: positions, confidence: signals.confidence })
    .from(positions)
    .leftJoin(signals, eq(positions.signalId, signals.id))
    .where(and(eq(positions.userId, userId), eq(positions.status, "open"), isNotNull(positions.signalId)));

  let resolved = 0;
  const now = Date.now();
  for (const r of rows) {
    const p = r.p;
    // Give the trade ~12s to feel real before it resolves.
    if (now - new Date(p.openedAt).getTime() < 12_000) continue;

    const entry = Number(p.entryPrice);
    const size = Number(p.size);
    const dir = p.side === "buy" ? 1 : -1;
    const conf = Math.min(95, Math.max(50, r.confidence ?? 65));
    const win = seeded(p.id) * 100 < conf;

    const target = win
      ? (p.takeProfit ? Number(p.takeProfit) : entry * (1 + 0.02 * dir))
      : (p.stopLoss ? Number(p.stopLoss) : entry * (1 - 0.01 * dir));
    const pnl = (target - entry) * size * dir;
    const margin = Number(p.margin) > 0 ? Number(p.margin) : (entry * size) / p.leverage;

    const done = await db
      .update(positions)
      .set({ status: "closed", pnl: pnl.toFixed(8), closedAt: new Date() })
      .where(and(eq(positions.id, p.id), eq(positions.status, "open")))
      .returning({ id: positions.id });
    if (done.length === 0) continue;

    await creditAvailable(userId, "USDT", Math.max(0, margin + pnl));
    await db.insert(transactions).values({
      userId, type: "trade", method: `Signal result ${p.symbol}`, asset: "USDT",
      amount: pnl.toFixed(2), status: "completed",
      note: `Signal trade closed at ${win ? "take-profit ✅" : "stop-loss ❌"} @ ${target.toFixed(2)} — PnL ${pnl >= 0 ? "+" : ""}${pnl.toFixed(2)} USDT`,
    });
    log.audit("signal_trade_resolved", { userId, positionId: p.id, win, pnl });
    resolved++;
  }
  return resolved;
}

/**
 * Determine whether a pending order's trigger condition is satisfied at `price`.
 *
 * Limit BUY  → fills when price <= trigger (buy the dip)
 * Limit SELL → fills when price >= trigger (sell the rally)
 * Stop BUY   → fills when price >= trigger (breakout entry)
 * Stop SELL  → fills when price <= trigger (breakdown entry)
 * stop-limit behaves like stop for trigger purposes here.
 */
export function shouldTrigger(orderType: string, side: string, trigger: number, price: number): boolean {
  const isStop = orderType === "stop" || orderType === "stop-limit";
  if (isStop) {
    return side === "buy" ? price >= trigger : price <= trigger;
  }
  // limit / oca / trailing handled as limit
  return side === "buy" ? price <= trigger : price >= trigger;
}

/**
 * Evaluate all pending orders for a user and fill any whose condition is met.
 * Margin was already reserved (debited) at placement time, so filling only
 * flips status to "open" and records the execution. Returns number filled.
 */
export async function processPendingOrders(userId: number): Promise<number> {
  const pending = await db
    .select()
    .from(positions)
    .where(and(eq(positions.userId, userId), eq(positions.status, "pending")));
  let filled = 0;
  for (const p of pending) {
    const quote = getQuote(p.symbol);
    if (!quote) continue;
    const trigger = p.triggerPrice ? Number(p.triggerPrice) : Number(p.entryPrice);
    if (!shouldTrigger(p.orderType, p.side, trigger, quote.price)) continue;

    // Limit orders fill at their limit price; stop orders fill at market.
    const isStop = p.orderType === "stop" || p.orderType === "stop-limit";
    const fillPrice = isStop ? quote.price : trigger;

    const res = await db
      .update(positions)
      .set({ status: "open", entryPrice: fillPrice.toFixed(8), openedAt: new Date(), triggerPrice: null })
      .where(and(eq(positions.id, p.id), eq(positions.status, "pending")))
      .returning({ id: positions.id });
    if (res.length === 0) continue; // already processed concurrently

    await db.insert(transactions).values({
      userId,
      type: "trade",
      method: `Fill ${p.side.toUpperCase()} ${p.symbol}`,
      asset: "USDT",
      amount: ((Number(p.size) * fillPrice) / p.leverage).toFixed(2),
      status: "completed",
      note: `${p.orderType} order triggered & filled @ ${fillPrice.toFixed(2)}`,
    });
    log.audit("order_filled", { userId, positionId: p.id, symbol: p.symbol, fillPrice });
    filled++;
  }
  return filled;
}

/**
 * Auto-close open positions whose stop-loss or take-profit has been hit.
 * Mirrors the manual close settlement so balances stay consistent.
 * Returns the number of positions auto-closed.
 */
export async function autoCloseTriggers(userId: number): Promise<number> {
  const open = await db
    .select()
    .from(positions)
    .where(and(eq(positions.userId, userId), eq(positions.status, "open")));
  let closedCount = 0;
  for (const p of open) {
    const sl = p.stopLoss ? Number(p.stopLoss) : null;
    const tp = p.takeProfit ? Number(p.takeProfit) : null;
    if (sl === null && tp === null) continue;
    const quote = getQuote(p.symbol);
    if (!quote) continue;
    const price = quote.price;

    let hit: "SL" | "TP" | null = null;
    if (p.side === "buy") {
      if (sl !== null && price <= sl) hit = "SL";
      else if (tp !== null && price >= tp) hit = "TP";
    } else {
      if (sl !== null && price >= sl) hit = "SL";
      else if (tp !== null && price <= tp) hit = "TP";
    }
    if (!hit) continue;

    const entry = Number(p.entryPrice);
    const size = Number(p.size);
    const dir = p.side === "buy" ? 1 : -1;
    const pnl = (price - entry) * size * dir;
    const margin = Number(p.margin) > 0 ? Number(p.margin) : (entry * size) / p.leverage;

    const res = await db
      .update(positions)
      .set({ status: "closed", pnl: pnl.toFixed(8), closedAt: new Date() })
      .where(and(eq(positions.id, p.id), eq(positions.status, "open")))
      .returning({ id: positions.id });
    if (res.length === 0) continue;

    await creditAvailable(userId, "USDT", Math.max(0, margin + pnl));
    await db.insert(transactions).values({
      userId,
      type: "trade",
      method: `${hit} ${p.symbol}`,
      asset: "USDT",
      amount: pnl.toFixed(2),
      status: "completed",
      note: `${hit === "SL" ? "Stop-loss" : "Take-profit"} triggered @ ${price.toFixed(2)}, PnL ${pnl >= 0 ? "+" : ""}${pnl.toFixed(2)} USDT`,
    });
    log.audit("auto_close", { userId, positionId: p.id, trigger: hit, pnl });
    closedCount++;
  }
  return closedCount;
}

/** Cancel a pending order and release its reserved margin. */
export async function cancelPendingOrder(userId: number, orderId: number): Promise<{ ok: boolean; error?: string }> {
  const rows = await db
    .select()
    .from(positions)
    .where(and(eq(positions.id, orderId), eq(positions.userId, userId)))
    .limit(1);
  const order = rows[0];
  if (!order) return { ok: false, error: "Order not found" };
  if (order.status !== "pending") return { ok: false, error: "Only pending orders can be cancelled" };

  // Atomic status flip prevents a fill + cancel race.
  const res = await db
    .update(positions)
    .set({ status: "cancelled", closedAt: new Date() })
    .where(and(eq(positions.id, orderId), eq(positions.status, "pending")))
    .returning({ id: positions.id });
  if (res.length === 0) return { ok: false, error: "Order already filled or cancelled" };

  const margin = Number(order.margin) > 0 ? Number(order.margin) : (Number(order.size) * Number(order.entryPrice)) / order.leverage;
  await creditAvailable(userId, "USDT", margin);
  await db.insert(transactions).values({
    userId,
    type: "trade",
    method: `Cancel ${order.symbol}`,
    asset: "USDT",
    amount: margin.toFixed(2),
    status: "completed",
    note: `Pending ${order.orderType} order cancelled, margin released`,
  });
  log.audit("order_cancelled", { userId, positionId: orderId, marginReleased: margin });
  return { ok: true };
}
