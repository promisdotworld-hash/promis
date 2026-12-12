"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Composer, useCreate } from "@/components/Composer";
import { Icon } from "@/components/Icons";
import { WORLDS } from "@/lib/catalog";
import { useAccount } from "@/lib/account";
import { useProjects, ago } from "@/lib/useWorlds";

const ART = WORLDS.filter((w) => ["shattermoon", "darkmagic", "spellshot", "spirebreak", "adventure", "city"].includes(w.id));
/** Create: one question and one box. Behind it, the light of worlds that already exist, changing slowly. */
export default function Create() {
  const c = useCreate(); const { account } = useAccount(); const { items } = useProjects(!!account);
  const [n, setN] = useState(0);
  useEffect(() => { if (matchMedia("(prefers-reduced-motion: reduce)").matches) return; const t = setInterval(() => { if (!document.hidden) setN((x) => (x + 1) % ART.length); }, 6500); return () => clearInterval(t); }, []);
  useEffect(() => { document.documentElement.style.setProperty("--aura", ART[n].aura); return () => { document.documentElement.style.removeProperty("--aura"); }; }, [n]);
  return (
    <main className="relative isolate flex min-h-[100svh] flex-col items-center justify-center overflow-hidden px-[var(--pad)] pb-bar pt-[calc(var(--top)+var(--sat)+1rem)]">
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
        {ART.map((w, i) => <div key={w.id} className="stage-wash !inset-[-8%]" data-on={i === n ? 1 : 0} style={{ backgroundImage: `url(${w.cover})`, filter: "blur(70px) saturate(1.5) brightness(0.5)" }} />)}
        <div className="absolute inset-0" style={{ background: "radial-gradient(70% 60% at 50% 42%, rgba(5,5,5,0.25), rgba(5,5,5,0.94) 82%)" }} />
        <div className="absolute inset-0 opacity-[0.09]" style={{ backgroundImage: "linear-gradient(var(--ink) 1px, transparent 1px), linear-gradient(90deg, var(--ink) 1px, transparent 1px)", backgroundSize: "56px 56px", maskImage: "radial-gradient(60% 55% at 50% 45%, #000, transparent 75%)", WebkitMaskImage: "radial-gradient(60% 55% at 50% 45%, #000, transparent 75%)" }} />
      </div>
      <h1 className="display rise text-center text-[clamp(2.3rem,5.6vw,4.6rem)]">What will you <em>build?</em></h1>
      <p className="rise mt-4 max-w-lg text-center text-dim" style={{ ["--d" as string]: "100ms" }}>Say it in a sentence. Promis plans it, builds it in 3D and hands you something to play.</p>
      <div className="rise mt-8 w-full max-w-2xl" style={{ ["--d" as string]: "200ms" }}>
        {items && items[0] && (
          <Link href={`/lab/${items[0].id}`} className="group mb-2.5 flex items-center justify-between gap-3 rounded-2xl bg-[#0d0e0f]/80 px-4 py-3 backdrop-blur transition-colors hover:bg-[#141617]" style={{ boxShadow: "inset 0 0 0 1px var(--line-soft)" }}>
            <span className="flex min-w-0 items-center gap-3"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white/[0.07] text-dim"><Icon name="folder" size={17} /></span><span className="min-w-0"><span className="block truncate text-sm text-ink">{items[0].name}</span><span className="block text-xs text-dim">{items[0].current ? `Version ${items[0].current}` : "Not built yet"}, edited {ago(items[0].updatedAt)}</span></span></span>
            <span className="flex shrink-0 items-center gap-1.5 text-xs text-dim transition-colors group-hover:text-ink">Keep going<Icon name="arrow" size={14} /></span>
          </Link>
        )}
        <Composer c={c} ideas={8} autoFocus center />
      </div>
    </main>
  );
}
