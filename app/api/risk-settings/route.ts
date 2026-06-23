import { db } from "@/db";
import { riskSettings, users } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { parseJson, num, oneOf, ValidationError } from "@/lib/validate";
import { eq } from "drizzle-orm";

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    const body = await parseJson(req);

    if (body.aiMode !== undefined) {
      const aiMode = oneOf(body.aiMode, "AI mode", ["signal", "assisted", "auto"] as const);
      await db.update(users).set({ aiMode }).where(eq(users.id, user.id));
    }

    const maxRiskPerTrade = num(body.maxRiskPerTrade ?? 2, "Max risk per trade", { min: 0.1, max: 20 });
    const dailyLossLimit = num(body.dailyLossLimit ?? 500, "Daily loss limit", { min: 10, max: 1_000_000 });
    const weeklyLossLimit = num(body.weeklyLossLimit ?? 2000, "Weekly loss limit", { min: 10, max: 5_000_000 });
    const maxDrawdown = num(body.maxDrawdown ?? 25, "Max drawdown", { min: 1, max: 90 });
    const maxOpenTrades = Math.round(num(body.maxOpenTrades ?? 10, "Max open trades", { min: 1, max: 100 }));
    const maxLeverage = Math.round(num(body.maxLeverage ?? 20, "Max leverage", { min: 1, max: 125 }));

    const vals = {
      maxRiskPerTrade: maxRiskPerTrade.toFixed(2),
      dailyLossLimit: dailyLossLimit.toFixed(2),
      weeklyLossLimit: weeklyLossLimit.toFixed(2),
      maxDrawdown: maxDrawdown.toFixed(2),
      maxOpenTrades,
      maxLeverage,
    };

    const existing = await db.select().from(riskSettings).where(eq(riskSettings.userId, user.id)).limit(1);
    if (existing.length > 0) await db.update(riskSettings).set(vals).where(eq(riskSettings.userId, user.id));
    else await db.insert(riskSettings).values({ userId: user.id, ...vals });

    return Response.json({ ok: true });
  } catch (e) {
    if (e instanceof ValidationError) return Response.json({ error: e.message }, { status: e.status });
    if (e instanceof Error && e.message === "UNAUTHORIZED") return Response.json({ error: "Unauthorized" }, { status: 401 });
    return Response.json({ error: "Failed to save settings" }, { status: 500 });
  }
}
