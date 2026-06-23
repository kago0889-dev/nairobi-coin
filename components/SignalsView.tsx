"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Signal = {
  id: number; symbol: string; market: string; action: string; confidence: number;
  entry: string; stopLoss: string; takeProfit: string; riskReward: string | null;
  strategy: string | null; reasoning: string; status: string; outcome: string;
  resultPct: string; tier: string;
};

export default function SignalsView({
  active, closed, isPremium, premiumUntil,
}: {
  active: Signal[]; closed: Signal[]; isPremium: boolean; premiumUntil: string | null;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [tradeFor, setTradeFor] = useState<number | null>(null);
  const [size, setSize] = useState("0.01");

  const subscribe = async () => {
    setBusy(true); setMsg(null);
    try {
      const res = await fetch("/api/subscribe", { method: "POST" });
      const data = await res.json();
      if (!res.ok) setMsg(data.error || "Failed");
      else { setMsg("✅ Premium activated! Enjoy all signals."); router.refresh(); }
    } catch { setMsg("Network error"); }
    finally { setBusy(false); }
  };

  const tradeSignal = async (id: number) => {
    setBusy(true); setMsg(null);
    try {
      const res = await fetch("/api/trade/signal", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ signalId: id, size, leverage: 10 }),
      });
      const data = await res.json();
      if (!res.ok) setMsg(data.error || "Failed");
      else { setMsg("✅ " + (data.message || "Position opened from signal.")); setTradeFor(null); router.refresh(); }
    } catch { setMsg("Network error"); }
    finally { setBusy(false); }
  };

  const actionColor = (a: string) =>
    a === "buy" ? "bg-emerald-500/15 text-emerald-400" : a === "sell" ? "bg-red-500/15 text-red-400" : "bg-amber-500/15 text-amber-400";

  const card = (s: Signal) => {
    const locked = s.tier === "premium" && !isPremium;
    return (
      <div key={s.id} className="glass card-hover relative overflow-hidden rounded-2xl p-5">
        <div className="flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2 text-lg font-bold">
              {s.symbol}
              {s.tier === "premium" && <span className="rounded-full bg-[var(--gold)]/15 px-2 py-0.5 text-[10px] text-[var(--gold)]">PREMIUM</span>}
            </div>
            <div className="text-xs text-slate-500">{s.market} · {s.strategy}</div>
          </div>
          <div className="flex items-center gap-2">
            {s.status === "closed" && (
              <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${s.outcome === "win" ? "bg-emerald-500/15 text-emerald-400" : s.outcome === "loss" ? "bg-red-500/15 text-red-400" : "bg-white/10 text-slate-300"}`}>
                {s.outcome === "win" ? "✓ TP HIT" : s.outcome === "loss" ? "✕ SL HIT" : "BE"} {Number(s.resultPct) !== 0 ? `${Number(s.resultPct) >= 0 ? "+" : ""}${Number(s.resultPct).toFixed(1)}%` : ""}
              </span>
            )}
            <span className={`rounded-full px-3 py-1 text-sm font-semibold uppercase ${actionColor(s.action)}`}>{s.action}</span>
          </div>
        </div>

        <div className={locked ? "pointer-events-none select-none blur-sm" : ""}>
          <div className="mt-4">
            <div className="mb-1 flex justify-between text-xs text-slate-400"><span>Confidence</span><span className="text-[var(--gold)]">{s.confidence}%</span></div>
            <div className="h-2 overflow-hidden rounded-full bg-white/10"><div className="h-full gold-btn" style={{ width: `${s.confidence}%` }} /></div>
          </div>
          <div className="mt-4 grid grid-cols-4 gap-2 text-center text-sm">
            <div className="rounded-lg bg-white/5 p-2"><div className="font-semibold tabular-nums">{Number(s.entry).toFixed(2)}</div><div className="text-[10px] text-slate-500">Entry</div></div>
            <div className="rounded-lg bg-white/5 p-2"><div className="font-semibold tabular-nums text-red-400">{Number(s.stopLoss).toFixed(2)}</div><div className="text-[10px] text-slate-500">Stop</div></div>
            <div className="rounded-lg bg-white/5 p-2"><div className="font-semibold tabular-nums text-emerald-400">{Number(s.takeProfit).toFixed(2)}</div><div className="text-[10px] text-slate-500">Target</div></div>
            <div className="rounded-lg bg-white/5 p-2"><div className="font-semibold tabular-nums gold-text">{s.riskReward}</div><div className="text-[10px] text-slate-500">R:R</div></div>
          </div>
          <p className="mt-4 text-sm text-slate-400">{s.reasoning}</p>
        </div>

        {locked ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/40 backdrop-blur-[2px]">
            <div className="text-3xl">🔒</div>
            <div className="text-sm font-semibold">Premium Signal</div>
            <button onClick={subscribe} disabled={busy} className="gold-btn rounded-xl px-5 py-2 text-sm">Upgrade to Unlock</button>
          </div>
        ) : s.status === "active" && s.action !== "hold" ? (
          tradeFor === s.id ? (
            <div className="mt-4 flex items-center gap-2">
              <input value={size} onChange={(e) => setSize(e.target.value)} className="w-28 rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm outline-none focus:border-[var(--gold)]" placeholder="Size" />
              <button onClick={() => tradeSignal(s.id)} disabled={busy} className="gold-btn rounded-xl px-4 py-2 text-sm disabled:opacity-60">{busy ? "…" : "Confirm Trade"}</button>
              <button onClick={() => setTradeFor(null)} className="rounded-xl bg-white/5 px-3 py-2 text-sm">Cancel</button>
            </div>
          ) : (
            <button onClick={() => { setTradeFor(s.id); setMsg(null); }} className="mt-4 w-full rounded-xl border border-[var(--gold)]/40 py-2.5 text-sm text-[var(--gold)] hover:bg-[var(--gold)]/10">⚡ Trade This Signal</button>
          )
        ) : null}
      </div>
    );
  };

  return (
    <div>
      {/* Premium banner */}
      {isPremium ? (
        <div className="mb-6 rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-4 text-sm text-emerald-300">
          ⭐ You&apos;re on <b>Premium</b>{premiumUntil ? ` — active until ${new Date(premiumUntil).toLocaleDateString()}` : ""}. All signals unlocked.
        </div>
      ) : (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--gold)]/30 bg-[var(--gold)]/5 p-4">
          <div className="text-sm">
            <div className="font-semibold gold-text">Go Premium — unlock all signals</div>
            <div className="text-slate-400">Full AI signals + &quot;Trade This Signal&quot;. Just 20 USDT / 30 days from your wallet.</div>
          </div>
          <button onClick={subscribe} disabled={busy} className="gold-btn rounded-xl px-6 py-2.5 text-sm disabled:opacity-60">{busy ? "…" : "Upgrade Now"}</button>
        </div>
      )}

      {msg && <div className="mb-4 rounded-lg bg-white/5 p-3 text-sm text-slate-200">{msg}</div>}

      {active.length > 0 && <h2 className="mb-3 font-semibold">🔴 Active Signals</h2>}
      <div className="grid gap-5 lg:grid-cols-2">{active.map(card)}</div>

      {closed.length > 0 && <h2 className="mb-3 mt-8 font-semibold">📜 Track Record (Closed)</h2>}
      <div className="grid gap-5 lg:grid-cols-2">{closed.map(card)}</div>
    </div>
  );
}
