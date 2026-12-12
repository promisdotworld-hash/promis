"use client";
/**
 * The world as the interface: the parts of the Lab that float over a running world. The world fills the screen; everything else is a
 * small glass layer over it, shown only when it is wanted:
 *   - the status of the real work in progress (top centre), the thing the creator has selected and what can be done to it (under it),
 *   - one panel at a time on the left (Promis, the conversation; Assets; History), the cameras on the right.
 * Every line of status comes from a real job step or a real construction event; nothing here is decoration.
 */
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { QuestionCard } from "./QuestionCard";
import type { CardQuestion } from "@/lib/creation/question";
import dynamic from "next/dynamic";
import { createPortal } from "react-dom";

const Viewer3D = dynamic(() => import("@/components/Viewer3D"), { ssr: false, loading: () => <div className="grid h-full place-items-center text-[0.6875rem] text-white/40">Loading the model</div> });
import { Icon } from "@/components/Icons";
import { askPrice } from "./live-versions";
import { currentStep, narrate, failLine } from "@/lib/creation/narrate"; /* LIVE-BUILD */

export type HudPanel = null | "chat" | "world" | "assets" | "history";
export type HudStep = { id: string; cap: string; label: string; state: string; provider: string | null; usd: number; error: string | null; /** LIVE-BUILD */ needs?: string[]; ms?: number | null; startedAt?: string | null };
export type HudJob = { /** front UX: the one question the assistant asked instead of changing anything */ question?: CardQuestion | null; id: string; message: string; mode: string; state: string; quote: { credits: number }; charged: number; versions: number[]; versionBefore: number; steps: HudStep[]; vision?: { title: string } | null; short?: boolean; price?: number | null; summary?: string | null; /** FIX-COMP: the companion's words, and its report after the work */ reply?: string | null; report?: string | null };
export type HudAsset = { id: string; type: string; name: string; url: string; source: string; thumb?: string | null; runtime: { ready: boolean; triangles?: number } };
export type HudSel = { kind: "object"; id: string; point?: number[] } | { kind: "point"; point: number[]; name?: string; plan?: string } | null;

const glass = "bg-[rgba(10,11,13,0.74)] text-white shadow-[0_24px_60px_-24px_#000] ring-1 ring-white/10 backdrop-blur-xl";
const DONE = new Set(["done", "validated", "applied", "asset-ready"]);

/** The one line that says what is being done right now, from the real job or the real construction. */
/** Which part of Promis does a kind of step: shown beside the status, so the creator sees who is at work, only while it is. */
const AGENT: Record<string, string> = { "world.fromText": "World Designer", "world.models": "Asset Studio", "image.generate": "Asset Studio", "model3d.fromImage": "Asset Studio", "asset.reuse": "Asset Studio", "scene.place": "World Composer", "scene.edit": "World Composer", "behavior.attach": "Gameplay Engineer", "qa.scene": "Quality Agent", "project.build": "Code Builder" };
export type Readiness = { spectator: boolean; terrain: boolean; character: boolean; gameplay: boolean; complete: boolean; staging: boolean };
/**
 * Three honest lines, never one percentage: what Promis is producing (a job step, by the agent doing it), what is already in the running
 * world (the latest construction event), and what can be done in it now (spectating, the land, the hero, gameplay). Compact by default;
 * open it for all three. It sits above the dock, clear of it on every screen size.
 */
export function StatusStack({ busy, building, job, ready, counts, code = false }: { busy: string | null; building: string | null; job: HudJob | null; ready: Readiness; counts: Record<string, number>; /** a code game: no world build to report */ code?: boolean }) {
  const [open, setOpen] = useState(false);
  /* LIVE-BUILD: the step being worked on now (never the play test waiting at the end), told by the companion in the creator's language, with step k of n and the time left */
  const [, tick] = useState(0); useEffect(() => { if (job?.state !== "running") return; const t = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(t); }, [job?.state]);
  const step = job && job.state === "running" ? currentStep(job) as HudStep | null : null, told = narrate(job), failed = failLine(job);
  const production = (busy && busy !== "Starting" ? busy : null) ?? (told ? told.line : failed ? failed : step ? step.label : job?.state === "awaiting-approval" ? ((job as { short?: boolean }).short ? "Needs credits for its models" : "Waiting for your approval") : null), who = step ? AGENT[step.cap] : null;
  const scene = code ? null : building ?? (ready.staging ? "Staging: the world is not built yet" : ready.complete ? "The world is built" : null);
  if (!production && !scene && !open) return null;
  const chips: [string, boolean][] = [["Spectator", ready.spectator], ["Land", ready.terrain], ["Character", ready.character], ["Gameplay", ready.gameplay], ["Complete", ready.complete]];
  return <div className="fixed left-1/2 z-40 w-max max-w-[min(34rem,92vw)] -translate-x-1/2" style={{ bottom: "var(--hud-reserve, 6.5rem)" }}>
    <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className={`flex w-full items-center gap-2 rounded-full px-3.5 py-1.5 text-left text-xs ${glass}`} role="status" aria-live="polite">
      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${production || building ? "animate-pulse bg-[#8fe3a1]" : "bg-white/40"}`} />
      {who && <span className="shrink-0 text-white/45">{who}</span>}<span className="truncate">{production ?? scene}</span><span className="ml-1 shrink-0 text-white/35">{open ? "less" : "more"}</span></button>
    {open && <div className={`mt-1.5 space-y-2 rounded-2xl px-3.5 py-3 text-[0.6875rem] ${glass}`}>
      <p><span className="text-white/45">Making </span>{production ?? "nothing right now"}</p>
      {!code && <><p><span className="text-white/45">In the world </span>{scene ?? "nothing yet"}{Object.keys(counts).length ? <span className="text-white/40"> · {Object.entries(counts).map(([k, v]) => `${v} ${k}`).join(", ")}</span> : null}</p>
      <div className="flex flex-wrap gap-1">{chips.map(([l, on]) => <span key={l} className={`rounded-full px-2 py-0.5 ${on ? "bg-white/[0.14] text-white" : "bg-white/[0.04] text-white/40"}`}>{on ? "✓ " : ""}{l}</span>)}</div></>}
    </div>}
  </div>;
}

/** A short message above the dock with one action: the hero is ready, an approval is waiting. */
/** fixer F7: a notice that only reports (the critic's "still not right", the review's line) leaves by itself after a while: it never sits over the middle of a game */
export function Notice({ text, action, onAction, onDismiss, autoHideMs }: { text: string; action: string; onAction: () => void; onDismiss: () => void; autoHideMs?: number }) {
  const leave = useRef(onDismiss); leave.current = onDismiss; /* the parent renders often: the timer keeps running across renders and calls the latest dismiss */
  useEffect(() => { if (!autoHideMs) return; const t = setTimeout(() => leave.current(), autoHideMs); return () => clearTimeout(t); }, [autoHideMs, text]);
  return <div className={`fixed left-1/2 z-40 flex w-max max-w-[min(34rem,92vw)] -translate-x-1/2 items-center gap-3 rounded-2xl py-2 pl-4 pr-2 text-xs ${glass}`} /* w-max: a fixed box at left 50% was only as wide as the half screen to its right, one word per line on a phone */ style={{ bottom: "calc(var(--hud-reserve, 6.5rem) + 2.75rem)" }} role="status">
    <span className="min-w-0">{text}</span><button type="button" onClick={onAction} className="shrink-0 rounded-full bg-white px-3 py-1.5 font-medium text-black">{action}</button><button type="button" onClick={onDismiss} aria-label="Dismiss" className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-white/50 hover:bg-white/10"><Icon name="close" size={13} /></button></div>;
}

/** What is selected, and the few things most often done to it. The rest goes through Promis, with the selection attached. */
export function ContextBar({ sel, onAct, onAsk, onClear }: { sel: HudSel; onAct: (text: string) => void; onAsk: () => void; onClear: () => void }) {
  if (!sel) return null;
  const placed = sel.kind === "object", name = placed ? sel.id.replace(/-/g, " ") : sel.name || "this spot";
  const acts: [string, string][] = placed ? [["Bigger", "make it twice as large"], ["Smaller", "make it half the size"], ["Turn", "turn it a quarter turn"], ["Remove", "remove it"]] : [["Build here", "build something that fits here"]];
  return <div className={`fixed left-1/2 top-[calc(var(--sat)+3.4rem)] z-40 flex max-w-[92vw] -translate-x-1/2 items-center gap-1 rounded-2xl p-1 text-xs ${glass}`} aria-label="Selection">
    <span className="max-w-[14rem] truncate px-2.5 text-white/80">{name}</span>
    {acts.map(([l, t]) => <button key={l} type="button" onClick={() => onAct(t)} className="rounded-xl px-2.5 py-1.5 text-white/80 transition-colors hover:bg-white/10 hover:text-white">{l}</button>)}
    <button type="button" onClick={onAsk} className="rounded-xl bg-white px-2.5 py-1.5 font-medium text-black">Ask Promis</button>
    <button type="button" onClick={onClear} aria-label="Clear the selection" className="grid h-7 w-7 place-items-center rounded-xl text-white/50 hover:bg-white/10 hover:text-white"><Icon name="close" size={14} /></button>
  </div>;
}

/** Ground (in the game), explorer (over the hero), god (high above). The wheel moves between them too. */
export type CamView = "ground" | "spectator" | "explorer" | "god";
export function CameraCluster({ view, onView }: { view: string; onView: (v: CamView) => void }) {
  const opts: [CamView, string][] = [["spectator", "Fly"], ["ground", "Ground"], ["explorer", "Explorer"], ["god", "God"]];
  return <div className={`fixed right-3 z-40 flex items-center gap-0.5 rounded-2xl p-1 text-[0.6875rem] md:right-4 ${glass}`} style={{ bottom: "max(calc(var(--sab) + 1rem), calc(var(--hud-dock, 5rem) - 3.25rem))" }} aria-label="Camera">
    {opts.map(([v, l]) => <button key={v} type="button" aria-pressed={view === v} onClick={() => onView(v)} className={`rounded-xl px-2.5 py-1.5 transition-colors ${view === v ? "bg-white text-black" : "text-white/70 hover:bg-white/10 hover:text-white"}`}>{l}</button>)}
  </div>;
}

function Panel({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return <section className={`fixed inset-x-2 z-40 flex max-h-[calc(100svh-var(--hud-reserve,6rem)-5rem)] flex-col overflow-hidden rounded-3xl md:inset-x-auto md:left-4 md:max-h-[min(calc(100svh-var(--hud-reserve,6rem)-5rem),44rem)] md:w-[24rem] ${glass}`} style={{ bottom: "var(--hud-reserve, 6rem)" }} aria-label={title}>
    <header className="flex items-center justify-between px-4 pb-2 pt-3.5"><span className="text-[0.8125rem] font-medium tracking-tight">{title}</span><button type="button" onClick={onClose} aria-label={`Close ${title}`} className="grid h-7 w-7 place-items-center rounded-full text-white/50 hover:bg-white/10 hover:text-white"><Icon name="close" size={14} /></button></header>
    {children}
  </section>;
}

/** Promis: the conversation, with what is selected attached to what is written. */
export { askPrice };

export function ChatPanel({ jobs, pending, sel, busy, err, onSend, onApprove, onCancel, onVision, onClose, focus }: { jobs: HudJob[]; pending?: { text: string; failed: boolean } | null; sel: HudSel; busy: string | null; err: string | null; onSend: (t: string) => void; onApprove: (j: HudJob) => void; onCancel: (j: HudJob) => void; onVision?: (j: HudJob) => void; onClose: () => void; focus: number }) {
  const [text, setText] = useState("");
  useEffect(() => { if (focus) (document.getElementById("hud-chat") as HTMLTextAreaElement | null)?.focus(); }, [focus]);
  const go = () => { const t = text.trim(); if (!t) return; setText(""); onSend(t); };
  return <Panel title="Promis" onClose={onClose}>
    <div className="min-h-0 flex-1 space-y-2.5 overflow-auto px-4 pb-3 text-xs">
      {!jobs.length && <p className="leading-relaxed text-white/55">Say what to make or change. Select something in the world first and Promis changes that thing only.</p>}
      {[...jobs].slice(0, 8).reverse().map((j) => <div key={j.id} className="space-y-1.5">
        <p className="ml-auto line-clamp-6 w-fit max-w-[85%] whitespace-pre-line rounded-2xl rounded-br-md bg-white/[0.12] px-3 py-2 text-white" title={j.message.length > 400 ? j.message : undefined}>{j.message}</p>
        {j.vision && <button type="button" onClick={() => onVision?.(j)} className="block text-left text-white/80 underline decoration-white/25 underline-offset-2 hover:text-white">The vision: {j.vision.title}</button>}
        {j.reply && <p className="max-w-[92%] whitespace-pre-line rounded-2xl rounded-bl-md bg-white/[0.09] px-3 py-2 leading-relaxed text-white/90">{j.reply}</p>}
        {(j.steps.length > 0 || j.state === "awaiting-approval") && <div className="max-w-[92%] rounded-2xl rounded-bl-md bg-white/[0.05] px-3 py-2 text-white/75">
          <ul className="space-y-0.5">{j.steps.map((s) => <li key={s.id} className="flex gap-1.5"><span className={DONE.has(s.state) ? "text-[#8fe3a1]" : s.state === "failed" ? "text-[#ff9b8a]" : "text-white/40"}>{DONE.has(s.state) ? "✓" : s.state === "failed" ? "!" : "·"}</span><span className="min-w-0 flex-1">{s.label}{s.error ? <span className="text-[#ff9b8a]"> · {s.error}</span> : null}</span></li>)}</ul>
          {j.state === "awaiting-approval" && !j.short && j.summary && <p className="mt-1.5 whitespace-pre-line text-white/85">{j.summary}</p>}
          {j.state === "awaiting-approval" && <div className="mt-2 flex flex-wrap gap-2"><button type="button" onClick={() => (j.vision && !j.versions.length && onVision ? onVision(j) : onApprove(j))} className="rounded-full bg-white px-3 py-1 font-medium text-black">{j.vision && !j.versions.length ? "See the vision" : `${j.short ? "Try again" : "Approve"}${(j.short ? j.quote.credits : askPrice(j)) ? ` · ${j.short ? j.quote.credits : askPrice(j)} credits` : ""}`}</button><button type="button" onClick={() => onCancel(j)} className="text-white/50">Not now</button></div>}
          {j.state === "running" && <button type="button" onClick={() => onCancel(j)} className="mt-1 text-white/45 hover:text-white">Cancel</button>}
          {j.question && !j.vision && j.id === jobs[0]?.id && <div className="mt-2"><QuestionCard key={j.id} q={j.question} onAnswer={onSend} compact /></div>}
        </div>}
        {j.report && j.steps.length > 0 && <p className="max-w-[92%] whitespace-pre-line rounded-2xl rounded-bl-md bg-white/[0.09] px-3 py-2 leading-relaxed text-white/85">{j.report}</p>}
      </div>)}
      {pending && !jobs.some((j) => j.message === pending.text) && <div className="space-y-1"><p className={`ml-auto line-clamp-6 w-fit max-w-[85%] whitespace-pre-line rounded-2xl rounded-br-md px-3 py-2 text-white ${pending.failed ? "bg-white/[0.06] ring-1 ring-[#ff9b8a]/40" : "bg-white/[0.12] opacity-80"}`}>{pending.text}</p>{pending.failed && <p className="text-right text-white/55">Not sent. <button type="button" onClick={() => onSend(pending.text)} className="text-white underline decoration-white/30 underline-offset-2">Send again</button></p>}</div>}
      {busy && <p className="text-white/60">{busy}</p>}
      {err && <p className="text-[#ff9b8a]">{err}</p>}
    </div>
    <form onSubmit={(e) => { e.preventDefault(); go(); }} className="flex items-end gap-2 border-t border-white/10 p-3">
      <textarea id="hud-chat" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); go(); } }} rows={1} maxLength={8000} style={{ fieldSizing: "content" } as CSSProperties} placeholder={sel ? "Change what is selected" : "Make or change anything"} className="max-h-48 min-h-[2.25rem] flex-1 resize-none rounded-2xl bg-white/[0.07] px-3 py-2 text-[0.8125rem] text-white placeholder:text-white/35 focus:outline-none focus:ring-1 focus:ring-white/25" />
      {text.length > 7000 && <span className="self-center text-[0.625rem] text-white/45">{text.length}/8000</span>}
      <button type="submit" disabled={!text.trim()} aria-label="Send" className="grid h-9 w-9 place-items-center rounded-full bg-white text-black disabled:opacity-30"><Icon name="up" size={16} /></button>
    </form>
  </Panel>;
}

type LibModel = { id: string; name: string; kind: string; category: string; ref: string; height: number; thumb?: string };
type LibMotion = { name: string; seconds: number; source: string; category: string };
const GROUPS: { id: string; label: string; cats: [string, string][] }[] = [
  { id: "3d", label: "3D", cats: [["characters", "Characters"], ["creatures", "Creatures"], ["buildings", "Buildings"], ["weapons", "Weapons"], ["vehicles", "Vehicles"], ["props", "Props"], ["nature", "Nature"]] },
  { id: "2d", label: "2D", cats: [["images", "Images"]] },
  { id: "anim", label: "Animation", cats: [["moves", "Moves"], ["combat", "Combat"], ["spells", "Spells"], ["emotes", "Emotes"]] },
  { id: "audio", label: "Audio", cats: [["music", "Music"], ["effects", "Effects"]] },
];
const catOf = (a: HudAsset) => (a.type === "image" ? "images" : a.type === "character" || a.type === "hero" ? "characters" : a.type === "creature" ? "creatures" : a.type === "building" || a.type === "structure" ? "buildings" : a.type === "weapon" ? "weapons" : a.type === "vehicle" ? "vehicles" : a.type === "nature" || a.type === "vegetation" ? "nature" : "props");

/** Assets: the project's own (made for it, in the Asset Registry) and Promis's (its models, motion library and sounds), by kind. */
/** A card that can be dragged onto the world: the ghost follows the pointer over everything (the world is an iframe, so a layer covers it
    while dragging), and letting go over the world places it there. A click without moving opens the preview instead. */
function useDrag(onDrop: (name: string, x: number, y: number) => void) {
  const [drag, setDrag] = useState<{ name: string; thumb?: string; x: number; y: number; moved: boolean } | null>(null), start = useRef<{ x: number; y: number } | null>(null), tap = useRef<(() => void) | null>(null);
  const begin = (e: React.PointerEvent, name: string, thumb: string | undefined, onTap: () => void) => { if (e.button !== 0) return; e.preventDefault(); tap.current = onTap; start.current = { x: e.clientX, y: e.clientY }; setDrag({ name, thumb, x: e.clientX, y: e.clientY, moved: false }); };
  /* the layer goes to the body: inside the glass panel (backdrop-filter) a fixed layer would be held to the panel's own box */
  const layer = drag && typeof document !== "undefined" && createPortal(<div className="fixed inset-0 z-[60] cursor-grabbing" onPointerMove={(e) => { const s0 = start.current; setDrag((d) => d && { ...d, x: e.clientX, y: e.clientY, moved: d.moved || (!!s0 && Math.hypot(e.clientX - s0.x, e.clientY - s0.y) > 6) }); }}
    onPointerUp={(e) => { const d = drag; setDrag(null); if (!d?.moved) { tap.current?.(); return; } const panel = document.querySelector("[aria-label=Assets]")?.getBoundingClientRect(); if (panel && e.clientX >= panel.left && e.clientX <= panel.right && e.clientY >= panel.top && e.clientY <= panel.bottom) return; onDrop(d.name, e.clientX, e.clientY); }}>
    {drag.moved && <div className="pointer-events-none fixed z-[61] -translate-x-1/2 -translate-y-1/2 rounded-2xl bg-black/60 p-1.5 text-[0.6875rem] text-white ring-1 ring-white/20 backdrop-blur" style={{ left: drag.x, top: drag.y }}>{drag.thumb ? <img src={drag.thumb} alt="" className="h-16 w-16 object-contain" /> : null}<div className="px-1 capitalize">{drag.name}</div></div>}</div>, document.body);
  return { begin, layer };
}

export function AssetsPanel({ assets, onAct, onDrop, onClose, onHero }: { assets: HudAsset[]; onAct: (t: string, extra?: { fromImage?: string; kind?: string }) => void; onDrop: (name: string, x: number, y: number) => void; onClose: () => void; /** play the world as this character */ onHero?: (ref: string, name: string) => void }) {
  const dnd = useDrag(onDrop), [preview, setPreview] = useState<{ name: string; src: string } | null>(null);
  const [group, setGroup] = useState("3d"), [cat, setCat] = useState("buildings"), [q, setQ] = useState(""), [lib, setLib] = useState<{ models: LibModel[]; motions: LibMotion[] } | null>(null), [bank, setBank] = useState<Record<string, number> | null>(null), [make, setMake] = useState("");
  useEffect(() => { fetch("/api/assets/library").then((r) => r.json()).then(setLib).catch(() => setLib({ models: [], motions: [] })); fetch("/library/sound/bank.json").then((r) => r.json()).then(setBank).catch(() => setBank({})); }, []);
  const g = GROUPS.find((x) => x.id === group)!, match = (s: string) => !q || s.toLowerCase().includes(q.toLowerCase());
  const own = useMemo(() => assets.filter((a) => catOf(a) === cat && match(a.name)), [assets, cat, q]); // eslint-disable-line react-hooks/exhaustive-deps
  const promis = (lib?.models ?? []).filter((m) => m.category === cat && match(m.name)), motions = (lib?.motions ?? []).filter((m) => m.category === cat && match(m.name));
  const sounds = Object.entries(bank ?? {}).filter(([k, n]) => (cat === "music" ? n === 0 : n > 0) && match(k));
  const label = g.cats.find(([c]) => c === cat)?.[1] ?? "";
  return <Panel title="Assets" onClose={onClose}>
    <div className="px-4">
      <div className="flex gap-1 rounded-2xl bg-white/[0.05] p-1 text-[0.6875rem]">{GROUPS.map((x) => <button key={x.id} type="button" aria-pressed={group === x.id} onClick={() => { setGroup(x.id); setCat(x.cats[0][0]); }} className={`flex-1 rounded-xl py-1.5 ${group === x.id ? "bg-white text-black" : "text-white/65 hover:text-white"}`}>{x.label}</button>)}</div>
      <div className="mt-2 flex flex-wrap gap-1 text-[0.6875rem]">{g.cats.map(([c, l]) => <button key={c} type="button" aria-pressed={cat === c} onClick={() => setCat(c)} className={`rounded-full px-2.5 py-1 ${cat === c ? "bg-white/[0.16] text-white" : "text-white/55 hover:text-white"}`}>{l}</button>)}</div>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${label.toLowerCase()}`} className="mt-2 w-full rounded-xl bg-white/[0.07] px-3 py-2 text-xs text-white placeholder:text-white/35 focus:outline-none" />
    </div>
    <div className="min-h-0 flex-1 overflow-auto px-4 py-3 text-xs">
      {group === "3d" || group === "2d" ? <>
        <p className="mb-1.5 text-[0.6875rem] text-white/45">In this project</p>
        {own.length ? <ul className="grid grid-cols-3 gap-1.5">{own.map((a) => <li key={a.id} className="rounded-xl bg-white/[0.06] p-1.5">
          {a.type === "image" ? <img src={a.url} alt={a.name} className="aspect-square w-full rounded-lg object-cover" /> : <button type="button" onPointerDown={(e) => dnd.begin(e, a.name, a.thumb ?? undefined, () => setPreview({ name: a.name, src: a.url }))} title="Drag onto the world, or click to look at it" className="grid aspect-square w-full cursor-grab place-items-center overflow-hidden rounded-lg bg-white/[0.05] text-[0.625rem] text-white/55">{a.thumb ? <img src={a.thumb} alt="" draggable={false} className="h-full w-full object-contain p-1" /> : a.runtime.ready ? "3D" : "making"}</button>}
          <p className="mt-1 truncate text-[0.6875rem]">{a.name}</p>
          <div className="mt-0.5 flex gap-2 text-[0.625rem] text-white/60">{a.type === "image" ? <button type="button" onClick={() => onAct(`Make this into a 3D model`, { fromImage: a.id })} className="hover:text-white">Make 3D</button> : <button type="button" onClick={() => onAct(`Place the ${a.name} here`)} className="hover:text-white">Place</button>}{onHero && (a.type === "character" || a.type === "creature") && a.runtime.ready && /^\/api\/models\//.test(a.url) && <button type="button" onClick={() => onHero(`assets/3d/${a.url.split("/").pop()}`, a.name)} className="font-medium text-white hover:text-white">Play as</button>}</div></li>)}</ul>
          : <p className="text-white/40">Nothing yet.</p>}
        {group === "3d" && <><p className="mb-1.5 mt-3 text-[0.6875rem] text-white/45">From Promis</p>
          {promis.length ? <ul className="grid grid-cols-3 gap-1.5">{promis.map((m) => <li key={m.id} className="rounded-xl bg-white/[0.06] p-1.5"><button type="button" onPointerDown={(e) => dnd.begin(e, m.name, m.thumb, () => setPreview({ name: m.name, src: m.ref.replace(/^https:\/\/promis\.world/, "") }))} title="Drag onto the world, or click to look at it" className="grid aspect-square w-full cursor-grab place-items-center rounded-lg bg-white/[0.05]">{m.thumb ? <img src={m.thumb} alt="" draggable={false} className="h-full w-full object-contain p-1" /> : <span className="text-[0.625rem] capitalize text-white/55">{m.kind}</span>}</button><p className="mt-1 truncate text-[0.6875rem] capitalize">{m.name}</p><span className="mt-0.5 flex gap-2 text-[0.625rem]"><button type="button" onClick={() => onAct(`Place a ${m.name} here`)} className="text-white/60 hover:text-white">Place</button>{onHero && m.kind === "hero" && <button type="button" onClick={() => onHero(m.ref, m.name)} className="font-medium text-white hover:text-white">Play as</button>}</span></li>)}</ul> : <p className="text-white/40">None of this kind.</p>}</>}
        <form onSubmit={(e) => { e.preventDefault(); const t = make.trim(); if (!t) return; setMake(""); onAct(group === "2d" ? `Draw a picture of ${t}` : `Make a 3D ${label.toLowerCase().replace(/s$/, "")}: ${t}, and place it here`); }} className="mt-3 flex gap-1.5">
          <input value={make} onChange={(e) => setMake(e.target.value)} placeholder={`Make a new ${label.toLowerCase().replace(/s$/, "")}`} className="min-w-0 flex-1 rounded-xl bg-white/[0.07] px-3 py-2 text-xs text-white placeholder:text-white/35 focus:outline-none" />
          <button type="submit" disabled={!make.trim()} className="rounded-xl bg-white px-3 text-xs font-medium text-black disabled:opacity-30">Make</button></form>
      </> : group === "anim" ? <>
        <p className="mb-2 leading-relaxed text-white/45">Promis's own motions. Every figure rigged in Promis has all of them, at no cost.</p>
        <ul className="space-y-1">{motions.map((m) => <li key={m.name} className="flex items-center justify-between rounded-xl bg-white/[0.05] px-3 py-2"><span>{m.name.replace(/_/g, " ")}</span><span className="text-[0.625rem] text-white/40">{m.seconds}s · {m.source}</span></li>)}</ul>
      </> : <ul className="space-y-1">{sounds.map(([k, n]) => <li key={k} className="flex items-center justify-between rounded-xl bg-white/[0.05] px-3 py-2"><span className="capitalize">{k.replace(/_/g, " ")}</span><button type="button" onClick={() => { try { void new Audio(`/library/sound/${k}${n ? "_0" : ""}.mp3`).play(); } catch { /* no sound */ } }} className="text-[0.625rem] text-white/60 hover:text-white">Listen</button></li>)}</ul>}
    </div>
    {preview && <div className="absolute inset-x-3 bottom-3 top-14 z-10 flex flex-col overflow-hidden rounded-2xl bg-[rgba(16,17,20,0.96)] ring-1 ring-white/10">
      <div className="flex items-center justify-between px-3 py-2 text-xs"><span className="capitalize">{preview.name}</span><span className="flex gap-2"><button type="button" onClick={() => { onAct(`Place the ${preview.name} here`); setPreview(null); }} className="rounded-full bg-white px-3 py-1 font-medium text-black">Place</button><button type="button" onClick={() => setPreview(null)} aria-label="Close the preview" className="text-white/50 hover:text-white"><Icon name="close" size={14} /></button></span></div>
      <div className="min-h-0 flex-1"><Viewer3D src={preview.src} /></div></div>}
    {group === "3d" && <p className="border-t border-white/10 px-4 py-2 text-[0.625rem] text-white/40">Drag a model onto the world to place it there. Click it to turn it around first.</p>}
    {dnd.layer}
  </Panel>;
}

type Placed = { id: string; name: string; ref?: string; loaded?: boolean; size?: number[]; play?: { kind: string } | null };
/** World: the cameras, what the world is made of so far (from its real construction events), everything placed in it (select one to see
    it outlined and act on it), the build replayed from the start. */
/** front PERF: how much the world draws. Auto starts balanced and steps down to light when frames stay slow; High is the full meadow and the sharpest picture; Low is for older machines. */
export type Quality = "auto" | "high" | "low";
export type SoundPref = { vol: number; mute: boolean };
export function WorldPanel({ view, onView, counts, items, onPick, onReplay, onHistory, onClose, quality, onQuality, sound, onSound }: { view: string; onView: (v: CamView) => void; counts: Record<string, number>; items: Placed[]; onPick: (id: string) => void; onReplay: () => void; onHistory: () => void; onClose: () => void; quality?: Quality; onQuality?: (q: Quality) => void; sound?: SoundPref; onSound?: (s: SoundPref) => void }) {
  return <Panel title="World" onClose={onClose}>
    <div className="min-h-0 flex-1 space-y-3 overflow-auto px-4 pb-3 text-xs">
      <div><p className="mb-1.5 text-[0.6875rem] text-white/45">Camera</p><div className="grid grid-cols-4 gap-1">{(["spectator", "ground", "explorer", "god"] as CamView[]).map((v) => <button key={v} type="button" aria-pressed={view === v} onClick={() => onView(v)} className={`rounded-xl py-2 capitalize ${view === v ? "bg-white text-black" : "bg-white/[0.06] text-white/75 hover:bg-white/10"}`}>{v === "spectator" ? "Fly" : v}</button>)}</div>
        <p className="mt-1.5 text-[0.625rem] leading-relaxed text-white/40">Fly: WASD, click the world to look, Space up, Shift down, the wheel sets the speed, Esc lets go. The wheel also rises from the ground to God.</p></div>
      {onSound && sound && <div><p className="mb-1.5 text-[0.6875rem] text-white/45">Sound</p><div className="flex items-center gap-2"><button type="button" aria-pressed={sound.mute} aria-label={sound.mute ? "Turn the sound on" : "Mute"} onClick={() => onSound({ ...sound, mute: !sound.mute })} className={`rounded-xl px-3 py-2 ${sound.mute ? "bg-white text-black" : "bg-white/[0.06] text-white/75 hover:bg-white/10"}`}>{sound.mute ? "Muted" : "Mute"}</button><input type="range" min={0} max={100} step={1} aria-label="Volume" value={Math.round(sound.vol * 100)} onChange={(e) => onSound({ vol: Number(e.target.value) / 100, mute: false })} className="min-w-0 flex-1 accent-white" /><span className="w-8 text-right text-[0.6875rem] tabular-nums text-white/55">{sound.mute ? 0 : Math.round(sound.vol * 100)}</span></div></div>}
      {onQuality && <div><p className="mb-1.5 text-[0.6875rem] text-white/45">Quality</p><div className="grid grid-cols-3 gap-1">{([["auto", "Auto"], ["high", "High"], ["low", "Low"]] as [Quality, string][]).map(([q, l]) => <button key={q} type="button" aria-pressed={(quality || "auto") === q} onClick={() => onQuality(q)} className={`rounded-xl py-2 ${(quality || "auto") === q ? "bg-white text-black" : "bg-white/[0.06] text-white/75 hover:bg-white/10"}`}>{l}</button>)}</div>
        <p className="mt-1.5 text-[0.625rem] leading-relaxed text-white/40">Auto keeps the world smooth on this computer. Low draws less grass and simpler far buildings.</p></div>}
      <div><p className="mb-1.5 text-[0.6875rem] text-white/45">Built so far</p>{Object.keys(counts).length ? <ul className="grid grid-cols-2 gap-1">{Object.entries(counts).map(([k, v]) => <li key={k} className="flex justify-between rounded-lg bg-white/[0.05] px-2.5 py-1.5"><span className="text-white/70">{k}</span><span>{v}</span></li>)}</ul> : <p className="text-white/40">Nothing yet.</p>}</div>
      <div><p className="mb-1.5 text-[0.6875rem] text-white/45">Placed in the world</p>{items.length ? <ul className="space-y-1">{items.map((it) => <li key={it.id}><button type="button" onClick={() => onPick(it.id)} className="flex w-full items-center justify-between rounded-lg bg-white/[0.05] px-2.5 py-1.5 text-left hover:bg-white/10"><span className="truncate">{it.name}</span><span className="shrink-0 text-[0.625rem] text-white/40">{it.play ? it.play.kind : it.loaded === false ? "loading" : it.size ? `${Math.round(Math.max(...it.size))} m` : ""}</span></button></li>)}</ul> : <p className="text-white/40">Nothing placed yet. Drag something from Assets onto the world, or ask Promis.</p>}</div>
      <div className="flex gap-1.5"><button type="button" onClick={onReplay} className="flex-1 rounded-xl bg-white/[0.06] px-3 py-2 text-white/80 hover:bg-white/10">Build it again from the start</button><button type="button" onClick={onHistory} className="rounded-xl bg-white/[0.06] px-3 py-2 text-white/80 hover:bg-white/10">History</button></div>
    </div>
  </Panel>;
}

/** History: what each request did, the view before and after it (taken in this session), Undo back to the version before it and Redo
    forward again; the world can build itself again from the start. Restoring points the project at a version: nothing is lost. */
export function HistoryPanel({ jobs, shots, current, onRestore, onReplay, onClose }: { jobs: HudJob[]; shots: Record<string, { before?: string; after?: string }>; current: number; onRestore: (n: number) => void; onReplay: () => void; onClose: () => void }) {
  return <Panel title="History" onClose={onClose}>
    <div className="min-h-0 flex-1 space-y-1.5 overflow-auto px-4 pb-3 text-xs">
      <button type="button" onClick={onReplay} className="w-full rounded-xl bg-white/[0.06] px-3 py-2 text-left text-white/80 hover:bg-white/10">Watch the world build itself again</button>
      {jobs.map((j) => { const last = j.versions[j.versions.length - 1], sh = shots[j.id], undone = !!last && current === j.versionBefore && current !== last; return <div key={j.id} className="rounded-xl bg-white/[0.05] px-3 py-2">
        <p className="text-white">{j.message}</p>
        <p className="mt-0.5 text-[0.6875rem] text-white/45">{j.state.replace("-", " ")}{j.charged ? ` · ${j.charged} credits` : ""}{last ? ` · version ${last}` : ""}{last && current === last ? " · current" : ""}</p>
        {(sh?.before || sh?.after) && <div className="mt-1.5 grid grid-cols-2 gap-1.5">{(["before", "after"] as const).map((k) => <figure key={k} className="overflow-hidden rounded-lg bg-white/[0.04]">{sh?.[k] ? <img src={sh[k]} alt={`${k} the change`} className="aspect-video w-full object-cover" /> : <div className="grid aspect-video place-items-center text-[0.625rem] text-white/35">{k === "after" ? "after it is done" : ""}</div>}<figcaption className="px-1.5 py-0.5 text-[0.625rem] capitalize text-white/50">{k}</figcaption></figure>)}</div>}
        {last && <div className="mt-1 flex gap-3 text-[0.6875rem]">{!undone && <button type="button" onClick={() => onRestore(j.versionBefore)} className="text-white/60 underline hover:text-white">Undo, back to version {j.versionBefore}</button>}{undone && <button type="button" onClick={() => onRestore(last)} className="text-white/60 underline hover:text-white">Redo, forward to version {last}</button>}</div>}
      </div>; })}
      {!jobs.length && <p className="text-white/40">Nothing changed yet.</p>}
    </div>
  </Panel>;
}
