import { db } from "@/db";
import { kycSubmissions, users } from "@/db/schema";
import { requireAdmin } from "@/lib/admin";
import { desc, eq } from "drizzle-orm";
import AdminKyc from "@/components/AdminKyc";

export const dynamic = "force-dynamic";

export default async function AdminKycPage() {
  await requireAdmin();
  const rows = await db
    .select({
      id: kycSubmissions.id,
      userName: users.fullName,
      email: users.email,
      docType: kycSubmissions.docType,
      docNumber: kycSubmissions.docNumber,
      fullLegalName: kycSubmissions.fullLegalName,
      dateOfBirth: kycSubmissions.dateOfBirth,
      fileName: kycSubmissions.fileName,
      fileData: kycSubmissions.fileData,
      status: kycSubmissions.status,
      createdAt: kycSubmissions.createdAt,
    })
    .from(kycSubmissions)
    .leftJoin(users, eq(kycSubmissions.userId, users.id))
    .orderBy(desc(kycSubmissions.createdAt))
    .limit(200);

  const data = rows.map((r) => ({ ...r, userName: r.userName ?? "Unknown", email: r.email ?? "" }));

  return (
    <div>
      <h1 className="mb-1 text-2xl font-bold">KYC / AML Review</h1>
      <p className="mb-6 text-sm text-slate-400">Review identity submissions. Approving sets the user&apos;s status to verified.</p>
      <AdminKyc submissions={data} />
    </div>
  );
}
