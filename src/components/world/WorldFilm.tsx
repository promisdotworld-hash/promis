"use client";
import { useEffect, useRef, useState } from "react";
import type { World } from "@/lib/catalog";

/**
 * A world's film: a recorded loop of the game itself (/films/<id>.mp4), filmed in full resolution on a real graphics card in
 * Admin, Films. A video plays smoothly at no cost to the page, where a running game would not. Until a world has been filmed
 * this shows nothing and the picture underneath stays. The film fades in once it is actually playing, and fades over its own
 * loop point so the cut is never seen.
 */
/** Which worlds have been filmed: public/films/films.json, written by the recorder. Read once per visit, so nothing is asked for that is not there. */
let list: Promise<Set<string>> | null = null;
const filmed = () => (list ??= fetch("/films/films.json", { cache: "no-cache" }).then((r) => (r.ok ? r.json() : { films: [] })).then((j: { films?: string[] }) => new Set(j.films ?? [])).catch(() => new Set<string>()));
function useFilmed(w: World) { const [has, setHas] = useState(false); useEffect(() => { let on = true; if (w.film) void filmed().then((s) => { if (on) setHas(s.has(w.id)); }); else setHas(false); return () => { on = false; }; }, [w.id, w.film]); return has; }

export const filmSrc = (w: World) => (w.film ? `/films/${w.id}.mp4` : null);
export const stillSrc = (w: World) => (w.film ? `/films/${w.id}.jpg` : null);

export function WorldFilm({ w, on, className = "" }: { w: World; on: boolean; className?: string }) {
  const has = useFilmed(w), src = has ? filmSrc(w) : null, v = useRef<HTMLVideoElement>(null);
  const [shown, setShown] = useState(false), [gone, setGone] = useState(false);
  useEffect(() => { setShown(false); setGone(false); }, [src]);
  useEffect(() => { const el = v.current; if (!el) return; if (on) el.play().catch(() => {}); else { el.pause(); setShown(false); } }, [on, gone]);
  if (gone || !src) return null;
  return (
    <video ref={v} key={src} src={src} muted playsInline loop preload={on ? "auto" : "none"} autoPlay={on} aria-hidden tabIndex={-1}
      onPlaying={() => setShown(true)}
      onTimeUpdate={(e) => { const el = e.currentTarget, left = el.duration - el.currentTime; el.style.opacity = shown && left < 0.45 ? String(Math.max(0, left / 0.45)) : ""; }}
      onError={() => setGone(true)}
      className={`worldfilm ${className}`} data-on={shown && on ? 1 : 0} />
  );
}

/** The sharpest picture there is of a world: its filmed still when it has one, otherwise its cover. */
export function Still({ w, className = "", eager, on }: { w: World; className?: string; eager?: boolean; on?: boolean }) {
  const has = useFilmed(w), hi = has ? stillSrc(w) : null, [bad, setBad] = useState(false), src = hi && !bad ? hi : w.cover;
  if (!src) return null;
  return <img src={src} alt="" data-on={on === undefined ? undefined : on ? 1 : 0} draggable={false} loading={eager ? "eager" : "lazy"} decoding="async" className={className} onError={() => { if (src === hi) setBad(true); }} />;
}
