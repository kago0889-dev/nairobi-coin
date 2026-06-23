"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Sub = {
  id: number; userName: string; email: string; docType: string; docNumber: string;
  fullLegalName: string; dateOfBirth: string | null; fileName: string | null; fileData: string | null;
  status: string; createdAt: string | Date;
};

export default function AdminKyc({ submissions }: { submissions: Sub[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<number | null>(null);
  const [filter, setFilter] = useState("pending");
  const [preview, setPreview] = useState<string | null>(null);

  const act = async (id: number, decision: "approve" | "reject") => {
    setBusy(id);
    try {
      await fetch("/api/admin/kyc", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, decision }) });
      router.refresh();
    } finally { setBusy(null); }
  };

  const filtered = submissions.filter((s) => filter === "all" || s.status === filter);
  const badge = (s: string) => s === "approved" ? "bg-emerald-500/15 text-emerald-400" : s === "rejected" ? "bg-red-500/15 text-red-400" : "bg-amber-500/15 text-amber-400";

  return (
    <div>
      <div className="mb-4 flex gap-2">
        {["pending", "approved", "rejected", "all"].map((f) => (
          <button key={f} onClick={() => setFilter(f)} className={`rounded-full px-4 py-1.5 text-sm capitalize ${filter === f ? "gold-btn" : "bg-white/5 text-slate-300 hover:bg-white/10"}`}>{f}</button>
        ))}
      </div>
      <div className="glass overflow-x-auto rounded-2xl p-4">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs uppercase text-slate-500">
              <th className="py-2 pr-4">User</th>
              <th className="py-2 pr-4">Document</th>
              <th className="py-2 pr-4">Legal Name</th>
              <th className="py-2 pr-4">Status</th>
              <th className="py-2 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr><td colSpan={5} className="py-8 text-center text-slate-500">No submissions.</td></tr>
            ) : filtered.map((s) => (
              <tr key={s.id} className="border-t border-white/5">
                <td className="py-2.5 pr-4">
                  <div className="font-medium">{s.userName}</div>
                  <div className="text-xs text-slate-500">{s.email}</div>
                </td>
                <td className="py-2.5 pr-4">
                  <div className="capitalize">{s.docType.replace("_", " ")}</div>
                  <div className="text-xs text-slate-500">#{s.docNumber}</div>
                  {s.fileData ? (
                    <button onClick={() => setPreview(s.fileData)} className="mt-1 text-xs text-[var(--gold)] hover:underline">View document</button>
                  ) : s.fileName ? <div className="text-xs text-slate-500">{s.fileName}</div> : null}
                </td>
                <td className="py-2.5 pr-4">
                  <div>{s.fullLegalName}</div>
                  <div className="text-xs text-slate-500">{s.dateOfBirth}</div>
                </td>
                <td className="py-2.5 pr-4"><span className={`rounded px-2 py-0.5 text-xs capitalize ${badge(s.status)}`}>{s.status}</span></td>
                <td className="py-2.5 text-right">
                  {s.status === "pending" ? (
                    <div className="flex justify-end gap-2">
                      <button onClick={() => act(s.id, "approve")} disabled={busy === s.id} className="rounded-lg bg-emerald-500/20 px-3 py-1 text-xs text-emerald-400 hover:bg-emerald-500/30 disabled:opacity-50">Approve</button>
                      <button onClick={() => act(s.id, "reject")} disabled={busy === s.id} className="rounded-lg bg-red-500/20 px-3 py-1 text-xs text-red-400 hover:bg-red-500/30 disabled:opacity-50">Reject</button>
                    </div>
                  ) : <span className="text-xs text-slate-600">—</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {preview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4" onClick={() => setPreview(null)}>
          <div className="max-h-[90vh] max-w-2xl overflow-auto" onClick={(e) => e.stopPropagation()}>
            {preview.startsWith("data:image") ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={preview} alt="KYC document" className="rounded-xl" />
            ) : (
              <div className="glass rounded-xl p-6 text-center text-slate-300">
                <p>Document attached ({preview.startsWith("data:application/pdf") ? "PDF" : "file"}).</p>
                <a href={preview} download className="mt-3 inline-block gold-btn rounded-lg px-4 py-2 text-sm">Download</a>
              </div>
            )}
            <button onClick={() => setPreview(null)} className="mt-3 w-full rounded-lg bg-white/10 py-2 text-sm">Close</button>
          </div>
        </div>
      )}
    </div>
  );
}
