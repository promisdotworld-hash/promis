"use client";
import Link from "next/link";
import { SocialLinks, BuyToken } from "@/components/Social";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/Icons";
import { Wordmark } from "@/components/Mark";
import { displayName, openAuth, openBuy, openSearch, useAccount } from "@/lib/account";
import { Search } from "./Search";
import { WorldSheet } from "@/components/world/WorldSheet";
import { Celebrate } from "@/components/game/Celebrate";
import { LevelRing } from "@/components/game/Level";
import { installFeel } from "@/lib/fx";
import { setSound, soundOn, sfx } from "@/lib/sfx";
import { refreshProgress, useProgress } from "@/lib/useProgress";

/** The hotbar: everything a person does on Promis, in reach of the thumb on a phone and of the number keys on a desktop. */
const DOCK = [
  { key: "1", href: "/", label: "Home", icon: "home" },
  { key: "2", href: "/games", label: "Play", icon: "play" },
  { key: "3", href: "/create", label: "Create", icon: "wand", make: true },
  { key: "4", href: "/me", label: "Island", icon: "island", mine: true },
  { key: "5", href: "#search", label: "Search", icon: "search" },
] as const;
const BARE = ["/lab"]; // these bring their own chrome
const at = (path: string, href: string) => (href === "/" ? path === "/" : href !== "#search" && path.startsWith(href));
const typing = (t: EventTarget | null) => { const e = t as HTMLElement | null; return !!e && (e.isContentEditable || /^(input|textarea|select)$/i.test(e.tagName)); };

/** A round face for an account: its first letter on a tone picked from its name, the same every time. */
export function Avatar({ name, size = 28 }: { name: string; size?: number }) {
  let h = 0; for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 360;
  return <span aria-hidden className="grid shrink-0 place-items-center rounded-full font-medium uppercase text-void" style={{ width: size, height: size, fontSize: size * 0.42, background: `linear-gradient(135deg, hsl(${h} 75% 78%), hsl(${(h + 50) % 360} 70% 62%))` }}>{name.slice(0, 1)}</span>;
}

/**
 * The frame around every page, built like a games console rather than a dashboard: no side menu. A heads-up bar along the top
 * carries who you are (level, credits, account), and a hotbar floats at the bottom with the five places, on every screen size,
 * reachable with the keys 1 to 5. Pages run edge to edge underneath, so a world can fill the whole screen.
 * Search and the world sheet live here, so they open from anywhere.
 */
export function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname() || "/";
  const { account, loaded, logout, me } = useAccount();
  const [menu, setMenu] = useState(false); const menuRef = useRef<HTMLDivElement>(null);
  const [scrolled, setScrolled] = useState(false);
  const { progress } = useProgress(); const [sound, setSoundState] = useState(true);
  // A creator's link (?ref=name) is remembered for thirty days, so the sign up it leads to counts for them. The last link opened wins.
  useEffect(() => { try { const r = (new URLSearchParams(location.search).get("ref") ?? "").toLowerCase().replace(/[^a-z0-9_]/g, "").slice(0, 24); if (r.length >= 3) document.cookie = `promis_ref=${r}; max-age=2592000; path=/; samesite=lax`; } catch {} }, []);
  useEffect(() => { installFeel(); const on = () => setSoundState(soundOn()); on(); addEventListener("promis:sound", on); return () => removeEventListener("promis:sound", on); }, []);
  useEffect(() => { if (account) void refreshProgress(); }, [path, account?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const on = () => setScrolled(scrollY > 12); on(); addEventListener("scroll", on, { passive: true }); return () => removeEventListener("scroll", on); }, []);
  useEffect(() => { setMenu(false); }, [path]);
  useEffect(() => { if (!menu) return; const off = (e: MouseEvent) => { if (!menuRef.current?.contains(e.target as Node)) setMenu(false); }; addEventListener("mousedown", off); return () => removeEventListener("mousedown", off); }, [menu]);
  const go = (d: (typeof DOCK)[number]) => {
    if (d.href === "#search") { openSearch(); return true; }
    if ("mine" in d && !account) { if (loaded) openAuth(() => { location.href = d.href; }); return true; }
    return false;
  };
  const dockRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); openSearch(); return; }
      if (e.metaKey || e.ctrlKey || e.altKey || typing(e.target) || document.querySelector("[aria-modal='true'], .overlay")) return;
      const d = DOCK.find((x) => x.key === e.key); if (!d) return;
      e.preventDefault(); sfx.tap(); if (!go(d)) (dockRef.current?.querySelector(`[data-key="${d.key}"]`) as HTMLElement | null)?.click();
    };
    addEventListener("keydown", k); return () => removeEventListener("keydown", k);
  }); // eslint-disable-line react-hooks/exhaustive-deps
  if (BARE.some((b) => path.startsWith(b))) return <>{children}<Celebrate /></>;
  const name = account ? displayName(account) : "";
  const signOut = () => logout().then(() => { location.href = "/"; });
  return (
    <>
      {/* the heads-up bar: the mark, and who you are */}
      <header className={`hud fixed inset-x-0 top-0 z-40 flex h-[calc(var(--top)+var(--sat))] items-center justify-between gap-3 px-[var(--pad)] pt-[var(--sat)] lg:px-7 ${scrolled ? "hud-solid" : ""}`}>
        <Link href="/" aria-label="Promis home" className="shrink-0"><Wordmark /></Link>
        <div className="flex items-center gap-1.5 sm:gap-2">
          <span className="hidden items-center gap-1.5 sm:flex"><SocialLinks className="hud-pill hud-icon" buy={false} /></span>
          <BuyToken />
          <span className="only-out contents"><button type="button" className="btn btn-sm btn-ghost hidden sm:inline-flex" onClick={() => openAuth(() => location.reload(), "login")}>Log in</button><button type="button" className="btn btn-sm btn-solid" onClick={() => openAuth(() => location.reload())}>Sign up</button></span>
          {account && progress && <Link href="/me" className="hud-pill" title={`Level ${progress.level}, ${progress.title}`}><LevelRing p={progress} size={22} /><span className="hidden sm:inline">Lv {progress.level}</span><span className="hidden text-dim md:inline">{progress.title}</span></Link>}
          {account && <button type="button" onClick={openBuy} className="hud-pill" title="Credits"><Icon name="bolt" size={14} /><span className="font-mono">{account.balance}</span></button>}
          {account && (
            <div ref={menuRef} className="relative">
              <button type="button" onClick={() => setMenu((v) => !v)} aria-haspopup="menu" aria-expanded={menu} aria-label="Your account" className="grid h-9 w-9 place-items-center rounded-full transition-transform hover:scale-105 active:scale-95"><Avatar name={name} size={30} /></button>
              {menu && (
                <div role="menu" className="pop absolute right-0 top-full z-50 mt-2 w-60 rounded-xl border border-line bg-deep p-1.5 shadow-2xl">
                  <div className="px-3 py-2"><div className="truncate text-sm text-ink">{name}</div><div className="truncate text-xs text-dim">{account.email ?? account.label}</div></div>
                  <Link role="menuitem" className="side-link" href="/me"><Icon name="island" size={18} />Your island</Link>
                  <Link role="menuitem" className="side-link" href="/projects"><Icon name="folder" size={18} />Your projects</Link>
                  <Link role="menuitem" className="side-link" href="/showcase"><Icon name="grid" size={18} />Showcase</Link>
                  {me?.program && <Link role="menuitem" className="side-link" href="/earn"><Icon name="credits" size={18} /><span className="flex-1">Earn</span><span className="chip chip-live !h-5 !px-1.5 !text-[0.625rem]">New</span></Link>}
                  <button role="menuitem" className="side-link w-full" onClick={() => { setMenu(false); openBuy(); }}><Icon name="bolt" size={18} />Credits and history</button>
                  <button role="menuitemcheckbox" aria-checked={sound} className="side-link w-full" onClick={() => setSound(!sound)}><Icon name="hype" size={18} /><span className="flex-1 text-left">Sounds</span><span className="text-xs text-faint">{sound ? "On" : "Off"}</span></button>
                  <button role="menuitem" className="side-link w-full" onClick={signOut}><Icon name="out" size={18} />Sign out</button>
                </div>
              )}
            </div>
          )}
        </div>
      </header>

      <div className="shell-main">{children}</div>

      {/* the hotbar */}
      <nav ref={dockRef} aria-label="Main" className="dock">
        {DOCK.map((d) => {
          const on = at(path, d.href), inner = <>{"make" in d ? <span className="dock-disc"><Icon name={d.icon} size={22} /></span> : <Icon name={d.icon} size={20} />}<span className="dock-label">{d.label}</span><kbd className="dock-key" aria-hidden>{d.key}</kbd></>;
          const cls = `dock-slot ${"make" in d ? "dock-make" : ""}`;
          return d.href === "#search" || ("mine" in d && !account)
            ? <button key={d.key} type="button" data-key={d.key} className={cls} onClick={() => go(d)}>{inner}</button>
            : <Link key={d.key} href={d.href} prefetch data-key={d.key} aria-current={on ? "page" : undefined} className={cls}>{inner}</Link>;
        })}
      </nav>
      <Search />
      <WorldSheet />
      <Celebrate />
    </>
  );
}
