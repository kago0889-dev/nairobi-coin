"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Post = { id: number; authorName: string; content: string; symbol: string | null; sentiment: string | null; likes: number; createdAt: string | Date };
type Comment = { id: number; authorName: string; content: string; createdAt: string | Date };

export default function SocialFeed({ posts }: { posts: Post[] }) {
  const router = useRouter();
  const [content, setContent] = useState("");
  const [symbol, setSymbol] = useState("");
  const [sentiment, setSentiment] = useState("neutral");
  const [busy, setBusy] = useState(false);

  // comments state, keyed by postId
  const [openComments, setOpenComments] = useState<number | null>(null);
  const [commentsMap, setCommentsMap] = useState<Record<number, Comment[]>>({});
  const [commentText, setCommentText] = useState("");

  const toggleComments = async (postId: number) => {
    if (openComments === postId) { setOpenComments(null); return; }
    setOpenComments(postId);
    setCommentText("");
    try {
      const res = await fetch(`/api/social/comment?postId=${postId}`);
      const data = await res.json();
      setCommentsMap((m) => ({ ...m, [postId]: data.comments ?? [] }));
    } catch { /* ignore */ }
  };

  const addComment = async (postId: number) => {
    if (!commentText.trim()) return;
    await fetch("/api/social/comment", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ postId, content: commentText }) });
    setCommentText("");
    const res = await fetch(`/api/social/comment?postId=${postId}`);
    const data = await res.json();
    setCommentsMap((m) => ({ ...m, [postId]: data.comments ?? [] }));
  };

  const post = async () => {
    if (!content.trim()) return;
    setBusy(true);
    try {
      await fetch("/api/social", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "post", content, symbol, sentiment }) });
      setContent(""); setSymbol(""); setSentiment("neutral"); router.refresh();
    } finally { setBusy(false); }
  };

  const like = async (id: number) => {
    await fetch("/api/social", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "like", postId: id }) });
    router.refresh();
  };

  const badge = (s: string | null) =>
    s === "bullish" ? "bg-emerald-500/15 text-emerald-400" : s === "bearish" ? "bg-red-500/15 text-red-400" : "bg-white/10 text-slate-300";

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="glass rounded-2xl p-5">
        <textarea value={content} onChange={(e) => setContent(e.target.value)} rows={3} placeholder="Share a trade idea or chart analysis…" className="w-full resize-none rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm outline-none focus:border-[var(--gold)]" />
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <input value={symbol} onChange={(e) => setSymbol(e.target.value)} placeholder="Symbol (e.g. BTC/USDT)" className="rounded-lg border border-white/10 bg-black/30 px-3 py-1.5 text-sm outline-none focus:border-[var(--gold)]" />
          <select value={sentiment} onChange={(e) => setSentiment(e.target.value)} className="rounded-lg border border-white/10 bg-black/30 px-3 py-1.5 text-sm outline-none focus:border-[var(--gold)]">
            <option value="neutral">Neutral</option>
            <option value="bullish">Bullish</option>
            <option value="bearish">Bearish</option>
          </select>
          <button onClick={post} disabled={busy} className="ml-auto gold-btn rounded-lg px-5 py-1.5 text-sm disabled:opacity-60">{busy ? "Posting…" : "Post"}</button>
        </div>
      </div>

      {posts.map((p) => (
        <div key={p.id} className="glass rounded-2xl p-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 font-bold">{p.authorName.charAt(0)}</div>
            <div>
              <div className="text-sm font-semibold">{p.authorName}</div>
              <div className="text-xs text-slate-500">{new Date(p.createdAt).toLocaleString()}</div>
            </div>
            <div className="ml-auto flex items-center gap-2">
              {p.symbol && <span className="rounded-full bg-[var(--gold)]/15 px-2.5 py-0.5 text-xs text-[var(--gold)]">{p.symbol}</span>}
              {p.sentiment && <span className={`rounded-full px-2.5 py-0.5 text-xs capitalize ${badge(p.sentiment)}`}>{p.sentiment}</span>}
            </div>
          </div>
          <p className="mt-3 text-sm text-slate-200">{p.content}</p>
          <div className="mt-3 flex items-center gap-4 text-sm text-slate-400">
            <button onClick={() => like(p.id)} className="flex items-center gap-1.5 hover:text-[var(--gold)]">♥ {p.likes}</button>
            <button onClick={() => toggleComments(p.id)} className="flex items-center gap-1.5 hover:text-[var(--gold)]">
              💬 {(commentsMap[p.id]?.length ?? 0) > 0 ? commentsMap[p.id].length : "Comment"}
            </button>
            <span>↗ Share</span>
          </div>
          {openComments === p.id && (
            <div className="mt-4 space-y-3 border-t border-white/10 pt-4">
              {(commentsMap[p.id] ?? []).map((c) => (
                <div key={c.id} className="flex items-start gap-2">
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/10 text-xs font-bold">{c.authorName.charAt(0)}</div>
                  <div className="rounded-xl bg-white/5 px-3 py-2">
                    <div className="text-xs font-semibold">{c.authorName}</div>
                    <div className="text-sm text-slate-300">{c.content}</div>
                  </div>
                </div>
              ))}
              {(commentsMap[p.id] ?? []).length === 0 && <p className="text-xs text-slate-500">Be the first to comment.</p>}
              <div className="flex gap-2">
                <input value={commentText} onChange={(e) => setCommentText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addComment(p.id)} placeholder="Write a comment…" className="flex-1 rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm outline-none focus:border-[var(--gold)]" />
                <button onClick={() => addComment(p.id)} className="gold-btn rounded-xl px-4 text-sm">Reply</button>
              </div>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
