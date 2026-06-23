import { db } from "@/db";
import { users, wallets } from "@/db/schema";
import { requireAdmin } from "@/lib/admin";
import { desc } from "drizzle-orm";
import AdminUserEditor from "@/components/AdminUserEditor";

export const dynamic = "force-dynamic";

export default async function AdminUsersPage() {
  await requireAdmin();
  const [userList, walletList] = await Promise.all([
    db.select().from(users).orderBy(desc(users.createdAt)),
    db.select().from(wallets),
  ]);

  const rows = userList.map((u) => ({
    id: u.id,
    email: u.email,
    fullName: u.fullName,
    role: u.role,
    status: u.status,
    country: u.country,
    phone: u.phone,
    kycStatus: u.kycStatus,
    twoFactorEnabled: u.twoFactorEnabled,
    referralCode: u.referralCode,
    createdAt: u.createdAt,
    wallets: walletList.filter((w) => w.userId === u.id),
  }));

  return (
    <div>
      <h1 className="mb-1 text-2xl font-bold">User Management</h1>
      <p className="mb-6 text-sm text-slate-400">Full control — edit every detail of any account, reset passwords, adjust balances, suspend or verify.</p>
      <AdminUserEditor users={rows} />
    </div>
  );
}
