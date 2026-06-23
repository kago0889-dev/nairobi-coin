import { createHash } from "crypto";
import { db } from "@/db";
import { payments, paymentAddresses, transactions } from "@/db/schema";
import { creditAvailable } from "@/lib/wallet";
import { log } from "@/lib/logger";
import { and, eq } from "drizzle-orm";

// ---- Supported assets / networks ----
export const CRYPTO_ASSETS = {
  BTC: { networks: ["Bitcoin"], requiredConfirmations: 2, decimals: 8, usd: 0 },
  ETH: { networks: ["Ethereum"], requiredConfirmations: 12, decimals: 8, usd: 0 },
  USDT: { networks: ["Ethereum (ERC20)", "Tron (TRC20)"], requiredConfirmations: 12, decimals: 6, usd: 1 },
  USDC: { networks: ["Ethereum (ERC20)"], requiredConfirmations: 12, decimals: 6, usd: 1 },
} as const;

export type CryptoAsset = keyof typeof CRYPTO_ASSETS;

export function isCryptoAsset(a: string): a is CryptoAsset {
  return a in CRYPTO_ASSETS;
}

// ---- Address validation (format-level, per network family) ----
export function isValidAddress(asset: string, network: string, address: string): boolean {
  const a = address.trim();
  if (!a) return false;
  if (asset === "BTC") {
    // legacy, p2sh, or bech32
    return /^(bc1[0-9a-z]{25,62}|[13][a-km-zA-HJ-NP-Z1-9]{25,34})$/.test(a);
  }
  if (network.includes("TRC20") || network.startsWith("Tron")) {
    return /^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(a);
  }
  // ETH / ERC20 / USDC / USDT-ERC20
  return /^0x[a-fA-F0-9]{40}$/.test(a);
}

// ---- Deterministic demo deposit address generation (unique per user+asset+network) ----
export async function getOrCreateDepositAddress(userId: number, asset: string, network: string): Promise<string> {
  const existing = await db
    .select()
    .from(paymentAddresses)
    .where(and(eq(paymentAddresses.userId, userId), eq(paymentAddresses.asset, asset), eq(paymentAddresses.network, network)))
    .limit(1);
  if (existing.length > 0) return existing[0].address;

  const seed = createHash("sha256").update(`${userId}:${asset}:${network}:ncfx`).digest("hex");
  let address: string;
  if (asset === "BTC") address = "bc1q" + seed.slice(0, 38);
  else if (network.includes("TRC20") || network.startsWith("Tron")) address = "T" + seed.slice(0, 33).replace(/[0ilo]/g, "a");
  else address = "0x" + seed.slice(0, 40);

  await db
    .insert(paymentAddresses)
    .values({ userId, asset, network, address })
    .onConflictDoNothing();
  const again = await db
    .select()
    .from(paymentAddresses)
    .where(and(eq(paymentAddresses.userId, userId), eq(paymentAddresses.asset, asset), eq(paymentAddresses.network, network)))
    .limit(1);
  return again[0]?.address ?? address;
}

/**
 * Idempotently credit a payment to the user's wallet.
 * Atomic conditional UPDATE: only flips a non-credited payment to "credited",
 * so concurrent/duplicate webhooks can never credit twice. Returns true if THIS
 * call performed the credit, false if it was already credited (no-op).
 */
export async function creditPaymentOnce(paymentId: number): Promise<boolean> {
  const rows = await db.select().from(payments).where(eq(payments.id, paymentId)).limit(1);
  const p = rows[0];
  if (!p) return false;
  if (p.status === "credited" || p.status === "completed") return false;

  // The WHERE guard ensures exactly one winner under concurrency.
  const won = await db
    .update(payments)
    .set({ status: "credited", verified: true, updatedAt: new Date() })
    .where(and(eq(payments.id, paymentId), eq(payments.status, p.status)))
    .returning({ id: payments.id });
  if (won.length === 0) return false; // someone else credited it first

  await creditAvailable(p.userId, p.asset, Number(p.amount));
  await db.insert(transactions).values({
    userId: p.userId,
    type: "deposit",
    method: `${p.provider}:${p.method}`,
    asset: p.asset,
    amount: Number(p.amount).toFixed(8),
    status: "completed",
    reference: p.reference,
    note: `Deposit credited via ${p.provider} (${p.reference})`,
  });
  log.audit("payment_credited", { paymentId, userId: p.userId, asset: p.asset, amount: p.amount, provider: p.provider, reference: p.reference });
  return true;
}

/** Look up a payment by its unique reference. */
export async function findPaymentByReference(reference: string) {
  const rows = await db.select().from(payments).where(eq(payments.reference, reference)).limit(1);
  return rows[0] ?? null;
}
