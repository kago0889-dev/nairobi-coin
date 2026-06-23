import { db } from "@/db";
import { kycSubmissions, users } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { enforce } from "@/lib/rate-limit";
import { parseJson, str, oneOf, ValidationError } from "@/lib/validate";
import { log } from "@/lib/logger";
import { and, desc, eq } from "drizzle-orm";

export async function POST(req: Request) {
  const limited = enforce(req, "kyc", 5, 60_000);
  if (limited) return limited;
  try {
    const user = await requireUser();
    const body = await parseJson(req);
    const docType = oneOf(body.docType, "Document type", ["passport", "national_id", "drivers_license"] as const);
    const docNumber = str(body.docNumber, "Document number", { min: 3, max: 80 });
    const fullLegalName = str(body.fullLegalName, "Full legal name", { min: 2, max: 200 });
    const dateOfBirth = str(body.dateOfBirth, "Date of birth", { required: false, max: 20 });
    const fileName = str(body.fileName, "File name", { required: false, max: 255 });
    // fileData is a small base64 preview; cap its size to protect the DB.
    const fileData = str(body.fileData, "File", { required: false, max: 500_000 });

    // prevent duplicate pending submissions
    const existing = await db
      .select()
      .from(kycSubmissions)
      .where(and(eq(kycSubmissions.userId, user.id), eq(kycSubmissions.status, "pending")))
      .limit(1);
    if (existing.length > 0) {
      return Response.json({ error: "You already have a pending KYC submission under review." }, { status: 409 });
    }

    await db.insert(kycSubmissions).values({ userId: user.id, docType, docNumber, fullLegalName, dateOfBirth, fileName, fileData });
    await db.update(users).set({ kycStatus: "pending" }).where(eq(users.id, user.id));
    log.audit("kyc_submitted", { userId: user.id, docType });
    return Response.json({ ok: true, message: "KYC submitted. Our compliance team will review it shortly." });
  } catch (e) {
    if (e instanceof ValidationError) return Response.json({ error: e.message }, { status: e.status });
    if (e instanceof Error && e.message === "UNAUTHORIZED") return Response.json({ error: "Unauthorized" }, { status: 401 });
    return Response.json({ error: "KYC submission failed" }, { status: 500 });
  }
}

export async function GET() {
  try {
    const user = await requireUser();
    const rows = await db.select().from(kycSubmissions).where(eq(kycSubmissions.userId, user.id)).orderBy(desc(kycSubmissions.createdAt));
    return Response.json({ submissions: rows });
  } catch {
    return Response.json({ submissions: [] });
  }
}
