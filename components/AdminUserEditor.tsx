"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Wallet = { id: number; asset: string; available: string; pending: string; locked: string };
type UserRow = {
  id: number; email: string; fullName: string; role: string; status: string;
  country: string | null; phone: string | null; kycStatus: string; twoFactorEnabled: boolean;
  referralCode: string; createdAt: string | Date; wallets: Wallet[];
};

export default function AdminUserEditor({ users }: { users: UserRow[] }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<UserRow | null>(null);
  const [form, setForm] = useState<Record<string, string | boolean>>({});
  const [wallet, setWallet] = useState({ asset: "USDT", available: "", pending: "", locked: "" });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const open = (u: UserRow) => {
    setEditing(u);
    setForm({
      fullName: u.fullName, email: u.email, role: u.role, status: u.status,
      country: u.country ?? "", phone: u.phone ?? "", kycStatus: u.kycStatus,
      twoFactorEnabled: u.twoFactorEnabled, password: "",
    });
    const w = u.wallets[0];
    setWallet({ asset: w?.asset ?? "USDT", available: w?.available ?? "", pending: w?.pending ?? "", locked: w?.locked ?? "" });
    setMsg(null);
  };

  const set = (k: string, v: string | boolean) => setForm((f) => ({ ...f, [k]: v }));

  const save = async () => {
    if (!editing) return;
    setBusy(true); setMsg(null);
    try {
      const payload: Record<string, unknown> = { id: editing.id, ...form };
      if (!form.password) delete payload.password;
      if (wallet.asset && (wallet.available !== "" || wallet.pending !== "" || wallet.locked !== "")) {
        payload.wallet = {
          asset: wallet.asset,
          ...(wallet.available !== "" ? { available: wallet.available } : {}),
          ...(wallet.pending !== "" ? { pending: wallet.pending } : {}),
          ...(wallet.locked !== "" ? { locked: wallet.locked } : {}),
        };
      }
      const res = await fetch("/api/admin/users", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const data = await res.json();
      if (!res.ok) setMsg(data.error || "Update failed");
      else { setMsg("Saved successfully ✓"); router.refresh(); }
    } catch { setMsg("Network error"); }
    finally { setBusy(false); }
  };

  const remove = async (u: UserRow) => {
    if (!confirm(`Delete ${u.fullName}? This cannot be undone.`)) return;
    setBusy(true);
    try {
      await fetch("/api/admin/users", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: u.id }) });
      setEditing(null); router.refresh();
    } finally { setBusy(false); }
  };

  const filtered = users.filter((u) =>
    `${u.fullName} ${u.email} ${u.referralCode}`.toLowerCase().includes(query.toLowerCase())
  );

  const field = (label: string, key: string, type = "text") => (
    <div>
      <label className="text-xs text-slate-400">{label}</label>
      <input type={type} value={String(form[key] ?? "")} onChange={(e) => set(key, e.target.value)} className="mt-1 w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm outline-none focus:border-[var(--gold)]" />
    </div>
  );

  return (
    <div>
      <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by name, email or referral code…" className="mb-4 w-full rounded-xl border border-white/10 bg-black/30 px-4 py-3 text-sm outline-none focus:border-[var(--gold)]" />

      <div className="glass overflow-x-auto rounded-2xl p-4">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs uppercase text-slate-500">
              <th className="py-2 pr-4">User</th>
              <th className="py-2 pr-4">Role</th>
              <th className="py-2 pr-4">Status</th>
              <th className="py-2 pr-4">KYC</th>
              <th className="py-2 pr-4 text-right">USDT Balance</th>
              <th className="py-2 text-right">Action</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((u) => {
              const usdt = u.wallets.find((w) => w.asset === "USDT");
              return (
                <tr key={u.id} className="border-t border-white/5">
                  <td className="py-2.5 pr-4">
                    <div className="font-medium">{u.fullName}</div>
                    <div className="text-xs text-slate-500">{u.email}</div>
                  </td>
                  <td className="py-2.5 pr-4"><span className={`rounded px-2 py-0.5 text-xs ${u.role === "admin" ? "bg-[var(--gold)]/15 text-[var(--gold)]" : "bg-white/10 text-slate-300"}`}>{u.role}</span></td>
                  <td className="py-2.5 pr-4"><span className={`rounded px-2 py-0.5 text-xs ${u.status === "active" ? "bg-emerald-500/15 text-emerald-400" : "bg-red-500/15 text-red-400"}`}>{u.status}</span></td>
                  <td className="py-2.5 pr-4 text-xs text-slate-400">{u.kycStatus}</td>
                  <td className="py-2.5 pr-4 text-right tabular-nums">{usdt ? Number(usdt.available).toFixed(2) : "0.00"}</td>
                  <td className="py-2.5 text-right"><button onClick={() => open(u)} className="rounded-lg gold-btn px-3 py-1.5 text-xs">Edit</button></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={() => setEditing(null)}>
          <div className="glass max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl p-6" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold">Edit User #{editing.id}</h3>
              <button onClick={() => setEditing(null)} className="rounded-lg bg-white/10 px-3 py-1 text-sm">✕</button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {field("Full Name", "fullName")}
              {field("Email", "email", "email")}
              <div>
                <label className="text-xs text-slate-400">Role</label>
                <select value={String(form.role)} onChange={(e) => set("role", e.target.value)} className="mt-1 w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm outline-none focus:border-[var(--gold)]">
                  <option value="user">user</option>
                  <option value="admin">admin</option>
                </select>
              </div>
              <div>
                <label className="text-xs text-slate-400">Status</label>
                <select value={String(form.status)} onChange={(e) => set("status", e.target.value)} className="mt-1 w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm outline-none focus:border-[var(--gold)]">
                  <option value="active">active</option>
                  <option value="suspended">suspended</option>
                </select>
              </div>
              <div>
                <label className="text-xs text-slate-400">KYC Status</label>
                <select value={String(form.kycStatus)} onChange={(e) => set("kycStatus", e.target.value)} className="mt-1 w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm outline-none focus:border-[var(--gold)]">
                  <option value="unverified">unverified</option>
                  <option value="pending">pending</option>
                  <option value="verified">verified</option>
                </select>
              </div>
              {field("Country", "country")}
              {field("Phone", "phone")}
              {field("Reset Password (optional)", "password")}
              <div className="flex items-center gap-2 pt-6">
                <input id="2fa" type="checkbox" checked={!!form.twoFactorEnabled} onChange={(e) => set("twoFactorEnabled", e.target.checked)} className="h-4 w-4 accent-[var(--gold)]" />
                <label htmlFor="2fa" className="text-sm text-slate-300">2FA Enabled</label>
              </div>
            </div>

            <div className="mt-5 rounded-xl border border-white/10 bg-white/5 p-4">
              <h4 className="mb-3 text-sm font-semibold">💵 Adjust Wallet Balance</h4>
              <div className="grid gap-3 sm:grid-cols-4">
                <div>
                  <label className="text-xs text-slate-400">Asset</label>
                  <select value={wallet.asset} onChange={(e) => {
                    const w = editing.wallets.find((x) => x.asset === e.target.value);
                    setWallet({ asset: e.target.value, available: w?.available ?? "", pending: w?.pending ?? "", locked: w?.locked ?? "" });
                  }} className="mt-1 w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm outline-none focus:border-[var(--gold)]">
                    {["USDT", "BTC", "ETH", "SOL"].map((a) => <option key={a} value={a}>{a}</option>)}
                  </select>
                </div>
                <div><label className="text-xs text-slate-400">Available</label><input value={wallet.available} onChange={(e) => setWallet({ ...wallet, available: e.target.value })} className="mt-1 w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm outline-none focus:border-[var(--gold)]" /></div>
                <div><label className="text-xs text-slate-400">Pending</label><input value={wallet.pending} onChange={(e) => setWallet({ ...wallet, pending: e.target.value })} className="mt-1 w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm outline-none focus:border-[var(--gold)]" /></div>
                <div><label className="text-xs text-slate-400">Locked</label><input value={wallet.locked} onChange={(e) => setWallet({ ...wallet, locked: e.target.value })} className="mt-1 w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm outline-none focus:border-[var(--gold)]" /></div>
              </div>
            </div>

            {msg && <div className="mt-4 rounded-lg bg-white/5 p-2.5 text-sm text-slate-200">{msg}</div>}

            <div className="mt-5 flex items-center justify-between">
              <button onClick={() => remove(editing)} disabled={busy} className="rounded-xl bg-red-500/15 px-4 py-2.5 text-sm text-red-400 hover:bg-red-500/25">Delete User</button>
              <div className="flex gap-2">
                <button onClick={() => setEditing(null)} className="rounded-xl bg-white/5 px-4 py-2.5 text-sm">Cancel</button>
                <button onClick={save} disabled={busy} className="gold-btn rounded-xl px-6 py-2.5 text-sm disabled:opacity-60">{busy ? "Saving…" : "Save Changes"}</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
