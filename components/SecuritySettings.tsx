"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Risk = {
  maxRiskPerTrade: string; dailyLossLimit: string; weeklyLossLimit: string;
  maxDrawdown: string; maxOpenTrades: number; maxLeverage: number;
};

export default function SecuritySettings({
  twoFactorEnabled, emailVerified, aiMode, risk,
}: {
  twoFactorEnabled: boolean; emailVerified: boolean; aiMode: string; risk: Risk;
}) {
  const router = useRouter();

  // 2FA
  const [setup, setSetup] = useState<{ secret: string; otpauth: string } | null>(null);
  const [code, setCode] = useState("");
  const [twoFaMsg, setTwoFaMsg] = useState("");

  // email
  const [emailMsg, setEmailMsg] = useState("");
  const [verifyLink, setVerifyLink] = useState("");

  // ai mode + risk
  const [mode, setMode] = useState(aiMode);
  const [form, setForm] = useState<Risk>(risk);
  const [riskMsg, setRiskMsg] = useState("");
  const [busy, setBusy] = useState(false);

  const begin2fa = async () => {
    setTwoFaMsg("");
    const res = await fetch("/api/2fa", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "setup" }) });
    const data = await res.json();
    if (res.ok) setSetup({ secret: data.secret, otpauth: data.otpauth });
  };
  const enable2fa = async () => {
    const res = await fetch("/api/2fa", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "enable", token: code }) });
    const data = await res.json();
    if (!res.ok) setTwoFaMsg(data.error || "Failed");
    else { setSetup(null); setCode(""); router.refresh(); }
  };
  const disable2fa = async () => {
    await fetch("/api/2fa", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "disable" }) });
    router.refresh();
  };

  const sendVerify = async () => {
    setEmailMsg("");
    const res = await fetch("/api/verify-email", { method: "POST" });
    const data = await res.json();
    if (res.ok && data.link) { setVerifyLink(data.link); setEmailMsg("Verification link generated (in production this is emailed):"); }
    else setEmailMsg(data.message || "Done");
  };

  const saveRisk = async () => {
    setBusy(true); setRiskMsg("");
    try {
      const res = await fetch("/api/risk-settings", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ aiMode: mode, ...form }),
      });
      const data = await res.json();
      if (!res.ok) setRiskMsg(data.error || "Failed");
      else { setRiskMsg("Settings saved ✓"); router.refresh(); }
    } finally { setBusy(false); }
  };

  const setR = (k: keyof Risk, v: string) => setForm((f) => ({ ...f, [k]: v }));

  const modes = [
    { id: "signal", name: "Signal Mode", desc: "AI only recommends. You execute manually." },
    { id: "assisted", name: "Assisted Mode", desc: "AI prepares orders for your approval." },
    { id: "auto", name: "Automated Mode", desc: "AI executes within your risk rules." },
  ];

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      {/* 2FA */}
      <div className="glass rounded-2xl p-5">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold">🔐 Two-Factor Authentication</h3>
          <span className={`rounded-full px-2.5 py-0.5 text-xs ${twoFactorEnabled ? "bg-emerald-500/15 text-emerald-400" : "bg-white/10 text-slate-400"}`}>
            {twoFactorEnabled ? "Enabled" : "Disabled"}
          </span>
        </div>
        {twoFactorEnabled ? (
          <div className="mt-4">
            <p className="text-sm text-slate-400">Your account is protected with TOTP 2FA.</p>
            <button onClick={disable2fa} className="mt-3 rounded-xl bg-white/5 px-4 py-2 text-sm hover:bg-white/10">Disable 2FA</button>
          </div>
        ) : setup ? (
          <div className="mt-4 space-y-3">
            <p className="text-sm text-slate-400">Add this secret to Google Authenticator / Authy:</p>
            <div className="rounded-lg bg-black/30 p-3 font-mono text-sm break-all text-[var(--gold)]">{setup.secret}</div>
            <p className="text-xs text-slate-500">Scan or paste this secret into your authenticator app, then enter the 6-digit code it shows.</p>
            <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Enter 6-digit code" maxLength={6} className="w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm tabular-nums outline-none focus:border-[var(--gold)]" />
            {twoFaMsg && <div className="text-sm text-red-400">{twoFaMsg}</div>}
            <button onClick={enable2fa} className="w-full gold-btn rounded-xl py-2.5 text-sm">Verify &amp; Enable</button>
          </div>
        ) : (
          <div className="mt-4">
            <p className="text-sm text-slate-400">Protect your account with time-based one-time passwords.</p>
            <button onClick={begin2fa} className="mt-3 gold-btn rounded-xl px-4 py-2 text-sm">Set Up 2FA</button>
          </div>
        )}
      </div>

      {/* Email verification */}
      <div className="glass rounded-2xl p-5">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold">📧 Email Verification</h3>
          <span className={`rounded-full px-2.5 py-0.5 text-xs ${emailVerified ? "bg-emerald-500/15 text-emerald-400" : "bg-amber-500/15 text-amber-400"}`}>
            {emailVerified ? "Verified" : "Unverified"}
          </span>
        </div>
        {emailVerified ? (
          <p className="mt-4 text-sm text-slate-400">Your email address is verified. ✓</p>
        ) : (
          <div className="mt-4">
            <p className="text-sm text-slate-400">Verify your email to unlock withdrawals and higher limits.</p>
            <button onClick={sendVerify} className="mt-3 gold-btn rounded-xl px-4 py-2 text-sm">Send Verification</button>
            {emailMsg && <p className="mt-3 text-sm text-slate-400">{emailMsg}</p>}
            {verifyLink && <a href={verifyLink} className="mt-1 block break-all text-sm text-[var(--gold)] hover:underline">{verifyLink}</a>}
          </div>
        )}
      </div>

      {/* AI mode + risk settings */}
      <div className="glass rounded-2xl p-5 lg:col-span-2">
        <h3 className="font-semibold">🤖 AI Trading Mode &amp; Risk Controls</h3>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {modes.map((m) => (
            <button key={m.id} onClick={() => setMode(m.id)} className={`rounded-xl border p-4 text-left transition ${mode === m.id ? "border-[var(--gold)] bg-[var(--gold)]/10" : "border-white/10 bg-white/5 hover:bg-white/10"}`}>
              <div className="font-medium">{m.name}</div>
              <div className="mt-1 text-xs text-slate-400">{m.desc}</div>
            </button>
          ))}
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-3">
          <div>
            <label className="text-xs text-slate-400">Max Risk / Trade (%)</label>
            <input value={form.maxRiskPerTrade} onChange={(e) => setR("maxRiskPerTrade", e.target.value)} className="mt-1 w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm tabular-nums outline-none focus:border-[var(--gold)]" />
          </div>
          <div>
            <label className="text-xs text-slate-400">Daily Loss Limit ($)</label>
            <input value={form.dailyLossLimit} onChange={(e) => setR("dailyLossLimit", e.target.value)} className="mt-1 w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm tabular-nums outline-none focus:border-[var(--gold)]" />
          </div>
          <div>
            <label className="text-xs text-slate-400">Weekly Loss Limit ($)</label>
            <input value={form.weeklyLossLimit} onChange={(e) => setR("weeklyLossLimit", e.target.value)} className="mt-1 w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm tabular-nums outline-none focus:border-[var(--gold)]" />
          </div>
          <div>
            <label className="text-xs text-slate-400">Max Drawdown (%)</label>
            <input value={form.maxDrawdown} onChange={(e) => setR("maxDrawdown", e.target.value)} className="mt-1 w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm tabular-nums outline-none focus:border-[var(--gold)]" />
          </div>
          <div>
            <label className="text-xs text-slate-400">Max Open Trades</label>
            <input value={String(form.maxOpenTrades)} onChange={(e) => setR("maxOpenTrades", e.target.value)} className="mt-1 w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm tabular-nums outline-none focus:border-[var(--gold)]" />
          </div>
          <div>
            <label className="text-xs text-slate-400">Max Leverage</label>
            <input value={String(form.maxLeverage)} onChange={(e) => setR("maxLeverage", e.target.value)} className="mt-1 w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm tabular-nums outline-none focus:border-[var(--gold)]" />
          </div>
        </div>
        {riskMsg && <div className="mt-3 text-sm text-emerald-400">{riskMsg}</div>}
        <button onClick={saveRisk} disabled={busy} className="mt-4 gold-btn rounded-xl px-6 py-2.5 text-sm disabled:opacity-60">{busy ? "Saving…" : "Save Settings"}</button>
      </div>
    </div>
  );
}
