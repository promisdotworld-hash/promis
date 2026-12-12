"use client";
import { useEffect, useRef, useState } from "react";

/**
 * A world running for real behind its picture: the game itself, opened as a silent film (?film, no interface, a slow camera
 * through the world). It is only started where it can be afforded: a desktop pointer, motion allowed, no data saver. Only one
 * film runs at a time across the page, the picture stays until the world has drawn its first frames, and the film is closed
 * again the moment it is not wanted, so nothing keeps running in the background.
 */
// The one film running now. A film the visitor asked for by resting on a card (rank 1) takes over from the stage's own (rank 0),
// and the stage does not take it back until that card lets go.
let current: { id: symbol; rank: number } | null = null;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((f) => f());
const claim = (id: symbol, rank: number) => { if (current && current.id !== id && current.rank > rank) return false; current = { id, rank }; tell(); return true; };
const release = (id: symbol) => { if (current?.id === id) { current = null; tell(); } };

/** While a game is being played, no film runs anywhere on the page: two worlds drawing at once is what makes a laptop stutter and drop its picture. */
const HOLD = Symbol("playing");
export const holdFilms = (on: boolean) => { if (on) { current = { id: HOLD, rank: 9 }; tell(); } else release(HOLD); };

export const canFilm = () => {
  if (typeof window === "undefined") return false;
  const nav = navigator as Navigator & { connection?: { saveData?: boolean }; deviceMemory?: number };
  return matchMedia("(hover: hover) and (pointer: fine)").matches && !matchMedia("(prefers-reduced-motion: reduce)").matches && !nav.connection?.saveData && (nav.deviceMemory ?? 8) >= 4;
};

export function LiveFilm({ src, on, rank = 1, className = "" }: { /** the world's play address */ src: string; on: boolean; /** 1 for a film asked for by the visitor, 0 for one that plays by itself */ rank?: number; className?: string }) {
  const me = useRef(Symbol("film")), frame = useRef<HTMLIFrameElement>(null);
  const [mounted, setMounted] = useState(false), [shown, setShown] = useState(false), [turn, setTurn] = useState(0);
  useEffect(() => { const f = () => setTurn((n) => n + 1); listeners.add(f); return () => { listeners.delete(f); release(me.current); }; }, []);
  useEffect(() => {
    if (on && canFilm()) { setShown(false); if (claim(me.current, rank)) setMounted(true); return; }
    release(me.current); setShown(false); const t = setTimeout(() => setMounted(false), 450); return () => clearTimeout(t); // fade out, then close the game
  }, [on, src, rank]);
  useEffect(() => { // another film took over, or the one in the way let go
    if (mounted && current && current.id !== me.current) { setShown(false); setMounted(false); }
    else if (!mounted && on && !current && canFilm() && claim(me.current, rank)) setMounted(true);
  }, [turn]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!mounted) return; let gone = false, t: ReturnType<typeof setTimeout>;
    // the film is shown once the game exists and has had a moment to draw its world; a game that never gets there is closed
    const start = Date.now(), poll = () => { if (gone) return; let ready = false; try { const w = frame.current?.contentWindow as (Window & { __pg?: unknown }) | null; ready = !!w?.__pg && !!w.document.querySelector("canvas"); } catch { ready = false; }
      if (ready) { t = setTimeout(() => !gone && setShown(true), 1300); return; } if (Date.now() - start > 20000) { setMounted(false); return; } t = setTimeout(poll, 250); };
    t = setTimeout(poll, 400); return () => { gone = true; clearTimeout(t); };
  }, [mounted, src]);
  if (!mounted) return null;
  const url = `${src}${src.includes("?") ? "&" : "?"}film=1`;
  return <iframe ref={frame} key={src} src={url} title="" aria-hidden="true" tabIndex={-1} allow="autoplay" className={`livefilm ${className}`} data-on={shown ? 1 : 0} />;
}
