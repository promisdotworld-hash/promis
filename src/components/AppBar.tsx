"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Icon } from "./Icons";
import { Sheet } from "./Sheet";
import { openAuth, openBuy, useAccount } from "@/lib/account";
import { LevelRing, levelPart } from "./game/Level";
import { setSound, soundOn } from "@/lib/sfx";
import { useProgress } from "@/lib/useProgress";

const TABS = [{ href: "/", label: "Home", icon: "home" }, { href: "/games", label: "Play", icon: "play" }, { href: "/create", label: "Create", icon: "wand" }, { href: "/projects", label: "Projects", icon: "folder" }] as const;

/** The phone's navigation: a tab bar at the bottom, where the thumb is. Hidden on a desktop, and inside the Lab, which has its own. */
export function AppBar() {
  const path = usePathname() || "/";
  const { account, loaded, logout, me } = useAccount();
  const [open, setOpen] = useState(false);
  const { progress } = useProgress(); const [sound, setS] = useState(true);
  if (path.startsWith("/lab")) return null;
  const at = TABS.findIndex((t) => (t.href === "/" ? path === "/" : path.startsWith(t.href)));
  const active = open ? 4 : at;
  return (
    <>
      <nav aria-label="Main" className="appbar fixed inset-x-0 bottom-0 z-40 lg:hidden">
        <div className="relative grid grid-cols-5">
          {active >= 0 && active !== 2 && <span aria-hidden className="appbar-pip" style={{ transform: `translateX(${active * 100}%)` }}><i /></span>}
          {TABS.map((t, i) => t.href === "/create"
            ? <Link key={t.href} href={t.href} prefetch aria-current={at === i && !open ? "page" : undefined} aria-label="Create a world" className="appbar-tab appbar-make"><span className="disc"><Icon name="wand" size={24} /></span></Link>
            : <Link key={t.href} href={t.href} prefetch aria-current={at === i && !open ? "page" : undefined} className="appbar-tab"><Icon name={t.icon} /><span>{t.label}</span></Link>)}
          <button type="button" className="appbar-tab" aria-current={open ? "page" : undefined} onClick={() => { if (!loaded) return; if (!account) openAuth(() => location.reload()); else setOpen(true); }}>
            <Icon name="user" /><span>{account ? `${account.balance} cr` : "Sign in"}</span>
          </button>
        </div>
      </nav>
      {open && account && (
        <Sheet title="Account." onClose={() => setOpen(false)}>
          <p className="mt-2 truncate text-sm text-dim">{account.name ? `${account.name}, ` : ""}{account.label}</p>
          {progress && <div className="mt-5 flex items-center gap-3"><LevelRing p={progress} size={46} /><div className="min-w-0 flex-1"><div className="text-sm text-ink">Level {progress.level}, {progress.title}</div><div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full" style={{ width: `${levelPart(progress) * 100}%`, background: "var(--live)" }} /></div></div><span className="font-mono text-xs text-dim">{progress.xp} XP</span></div>}
          <div className="mt-5 flex items-baseline justify-between border-y border-line py-4"><span className="label">Balance</span><span className="font-mono text-2xl">{account.balance} <span className="text-sm text-dim">credits</span></span></div>
          <div className="mt-4 grid gap-2">
            <Link className="row" href="/me" onClick={() => setOpen(false)}><Icon name="user" size={20} /><span>Your creator page</span></Link>
            {me?.program && <Link className="row" href="/earn" onClick={() => setOpen(false)}><Icon name="credits" size={20} /><span>Creator program</span></Link>}
            <button className="row" onClick={() => { setOpen(false); openBuy(); }}><Icon name="credits" size={20} /><span>Buy credits</span></button>
            <Link className="row" href="/showcase" onClick={() => setOpen(false)}><Icon name="grid" size={20} /><span>Showcase</span></Link>
            <button className="row justify-between" onClick={() => { const v = !soundOn(); setSound(v); setS(v); }}><span className="flex items-center gap-[0.85rem]"><Icon name="hype" size={20} /><span>Sounds</span></span><span className="text-sm text-dim">{sound && soundOn() ? "On" : "Off"}</span></button>
            <button className="row" onClick={() => logout().then(() => location.reload())}><Icon name="out" size={20} /><span>Sign out</span></button>
          </div>
        </Sheet>
      )}
    </>
  );
}
