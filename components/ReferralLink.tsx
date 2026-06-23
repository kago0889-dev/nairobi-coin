"use client";

import { useState } from "react";

export default function ReferralLink({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  const link = typeof window !== "undefined" ? `${window.location.origin}/register?ref=${code}` : `/register?ref=${code}`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch { /* ignore */ }
  };

  return (
    <div className="glass rounded-2xl p-5">
      <h3 className="mb-3 font-semibold">Your Referral Link</h3>
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="flex-1 truncate rounded-xl border border-white/10 bg-black/30 px-4 py-3 text-sm text-slate-300">{link}</div>
        <button onClick={copy} className="gold-btn rounded-xl px-5 py-3 text-sm">{copied ? "Copied!" : "Copy Link"}</button>
      </div>
      <div className="mt-3 flex items-center gap-2 text-sm">
        <span className="text-slate-400">Referral code:</span>
        <span className="rounded-lg bg-[var(--gold)]/15 px-3 py-1 font-mono font-bold text-[var(--gold)]">{code}</span>
      </div>
    </div>
  );
}
