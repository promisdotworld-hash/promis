/**
 * Creator progress: experience, level and quests. Every number here is counted from what the creator has really done on Promis
 * (worlds built, changes made, worlds published, a name claimed). Nothing is granted for visiting, and nothing here spends or
 * hands out credits: it is recognition, not currency.
 */
export interface CreatorStats { worlds: number; built: number; changes: number; published: number; named: boolean; welcomed: boolean; /** creators brought through the creator program who have paid */ referred: number }
export interface Quest { id: string; title: string; hint: string; xp: number; done: boolean; have?: number; need?: number; go: "name" | "create" | "project" | "publish" }
/** A badge is earned once and kept. `have` and `need` show how far along an unearned one is. */
export interface Badge { id: string; title: string; how: string; earned: boolean; have: number; need: number }
export interface Progress { xp: number; level: number; title: string; floor: number; next: number | null; quests: Quest[]; badges: Badge[]; stats: CreatorStats; latest: string | null }

export const XP = { built: 100, change: 20, published: 150, named: 50, welcomed: 25, referred: 200 } as const;
/** Changes count toward experience up to this many per world, so one world edited forever does not outrank ten built. */
export const CHANGE_CAP = 15;
export const LEVELS: { at: number; title: string }[] = [
  { at: 0, title: "Dreamer" }, { at: 100, title: "Builder" }, { at: 300, title: "Shaper" }, { at: 600, title: "Architect" }, { at: 1000, title: "Worldsmith" },
  { at: 1500, title: "Director" }, { at: 2200, title: "Studio Head" }, { at: 3000, title: "Mythmaker" }, { at: 4000, title: "Legend" }, { at: 5200, title: "Prime" },
];

export function xpOf(s: CreatorStats): number { return s.built * XP.built + s.changes * XP.change + s.published * XP.published + (s.named ? XP.named : 0) + (s.welcomed ? XP.welcomed : 0) + s.referred * XP.referred; }
export function levelOf(xp: number): { level: number; title: string; floor: number; next: number | null } {
  let i = 0; while (i + 1 < LEVELS.length && xp >= LEVELS[i + 1].at) i++;
  return { level: i + 1, title: LEVELS[i].title, floor: LEVELS[i].at, next: LEVELS[i + 1]?.at ?? null };
}
/** Counts what a creator's projects amount to. `current` is a project's version number: 0 is not built, each one above 1 is a change. */
export function statsOf(projects: { current: number; published?: boolean }[], account: { named: boolean; welcomed: boolean; referred?: number }): CreatorStats {
  const built = projects.filter((p) => p.current > 0);
  return { worlds: projects.length, built: built.length, changes: built.reduce((n, p) => n + Math.min(CHANGE_CAP, p.current - 1), 0), published: projects.filter((p) => p.published).length, named: account.named, welcomed: account.welcomed, referred: Math.max(0, Math.round(account.referred ?? 0)) };
}
export function questsOf(s: CreatorStats): Quest[] {
  return [
    { id: "name", title: "Claim your creator name", hint: "It goes on everything you publish.", xp: XP.named, done: s.named, go: "name" },
    { id: "first", title: "Build your first world", hint: "One sentence is enough.", xp: XP.built, done: s.built >= 1, go: "create" },
    { id: "change", title: "Change something in it", hint: "Ask Promis for anything: a new enemy, a new map.", xp: XP.change, done: s.changes >= 1, go: "project" },
    { id: "publish", title: "Publish a world", hint: "One click gives it a link anyone can play.", xp: XP.published, done: s.published >= 1, go: "publish" },
    { id: "three", title: "Build three worlds", hint: "Try a genre you have never played.", xp: XP.built * 3, done: s.built >= 3, have: Math.min(3, s.built), need: 3, go: "create" },
  ];
}
export function badgesOf(s: CreatorStats): Badge[] {
  const b = (id: string, title: string, how: string, have: number, need: number): Badge => ({ id, title, how, earned: have >= need, have: Math.min(have, need), need });
  return [
    b("named", "On the record", "Claim your creator name", s.named ? 1 : 0, 1),
    b("first", "First light", "Build your first world", s.built, 1),
    b("tinker", "Tinkerer", "Make 5 changes to your worlds", s.changes, 5),
    b("live", "On the map", "Publish a world", s.published, 1),
    b("trilogy", "Trilogy", "Build 3 worlds", s.built, 3),
    b("craft", "Craftsman", "Make 15 changes to your worlds", s.changes, 15),
    b("network", "Network", "Publish 3 worlds", s.published, 3),
    b("studio", "Studio", "Build 10 worlds", s.built, 10),
    b("recruit", "Recruiter", "Bring a creator who buys credits", s.referred, 1),
    b("crew", "Crew", "Bring 10 creators who buy credits", s.referred, 10),
  ];
}
export function progressOf(s: CreatorStats, latest: string | null = null): Progress { const xp = xpOf(s); return { xp, ...levelOf(xp), quests: questsOf(s), badges: badgesOf(s), stats: s, latest }; }
