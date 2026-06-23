import { db } from "@/db";
import { users } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { parseJson, oneOf, ValidationError } from "@/lib/validate";
import { log } from "@/lib/logger";
import { eq } from "drizzle-orm";

// Switch between LIVE (real funds) and DEMO (virtual practice) account modes.
export async function POST(req: Request) {
  try {
    const user = await requireUser();
    const body = await parseJson(req);
    const mode = oneOf(body.mode, "Mode", ["live", "demo"] as const);
    await db.update(users).set({ accountMode: mode }).where(eq(users.id, user.id));
    log.audit("account_mode_changed", { userId: user.id, mode });
    return Response.json({ ok: true, mode });
  } catch (e) {
    if (e instanceof ValidationError) return Response.json({ error: e.message }, { status: e.status });
    if (e instanceof Error && e.message === "UNAUTHORIZED") return Response.json({ error: "Unauthorized" }, { status: 401 });
    return Response.json({ error: "Could not switch mode" }, { status: 500 });
  }
}
