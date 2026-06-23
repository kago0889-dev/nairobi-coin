"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import BotConsole from "@/components/BotConsole";

type Bot = {
  id: number; name: string; type: string; description: string; apy: string; winRate: string; risk: string; minInvestment: string; pairs: string | null;
};
type UserBot = { id: number; botId: number; investment: string; profit: string; trades: number; wins: number; status: string };

export default function BotsGrid({ bots, userBots, balance }: { bots: Bot[]; userBots: UserBot[]; balance: number }) {
  const router = useRouter();
  const [active, setActive] = useState<number | null>(null);
  const [amount, setAmount] = useState("");
  const [msg, setMsg] = useState<{ id: number; t: "ok" | "err"; m: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [consoleBot, setConsoleBot] = useState<{ bot: Bot; investment: number } | null>(null);

  // Poll the settle endpoint so running bots accrue live P/L, then refresh.
  useEffect(() => {
    if (userBots.filter((u) => u.status === "running").length === 0) return;
    const t = setInterval(async () => {
      try {
        await fetch("/api/settle", { method: "POST" });
        router.refresh();
      } catch { /* ignore */ }
    }, 9000);
    return () => clearInterval(t);
  }, [userBots, router]);

  const activate = async (bot: Bot) => {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/bots", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ botId: bot.id, investment: amount }),
      });
      const data = await res.json();
      if (!res.ok) setMsg({ id: bot.id, t: "err", m: data.error || "Failed" });
      else {
        setMsg({ id: bot.id, t: "ok", m: "Bot activated! Opening live console…" });
        setConsoleBot({ bot, investment: Number(amount) });
        setActive(null);
        setAmount("");
        router.refresh();
      }
    } catch { setMsg({ id: bot.id, t: "err", m: "Network error" }); }
    finally { setBusy(false); }
  };

  const stop = async (userBotId: number) => {
    setBusy(true);
    try {
      const res = await fetch("/api/bots", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "stop", userBotId }) });
      const data = await res.json();
      if (res.ok) { setMsg({ id: -1, t: "ok", m: `Bot stopped — $${data.returned?.toFixed?.(2) ?? ""} capital returned` }); router.refresh(); }
    } finally { setBusy(false); }
  };

  const instances = (botId: number) => userBots.filter((u) => u.botId === botId && u.status === "running");

  return (
    <>
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {bots.map((b) => {
          const running = instances(b.id);
          return (
            <div key={b.id} className="glass card-hover flex flex-col rounded-2xl p-5">
              <div className="mb-3 flex items-center justify-between">
                <span className="rounded-full bg-[var(--gold)]/15 px-2.5 py-0.5 text-xs text-[var(--gold)]">{b.type} Bot</span>
                <span className={`rounded-full px-2 py-0.5 text-xs ${b.risk === "Low" ? "bg-emerald-500/15 text-emerald-400" : b.risk === "High" ? "bg-red-500/15 text-red-400" : "bg-amber-500/15 text-amber-400"}`}>{b.risk} Risk</span>
              </div>
              <h3 className="text-lg font-bold">{b.name}</h3>
              <p className="mt-1 flex-1 text-sm text-slate-400">{b.description}</p>
              {b.pairs && <div className="mt-2 text-xs text-slate-500">Pairs: {b.pairs}</div>}
              <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-lg bg-white/5 p-2"><div className="font-bold text-emerald-400">{Number(b.apy).toFixed(0)}%</div><div className="text-[10px] text-slate-500">APY</div></div>
                <div className="rounded-lg bg-white/5 p-2"><div className="font-bold gold-text">{Number(b.winRate).toFixed(0)}%</div><div className="text-[10px] text-slate-500">Win Rate</div></div>
                <div className="rounded-lg bg-white/5 p-2"><div className="font-bold">${Number(b.minInvestment).toFixed(0)}</div><div className="text-[10px] text-slate-500">Min</div></div>
              </div>

              {running.map((u) => (
                <div key={u.id} className="mt-3 rounded-xl bg-white/5 p-3">
                  <div className="flex items-center justify-between text-sm">
                    <span className="flex items-center gap-1.5 text-emerald-400"><span className="live-dot h-1.5 w-1.5 rounded-full bg-emerald-400" /> Running</span>
                    <span className={`font-bold tabular-nums ${Number(u.profit) >= 0 ? "text-emerald-400" : "text-red-400"}`}>{Number(u.profit) >= 0 ? "+" : ""}${Number(u.profit).toFixed(2)}</span>
                  </div>
                  <div className="mt-1 flex justify-between text-[11px] text-slate-500">
                    <span>Invested ${Number(u.investment).toFixed(2)}</span>
                    <span>{u.trades} trades · {u.trades ? Math.round((u.wins / u.trades) * 100) : 0}% win</span>
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <button onClick={() => setConsoleBot({ bot: b, investment: Number(u.investment) })} className="rounded-lg bg-white/10 py-1.5 text-xs hover:bg-white/20">📊 View Logs</button>
                    <button onClick={() => stop(u.id)} disabled={busy} className="rounded-lg bg-red-500/15 py-1.5 text-xs text-red-400 hover:bg-red-500/25">Stop &amp; Collect</button>
                  </div>
                </div>
              ))}

              {msg?.id === b.id && <div className={`mt-3 rounded-lg p-2 text-xs ${msg.t === "ok" ? "bg-emerald-500/10 text-emerald-400" : "bg-red-500/10 text-red-400"}`}>{msg.m}</div>}

              {active === b.id ? (
                <div className="mt-3 space-y-2">
                  <input value={amount} onChange={(e) => setAmount(e.target.value)} placeholder={`Min $${Number(b.minInvestment).toFixed(0)} USDT`} className="w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm outline-none focus:border-[var(--gold)]" />
                  <div className="grid grid-cols-2 gap-2">
                    <button onClick={() => activate(b)} disabled={busy} className="gold-btn rounded-xl py-2 text-sm disabled:opacity-60">{busy ? "…" : "Confirm"}</button>
                    <button onClick={() => setActive(null)} className="rounded-xl bg-white/5 py-2 text-sm">Cancel</button>
                  </div>
                </div>
              ) : (
                <button onClick={() => { setActive(b.id); setMsg(null); }} className="mt-3 rounded-xl gold-btn py-2.5 text-sm">Activate Bot</button>
              )}
            </div>
          );
        })}
      </div>

      {consoleBot && (
        <BotConsole
          botName={consoleBot.bot.name}
          botType={consoleBot.bot.type}
          pairs={consoleBot.bot.pairs ?? "BTC/USDT"}
          investment={consoleBot.investment}
          balance={balance}
          winRate={Number(consoleBot.bot.winRate)}
          onClose={() => { setConsoleBot(null); router.refresh(); }}
        />
      )}
    </>
  );
}
