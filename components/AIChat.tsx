"use client";

import { useState, useRef, useEffect } from "react";

type Msg = { role: "user" | "ai"; text: string };

const SUGGESTIONS = [
  "Analyze BTC/USDT",
  "Explain RSI",
  "How should I size my position?",
  "What is support and resistance?",
];

export default function AIChat({ embedded = false }: { embedded?: boolean }) {
  const [messages, setMessages] = useState<Msg[]>([
    {
      role: "ai",
      text: "Hi! I'm the NAIROBI COIN FX AI assistant. Ask me to analyze a market, explain an indicator, or help with risk management.",
    },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  const send = async (text: string) => {
    if (!text.trim() || loading) return;
    setMessages((m) => [...m, { role: "user", text }]);
    setInput("");
    setLoading(true);
    try {
      const res = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text }),
      });
      const data = await res.json();
      setMessages((m) => [...m, { role: "ai", text: data.reply ?? "Sorry, I couldn't process that." }]);
    } catch {
      setMessages((m) => [...m, { role: "ai", text: "Network error. Please try again." }]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={`glass flex flex-col rounded-2xl ${embedded ? "h-[520px]" : "h-full"}`}>
      <div className="flex items-center gap-2 border-b border-white/10 p-4">
        <div className="flex h-9 w-9 items-center justify-center rounded-full gold-btn text-lg">🤖</div>
        <div>
          <div className="font-semibold">AI Trading Assistant</div>
          <div className="text-xs text-emerald-400">● Online</div>
        </div>
      </div>
      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {messages.map((m, i) => (
          <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
            <div
              className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-sm ${
                m.role === "user"
                  ? "gold-btn rounded-br-sm"
                  : "rounded-bl-sm bg-white/5 text-slate-200"
              }`}
            >
              {m.text}
            </div>
          </div>
        ))}
        {loading && (
          <div className="flex justify-start">
            <div className="rounded-2xl rounded-bl-sm bg-white/5 px-4 py-3 text-sm text-slate-400">
              Analyzing markets…
            </div>
          </div>
        )}
        <div ref={endRef} />
      </div>
      <div className="border-t border-white/10 p-3">
        <div className="mb-2 flex flex-wrap gap-1.5">
          {SUGGESTIONS.map((s) => (
            <button
              key={s}
              onClick={() => send(s)}
              className="rounded-full bg-white/5 px-2.5 py-1 text-xs text-slate-300 hover:bg-white/10"
            >
              {s}
            </button>
          ))}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send(input);
          }}
          className="flex gap-2"
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about any market…"
            className="flex-1 rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm outline-none focus:border-[var(--gold)]"
          />
          <button type="submit" className="gold-btn rounded-xl px-4 text-sm">
            Send
          </button>
        </form>
      </div>
    </div>
  );
}
