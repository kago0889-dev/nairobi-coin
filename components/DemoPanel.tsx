"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Sparkline from "./Sparkline";

type Quote = { symbol: string; name: string; category: string; price: number; changePct: number };
type DemoTrade = { id: number; symbol: string; side: string; size: string; entryPrice: string; leverage: number; margin: string };

export default function DemoPanel({ demoBalance, openTrades }: { demoBalance: number; openTrades: DemoTrade[] }) {
  const router = useRouter();
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [symbol, setSymbol] = useState("BTC/USDT");
  const [side, setSide] = useState<"buy" | "sell">("buy");
  const [size, setSize] = useState("0.01");
  const [leverage, setLeverage] = useState(10);
  const [msg, setMsg] = useState<{ t: "ok" | "err"; m: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const history = useState<Record<string, number[]>>({})[0];

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const res = await fetch("/api/quotes");
        const data = await res.json();
        if (!active) return;
        for (const q of data.quotes as Quote[]) {
          const h = history[q.symbol] ?? [];
          h.push(q.price); if (h.length > 60) h.shift(); history[q.symbol] = h;
        }
        setQuotes(data.quotes);
      } catch { /* ignore */ }
    };
    load();
    const t = setInterval(load, 2500);
    return () => { active = false; clearInterval(t); };
  }, [history]);

  const current = quotes.find((q) => q.symbol === symbol);
  const price = current?.price ?? 0;
  const margin = (price * Number(size || 0)) / leverage;

  const open = async () => {
    setBusy(true); setMsg(null);
    try {
      const res = await fetch("/api/demo", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "open", symbol, side, size, leverage }) });
      const data = await res.json();
      if (!res.ok) setMsg({ t: "err", m: data.error || "Failed" });
      else { setMsg({ t: "ok", m: `Practice ${side.toUpperCase()} opened @ ${price.toFixed(2)}` }); router.refresh(); }
    } catch { setMsg({ t: "err", m: "Network error" }); }
    finally { setBusy(false); }
  };

  const close = async (id: number) => {
    setBusy(true);
    try {
      const res = await fetch("/api/demo", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "close", id }) });
      const data = await res.json();
      if (res.ok) { setMsg({ t: "ok", m: `Closed · PnL ${data.pnl >= 0 ? "+" : ""}${data.pnl.toFixed(2)}` }); router.refresh(); }
    } finally { setBusy(false); }
  };

  const reset = async () => {
    setBusy(true);
    try { await fetch("/api/demo", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "reset" }) }); setMsg({ t: "ok", m: "Demo balance reset to $10,000" }); router.refresh(); }
    finally { setBusy(false); }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <div className="lg:col-span-2 space-y-4">
        <div className="glass rounded-2xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-xl font-bold">{symbol}
                {current && <span className={`text-sm ${current.changePct >= 0 ? "text-emerald-400" : "text-red-400"}`}>{current.changePct >= 0 ? "+" : ""}{current.changePct.toFixed(2)}%</span>}
              </div>
              <div className="text-2xl font-bold tabular-nums gold-text">{price ? price.toLocaleString("en-US", { maximumFractionDigits: 2 }) : "—"}</div>
            </div>
            <div className="rounded-xl bg-emerald-500/10 px-4 py-2 text-center">
              <div className="text-xs text-slate-400">Practice Balance</div>
              <div className="text-lg font-bold text-emerald-400 tabular-nums">${demoBalance.toLocaleString("en-US", { maximumFractionDigits: 2 })}</div>
            </div>
          </div>
          <div className="mt-4 rounded-xl bg-black/30 p-3"><Sparkline data={history[symbol] ?? [price, price]} color="auto" width={760} height={200} /></div>
        </div>

        <div className="glass max-h-64 overflow-y-auto rounded-2xl p-4">
          <h3 className="mb-2 font-semibold">Markets</h3>
          <table className="w-full text-sm"><tbody>
            {quotes.map((q) => (
              <tr key={q.symbol} onClick={() => setSymbol(q.symbol)} className={`cursor-pointer border-t border-white/5 hover:bg-white/5 ${symbol === q.symbol ? "bg-[var(--gold)]/10" : ""}`}>
                <td className="py-2">{q.symbol}</td>
                <td className="py-2 text-right tabular-nums">{q.price < 1 ? q.price.toFixed(4) : q.price.toFixed(2)}</td>
                <td className={`py-2 pl-4 text-right tabular-nums ${q.changePct >= 0 ? "text-emerald-400" : "text-red-400"}`}>{q.changePct >= 0 ? "+" : ""}{q.changePct.toFixed(2)}%</td>
              </tr>
            ))}
          </tbody></table>
        </div>
      </div>

      <div className="space-y-4">
        <div className="glass rounded-2xl p-5">
          <div className="mb-3 grid grid-cols-2 gap-2">
            <button onClick={() => setSide("buy")} className={`rounded-xl py-2.5 text-sm font-semibold ${side === "buy" ? "bg-emerald-500 text-black" : "bg-white/5 text-slate-300"}`}>Buy / Long</button>
            <button onClick={() => setSide("sell")} className={`rounded-xl py-2.5 text-sm font-semibold ${side === "sell" ? "bg-red-500 text-white" : "bg-white/5 text-slate-300"}`}>Sell / Short</button>
          </div>
          <label className="text-xs text-slate-400">Size ({symbol.split("/")[0]})</label>
          <input value={size} onChange={(e) => setSize(e.target.value)} className="mb-3 mt-1 w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm tabular-nums outline-none focus:border-[var(--gold)]" />
          <label className="text-xs text-slate-400">Leverage: <span className="text-[var(--gold)]">{leverage}x</span></label>
          <input type="range" min={1} max={125} value={leverage} onChange={(e) => setLeverage(+e.target.value)} className="mb-3 mt-1 w-full accent-[var(--gold)]" />
          <div className="mb-3 rounded-xl bg-white/5 p-3 text-xs text-slate-400">
            <div className="flex justify-between"><span>Required Margin</span><span className="tabular-nums text-slate-200">${margin.toLocaleString("en-US", { maximumFractionDigits: 2 })}</span></div>
          </div>
          {msg && <div className={`mb-3 rounded-lg p-2.5 text-sm ${msg.t === "ok" ? "bg-emerald-500/10 text-emerald-400" : "bg-red-500/10 text-red-400"}`}>{msg.m}</div>}
          <button onClick={open} disabled={busy} className={`w-full rounded-xl py-3 text-sm font-semibold disabled:opacity-60 ${side === "buy" ? "bg-emerald-500 text-black" : "bg-red-500 text-white"}`}>
            {busy ? "…" : `Practice ${side === "buy" ? "Buy" : "Sell"}`}
          </button>
          <button onClick={reset} disabled={busy} className="mt-2 w-full rounded-xl bg-white/5 py-2 text-xs hover:bg-white/10">↻ Reset Demo Balance to $10,000</button>
        </div>

        <div className="glass rounded-2xl p-5">
          <h3 className="mb-3 font-semibold">Practice Positions</h3>
          {openTrades.length === 0 ? <div className="py-6 text-center text-sm text-slate-500">No practice positions.</div> : (
            <div className="space-y-2">
              {openTrades.map((p) => {
                const q = quotes.find((x) => x.symbol === p.symbol);
                const cur = q?.price ?? Number(p.entryPrice);
                const dir = p.side === "buy" ? 1 : -1;
                const pnl = (cur - Number(p.entryPrice)) * Number(p.size) * dir;
                return (
                  <div key={p.id} className="rounded-xl bg-white/5 p-3 text-sm">
                    <div className="flex items-center justify-between">
                      <span className="font-medium">{p.symbol}</span>
                      <span className={`rounded px-2 py-0.5 text-xs ${p.side === "buy" ? "bg-emerald-500/15 text-emerald-400" : "bg-red-500/15 text-red-400"}`}>{p.side.toUpperCase()} x{p.leverage}</span>
                    </div>
                    <div className="mt-1 flex items-center justify-between text-xs text-slate-400">
                      <span>{Number(p.size)} @ {Number(p.entryPrice).toFixed(2)}</span>
                      <span className={pnl >= 0 ? "text-emerald-400" : "text-red-400"}>{pnl >= 0 ? "+" : ""}{pnl.toFixed(2)}</span>
                    </div>
                    <button onClick={() => close(p.id)} disabled={busy} className="mt-2 w-full rounded-lg bg-white/10 py-1.5 text-xs hover:bg-white/20">Close</button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
