import { db } from "@/db";
import { sql } from "drizzle-orm";
import { log } from "@/lib/logger";

export const dynamic = "force-dynamic";

const startedAt = Date.now();

export async function GET() {
  const t0 = Date.now();
  try {
    await db.execute(sql`select 1`);
    return Response.json({
      ok: true,
      status: "healthy",
      db: "connected",
      dbLatencyMs: Date.now() - t0,
      uptimeSec: Math.floor((Date.now() - startedAt) / 1000),
      ts: new Date().toISOString(),
    });
  } catch (e) {
    log.error("healthcheck_failed", e);
    // Never leak internal error details to the caller.
    return Response.json({ ok: false, status: "unhealthy", db: "error" }, { status: 500 });
  }
}
