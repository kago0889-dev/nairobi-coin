"use client";

import { useEffect, useRef, useState } from "react";
import Sparkline from "./Sparkline";

type Quote = {
  symbol: string;
  name: string;
  category: string;
  price: number;
  changePct: number;
  high: number;
  low: number;
  volume: number;
};

const CATS = ["All", "Crypto", "Forex", "Commodities", "Indices", "Stocks"];

export default function LiveMarkets({
  compact = false,
  onSelect,
  selected,
}: {
  compact?: boolean;
  onSelect?: (symbol: string) => void;
  selected?: string;
}) {
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [cat, setCat] = useState("All");
  const history = useRef<Record<string, number[]>>({});

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const res = await fetch("/api/quotes");
        const data = await res.json();
        if (!active) return;
        for (const q of data.quotes as Quote[]) {
          const h = history.current[q.symbol] ?? [];
          h.push(q.price);
          if (h.length > 24) h.shift();
          history.current[q.symbol] = h;
        }
        setQuotes(data.quotes);
      } catch {
        /* ignore */
      }
    };
    load();
    const t = setInterval(load, 3000);
    return () => {
      active = false;
      clearInterval(t);
    };
  }, []);

  const filtered = quotes.filter((q) => cat === "All" || q.category === cat);

  return (
    <div className="glass rounded-2xl p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="live-dot inline-block h-2 w-2 rounded-full bg-emerald-400" />
          <h3 className="font-semibold">Live Markets</h3>
        </div>
        <div className="flex flex-wrap gap-1">
          {CATS.map((c) => (
            <button
              key={c}
              onClick={() => setCat(c)}
              className={`rounded-full px-3 py-1 text-xs transition ${
                cat === c ? "gold-btn" : "bg-white/5 text-slate-300 hover:bg-white/10"
              }`}
            >
              {c}
            </button>
          ))}
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs uppercase tracking-wider text-slate-500">
              <th className="py-2 pr-4">Market</th>
              <th className="py-2 pr-4 text-right">Price</th>
              <th className="py-2 pr-4 text-right">24h</th>
              {!compact && <th className="py-2 pr-4 text-right">Volume</th>}
              <th className="py-2 text-right">Chart</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((q) => (
              <tr
                key={q.symbol}
                onClick={() => onSelect?.(q.symbol)}
                className={`border-t border-white/5 transition hover:bg-white/5 ${
                  onSelect ? "cursor-pointer" : ""
                } ${selected === q.symbol ? "bg-[var(--gold)]/10" : ""}`}
              >
                <td className="py-2.5 pr-4">
                  <div className="font-semibold text-slate-100">{q.symbol}</div>
                  <div className="text-xs text-slate-500">{q.name}</div>
                </td>
                <td className="py-2.5 pr-4 text-right font-medium tabular-nums">
                  {q.price < 1 ? q.price.toFixed(4) : q.price.toLocaleString("en-US", { maximumFractionDigits: 2 })}
                </td>
                <td className={`py-2.5 pr-4 text-right tabular-nums ${q.changePct >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                  {q.changePct >= 0 ? "+" : ""}
                  {q.changePct.toFixed(2)}%
                </td>
                {!compact && (
                  <td className="py-2.5 pr-4 text-right text-slate-400 tabular-nums">
                    ${(q.volume / 1000).toFixed(1)}K
                  </td>
                )}
                <td className="py-2.5 text-right">
                  <div className="ml-auto flex justify-end">
                    <Sparkline data={history.current[q.symbol] ?? [q.price, q.price]} color="auto" width={90} height={28} />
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
