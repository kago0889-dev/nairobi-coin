"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Plan = { id: number; asset: string; name: string; apy: string; lockDays: number; minAmount: string };
type Stake = { id: number; planId: number; amount: string; rewards: string; status: string; endsAt: string | Date };

export default function StakingPanel({ plans, stakes }: { plans: Plan[]; stakes: Stake[] }) {
  const router = useRouter();
  const [active, setActive] = useState<number | null>(null);
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ id: number; t: "ok" | "err"; m: string } | null>(null);

  const stake = async (p: Plan) => {
    setBusy(true); setMsg(null);
    try {
      const res = await fetch("/api/staking", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ planId: p.id, amount }) });
      const data = await res.json();
      if (!res.ok) setMsg({ id: p.id, t: "err", m: data.error || "Failed" });
      else { setMsg({ id: p.id, t: "ok", m: "Staked successfully!" }); setActive(null); setAmount(""); router.refresh(); }
    } catch { setMsg({ id: p.id, t: "err", m: "Network error" }); }
    finally { setBusy(false); }
  };

  return (
    <div className="space-y-8">
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {plans.map((p) => {
          const est = amount ? (Number(amount) * Number(p.apy)) / 100 : 0;
          return (
            <div key={p.id} className="glass card-hover rounded-2xl p-5">
              <div className="flex items-center justify-between">
                <span className="rounded-full bg-[var(--gold)]/15 px-2.5 py-0.5 text-xs text-[var(--gold)]">{p.asset}</span>
                <span className="text-xs text-slate-500">{p.lockDays === 0 ? "Flexible" : `${p.lockDays}-day lock`}</span>
              </div>
              <h3 className="mt-2 font-bold">{p.name}</h3>
              <div className="mt-3 text-3xl font-bold text-emerald-400">{Number(p.apy).toFixed(1)}%<span className="text-sm text-slate-500"> APY</span></div>
              <div className="mt-1 text-xs text-slate-500">Min: {p.minAmount} {p.asset}</div>
              {msg?.id === p.id && <div className={`mt-3 rounded-lg p-2 text-xs ${msg.t === "ok" ? "bg-emerald-500/10 text-emerald-400" : "bg-red-500/10 text-red-400"}`}>{msg.m}</div>}
              {active === p.id ? (
                <div className="mt-3 space-y-2">
                  <input value={amount} onChange={(e) => setAmount(e.target.value)} placeholder={`Amount (${p.asset})`} className="w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm outline-none focus:border-[var(--gold)]" />
                  {amount && <div className="text-xs text-slate-400">Est. annual reward: <span className="text-emerald-400">+{est.toFixed(2)} {p.asset}</span></div>}
                  <div className="grid grid-cols-2 gap-2">
                    <button onClick={() => stake(p)} disabled={busy} className="gold-btn rounded-xl py-2 text-sm disabled:opacity-60">{busy ? "…" : "Stake"}</button>
                    <button onClick={() => setActive(null)} className="rounded-xl bg-white/5 py-2 text-sm">Cancel</button>
                  </div>
                </div>
              ) : (
                <button onClick={() => { setActive(p.id); setMsg(null); }} className="mt-4 w-full rounded-xl gold-btn py-2.5 text-sm">Stake Now</button>
              )}
            </div>
          );
        })}
      </div>

      <div className="glass rounded-2xl p-5">
        <h3 className="mb-3 font-semibold">Your Active Stakes</h3>
        {stakes.length === 0 ? (
          <div className="py-6 text-center text-sm text-slate-500">You have no active stakes yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase text-slate-500">
                  <th className="py-2 pr-4">Plan</th>
                  <th className="py-2 pr-4 text-right">Amount</th>
                  <th className="py-2 pr-4 text-right">Rewards</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2">Ends</th>
                </tr>
              </thead>
              <tbody>
                {stakes.map((s) => {
                  const plan = plans.find((p) => p.id === s.planId);
                  return (
                    <tr key={s.id} className="border-t border-white/5">
                      <td className="py-2.5 pr-4">{plan?.name ?? "—"}</td>
                      <td className="py-2.5 pr-4 text-right tabular-nums">{Number(s.amount).toFixed(2)}</td>
                      <td className="py-2.5 pr-4 text-right tabular-nums text-emerald-400">+{Number(s.rewards).toFixed(4)}</td>
                      <td className="py-2.5 pr-4"><span className="rounded bg-emerald-500/15 px-2 py-0.5 text-xs text-emerald-400">{s.status}</span></td>
                      <td className="py-2.5 text-slate-500">{new Date(s.endsAt).toLocaleDateString()}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
