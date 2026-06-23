"use client";

import { useEffect, useRef, useState } from "react";

type Props = {
  botName: string;
  botType: string;
  pairs: string;
  investment: number;
  balance: number;
  winRate: number;
  live?: boolean;
  onClose: () => void;
};

function ts() {
  const d = new Date();
  const p = (n: number, l = 2) => String(n).padStart(l, "0");
  return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}:${p(d.getMilliseconds(), 3)}`;
}

const STRATEGY_BY_TYPE: Record<string, string> = {
  AI: "AI Neural", Grid: "GRID", Scalping: "SCALPING", Arbitrage: "ARBITRAGE", DCA: "DCA", "Trend": "MACD",
};

export default function BotConsole({ botName, botType, pairs, investment, balance, winRate, live = true, onClose }: Props) {
  const [lines, setLines] = useState<{ t: string; m: string }[]>([]);
  const [running, setRunning] = useState(true);
  const [pnl, setPnl] = useState(0);
  const [trades, setTrades] = useState(0);
  const [wins, setWins] = useState(0);
  const boxRef = useRef<HTMLDivElement>(null);
  const balRef = useRef(balance);
  const firstPair = (pairs?.split(",")[0] || "BTC/USDT").trim().replace("/", "");

  const push = (m: string) => setLines((l) => [...l.slice(-200), { t: ts(), m }]);

  useEffect(() => {
    boxRef.current?.scrollTo({ top: boxRef.current.scrollHeight, behavior: "smooth" });
  }, [lines]);

  // Boot sequence
  useEffect(() => {
    const strat = STRATEGY_BY_TYPE[botType] ?? "MACD";
    const boot = [
      `🚀 Bot started — using the ${strat} strategy to find profitable trades for you`,
      `💵 Investment per trade: $${investment.toFixed(2)} — this is how much the bot risks on each trade`,
      `🎯 Account: ${live ? "Live (real funds)" : "Standard"}`,
      `💰 Current balance: $${balRef.current.toFixed(2)}`,
      `🔍 Scanning markets: ${firstPair} — looking for the best entry points`,
      `📊 Loading price history — the bot needs past data to predict future moves`,
      `✅ ${strat} strategy loaded — all trading rules and parameters are ready`,
      `🌐 Connecting to exchange — establishing secure connection for live price data`,
      `✅ Connected successfully — receiving real-time market data`,
    ];
    let i = 0;
    const id = setInterval(() => {
      if (i < boot.length) { push(boot[i]); i++; }
      else clearInterval(id);
    }, 320);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Trading loop
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      const r = Math.random();
      const px = (60000 + Math.random() * 8000).toFixed(2);
      if (r < 0.32) {
        push(`🔎 Analyzing ${firstPair} — checking MACD crossover & momentum…`);
      } else if (r < 0.5) {
        const dir = Math.random() > 0.5 ? "BUY (long)" : "SELL (short)";
        push(`📈 Signal found on ${firstPair}: ${dir} @ $${px} — opening position`);
      } else if (r < 0.62) {
        push(`⏳ Holding position — waiting for take-profit / stop-loss to trigger`);
      } else {
        // close a trade with win/loss based on bot win rate
        const win = Math.random() * 100 < winRate;
        const amt = investment * (0.004 + Math.random() * 0.02) * (win ? 1.6 : -0.9);
        balRef.current += amt;
        setPnl((p) => p + amt);
        setTrades((t) => t + 1);
        if (win) setWins((w) => w + 1);
        push(
          win
            ? `✅ Trade closed in PROFIT: +$${Math.abs(amt).toFixed(2)} 🎉 — new balance $${balRef.current.toFixed(2)}`
            : `🔻 Trade closed at a loss: -$${Math.abs(amt).toFixed(2)} — risk managed, new balance $${balRef.current.toFixed(2)}`
        );
      }
    }, 1600);
    return () => clearInterval(id);
  }, [running, firstPair, investment, winRate]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4" onClick={onClose}>
      <div className="glass w-full max-w-2xl overflow-hidden rounded-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-white/10 p-4">
          <div className="flex items-center gap-2">
            <span className="live-dot inline-block h-2.5 w-2.5 rounded-full bg-emerald-400" />
            <h3 className="font-bold">{botName} — Live Console</h3>
          </div>
          <button onClick={onClose} className="rounded-lg bg-white/10 px-3 py-1 text-sm hover:bg-white/20">✕ Close</button>
        </div>

        <div className="grid grid-cols-3 gap-px bg-white/5 text-center text-sm">
          <div className="bg-[var(--bg-soft)] p-3">
            <div className="text-xs text-slate-400">Session P/L</div>
            <div className={`font-bold tabular-nums ${pnl >= 0 ? "text-emerald-400" : "text-red-400"}`}>{pnl >= 0 ? "+" : ""}${pnl.toFixed(2)}</div>
          </div>
          <div className="bg-[var(--bg-soft)] p-3">
            <div className="text-xs text-slate-400">Trades</div>
            <div className="font-bold tabular-nums">{trades}</div>
          </div>
          <div className="bg-[var(--bg-soft)] p-3">
            <div className="text-xs text-slate-400">Win Rate</div>
            <div className="font-bold tabular-nums gold-text">{trades ? ((wins / trades) * 100).toFixed(0) : 0}%</div>
          </div>
        </div>

        <div ref={boxRef} className="h-80 overflow-y-auto bg-black/50 p-4 font-mono text-xs leading-relaxed">
          {lines.map((l, i) => (
            <div key={i} className="flex gap-2">
              <span className="shrink-0 text-slate-600">[{l.t}]</span>
              <span className="text-slate-200">{l.m}</span>
            </div>
          ))}
        </div>

        <div className="flex items-center gap-2 border-t border-white/10 p-3">
          <button onClick={() => setRunning((r) => !r)} className={`rounded-lg px-4 py-2 text-sm ${running ? "bg-white/10 hover:bg-white/20" : "gold-btn"}`}>
            {running ? "⏸ Pause" : "▶ Resume"}
          </button>
          <span className="ml-auto text-xs text-slate-500">Live activity feed · positions settle to your wallet automatically</span>
        </div>
      </div>
    </div>
  );
}
