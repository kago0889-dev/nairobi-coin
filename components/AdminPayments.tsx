"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Pay = {
  id: number; userName: string; email: string; provider: string; method: string; direction: string;
  asset: string; network: string | null; amount: string; reference: string; address: string | null;
  status: string; confirmations: number; requiredConfirmations: number; createdAt: string | Date;
};

export default function AdminPayments({ rows }: { rows: Pay[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<number | null>(null);
  const [filter, setFilter] = useState("pending");

  const act = async (id: number, action: string) => {
    setBusy(id);
    try {
      await fetch("/api/admin/payments", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, action }) });
      router.refresh();
    } finally { setBusy(null); }
  };

  const filtered = rows.filter((r) => filter === "all" || (filter === "pending" ? ["pending", "verified", "processing"].includes(r.status) : r.status === filter));
  const badge = (s: string) => ["credited", "completed"].includes(s) ? "bg-emerald-500/15 text-emerald-400" : ["rejected", "failed"].includes(s) ? "bg-red-500/15 text-red-400" : "bg-amber-500/15 text-amber-400";

  return (
    <div>
      <div className="mb-4 flex gap-2">
        {["pending", "credited", "completed", "rejected", "all"].map((f) => (
          <button key={f} onClick={() => setFilter(f)} className={`rounded-full px-4 py-1.5 text-sm capitalize ${filter === f ? "gold-btn" : "bg-white/5 text-slate-300 hover:bg-white/10"}`}>{f}</button>
        ))}
      </div>
      <div className="glass overflow-x-auto rounded-2xl p-4">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs uppercase text-slate-500">
              <th className="py-2 pr-4">User</th>
              <th className="py-2 pr-4">Type</th>
              <th className="py-2 pr-4 text-right">Amount</th>
              <th className="py-2 pr-4">Details</th>
              <th className="py-2 pr-4">Status</th>
              <th className="py-2 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr><td colSpan={6} className="py-8 text-center text-slate-500">No payments.</td></tr>
            ) : filtered.map((p) => (
              <tr key={p.id} className="border-t border-white/5">
                <td className="py-2.5 pr-4"><div className="font-medium">{p.userName}</div><div className="text-xs text-slate-500">{p.email}</div></td>
                <td className="py-2.5 pr-4"><span className={`rounded px-2 py-0.5 text-xs ${p.direction === "deposit" ? "bg-emerald-500/15 text-emerald-400" : "bg-blue-500/15 text-blue-400"}`}>{p.direction}</span><div className="mt-1 text-xs text-slate-500">{p.provider}/{p.method}</div></td>
                <td className="py-2.5 pr-4 text-right tabular-nums">{Number(p.amount).toFixed(p.asset === "BTC" || p.asset === "ETH" ? 6 : 2)} {p.asset}</td>
                <td className="py-2.5 pr-4 text-xs text-slate-400">
                  {p.network && <div>{p.network}</div>}
                  {p.address && <div className="font-mono">{p.address.slice(0, 16)}…</div>}
                  <div className="font-mono text-slate-600">{p.reference.slice(0, 16)}…</div>
                </td>
                <td className="py-2.5 pr-4"><span className={`rounded px-2 py-0.5 text-xs ${badge(p.status)}`}>{p.status}</span></td>
                <td className="py-2.5 text-right">
                  <div className="flex flex-wrap justify-end gap-1.5">
                    {p.direction === "deposit" && !["credited", "rejected"].includes(p.status) && (
                      <>
                        <button onClick={() => act(p.id, "confirm")} disabled={busy === p.id} className="rounded-lg bg-emerald-500/20 px-3 py-1 text-xs text-emerald-400 hover:bg-emerald-500/30 disabled:opacity-50">Confirm &amp; Credit</button>
                        <button onClick={() => act(p.id, "reject")} disabled={busy === p.id} className="rounded-lg bg-red-500/20 px-3 py-1 text-xs text-red-400 hover:bg-red-500/30 disabled:opacity-50">Reject</button>
                      </>
                    )}
                    {p.direction === "withdrawal" && p.status === "pending" && (
                      <>
                        <button onClick={() => act(p.id, "process")} disabled={busy === p.id} className="rounded-lg bg-amber-500/20 px-3 py-1 text-xs text-amber-400 hover:bg-amber-500/30 disabled:opacity-50">Process</button>
                        <button onClick={() => act(p.id, "reject")} disabled={busy === p.id} className="rounded-lg bg-red-500/20 px-3 py-1 text-xs text-red-400 hover:bg-red-500/30 disabled:opacity-50">Reject</button>
                      </>
                    )}
                    {p.direction === "withdrawal" && p.status === "processing" && (
                      <button onClick={() => act(p.id, "complete")} disabled={busy === p.id} className="rounded-lg bg-emerald-500/20 px-3 py-1 text-xs text-emerald-400 hover:bg-emerald-500/30 disabled:opacity-50">Mark Sent</button>
                    )}
                    {["credited", "completed", "rejected", "failed"].includes(p.status) && <span className="text-xs text-slate-600">—</span>}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
