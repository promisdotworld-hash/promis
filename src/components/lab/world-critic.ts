"use client";
/* Front Q2: the picture critic in the Lab. When a new world has just been built from words, it stays behind a short "settling the world"
   veil while the world draws four small views of itself off the screen, the critic looks at them, and its fixes go in live. Then the veil
   lifts. Never longer than about ten seconds: whatever has not answered by then is let go and the world is shown as it stands. */
import { useEffect, useRef, useState } from "react";
import { postWorld, fromWorld } from "./live-versions";

export const CRITIC_WAIT_MS = 10000;
type Shot = { name: string; data: string };
type Fix = { kind: string; target?: string; size?: number; yaw?: number; toward?: string; reason?: string };
export type CriticResult = { fixes: Fix[]; more: boolean; notice?: string; version?: number | null; skip?: string; /** LOOK-C: an art pass saved a new version; the loop may wait this much longer for its second look */ extendMs?: number };

/** Asks the running world for its critic views; resolves [] when it does not answer in time. */
export function criticViews(width = 512, timeoutMs = 2500): Promise<Shot[]> {
  return new Promise((resolve) => { const id = "cv" + Math.random().toString(36).slice(2), t = setTimeout(() => { removeEventListener("message", on); resolve([]); }, timeoutMs);
    const on = (e: MessageEvent) => { if (!fromWorld(e)) return; const d = e.data; if (!d || d.type !== "promis-critic-shots" || d.id !== id) return; clearTimeout(t); removeEventListener("message", on);
      resolve(Array.isArray(d.shots) ? d.shots.filter((s: Shot) => s && typeof s.data === "string" && s.data.length > 100).slice(0, 4) : []); };
    addEventListener("message", on); postWorld({ type: "promis-critic-views", id, width }); });
}
/** Sends fixes to the running world; resolves with what it made, or [] in time. */
export function criticFix(fixes: Fix[], timeoutMs = 1500): Promise<Fix[]> {
  if (!fixes.length) return Promise.resolve([]);
  return new Promise((resolve) => { const id = "cf" + Math.random().toString(36).slice(2), t = setTimeout(() => { removeEventListener("message", on); resolve([]); }, timeoutMs);
    const on = (e: MessageEvent) => { if (!fromWorld(e)) return; const d = e.data; if (!d || d.type !== "promis-critic-fixed" || d.id !== id) return; clearTimeout(t); removeEventListener("message", on); resolve(Array.isArray(d.applied) ? d.applied : []); };
    addEventListener("message", on); postWorld({ type: "promis-critic-fix", id, fixes }); });
}

/** One look of the critic, start to reveal, inside the deadline. Pure enough to test: views, post and fix are passed in. */
export async function criticLoop(io: { views: () => Promise<Shot[]>; post: (images: Shot[], round: number, signal: AbortSignal) => Promise<CriticResult | null>; fix: (f: Fix[]) => Promise<Fix[]>; now?: () => number; /** LOOK-C: shows the new version an art pass saved and resolves once it stands, so the second look sees it */ reload?: () => Promise<void> }, waitMs = CRITIC_WAIT_MS): Promise<{ rounds: number; fixed: number; notice: string | null; version: number | null; why: string }> {
  const now = io.now ?? (() => Date.now()); let end = now() + waitMs; const left = () => end - now(); let rounds = 0, fixed = 0, notice: string | null = null, version: number | null = null, why = "done";
  for (let round = 1; round <= 2; round++) {
    if (left() < 1500) { why = "time"; break; }
    const shots = await Promise.race([io.views(), new Promise<Shot[]>((r) => setTimeout(() => r([]), Math.max(0, left() - 1000)))]); if (!shots.length) { why = "no views"; break; }
    const ac = new AbortController(), t = setTimeout(() => ac.abort(), Math.max(0, left() - 300)); let r: CriticResult | null = null;
    try { r = await io.post(shots, round, ac.signal); } catch { r = null; } finally { clearTimeout(t); }
    if (!r) { why = left() <= 300 ? "time" : "no answer"; break; } rounds++; if (r.skip) { why = r.skip; break; }
    if (r.version) { version = r.version; notice = r.notice || null; if (r.more && io.reload && round < 2) { end += Math.max(0, Math.min(10000, r.extendMs ?? 0)); try { await io.reload(); } catch { break; } version = null; continue; } break; } /* LOOK-C: an art pass is shown, then looked at once more */
    if (r.fixes.length) fixed += (await io.fix(r.fixes)).length; notice = r.notice || null;
    if (!r.more) break;
  }
  return { rounds, fixed, notice, version, why };
}

/** The Lab's hook: key is the job that just built a world (null otherwise). settling is true while the veil should stand. */
export function useWorldCritic(projectId: string, key: string | null, onVersion?: () => Promise<void> | void) {
  const [settling, setSettling] = useState(false), [notice, setNotice] = useState<string | null>(null), ran = useRef(new Set<string>());
  useEffect(() => { if (!key || ran.current.has(key)) return; ran.current.add(key); let off = false; setSettling(true);
    let hard = setTimeout(() => { if (!off) setSettling(false); }, CRITIC_WAIT_MS + 6000);
    /* the world says it stands (its first-minute report) before it is looked at; an old world that never says so is shown in time */
    const built = new Promise<void>((resolve) => { const t = setTimeout(() => { removeEventListener("message", on); resolve(); }, 6000); const on = (e: MessageEvent) => { if (!fromWorld(e)) return; const d = e.data; if (d && d.type === "promis-first-minute") { clearTimeout(t); removeEventListener("message", on); resolve(); } }; addEventListener("message", on); });
    void (async () => { await built; if (off) return;
      const reload = async () => { clearTimeout(hard); hard = setTimeout(() => { if (!off) setSettling(false); }, CRITIC_WAIT_MS + 12000); if (onVersion) await onVersion(); await new Promise<void>((resolve) => { const t = setTimeout(() => { removeEventListener("message", on); resolve(); }, 7000); const on = (e: MessageEvent) => { if (!fromWorld(e)) return; const d = e.data; if (d && d.type === "promis-first-minute") { clearTimeout(t); removeEventListener("message", on); resolve(); } }; addEventListener("message", on); }); };
      const r = await criticLoop({ views: () => criticViews(), fix: (f) => criticFix(f), reload,
        post: async (images, round, signal) => { const res = await fetch(`/api/creation/${projectId}/critic`, { method: "POST", signal, headers: { "content-type": "application/json" }, body: JSON.stringify({ images, round }) }); if (!res.ok) return null; return (await res.json()) as CriticResult; } }).catch(() => null);
      if (off) return; if (r?.version && onVersion) { try { await onVersion(); } catch { /* the new land shows on the next load */ } } if (r?.notice) setNotice(r.notice); setSettling(false); })();
    return () => { off = true; clearTimeout(hard); setSettling(false); }; }, [key, projectId]); // eslint-disable-line react-hooks/exhaustive-deps
  return { settling, notice, clear: () => setNotice(null) };
}
