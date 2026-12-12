"use client";
import { useRef } from "react";

export function PromptField({ value, onChange, onSubmit, busy, error, autoFocus, placeholder = "What will you create?", id = "prompt" }: {
  value: string; onChange: (v: string) => void; onSubmit: () => void; busy?: boolean; error?: string | null; autoFocus?: boolean; placeholder?: string; id?: string;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const grow = () => { const el = ref.current; if (el) { el.style.height = "auto"; el.style.height = Math.min(el.scrollHeight, 160) + "px"; } };
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (!busy && value.trim()) onSubmit(); }} className="w-full">
      <div className="group relative flex items-end gap-3 rounded-[1.75rem] border border-line bg-deep/80 py-2.5 pl-6 pr-2.5 backdrop-blur-sm transition-[border-color,box-shadow] duration-300 ease-core focus-within:border-dim focus-within:shadow-[0_0_0_4px_rgba(244,244,242,0.04)]">
        <label htmlFor={id} className="sr-only">Describe what you want to create</label>
        <textarea id={id} ref={ref} rows={1} value={value} autoFocus={autoFocus} placeholder={placeholder} disabled={busy} maxLength={8000}
          onChange={(e) => { onChange(e.target.value); grow(); }}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); if (!busy && value.trim()) onSubmit(); } }}
          className="min-h-[2.5rem] flex-1 resize-none bg-transparent py-2 text-[1.0625rem] leading-6 text-ink outline-none placeholder:text-faint disabled:opacity-60" />
        <button type="submit" disabled={busy || !value.trim()} aria-label="Create"
          className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-ink text-void transition-[transform,background,opacity] duration-200 ease-core hover:bg-silver active:scale-95 disabled:opacity-30">
          {busy ? <span className="h-3 w-3 animate-spin rounded-full border border-void border-t-transparent" /> :
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M2.5 8h11M9 3.5 13.5 8 9 12.5" /></svg>}
        </button>
      </div>
      <p role="alert" className="mt-2 min-h-[1rem] text-center text-xs text-[var(--bad)]">{error}</p>
    </form>
  );
}
