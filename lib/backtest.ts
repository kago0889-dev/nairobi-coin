import { MARKETS } from "@/lib/market";
import { maxDrawdown, returnsFromEquity, sharpe, sortino, tradeStats } from "@/lib/analytics";

export type Strategy =
  | "trend"
  | "mean-reversion"
  | "breakout"
  | "momentum"
  | "grid"
  | "dca";

export const STRATEGIES: { id: Strategy; name: string; desc: string }[] = [
  { id: "trend", name: "Trend Following", desc: "Buy when fast SMA crosses above slow SMA; exit on cross down." },
  { id: "mean-reversion", name: "Mean Reversion", desc: "Buy oversold dips below a moving average band, sell on reversion." },
  { id: "breakout", name: "Breakout", desc: "Enter when price breaks the N-period high; exit on opposite break." },
  { id: "momentum", name: "Momentum", desc: "Ride strong rate-of-change; exit when momentum fades." },
  { id: "grid", name: "Grid", desc: "Buy fixed steps down, sell fixed steps up around a baseline." },
  { id: "dca", name: "Dollar-Cost Averaging", desc: "Accumulate at fixed intervals regardless of price." },
];

// Deterministic seeded RNG so the same params reproduce the same backtest.
function mulberry32(seed: number) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Generate a synthetic but realistic OHLC-ish price series for the symbol/days. */
function buildSeries(symbol: string, days: number): number[] {
  const market = MARKETS.find((m) => m.symbol === symbol) ?? MARKETS[0];
  const rng = mulberry32(hashStr(symbol + ":" + days));
  const vol = market.category === "Crypto" ? 0.03 : market.category === "Commodities" ? 0.018 : 0.01;
  const drift = 0.0006; // slight upward bias
  let price = market.base * 0.82; // start below current so series trends up to ~today
  const series: number[] = [];
  for (let i = 0; i < days; i++) {
    const shock = (rng() - 0.5) * 2 * vol;
    const cycle = Math.sin(i / 9) * vol * 0.6;
    price = price * (1 + drift + shock + cycle * 0.4);
    series.push(price);
  }
  return series;
}

function sma(arr: number[], period: number, idx: number): number {
  if (idx < period - 1) return arr[idx];
  let s = 0;
  for (let i = idx - period + 1; i <= idx; i++) s += arr[i];
  return s / period;
}

export type BacktestParams = {
  symbol: string;
  strategy: Strategy;
  days: number;
  capital: number;
  feePct: number; // per trade, percent
  slippagePct: number; // per fill, percent
};

export type BacktestResult = {
  params: BacktestParams;
  equityCurve: { label: string; value: number }[];
  buyHoldCurve: { label: string; value: number }[];
  trades: { day: number; side: "buy" | "sell"; price: number; pnl: number }[];
  metrics: {
    finalEquity: number;
    netPnl: number;
    returnPct: number;
    buyHoldReturnPct: number;
    maxDrawdownPct: number;
    sharpe: number;
    sortino: number;
    winRate: number;
    profitFactor: number;
    totalTrades: number;
    wins: number;
    losses: number;
    avgWin: number;
    avgLoss: number;
  };
};

export function runBacktest(p: BacktestParams): BacktestResult {
  const days = Math.max(20, Math.min(p.days, 365));
  const prices = buildSeries(p.symbol, days);
  const fee = p.feePct / 100;
  const slip = p.slippagePct / 100;

  let cash = p.capital;
  let units = 0;
  let inPos = false;
  let entryPrice = 0;
  const equity: number[] = [];
  const trades: BacktestResult["trades"] = [];

  const buy = (i: number) => {
    const fill = prices[i] * (1 + slip);
    units = (cash * (1 - fee)) / fill;
    cash = 0;
    inPos = true;
    entryPrice = fill;
    trades.push({ day: i, side: "buy", price: fill, pnl: 0 });
  };
  const sell = (i: number) => {
    const fill = prices[i] * (1 - slip);
    const proceeds = units * fill * (1 - fee);
    const pnl = proceeds - units * entryPrice;
    cash = proceeds;
    units = 0;
    inPos = false;
    trades.push({ day: i, side: "sell", price: fill, pnl });
  };

  const fastP = 7;
  const slowP = 21;
  const lookback = 20;
  let dcaCounter = 0;

  for (let i = 0; i < days; i++) {
    const price = prices[i];

    switch (p.strategy) {
      case "trend": {
        const f = sma(prices, fastP, i);
        const s = sma(prices, slowP, i);
        if (!inPos && f > s && i > slowP) buy(i);
        else if (inPos && f < s) sell(i);
        break;
      }
      case "mean-reversion": {
        const base = sma(prices, lookback, i);
        if (!inPos && price < base * 0.96 && i > lookback) buy(i);
        else if (inPos && price > base * 1.01) sell(i);
        break;
      }
      case "breakout": {
        if (i > lookback) {
          const hi = Math.max(...prices.slice(i - lookback, i));
          const lo = Math.min(...prices.slice(i - lookback, i));
          if (!inPos && price > hi) buy(i);
          else if (inPos && price < lo) sell(i);
        }
        break;
      }
      case "momentum": {
        if (i > 10) {
          const roc = (price - prices[i - 10]) / prices[i - 10];
          if (!inPos && roc > 0.04) buy(i);
          else if (inPos && roc < 0) sell(i);
        }
        break;
      }
      case "grid": {
        const base = sma(prices, lookback, i);
        if (!inPos && price < base * 0.97 && i > lookback) buy(i);
        else if (inPos && price > entryPrice * 1.03) sell(i);
        break;
      }
      case "dca": {
        // accumulate a slice of remaining cash every 7 days, never sell until end
        if (i % 7 === 0 && cash > 0) {
          const slice = (p.capital / Math.ceil(days / 7)) ;
          const spend = Math.min(slice, cash);
          const fill = price * (1 + slip);
          units += (spend * (1 - fee)) / fill;
          cash -= spend;
          inPos = units > 0;
          if (entryPrice === 0) entryPrice = fill;
          dcaCounter++;
          if (dcaCounter === 1) trades.push({ day: i, side: "buy", price: fill, pnl: 0 });
        }
        break;
      }
    }

    equity.push(cash + units * price);
  }

  // Close any open position at the end.
  if (inPos && units > 0) sell(days - 1);
  const finalEquity = cash + units * (prices[days - 1] ?? 0);
  if (equity.length) equity[equity.length - 1] = finalEquity;

  const startDate = new Date(Date.now() - days * 86400000);
  const label = (i: number) => {
    const d = new Date(startDate.getTime() + i * 86400000);
    return `${d.getMonth() + 1}/${d.getDate()}`;
  };

  const equityCurve = equity.map((v, i) => ({ label: label(i), value: Math.round(v * 100) / 100 }));
  const bhUnits = p.capital / prices[0];
  const buyHoldCurve = prices.map((pr, i) => ({ label: label(i), value: Math.round(bhUnits * pr * 100) / 100 }));

  const sellTrades = trades.filter((t) => t.side === "sell");
  const stats = tradeStats(sellTrades.map((t) => ({ pnl: t.pnl })));
  const rets = returnsFromEquity(equity);

  return {
    params: { ...p, days },
    equityCurve,
    buyHoldCurve,
    trades,
    metrics: {
      finalEquity,
      netPnl: finalEquity - p.capital,
      returnPct: ((finalEquity - p.capital) / p.capital) * 100,
      buyHoldReturnPct: ((bhUnits * prices[days - 1] - p.capital) / p.capital) * 100,
      maxDrawdownPct: maxDrawdown(equity),
      sharpe: sharpe(rets),
      sortino: sortino(rets),
      winRate: stats.winRate,
      profitFactor: stats.profitFactor === Infinity ? 999 : stats.profitFactor,
      totalTrades: stats.total,
      wins: stats.wins,
      losses: stats.losses,
      avgWin: stats.avgWin,
      avgLoss: stats.avgLoss,
    },
  };
}
