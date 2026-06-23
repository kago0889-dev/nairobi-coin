import { db } from "@/db";
import { transactions, wallets } from "@/db/schema";
import { requireAdmin } from "@/lib/admin";
import { creditAvailable, getOrCreateWallet } from "@/lib/wallet";
import { parseJson, intId, oneOf, ValidationError } from "@/lib/validate";
import { log } from "@/lib/logger";
import { and, eq, sql } from "drizzle-orm";

export async function POST(req: Request) {
  try {
    const admin = await requireAdmin();
    const body = await parseJson(req);
    const id = intId(body.id, "Transaction id");
    const decision = oneOf(body.decision, "Decision", ["approve", "reject"] as const);

    // Atomically claim the pending transaction so two admins can't double-process it.
    const claimed = await db
      .update(transactions)
      .set({ status: decision === "approve" ? "approved" : "rejected", note: `${decision === "approve" ? "Approved" : "Rejected"} by admin` })
      .where(and(eq(transactions.id, id), eq(transactions.status, "pending")))
      .returning();
    const tx = claimed[0];
    if (!tx) return Response.json({ error: "Transaction not found or already processed" }, { status: 400 });

    const amt = Number(tx.amount);

    if (decision === "approve") {
      if (tx.type === "deposit") {
        // Move pending -> available atomically.
        const w = await getOrCreateWallet(tx.userId, tx.asset);
        await db
          .update(wallets)
          .set({
            pending: sql`GREATEST(${wallets.pending} - ${amt.toFixed(8)}, 0)`,
            available: sql`${wallets.available} + ${amt.toFixed(8)}`,
          })
          .where(eq(wallets.id, w.id));
      }
      // Withdrawal funds were already debited at request time; approval just confirms.
    } else {
      if (tx.type === "deposit") {
        const w = await getOrCreateWallet(tx.userId, tx.asset);
        await db
          .update(wallets)
          .set({ pending: sql`GREATEST(${wallets.pending} - ${amt.toFixed(8)}, 0)` })
          .where(eq(wallets.id, w.id));
      } else if (tx.type === "withdrawal") {
        // Refund the previously debited amount.
        await creditAvailable(tx.userId, tx.asset, amt);
      }
    }

    log.audit("admin_tx_decision", { adminId: admin.id, txId: id, decision, type: tx.type, amount: amt });
    return Response.json({ ok: true });
  } catch (e) {
    if (e instanceof ValidationError) return Response.json({ error: e.message }, { status: e.status });
    if (e instanceof Error && e.message === "FORBIDDEN") return Response.json({ error: "Forbidden" }, { status: 403 });
    log.error("admin_tx_error", e);
    return Response.json({ error: "Action failed" }, { status: 500 });
  }
}
