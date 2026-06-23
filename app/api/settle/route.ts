import { requireUser } from "@/lib/auth";
import { settleBots, settleCopies } from "@/lib/settle";
import { resolveSignalTrades, autoCloseTriggers } from "@/lib/orderEngine";

export const dynamic = "force-dynamic";

// Polled by the Bots & Copy pages to accrue live profit/loss + resolve trades.
export async function POST() {
  try {
    const user = await requireUser();
    await settleBots(user.id);
    await settleCopies(user.id);
    await resolveSignalTrades(user.id);
    await autoCloseTriggers(user.id);
    return Response.json({ ok: true });
  } catch (e) {
    if (e instanceof Error && e.message === "UNAUTHORIZED") return Response.json({ error: "Unauthorized" }, { status: 401 });
    return Response.json({ error: "Settle failed" }, { status: 500 });
  }
}
