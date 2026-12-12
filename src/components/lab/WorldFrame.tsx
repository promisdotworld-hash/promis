"use client";
/**
 * The Lab with the world as its interface: the running world fills the screen, edge to edge, and the Lab floats over it. Top left the
 * mark and the project (the mark leads home); top right history, credits, publishing and the way back to the classic layout; bottom
 * centre the dock: Promis, World, Assets, Play (keys 1 to 4). In Play the dock steps back so nothing covers the game; a move to the bottom
 * or Escape brings it back.
 * The panels themselves (Promis, Assets, History), the status and the selection live in the Creator's HUD (WorldHud).
 */
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/Icons";
import { Mark } from "@/components/Mark";
import { openBuy } from "@/lib/account";
import type { Project } from "@/lib/store";
import type { HudPanel } from "./WorldHud";
import { postWorld } from "./live-versions";

/* never a black screen: a dim horizon stands behind the world until its first frame paints */
export const HORIZON = "linear-gradient(180deg, #1c2431 0%, #33445a 46%, #56677a 54%, #2b3427 55%, #161b14 100%)";

const glass = "bg-[rgba(10,11,13,0.72)] text-white ring-1 ring-white/10 backdrop-blur-xl";

export function WorldFrame({ project, version, live, balance, mode, panel, canPublish, publishLabel, onMode, onPanel, onClassic, onPublish, children }: {
  project: Project; version: number | null; live: boolean; balance: number | null; mode: "create" | "play"; panel: HudPanel; canPublish: boolean; publishLabel: string;
  onMode: (m: "create" | "play") => void; onPanel: (p: Exclude<HudPanel, null>) => void; onClassic: () => void; onPublish: () => void; children: React.ReactNode;
}) {
  /* one layout for everything that floats: the dock is measured and its height (with its gap and the safe area) is published as
     --hud-dock; whatever sits at the bottom (status, notices, panels, the build's own steps) keeps clear of it through --hud-reserve */
  const dock = useRef<HTMLElement>(null);
  useEffect(() => { const el = dock.current; if (!el) return; const set = () => { const r = el.getBoundingClientRect(), from = Math.max(0, innerHeight - r.top); document.documentElement.style.setProperty("--hud-dock", `${Math.round(from)}px`); document.documentElement.style.setProperty("--hud-reserve", `${Math.round(from + 16)}px`); };
    set(); const ro = new ResizeObserver(set); ro.observe(el); addEventListener("resize", set); return () => { ro.disconnect(); removeEventListener("resize", set); document.documentElement.style.removeProperty("--hud-dock"); document.documentElement.style.removeProperty("--hud-reserve"); }; }, []);
  /* Play only takes the hero once the world says the hero can be taken (its model, controller and ground are ready); before that it says so
     and the camera flies free instead */
  const [ready, setReady] = useState<{ character: boolean }>({ character: false }), [notice, setNotice] = useState<string | null>(null);
  useEffect(() => { const on = (e: Event) => setReady((e as CustomEvent).detail); addEventListener("promis:readiness", on); return () => removeEventListener("promis:readiness", on); }, []);
  useEffect(() => { const on = () => onMode("play"); addEventListener("promis:play", on); return () => removeEventListener("promis:play", on); }, [onMode]);
  useEffect(() => { if (!notice) return; const t = setTimeout(() => setNotice(null), 5000); return () => clearTimeout(t); }, [notice]);
  /* the moment the character can be taken, a "not ready yet" notice would be a lie: it goes */
  useEffect(() => { if (ready.character) setNotice(null); }, [ready.character]);
  const play = () => { if (ready.character) { onMode("play"); return; } setNotice("Your character is not ready yet. Fly through the world while it is built: WASD, click to look, Space up, Shift down."); postWorld({ type: "promis-camera", mode: "spectator" }); };
  /* in Play the chrome rests out of the way and wakes on a move of the mouse near the bottom or on Escape */
  const [rest, setRest] = useState(false);
  useEffect(() => { if (mode !== "play") { setRest(false); return; } const t = setTimeout(() => setRest(true), 1800); const wake = (e: MouseEvent) => { if (e.clientY > innerHeight - 120) setRest(false); }; const key = (e: KeyboardEvent) => { if (e.key === "Escape") setRest(false); };
    addEventListener("mousemove", wake); addEventListener("keydown", key); return () => { clearTimeout(t); removeEventListener("mousemove", wake); removeEventListener("keydown", key); }; }, [mode]);
  /* keys 1 to 5 move through the dock, as on the rest of Promis, unless something is being written */
  useEffect(() => { const k = (e: KeyboardEvent) => { const t = e.target as HTMLElement | null; if (t && (t.isContentEditable || /^(input|textarea|select)$/i.test(t.tagName)) || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === "1") onPanel("chat"); else if (e.key === "2") onPanel("world"); else if (e.key === "3") onPanel("assets"); else if (e.key === "4") play(); };
    addEventListener("keydown", k); return () => removeEventListener("keydown", k); }); // eslint-disable-line react-hooks/exhaustive-deps
  /* the four places of a creation session: Promis (the conversation), World (the map, what is placed, the cameras, the build), Assets, Play */
  const slots: { id: string; label: string; icon: string; on: boolean; act: () => void; key: string }[] = [
    { id: "promis", label: "Promis", icon: "chat", on: panel === "chat", act: () => onPanel("chat"), key: "1" },
    { id: "world", label: "World", icon: "genesis", on: panel === "world" || (mode === "create" && !panel), act: () => onPanel("world"), key: "2" },
    { id: "assets", label: "Assets", icon: "assets", on: panel === "assets", act: () => onPanel("assets"), key: "3" },
    { id: "play", label: "Play", icon: "play", on: mode === "play", act: play, key: "4" },
  ];
  return (
    <div className="fixed inset-0 overflow-hidden bg-void" style={{ background: HORIZON }} data-world-ui>
      <div className="absolute inset-0 flex flex-col">{children}</div>

      <header className={`pointer-events-none fixed inset-x-0 top-0 z-40 flex items-start justify-between px-4 pt-[calc(var(--sat)+0.9rem)] transition-opacity duration-500 ${rest ? "opacity-0" : "opacity-100"}`}>
        <div className="pointer-events-auto flex items-center gap-2.5">
          <Link href="/" aria-label="Promis home" className={`grid h-9 w-9 place-items-center rounded-full ${glass}`}><Mark size={18} /></Link>
          <div className={`rounded-full px-3.5 py-1.5 ${glass}`}><span className="text-[0.8125rem]">{project.name}</span><span className="ml-2 text-[0.6875rem] text-white/45">{live ? "building" : version ? `v${version}` : "new"}</span></div>
        </div>
        <div className="pointer-events-auto flex items-center gap-1.5">
          <button type="button" onClick={() => onPanel("history")} aria-pressed={panel === "history"} className={`hidden h-9 items-center gap-1.5 rounded-full px-3 text-xs sm:flex ${glass}`}><Icon name="versions" size={14} />History</button>
          {balance != null && <button type="button" onClick={openBuy} title="Credits" className={`flex h-9 items-center gap-1.5 rounded-full px-3 font-mono text-xs ${glass}`}><Icon name="bolt" size={13} />{balance}</button>}
          <button type="button" onClick={onPublish} disabled={!canPublish} className="h-9 rounded-full bg-white px-3.5 text-xs font-medium text-black disabled:opacity-40">{publishLabel}</button>
          <button type="button" onClick={onClassic} title="The classic layout: conversation, preview and activity side by side" aria-label="Classic layout" className={`grid h-9 w-9 place-items-center rounded-full ${glass}`}><Icon name="side" size={15} /></button>
        </div>
      </header>

      <nav ref={dock} aria-label="Session" className={`dock !z-40 transition-[transform,opacity] duration-500 ${rest ? "translate-y-[140%] opacity-0" : ""}`}>
        {slots.map((d) => <button key={d.id} type="button" onClick={d.act} aria-current={d.on ? "page" : undefined} aria-keyshortcuts={d.key} className="dock-slot"><Icon name={d.icon} size={20} /><span className="dock-label">{d.label}</span>{d.id === "play" && !ready.character && <i aria-hidden className="absolute right-3 top-2.5 h-1.5 w-1.5 rounded-full bg-white/35" title="Not ready yet" />}</button>)}
      </nav>
      {notice && <div role="status" className={`fixed left-1/2 z-40 max-w-[min(32rem,92vw)] -translate-x-1/2 rounded-2xl px-4 py-2.5 text-center text-xs ${glass}`} style={{ bottom: "var(--hud-reserve, 6rem)" }}>{notice}</div>}
      {rest && <button type="button" onClick={() => setRest(false)} aria-label="Show the controls" className="fixed bottom-[calc(var(--sab)+0.6rem)] left-1/2 z-40 h-1.5 w-16 -translate-x-1/2 rounded-full bg-white/40" />}
    </div>
  );
}
