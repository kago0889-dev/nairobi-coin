import { db } from "@/db";
import { payments } from "@/db/schema";
import { verifyWebhookSignature, verifyTransaction } from "@/lib/paystack";
import { creditPaymentOnce, findPaymentByReference } from "@/lib/payments";
import { log } from "@/lib/logger";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

// Paystack webhook. MUST validate the HMAC-SHA512 signature on the RAW body
// before trusting anything. Re-verifies server-side, then credits idempotently.
export async function POST(req: Request) {
  const raw = await req.text(); // raw body required for signature check
  const signature = req.headers.get("x-paystack-signature");

  if (!verifyWebhookSignature(raw, signature)) {
    log.security("paystack_webhook_bad_signature", { ip: req.headers.get("x-forwarded-for") ?? "" });
    return new Response("Invalid signature", { status: 401 });
  }

  let event: { event?: string; data?: { reference?: string } };
  try {
    event = JSON.parse(raw);
  } catch {
    return new Response("Bad payload", { status: 400 });
  }

  if (event.event === "charge.success" && event.data?.reference) {
    const reference = event.data.reference;
    const payment = await findPaymentByReference(reference);
    if (!payment) {
      log.security("paystack_webhook_unknown_ref", { reference });
      return new Response("ok", { status: 200 }); // ack to stop retries
    }
    // Independent re-verification (never trust webhook body amounts alone).
    const v = await verifyTransaction(reference);
    if (v.ok && v.status === "success" && Math.abs(v.amount - Number(payment.fiatAmount)) <= 0.001 && v.currency === payment.currency) {
      await db.update(payments).set({ status: "verified", verified: true, updatedAt: new Date() }).where(eq(payments.id, payment.id));
      await creditPaymentOnce(payment.id); // idempotent — safe on duplicate webhooks
    } else {
      log.security("paystack_webhook_verify_failed", { reference });
    }
  }

  return new Response("ok", { status: 200 });
}
