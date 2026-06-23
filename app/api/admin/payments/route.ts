import { db } from "@/db";
import { payments, transactions } from "@/db/schema";
import { requireAdmin } from "@/lib/admin";
import { parseJson, intId, oneOf, ValidationError } from "@/lib/validate";
import { creditPaymentOnce } from "@/lib/payments";
import { creditAvailable } from "@/lib/wallet";
import { log } from "@/lib/logger";
import { eq } from "drizzle-orm";

export async function POST(req: Request) {
  try {
    await requireAdmin();
    const body = await parseJson(req);
    const id = intId(body.id, "Payment");
    const action = oneOf(body.action, "Action", ["confirm", "reject", "process", "complete"] as const);

    const rows = await db.select().from(payments).where(eq(payments.id, id)).limit(1);
    const p = rows[0];
    if (!p) return Response.json({ error: "Payment not found" }, { status: 404 });

    // ---- Crypto deposit: confirm → mark required confirmations reached & credit (idempotent) ----
    if (action === "confirm") {
      if (p.direction !== "deposit") return Response.json({ error: "Only deposits can be confirmed" }, { status: 400 });
      if (p.status === "credited") return Response.json({ error: "Already credited" }, { status: 400 });
      await db
        .update(payments)
        .set({ confirmations: p.requiredConfirmations, verified: true, status: "verified", note: "Confirmations verified by admin", updatedAt: new Date() })
        .where(eq(payments.id, id));
      const credited = await creditPaymentOnce(id);
      return Response.json({ ok: true, credited });
    }

    if (action === "reject") {
      if (p.status === "credited" || p.status === "completed") return Response.json({ error: "Already settled" }, { status: 400 });
      // For a withdrawal that already debited the user, refund on rejection.
      if (p.direction === "withdrawal" && (p.status === "pending" || p.status === "processing")) {
        await creditAvailable(p.userId, p.asset, Number(p.amount));
        await db.insert(transactions).values({
          userId: p.userId, type: "withdrawal", method: `${p.provider}:refund`, asset: p.asset,
          amount: Number(p.amount).toFixed(8), status: "rejected", reference: p.reference,
          note: "Withdrawal rejected — funds refunded",
        });
      }
      await db.update(payments).set({ status: "rejected", note: "Rejected by admin", updatedAt: new Date() }).where(eq(payments.id, id));
      log.audit("payment_rejected", { id, direction: p.direction });
      return Response.json({ ok: true });
    }

    // ---- Withdrawal lifecycle ----
    if (action === "process") {
      if (p.direction !== "withdrawal") return Response.json({ error: "Only withdrawals" }, { status: 400 });
      await db.update(payments).set({ status: "processing", note: "Broadcasting on-chain", updatedAt: new Date() }).where(eq(payments.id, id));
      return Response.json({ ok: true });
    }
    if (action === "complete") {
      if (p.direction !== "withdrawal") return Response.json({ error: "Only withdrawals" }, { status: 400 });
      await db.update(payments).set({ status: "completed", verified: true, note: "Withdrawal sent on-chain", updatedAt: new Date() }).where(eq(payments.id, id));
      await db.insert(transactions).values({
        userId: p.userId, type: "withdrawal", method: `${p.provider}:crypto`, asset: p.asset,
        amount: Number(p.amount).toFixed(8), status: "completed", reference: p.reference, note: `Withdrawal completed to ${p.address}`,
      });
      log.audit("withdrawal_completed", { id, userId: p.userId, amount: p.amount });
      return Response.json({ ok: true });
    }

    return Response.json({ error: "Unknown action" }, { status: 400 });
  } catch (e) {
    if (e instanceof ValidationError) return Response.json({ error: e.message }, { status: e.status });
    if (e instanceof Error && e.message === "FORBIDDEN") return Response.json({ error: "Forbidden" }, { status: 403 });
    log.error("admin_payment_error", e);
    return Response.json({ error: "Action failed" }, { status: 500 });
  }
}
