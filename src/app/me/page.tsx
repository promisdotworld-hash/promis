"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Loading } from "@/components/Blocks";
import { Icon } from "@/components/Icons";
import { LevelRing, Quests, levelPart } from "@/components/game/Level";
import { Avatar } from "@/components/shell/Shell";
import { displayName, openAuth, openBuy, openWelcome, useAccount } from "@/lib/account";
import { XP } from "@/lib/progress";
import { setSound, soundOn } from "@/lib/sfx";
import { useProgress } from "@/lib/useProgress";
import { Island } from "@/components/game/Island";
import { useProjects } from "@/lib/useWorlds";

const BADGE_ICON: Record<string, string> = { named: "user", first: "wand", tinker: "pencil", live: "publish", trilogy: "grid", craft: "tools", network: "share", studio: "genesis", recruit: "share", crew: "hype" };
const EARN: [string, number][] = [["Build a world", XP.built], ["Publish a world", XP.published], ["Claim your creator name", XP.named], ["Finish the welcome steps", XP.welcomed], ["Make a change to a world", XP.change]];

/** Your island: who you are on Promis, the worlds you have made standing on ground that grows with you, and what is left to earn. Every number is counted from real work. */
export default function Me() {
  const { account, loaded, logout, me } = useAccount(); const { progress } = useProgress(); const { items } = useProjects(!!account);
  const [sound, setS] = useState(true);
  useEffect(() => { const on = () => setS(soundOn()); on(); addEventListener("promis:sound", on); return () => removeEventListener("promis:sound", on); }, []);
  const wrap = "pane-in mx-auto min-h-[100svh] w-full max-w-[1100px] px-[var(--pad)] pb-bar pt-[calc(var(--top)+var(--sat)+1.25rem)] lg:px-8";
  if (!loaded) return <main className={wrap}><Loading /></main>;
  if (!account) return (
    <main className={`${wrap} grid place-items-center text-center`}><div className="grid place-items-center">
      <h1 className="h-page">Your <em>island.</em></h1><p className="sub mt-3 max-w-sm">Sign in and every world you make stands on an island of your own, which grows as you do.</p>
      <div className="mt-7 flex gap-2"><button type="button" className="btn btn-solid" onClick={() => openAuth(() => location.reload())}>Sign up</button><button type="button" className="btn" onClick={() => openAuth(() => location.reload(), "login")}>Log in</button></div>
    </div></main>
  );
  const name = displayName(account), p = progress, earned = p?.badges.filter((b) => b.earned).length ?? 0, built = (items ?? []).filter((x) => x.current > 0).length;
  let hue = 0; for (const ch of account.id) hue = (hue * 31 + ch.charCodeAt(0)) % 360;
  return (
    <main className={`${wrap} space-y-4`}>
      <section className="island-hero" style={{ ["--ih" as string]: hue }}>
        <div className="relative z-[2] flex flex-wrap items-center gap-4">
          <Avatar name={name} size={56} />
          <div className="min-w-[10rem] flex-1">
            <h1 className="text-[clamp(1.8rem,3.6vw,2.6rem)] leading-none tracking-[-0.03em] text-ink">{account.name ? `@${account.name}` : name}<span className="text-dim">&apos;s island</span></h1>
            <p className="sub mt-2 truncate">{built} {built === 1 ? "world" : "worlds"} standing{!account.name && <>. <button type="button" onClick={() => openWelcome(2)} className="text-ink underline underline-offset-4">Claim a creator name</button></>}</p>
          </div>
          {p && <Link href="#quests" className="hud-pill !h-11 !pl-1.5 !pr-4"><LevelRing p={p} size={34} /><span className="text-left leading-tight"><span className="block text-sm">Level {p.level}, {p.title}</span><span className="block font-mono text-[0.6875rem] text-dim">{p.next == null ? `${p.xp} XP` : `${p.next - p.xp} XP to level ${p.level + 1}`}</span></span></Link>}
        </div>
        <Island seed={account.id} hue={hue} level={p?.level ?? 1} projects={items ?? []} />
        {p && <div className="relative z-[2] mx-auto mt-2 max-w-xl"><div className="h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full" style={{ width: `${levelPart(p) * 100}%`, background: "var(--live)", transition: "width 900ms var(--ease)" }} /></div><p className="mt-2 text-center text-xs text-faint">Every level and every world adds ground to your island.</p></div>}
      </section>

      {!p ? <Loading /> : <>
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {([["Worlds built", p.stats.built], ["Changes made", p.stats.changes], ["Published", p.stats.published]] as const).map(([k, v]) => <div key={k} className="stat"><dt>{k}</dt><dd className="!text-2xl">{v}</dd></div>)}
          <button type="button" onClick={openBuy} className="stat text-left transition-colors hover:bg-white/[0.07]"><span className="k block">Credits</span><span className="v block !text-2xl">{account.balance}</span></button>
        </dl>

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
          <div id="quests" className="scroll-mt-24"><Quests p={p} /></div>
          <section className="card p-5">
            <div className="flex items-baseline justify-between"><h2 className="h-sec">Badges</h2><span className="font-mono text-xs text-dim">{earned}/{p.badges.filter((b) => me?.program || !["recruit", "crew"].includes(b.id)).length}</span></div>
            <ul className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">{p.badges.filter((b) => me?.program || !["recruit", "crew"].includes(b.id)).map((b) => (
              <li key={b.id} title={b.how} className={`badge ${b.earned ? "badge-on" : ""}`}>
                <span className="badge-mark"><Icon name={BADGE_ICON[b.id] ?? "check"} size={22} /></span>
                <span className="mt-2.5 block text-[0.8125rem] text-ink">{b.title}</span>
                <span className="mt-0.5 block text-[0.6875rem] leading-snug text-faint">{b.earned ? "Earned" : b.how}</span>
                {!b.earned && b.need > 1 && <span className="meter mt-2 block !h-1"><i style={{ width: `${(b.have / b.need) * 100}%` }} /></span>}
              </li>
            ))}</ul>
          </section>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <section className="card p-5">
            <h2 className="h-sec">How experience works</h2>
            <p className="sub mt-1.5">You earn it by making things. It shows what you have done, and it is separate from credits.</p>
            <ul className="mt-4 grid gap-1">{EARN.map(([k, v]) => <li key={k} className="flex items-center justify-between rounded-lg px-2.5 py-2 text-sm text-silver odd:bg-white/[0.03]"><span>{k}</span><span className="font-mono text-xs" style={{ color: "var(--live)" }}>+{v} XP</span></li>)}</ul>
          </section>
          <section className="card p-5">
            <h2 className="h-sec">Account</h2>
            <div className="mt-4 grid gap-2">
              <button type="button" className="row" onClick={() => openWelcome(2)}><Icon name="user" size={19} /><span className="flex-1">{account.name ? "Change creator name" : "Claim a creator name"}</span><Icon name="chevr" size={16} /></button>
              <button type="button" className="row" role="switch" aria-checked={sound} onClick={() => setSound(!sound)}><Icon name="hype" size={19} /><span className="flex-1">Sounds</span><span className="text-sm text-dim">{sound ? "On" : "Off"}</span></button>
              {me?.program && <Link href="/earn" className="row"><Icon name="credits" size={19} /><span className="flex-1">Creator program</span><Icon name="chevr" size={16} /></Link>}
              <Link href="/projects" className="row"><Icon name="folder" size={19} /><span className="flex-1">Your projects</span><Icon name="chevr" size={16} /></Link>
              <button type="button" className="row" onClick={() => logout().then(() => { location.href = "/"; })}><Icon name="out" size={19} /><span className="flex-1">Sign out</span></button>
            </div>
          </section>
        </div>
      </>}
    </main>
  );
}
