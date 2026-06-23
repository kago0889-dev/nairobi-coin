// Live crypto price integration via CoinGecko (free, no key required).
// Cached in-memory with a TTL so we never hammer the API, and we fall back
// to synthetic prices if the network call fails. This updates the `base`
// reference prices used by the synthetic quote engine in market.ts.

import { MARKETS } from "@/lib/market";
import { log } from "@/lib/logger";

const COINGECKO_IDS: Record<string, string> = {
  "BTC/USDT": "bitcoin",
  "ETH/USDT": "ethereum",
  "SOL/USDT": "solana",
  "BNB/USDT": "binancecoin",
  "XRP/USDT": "ripple",
  "ADA/USDT": "cardano",
  "DOGE/USDT": "dogecoin",
};

type Cache = { at: number; prices: Record<string, number> };
const globalForLive = globalThis as typeof globalThis & { __ncfxLivePrices?: Cache };
const TTL_MS = 60_000; // refresh at most once per minute

export async function refreshLivePrices(): Promise<Record<string, number>> {
  const cached = globalForLive.__ncfxLivePrices;
  if (cached && Date.now() - cached.at < TTL_MS) return cached.prices;

  const ids = Object.values(COINGECKO_IDS).join(",");
  try {
    const res = await fetch(
      `https://api.coingecko.com/api/v3/simple/price?ids=${ids}&vs_currencies=usd`,
      { signal: AbortSignal.timeout(4000), headers: { accept: "application/json" } }
    );
    if (!res.ok) throw new Error(`CoinGecko HTTP ${res.status}`);
    const data = (await res.json()) as Record<string, { usd: number }>;
    const prices: Record<string, number> = {};
    for (const [symbol, id] of Object.entries(COINGECKO_IDS)) {
      const px = data[id]?.usd;
      if (typeof px === "number" && px > 0) {
        prices[symbol] = px;
        // Update the live reference base used by the synthetic engine.
        const m = MARKETS.find((x) => x.symbol === symbol);
        if (m) m.base = px;
      }
    }
    globalForLive.__ncfxLivePrices = { at: Date.now(), prices };
    log.info("live_prices_refreshed", { count: Object.keys(prices).length, source: "coingecko" });
    return prices;
  } catch (e) {
    log.warn("live_prices_failed", { error: e instanceof Error ? e.message : String(e) });
    // keep last good cache if present
    if (cached) return cached.prices;
    return {};
  }
}

export function liveStatus(): { live: boolean; ageSec: number } {
  const cached = globalForLive.__ncfxLivePrices;
  if (!cached) return { live: false, ageSec: -1 };
  return { live: Date.now() - cached.at < TTL_MS * 5, ageSec: Math.round((Date.now() - cached.at) / 1000) };
}
