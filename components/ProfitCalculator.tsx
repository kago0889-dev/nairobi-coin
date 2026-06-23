"use client";

import { useState } from "react";

export default function ProfitCalculator() {
  const [amount, setAmount] = useState(5000);
  const [apy, setApy] = useState(14);
  const [months, setMonths] = useState(12);

  const monthlyRate = apy / 100 / 12;
  const future = amount * Math.pow(1 + monthlyRate, months);
  const profit = future - amount;

  return (
    <div className="glass rounded-2xl p-6">
      <h3 className="mb-4 text-lg font-semibold">💰 Passive Income Calculator</h3>
      <div className="space-y-5">
        <div>
          <div className="mb-1 flex justify-between text-sm">
            <span className="text-slate-400">Investment (USDT)</span>
            <span className="font-semibold">${amount.toLocaleString()}</span>
          </div>
          <input type="range" min={100} max={100000} step={100} value={amount} onChange={(e) => setAmount(+e.target.value)} className="w-full accent-[var(--gold)]" />
        </div>
        <div>
          <div className="mb-1 flex justify-between text-sm">
            <span className="text-slate-400">APY</span>
            <span className="font-semibold">{apy}%</span>
          </div>
          <input type="range" min={4} max={234} step={1} value={apy} onChange={(e) => setApy(+e.target.value)} className="w-full accent-[var(--gold)]" />
        </div>
        <div>
          <div className="mb-1 flex justify-between text-sm">
            <span className="text-slate-400">Duration (months)</span>
            <span className="font-semibold">{months}</span>
          </div>
          <input type="range" min={1} max={36} step={1} value={months} onChange={(e) => setMonths(+e.target.value)} className="w-full accent-[var(--gold)]" />
        </div>
      </div>
      <div className="mt-6 grid grid-cols-2 gap-4">
        <div className="rounded-xl bg-white/5 p-4">
          <div className="text-xs text-slate-400">Est. Profit</div>
          <div className="text-2xl font-bold text-emerald-400">+${profit.toLocaleString("en-US", { maximumFractionDigits: 0 })}</div>
        </div>
        <div className="rounded-xl bg-white/5 p-4">
          <div className="text-xs text-slate-400">Total Value</div>
          <div className="text-2xl font-bold gold-text">${future.toLocaleString("en-US", { maximumFractionDigits: 0 })}</div>
        </div>
      </div>
      <p className="mt-3 text-xs text-slate-500">Projections are illustrative compound estimates, not guaranteed returns.</p>
    </div>
  );
}
