"use client";
import { useEffect, useMemo, useRef } from "react";
import { composePreview } from "@/lib/validate";

export interface RuntimeReport { errors: string[]; hidden: string[]; overflowX: number[]; checked: number }
type Raw = { promisReview: string; errors: string[]; hidden: string[]; overflowX: boolean; width: number; checked: number };

/**
 * Runtime review. Runs the built project in two real, sandboxed frames (desktop and phone width) behind the canvas,
 * lets the injected inspector scroll through it, and merges both reports. This is the browser judging the page, not the model.
 */
export function Reviewer({ files, checkText, onReport }: { files: Record<string, string>; checkText: boolean; onReport: (r: RuntimeReport) => void }) {
  const nonce = useMemo(() => Math.random().toString(36).slice(2) + Date.now().toString(36), []);
  const docs = useMemo(() => [1280, 390].map((w) => ({ w, doc: composePreview(files, { nonce: `${nonce}:${w}`, checkText }) })), [files, nonce, checkText]);
  const frames = useRef<(HTMLIFrameElement | null)[]>([]);
  const done = useRef(false);
  useEffect(() => {
    const got: Raw[] = [];
    const finish = () => {
      if (done.current) return; done.current = true;
      onReport({ errors: [...new Set(got.flatMap((g) => g.errors))].slice(0, 5), hidden: [...new Set(got.flatMap((g) => g.hidden))].slice(0, 6), overflowX: got.filter((g) => g.overflowX).map((g) => g.width), checked: Math.max(0, ...got.map((g) => g.checked)) });
    };
    const onMsg = (e: MessageEvent) => {
      const d = e.data as Raw;
      if (!d || typeof d.promisReview !== "string" || !d.promisReview.startsWith(nonce + ":")) return;
      if (!frames.current.some((f) => f?.contentWindow === e.source)) return; // only our own frames
      got.push(d); if (got.length === docs.length) finish();
    };
    addEventListener("message", onMsg);
    const t = setTimeout(finish, 45000); // a page that never reports is itself reported with what arrived
    return () => { removeEventListener("message", onMsg); clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nonce]);
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden" style={{ opacity: 0.01 }} data-hidden-frame data-fix="F4: behind the game, as the play-test frame is: on top, each frame a review drew showed for a moment as a dark flash">
      {docs.map((d, i) => <iframe key={d.w} ref={(el) => { frames.current[i] = el; }} title="Runtime review" tabIndex={-1} sandbox="allow-scripts" srcDoc={d.doc} className="absolute left-0 top-0 border-0" style={{ width: d.w, height: 800 }} />)}
    </div>
  );
}

export function reportProblems(r: RuntimeReport): string[] {
  return [
    ...r.errors.map((e) => `JavaScript error while the page ran: ${e}`),
    ...(r.hidden.length ? [`Text that never becomes visible, even when scrolled into view (${r.hidden.length} shown): ${r.hidden.map((h) => `"${h}"`).join("; ")}`] : []),
    ...r.overflowX.map((w) => `The page scrolls sideways at ${w}px width`),
  ];
}
