"use client";
import Link from "next/link";
import { Icon } from "@/components/Icons";
import { openWelcome } from "@/lib/account";
import type { Progress, Quest } from "@/lib/progress";

/** How far through the current level, 0 to 1. At the last level the bar is full. */
export const levelPart = (p: Progress) => (p.next == null ? 1 : Math.min(1, (p.xp - p.floor) / (p.next - p.floor)));

/** The level as a ring that fills toward the next one, with the number inside. */
export function LevelRing({ p, size = 40 }: { p: Progress; size?: number }) {
  const r = size / 2 - 3, c = 2 * Math.PI * r;
  return (
    <span className="relative grid shrink-0 place-items-center" style={{ width: size, height: size }} role="img" aria-label={`Level ${p.level}, ${p.title}`}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden><circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="3" /><circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--live)" strokeWidth="3" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - levelPart(p))} style={{ transition: "stroke-dashoffset 900ms var(--ease)" }} /></svg>
      <span className="absolute font-mono text-ink" style={{ fontSize: size * 0.36 }}>{p.level}</span>
    </span>
  );
}

/** The rail's level card: ring, title, and how much is left to the next level. */
export function LevelCard({ p }: { p: Progress }) {
  return (
    <Link href="/me" className="side-hide surface mb-2 flex items-center gap-3 p-3 transition-colors hover:bg-white/[0.04]" style={{ borderRadius: "1rem" }} aria-label="Your creator page">
      <LevelRing p={p} />
      <div className="min-w-0 flex-1"><div className="truncate text-[0.8125rem] text-ink">{p.title}</div><div className="mt-0.5 truncate text-[0.6875rem] text-faint">{p.next == null ? `${p.xp} XP, top level` : `${p.next - p.xp} XP to level ${p.level + 1}`}</div></div>
    </Link>
  );
}

const where = (q: Quest, latest: string | null) => (q.go === "create" ? "/create" : latest ? `/lab/${latest}` : "/create");
/** Quests: the first things worth doing on Promis, ticked off by what the creator has really done. */
export function Quests({ p }: { p: Progress }) {
  const done = p.quests.filter((q) => q.done).length, next = p.quests.find((q) => !q.done);
  return (
    <div className="flex h-full min-w-0 flex-col rounded-2xl bg-black/35 p-4 backdrop-blur" style={{ boxShadow: "inset 0 0 0 1px var(--line-soft)" }}>
      <div className="flex items-center gap-3"><LevelRing p={p} size={44} /><div className="min-w-0 flex-1"><div className="text-sm text-ink">Level {p.level}, {p.title}</div><div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full" style={{ width: `${levelPart(p) * 100}%`, background: "var(--live)", transition: "width 900ms var(--ease)" }} /></div></div><span className="font-mono text-xs text-dim">{p.xp} XP</span></div>
      <div className="mb-2 mt-4 flex items-baseline justify-between"><span className="text-xs text-dim">Quests</span><span className="font-mono text-[0.6875rem] text-faint">{done}/{p.quests.length}</span></div>
      <ul className="grid grid-cols-[minmax(0,1fr)] gap-1">{p.quests.map((q) => {
        const body = <><span className={`grid h-5 w-5 shrink-0 place-items-center rounded-md ${q.done ? "text-void" : "text-transparent"}`} style={q.done ? { background: "var(--live)" } : { boxShadow: "inset 0 0 0 1.5px var(--line)" }}><Icon name="check" size={12} /></span>
          <span className="min-w-0 flex-1"><span className={`block truncate text-[0.8125rem] ${q.done ? "text-dim line-through decoration-white/20" : "text-ink"}`}>{q.title}{q.need && !q.done ? <span className="ml-1.5 font-mono text-[0.6875rem] text-faint">{q.have}/{q.need}</span> : null}</span>{q === next && <span className="block truncate text-[0.6875rem] text-faint">{q.hint}</span>}</span>
          <span className={`shrink-0 font-mono text-[0.6875rem] ${q.done ? "text-faint" : ""}`} style={q.done ? undefined : { color: "var(--live)" }}>+{q.xp}</span></>;
        const cls = `quest flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors ${q.done ? "" : "hover:bg-white/[0.06]"} ${q === next ? "bg-white/[0.05]" : ""}`;
        return <li key={q.id}>{q.done ? <div className={cls}>{body}</div> : q.go === "name" ? <button type="button" className={cls} onClick={() => openWelcome(2)}>{body}</button> : <Link href={where(q, p.latest)} className={cls}>{body}</Link>}</li>;
      })}</ul>
    </div>
  );
}
