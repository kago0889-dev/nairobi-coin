"use client";

import { useEffect, useState } from "react";

type Quote = {
  symbol: string;
  price: number;
  changePct: number;
};

export default function TickerTape() {
  const [quotes, setQuotes] = useState<Quote[]>([]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const res = await fetch("/api/quotes");
        const data = await res.json();
        if (active) setQuotes(data.quotes);
      } catch {
        /* ignore */
      }
    };
    load();
    const t = setInterval(load, 4000);
    return () => {
      active = false;
      clearInterval(t);
    };
  }, []);

  if (quotes.length === 0) return null;
  const row = [...quotes, ...quotes];

  return (
    <div className="overflow-hidden border-y border-white/10 bg-black/40 py-2">
      <div className="flex w-max animate-marquee gap-8 whitespace-nowrap">
        {row.map((q, i) => (
          <span key={i} className="flex items-center gap-2 text-sm">
            <span className="font-semibold text-slate-200">{q.symbol}</span>
            <span className="text-slate-400">
              {q.price < 1 ? q.price.toFixed(4) : q.price.toLocaleString("en-US", { maximumFractionDigits: 2 })}
            </span>
            <span className={q.changePct >= 0 ? "text-emerald-400" : "text-red-400"}>
              {q.changePct >= 0 ? "▲" : "▼"} {Math.abs(q.changePct).toFixed(2)}%
            </span>
          </span>
        ))}
      </div>
    </div>
  );
}
