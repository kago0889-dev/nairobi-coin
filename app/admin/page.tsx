import { db } from "@/db";
import { users, transactions, positions, wallets, userBots, userStakes } from "@/db/schema";
import { requireAdmin } from "@/lib/admin";
import { eq, sql } from "drizzle-orm";
import Link from "next/link";

export const dynamic = "force-dynamic";

export default async function AdminDashboard() {
  await requireAdmin();
  const [userCount, depCount, wdCount, posCount, botCount, stakeCount, deposits, pendingTx, recentUsers] = await Promise.all([
    db.select({ c: sql<number>`count(*)` }).from(users),
    db.select({ c: sql<number>`count(*)` }).from(transactions).where(eq(transactions.type, "deposit")),
    db.select({ c: sql<number>`count(*)` }).from(transactions).where(eq(transactions.type, "withdrawal")),
    db.select({ c: sql<number>`count(*)` }).from(positions),
    db.select({ c: sql<number>`count(*)` }).from(userBots),
    db.select({ c: sql<number>`count(*)` }).from(userStakes),
    db.select({ s: sql<string>`coalesce(sum(${transactions.amount}),0)` }).from(transactions).where(eq(transactions.type, "deposit")),
    db.select({ c: sql<number>`count(*)` }).from(transactions).where(eq(transactions.status, "pending")),
    db.select().from(users).orderBy(sql`${users.createdAt} desc`).limit(8),
  ]);

  // total platform liquidity
  const liq = await db.select({ s: sql<string>`coalesce(sum(${wallets.available}),0)` }).from(wallets);

  const cards = [
    { label: "Total Users", value: Number(userCount[0]?.c ?? 0).toLocaleString(), icon: "👥" },
    { label: "Deposit Volume", value: `$${Number(deposits[0]?.s ?? 0).toLocaleString("en-US", { maximumFractionDigits: 0 })}`, icon: "💰" },
    { label: "Pending Requests", value: Number(pendingTx[0]?.c ?? 0).toLocaleString(), icon: "⏳" },
    { label: "Platform Liquidity", value: `$${Number(liq[0]?.s ?? 0).toLocaleString("en-US", { maximumFractionDigits: 0 })}`, icon: "🏦" },
    { label: "Deposits", value: Number(depCount[0]?.c ?? 0).toLocaleString(), icon: "⬇️" },
    { label: "Withdrawals", value: Number(wdCount[0]?.c ?? 0).toLocaleString(), icon: "⬆️" },
    { label: "Total Positions", value: Number(posCount[0]?.c ?? 0).toLocaleString(), icon: "📈" },
    { label: "Active Bots / Stakes", value: `${Number(botCount[0]?.c ?? 0)} / ${Number(stakeCount[0]?.c ?? 0)}`, icon: "🤖" },
  ];

  return (
    <div>
      <h1 className="mb-1 text-2xl font-bold">Platform Overview</h1>
      <p className="mb-6 text-sm text-slate-400">Real-time analytics and control center.</p>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((c) => (
          <div key={c.label} className="glass rounded-2xl p-5">
            <div className="flex items-center justify-between">
              <span className="text-2xl">{c.icon}</span>
            </div>
            <div className="mt-3 text-2xl font-bold">{c.value}</div>
            <div className="text-xs text-slate-400">{c.label}</div>
          </div>
        ))}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <div className="glass rounded-2xl p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-semibold">Newest Users</h3>
            <Link href="/admin/users" className="text-sm text-[var(--gold)]">Manage all →</Link>
          </div>
          <div className="space-y-2">
            {recentUsers.map((u) => (
              <div key={u.id} className="flex items-center justify-between rounded-lg bg-white/5 p-3 text-sm">
                <div>
                  <div className="font-medium">{u.fullName}</div>
                  <div className="text-xs text-slate-500">{u.email}</div>
                </div>
                <span className={`rounded px-2 py-0.5 text-xs ${u.status === "active" ? "bg-emerald-500/15 text-emerald-400" : "bg-red-500/15 text-red-400"}`}>{u.status}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="glass rounded-2xl p-5">
          <h3 className="mb-3 font-semibold">Quick Actions</h3>
          <div className="grid grid-cols-2 gap-3">
            <Link href="/admin/users" className="rounded-xl bg-white/5 p-4 text-center hover:bg-white/10">
              <div className="text-2xl">👤</div><div className="mt-1 text-sm">Edit Users</div>
            </Link>
            <Link href="/admin/finance" className="rounded-xl bg-white/5 p-4 text-center hover:bg-white/10">
              <div className="text-2xl">✅</div><div className="mt-1 text-sm">Approve Requests</div>
            </Link>
            <Link href="/admin/users" className="rounded-xl bg-white/5 p-4 text-center hover:bg-white/10">
              <div className="text-2xl">💵</div><div className="mt-1 text-sm">Adjust Balances</div>
            </Link>
            <Link href="/" className="rounded-xl bg-white/5 p-4 text-center hover:bg-white/10">
              <div className="text-2xl">🌐</div><div className="mt-1 text-sm">View Site</div>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
