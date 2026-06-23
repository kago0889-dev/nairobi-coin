"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Tx = { id: number; userName: string; type: string; method: string | null; asset: string; amount: string; status: string; reference: string | null; createdAt: string | Date };

export default function AdminFinance({ transactions }: { transactions: Tx[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<number | null>(null);
  const [filter, setFilter] = useState("pending");

  const act = async (id: number, decision: "approve" | "reject") => {
    setBusy(id);
    try {
      await fetch("/api/admin/transactions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, decision }) });
      router.refresh();
    } finally { setBusy(null); }
  };

  const filtered = transactions.filter((t) => filter === "all" || t.status === filter);

  return (
    <div>
      <div className="mb-4 flex gap-2">
        {["pending", "approved", "rejected", "all"].map((f) => (
          <button key={f} onClick={() => setFilter(f)} className={`rounded-full px-4 py-1.5 text-sm capitalize ${filter === f ? "gold-btn" : "bg-white/5 text-slate-300 hover:bg-white/10"}`}>{f}</button>
        ))}
      </div>
      <div className="glass overflow-x-auto rounded-2xl p-4">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs uppercase text-slate-500">
              <th className="py-2 pr-4">User</th>
              <th className="py-2 pr-4">Type</th>
              <th className="py-2 pr-4">Method</th>
              <th className="py-2 pr-4 text-right">Amount</th>
              <th className="py-2 pr-4">Status</th>
              <th className="py-2 pr-4">Date</th>
              <th className="py-2 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr><td colSpan={7} className="py-8 text-center text-slate-500">No transactions.</td></tr>
            ) : filtered.map((t) => (
              <tr key={t.id} className="border-t border-white/5">
                <td className="py-2.5 pr-4">{t.userName}</td>
                <td className="py-2.5 pr-4 capitalize">{t.type}</td>
                <td className="py-2.5 pr-4 text-slate-400">{t.method}</td>
                <td className="py-2.5 pr-4 text-right tabular-nums">{Number(t.amount).toFixed(2)} {t.asset}</td>
                <td className="py-2.5 pr-4"><span className={`rounded px-2 py-0.5 text-xs ${t.status === "approved" || t.status === "completed" ? "bg-emerald-500/15 text-emerald-400" : t.status === "rejected" ? "bg-red-500/15 text-red-400" : "bg-amber-500/15 text-amber-400"}`}>{t.status}</span></td>
                <td className="py-2.5 pr-4 text-xs text-slate-500">{new Date(t.createdAt).toLocaleString()}</td>
                <td className="py-2.5 text-right">
                  {t.status === "pending" ? (
                    <div className="flex justify-end gap-2">
                      <button onClick={() => act(t.id, "approve")} disabled={busy === t.id} className="rounded-lg bg-emerald-500/20 px-3 py-1 text-xs text-emerald-400 hover:bg-emerald-500/30 disabled:opacity-50">Approve</button>
                      <button onClick={() => act(t.id, "reject")} disabled={busy === t.id} className="rounded-lg bg-red-500/20 px-3 py-1 text-xs text-red-400 hover:bg-red-500/30 disabled:opacity-50">Reject</button>
                    </div>
                  ) : <span className="text-xs text-slate-600">—</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
