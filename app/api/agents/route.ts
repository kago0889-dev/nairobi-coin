import { requireUser } from "@/lib/auth";
import { runAgentHub } from "@/lib/agents";
import { refreshLivePrices } from "@/lib/livePrices";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requireUser();
    await refreshLivePrices();
    const hub = runAgentHub();
    return Response.json({ ok: true, ...hub, ts: Date.now() });
  } catch (e) {
    if (e instanceof Error && e.message === "UNAUTHORIZED") {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }
    return Response.json({ error: "Agent hub failed" }, { status: 500 });
  }
}
