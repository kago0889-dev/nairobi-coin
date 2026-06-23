"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type Trader = { id: number; name: string; roi: string; winRate: string; drawdown: string; followers: number; totalAssets: string; strategy: string | null; bio: string | null; minCopy: string };
type Follow = { id: number; traderId: number; allocation: string; profit: string; status: string };

export default function CopyGrid({ traders, follows }: { traders: Trader[]; follows: Follow[] }) {
  const router = useRouter();
  const [active, setActive] = useState<number | null>(null);
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ id: number; t: "ok" | "err"; m: string } | null>(null);

  // Poll settle so active copies accrue live P/L.
  useEffect(() => {
    if (follows.filter((f) => f.status === "active").length === 0) return;
    const t = setInterval(async () => {
      try { await fetch("/api/settle", { method: "POST" }); router.refresh(); } catch { /* ignore */ }
    }, 9000);
    return () => clearInterval(t);
  }, [follows, router]);

  const follow = async (t: Trader) => {
    setBusy(true); setMsg(null);
    try {
      const res = await fetch("/api/copy", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "follow", traderId: t.id, allocation: amount }),
      });
      const data = await res.json();
      if (!res.ok) setMsg({ id: t.id, t: "err", m: data.error || "Failed" });
      else { setMsg({ id: t.id, t: "ok", m: "Now copying! Profits will settle to your wallet." }); setActive(null); setAmount(""); router.refresh(); }
    } catch { setMsg({ id: t.id, t: "err", m: "Network error" }); }
    finally { setBusy(false); }
  };

  const stop = async (followId: number) => {
    setBusy(true);
    try {
      const res = await fetch("/api/copy", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "stop", followId }) });
      const data = await res.json();
      if (res.ok) setMsg({ id: -1, t: "ok", m: `Stopped — $${data.returned?.toFixed?.(2) ?? ""} capital returned` });
      router.refresh();
    } finally { setBusy(false); }
  };

  const myFollow = (traderId: number) => follows.find((f) => f.traderId === traderId && f.status === "active");

  return (
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {traders.map((t) => {
        const mf = myFollow(t.id);
        const min = Number(t.minCopy);
        return (
          <div key={t.id} className="glass card-hover rounded-2xl p-5">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-full gold-btn text-lg font-bold">{t.name.charAt(0)}</div>
              <div>
                <div className="font-semibold">{t.name}</div>
                <div className="text-xs text-slate-500">{t.strategy} · {t.followers.toLocaleString()} followers</div>
              </div>
              <span className="ml-auto rounded-full bg-[var(--gold)]/15 px-2.5 py-0.5 text-xs text-[var(--gold)]">Min ${min}</span>
            </div>
            {t.bio && <p className="mt-3 text-xs text-slate-400">{t.bio}</p>}
            <div className="mt-4 grid grid-cols-4 gap-1 text-center">
              <div><div className="text-sm font-bold text-emerald-400">+{Number(t.roi).toFixed(0)}%</div><div className="text-[10px] text-slate-500">ROI</div></div>
              <div><div className="text-sm font-bold gold-text">{Number(t.winRate).toFixed(0)}%</div><div className="text-[10px] text-slate-500">Win</div></div>
              <div><div className="text-sm font-bold text-red-400">{Number(t.drawdown).toFixed(0)}%</div><div className="text-[10px] text-slate-500">DD</div></div>
              <div><div className="text-sm font-bold">${(Number(t.totalAssets) / 1000).toFixed(0)}K</div><div className="text-[10px] text-slate-500">AUM</div></div>
            </div>
            {msg?.id === t.id && <div className={`mt-3 rounded-lg p-2 text-xs ${msg.t === "ok" ? "bg-emerald-500/10 text-emerald-400" : "bg-red-500/10 text-red-400"}`}>{msg.m}</div>}
            {mf ? (
              <div className="mt-4">
                <div className="mb-2 rounded-xl bg-white/5 p-3">
                  <div className="flex items-center justify-between text-sm">
                    <span className="flex items-center gap-1.5 text-emerald-400"><span className="live-dot h-1.5 w-1.5 rounded-full bg-emerald-400" /> Copying</span>
                    <span className={`font-bold tabular-nums ${Number(mf.profit) >= 0 ? "text-emerald-400" : "text-red-400"}`}>{Number(mf.profit) >= 0 ? "+" : ""}${Number(mf.profit).toFixed(2)}</span>
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500">Allocated ${Number(mf.allocation).toFixed(2)}</div>
                </div>
                <button onClick={() => stop(mf.id)} disabled={busy} className="w-full rounded-xl bg-red-500/15 py-2 text-sm text-red-400 hover:bg-red-500/25">Stop &amp; Collect</button>
              </div>
            ) : active === t.id ? (
              <div className="mt-4 space-y-2">
                <input value={amount} onChange={(e) => setAmount(e.target.value)} placeholder={`Allocation (min $${min})`} className="w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm outline-none focus:border-[var(--gold)]" />
                <div className="grid grid-cols-2 gap-2">
                  <button onClick={() => follow(t)} disabled={busy} className="gold-btn rounded-xl py-2 text-sm disabled:opacity-60">{busy ? "…" : "Confirm"}</button>
                  <button onClick={() => setActive(null)} className="rounded-xl bg-white/5 py-2 text-sm">Cancel</button>
                </div>
              </div>
            ) : (
              <button onClick={() => { setActive(t.id); setAmount(String(min)); setMsg(null); }} className="mt-4 w-full rounded-xl gold-btn py-2.5 text-sm">Copy Trader</button>
            )}
          </div>
        );
      })}
    </div>
  );
}
