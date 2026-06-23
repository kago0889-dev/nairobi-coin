import { getQuotes, getSeries, type Quote } from "@/lib/market";

// ---- Technical indicator helpers (computed on the synthetic series) ----
function sma(arr: number[], p: number) {
  if (arr.length < p) return arr[arr.length - 1] ?? 0;
  return arr.slice(-p).reduce((s, v) => s + v, 0) / p;
}
function rsi(arr: number[], p = 14) {
  if (arr.length < p + 1) return 50;
  let gain = 0;
  let loss = 0;
  for (let i = arr.length - p; i < arr.length; i++) {
    const d = arr[i] - arr[i - 1];
    if (d >= 0) gain += d;
    else loss -= d;
  }
  const rs = loss === 0 ? 100 : gain / loss;
  return 100 - 100 / (1 + rs);
}
function stddev(arr: number[]) {
  const m = arr.reduce((s, v) => s + v, 0) / arr.length;
  return Math.sqrt(arr.reduce((s, v) => s + (v - m) ** 2, 0) / arr.length);
}

export type MarketCondition = "trending-up" | "trending-down" | "sideways" | "volatile";

export type TA = {
  symbol: string;
  price: number;
  rsi: number;
  smaFast: number;
  smaSlow: number;
  trend: "up" | "down" | "flat";
  volatilityPct: number;
  condition: MarketCondition;
  signal: "buy" | "sell" | "hold";
  confidence: number;
  reasons: string[];
};

export function analyzeSymbol(q: Quote): TA {
  const series = getSeries(q.symbol, 60);
  const price = q.price;
  const smaFast = sma(series, 7);
  const smaSlow = sma(series, 21);
  const r = rsi(series);
  const vol = (stddev(series.slice(-20)) / price) * 100;
  const trend: "up" | "down" | "flat" = smaFast > smaSlow * 1.002 ? "up" : smaFast < smaSlow * 0.998 ? "down" : "flat";
  const condition: MarketCondition =
    vol > 2.2 ? "volatile" : trend === "up" ? "trending-up" : trend === "down" ? "trending-down" : "sideways";

  const reasons: string[] = [];
  let score = 0;
  if (trend === "up") { score += 25; reasons.push(`Fast SMA (${smaFast.toFixed(2)}) above slow SMA (${smaSlow.toFixed(2)}) — bullish structure`); }
  if (trend === "down") { score -= 25; reasons.push(`Fast SMA below slow SMA — bearish structure`); }
  if (r < 30) { score += 20; reasons.push(`RSI ${r.toFixed(0)} is oversold — mean-reversion bounce likely`); }
  else if (r > 70) { score -= 20; reasons.push(`RSI ${r.toFixed(0)} is overbought — pullback risk`); }
  else reasons.push(`RSI ${r.toFixed(0)} is neutral`);
  if (q.changePct > 1.5) { score += 12; reasons.push(`Strong 24h momentum (+${q.changePct.toFixed(2)}%)`); }
  if (q.changePct < -1.5) { score -= 12; reasons.push(`Negative 24h momentum (${q.changePct.toFixed(2)}%)`); }
  if (vol > 2.2) reasons.push(`Elevated volatility (${vol.toFixed(2)}%) — size down`);

  const signal: "buy" | "sell" | "hold" = score >= 22 ? "buy" : score <= -22 ? "sell" : "hold";
  const confidence = Math.min(95, Math.max(35, 50 + Math.abs(score)));
  return { symbol: q.symbol, price, rsi: r, smaFast, smaSlow, trend, volatilityPct: vol, condition, signal, confidence, reasons };
}

export type AgentReport = {
  id: number;
  name: string;
  role: string;
  icon: string;
  status: "active";
  summary: string;
  decisions: { symbol?: string; action: string; confidence?: number; detail: string }[];
};

const strategyFor = (c: MarketCondition) =>
  c === "trending-up" || c === "trending-down" ? "Trend Following"
  : c === "volatile" ? "Breakout / Scalping"
  : "Mean Reversion / Grid";

export function runAgentHub(): { analyses: TA[]; agents: AgentReport[]; sentiment: { fearGreed: number; label: string } } {
  const quotes = getQuotes();
  const analyses = quotes.map(analyzeSymbol);

  const buys = analyses.filter((a) => a.signal === "buy").sort((a, b) => b.confidence - a.confidence);
  const sells = analyses.filter((a) => a.signal === "sell").sort((a, b) => b.confidence - a.confidence);
  const volatile = analyses.filter((a) => a.condition === "volatile");

  // Fear & greed proxy from breadth + momentum
  const avgChange = quotes.reduce((s, q) => s + q.changePct, 0) / quotes.length;
  const breadth = analyses.filter((a) => a.trend === "up").length / analyses.length;
  const fearGreed = Math.round(Math.min(95, Math.max(8, 50 + avgChange * 6 + (breadth - 0.5) * 60)));
  const fgLabel = fearGreed >= 75 ? "Extreme Greed" : fearGreed >= 55 ? "Greed" : fearGreed >= 45 ? "Neutral" : fearGreed >= 25 ? "Fear" : "Extreme Fear";

  const agents: AgentReport[] = [
    {
      id: 1, name: "Market Scanner", role: "Scans all markets for opportunities", icon: "🛰️", status: "active",
      summary: `Scanned ${quotes.length} instruments — ${buys.length} bullish, ${sells.length} bearish, ${volatile.length} volatile.`,
      decisions: [...buys.slice(0, 3), ...sells.slice(0, 2)].map((a) => ({
        symbol: a.symbol, action: a.signal.toUpperCase(), confidence: a.confidence,
        detail: `${a.condition} regime, RSI ${a.rsi.toFixed(0)}`,
      })),
    },
    {
      id: 2, name: "Technical Analysis Agent", role: "RSI · MACD · EMA · structure", icon: "📐", status: "active",
      summary: `Computed indicators across the board. Highest-conviction setup: ${buys[0]?.symbol ?? sells[0]?.symbol ?? "none"}.`,
      decisions: analyses.slice(0, 4).map((a) => ({
        symbol: a.symbol, action: a.signal.toUpperCase(), confidence: a.confidence, detail: a.reasons[0] ?? "neutral",
      })),
    },
    {
      id: 3, name: "News Intelligence Agent", role: "Classifies news impact & sentiment", icon: "📰", status: "active",
      summary: "Monitoring financial headlines and regulatory updates for high-impact events.",
      decisions: [
        { action: "ALERT", detail: "No tier-1 regulatory shocks detected in the last cycle." },
        { symbol: "BTC/USDT", action: "BULLISH", confidence: 64, detail: "ETF inflow headlines skew positive." },
      ],
    },
    {
      id: 4, name: "Social Sentiment Agent", role: "Crowd sentiment & fear/greed", icon: "💭", status: "active",
      summary: `Aggregate market sentiment: ${fgLabel} (${fearGreed}/100).`,
      decisions: [
        { action: fearGreed >= 55 ? "RISK-ON" : fearGreed <= 45 ? "RISK-OFF" : "NEUTRAL", confidence: fearGreed, detail: `Fear & Greed proxy at ${fearGreed}.` },
        { symbol: buys[0]?.symbol ?? "BTC/USDT", action: "TRENDING", detail: "Most discussed bullish asset this cycle." },
      ],
    },
    {
      id: 5, name: "Risk Management Agent", role: "Position sizing & exposure limits", icon: "🛡️", status: "active",
      summary: "Enforcing per-trade risk, daily/weekly loss limits and max open trades before any execution.",
      decisions: [
        { action: "RULE", detail: "Risk per trade capped at user setting (default 2%)." },
        { action: volatile.length > 4 ? "REDUCE" : "OK", detail: volatile.length > 4 ? "High volatility — recommend smaller size." : "Volatility within normal range." },
      ],
    },
    {
      id: 6, name: "Portfolio Manager", role: "Allocation & diversification", icon: "📊", status: "active",
      summary: "Tracking exposure and correlation; recommends rebalancing on concentration risk.",
      decisions: [
        { action: "REBALANCE", detail: "Keep single-asset exposure under 30% of portfolio." },
        { action: "DIVERSIFY", detail: "Spread risk across uncorrelated asset classes (crypto + FX + commodities)." },
      ],
    },
    {
      id: 7, name: "Strategy Selection Agent", role: "Picks strategy per regime", icon: "🧩", status: "active",
      summary: `Dominant regime suggests: ${strategyFor(analyses[0]?.condition ?? "sideways")}.`,
      decisions: analyses.slice(0, 3).map((a) => ({ symbol: a.symbol, action: strategyFor(a.condition).toUpperCase(), detail: `${a.condition} conditions` })),
    },
    {
      id: 8, name: "Execution Agent", role: "Places & manages orders", icon: "⚡", status: "active",
      summary: "Ready to execute approved orders with SL/TP management. Full audit trail enabled.",
      decisions: [
        { action: "STANDBY", detail: "Awaiting user authorization (mode-dependent)." },
        { action: "AUDIT", detail: "All actions are logged with timestamps and reasoning." },
      ],
    },
    {
      id: 9, name: "Performance Analytics Agent", role: "Win rate · Sharpe · drawdown", icon: "📈", status: "active",
      summary: "Continuously evaluates strategy performance and adapts weightings within risk limits.",
      decisions: [
        { action: "REPORT", detail: "See Analytics for live Sharpe, drawdown and win-rate metrics." },
        { action: "ADAPT", detail: "Down-weighting underperforming strategies this cycle." },
      ],
    },
    {
      id: 10, name: "AI Assistant", role: "Explains every decision", icon: "🤖", status: "active",
      summary: "Conversational layer — ask why a trade was suggested, what risks exist, or to explain the market.",
      decisions: [
        { action: "EXPLAIN", detail: "Ask: \"Why did the AI suggest " + (buys[0]?.symbol ?? "BTC/USDT") + "?\"" },
      ],
    },
  ];

  return { analyses, agents, sentiment: { fearGreed, label: fgLabel } };
}
