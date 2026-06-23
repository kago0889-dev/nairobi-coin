"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

// Global background poller: while a user is anywhere in the dashboard, this
// settles bots/copy P&L and resolves trades into results, then refreshes the
// page data so balances and outcomes always stay up to date.
export default function Heartbeat() {
  const router = useRouter();
  useEffect(() => {
    let active = true;
    const tick = async () => {
      try {
        await fetch("/api/settle", { method: "POST" });
        if (active) router.refresh();
      } catch {
        /* ignore */
      }
    };
    const t = setInterval(tick, 12000);
    return () => {
      active = false;
      clearInterval(t);
    };
  }, [router]);
  return null;
}
