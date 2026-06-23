import { db } from "@/db";
import { payments } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { enforce } from "@/lib/rate-limit";
import { parseJson, num, oneOf, str, ValidationError } from "@/lib/validate";
import { CRYPTO_ASSETS, isValidAddress } from "@/lib/payments";
import { debitAvailable, creditAvailable } from "@/lib/wallet";
import { newReference } from "@/lib/paystack";
import { log } from "@/lib/logger";

// Crypto withdrawal: validate address+network+balance, atomically debit, queue
// for processing. Funds are deducted up-front; a rejection refunds them.
export async function POST(req: Request) {
  const limited = enforce(req, "crypto-withdraw", 10, 60_000);
  if (limited) return limited;
  try {
    const user = await requireUser();
    if (!user.emailVerified) {
      return Response.json({ error: "Verify your email before withdrawing." }, { status: 403 });
    }
    const body = await parseJson(req);
    const asset = oneOf(body.asset, "Asset", Object.keys(CRYPTO_ASSETS) as (keyof typeof CRYPTO_ASSETS)[]);
    const networks = CRYPTO_ASSETS[asset].networks as readonly string[];
    const network = oneOf(body.network ?? networks[0], "Network", networks as readonly string[]);
    const amount = num(body.amount, "Amount", { min: 0.00000001, max: 100_000_000 });
    const address = str(body.address, "Destination address", { min: 6, max: 200 });

    if (!isValidAddress(asset, network, address)) {
      return Response.json({ error: `Invalid ${asset} address for ${network}.` }, { status: 400 });
    }

    // Atomic debit prevents overdraw / race conditions.
    const ok = await debitAvailable(user.id, asset, amount);
    if (!ok) return Response.json({ error: "Insufficient balance" }, { status: 400 });

    const reference = newReference();
    try {
      await db.insert(payments).values({
        userId: user.id,
        provider: "crypto",
        method: "crypto",
        direction: "withdrawal",
        asset,
        network,
        currency: "USD",
        amount: amount.toFixed(8),
        reference,
        address,
        status: "pending", // pending admin/fraud review → processing → completed
        note: "Withdrawal queued for fraud review",
      });
    } catch (inner) {
      await creditAvailable(user.id, asset, amount); // compensating refund
      throw inner;
    }

    log.audit("crypto_withdrawal_requested", { userId: user.id, asset, network, amount, address, reference });
    return Response.json({ ok: true, message: "Withdrawal requested and under review.", reference });
  } catch (e) {
    if (e instanceof ValidationError) return Response.json({ error: e.message }, { status: e.status });
    if (e instanceof Error && e.message === "UNAUTHORIZED") return Response.json({ error: "Unauthorized" }, { status: 401 });
    log.error("crypto_withdraw_error", e);
    return Response.json({ error: "Withdrawal failed" }, { status: 500 });
  }
}
