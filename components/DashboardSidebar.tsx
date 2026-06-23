"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import ModeSwitch from "@/components/ModeSwitch";

const LINKS = [
  { href: "/dashboard", label: "Overview", icon: "📊" },
  { href: "/dashboard/agents", label: "AI Agent Hub", icon: "🛰️" },
  { href: "/dashboard/trade", label: "Trade", icon: "📈" },
  { href: "/dashboard/demo", label: "Demo / Practice", icon: "🎮" },
  { href: "/dashboard/futures", label: "Futures", icon: "⚡" },
  { href: "/dashboard/analytics", label: "Analytics", icon: "📉" },
  { href: "/dashboard/backtest", label: "Backtesting", icon: "🔬" },
  { href: "/dashboard/markets", label: "News & Calendar", icon: "🗞️" },
  { href: "/dashboard/wallet", label: "Wallet", icon: "💼" },
  { href: "/dashboard/bots", label: "Trading Bots", icon: "🤖" },
  { href: "/dashboard/copy", label: "Copy Trading", icon: "👥" },
  { href: "/dashboard/social", label: "Social Feed", icon: "💬" },
  { href: "/dashboard/signals", label: "AI Signals", icon: "🧠" },
  { href: "/dashboard/ai", label: "AI Assistant", icon: "✨" },
  { href: "/dashboard/staking", label: "Staking", icon: "🏦" },
  { href: "/dashboard/kyc", label: "KYC", icon: "🪪" },
  { href: "/dashboard/security", label: "Security & Risk", icon: "🛡️" },
  { href: "/dashboard/referrals", label: "Referrals", icon: "🎁" },
];

export default function DashboardSidebar({
  fullName,
  role,
  accountMode = "live",
}: {
  fullName: string;
  role: string;
  accountMode?: string;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);

  const logout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/");
    router.refresh();
  };

  return (
    <>
      {/* Mobile top bar */}
      <div className="flex items-center justify-between border-b border-white/10 bg-black/40 p-3 lg:hidden">
        <Link href="/dashboard" className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg gold-btn font-black">N</span>
          <span className="font-bold text-sm">NAIROBI <span className="gold-text">COIN FX</span></span>
        </Link>
        <button onClick={() => setOpen(!open)} className="rounded-lg bg-white/10 px-3 py-1.5 text-sm">☰</button>
      </div>

      <aside
        className={`${open ? "block" : "hidden"} lg:block fixed lg:sticky top-0 z-40 h-screen w-64 shrink-0 border-r border-white/10 bg-[var(--bg-soft)]/95 backdrop-blur-xl`}
      >
        <div className="flex h-full flex-col">
          <Link href="/" className="flex items-center gap-2 border-b border-white/10 p-4">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg gold-btn font-black">N</span>
            <span className="font-bold text-sm">NAIROBI <span className="gold-text">COIN FX</span></span>
          </Link>
          <ModeSwitch mode={accountMode} />
          <nav className="flex-1 space-y-1 overflow-y-auto p-3">
            {LINKS.map((l) => {
              const active = pathname === l.href;
              return (
                <Link
                  key={l.href}
                  href={l.href}
                  onClick={() => setOpen(false)}
                  className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition ${
                    active ? "gold-btn" : "text-slate-300 hover:bg-white/5"
                  }`}
                >
                  <span>{l.icon}</span> {l.label}
                </Link>
              );
            })}
            {role === "admin" && (
              <Link href="/admin" className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-[var(--gold)] hover:bg-white/5">
                <span>🛡️</span> Admin Panel
              </Link>
            )}
          </nav>
          <div className="border-t border-white/10 p-3">
            <div className="mb-2 flex items-center gap-2 px-2">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-sm font-bold">
                {fullName.charAt(0)}
              </div>
              <div className="min-w-0">
                <div className="truncate text-sm font-medium">{fullName}</div>
                <div className="text-xs capitalize text-slate-500">{role}</div>
              </div>
            </div>
            <button onClick={logout} className="w-full rounded-xl bg-white/5 py-2 text-sm text-slate-300 hover:bg-white/10">
              Log Out
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
