import type { ReactNode } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { ensureSeed } from "@/lib/seed";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: ReactNode }) {
  await ensureSeed();
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "admin") redirect("/dashboard");

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-40 border-b border-white/10 bg-black/50 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-3">
            <Link href="/admin" className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg gold-btn font-black">N</span>
              <span className="font-bold">Super Admin</span>
            </Link>
            <span className="rounded-full bg-red-500/15 px-2.5 py-0.5 text-xs text-red-400">🛡️ Full Control</span>
          </div>
          <nav className="flex items-center gap-2 text-sm">
            <Link href="/admin" className="rounded-lg px-3 py-1.5 text-slate-300 hover:bg-white/10">Dashboard</Link>
            <Link href="/admin/users" className="rounded-lg px-3 py-1.5 text-slate-300 hover:bg-white/10">Users</Link>
            <Link href="/admin/finance" className="rounded-lg px-3 py-1.5 text-slate-300 hover:bg-white/10">Finance</Link>
            <Link href="/admin/payments" className="rounded-lg px-3 py-1.5 text-slate-300 hover:bg-white/10">Payments</Link>
            <Link href="/admin/signals" className="rounded-lg px-3 py-1.5 text-slate-300 hover:bg-white/10">Signals</Link>
            <Link href="/admin/kyc" className="rounded-lg px-3 py-1.5 text-slate-300 hover:bg-white/10">KYC</Link>
            <Link href="/dashboard" className="rounded-lg px-3 py-1.5 text-slate-300 hover:bg-white/10">Exit</Link>
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-8">{children}</main>
    </div>
  );
}
