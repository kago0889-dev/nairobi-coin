export type Market = {
  symbol: string;
  name: string;
  category: "Crypto" | "Forex" | "Commodities" | "Indices" | "Stocks";
  base: number;
};

export const MARKETS: Market[] = [
  { symbol: "BTC/USDT", name: "Bitcoin", category: "Crypto", base: 67250 },
  { symbol: "ETH/USDT", name: "Ethereum", category: "Crypto", base: 3520 },
  { symbol: "SOL/USDT", name: "Solana", category: "Crypto", base: 168 },
  { symbol: "BNB/USDT", name: "BNB", category: "Crypto", base: 605 },
  { symbol: "XRP/USDT", name: "Ripple", category: "Crypto", base: 0.61 },
  { symbol: "ADA/USDT", name: "Cardano", category: "Crypto", base: 0.45 },
  { symbol: "DOGE/USDT", name: "Dogecoin", category: "Crypto", base: 0.16 },
  { symbol: "EUR/USD", name: "Euro / US Dollar", category: "Forex", base: 1.0856 },
  { symbol: "GBP/USD", name: "Pound / US Dollar", category: "Forex", base: 1.2712 },
  { symbol: "USD/JPY", name: "US Dollar / Yen", category: "Forex", base: 151.4 },
  { symbol: "XAU/USD", name: "Gold", category: "Commodities", base: 2345 },
  { symbol: "XAG/USD", name: "Silver", category: "Commodities", base: 27.6 },
  { symbol: "WTI/USD", name: "Crude Oil", category: "Commodities", base: 81.3 },
  { symbol: "SPX500", name: "S&P 500", category: "Indices", base: 5235 },
  { symbol: "NAS100", name: "Nasdaq 100", category: "Indices", base: 18320 },
  { symbol: "AAPL", name: "Apple Inc.", category: "Stocks", base: 189.5 },
  { symbol: "TSLA", name: "Tesla Inc.", category: "Stocks", base: 248.2 },
  { symbol: "NVDA", name: "NVIDIA Corp.", category: "Stocks", base: 905.4 },
];

// Deterministic pseudo-random based on time bucket so server + refreshes look "live"
function seededWave(seed: number, t: number): number {
  return (
    Math.sin(t / 7 + seed) * 0.6 +
    Math.sin(t / 3.3 + seed * 2) * 0.3 +
    Math.sin(t / 1.7 + seed * 5) * 0.1
  );
}

export type Quote = {
  symbol: string;
  name: string;
  category: string;
  price: number;
  change: number;
  changePct: number;
  high: number;
  low: number;
  volume: number;
};

export function getQuotes(): Quote[] {
  const t = Date.now() / 1000;
  return MARKETS.map((m, i) => {
    const wave = seededWave(i + 1, t);
    const volatility = m.category === "Crypto" ? 0.018 : m.category === "Commodities" ? 0.01 : 0.006;
    const price = m.base * (1 + wave * volatility);
    const prev = m.base * (1 + seededWave(i + 1, t - 60) * volatility);
    const change = price - prev;
    const changePct = (change / prev) * 100;
    return {
      symbol: m.symbol,
      name: m.name,
      category: m.category,
      price,
      change,
      changePct,
      high: price * (1 + volatility),
      low: price * (1 - volatility),
      volume: Math.abs(wave) * m.base * 1000 + m.base * 500,
    };
  });
}

export function getQuote(symbol: string): Quote | undefined {
  return getQuotes().find((q) => q.symbol === symbol);
}

export function fmtPrice(n: number): string {
  if (n >= 1000) return n.toLocaleString("en-US", { maximumFractionDigits: 2 });
  if (n >= 1) return n.toFixed(2);
  return n.toFixed(4);
}

// Generate candlestick-ish series for sparkline charts
export function getSeries(symbol: string, points = 48): number[] {
  const m = MARKETS.find((x) => x.symbol === symbol) ?? MARKETS[0];
  const idx = MARKETS.indexOf(m);
  const t = Date.now() / 1000;
  const volatility = m.category === "Crypto" ? 0.018 : 0.008;
  const out: number[] = [];
  for (let p = points; p > 0; p--) {
    out.push(m.base * (1 + seededWave(idx + 1, t - p * 120) * volatility));
  }
  return out;
}
