"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function ModeSwitch({ mode }: { mode: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  const setMode = async (m: "live" | "demo") => {
    if (m === mode || busy) return;
    setBusy(true);
    try {
      await fetch("/api/account/mode", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mode: m }) });
      if (m === "demo") router.push("/dashboard/demo");
      else router.push("/dashboard");
      router.refresh();
    } finally { setBusy(false); }
  };

  return (
    <div className="px-3 pt-3">
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-black/40 p-1">
        <button
          onClick={() => setMode("live")}
          className={`rounded-lg py-1.5 text-xs font-semibold transition ${mode === "live" ? "bg-emerald-500 text-black" : "text-slate-400 hover:text-white"}`}
        >
          ● LIVE
        </button>
        <button
          onClick={() => setMode("demo")}
          className={`rounded-lg py-1.5 text-xs font-semibold transition ${mode === "demo" ? "bg-amber-400 text-black" : "text-slate-400 hover:text-white"}`}
        >
          🎮 DEMO
        </button>
      </div>
      <div className="mt-1.5 text-center text-[10px] text-slate-500">
        {mode === "demo" ? "Practicing with virtual funds" : "Trading with real funds"}
      </div>
    </div>
  );
}
