import { db } from "@/db";
import { transactions, users } from "@/db/schema";
import { requireAdmin } from "@/lib/admin";
import { desc, eq } from "drizzle-orm";
import AdminFinance from "@/components/AdminFinance";

export const dynamic = "force-dynamic";

export default async function AdminFinancePage() {
  await requireAdmin();
  const rows = await db
    .select({
      id: transactions.id,
      userName: users.fullName,
      type: transactions.type,
      method: transactions.method,
      asset: transactions.asset,
      amount: transactions.amount,
      status: transactions.status,
      reference: transactions.reference,
      createdAt: transactions.createdAt,
    })
    .from(transactions)
    .leftJoin(users, eq(transactions.userId, users.id))
    .orderBy(desc(transactions.createdAt))
    .limit(200);

  const data = rows.map((r) => ({ ...r, userName: r.userName ?? "Unknown" }));

  return (
    <div>
      <h1 className="mb-1 text-2xl font-bold">Financial Controls</h1>
      <p className="mb-6 text-sm text-slate-400">Review and approve deposits & withdrawals. Rejections auto-refund the user.</p>
      <AdminFinance transactions={data} />
    </div>
  );
}
