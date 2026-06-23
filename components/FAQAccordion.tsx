"use client";

import { useState } from "react";

type FAQ = { id: number; category: string; question: string; answer: string };

export default function FAQAccordion({ faqs }: { faqs: FAQ[] }) {
  const [open, setOpen] = useState<number | null>(faqs[0]?.id ?? null);
  return (
    <div className="mx-auto max-w-3xl space-y-3">
      {faqs.map((f) => (
        <div key={f.id} className="glass overflow-hidden rounded-xl">
          <button
            onClick={() => setOpen(open === f.id ? null : f.id)}
            className="flex w-full items-center justify-between gap-4 p-5 text-left"
          >
            <span className="font-medium">
              <span className="mr-2 text-xs uppercase tracking-wide text-[var(--gold)]">{f.category}</span>
              {f.question}
            </span>
            <span className={`text-[var(--gold)] transition-transform ${open === f.id ? "rotate-45" : ""}`}>＋</span>
          </button>
          {open === f.id && <div className="px-5 pb-5 text-sm leading-relaxed text-slate-400">{f.answer}</div>}
        </div>
      ))}
    </div>
  );
}
