"use client";
import Link from "next/link";
import { useState } from "react";
import { Icon } from "@/components/Icons";
import { Console } from "@/components/home/Console";
import { WorldCard, WorldRow } from "@/components/world/WorldCard";
import { GENRES, WORLDS } from "@/lib/catalog";
import { useCommunity } from "@/lib/useWorlds";

const SYSTEMS = ["Real 3D characters with skeletons, faces and smooth animation", "Glowing spells, explosions, muzzle flashes and sword trails", "Grass in the wind, waves, stars at night", "Guns with magazines, reloads, recoil and headshots", "Cities with streets, towers and cars to drive", "Worlds from a seed: regions, villages, ruins, towers, arenas", "Quests, people, dialog and shops", "Loot, bag, armour and trinkets", "Levels, bosses and a win condition", "Mining and building in block worlds", "Touch controls, sound and saved progress", "Multiplayer rooms with chat and optional PvP"];

/** Play: every world that runs on Promis, in one place. A stage for the big ones, the whole shelf below, then what creators published. */
export default function Play() {
  const [genre, setGenre] = useState<string>("All"); const community = useCommunity();
  const grid = genre === "All" ? WORLDS : WORLDS.filter((w) => w.filter === genre);
  return (
    <>
    <Console worlds={WORLDS.filter((w) => w.cover)} />
    <main className="pane-in mx-auto w-full max-w-[1400px] space-y-14 px-[var(--pad)] pb-bar pt-4 lg:px-14" style={{ ["--gut" as string]: "var(--pad)" }}>

      <section>
        <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
          <div><h1 className="h-page">Every world, <em>one click away.</em></h1><p className="sub mt-2 max-w-lg">Real 3D games built on Promis. They open in this tab with nothing to install, and each one is a starting point for a game of your own.</p></div>
          <Link href="/create" className="btn btn-solid"><Icon name="wand" size={16} />Build your own</Link>
        </div>
        <div className="no-bar -mx-[var(--pad)] mb-6 flex gap-2 overflow-x-auto px-[var(--pad)]" role="group" aria-label="Filter by kind">{["All", ...GENRES].map((g) => <button key={g} type="button" aria-pressed={genre === g} onClick={() => setGenre(g)} className="fchip shrink-0">{g}</button>)}</div>
        <ul className="grid grid-cols-2 gap-x-3.5 gap-y-7 lg:grid-cols-3 xl:grid-cols-4">{grid.map((w, i) => <li key={w.id}><WorldCard w={w} eager={i < 4} /></li>)}</ul>
      </section>

      {community && community.length > 0 && <WorldRow title="Published by creators" sub="Made with Promis and live on their own links." worlds={community.slice(0, 16)} action={<Link href="/showcase" className="btn btn-sm btn-ghost mr-1">See all</Link>} />}

      <section className="grid gap-8 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
        <div><h2 className="h-page">What every game <em>gets.</em></h2><p className="sub mt-3 max-w-sm">The engine under all of them. Ask for any of it in plain words.</p></div>
        <ul className="grid gap-x-8 sm:grid-cols-2">{SYSTEMS.map((s) => <li key={s} className="flex gap-3 border-t border-[var(--line-soft)] py-3 text-sm text-silver/85"><Icon name="check" size={16} className="mt-0.5 shrink-0 text-dim" />{s}</li>)}</ul>
      </section>

      <section className="surface grid gap-6 p-6 sm:grid-cols-2 sm:p-8">
        <div><h2 className="h-sec">Multiplayer</h2><p className="sub mt-2">Every game can be multiplayer: players meet in rooms, see each other, fight the same monsters, share kills and chat, with PvP if the game wants it. The connection runs directly between the players&apos; browsers.</p></div>
        <div><h2 className="h-sec">Not yet</h2><p className="sub mt-2">Rooms are not a persistent server world: progress is saved on each player&apos;s own device, and nothing protects a room against a player who cheats. Ranked play and persistent worlds need game servers, which are next.</p></div>
      </section>
    </main>
    </>
  );
}
