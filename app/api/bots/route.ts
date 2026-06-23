import { db } from "@/db";
import { bots, userBots, transactions } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { debitAvailable, creditAvailable } from "@/lib/wallet";
import { enforce } from "@/lib/rate-limit";
import { parseJson, intId, num, ValidationError } from "@/lib/validate";
import { log } from "@/lib/logger";
import { stopBot } from "@/lib/settle";
import { eq } from "drizzle-orm";

export async function POST(req: Request) {
  const limited = enforce(req, "bots", 30, 60_000);
  if (limited) return limited;
  try {
    const user = await requireUser();
    const body = await parseJson(req);

    // Stop & collect a running bot (returns capital; profit already credited live).
    if (body.action === "stop") {
      const userBotId = intId(body.userBotId, "Bot instance id");
      const result = await stopBot(user.id, userBotId);
      if (!result.ok) return Response.json({ error: result.error }, { status: 400 });
      return Response.json({ ok: true, returned: result.returned });
    }

    const botId = intId(body.botId, "Bot id");
    const amt = num(body.investment, "Investment", { min: 1, max: 100_000_000 });

    const rows = await db.select().from(bots).where(eq(bots.id, botId)).limit(1);
    const bot = rows[0];
    if (!bot) return Response.json({ error: "Bot not found" }, { status: 404 });
    if (!bot.isActive) return Response.json({ error: "Bot is not available" }, { status: 400 });
    if (amt < Number(bot.minInvestment)) {
      return Response.json({ error: `Minimum investment is ${bot.minInvestment} USDT` }, { status: 400 });
    }

    const ok = await debitAvailable(user.id, "USDT", amt);
    if (!ok) return Response.json({ error: "Insufficient USDT balance" }, { status: 400 });

    try {
      await db.insert(userBots).values({
        userId: user.id,
        botId: bot.id,
        investment: amt.toFixed(2),
        status: "running",
      });
      await db.insert(transactions).values({
        userId: user.id,
        type: "bot",
        method: bot.name,
        asset: "USDT",
        amount: amt.toFixed(2),
        status: "completed",
        note: `Activated ${bot.name} (${bot.type} bot)`,
      });
      log.audit("bot_activated", { userId: user.id, botId: bot.id, amount: amt });
      return Response.json({ ok: true });
    } catch (inner) {
      await creditAvailable(user.id, "USDT", amt);
      throw inner;
    }
  } catch (e) {
    if (e instanceof ValidationError) return Response.json({ error: e.message }, { status: e.status });
    if (e instanceof Error && e.message === "UNAUTHORIZED") {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }
    log.error("bot_error", e);
    return Response.json({ error: "Bot activation failed. Please try again." }, { status: 500 });
  }
}
