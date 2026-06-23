import { db } from "@/db";
import { payments } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { enforce } from "@/lib/rate-limit";
import { parseJson, num, oneOf, str, ValidationError } from "@/lib/validate";
import { CRYPTO_ASSETS } from "@/lib/payments";
import { log } from "@/lib/logger";

// Submit an on-chain deposit (tx hash) for verification. NEVER auto-credits —
// the record stays "pending" until confirmations are independently verified.
// The tx hash is the UNIQUE reference, so the same hash can't be submitted twice.
export async function POST(req: Request) {
  const limited = enforce(req, "crypto-deposit", 15, 60_000);
  if (limited) return limited;
  try {
    const user = await requireUser();
    const body = await parseJson(req);
    const asset = oneOf(body.asset, "Asset", Object.keys(CRYPTO_ASSETS) as (keyof typeof CRYPTO_ASSETS)[]);
    const networks = CRYPTO_ASSETS[asset].networks as readonly string[];
    const network = oneOf(body.network ?? networks[0], "Network", networks as readonly string[]);
    const amount = num(body.amount, "Amount", { min: 0.00000001, max: 100_000_000 });
    const txHash = str(body.txHash, "Transaction hash", { min: 6, max: 120 });

    // Basic tx-hash sanity per chain family (blocks obviously fake hashes).
    const looksValid = asset === "BTC"
      ? /^[a-fA-F0-9]{64}$/.test(txHash)
      : network.includes("TRC20")
        ? /^[a-fA-F0-9]{64}$/.test(txHash)
        : /^0x[a-fA-F0-9]{64}$/.test(txHash);
    if (!looksValid) {
      return Response.json({ error: "That doesn't look like a valid transaction hash for this network." }, { status: 400 });
    }

    try {
      await db.insert(payments).values({
        userId: user.id,
        provider: "crypto",
        method: "crypto",
        direction: "deposit",
        asset,
        network,
        currency: "USD",
        amount: amount.toFixed(8),
        reference: txHash, // UNIQUE → duplicate hash submission rejected by DB
        requiredConfirmations: CRYPTO_ASSETS[asset].requiredConfirmations,
        confirmations: 0,
        status: "pending",
        note: "Awaiting blockchain confirmations & verification",
      });
    } catch {
      // Unique violation on reference = this hash was already submitted.
      return Response.json({ error: "This transaction hash has already been submitted." }, { status: 409 });
    }

    log.audit("crypto_deposit_submitted", { userId: user.id, asset, network, txHash });
    return Response.json({
      ok: true,
      message: `Deposit recorded. It will be credited after ${CRYPTO_ASSETS[asset].requiredConfirmations} network confirmation(s) are verified.`,
    });
  } catch (e) {
    if (e instanceof ValidationError) return Response.json({ error: e.message }, { status: e.status });
    if (e instanceof Error && e.message === "UNAUTHORIZED") return Response.json({ error: "Unauthorized" }, { status: 401 });
    log.error("crypto_deposit_error", e);
    return Response.json({ error: "Deposit submission failed" }, { status: 500 });
  }
}
