import { db } from "@/db";
import { payments } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { enforce } from "@/lib/rate-limit";
import { verifyTransaction } from "@/lib/paystack";
import { creditPaymentOnce, findPaymentByReference } from "@/lib/payments";
import { log } from "@/lib/logger";
import { eq } from "drizzle-orm";

// Server-side verification. Credits ONLY when Paystack confirms success AND the
// amount/currency match what we recorded. Idempotent via creditPaymentOnce.
export async function POST(req: Request) {
  const limited = enforce(req, "pay-verify", 30, 60_000);
  if (limited) return limited;
  try {
    const user = await requireUser();
    const body = await req.json().catch(() => ({}));
    const reference = String(body.reference || new URL(req.url).searchParams.get("reference") || "");
    if (!reference) return Response.json({ error: "Reference required" }, { status: 400 });

    const payment = await findPaymentByReference(reference);
    if (!payment) return Response.json({ error: "Unknown reference" }, { status: 404 });
    if (payment.userId !== user.id) return Response.json({ error: "Not your transaction" }, { status: 403 });
    if (payment.status === "credited") return Response.json({ ok: true, status: "credited", message: "Already credited" });

    const v = await verifyTransaction(reference);
    if (!v.ok) return Response.json({ error: v.error }, { status: 502 });

    if (v.status !== "success") {
      await db.update(payments).set({ status: "failed", note: `Paystack status: ${v.status}`, updatedAt: new Date() }).where(eq(payments.id, payment.id));
      return Response.json({ ok: false, status: v.status, message: "Payment not successful" });
    }
    // Amount & currency must match exactly — blocks amount manipulation/replay.
    if (Math.abs(v.amount - Number(payment.fiatAmount)) > 0.001 || v.currency !== payment.currency) {
      log.security("paystack_amount_mismatch", { reference, expected: payment.fiatAmount, got: v.amount, curExp: payment.currency, curGot: v.currency });
      await db.update(payments).set({ status: "failed", note: "Amount/currency mismatch", updatedAt: new Date() }).where(eq(payments.id, payment.id));
      return Response.json({ error: "Amount/currency mismatch — payment rejected" }, { status: 400 });
    }

    await db.update(payments).set({ status: "verified", verified: true, updatedAt: new Date() }).where(eq(payments.id, payment.id));
    const credited = await creditPaymentOnce(payment.id);
    return Response.json({ ok: true, status: "credited", credited, amount: payment.amount });
  } catch (e) {
    if (e instanceof Error && e.message === "UNAUTHORIZED") return Response.json({ error: "Unauthorized" }, { status: 401 });
    log.error("paystack_verify_error", e);
    return Response.json({ error: "Verification failed" }, { status: 500 });
  }
}
