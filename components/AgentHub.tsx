"use client";

import { useEffect, useState } from "react";

type Decision = { symbol?: string; action: string; confidence?: number; detail: string };
type Agent = { id: number; name: string; role: string; icon: string; status: string; summary: string; decisions: Decision[] };
type TA = { symbol: string; price: number; rsi: number; trend: string; condition: string; signal: string; confidence: number; reasons: string[] };
type Hub = { agents: Agent[]; analyses: TA[]; sentiment: { fearGreed: number; label: string } };

const actionColor = (a: string) => {
  const u = a.toUpperCase();
  if (["BUY", "BULLISH", "RISK-ON", "OK"].includes(u)) return "bg-emerald-500/15 text-emerald-400";
  if (["SELL", "BEARISH", "RISK-OFF", "BLOCK", "REDUCE"].includes(u)) return "bg-red-500/15 text-red-400";
  return "bg-white/10 text-slate-300";
};

export default function AgentHub() {
  const [hub, setHub] = useState<Hub | null>(null);
  const [updated, setUpdated] = useState<Date | null>(null);

  const load = async () => {
    try {
      const res = await fetch("/api/agents");
      const data = await res.json();
      if (data.ok) { setHub(data); setUpdated(new Date()); }
    } catch { /* ignore */ }
  };

  useEffect(() => {
    load();
    const t = setInterval(load, 8000);
    return () => clearInterval(t);
  }, []);

  if (!hub) {
    return <div className="glass flex h-64 items-center justify-center rounded-2xl text-slate-400">🛰️ Booting agent network…</div>;
  }

  const fg = hub.sentiment.fearGreed;
  const fgColor = fg >= 55 ? "#22c55e" : fg <= 45 ? "#ef4444" : "#f0b90b";

  return (
    <div className="space-y-6">
      {/* Overview bar */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="glass rounded-2xl p-5">
          <div className="text-xs text-slate-400">Agents Online</div>
          <div className="mt-1 flex items-center gap-2 text-2xl font-bold">
            <span className="live-dot inline-block h-2.5 w-2.5 rounded-full bg-emerald-400" /> 10 / 10
          </div>
          <div className="mt-0.5 text-xs text-slate-500">{updated ? `Updated ${updated.toLocaleTimeString()}` : ""}</div>
        </div>
        <div className="glass rounded-2xl p-5">
          <div className="text-xs text-slate-400">Active Signals</div>
          <div className="mt-1 text-2xl font-bold gold-text">{hub.analyses.filter((a) => a.signal !== "hold").length}</div>
          <div className="mt-0.5 text-xs text-slate-500">{hub.analyses.length} markets scanned</div>
        </div>
        <div className="glass rounded-2xl p-5">
          <div className="text-xs text-slate-400">Fear &amp; Greed</div>
          <div className="mt-1 text-2xl font-bold" style={{ color: fgColor }}>{fg}</div>
          <div className="mt-0.5 text-xs" style={{ color: fgColor }}>{hub.sentiment.label}</div>
        </div>
        <div className="glass rounded-2xl p-5">
          <div className="text-xs text-slate-400">Top Conviction</div>
          {(() => {
            const top = [...hub.analyses].filter((a) => a.signal !== "hold").sort((a, b) => b.confidence - a.confidence)[0];
            return top ? (
              <>
                <div className="mt-1 text-2xl font-bold">{top.symbol}</div>
                <div className={`mt-0.5 text-xs ${top.signal === "buy" ? "text-emerald-400" : "text-red-400"}`}>{top.signal.toUpperCase()} · {top.confidence}%</div>
              </>
            ) : <div className="mt-1 text-slate-500">—</div>;
          })()}
        </div>
      </div>

      {/* Agent grid */}
      <div className="grid gap-5 lg:grid-cols-2">
        {hub.agents.map((agent) => (
          <div key={agent.id} className="glass card-hover rounded-2xl p-5">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/5 text-xl">{agent.icon}</div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <h3 className="font-bold">Agent {agent.id} · {agent.name}</h3>
                  <span className="flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] text-emerald-400">
                    <span className="live-dot h-1.5 w-1.5 rounded-full bg-emerald-400" /> live
                  </span>
                </div>
                <div className="text-xs text-slate-500">{agent.role}</div>
                <p className="mt-2 text-sm text-slate-300">{agent.summary}</p>
                <div className="mt-3 space-y-1.5">
                  {agent.decisions.map((d, i) => (
                    <div key={i} className="flex items-center gap-2 rounded-lg bg-white/5 px-3 py-2 text-xs">
                      {d.symbol && <span className="font-semibold text-slate-200">{d.symbol}</span>}
                      <span className={`rounded px-1.5 py-0.5 ${actionColor(d.action)}`}>{d.action}</span>
                      <span className="truncate text-slate-400">{d.detail}</span>
                      {d.confidence !== undefined && <span className="ml-auto shrink-0 text-[var(--gold)]">{d.confidence}%</span>}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
