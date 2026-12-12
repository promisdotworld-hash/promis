"use client";
import { useEffect, useMemo, useRef } from "react";
import { composePreview } from "@/lib/validate";
import { playtestScript, type PlaytestReport } from "@/lib/playtest";

/**
 * Play-test. Runs the built game in a real, sandboxed frame behind the canvas and lets the bot play it on the engine's own physics.
 * The frame answers once with its report (or with what it has when time runs out). This is the game being played, not read.
 */
export function Playtester({ files, onReport }: { files: Record<string, string>; onReport: (r: PlaytestReport | null) => void }) {
  const nonce = useMemo(() => Math.random().toString(36).slice(2) + Date.now().toString(36), []);
  const doc = useMemo(() => { const d = composePreview(files); const s = playtestScript(nonce); return /<head[^>]*>/i.test(d) ? d.replace(/<head[^>]*>/i, (m) => m + s) : s + d; }, [files, nonce]);
  const frame = useRef<HTMLIFrameElement | null>(null);
  const done = useRef(false);
  useEffect(() => {
    const finish = (r: PlaytestReport | null) => { if (done.current) return; done.current = true; onReport(r); };
    const onMsg = (e: MessageEvent) => {
      const d = e.data as { promisPlaytest?: string; report?: PlaytestReport };
      if (!d || d.promisPlaytest !== nonce || e.source !== frame.current?.contentWindow) return;
      finish(d.report ?? null);
    };
    addEventListener("message", onMsg);
    const t = setTimeout(() => finish(null), 130000);
    return () => { removeEventListener("message", onMsg); clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nonce]);
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden" style={{ opacity: 0.01 }} data-hidden-frame>
      <iframe ref={frame} title="Play-test" tabIndex={-1} sandbox="allow-scripts" srcDoc={doc} className="absolute left-0 top-0 border-0" style={{ width: 960, height: 600 }} />
    </div>
  );
}
