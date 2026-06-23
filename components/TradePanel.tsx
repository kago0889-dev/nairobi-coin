"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Sparkline from "./Sparkline";

type Quote = { symbol: string; name: string; category: string; price: number; changePct: number; high: number; low: number; volume: number };
type Position = {
  id: number; symbol: string; side: string; size: string; entryPrice: string; leverage: number; orderType: string;
  triggerPrice?: string | null; status?: string;
};

const ORDER_TYPES = ["market", "limit", "stop", "stop-limit", "trailing-stop", "oco"];

export default function TradePanel({ positions, pending = [] }: { positions: Position[]; pending?: Position[] }) {
  const router = useRouter();
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [symbol, setSymbol] = useState("BTC/USDT");
  const [side, setSide] = useState<"buy" | "sell">("buy");
  const [orderType, setOrderType] = useState("market");
  const [size, setSize] = useState("0.01");
  const [leverage, setLeverage] = useState(10);
  const [triggerPrice, setTriggerPrice] = useState("");
  const [stopLoss, setStopLoss] = useState("");
  const [takeProfit, setTakeProfit] = useState("");
  const [msg, setMsg] = useState<{ t: "ok" | "err"; m: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const history = useState<Record<string, number[]>>({})[0];
  const isPendingType = orderType !== "market";

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const res = await fetch("/api/quotes");
        const data = await res.json();
        if (!active) return;
        for (const q of data.quotes as Quote[]) {
          const h = history[q.symbol] ?? [];
          h.push(q.price);
          if (h.length > 60) h.shift();
          history[q.symbol] = h;
        }
        setQuotes(data.quotes);
        // Evaluate pending orders & SL/TP against fresh prices on the server.
        try {
          const pr = await fetch("/api/trade/process", { method: "POST" });
          const pd = await pr.json();
          if (active && (pd.filled > 0 || pd.autoClosed > 0)) router.refresh();
        } catch { /* ignore */ }
      } catch { /* ignore */ }
    };
    load();
    const t = setInterval(load, 2500);
    return () => { active = false; clearInterval(t); };
  }, [history, router]);

  const current = quotes.find((q) => q.symbol === symbol);
  const price = current?.price ?? 0;
  const notional = price * Number(size || 0);
  const margin = notional / leverage;

  const placeOrder = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/trade", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ symbol, side, orderType, size, leverage, stopLoss, takeProfit, triggerPrice: isPendingType ? triggerPrice : undefined }),
      });
      const data = await res.json();
      if (!res.ok) setMsg({ t: "err", m: data.error || "Order failed" });
      else {
        setMsg({ t: "ok", m: data.pending ? `${orderType} order placed — pending @ ${Number(triggerPrice).toFixed(2)}` : `${side.toUpperCase()} order filled @ ${price.toFixed(2)}` });
        setTriggerPrice("");
        router.refresh();
      }
    } catch { setMsg({ t: "err", m: "Network error" }); }
    finally { setBusy(false); }
  };

  const cancelOrder = async (id: number) => {
    setBusy(true);
    try {
      const res = await fetch("/api/trade/cancel", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ orderId: id }) });
      const data = await res.json();
      if (res.ok) { setMsg({ t: "ok", m: "Order cancelled, margin released" }); router.refresh(); }
      else setMsg({ t: "err", m: data.error || "Cancel failed" });
    } catch { setMsg({ t: "err", m: "Network error" }); }
    finally { setBusy(false); }
  };

  const closePosition = async (id: number) => {
    setBusy(true);
    try {
      const res = await fetch("/api/trade/close", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ positionId: id }),
      });
      const data = await res.json();
      if (res.ok) { setMsg({ t: "ok", m: `Closed with PnL ${data.pnl >= 0 ? "+" : ""}${data.pnl.toFixed(2)} USDT` }); router.refresh(); }
      else setMsg({ t: "err", m: data.error || "Close failed" });
    } catch { setMsg({ t: "err", m: "Network error" }); }
    finally { setBusy(false); }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      {/* Chart + market list */}
      <div className="lg:col-span-2 space-y-4">
        <div className="glass rounded-2xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-xl font-bold">{symbol}
                {current && <span className={`text-sm ${current.changePct >= 0 ? "text-emerald-400" : "text-red-400"}`}>{current.changePct >= 0 ? "+" : ""}{current.changePct.toFixed(2)}%</span>}
              </div>
              <div className="text-2xl font-bold tabular-nums gold-text">{price ? (price < 1 ? price.toFixed(4) : price.toLocaleString("en-US", { maximumFractionDigits: 2 })) : "—"}</div>
            </div>
            {current && (
              <div className="flex gap-6 text-sm">
                <div><div className="text-xs text-slate-500">24h High</div><div className="tabular-nums">{current.high.toFixed(2)}</div></div>
                <div><div className="text-xs text-slate-500">24h Low</div><div className="tabular-nums">{current.low.toFixed(2)}</div></div>
              </div>
            )}
          </div>
          <div className="mt-4 rounded-xl bg-black/30 p-3">
            <Sparkline data={history[symbol] ?? [price, price]} color="auto" width={760} height={220} />
          </div>
          <div className="mt-2 flex gap-2 text-xs text-slate-500">
            {["1m","5m","15m","1H","4H","1D","1W"].map((tf, i) => (
              <span key={tf} className={`rounded px-2 py-1 ${i === 3 ? "gold-btn" : "bg-white/5"}`}>{tf}</span>
            ))}
            <span className="ml-auto">📊 Indicators · ✏️ Draw · 📈 Depth</span>
          </div>
        </div>

        <div className="glass max-h-72 overflow-y-auto rounded-2xl p-4">
          <h3 className="mb-2 font-semibold">Markets</h3>
          <table className="w-full text-sm">
            <tbody>
              {quotes.map((q) => (
                <tr key={q.symbol} onClick={() => setSymbol(q.symbol)} className={`cursor-pointer border-t border-white/5 hover:bg-white/5 ${symbol === q.symbol ? "bg-[var(--gold)]/10" : ""}`}>
                  <td className="py-2">{q.symbol}</td>
                  <td className="py-2 text-right tabular-nums">{q.price < 1 ? q.price.toFixed(4) : q.price.toFixed(2)}</td>
                  <td className={`py-2 pl-4 text-right tabular-nums ${q.changePct >= 0 ? "text-emerald-400" : "text-red-400"}`}>{q.changePct >= 0 ? "+" : ""}{q.changePct.toFixed(2)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Order ticket */}
      <div className="space-y-4">
        <div className="glass rounded-2xl p-5">
          <div className="mb-3 grid grid-cols-2 gap-2">
            <button onClick={() => setSide("buy")} className={`rounded-xl py-2.5 text-sm font-semibold ${side === "buy" ? "bg-emerald-500 text-black" : "bg-white/5 text-slate-300"}`}>Buy / Long</button>
            <button onClick={() => setSide("sell")} className={`rounded-xl py-2.5 text-sm font-semibold ${side === "sell" ? "bg-red-500 text-white" : "bg-white/5 text-slate-300"}`}>Sell / Short</button>
          </div>
          <label className="text-xs text-slate-400">Order Type</label>
          <select value={orderType} onChange={(e) => setOrderType(e.target.value)} className="mb-3 mt-1 w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm capitalize outline-none focus:border-[var(--gold)]">
            {ORDER_TYPES.map((o) => <option key={o} value={o}>{o.replace("-", " ")}</option>)}
          </select>
          <label className="text-xs text-slate-400">Size ({symbol.split("/")[0]})</label>
          <input value={size} onChange={(e) => setSize(e.target.value)} className="mb-3 mt-1 w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm tabular-nums outline-none focus:border-[var(--gold)]" />
          {isPendingType && (
            <>
              <label className="text-xs text-slate-400">{orderType === "limit" ? "Limit" : "Trigger"} Price</label>
              <input value={triggerPrice} onChange={(e) => setTriggerPrice(e.target.value)} placeholder={price ? price.toFixed(2) : "0.00"} className="mb-3 mt-1 w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm tabular-nums outline-none focus:border-[var(--gold)]" />
            </>
          )}
          <label className="text-xs text-slate-400">Leverage: <span className="text-[var(--gold)]">{leverage}x</span></label>
          <input type="range" min={1} max={125} value={leverage} onChange={(e) => setLeverage(+e.target.value)} className="mb-3 mt-1 w-full accent-[var(--gold)]" />
          <div className="mb-3 grid grid-cols-2 gap-2">
            <div>
              <label className="text-xs text-slate-400">Stop Loss</label>
              <input value={stopLoss} onChange={(e) => setStopLoss(e.target.value)} placeholder="—" className="mt-1 w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm outline-none focus:border-[var(--gold)]" />
            </div>
            <div>
              <label className="text-xs text-slate-400">Take Profit</label>
              <input value={takeProfit} onChange={(e) => setTakeProfit(e.target.value)} placeholder="—" className="mt-1 w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm outline-none focus:border-[var(--gold)]" />
            </div>
          </div>
          <div className="mb-3 space-y-1 rounded-xl bg-white/5 p-3 text-xs text-slate-400">
            <div className="flex justify-between"><span>Order Value</span><span className="tabular-nums">${notional.toLocaleString("en-US", { maximumFractionDigits: 2 })}</span></div>
            <div className="flex justify-between"><span>Required Margin</span><span className="tabular-nums text-slate-200">${margin.toLocaleString("en-US", { maximumFractionDigits: 2 })}</span></div>
          </div>
          {msg && <div className={`mb-3 rounded-lg p-2.5 text-sm ${msg.t === "ok" ? "bg-emerald-500/10 text-emerald-400" : "bg-red-500/10 text-red-400"}`}>{msg.m}</div>}
          <button onClick={placeOrder} disabled={busy} className={`w-full rounded-xl py-3 text-sm font-semibold disabled:opacity-60 ${side === "buy" ? "bg-emerald-500 text-black" : "bg-red-500 text-white"}`}>
            {busy ? "Processing…" : `${side === "buy" ? "Buy" : "Sell"} ${symbol}`}
          </button>
        </div>

        <div className="glass rounded-2xl p-5">
          <h3 className="mb-3 font-semibold">Open Positions</h3>
          {positions.length === 0 ? (
            <div className="py-6 text-center text-sm text-slate-500">No open positions.</div>
          ) : (
            <div className="space-y-2">
              {positions.map((p) => {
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
                      <span className={pnl >= 0 ? "text-emerald-400" : "text-red-400"}>{pnl >= 0 ? "+" : ""}{pnl.toFixed(2)} USDT</span>
                    </div>
                    <button onClick={() => closePosition(p.id)} disabled={busy} className="mt-2 w-full rounded-lg bg-white/10 py-1.5 text-xs hover:bg-white/20">Close Position</button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {pending.length > 0 && (
          <div className="glass rounded-2xl p-5">
            <h3 className="mb-3 font-semibold">Pending Orders <span className="text-xs text-amber-400">({pending.length})</span></h3>
            <div className="space-y-2">
              {pending.map((p) => (
                <div key={p.id} className="rounded-xl bg-white/5 p-3 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="font-medium">{p.symbol}</span>
                    <span className="rounded bg-amber-500/15 px-2 py-0.5 text-xs text-amber-400">{p.orderType} · {p.side.toUpperCase()}</span>
                  </div>
                  <div className="mt-1 flex items-center justify-between text-xs text-slate-400">
                    <span>{Number(p.size)} @ trigger {Number(p.triggerPrice ?? p.entryPrice).toFixed(2)}</span>
                    <span className="text-amber-400">awaiting fill</span>
                  </div>
                  <button onClick={() => cancelOrder(p.id)} disabled={busy} className="mt-2 w-full rounded-lg bg-white/10 py-1.5 text-xs hover:bg-white/20">Cancel Order</button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
