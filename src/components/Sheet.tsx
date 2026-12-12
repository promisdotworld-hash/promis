"use client";
import { useEffect, useRef } from "react";

/**
 * One surface for every dialog. On a phone it is a bottom sheet: it slides up, can be dragged down by its handle to close,
 * and stays above the keyboard. On a desktop it is a centred dialog.
 */
export function Sheet({ title, onClose, children, plain }: { title: string; onClose: () => void; children: React.ReactNode; plain?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); }; addEventListener("keydown", k);
    if (matchMedia("(pointer: fine)").matches) ref.current?.querySelector<HTMLElement>("input,button:not([data-grab])")?.focus(); // on a phone this would throw the keyboard up at once
    const prev = document.body.style.overflow; document.body.style.overflow = "hidden";
    return () => { removeEventListener("keydown", k); document.body.style.overflow = prev; };
  }, [onClose]);
  const grab = (e: React.PointerEvent) => {
    const el = ref.current; if (!el) return; const y0 = e.clientY, t0 = performance.now(); let dy = 0;
    el.style.transition = "none";
    const move = (ev: PointerEvent) => { dy = Math.max(0, ev.clientY - y0); el.style.transform = `translateY(${dy}px)`; };
    const up = () => { removeEventListener("pointermove", move); removeEventListener("pointerup", up); removeEventListener("pointercancel", up);
      el.style.transition = ""; const fast = dy / Math.max(1, performance.now() - t0) > 0.55;
      if (dy > 120 || (fast && dy > 30)) { el.style.transform = "translateY(100%)"; setTimeout(onClose, 170); } else el.style.transform = ""; };
    addEventListener("pointermove", move); addEventListener("pointerup", up); addEventListener("pointercancel", up);
  };
  return (
    <div className="sheet-back fixed inset-x-0 z-[80] flex items-end justify-center bg-black/70 backdrop-blur-md lg:items-center lg:p-4" style={{ top: "var(--vvt, 0px)", height: "var(--vvh, 100dvh)" }} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={ref} role="dialog" aria-modal="true" aria-label={title} className="sheet sheet-new flex max-h-[calc(100%-2.5rem)] w-full max-w-md flex-col rounded-t-[1.75rem] lg:max-h-[calc(100%-2rem)] lg:rounded-[1.5rem]">
        <button data-grab type="button" aria-label="Close" onPointerDown={grab} onClick={(e) => { if (e.detail === 0) onClose(); }} className="grid h-7 w-full shrink-0 cursor-grab touch-none place-items-center lg:hidden"><span className="h-1 w-10 rounded-full bg-line" /></button>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 pt-1 lg:p-7" style={{ paddingBottom: "max(1.5rem, env(safe-area-inset-bottom))" }}>
          {!plain && <div className="flex items-start justify-between gap-4"><h2 className="text-[1.625rem] leading-tight tracking-[-0.03em] text-ink">{title}</h2><button data-grab onClick={onClose} aria-label="Close" className="-mr-2 -mt-1 hidden h-9 w-9 place-items-center rounded-full text-dim transition-colors hover:bg-white/10 hover:text-ink lg:grid"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg></button></div>}
          {children}
        </div>
      </div>
    </div>
  );
}
