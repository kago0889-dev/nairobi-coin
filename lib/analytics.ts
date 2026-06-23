// Portfolio & strategy performance maths. Pure functions, no DB access.

export function maxDrawdown(equity: number[]): number {
  let peak = equity[0] ?? 0;
  let maxDd = 0;
  for (const v of equity) {
    if (v > peak) peak = v;
    if (peak > 0) {
      const dd = (peak - v) / peak;
      if (dd > maxDd) maxDd = dd;
    }
  }
  return maxDd * 100; // percent
}

export function returnsFromEquity(equity: number[]): number[] {
  const out: number[] = [];
  for (let i = 1; i < equity.length; i++) {
    const prev = equity[i - 1];
    out.push(prev !== 0 ? (equity[i] - prev) / prev : 0);
  }
  return out;
}

export function mean(arr: number[]): number {
  if (arr.length === 0) return 0;
  return arr.reduce((s, v) => s + v, 0) / arr.length;
}

export function stddev(arr: number[]): number {
  if (arr.length < 2) return 0;
  const m = mean(arr);
  const variance = arr.reduce((s, v) => s + (v - m) ** 2, 0) / (arr.length - 1);
  return Math.sqrt(variance);
}

/** Annualized Sharpe ratio assuming `periodsPerYear` samples (daily=252). */
export function sharpe(returns: number[], periodsPerYear = 252): number {
  const sd = stddev(returns);
  if (sd === 0) return 0;
  return (mean(returns) / sd) * Math.sqrt(periodsPerYear);
}

export function sortino(returns: number[], periodsPerYear = 252): number {
  const downside = returns.filter((r) => r < 0);
  const dd = stddev(downside.length ? downside : [0]);
  if (dd === 0) return 0;
  return (mean(returns) / dd) * Math.sqrt(periodsPerYear);
}

export type TradeResult = { pnl: number };

export function tradeStats(trades: TradeResult[]) {
  const wins = trades.filter((t) => t.pnl > 0);
  const losses = trades.filter((t) => t.pnl < 0);
  const grossProfit = wins.reduce((s, t) => s + t.pnl, 0);
  const grossLoss = Math.abs(losses.reduce((s, t) => s + t.pnl, 0));
  return {
    total: trades.length,
    wins: wins.length,
    losses: losses.length,
    winRate: trades.length ? (wins.length / trades.length) * 100 : 0,
    avgWin: wins.length ? grossProfit / wins.length : 0,
    avgLoss: losses.length ? grossLoss / losses.length : 0,
    profitFactor: grossLoss > 0 ? grossProfit / grossLoss : grossProfit > 0 ? Infinity : 0,
    netPnl: trades.reduce((s, t) => s + t.pnl, 0),
  };
}

export const PALETTE = [
  "#f0b90b",
  "#3b82f6",
  "#22c55e",
  "#a855f7",
  "#ef4444",
  "#06b6d4",
  "#f97316",
  "#ec4899",
];
