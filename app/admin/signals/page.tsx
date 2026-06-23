import { db } from "@/db";
import { signals } from "@/db/schema";
import { requireAdmin } from "@/lib/admin";
import { desc } from "drizzle-orm";
import AdminSignals from "@/components/AdminSignals";

export const dynamic = "force-dynamic";

export default async function AdminSignalsPage() {
  await requireAdmin();
  const list = await db.select().from(signals).orderBy(desc(signals.createdAt)).limit(200);
  return (
    <div>
      <h1 className="mb-1 text-2xl font-bold">Signals Manager</h1>
      <p className="mb-6 text-sm text-slate-400">Publish trade signals to all users and record outcomes to build a transparent, verifiable track record.</p>
      <AdminSignals signals={list} />
    </div>
  );
}
