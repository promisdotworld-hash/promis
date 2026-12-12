"use client";
import Link from "next/link";
import { Icon } from "@/components/Icons";
import { ProjectCard } from "@/components/home/ProjectCard";
import { openAuth, useAccount } from "@/lib/account";
import { useProjects } from "@/lib/useWorlds";

/** Everything you have built, as a shelf. The first tile starts something new. */
export default function Projects() {
  const { account, loaded } = useAccount(); const { items, failed } = useProjects();
  return (
    <main className="pane-in mx-auto min-h-[100svh] w-full max-w-[1400px] px-[var(--pad)] pb-bar pt-[calc(var(--top)+var(--sat)+1.25rem)] lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div><h1 className="h-page">Your <em>projects.</em></h1><p className="sub mt-2 max-w-md">Open one to keep going. The Game Director tells you what to add next.</p></div>
      </div>
      {!items && !failed && <ul className="mt-9 grid grid-cols-2 gap-x-3.5 gap-y-7 lg:grid-cols-3 xl:grid-cols-4">{Array.from({ length: 4 }, (_, i) => <li key={i}><div className="skel aspect-[16/10] rounded-[var(--r-card)]" /><div className="skel mt-3 h-3 w-2/3 rounded" /></li>)}</ul>}
      {items && items.length > 0 && (
        <ul className="mt-9 grid grid-cols-2 gap-x-3.5 gap-y-7 lg:grid-cols-3 xl:grid-cols-4">
          <li><Link href="/create" className="wcard group"><span className="wcard-art grid place-items-center !bg-transparent" style={{ boxShadow: "inset 0 0 0 1px var(--line)", borderStyle: "dashed" }}><span className="grid place-items-center gap-2 text-dim transition-colors group-hover:text-ink"><span className="grid h-11 w-11 place-items-center rounded-full bg-white/[0.07] transition-transform duration-500 group-hover:rotate-90"><Icon name="plus" size={20} /></span><span className="text-sm">Start a new world</span></span></span></Link></li>
          {items.map((p) => <li key={p.id}><ProjectCard p={p} /></li>)}
        </ul>
      )}
      {items?.length === 0 && (
        <div className="surface mt-9 grid place-items-center gap-4 px-6 py-20 text-center">
          <span className="blocks scale-[2.2] text-dim" style={{ animationPlayState: "paused" }}><i /><i /><i /><i /><i /><i /><i /><i /><i /></span>
          <h2 className="h-sec mt-4">Nothing built yet</h2>
          <p className="sub max-w-sm">{loaded && !account ? "Sign in to see your projects, or describe a game and Promis builds it for you." : "Describe a game in one sentence and it is built for you, ready to play."}</p>
          <div className="flex gap-2"><Link href="/create" className="btn btn-solid">Build your first world</Link>{loaded && !account && <button type="button" className="btn btn-ghost" onClick={() => openAuth(() => location.reload(), "login")}>Log in</button>}</div>
        </div>
      )}
      {failed && <p role="alert" className="py-16 text-center text-sm text-[var(--bad)]">Could not load your projects. Reload to try again.</p>}
    </main>
  );
}
