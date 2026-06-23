"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Signal = {
  id: number; symbol: string; market: string; action: string; confidence: number;
  entry: string; stopLoss: string; takeProfit: string; riskReward: string | null;
  strategy: string | null; status: string; outcome: string; resultPct: string; createdAt: string | Date;
};

const empty = { symbol: "BTC/USDT", market: "Crypto", side: "buy", confidence: "75", entry: "", stopLoss: "", takeProfit: "", strategy: "Trend Following", reasoning: "", tier: "free" };

export default function AdminSignals({ signals }: { signals: Signal[] }) {
  const router = useRouter();
  const [form, setForm] = useState(empty);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ t: "ok" | "err"; m: string } | null>(null);

  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));

  const create = async () => {
    setBusy(true); setMsg(null);
    try {
      const res = await fetch("/api/admin/signals", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "create", ...form }),
      });
      const data = await res.json();
      if (!res.ok) setMsg({ t: "err", m: data.error || "Failed" });
      else { setMsg({ t: "ok", m: "Signal published to all users ✅" }); setForm(empty); router.refresh(); }
    } catch { setMsg({ t: "err", m: "Network error" }); }
    finally { setBusy(false); }
  };

  const close = async (id: number, outcome: string) => {
    setBusy(true);
    try {
      await fetch("/api/admin/signals", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "close", id, outcome }) });
      router.refresh();
    } finally { setBusy(false); }
  };

  const remove = async (id: number) => {
    if (!confirm("Delete this signal?")) return;
    await fetch("/api/admin/signals", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) });
    router.refresh();
  };

  const autoGenerate = async () => {
    setBusy(true); setMsg(null);
    try {
      const res = await fetch("/api/admin/signals", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "auto" }) });
      const data = await res.json();
      if (!res.ok) setMsg({ t: "err", m: data.error || "Failed" });
      else setMsg({ t: "ok", m: data.created > 0 ? `🤖 Generated ${data.created} new AI signal(s)!` : (data.reason || "No new setups right now") });
      router.refresh();
    } catch { setMsg({ t: "err", m: "Network error" }); }
    finally { setBusy(false); }
  };

  // Track record
  const closed = signals.filter((s) => s.status === "closed");
  const wins = closed.filter((s) => s.outcome === "win").length;
  const winRate = closed.length ? (wins / closed.length) * 100 : 0;
  const totalR = closed.reduce((sum, s) => sum + Number(s.resultPct), 0);

  const inp = "mt-1 w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm outline-none focus:border-[var(--gold)]";

  return (
    <div className="space-y-6">
      {/* Track record */}
      <div className="grid gap-4 sm:grid-cols-4">
        <div className="glass rounded-2xl p-5"><div className="text-xs text-slate-400">Published</div><div className="mt-1 text-2xl font-bold">{signals.length}</div></div>
        <div className="glass rounded-2xl p-5"><div className="text-xs text-slate-400">Closed</div><div className="mt-1 text-2xl font-bold">{closed.length}</div></div>
        <div className="glass rounded-2xl p-5"><div className="text-xs text-slate-400">Win Rate</div><div className="mt-1 text-2xl font-bold gold-text">{winRate.toFixed(0)}%</div></div>
        <div className="glass rounded-2xl p-5"><div className="text-xs text-slate-400">Total Return</div><div className={`mt-1 text-2xl font-bold ${totalR >= 0 ? "text-emerald-400" : "text-red-400"}`}>{totalR >= 0 ? "+" : ""}{totalR.toFixed(1)}%</div></div>
      </div>

      {/* Auto-generate */}
      <div className="glass flex flex-wrap items-center justify-between gap-3 rounded-2xl p-5">
        <div>
          <h3 className="font-semibold">🤖 Auto AI Signals</h3>
          <p className="text-xs text-slate-400">The engine publishes ~2 high-confidence signals/day automatically. Click to generate a fresh batch now.</p>
        </div>
        <button onClick={autoGenerate} disabled={busy} className="gold-btn rounded-xl px-5 py-2.5 text-sm disabled:opacity-60">{busy ? "Generating…" : "Generate Signals Now"}</button>
      </div>

      {/* Publish new signal */}
      <div className="glass rounded-2xl p-5">
        <h3 className="mb-4 font-semibold">📢 Publish New Signal (manual)</h3>
        <div className="grid gap-3 sm:grid-cols-3">
          <div><label className="text-xs text-slate-400">Symbol</label><input value={form.symbol} onChange={(e) => set("symbol", e.target.value)} className={inp} /></div>
          <div>
            <label className="text-xs text-slate-400">Market</label>
            <select value={form.market} onChange={(e) => set("market", e.target.value)} className={inp}>
              {["Crypto", "Forex", "Commodities", "Indices", "Stocks"].map((m) => <option key={m}>{m}</option>)}
            </select>
          </div>
          <div>
            <label className="text-xs text-slate-400">Direction</label>
            <select value={form.side} onChange={(e) => set("side", e.target.value)} className={inp}>
              <option value="buy">BUY / LONG</option>
              <option value="sell">SELL / SHORT</option>
              <option value="hold">HOLD</option>
            </select>
          </div>
          <div><label className="text-xs text-slate-400">Entry Price</label><input value={form.entry} onChange={(e) => set("entry", e.target.value)} className={inp} /></div>
          <div><label className="text-xs text-slate-400">Stop Loss</label><input value={form.stopLoss} onChange={(e) => set("stopLoss", e.target.value)} className={inp} /></div>
          <div><label className="text-xs text-slate-400">Take Profit</label><input value={form.takeProfit} onChange={(e) => set("takeProfit", e.target.value)} className={inp} /></div>
          <div><label className="text-xs text-slate-400">Confidence %</label><input value={form.confidence} onChange={(e) => set("confidence", e.target.value)} className={inp} /></div>
          <div><label className="text-xs text-slate-400">Strategy</label><input value={form.strategy} onChange={(e) => set("strategy", e.target.value)} className={inp} /></div>
          <div>
            <label className="text-xs text-slate-400">Access Tier</label>
            <select value={form.tier} onChange={(e) => set("tier", e.target.value)} className={inp}>
              <option value="free">Free (everyone)</option>
              <option value="premium">Premium (subscribers only)</option>
            </select>
          </div>
        </div>
        <label className="mt-3 block text-xs text-slate-400">Reasoning / Analysis (shown to users)</label>
        <textarea value={form.reasoning} onChange={(e) => set("reasoning", e.target.value)} rows={3} className={inp} placeholder="Why this trade? Key levels, confluence, risk notes…" />
        {msg && <div className={`mt-3 rounded-lg p-2.5 text-sm ${msg.t === "ok" ? "bg-emerald-500/10 text-emerald-400" : "bg-red-500/10 text-red-400"}`}>{msg.m}</div>}
        <button onClick={create} disabled={busy} className="mt-4 gold-btn rounded-xl px-6 py-2.5 text-sm disabled:opacity-60">{busy ? "Publishing…" : "Publish Signal"}</button>
      </div>

      {/* Manage signals */}
      <div className="glass overflow-x-auto rounded-2xl p-4">
        <h3 className="mb-3 font-semibold">Manage Signals</h3>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs uppercase text-slate-500">
              <th className="py-2 pr-3">Signal</th>
              <th className="py-2 pr-3">Levels</th>
              <th className="py-2 pr-3">Status</th>
              <th className="py-2 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {signals.map((s) => (
              <tr key={s.id} className="border-t border-white/5">
                <td className="py-2.5 pr-3">
                  <div className="font-medium">{s.symbol} <span className={`ml-1 rounded px-1.5 py-0.5 text-xs ${s.action === "buy" ? "bg-emerald-500/15 text-emerald-400" : s.action === "sell" ? "bg-red-500/15 text-red-400" : "bg-white/10 text-slate-300"}`}>{s.action.toUpperCase()}</span></div>
                  <div className="text-xs text-slate-500">{s.strategy} · {s.confidence}%</div>
                </td>
                <td className="py-2.5 pr-3 text-xs text-slate-400">
                  E {Number(s.entry).toFixed(2)} · SL {Number(s.stopLoss).toFixed(2)} · TP {Number(s.takeProfit).toFixed(2)}
                </td>
                <td className="py-2.5 pr-3">
                  {s.status === "active" ? <span className="rounded bg-amber-500/15 px-2 py-0.5 text-xs text-amber-400">active</span>
                    : s.status === "cancelled" ? <span className="rounded bg-white/10 px-2 py-0.5 text-xs text-slate-400">cancelled</span>
                    : <span className={`rounded px-2 py-0.5 text-xs ${s.outcome === "win" ? "bg-emerald-500/15 text-emerald-400" : s.outcome === "loss" ? "bg-red-500/15 text-red-400" : "bg-white/10 text-slate-300"}`}>{s.outcome} {Number(s.resultPct) !== 0 ? `${Number(s.resultPct) >= 0 ? "+" : ""}${Number(s.resultPct).toFixed(1)}%` : ""}</span>}
                </td>
                <td className="py-2.5 text-right">
                  <div className="flex flex-wrap justify-end gap-1.5">
                    {s.status === "active" && (
                      <>
                        <button onClick={() => close(s.id, "win")} disabled={busy} className="rounded-lg bg-emerald-500/20 px-2.5 py-1 text-xs text-emerald-400 hover:bg-emerald-500/30">Hit TP ✓</button>
                        <button onClick={() => close(s.id, "loss")} disabled={busy} className="rounded-lg bg-red-500/20 px-2.5 py-1 text-xs text-red-400 hover:bg-red-500/30">Hit SL ✕</button>
                      </>
                    )}
                    <button onClick={() => remove(s.id)} className="rounded-lg bg-white/5 px-2.5 py-1 text-xs hover:bg-white/10">Delete</button>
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
