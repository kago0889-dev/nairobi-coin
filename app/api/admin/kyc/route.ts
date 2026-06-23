import { db } from "@/db";
import { kycSubmissions, users } from "@/db/schema";
import { requireAdmin } from "@/lib/admin";
import { parseJson, intId, oneOf, ValidationError } from "@/lib/validate";
import { log } from "@/lib/logger";
import { eq } from "drizzle-orm";

export async function POST(req: Request) {
  try {
    await requireAdmin();
    const body = await parseJson(req);
    const id = intId(body.id, "Submission");
    const decision = oneOf(body.decision, "Decision", ["approve", "reject"] as const);

    const rows = await db.select().from(kycSubmissions).where(eq(kycSubmissions.id, id)).limit(1);
    const sub = rows[0];
    if (!sub) return Response.json({ error: "Submission not found" }, { status: 404 });

    const newStatus = decision === "approve" ? "approved" : "rejected";
    await db.update(kycSubmissions).set({ status: newStatus, note: `Reviewed by admin` }).where(eq(kycSubmissions.id, id));
    await db.update(users).set({ kycStatus: decision === "approve" ? "verified" : "unverified" }).where(eq(users.id, sub.userId));
    log.audit("kyc_reviewed", { submissionId: id, decision });
    return Response.json({ ok: true });
  } catch (e) {
    if (e instanceof ValidationError) return Response.json({ error: e.message }, { status: e.status });
    if (e instanceof Error && e.message === "FORBIDDEN") return Response.json({ error: "Forbidden" }, { status: 403 });
    return Response.json({ error: "Review failed" }, { status: 500 });
  }
}
