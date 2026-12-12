"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "@/components/Icons";
import { openAuth, openWorld } from "@/lib/account";
import { WORLDS, worldById, type World } from "@/lib/catalog";
import { Cover } from "./WorldCard";
import { sfx } from "@/lib/sfx";
import { markPlayed } from "@/lib/useProgress";
import { holdFilms } from "./LiveFilm";

/**
 * Everything about one world, over whatever page you were on: its picture as the backdrop, what it is, Play, Share, and the thing only
 * Promis has, "Build one like this". Play turns the same sheet into the game itself, full size. Opens from any card through openWorld(),
 * and from a link (?w=spellshot), so a world can be shared.
 */
export function WorldSheet() {
  const router = useRouter();
  const [w, setW] = useState<World | null>(null); const [playing, setPlaying] = useState(false); const [portal, setPortal] = useState<{ x: number; y: number; w: number; h: number } | null>(null); const [direct, setDirect] = useState(false); const [copied, setCopied] = useState(false); const [busy, setBusy] = useState(false); const [error, setError] = useState<string | null>(null);
  const frame = useRef<HTMLDivElement>(null);
  const setUrl = (id: string | null) => { try { const u = new URL(location.href); if (id) u.searchParams.set("w", id); else u.searchParams.delete("w"); history.replaceState(history.state, "", u); } catch {} };
  const close = useCallback(() => { setW(null); setPlaying(false); setError(null); setUrl(null); setPortal(null); setDirect(false); }, []);
  useEffect(() => {
    const on = (e: Event) => { const x = (e as CustomEvent<World>).detail; sfx.open(); setW(x); setPlaying(false); setCopied(false); setError(null); if (!x.community) setUrl(x.id); };
    addEventListener("promis:open-world", on);
    // straight into the game, the frame opening out of where the world was on screen
    const go = (e: Event) => { const d = (e as CustomEvent<{ w: World; from: { x: number; y: number; w: number; h: number } | null }>).detail; sfx.start(); if (!d.w.community) markPlayed(d.w.id); if (d.w.external) { window.open(d.w.play, "_blank", "noopener,noreferrer"); return; } setW(d.w); setPortal(d.from); setDirect(true); setPlaying(true); setCopied(false); setError(null); if (!d.w.community) setUrl(d.w.id); };
    addEventListener("promis:play-world", go);
    const linked = worldById(new URLSearchParams(location.search).get("w")); if (linked) setW(linked);
    return () => { removeEventListener("promis:open-world", on); removeEventListener("promis:play-world", go); };
  }, []);
  useEffect(() => { holdFilms(!!w && playing); return () => holdFilms(false); }, [w, playing]); // the stage's own film stops while a game is played, and comes back after
  useEffect(() => {
    if (!w) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") { if (playing && !direct) setPlaying(false); else close(); } }; addEventListener("keydown", k);
    const prev = document.body.style.overflow; document.body.style.overflow = "hidden";
    return () => { removeEventListener("keydown", k); document.body.style.overflow = prev; };
  }, [w, playing, direct, close]);
  if (!w) return null;

  const link = w.community ? w.community.site : `${location.origin}/games?w=${w.id}`;
  const share = async () => { try { if (navigator.share && matchMedia("(pointer: coarse)").matches) await navigator.share({ title: w.name, text: w.tagline, url: link }); else { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 1800); } } catch {} };
  const play = () => { sfx.start(); if (!w.community) markPlayed(w.id); if (w.external) window.open(w.play, "_blank", "noopener,noreferrer"); else setPlaying(true); };
  const remix = async () => {
    if (!w.community) return; setBusy(true); setError(null);
    try { const r = await fetch("/api/showcase", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ slug: w.community.slug }) }); const j = await r.json(); if (r.status === 401) { openAuth(() => remix()); return; } if (!r.ok) throw new Error(j.error || "Could not copy this project"); close(); router.push(`/lab/${j.id}`); }
    catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  const more = WORLDS.filter((x) => x.id !== w.id).sort((a, b) => Number(b.filter === w.filter) - Number(a.filter === w.filter)).slice(0, 4);

  if (playing) return (
    <div className={`fixed inset-0 z-[75] flex flex-col bg-black ${portal ? "portal" : ""}`} style={{ top: "var(--vvt, 0px)", height: "var(--vvh, 100dvh)", ...(portal ? { ["--pt" as string]: `${portal.y}px`, ["--pl" as string]: `${portal.x}px`, ["--pr" as string]: `calc(100vw - ${portal.x + portal.w}px)`, ["--pb" as string]: `calc(100% - ${portal.y + portal.h}px)` } : {}) }}>
      <div className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-white/10 bg-[#08090a] px-3">
        <button type="button" onClick={() => (direct ? close() : setPlaying(false))} className="btn btn-sm btn-ghost"><Icon name="chevl" size={15} />{w.name}</button>
        <div className="flex items-center gap-1.5">
          <button type="button" onClick={share} className="btn btn-sm btn-ghost"><Icon name={copied ? "check" : "share"} size={15} /><span className="hidden sm:inline">{copied ? "Link copied" : "Share"}</span></button>
          <button type="button" onClick={() => frame.current?.requestFullscreen?.().catch(() => {})} className="btn btn-sm btn-ghost" aria-label="Full screen"><Icon name="expand" size={15} /></button>
          <button type="button" onClick={close} className="btn btn-sm btn-ghost" aria-label="Close"><Icon name="close" size={15} /></button>
        </div>
      </div>
      <div ref={frame} className="relative min-h-0 flex-1 bg-black">{w.cover && <img src={w.cover} alt="" aria-hidden className="portal-still absolute inset-0 h-full w-full object-cover" />}<iframe title={`${w.name}, playable`} src={w.play} allow="fullscreen; gamepad; autoplay" className="relative block h-full w-full border-0" /></div>
    </div>
  );

  return (
    <div className="overlay overflow-y-auto overscroll-contain" onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }} style={{ ["--aura" as string]: w.aura }}>
      <div role="dialog" aria-modal="true" aria-label={w.name} className="pop relative mx-auto min-h-full w-full max-w-5xl overflow-hidden bg-[#0a0b0c] lg:my-8 lg:min-h-0 lg:rounded-[1.5rem] lg:shadow-2xl" style={{ boxShadow: "0 0 0 1px var(--line-soft), 0 60px 120px -40px #000" }}>
        <button type="button" onClick={close} aria-label="Close" className="absolute right-4 top-[calc(1rem+var(--sat))] z-20 grid h-9 w-9 place-items-center rounded-full bg-ink text-void transition-transform hover:scale-105 active:scale-95"><Icon name="close" size={17} /></button>
        <div aria-hidden className="relative h-44 overflow-hidden sm:h-56">
          {w.cover ? <span className="absolute inset-[-20%] bg-cover bg-center" style={{ backgroundImage: `url(${w.cover})`, filter: "blur(38px) saturate(1.45) brightness(0.85)" }} /> : <span className="absolute inset-0" style={{ background: `radial-gradient(90% 140% at 20% 0%, color-mix(in srgb, ${w.aura} 45%, transparent), transparent 70%)` }} />}
          <span className="absolute inset-0" style={{ background: "linear-gradient(0deg, #0a0b0c 0%, rgba(10,11,12,0.35) 60%, rgba(10,11,12,0.1) 100%)" }} />
        </div>
        <div className="relative -mt-28 px-5 pb-10 sm:-mt-36 sm:px-9">
          <div className="grid items-end gap-6 md:grid-cols-[minmax(0,24rem)_minmax(0,1fr)]">
            <button type="button" onClick={play} aria-label={`Play ${w.name}`} className="group relative block aspect-[16/10] w-full overflow-hidden rounded-2xl" style={{ boxShadow: `0 0 0 1px rgba(255,255,255,.14), 0 30px 60px -24px #000, 0 0 80px -18px ${w.aura}` }}>
              <Cover w={w} eager className="h-full w-full object-cover transition-transform duration-700 ease-core group-hover:scale-[1.04]" />
              <span className="absolute inset-0 grid place-items-center bg-black/0 transition-colors duration-300 group-hover:bg-black/25"><span className="grid h-14 w-14 scale-90 place-items-center rounded-full bg-ink text-void opacity-0 transition-all duration-300 group-hover:scale-100 group-hover:opacity-100"><Icon name="play" size={22} /></span></span>
            </button>
            <div className="min-w-0 pb-1">
              <h2 className="text-[clamp(2rem,4.6vw,3.25rem)] font-normal leading-none tracking-[-0.04em] text-ink">{w.name}</h2>
              <div className="mt-3 flex flex-wrap gap-1.5"><span className="chip">{w.genre}</span>{w.tags.map((t) => <span key={t} className="chip">{t}</span>)}{w.community && <span className="chip chip-live">Live</span>}</div>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-silver/80">{w.tagline}</p>
              <div className="mt-5 flex flex-wrap gap-2">
                <button type="button" onClick={play} className="btn btn-lg btn-sq aura-btn"><Icon name="play" size={16} />Play{w.external ? "" : " now"}</button>
                {w.idea && <Link href={`/create?idea=${encodeURIComponent(w.idea)}${w.like ? `&like=${w.like}` : ""}`} onClick={close} className="btn btn-lg btn-sq btn-ghost"><Icon name="wand" size={16} />Build one like this</Link>}
                {w.community?.remix && <button type="button" onClick={remix} disabled={busy} className="btn btn-lg btn-sq btn-ghost"><Icon name="remix" size={16} />{busy ? "Copying" : "Remix"}</button>}
                <button type="button" onClick={share} className="btn btn-lg btn-sq btn-ghost"><Icon name={copied ? "check" : "share"} size={16} />{copied ? "Link copied" : "Share"}</button>
              </div>
              {error && <p role="alert" className="mt-3 text-xs text-[var(--bad)]">{error}</p>}
            </div>
          </div>
          <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,1fr)_17rem]">
            <div>
              <h3 className="h-sec">About {w.name}</h3>
              <p className="mt-3 max-w-2xl text-[0.9375rem] leading-[1.7] text-silver/85">{w.text}</p>
              {!w.community && <div className="surface mt-7 flex flex-wrap items-center justify-between gap-4 p-5" style={{ background: `radial-gradient(120% 140% at 0% 0%, color-mix(in srgb, ${w.aura} 14%, transparent), transparent 60%), #0c0d0e` }}>
                <div className="max-w-md"><p className="text-[0.9375rem] text-ink">Promis can build you a game like this.</p><p className="sub mt-1">The same format with a new map, a new cast and your own story. Or start from a blank page.</p></div>
                <Link href={w.idea ? `/create?idea=${encodeURIComponent(w.idea)}${w.like ? `&like=${w.like}` : ""}` : "/create"} onClick={close} className="btn btn-solid">Make it yours<Icon name="arrow" size={15} /></Link>
              </div>}
              {w.community && <p className="sub mt-6">Published by its creator at <a href={w.community.site} target="_blank" rel="noreferrer" className="text-silver underline underline-offset-4 hover:text-ink">{w.community.site.replace(/^https?:\/\//, "")}</a>.</p>}
            </div>
            <aside>
              <h3 className="h-sec">More worlds</h3>
              <ul className="mt-4 grid gap-3">{more.map((x) => (
                <li key={x.id}><button type="button" onClick={() => openWorld(x)} className="group flex w-full items-center gap-3 rounded-xl p-1.5 text-left transition-colors hover:bg-white/5"><span className="relative h-14 w-24 shrink-0 overflow-hidden rounded-lg"><Cover w={x} className="h-full w-full object-cover" /></span><span className="min-w-0"><span className="block truncate text-sm text-ink">{x.name}</span><span className="block truncate text-xs text-dim">{x.genre}</span></span></button></li>
              ))}</ul>
            </aside>
          </div>
        </div>
      </div>
    </div>
  );
}
