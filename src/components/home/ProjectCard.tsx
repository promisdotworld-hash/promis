"use client";
import Link from "next/link";
import { useRef, useState } from "react";
import { Mark } from "@/components/Mark";
import { canFilm } from "@/components/world/LiveFilm";
import { ago, hueOf, type ProjectItem } from "@/lib/useWorlds";

/**
 * One of your own projects. Its picture is taken from the game itself the last time it ran in the Lab, and resting on the card
 * plays the few seconds of film taken then. Until it has run, the card carries its name on a tone of its own.
 */
export function ProjectCard({ p }: { p: ProjectItem }) {
  const h = hueOf(p.id + p.name), a = `hsl(${h} 70% 66%)`, v = encodeURIComponent(p.updatedAt);
  const [still, setStill] = useState(p.current > 0), [pic, setPic] = useState(false), [film, setFilm] = useState(false), [playing, setPlaying] = useState(false), [noFilm, setNoFilm] = useState(false);
  const wait = useRef<ReturnType<typeof setTimeout>>(undefined);
  const enter = (e: React.PointerEvent) => { if (e.pointerType !== "mouse" || !pic || noFilm || !canFilm()) return; clearTimeout(wait.current); wait.current = setTimeout(() => setFilm(true), 260); };
  const leave = () => { clearTimeout(wait.current); setFilm(false); setPlaying(false); };
  return (
    <Link href={`/lab/${p.id}`} onPointerEnter={enter} onPointerLeave={leave} className="wcard group" style={{ ["--a" as string]: a }}>
      <span className="wcard-art block" style={{ background: `radial-gradient(90% 120% at 12% 0%, hsl(${h} 60% 30% / .55), transparent 62%), radial-gradient(70% 90% at 100% 100%, hsl(${(h + 60) % 360} 60% 26% / .5), transparent 60%), #0c0d0e` }}>
        {still && <img src={`/api/projects/${p.id}/cover?k=still&v=${v}`} alt="" draggable={false} loading="lazy" onLoad={() => setPic(true)} onError={() => setStill(false)} className={`absolute inset-0 transition-opacity duration-500 ${pic ? "opacity-100" : "opacity-0"}`} />}
        {film && <video src={`/api/projects/${p.id}/cover?k=clip&v=${v}`} muted loop playsInline autoPlay onPlaying={() => setPlaying(true)} onError={() => { setNoFilm(true); setFilm(false); }} className={`livefilm object-cover ${playing ? "" : ""}`} data-on={playing ? 1 : 0} aria-hidden />}
        <span className={`absolute inset-0 z-[2] flex flex-col justify-between p-4 ${pic ? "bg-[linear-gradient(180deg,transparent_45%,rgba(0,0,0,0.72))]" : ""}`}><Mark size={22} className={pic ? "text-white/0" : "text-ink/60"} /><span className="line-clamp-2 text-xl leading-tight tracking-tight text-ink [text-shadow:0_1px_12px_rgba(0,0,0,0.5)]">{p.name}</span></span>
        <span className={`chip absolute right-2.5 top-2.5 z-[2] !h-6 !text-[0.6875rem] ${p.current ? "" : "!text-[var(--warn)]"}`}>{p.current ? `v${p.current}` : "Not built yet"}</span>
      </span>
      <span className="mt-2.5 block px-0.5"><span className="block truncate text-sm text-silver">{p.prompt}</span><span className="mt-0.5 block text-xs text-faint">Edited {ago(p.updatedAt)}</span></span>
    </Link>
  );
}
