import { getQuotes } from "@/lib/market";
import { refreshLivePrices, liveStatus } from "@/lib/livePrices";

export const dynamic = "force-dynamic";

export async function GET() {
  // Best-effort: pull real crypto prices (cached 60s) before computing quotes.
  await refreshLivePrices();
  return Response.json({ quotes: getQuotes(), live: liveStatus(), ts: Date.now() });
}
