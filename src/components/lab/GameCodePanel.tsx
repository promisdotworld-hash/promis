"use client";
/* CODER2: a small panel in the Lab that shows the errors the game's own code reported while it ran, with one button that asks the coder for
   one repair from them (admin test worlds only: the server answers 403 for anyone else, and the panel then hides itself). */
import { useEffect, useState } from "react";
import { fromWorld } from "./live-versions";
import { collectPlayError, panelLine, type PlayErr } from "./game-code";

export function GameCodePanel({ projectId, onChanged }: { projectId: string; onChanged: () => void | Promise<void> }) {
  const [errs, setErrs] = useState<PlayErr[]>([]), [busy, setBusy] = useState(false), [note, setNote] = useState<string | null>(null), [hidden, setHidden] = useState(false);
  useEffect(() => { const on = (e: MessageEvent) => { if (!fromWorld(e)) return; const d = e.data; if (d && d.type === "promis-play-ready") { setErrs([]); setNote(null); } setErrs((l) => collectPlayError(l, d)); }; addEventListener("message", on); return () => removeEventListener("message", on); }, []);
  if (hidden || !errs.length) return null;
  const fix = async () => {
    setBusy(true); setNote("Fixing the game's code");
    try {
      const r = await fetch(`/api/creation/${projectId}/code-fix`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ errors: errs.map(({ kind, where, message }) => ({ kind, where, message })) }) });
      const x = await r.json().catch(() => ({}));
      if (r.status === 403) { setHidden(true); return; }
      if (r.ok && x.ok) { setErrs([]); setNote(null); await onChanged(); return; }
      setNote(x.error || (Array.isArray(x.faults) && x.faults[0] ? `Still not right: ${x.faults[0]}` : "The fix did not work"));
    } catch (e) { setNote((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <div className="fixed bottom-24 left-4 z-[38] max-w-sm rounded-xl border border-white/10 bg-black/75 p-3 text-xs text-white/85 shadow-lg backdrop-blur" data-game-code-panel>
      <div className="mb-1 font-medium text-white">Game code</div>
      <p className="mb-2 break-words text-white/70">{note ?? panelLine(errs)}</p>
      <div className="flex gap-2">
        <button type="button" disabled={busy} onClick={() => void fix()} className="rounded-full bg-white px-3 py-1 text-black disabled:opacity-50">{busy ? "Fixing" : "Fix the game code"}</button>
        <button type="button" onClick={() => setHidden(true)} className="rounded-full px-3 py-1 text-white/60 hover:text-white">Hide</button>
      </div>
    </div>
  );
}
