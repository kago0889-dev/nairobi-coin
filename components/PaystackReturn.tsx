"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

// When the user returns from Paystack checkout (?ref=…), verify server-side and credit.
export default function PaystackReturn() {
  const router = useRouter();
  const [state, setState] = useState<{ t: "info" | "ok" | "err"; m: string } | null>(null);

  useEffect(() => {
    const ref = new URLSearchParams(window.location.search).get("ref");
    if (!ref) return;
    setState({ t: "info", m: "Verifying your payment…" });
    (async () => {
      try {
        const res = await fetch("/api/payments/paystack/verify", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reference: ref }),
        });
        const data = await res.json();
        if (res.ok && data.status === "credited") setState({ t: "ok", m: "✅ Payment verified and credited to your wallet!" });
        else setState({ t: "err", m: data.error || data.message || "Payment could not be verified." });
        // clean the URL
        window.history.replaceState({}, "", "/dashboard/wallet");
        router.refresh();
      } catch {
        setState({ t: "err", m: "Verification request failed." });
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!state) return null;
  const cls = state.t === "ok" ? "bg-emerald-500/10 text-emerald-400" : state.t === "err" ? "bg-red-500/10 text-red-400" : "bg-white/5 text-slate-300";
  return <div className={`mb-4 rounded-xl p-3 text-sm ${cls}`}>{state.m}</div>;
}
