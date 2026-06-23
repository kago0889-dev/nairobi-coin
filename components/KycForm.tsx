"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Submission = { id: number; docType: string; status: string; createdAt: string | Date; fileName: string | null };

export default function KycForm({ kycStatus, submissions }: { kycStatus: string; submissions: Submission[] }) {
  const router = useRouter();
  const [docType, setDocType] = useState("passport");
  const [docNumber, setDocNumber] = useState("");
  const [fullLegalName, setFullLegalName] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [fileName, setFileName] = useState("");
  const [fileData, setFileData] = useState("");
  const [msg, setMsg] = useState<{ t: "ok" | "err"; m: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const onFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    if (f.size > 4_000_000) { setMsg({ t: "err", m: "File too large (max 4MB)." }); return; }
    setFileName(f.name);
    const reader = new FileReader();
    reader.onload = () => setFileData(String(reader.result).slice(0, 400_000));
    reader.readAsDataURL(f);
  };

  const submit = async () => {
    setBusy(true); setMsg(null);
    try {
      const res = await fetch("/api/kyc", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ docType, docNumber, fullLegalName, dateOfBirth, fileName, fileData }),
      });
      const data = await res.json();
      if (!res.ok) setMsg({ t: "err", m: data.error || "Failed" });
      else { setMsg({ t: "ok", m: data.message }); router.refresh(); }
    } catch { setMsg({ t: "err", m: "Network error" }); }
    finally { setBusy(false); }
  };

  const badge = (s: string) =>
    s === "verified" || s === "approved" ? "bg-emerald-500/15 text-emerald-400"
    : s === "pending" ? "bg-amber-500/15 text-amber-400" : "bg-white/10 text-slate-400";

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="glass rounded-2xl p-5">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="font-semibold">Identity Verification</h3>
          <span className={`rounded-full px-2.5 py-0.5 text-xs capitalize ${badge(kycStatus)}`}>{kycStatus}</span>
        </div>
        {kycStatus === "verified" ? (
          <p className="text-sm text-slate-400">✅ Your identity is verified. You have full access to withdrawals and higher limits.</p>
        ) : (
          <div className="space-y-3">
            <div>
              <label className="text-xs text-slate-400">Document Type</label>
              <select value={docType} onChange={(e) => setDocType(e.target.value)} className="mt-1 w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm outline-none focus:border-[var(--gold)]">
                <option value="passport">Passport</option>
                <option value="national_id">National ID</option>
                <option value="drivers_license">Driver&apos;s License</option>
              </select>
            </div>
            <div>
              <label className="text-xs text-slate-400">Full Legal Name</label>
              <input value={fullLegalName} onChange={(e) => setFullLegalName(e.target.value)} className="mt-1 w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm outline-none focus:border-[var(--gold)]" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-slate-400">Document Number</label>
                <input value={docNumber} onChange={(e) => setDocNumber(e.target.value)} className="mt-1 w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm outline-none focus:border-[var(--gold)]" />
              </div>
              <div>
                <label className="text-xs text-slate-400">Date of Birth</label>
                <input type="date" value={dateOfBirth} onChange={(e) => setDateOfBirth(e.target.value)} className="mt-1 w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm outline-none focus:border-[var(--gold)]" />
              </div>
            </div>
            <div>
              <label className="text-xs text-slate-400">Upload Document (image/PDF, max 4MB)</label>
              <input type="file" accept="image/*,.pdf" onChange={onFile} className="mt-1 w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-white/10 file:px-3 file:py-1 file:text-slate-200 outline-none" />
              {fileName && <p className="mt-1 text-xs text-emerald-400">Attached: {fileName}</p>}
            </div>
            {msg && <div className={`rounded-lg p-2.5 text-sm ${msg.t === "ok" ? "bg-emerald-500/10 text-emerald-400" : "bg-red-500/10 text-red-400"}`}>{msg.m}</div>}
            <button onClick={submit} disabled={busy} className="w-full gold-btn rounded-xl py-2.5 text-sm disabled:opacity-60">{busy ? "Submitting…" : "Submit for Review"}</button>
            <p className="text-xs text-slate-500">Your documents are encrypted and handled per our AML/KYC policy.</p>
          </div>
        )}
      </div>

      <div className="glass rounded-2xl p-5">
        <h3 className="mb-3 font-semibold">Submission History</h3>
        {submissions.length === 0 ? (
          <div className="py-8 text-center text-sm text-slate-500">No submissions yet.</div>
        ) : (
          <div className="space-y-2">
            {submissions.map((s) => (
              <div key={s.id} className="flex items-center justify-between rounded-lg bg-white/5 p-3 text-sm">
                <div>
                  <div className="font-medium capitalize">{s.docType.replace("_", " ")}</div>
                  <div className="text-xs text-slate-500">{new Date(s.createdAt).toLocaleString()}</div>
                </div>
                <span className={`rounded px-2 py-0.5 text-xs capitalize ${badge(s.status)}`}>{s.status}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
