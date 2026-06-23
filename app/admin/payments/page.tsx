import { db } from "@/db";
import { payments, users } from "@/db/schema";
import { requireAdmin } from "@/lib/admin";
import { desc, eq } from "drizzle-orm";
import AdminPayments from "@/components/AdminPayments";

export const dynamic = "force-dynamic";

export default async function AdminPaymentsPage() {
  await requireAdmin();
  const rows = await db
    .select({
      id: payments.id, userName: users.fullName, email: users.email, provider: payments.provider,
      method: payments.method, direction: payments.direction, asset: payments.asset, network: payments.network,
      amount: payments.amount, reference: payments.reference, address: payments.address,
      status: payments.status, confirmations: payments.confirmations, requiredConfirmations: payments.requiredConfirmations,
      createdAt: payments.createdAt,
    })
    .from(payments)
    .leftJoin(users, eq(payments.userId, users.id))
    .orderBy(desc(payments.createdAt))
    .limit(200);

  const data = rows.map((r) => ({ ...r, userName: r.userName ?? "Unknown", email: r.email ?? "" }));

  return (
    <div>
      <h1 className="mb-1 text-2xl font-bold">Payments &amp; Settlements</h1>
      <p className="mb-6 text-sm text-slate-400">Confirm crypto deposits (after verifying confirmations) and process withdrawals. Crediting is idempotent — duplicate confirms never double-credit.</p>
      <AdminPayments rows={data} />
    </div>
  );
}
