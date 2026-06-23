"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Wallet = { id: number; asset: string; available: string; pending: string; locked: string };

const CRYPTO = {
  BTC: ["Bitcoin"],
  ETH: ["Ethereum"],
  USDT: ["Ethereum (ERC20)", "Tron (TRC20)"],
  USDC: ["Ethereum (ERC20)"],
} as const;

type Msg = { t: "ok" | "err"; m: string } | null;

export default function WalletPanel({ wallets }: { wallets: Wallet[] }) {
  const router = useRouter();
  const [tab, setTab] = useState<"card" | "crypto" | "withdraw">("card");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);

  // Paystack
  const [fiatAmount, setFiatAmount] = useState("");
  const [method, setMethod] = useState<"card" | "mobile_money" | "bank">("card");
  const [currency, setCurrency] = useState("NGN");

  // Crypto deposit
  const [cAsset, setCAsset] = useState<keyof typeof CRYPTO>("USDT");
  const [cNetwork, setCNetwork] = useState<string>(CRYPTO.USDT[0]);
  const [depositAddr, setDepositAddr] = useState("");
  const [cAmount, setCAmount] = useState("");
  const [txHash, setTxHash] = useState("");

  // Withdraw
  const [wAsset, setWAsset] = useState<keyof typeof CRYPTO>("USDT");
  const [wNetwork, setWNetwork] = useState<string>(CRYPTO.USDT[0]);
  const [wAmount, setWAmount] = useState("");
  const [wAddress, setWAddress] = useState("");

  const startPaystack = async () => {
    setBusy(true); setMsg(null);
    try {
      const res = await fetch("/api/payments/paystack/initialize", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: fiatAmount, method, currency }),
      });
      const data = await res.json();
      if (res.ok && data.authorizationUrl) { window.location.href = data.authorizationUrl; return; }
      setMsg({ t: "err", m: data.error || "Could not start payment" });
    } catch { setMsg({ t: "err", m: "Network error" }); }
    finally { setBusy(false); }
  };

  const getAddress = async () => {
    setBusy(true); setMsg(null);
    try {
      const res = await fetch("/api/payments/crypto/address", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ asset: cAsset, network: cNetwork }),
      });
      const data = await res.json();
      if (res.ok) setDepositAddr(data.address);
      else setMsg({ t: "err", m: data.error || "Failed" });
    } catch { setMsg({ t: "err", m: "Network error" }); }
    finally { setBusy(false); }
  };

  const submitCryptoDeposit = async () => {
    setBusy(true); setMsg(null);
    try {
      const res = await fetch("/api/payments/crypto/deposit", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ asset: cAsset, network: cNetwork, amount: cAmount, txHash }),
      });
      const data = await res.json();
      if (!res.ok) setMsg({ t: "err", m: data.error || "Failed" });
      else { setMsg({ t: "ok", m: data.message }); setTxHash(""); setCAmount(""); router.refresh(); }
    } catch { setMsg({ t: "err", m: "Network error" }); }
    finally { setBusy(false); }
  };

  const submitWithdraw = async () => {
    setBusy(true); setMsg(null);
    try {
      const res = await fetch("/api/payments/crypto/withdraw", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ asset: wAsset, network: wNetwork, amount: wAmount, address: wAddress }),
      });
      const data = await res.json();
      if (!res.ok) setMsg({ t: "err", m: data.error || "Failed" });
      else { setMsg({ t: "ok", m: data.message }); setWAmount(""); setWAddress(""); router.refresh(); }
    } catch { setMsg({ t: "err", m: "Network error" }); }
    finally { setBusy(false); }
  };

  const inputCls = "mt-1 w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm outline-none focus:border-[var(--gold)]";

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      {/* Wallet balances */}
      <div className="lg:col-span-2 space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          {wallets.map((w) => (
            <div key={w.id} className="glass rounded-2xl p-5">
              <div className="flex items-center justify-between">
                <span className="font-bold">{w.asset}</span>
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-xs">{w.asset.charAt(0)}</span>
              </div>
              <div className="mt-3 space-y-1 text-sm">
                <div className="flex justify-between"><span className="text-slate-400">Available</span><span className="tabular-nums">{Number(w.available).toLocaleString("en-US", { maximumFractionDigits: 6 })}</span></div>
                <div className="flex justify-between"><span className="text-slate-400">Pending</span><span className="tabular-nums text-amber-400">{Number(w.pending).toLocaleString("en-US", { maximumFractionDigits: 6 })}</span></div>
                <div className="flex justify-between"><span className="text-slate-400">Locked</span><span className="tabular-nums text-slate-300">{Number(w.locked).toLocaleString("en-US", { maximumFractionDigits: 6 })}</span></div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Payment panel */}
      <div className="glass rounded-2xl p-5">
        <div className="mb-4 grid grid-cols-3 gap-1.5">
          <button onClick={() => { setTab("card"); setMsg(null); }} className={`rounded-xl py-2 text-xs font-semibold ${tab === "card" ? "gold-btn" : "bg-white/5 text-slate-300"}`}>Card / Mobile</button>
          <button onClick={() => { setTab("crypto"); setMsg(null); }} className={`rounded-xl py-2 text-xs font-semibold ${tab === "crypto" ? "gold-btn" : "bg-white/5 text-slate-300"}`}>Crypto</button>
          <button onClick={() => { setTab("withdraw"); setMsg(null); }} className={`rounded-xl py-2 text-xs font-semibold ${tab === "withdraw" ? "gold-btn" : "bg-white/5 text-slate-300"}`}>Withdraw</button>
        </div>

        {msg && <div className={`mb-3 rounded-lg p-2.5 text-sm ${msg.t === "ok" ? "bg-emerald-500/10 text-emerald-400" : "bg-red-500/10 text-red-400"}`}>{msg.m}</div>}

        {tab === "card" && (
          <div className="space-y-3">
            <p className="text-xs text-slate-400">Pay with card, mobile money or bank via Paystack. Credited 1:1 to USDT after secure verification.</p>
            <div>
              <label className="text-xs text-slate-400">Method</label>
              <select value={method} onChange={(e) => setMethod(e.target.value as typeof method)} className={inputCls}>
                <option value="card">Card</option>
                <option value="mobile_money">Mobile Money</option>
                <option value="bank">Bank Transfer</option>
              </select>
            </div>
            <div>
              <label className="text-xs text-slate-400">Currency</label>
              <select value={currency} onChange={(e) => setCurrency(e.target.value)} className={inputCls}>
                <option value="NGN">NGN</option>
                <option value="GHS">GHS</option>
                <option value="KES">KES</option>
                <option value="USD">USD</option>
              </select>
            </div>
            <div>
              <label className="text-xs text-slate-400">Amount ({currency})</label>
              <input value={fiatAmount} onChange={(e) => setFiatAmount(e.target.value)} placeholder="0.00" className={inputCls} />
            </div>
            <button onClick={startPaystack} disabled={busy} className="w-full gold-btn rounded-xl py-3 text-sm disabled:opacity-60">{busy ? "Starting…" : "Pay with Paystack"}</button>
            <p className="text-xs text-slate-500">You&apos;ll be redirected to Paystack&apos;s secure checkout. Funds credit only after server-side verification.</p>
          </div>
        )}

        {tab === "crypto" && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-xs text-slate-400">Asset</label>
                <select value={cAsset} onChange={(e) => { const a = e.target.value as keyof typeof CRYPTO; setCAsset(a); setCNetwork(CRYPTO[a][0]); setDepositAddr(""); }} className={inputCls}>
                  {Object.keys(CRYPTO).map((a) => <option key={a} value={a}>{a}</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs text-slate-400">Network</label>
                <select value={cNetwork} onChange={(e) => { setCNetwork(e.target.value); setDepositAddr(""); }} className={inputCls}>
                  {CRYPTO[cAsset].map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </div>
            </div>
            {depositAddr ? (
              <div className="rounded-xl bg-black/30 p-3">
                <div className="text-xs text-slate-400">Your {cAsset} deposit address ({cNetwork})</div>
                <div className="mt-1 break-all font-mono text-xs text-[var(--gold)]">{depositAddr}</div>
                <p className="mt-2 text-[11px] text-amber-300/80">⚠️ Send only {cAsset} on {cNetwork}. Wrong asset/network = lost funds.</p>
              </div>
            ) : (
              <button onClick={getAddress} disabled={busy} className="w-full rounded-xl border border-[var(--gold)]/40 py-2.5 text-sm text-[var(--gold)] hover:bg-[var(--gold)]/10">Get Deposit Address</button>
            )}
            <div className="border-t border-white/10 pt-3">
              <p className="mb-2 text-xs text-slate-400">Already sent? Submit your transaction hash for verification:</p>
              <label className="text-xs text-slate-400">Amount</label>
              <input value={cAmount} onChange={(e) => setCAmount(e.target.value)} placeholder="0.00" className={inputCls} />
              <label className="mt-2 block text-xs text-slate-400">Transaction Hash</label>
              <input value={txHash} onChange={(e) => setTxHash(e.target.value)} placeholder="0x… or tx id" className={inputCls} />
              <button onClick={submitCryptoDeposit} disabled={busy} className="mt-3 w-full gold-btn rounded-xl py-2.5 text-sm disabled:opacity-60">{busy ? "Submitting…" : "Submit for Verification"}</button>
              <p className="mt-2 text-[11px] text-slate-500">Credited only after the required confirmations are verified — never before.</p>
            </div>
          </div>
        )}

        {tab === "withdraw" && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-xs text-slate-400">Asset</label>
                <select value={wAsset} onChange={(e) => { const a = e.target.value as keyof typeof CRYPTO; setWAsset(a); setWNetwork(CRYPTO[a][0]); }} className={inputCls}>
                  {Object.keys(CRYPTO).map((a) => <option key={a} value={a}>{a}</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs text-slate-400">Network</label>
                <select value={wNetwork} onChange={(e) => setWNetwork(e.target.value)} className={inputCls}>
                  {CRYPTO[wAsset].map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </div>
            </div>
            <div>
              <label className="text-xs text-slate-400">Amount</label>
              <input value={wAmount} onChange={(e) => setWAmount(e.target.value)} placeholder="0.00" className={inputCls} />
            </div>
            <div>
              <label className="text-xs text-slate-400">Destination Address</label>
              <input value={wAddress} onChange={(e) => setWAddress(e.target.value)} placeholder={wAsset === "BTC" ? "bc1…" : wNetwork.includes("TRC20") ? "T…" : "0x…"} className={inputCls} />
            </div>
            <button onClick={submitWithdraw} disabled={busy} className="w-full gold-btn rounded-xl py-3 text-sm disabled:opacity-60">{busy ? "Requesting…" : "Request Withdrawal"}</button>
            <p className="text-xs text-slate-500">Address &amp; network are validated. Funds are deducted now and sent after fraud review.</p>
          </div>
        )}
      </div>
    </div>
  );
}
