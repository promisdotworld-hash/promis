"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { boot } from "@/lib/boot";

/**
 * The entrance. A hand in the dark, a world forming above it, the camera moving into that world, and the world opening into the real page.
 * The film is a prepared cut of the source footage (about 4.1 s on a desktop, 3.2 s on a phone), never the whole 15 seconds.
 * It is a real loading layer: the page renders underneath from the first moment, and the layer lifts when the film has reached its end
 * and the hero is drawn. It never shows a percentage, never waits without a limit, and plays once per browser.
 */
const SEEN = "promis:intro", SESSION = "core:booted";
const FILM = { wide: "/intro/intro.mp4", tall: "/intro/intro-m.mp4" };
const MAX_WAIT = 9000; // whatever happens, the page is the visitor's after this
const useIso = typeof window === "undefined" ? useEffect : useLayoutEffect;

export default function Loader() {
  const [phase, setPhase] = useState<"film" | "open" | "gone">("film");
  const [mode, setMode] = useState<null | "film" | "quick">(null); // quick: a returning visitor, reduced motion or a saving connection gets no film, only a short fade
  const [canSkip, setCanSkip] = useState(false);
  const video = useRef<HTMLVideoElement>(null), skip = useRef<HTMLButtonElement>(null);
  const open = useRef<(fast?: boolean) => void>(() => {});

  // Decided before the first paint, so a visitor who has seen it never sees a frame of it again.
  useIso(() => {
    let seen = false, session = false;
    try { session = !!sessionStorage.getItem(SESSION); seen = !!localStorage.getItem(SEEN); } catch {}
    if (session) { setPhase("gone"); return; } // moving around the site, or a refresh in the same session: nothing at all
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    setMode(seen || matchMedia("(prefers-reduced-motion: reduce)").matches || conn?.saveData || /(^|-)2g$/.test(conn?.effectiveType ?? "") ? "quick" : "film");
  }, []);

  useEffect(() => {
    if (phase !== "film" || !mode) return;
    const quick = mode === "quick";
    const root = document.documentElement, prev = root.style.overflow; root.style.overflow = "hidden"; // the page cannot be scrolled while it is covered
    let ready = false, ended = false, done = false;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const finish = (fast = false) => {
      if (done) return; done = true;
      try { sessionStorage.setItem(SESSION, "1"); localStorage.setItem(SEEN, "1"); } catch {}
      root.style.setProperty("--intro-out", fast ? "380ms" : "1100ms"); setPhase("open");
    };
    open.current = finish;
    const tryOpen = () => { if (ready && ended) finish(quick); };
    // The hero is ready when its figure has drawn a frame (or reported that it cannot), and the typefaces are in.
    const off = boot.on(({ name }) => { if (name === "entity") { ready = true; tryOpen(); } });
    timers.push(setTimeout(() => { ready = true; ended = true; tryOpen(); }, MAX_WAIT));
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") finish(true); };
    addEventListener("keydown", key);

    const v = video.current;
    if (quick || !v) { timers.push(setTimeout(() => { ended = true; tryOpen(); }, 350)); }
    else {
      const end = () => { ended = true; tryOpen(); };
      const fail = () => { ended = true; ready ? finish(true) : tryOpen(); }; // no film: the page simply appears as soon as it is ready
      v.addEventListener("ended", end); v.addEventListener("error", fail);
      v.src = matchMedia("(max-width: 760px) and (orientation: portrait)").matches ? FILM.tall : FILM.wide;
      v.play().catch(fail); // a browser that refuses to play gets the page, not a frozen frame
      timers.push(setTimeout(() => { if (v.readyState < 2) fail(); }, 3500)); // nothing to show after 3.5 s: do not make anyone wait for a film
      timers.push(setTimeout(() => setCanSkip(true), 700));
      return () => { v.removeEventListener("ended", end); v.removeEventListener("error", fail); cleanup(); };
    }
    function cleanup() { timers.forEach(clearTimeout); off(); removeEventListener("keydown", key); root.style.overflow = prev; }
    return cleanup;
  }, [phase, mode]);

  // The layer has lifted: hand the page over and let go of the film.
  useEffect(() => {
    if (phase !== "open") return;
    const ms = parseInt(getComputedStyle(document.documentElement).getPropertyValue("--intro-out")) || 1100;
    const id = setTimeout(() => { const v = video.current; if (v) { v.pause(); v.removeAttribute("src"); v.load(); } setPhase("gone"); }, ms + 40);
    return () => clearTimeout(id);
  }, [phase]);

  if (phase === "gone") return null;
  return (
    <div role="status" aria-live="polite" aria-label="Promis is opening" data-phase={phase} className="intro fixed inset-0 z-[100] overflow-hidden bg-black">
      {mode === "film" && <video ref={video} muted playsInline preload="auto" disablePictureInPicture aria-hidden="true" tabIndex={-1} className="intro-film absolute inset-0 h-full w-full object-cover" />}
      {mode === "film" && <button ref={skip} type="button" onClick={() => open.current(true)} className="intro-skip label absolute bottom-[calc(1.5rem+env(safe-area-inset-bottom))] right-[var(--pad)] px-2 py-2 !text-[0.625rem] hover:text-ink focus-visible:text-ink" style={{ opacity: canSkip && phase === "film" ? 1 : 0 }}>Skip intro</button>}
    </div>
  );
}
