import { db } from "@/db";
import { wallets } from "@/db/schema";
import { and, eq, gte, sql } from "drizzle-orm";

export async function getOrCreateWallet(userId: number, asset: string) {
  const rows = await db
    .select()
    .from(wallets)
    .where(and(eq(wallets.userId, userId), eq(wallets.asset, asset)))
    .limit(1);
  if (rows.length > 0) return rows[0];
  // ON CONFLICT guards against a race creating duplicate (userId, asset) rows.
  await db
    .insert(wallets)
    .values({ userId, asset, available: "0", pending: "0", locked: "0" })
    .onConflictDoNothing();
  const again = await db
    .select()
    .from(wallets)
    .where(and(eq(wallets.userId, userId), eq(wallets.asset, asset)))
    .limit(1);
  return again[0];
}

export async function getWallets(userId: number) {
  return db.select().from(wallets).where(eq(wallets.userId, userId));
}

/**
 * Atomically debit available balance. The conditional WHERE clause ensures
 * the balance can never go negative even under concurrent requests
 * (prevents double-spend / race conditions). Returns true on success.
 */
export async function debitAvailable(userId: number, asset: string, amount: number): Promise<boolean> {
  await getOrCreateWallet(userId, asset);
  const amt = amount.toFixed(8);
  const res = await db
    .update(wallets)
    .set({ available: sql`${wallets.available} - ${amt}` })
    .where(and(eq(wallets.userId, userId), eq(wallets.asset, asset), gte(wallets.available, amt)))
    .returning({ id: wallets.id });
  return res.length > 0;
}

/** Atomically credit available balance. */
export async function creditAvailable(userId: number, asset: string, amount: number): Promise<void> {
  await getOrCreateWallet(userId, asset);
  const amt = amount.toFixed(8);
  await db
    .update(wallets)
    .set({ available: sql`${wallets.available} + ${amt}` })
    .where(and(eq(wallets.userId, userId), eq(wallets.asset, asset)));
}

/** Net adjustment (positive credit / negative debit). Non-conditional — use for trusted internal credits only. */
export async function adjustAvailable(userId: number, asset: string, delta: number): Promise<void> {
  if (delta >= 0) return creditAvailable(userId, asset, delta);
  // For debits prefer debitAvailable; this fallback floors at zero is avoided — use atomic debit.
  await debitAvailable(userId, asset, -delta);
}

export async function totalUsdBalance(userId: number, prices: Record<string, number>) {
  const ws = await getWallets(userId);
  let total = 0;
  for (const w of ws) {
    const px = w.asset === "USDT" || w.asset === "USD" ? 1 : prices[w.asset] ?? 0;
    total += (Number(w.available) + Number(w.pending) + Number(w.locked)) * px;
  }
  return total;
}
