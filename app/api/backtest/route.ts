import { requireUser } from "@/lib/auth";
import { runBacktest, STRATEGIES, type Strategy } from "@/lib/backtest";
import { MARKETS } from "@/lib/market";
import { enforce } from "@/lib/rate-limit";
import { parseJson, num, oneOf, ValidationError } from "@/lib/validate";
import { log } from "@/lib/logger";

const SYMBOLS = MARKETS.map((m) => m.symbol);
const STRATEGY_IDS = STRATEGIES.map((s) => s.id) as Strategy[];

export async function POST(req: Request) {
  const limited = enforce(req, "backtest", 20, 60_000);
  if (limited) return limited;
  try {
    await requireUser();
    const body = await parseJson(req);
    const symbol = oneOf(body.symbol, "Symbol", SYMBOLS);
    const strategy = oneOf(body.strategy, "Strategy", STRATEGY_IDS);
    const days = Math.round(num(body.days ?? 180, "Days", { min: 20, max: 365 }));
    const capital = num(body.capital ?? 10000, "Capital", { min: 100, max: 10_000_000 });
    const feePct = num(body.feePct ?? 0.1, "Fee", { min: 0, max: 5 });
    const slippagePct = num(body.slippagePct ?? 0.05, "Slippage", { min: 0, max: 5 });

    const result = runBacktest({ symbol, strategy, days, capital, feePct, slippagePct });
    log.audit("backtest_run", { symbol, strategy, days });
    return Response.json({ ok: true, result });
  } catch (e) {
    if (e instanceof ValidationError) return Response.json({ error: e.message }, { status: e.status });
    if (e instanceof Error && e.message === "UNAUTHORIZED") {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }
    log.error("backtest_error", e);
    return Response.json({ error: "Backtest failed. Please try again." }, { status: 500 });
  }
}
