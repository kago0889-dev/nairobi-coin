"use client";

import { useState } from "react";
import LineChart from "@/components/charts/LineChart";

type Strat = { id: string; name: string; desc: string };
type Result = {
  equityCurve: { label: string; value: number }[];
  buyHoldCurve: { label: string; value: number }[];
  trades: { day: number; side: string; price: number; pnl: number }[];
  metrics: {
    finalEquity: number; netPnl: number; returnPct: number; buyHoldReturnPct: number;
    maxDrawdownPct: number; sharpe: number; sortino: number; winRate: number;
    profitFactor: number; totalTrades: number; wins: number; losses: number; avgWin: number; avgLoss: number;
  };
};

export default function Backtester({ symbols, strategies }: { symbols: string[]; strategies: Strat[] }) {
  const [symbol, setSymbol] = useState(symbols[0] ?? "BTC/USDT");
  const [strategy, setStrategy] = useState(strategies[0]?.id ?? "trend");
  const [days, setDays] = useState(180);
  const [capital, setCapital] = useState(10000);
  const [feePct, setFeePct] = useState(0.1);
  const [slippagePct, setSlippagePct] = useState(0.05);
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const run = async () => {
    setBusy(true); setErr("");
    try {
      const res = await fetch("/api/backtest", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ symbol, strategy, days, capital, feePct, slippagePct }),
      });
      const data = await res.json();
      if (!res.ok) setErr(data.error || "Failed");
      else setResult(data.result);
    } catch { setErr("Network error"); }
    finally { setBusy(false); }
  };

  const m = result?.metrics;
  const beat = m ? m.returnPct > m.buyHoldReturnPct : false;
  // merge two curves into combined for overlay (strategy as main, buy&hold dashed not supported -> show two charts side info)

  const stat = (label: string, value: string, color?: string) => (
    <div className="rounded-xl bg-white/5 p-3">
      <div className="text-[11px] text-slate-400">{label}</div>
      <div className={`mt-0.5 text-lg font-bold tabular-nums ${color ?? ""}`}>{value}</div>
    </div>
  );

  const activeStrat = strategies.find((s) => s.id === strategy);

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      {/* Config */}
      <div className="glass h-fit rounded-2xl p-5">
        <h3 className="mb-4 font-semibold">⚙️ Strategy Builder</h3>
        <label className="text-xs text-slate-400">Market</label>
        <select value={symbol} onChange={(e) => setSymbol(e.target.value)} className="mb-3 mt-1 w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm outline-none focus:border-[var(--gold)]">
          {symbols.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <label className="text-xs text-slate-400">Strategy</label>
        <select value={strategy} onChange={(e) => setStrategy(e.target.value)} className="mb-1 mt-1 w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm outline-none focus:border-[var(--gold)]">
          {strategies.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        {activeStrat && <p className="mb-3 text-xs text-slate-500">{activeStrat.desc}</p>}

        <label className="text-xs text-slate-400">Period: <span className="text-[var(--gold)]">{days} days</span></label>
        <input type="range" min={30} max={365} step={5} value={days} onChange={(e) => setDays(+e.target.value)} className="mb-3 mt-1 w-full accent-[var(--gold)]" />

        <label className="text-xs text-slate-400">Starting Capital ($)</label>
        <input type="number" value={capital} onChange={(e) => setCapital(+e.target.value)} className="mb-3 mt-1 w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm tabular-nums outline-none focus:border-[var(--gold)]" />

        <div className="mb-3 grid grid-cols-2 gap-2">
          <div>
            <label className="text-xs text-slate-400">Fee %</label>
            <input type="number" step="0.01" value={feePct} onChange={(e) => setFeePct(+e.target.value)} className="mt-1 w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm tabular-nums outline-none focus:border-[var(--gold)]" />
          </div>
          <div>
            <label className="text-xs text-slate-400">Slippage %</label>
            <input type="number" step="0.01" value={slippagePct} onChange={(e) => setSlippagePct(+e.target.value)} className="mt-1 w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm tabular-nums outline-none focus:border-[var(--gold)]" />
          </div>
        </div>

        {err && <div className="mb-3 rounded-lg bg-red-500/10 p-2.5 text-sm text-red-400">{err}</div>}
        <button onClick={run} disabled={busy} className="w-full gold-btn rounded-xl py-3 text-sm disabled:opacity-60">
          {busy ? "Running simulation…" : "▶ Run Backtest"}
        </button>
        <p className="mt-2 text-xs text-slate-500">Simulated on synthetic historical data for education. Past performance ≠ future results.</p>
      </div>

      {/* Results */}
      <div className="lg:col-span-2 space-y-4">
        {!result ? (
          <div className="glass flex h-80 flex-col items-center justify-center rounded-2xl text-center">
            <div className="text-4xl">📈</div>
            <p className="mt-3 text-slate-400">Configure a strategy and run a backtest to see the equity curve and performance report.</p>
          </div>
        ) : (
          <>
            <div className="glass rounded-2xl p-5">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-semibold">Equity Curve — {symbol}</h3>
                <span className={`rounded-full px-3 py-1 text-xs font-semibold ${beat ? "bg-emerald-500/15 text-emerald-400" : "bg-amber-500/15 text-amber-400"}`}>
                  {beat ? "✓ Beat Buy & Hold" : "Underperformed Buy & Hold"}
                </span>
              </div>
              <LineChart data={result.equityCurve} color="auto" height={260} />
              <div className="mt-3 flex flex-wrap gap-4 text-xs">
                <span className="flex items-center gap-1.5"><span className="h-2 w-3 rounded-sm bg-emerald-400" /> Strategy: {m!.returnPct >= 0 ? "+" : ""}{m!.returnPct.toFixed(2)}%</span>
                <span className="flex items-center gap-1.5 text-slate-400"><span className="h-2 w-3 rounded-sm bg-slate-500" /> Buy &amp; Hold: {m!.buyHoldReturnPct >= 0 ? "+" : ""}{m!.buyHoldReturnPct.toFixed(2)}%</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {stat("Final Equity", `$${m!.finalEquity.toLocaleString("en-US", { maximumFractionDigits: 0 })}`)}
              {stat("Net P/L", `${m!.netPnl >= 0 ? "+" : ""}$${m!.netPnl.toLocaleString("en-US", { maximumFractionDigits: 0 })}`, m!.netPnl >= 0 ? "text-emerald-400" : "text-red-400")}
              {stat("Return", `${m!.returnPct >= 0 ? "+" : ""}${m!.returnPct.toFixed(1)}%`, m!.returnPct >= 0 ? "text-emerald-400" : "text-red-400")}
              {stat("Max Drawdown", `-${m!.maxDrawdownPct.toFixed(1)}%`, "text-red-400")}
              {stat("Sharpe Ratio", m!.sharpe.toFixed(2), m!.sharpe >= 1 ? "text-emerald-400" : "")}
              {stat("Sortino Ratio", m!.sortino.toFixed(2))}
              {stat("Win Rate", `${m!.winRate.toFixed(1)}%`)}
              {stat("Profit Factor", m!.profitFactor >= 999 ? "∞" : m!.profitFactor.toFixed(2))}
              {stat("Total Trades", String(m!.totalTrades))}
              {stat("Wins / Losses", `${m!.wins} / ${m!.losses}`)}
              {stat("Avg Win", `$${m!.avgWin.toFixed(0)}`, "text-emerald-400")}
              {stat("Avg Loss", `$${m!.avgLoss.toFixed(0)}`, "text-red-400")}
            </div>

            <div className="glass rounded-2xl p-5">
              <h3 className="mb-3 font-semibold">Trade Log ({result.trades.length})</h3>
              <div className="max-h-64 overflow-y-auto">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 bg-[var(--bg-soft)]">
                    <tr className="text-left text-xs uppercase text-slate-500">
                      <th className="py-2 pr-4">Day</th>
                      <th className="py-2 pr-4">Side</th>
                      <th className="py-2 pr-4 text-right">Price</th>
                      <th className="py-2 text-right">P/L</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.trades.map((t, i) => (
                      <tr key={i} className="border-t border-white/5">
                        <td className="py-2 pr-4 text-slate-400">#{t.day}</td>
                        <td className="py-2 pr-4">
                          <span className={`rounded px-2 py-0.5 text-xs ${t.side === "buy" ? "bg-emerald-500/15 text-emerald-400" : "bg-red-500/15 text-red-400"}`}>{t.side.toUpperCase()}</span>
                        </td>
                        <td className="py-2 pr-4 text-right tabular-nums">{t.price.toFixed(2)}</td>
                        <td className={`py-2 text-right tabular-nums ${t.pnl > 0 ? "text-emerald-400" : t.pnl < 0 ? "text-red-400" : "text-slate-500"}`}>
                          {t.side === "sell" ? `${t.pnl >= 0 ? "+" : ""}${t.pnl.toFixed(2)}` : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
