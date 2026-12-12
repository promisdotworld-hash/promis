/* fixer F4: every thing set down has a PURPOSE, and a thing whose purpose is not met is not set down.
   The owner, in the live canyon: "where does this gigantic ladder lead? shouldn't there be more logic in the placement of objects and their
   purpose for the world". A two-storey ladder stood on the floor leading nowhere (a landmark that took a kit prop by its place in a list), a
   village square was paved in rings with nothing on it, a bridge ran under the river, smoke rose from bare roofs. The rules, by kind:
   - a ladder, stair or steps leads up to a walkable landing within its reach;
   - a bridge crosses water or a gap, and both its ends stand on banks above the water;
   - a square is a square because houses face it, and it holds the village's well or fountain when the plan has one;
   - a landmark, a creature or a person never wears a kit prop (a spring gate is no ladder, a goat no water skin);
   - smoke comes from a chimney or a fire, and a ring marks a goal only while that goal is live (both are the engine's: 99999-blueprint-world.js
     and the one-game rule of fixer F3).
   purposeFaults lists what fails; withPurpose mends the plan (drops a square no house faces, centres the well, takes away a ladder to nowhere).
   The engine holds the same rules for worlds saved before this (bpwPurposeless, bpwPlazas). */
import type { Blueprint } from "./blueprint";
import { evalScript, type WorldScript } from "./worldscript";

export interface PurposeFault { id: string; kind: string; why: string }
type Plaza = { x: number; z: number; r: number };
export const LADDERISH = /\b(ladder|ladders|stair|stairs|staircase|steps)\b/i;
const WELLISH = /\b(well|fountain|cistern)\b/i;
/* fixer F7: the kit's own landmarks (kl-N: "the great frosting keep gate", "the lollipop giant") are the place's landmarks made as themselves, not a kit prop worn by the wrong thing: the first-minute gate took all three of the candy kingdom's out */
export const ownKitMark = (p: { id: string; kind: string; family: string; note?: string }) => /^kl-\d+$/.test(p.id) && p.kind === "landmark";
const wordsOf = (p: { id: string; kind: string; family: string; note?: string; asset?: unknown }) => `${p.id} ${p.kind} ${p.family} ${p.note ?? ""} ${(p.asset as { prompt?: string } | undefined)?.prompt ?? ""}`.replace(/[-_]/g, " ");
const isHouse = (k: string) => /house|hall|tower|shrine|warehouse|stall|inn|shop|home|hut|cabin|temple|church|chapel|barn|smithy/i.test(k);

/** Where a ladder, stair or steps of this height at (x, z) would land: the highest walkable ground within 3 m that is 0.6 to 1.3 of its height up,
 * or null when there is none (it leads nowhere). */
export function landingOf(H: (x: number, z: number) => number, x: number, z: number, height: number): number | null {
  const base = H(x, z); let best: number | null = null;
  for (let r = 0.8; r <= 3; r += 0.55) for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r, h = H(px, pz) - base;
    if (h < height * 0.6 || h > height * 1.3) continue; const flat = Math.abs(H(px + 0.6, pz) - H(px - 0.6, pz)) < 0.7 && Math.abs(H(px, pz + 0.6) - H(px, pz - 0.6)) < 0.7; if (flat && (best == null || h > best)) best = h; }
  return best; }

const plazasOf = (bp: Blueprint): Plaza[] => ((bp.terrain as unknown as { surface?: { plazas?: Plaza[] } }).surface?.plazas ?? []);
const housesNear = (bp: Blueprint, q: Plaza) => bp.structures.filter((s) => isHouse(s.kind) && Math.hypot(s.x - q.x, s.z - q.z) < q.r + 16).length;
const levelOf = (bp: Blueprint) => { const w = (bp as unknown as { water?: { level?: number } | null }).water; return w && typeof w.level === "number" ? w.level : null; };

/** Options for the one purpose rule: toWater gives the distance from a point to the nearest water (used to judge a bridge with no script link). */
export interface PurposeOpts { toWater?: (x: number, z: number) => number }
type Any = { id: string; kind: string; x: number; z: number; size?: number; span?: number; family?: string; note?: string; name?: string };
const textAny = (t: Any) => `${t.kind ?? ""} ${t.family ?? ""} ${t.note ?? ""} ${t.name ?? ""} ${t.id ?? ""}`.toLowerCase().replace(/[-_]/g, " ");

export function purposeFaults(bp: Blueprint, s?: WorldScript | null, Hin?: (x: number, z: number) => number, opts: PurposeOpts = {}): PurposeFault[] {
  const out: PurposeFault[] = [], ev = s && !s.rooms?.length ? (() => { try { return evalScript(s); } catch { return null; } })() : null, H = Hin ?? (ev ? (x: number, z: number) => ev.height(x, z) : null);
  /* closer C2: the two checks the first-minute gate used to hold on its own are part of this one rule now.
     With no height to read, a ladder needs something standing high beside it; a bridge with no link of the script needs water under it. */
  const all = [...bp.structures, ...bp.props, ...(((bp as unknown as { landmarks?: Any[] }).landmarks) ?? [])] as unknown as Any[];
  if (!H) for (const t of all) { if (!/\bladder\b/.test(textAny(t))) continue; const top = all.some((q) => q !== t && !/\bladder\b/.test(textAny(q)) && Math.hypot(q.x - t.x, q.z - t.z) < 4 + (q.size ?? 4) * 0.5 && (q.size ?? 0) >= Math.min(t.size ?? 3, 6) * 0.7); if (!top) out.push({ id: t.id, kind: t.kind, why: "a ladder that leads nowhere" }); }
  if (opts.toWater) { const links = ((s?.links ?? []) as unknown as { a: [number, number]; b: [number, number] }[]);
    for (const t of all) { if (t.kind !== "bridge") continue; const onLink = links.some((l) => Math.hypot((l.a[0] + l.b[0]) / 2 - t.x, (l.a[1] + l.b[1]) / 2 - t.z) < Math.max(6, (t.span ?? 10) * 0.6)); if (!onLink && opts.toWater(t.x, t.z) > (t.span ?? 10) * 0.5) out.push({ id: t.id, kind: "bridge", why: "a bridge over nothing" }); } }
  for (const p of bp.props) { const w = wordsOf(p);
    if (/^kit-/.test(p.family) && /landmark|creature|character|animal|person/i.test(p.kind) && !ownKitMark(p)) out.push({ id: p.id, kind: p.kind, why: `a ${p.kind} wears the kit prop "${p.note ?? p.family}"` });
    if (H && LADDERISH.test(w)) { const size = (p.size ?? 1.6) * (p.s ?? 1); if (landingOf(H, p.x, p.z, size) == null) out.push({ id: p.id, kind: p.kind, why: `a ${size.toFixed(0)} m ladder that leads to no landing` }); } }
  for (const q of plazasOf(bp)) if (housesNear(bp, q) < 3) out.push({ id: `plaza@${q.x},${q.z}`, kind: "plaza", why: "a square no houses face" });
  const lv = levelOf(bp); if (H && lv != null) for (const b of bp.structures) { if (b.kind !== "bridge" || !b.span) continue; const c = Math.cos(b.yaw ?? 0) * b.span / 2, d = -Math.sin(b.yaw ?? 0) * b.span / 2;
    for (const [ex, ez] of [[b.x + c, b.z + d], [b.x - c, b.z - d]]) if (H(ex, ez) < lv + 0.5) { out.push({ id: b.id, kind: "bridge", why: `an end stands ${(lv - H(ex, ez)).toFixed(1)} m under the water's surface` }); break; } }
  return out; }

/** Mends the plan: a square no houses face is not paved, a kept square holds the plan's own well or fountain, a ladder to nowhere is taken away,
 * a landmark, creature or person that took a kit prop loses it (it stands as its own family, or as the engine's stand-in). */
export function withPurpose(bp: Blueprint, s?: WorldScript | null): Blueprint {
  const ev = s && !s.rooms?.length ? evalScript(s) : null, H = ev ? (x: number, z: number) => ev.height(x, z) : null, sf = (bp.terrain as unknown as { surface?: { plazas?: Plaza[] } }).surface;
  if (sf?.plazas?.length) { sf.plazas = sf.plazas.filter((q) => housesNear(bp, q) >= 3); if (!sf.plazas.length) delete sf.plazas; }
  const well = (bp.families ?? []).find((f) => WELLISH.test(`${f.id} ${f.name}`.replace(/[-_]/g, " ")));
  if (well && sf?.plazas?.length && !bp.props.some((p) => WELLISH.test(wordsOf(p)))) { const q = sf.plazas[0];
    bp.props.push({ id: `${well.id}-square`, kind: "prop", family: well.id, x: q.x, z: q.z, yaw: 0, size: Math.max(1.6, Math.min(3, well.size || 2)), asset: well.asset, provenance: "expansion", note: "the well in the square" } as Blueprint["props"][number]); }
  bp.props = bp.props.filter((p) => { if (/^kit-/.test(p.family) && /landmark|creature|character|animal|person/i.test(p.kind) && !ownKitMark(p)) return false; if (H && LADDERISH.test(wordsOf(p)) && landingOf(H, p.x, p.z, (p.size ?? 1.6) * (p.s ?? 1)) == null) return false; return true; });
  return bp; }
