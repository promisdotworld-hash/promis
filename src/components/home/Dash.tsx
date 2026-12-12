"use client";
import Link from "next/link";
import { Composer, useCreate } from "@/components/Composer";
import { Icon } from "@/components/Icons";
import { WorldRow } from "@/components/world/WorldCard";
import { useEffect, useMemo, useState } from "react";
import { TOP_IDS, TOP_WORLDS, WORLDS, worldById, type World } from "@/lib/catalog";
import { Quests } from "@/components/game/Level";
import { playedIds, useProgress } from "@/lib/useProgress";
import { displayName, useAccount } from "@/lib/account";
import { useCommunity, useProjects } from "@/lib/useWorlds";
import { ProjectCard } from "./ProjectCard";
import { Console } from "./Console";

/** Home for someone signed in: the console up top (the world in front of you, running), then what to build and what you were building. */
export function Dash() {
  const c = useCreate(); const { account } = useAccount(); const { items } = useProjects(); const community = useCommunity();
  const { progress } = useProgress(); const [played, setPlayed] = useState<World[]>([]);
  useEffect(() => { const on = () => setPlayed(playedIds().map((id) => worldById(id)).filter((w): w is World => !!w)); on(); addEventListener("promis:played", on); return () => removeEventListener("promis:played", on); }, []);
  const hour = new Date().getHours(), hello = hour < 5 ? "Still up" : hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  // the shelf: only Promis's top worlds, the one you played last first
  const shelf = useMemo(() => { const seen = new Set<string>(), out: World[] = []; for (const w of [...played.filter((x) => TOP_IDS.includes(x.id)), ...TOP_WORLDS]) if (w.cover && !seen.has(w.id)) { seen.add(w.id); out.push(w); } return out; }, [played]);
  return (
    <>
      <Console worlds={shelf} kicker={<>{hello}{account ? `, ${displayName(account)}` : ""}.</>} />
      <main className="relative mx-auto w-full max-w-[1400px] space-y-14 px-[var(--pad)] pb-bar pt-4 lg:px-14" style={{ ["--gut" as string]: "var(--pad)" }}>
        <section className="relative overflow-hidden rounded-[1.5rem] p-6 sm:p-9" style={{ background: "radial-gradient(70% 120% at 100% 0%, color-mix(in srgb, var(--aura) 16%, transparent), transparent 65%), #0a0b0c", boxShadow: "inset 0 0 0 1px var(--line-soft)", transition: "background 900ms var(--ease)" }}>
          <h1 className="h-page">What are we <em>building?</em></h1>
          <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,1fr)_21rem]"><div className="min-w-0 max-w-3xl"><Composer c={c} ideas={5} /></div>{progress && <Quests p={progress} />}</div>
        </section>

        {items && items.length > 0 && (
          <section>
            <div className="mb-4 flex items-end justify-between"><h2 className="h-sec">Keep building</h2><Link href="/me" className="btn btn-sm btn-ghost">Your island<Icon name="arrow" size={14} /></Link></div>
            <ul className="grid grid-cols-2 gap-x-3.5 gap-y-6 lg:grid-cols-4">{items.slice(0, 4).map((p) => <li key={p.id}><ProjectCard p={p} /></li>)}</ul>
          </section>
        )}

        {community && community.length > 0 && <WorldRow title="Published by creators" worlds={community.slice(0, 12)} action={<Link href="/showcase" className="btn btn-sm btn-ghost mr-1">See all</Link>} />}
        <WorldRow title="Every world on Promis" sub="Rest on one to see it running." worlds={WORLDS} action={<Link href="/games" className="btn btn-sm btn-ghost mr-1">See all</Link>} />
      </main>
    </>
  );
}
