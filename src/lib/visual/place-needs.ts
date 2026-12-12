/**
 * The places a world's game needs, laid into its land (front G2b, 29 Nov 2026).
 *
 * The game plan is written before the land (src/lib/creation/game-plan.ts) and says where it is played: "the bazaar", "the reactor",
 * "the quay". A land that already has a place of that sort (by name or by its words) keeps it and the game is bound to it there. A land that
 * has none gains a named zone at a spot that can be walked to: a town's place stands inside a settlement, a place on the water at a named
 * place by the water or at the settlement nearest the water, a height at a named height, a wild place at a named place outside the
 * settlements. Nothing is set in open ground nobody reaches: when the land has no spot of that sort, the need is left for the game to bind to
 * the nearest place it has.
 */
import type { WorldScript } from "./worldscript";

export interface Need { name: string; kind: "civic" | "water" | "height" | "wild"; hint: string[] }
type Zone = { id: string; name: string; x: number; z: number; r: number };
type Named = { name?: string; x: number; z: number; r?: number };
const WATERY = /pier|dock|quay|harbou?r|landing|shore|beach|bay|jetty|wharf|river|lake|sea|strand|hamn|brygga/i, HIGH = /peak|hill|ledge|tower|lookout|summit|height|cliff|rim|ridge|top|deck|roof/i;
const hashOf = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };

/** Which of the land's names holds a need: by the need's own name, then by its words. */
export function holderOf(names: string[], n: Need): string | null {
  const exact = names.find((x) => x.toLowerCase() === n.name.toLowerCase()); if (exact) return exact;
  return names.find((x) => n.hint.some((h) => h.length > 2 && new RegExp(`(^|[^a-zåäö])${h.toLowerCase().replace(/[^a-zåäö ]/g, "")}`).test(x.toLowerCase()))) ?? null;
}

/** The script with a named zone for each need the land does not already hold. Returns which needs were held, added or left. */
export function ensureNeeds(s: WorldScript, needs: Need[]): { script: WorldScript; held: string[]; added: string[]; left: string[] } {
  const out = JSON.parse(JSON.stringify(s)) as WorldScript & { zones: Zone[]; marks?: Named[] };
  out.zones = out.zones ?? []; const held: string[] = [], added: string[] = [], left: string[] = [];
  if ((out as unknown as { rooms?: unknown[] }).rooms?.length) { /* inside, the rooms are the places: the game binds to them by name */ for (const n of needs) left.push(n.name); return { script: out, held, added, left }; }
  const settle = ((out.settle ?? []) as unknown as Named[]).filter((t) => Number.isFinite(t.x) && Number.isFinite(t.z)), zones = out.zones, marks = (out.marks ?? []).filter((m) => Number.isFinite(m.x) && Number.isFinite(m.z));
  const names = () => [...zones.map((q) => q.name), ...marks.map((m) => m.name ?? ""), ...settle.map((t) => t.name ?? "")].filter(Boolean) as string[];
  const inTown = (x: number, z: number) => settle.some((t) => Math.hypot(t.x - x, t.z - z) < (t.r ?? 20) * 0.9);
  const taken = (x: number, z: number) => zones.some((q) => Math.hypot(q.x - x, q.z - z) < 5);
  const near = (c: Named, k: number, salt: string) => { const r = Math.max(4, (c.r ?? 16) * k), a = (hashOf(salt) % 628) / 100; for (let i = 0; i < 8; i++) { const x = +(c.x + Math.cos(a + i * 0.8) * r).toFixed(1), z = +(c.z + Math.sin(a + i * 0.8) * r).toFixed(1); if (!taken(x, z)) return { x, z }; } return { x: +(c.x + 3).toFixed(1), z: +c.z.toFixed(1) }; };
  for (const n of needs) {
    const h = holderOf(names(), n); if (h) { held.push(n.name); continue; }
    if (zones.length >= 12) { left.push(n.name); continue; }
    let spot: { x: number; z: number } | null = null;
    if (n.kind === "civic") { const t = settle[0]; if (t) spot = near(t, 0.3, n.name); }
    else if (n.kind === "water") { const w = [...zones, ...marks].find((q) => WATERY.test(q.name ?? "")); if (w) spot = near(w, 0.35, n.name); else if (settle[0]) spot = near(settle[0], 0.55, n.name); }
    else if (n.kind === "height") { const w = [...marks, ...zones].find((q) => HIGH.test(q.name ?? "")); if (w) spot = near(w, 0.3, n.name); else if (settle[0]) spot = near(settle[0], 0.6, n.name); }
    else { const w = zones.find((q) => !inTown(q.x, q.z)) ?? marks.find((m) => !inTown(m.x, m.z)); if (w) spot = near(w, 0.35, n.name); else if (settle[0]) spot = near(settle[0], 0.85, n.name); }
    if (!spot) { left.push(n.name); continue; }
    const id = `need-${n.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 30) || zones.length}`;
    zones.push({ id, name: n.name.slice(0, 60), x: spot.x, z: spot.z, r: 8 }); added.push(n.name);
  }
  return { script: out, held, added, left };
}
