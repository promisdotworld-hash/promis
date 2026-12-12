"use client";
/* front UX: the one question Promis asks before building (or in the chat): 2 to 4 tappable answers plus free text. With no answer in
   20 s it gives way to the best guess and says so. */
import React, { useEffect, useRef, useState } from "react";
import { answerText, msLeft, openQuestion, QUESTION_MS, timeoutLine, type CardQuestion } from "@/lib/creation/question";

export function QuestionCard({ q, onAnswer, onTimeout, ms = QUESTION_MS, compact = false }: { q: CardQuestion; onAnswer: (text: string) => void; onTimeout?: () => void; ms?: number; compact?: boolean }) {
  const open = openQuestion(q), started = useRef(Date.now()), [left, setLeft] = useState(ms), [text, setText] = useState(""), [done, setDone] = useState<string | null>(null);
  useEffect(() => { if (done) return; const t = setInterval(() => { const l = msLeft(started.current, Date.now(), ms); setLeft(l); if (l <= 0) { clearInterval(t); setDone(timeoutLine(open ?? q)); onTimeout?.(); } }, 250); return () => clearInterval(t); }, [done, ms, onTimeout, open, q]);
  if (!open) return null;
  if (done) return <p className={`rounded-2xl bg-white/[0.06] px-4 py-3 text-sm text-white/70 ring-1 ring-white/[0.08] ${compact ? "" : "max-w-[36rem]"}`} role="status">{done}</p>;
  const send = (a: string) => { const t = answerText(open, a); if (!t) return; setDone(`You answered: ${a.trim()}`); onAnswer(t); };
  return <div className={`rounded-2xl bg-white/[0.07] px-4 py-3 ring-1 ring-white/[0.1] ${compact ? "" : "max-w-[36rem]"}`} role="group" aria-label="A question before building">
    <p className="text-sm font-medium text-white">{open.text}</p>
    {open.choices.length > 0 && <div className="mt-2 flex flex-wrap gap-2">{open.choices.map((c) => <button key={c} type="button" onClick={() => send(c)} className="rounded-full bg-white/[0.1] px-3 py-1.5 text-sm text-white ring-1 ring-white/[0.12] hover:bg-white/[0.18]">{c}</button>)}</div>}
    <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); send(text); }}>
      <input value={text} onChange={(e) => setText(e.target.value)} maxLength={240} placeholder="Or say it in your own words" className="min-w-0 flex-1 rounded-full bg-black/30 px-3 py-1.5 text-sm text-white placeholder:text-white/40 outline-none ring-1 ring-white/[0.1]" />
      <button type="submit" disabled={!text.trim()} className="rounded-full bg-white px-3 py-1.5 text-sm font-medium text-black disabled:opacity-40">Answer</button>
    </form>
    <p className="mt-2 text-xs text-white/45">{`Otherwise I go with my best guess in ${Math.ceil(left / 1000)} s`}</p>
  </div>;
}
