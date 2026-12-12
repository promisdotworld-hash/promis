"use client";
/* The reviewer in the Lab: once a world stands with its models, Promis checks it against the creator's words (twice at most), sending a few
   small pictures only when the check asks for them, and says honestly what matches and what is missing. */
import { useCallback, useEffect, useRef, useState } from "react";
import { postWorld, fromWorld } from "./live-versions";

export interface ReviewView { round: number; rounds: number; more: boolean; met: number; of: number; line: string; offered: { what: string; ask: string; usd: number }[]; replan: { reason: string } | null; applied: { round: number; ops: number; land?: number }[] }
/** Asks the running world for its views (above, the hero, two wide ones), small. */
export function captureViews(width = 448, timeoutMs = 20000): Promise<{ data: string }[]> {
  return new Promise((resolve) => { const id = "rv" + Math.random().toString(36).slice(2), t = setTimeout(() => { removeEventListener("message", on); resolve([]); }, timeoutMs);
    const on = (e: MessageEvent) => { if (!fromWorld(e)) return; const d = e.data; if (!d || d.type !== "promis-captures" || d.id !== id) return; clearTimeout(t); removeEventListener("message", on); resolve(Array.isArray(d.shots) ? d.shots.filter((s: { name?: string; data?: string }) => typeof s.data === "string" && ["above", "hero", "plaza", "reference"].includes(String(s.name))).slice(0, 4).map((s: { data: string }) => ({ data: s.data })) : []); };
    addEventListener("message", on); postWorld({ type: "promis-capture", id, width }); });
}
/** What the Lab does with one finished world job: at most two review rounds, the second after the free fixes have gone in. key changes when a new world job finishes. */
export function useWorldReview(projectId: string, key: string | null, ready: boolean) {
  const [review, setReview] = useState<ReviewView | null>(null), ran = useRef(new Set<string>());
  const round = useCallback(async (withPictures: boolean): Promise<{ review: ReviewView | null; ran: boolean; needsPictures: boolean } | null> => { try { const images = withPictures ? await captureViews() : undefined; const r = await fetch(`/api/creation/${projectId}/review`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(images && images.length ? { images } : {}) }); if (!r.ok) return null; return await r.json(); } catch { return null; } }, [projectId]);
  useEffect(() => { if (!key || !ready || ran.current.has(key)) return; ran.current.add(key); let off = false;
    void (async () => { let r = await round(false); if (r?.needsPictures) r = await round(true); if (off || !r?.review) return; setReview(r.review);
      /* the first round's free fixes went in: look once more when they have settled, and stop there */
      if (r.review.rounds === 1 && r.review.more && r.review.applied.length) { await new Promise((s) => setTimeout(s, 9000)); if (off) return; let r2 = await round(false); if (r2?.needsPictures) r2 = await round(true); if (!off && r2?.review) setReview(r2.review); } })();
    return () => { off = true; }; }, [key, ready, round]);
  return { review, clear: () => setReview(null) };
}
