"use client";
import Link from "next/link";
import { SocialLinks } from "@/components/Social";
import { useState } from "react";
import { Composer, useCreate } from "@/components/Composer";
import { Icon } from "@/components/Icons";
import { Wordmark } from "@/components/Mark";
import { Console } from "./Console";
import { WorldCard, WorldRow } from "@/components/world/WorldCard";
import { GENRES, IDEAS, TOP_WORLDS, WORLDS } from "@/lib/catalog";
import { useAccount } from "@/lib/account";
import { useCommunity } from "@/lib/useWorlds";


const CAST = ["spellshot/portraits/dabble", "spirebreak/portraits/dragon", "spellshot/portraits/fennel", "spirebreak/portraits/frostine", "spellshot/portraits/grizz", "spirebreak/portraits/bramble", "spellshot/portraits/brunda", "spirebreak/portraits/grimble"];
const DNA = [["World", "A frozen mountain pass above a harbour town"], ["Rules", "Three laps, boosts, one shortcut"], ["Look", "Toy-bright low poly, long evening light"], ["Cast", "Eight racers, each with a kart of their own"]];

/** The page a visitor lands on: the same console everyone gets (real worlds, running), then the prompt, then how it works, then the questions people ask. */
export function Landing() {
  const c = useCreate(); const { me } = useAccount(); const community = useCommunity();
  const [genre, setGenre] = useState<string>("All");
  const toTop = () => { document.getElementById("create")?.scrollIntoView({ behavior: "smooth", block: "center" }); setTimeout(() => document.getElementById("prompt")?.focus({ preventScroll: true }), 650); };
  const grid = genre === "All" ? WORLDS : WORLDS.filter((w) => w.filter === genre);
  const free = me?.signupCredits ?? 0, build = me?.prices?.build ?? 0, change = me?.prices?.change ?? 0;
  const FAQ: [string, string][] = [
    ["What is Promis?", "A place to make games and play them. You describe a game in a sentence, and Promis builds it in 3D for the browser: the world, the characters, the rules and the code. Then you play it, change it by talking, and publish it."],
    ["Do I need to know how to code?", "No. Everything happens in a conversation. The code is still yours: every project can be downloaded as a full folder of files."],
    ["Is it free to start?", `${free > 0 ? `A new account starts with ${free} free credit${free === 1 ? "" : "s"}. ` : ""}${build > 0 ? `A new world uses ${build} credit${build === 1 ? "" : "s"}${change > 0 ? ` and a change uses ${change}` : ""}. ` : ""}When they run out you top up.`],
    ["What kinds of games can it make?", "3D games that run in a browser tab: shooters, role playing games, survival, racing, farming, city games, lane battles. First or third person, top down, voxel. Alone or with friends in the same room."],
    ["Can other people play my game?", "Yes. Publishing gives your game its own link that opens on any phone or computer, with nothing to install. You can connect your own domain later."],
    ["How does multiplayer work?", "Players meet in rooms, see each other, fight the same monsters and chat. The connection runs directly between their browsers. Rooms are not a persistent server world yet: progress is saved on each player's own device."],
  ];
  return (
    <>
      <Console worlds={TOP_WORLDS.filter((w) => w.cover)} kicker="Every world here was made with Promis, and it is running right now." />
      <section id="create" className="mx-auto w-full max-w-[1400px] px-[var(--pad)] pt-4 lg:px-14">
        <div className="relative overflow-hidden rounded-[1.75rem] px-6 py-14 text-center sm:py-20" style={{ background: "radial-gradient(60% 100% at 50% 0%, color-mix(in srgb, var(--aura) 16%, transparent), transparent 70%), #0a0b0c", boxShadow: "inset 0 0 0 1px var(--line-soft)", transition: "background 900ms var(--ease)" }}>
          <h1 className="display text-[clamp(2.6rem,6.4vw,5.6rem)]">Create your <em>world.</em></h1>
          <p className="mx-auto mt-5 max-w-xl text-[1.0625rem] leading-relaxed text-dim">Describe a game. Promis builds the world, the characters and the code, and you are playing it minutes later.</p>
          <div className="mx-auto mt-9 w-full max-w-2xl text-left"><Composer c={c} center /></div>
        </div>
      </section>

      <div className="mx-auto mt-24 w-full max-w-[1400px] space-y-24 px-[var(--pad)] pb-10 lg:mt-32 lg:space-y-32 lg:px-14" style={{ ["--gut" as string]: "var(--pad)" }}>

        <section>
          <h2 className="h-page max-w-2xl">From one sentence to something <em>you can play.</em></h2>
          <ol className="mt-8 grid gap-3 lg:grid-cols-12">
            <li className="bento p-6 lg:col-span-7">
              <span className="font-mono text-xs text-faint">1</span><h3 className="h-sec mt-2">You say what you want</h3><p className="sub mt-1.5 max-w-sm">One sentence is enough. Add detail whenever you feel like it.</p>
              <div className="composer mt-6 !shadow-none" style={{ boxShadow: "inset 0 0 0 1px var(--line)" }}><p className="px-4 pb-10 pt-4 text-[0.9375rem] leading-relaxed text-silver">A kart racing game on a frozen mountain track with boosts and drifting<span className="ml-0.5 inline-block h-[1.05em] w-px translate-y-[0.15em] bg-ink" style={{ animation: "tick 1.1s steps(2) infinite" }} /></p><span className="btn btn-sm btn-solid pointer-events-none absolute bottom-3 right-3">Build it<Icon name="arrow" size={14} /></span></div>
              <div className="mt-4 flex flex-wrap gap-2" aria-hidden>{IDEAS.slice(0, 5).map((i) => <span key={i.label} className="idea pointer-events-none">{i.face ? <img src={i.face} alt="" loading="lazy" /> : <span className="dot"><Icon name="wand" size={15} /></span>}{i.label}</span>)}</div>
            </li>
            <li className="bento p-6 lg:col-span-5">
              <span className="font-mono text-xs text-faint">2</span><h3 className="h-sec mt-2">Promis writes the plan</h3><p className="sub mt-1.5">Your idea becomes Game DNA. Every later decision follows it.</p>
              <dl className="mt-6 grid gap-1.5">{DNA.map(([k, v], n) => <div key={k} data-reveal style={{ ["--d" as string]: `${n * 90}ms` }} className="flex items-baseline gap-3 rounded-lg bg-white/[0.04] px-3 py-2.5"><dt className="w-12 shrink-0 text-xs text-faint">{k}</dt><dd className="text-[0.8125rem] text-silver">{v}</dd></div>)}</dl>
            </li>
            <li className="bento p-6 lg:col-span-5">
              <span className="font-mono text-xs text-faint">3</span><h3 className="h-sec mt-2">It builds the cast and the world</h3><p className="sub mt-1.5">Characters, creatures and buildings are generated for your game. These eight were made for two of ours.</p>
              <div className="mosaic mt-6">{CAST.map((f, n) => <img key={f} src={`/games/${f}.webp`} alt="" loading="lazy" className="bob" style={{ ["--d" as string]: `${n * -620}ms` }} />)}</div>
            </li>
            <li className="bento flex flex-col p-6 lg:col-span-7">
              <span className="font-mono text-xs text-faint">4</span><h3 className="h-sec mt-2">You play it, then publish it</h3><p className="sub mt-1.5 max-w-sm">The game opens the moment it is ready. One click gives it a link anyone can play.</p>
              <div className="relative mt-6 flex-1 overflow-hidden rounded-xl" style={{ minHeight: "11rem", boxShadow: "inset 0 0 0 1px var(--line-soft)" }}>
                <img src="/showcase/spellshot.webp" alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" /><span aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/10 to-black/40" />
                <span className="absolute left-3 top-3 flex items-center gap-2 rounded-full bg-black/65 py-1.5 pl-2.5 pr-3 font-mono text-[0.6875rem] text-silver backdrop-blur"><Icon name="link" size={13} />yourgame.promis.world</span>
                <span className="chip chip-live absolute right-3 top-3 !bg-black/65 backdrop-blur">Live</span>
              </div>
            </li>
          </ol>
        </section>

        <section>
          <div className="mb-6"><h2 className="h-page">Pick a world. <em>Walk in.</em></h2></div>
          <div className="no-bar -mx-[var(--pad)] mb-6 flex gap-2 overflow-x-auto px-[var(--pad)]" role="group" aria-label="Filter by kind">{["All", ...GENRES].map((g) => <button key={g} type="button" aria-pressed={genre === g} onClick={() => setGenre(g)} className="fchip shrink-0">{g}</button>)}</div>
          <ul className="grid grid-cols-2 gap-x-3.5 gap-y-7 lg:grid-cols-4">{grid.map((w, i) => <li key={w.id}><WorldCard w={w} eager={i < 4} /></li>)}</ul>
        </section>

        {community && community.length > 0 && <WorldRow title="Published by creators" sub="Live projects, on their own links, made with Promis." worlds={community.slice(0, 12)} action={<Link href="/showcase" className="btn btn-sm btn-ghost mr-1">See all</Link>} />}

        <section className="grid gap-10 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
          <h2 className="h-page">Questions, <em>answered.</em></h2>
          <div className="border-t border-[var(--line-soft)]">{FAQ.map(([q, a]) => <details key={q} className="faq"><summary>{q}<Icon name="plus" size={18} /></summary><p>{a}</p></details>)}</div>
        </section>

        <section className="relative overflow-hidden rounded-[1.75rem] px-6 py-20 text-center sm:py-28" style={{ background: "radial-gradient(60% 90% at 50% 110%, color-mix(in srgb, var(--aura) 22%, transparent), transparent 70%), #0a0b0c", boxShadow: "inset 0 0 0 1px var(--line-soft)", transition: "background 900ms var(--ease)" }}>
          <h2 className="display text-[clamp(3rem,9vw,7.5rem)]">Build <em>worlds.</em></h2>
          <p className="mt-4 text-dim">That is the promise.</p>
          <button type="button" onClick={toTop} className="btn btn-lg btn-solid mt-9">Describe your idea<Icon name="up" size={15} /></button>
        </section>

        <footer className="flex flex-wrap items-center justify-between gap-6 border-t border-[var(--line-soft)] pb-bar pt-8 text-sm text-dim">
          <Wordmark className="text-ink" />
          <nav className="flex flex-wrap gap-x-6 gap-y-2" aria-label="Footer"><Link href="/games" className="hover:text-ink">Play</Link><Link href="/create" className="hover:text-ink">Create</Link><Link href="/showcase" className="hover:text-ink">Showcase</Link><Link href="/projects" className="hover:text-ink">Projects</Link></nav>
          <span className="flex items-center gap-4"><span className="flex items-center gap-2"><SocialLinks className="grid h-9 w-9 place-items-center rounded-full bg-white/[0.05] text-dim transition-colors hover:bg-white/[0.1] hover:text-ink" size={16} /></span><span className="text-xs text-faint">Browser games in 3D. Play anywhere.</span></span>
        </footer>
      </div>
    </>
  );
}
