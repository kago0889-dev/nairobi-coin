import { getQuotes } from "@/lib/market";
import { enforce } from "@/lib/rate-limit";
import { parseJson, str, ValidationError } from "@/lib/validate";
import { log } from "@/lib/logger";

export const dynamic = "force-dynamic";

const DISCLAIMER =
  "\n\n⚠️ This is educational analysis, not financial advice. No system can guarantee profits — always manage your risk.";

function localAnalysis(message: string): string {
  const q = message.toLowerCase();
  const quotes = getQuotes();

  // Try to match a symbol mentioned
  const matched = quotes.find(
    (x) =>
      q.includes(x.symbol.toLowerCase()) ||
      q.includes(x.name.toLowerCase()) ||
      q.includes(x.symbol.split("/")[0].toLowerCase())
  );

  if (matched) {
    const dir = matched.changePct >= 0 ? "bullish" : "bearish";
    const bias = matched.changePct >= 0 ? "buy-on-dips" : "sell-the-rally";
    return (
      `Here's my read on **${matched.symbol}** (${matched.name}):\n\n` +
      `• Last price: ${matched.price.toFixed(matched.price < 1 ? 4 : 2)} (${matched.changePct >= 0 ? "+" : ""}${matched.changePct.toFixed(2)}% today)\n` +
      `• Short-term momentum looks **${dir}**.\n` +
      `• Intraday range: ${matched.low.toFixed(2)} – ${matched.high.toFixed(2)}.\n\n` +
      `Strategy idea: favor a **${bias}** approach. Define your stop just beyond the opposite side of today's range, target a 1:2 risk/reward, and never risk more than 1–2% of your account on a single idea.` +
      DISCLAIMER
    );
  }

  if (q.includes("rsi")) {
    return (
      "**RSI (Relative Strength Index)** measures momentum on a 0–100 scale. Above 70 is often considered overbought, below 30 oversold. More powerful than raw levels are *divergences* — when price makes a new high but RSI doesn't, momentum may be fading." +
      DISCLAIMER
    );
  }
  if (q.includes("risk") || q.includes("position siz")) {
    return (
      "**Risk management basics:**\n• Risk a fixed % per trade (1–2% is common).\n• Position size = (Account × Risk%) ÷ (Entry − Stop distance).\n• Set daily and weekly loss limits and stop trading when hit.\n• Cap max open trades and total exposure.\nDiscipline beats prediction over the long run." +
      DISCLAIMER
    );
  }
  if (q.includes("support") || q.includes("resistance")) {
    return (
      "**Support** is a price zone where buyers tend to step in; **resistance** is where sellers appear. They flip roles once broken. Look for confluence with prior swing points, round numbers, and high-volume nodes for the strongest levels." +
      DISCLAIMER
    );
  }
  if (q.includes("trend")) {
    return (
      "To gauge **trend**, check the structure: higher highs/higher lows = uptrend; lower highs/lower lows = downtrend. Confirm with a rising/falling moving average (e.g., 50-EMA) and trade in the direction of the higher timeframe." +
      DISCLAIMER
    );
  }

  const top = [...quotes].sort((a, b) => b.changePct - a.changePct).slice(0, 3);
  return (
    "I'm your NAIROBI COIN FX AI assistant. I can explain indicators (RSI, MACD, moving averages), analyze any market we list, discuss risk management, or break down a trade idea.\n\n" +
    "**Top movers right now:**\n" +
    top.map((t) => `• ${t.symbol}: ${t.changePct >= 0 ? "+" : ""}${t.changePct.toFixed(2)}%`).join("\n") +
    "\n\nTry asking: *\"Analyze BTC/USDT\"* or *\"How should I size my position?\"*" +
    DISCLAIMER
  );
}

export async function POST(req: Request) {
  // AI endpoint can be costly (proxies to an LLM) — throttle aggressively.
  const limited = enforce(req, "ai", 15, 60_000);
  if (limited) return limited;
  try {
    const body = await parseJson(req);
    const message = str(body.message, "Message", { min: 1, max: 1000 });

    const apiKey = process.env.OPENAI_API_KEY;
    if (apiKey) {
      try {
        const quotes = getQuotes()
          .map((x) => `${x.symbol}: ${x.price.toFixed(2)} (${x.changePct.toFixed(2)}%)`)
          .join(", ");
        const res = await fetch("https://api.openai.com/v1/chat/completions", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            model: "gpt-4o-mini",
            messages: [
              {
                role: "system",
                content:
                  "You are the NAIROBI COIN FX trading AI assistant. Give clear, educational market analysis, explain indicators, and emphasize risk management. Never guarantee profits and always include a brief risk disclaimer. Current live prices: " +
                  quotes,
              },
              { role: "user", content: String(message) },
            ],
            max_tokens: 500,
            temperature: 0.6,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          const reply = data?.choices?.[0]?.message?.content;
          if (reply) return Response.json({ reply });
        }
      } catch {
        // fall through to local
      }
    }

    return Response.json({ reply: localAnalysis(String(message)) });
  } catch (e) {
    if (e instanceof ValidationError) return Response.json({ error: e.message }, { status: e.status });
    log.error("ai_error", e);
    return Response.json({ error: "AI request failed. Please try again." }, { status: 500 });
  }
}
