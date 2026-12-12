/* Front K6: kit 6, the western open world (in the spirit of the great frontier games; original content only: no names, characters, places
 * or music from any of them). The kit lays into a planned world: a main town whose buildings play the frontier's roles (saloon, general
 * store, sheriff, stable, church), homesteads and camps out on the land, roads between them, herds to hunt, your horse by the stable, mesas
 * when the words ask for red rock, and the plan the engine reads (engine/src/99992a-western.js): the horse's bond and gaits, encounters along
 * the roads every two to three minutes, hunting with tracks and pelts, Steady Eye, honour, camps. */
import type { Blueprint } from "@/lib/visual/blueprint";
import { scriptOf } from "@/lib/review/eyes";
import { fieldOf } from "@/lib/visual/solver";
import type { WorldScript as WS } from "@/lib/visual/worldscript";

export type TownRole = "saloon" | "store" | "sheriff" | "stable" | "church";
export interface WestBuilding { role: TownRole; id: string; name: string; x: number; z: number; r: number }
export interface Western {
  seed: number; town: WestBuilding[]; homesteads: { id: string; name: string; x: number; z: number }[]; camps: { id: string; name: string; x: number; z: number }[];
  roads: { id: string; pts: [number, number][] }[]; herds: { kind: "deer" | "rabbit" | "boar"; n: number; x: number; z: number }[];
  horse: { id: string; x: number; z: number; name: string }; mesas: { x: number; z: number; r: number; h: number }[]; encounter: [number, number]; coin: number;
}
const ROLES: TownRole[] = ["saloon", "store", "sheriff", "stable", "church"];
const ROLE_NAMES: Record<TownRole, string[]> = { saloon: ["the Dry Gulch saloon", "the Copper Spur saloon", "the Long Mile saloon"], store: ["the general store", "the trading post"], sheriff: ["the sheriff's office"], stable: ["the livery stable", "the stables"], church: ["the white chapel", "the frontier church"] };
const HOME_NAMES = ["the Hollis homestead", "the Brannock place", "the Vale ranch", "the Corrigan farm", "the Sutter claim"];
const HORSE_NAMES = ["Juniper", "Sorrel", "Dusty", "Pike", "Marigold", "Tumble"];
export const WEST_WORDS = /\b(wild west|western|frontier|cowboys?|cowgirls?|outlaws?|gunslingers?|ranchers?|old west)\b|vilda västern|västern|cowboy|nybyggar/i;
const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };

/** Lays the western plan into a planned world. Nothing already placed is moved: roles go to the town's own buildings (nearest the town's
    centre), and what the town lacks is added on clear level ground; homesteads, camps, herds and mesas go on walkable land away from the town. */
export function planWestern(bp: Blueprint, words: string): Blueprint {
  const seed = hash(words), R = (k: number) => (((seed ^ Math.imul(k + 1, 2654435761)) >>> 0) % 100000) / 100000, sp = bp.spawn ?? { x: 0, z: 0, yaw: 0 };
  const T = bp.terrain as unknown as { format?: { script?: WS } }, s0 = T.format?.script ?? scriptOf(bp), F = s0 && !s0.rooms?.length ? fieldOf(s0) : null;
  const structures = [...bp.structures], half = F ? F.half : (bp.size || 400) / 2;
  const free = (x: number, z: number, r: number, keep: [number, number, number][]) => { if (F) { for (let a = 0; a < 8; a++) for (const rr of [0, r * 0.6, r]) { const q = F.at(x + Math.cos(a * 0.785) * rr, z + Math.sin(a * 0.785) * rr); if (!F.walk[q] || F.wet[q]) return false; } } return Math.abs(x) < half - 15 && Math.abs(z) < half - 15 && !keep.some(([bx, bz, br]) => Math.hypot(bx - x, bz - z) < br + r); };
  const busy = (): [number, number, number][] => structures.map((q) => [q.x, q.z, (q.size || 6) / 2 + 3] as [number, number, number]);
  /* the town: its centre is the middle of the buildings nearest the start (the start's own settlement), or the start */
  const near = structures.filter((q) => q.kind !== "bridge").sort((a, b) => Math.hypot(a.x - sp.x, a.z - sp.z) - Math.hypot(b.x - sp.x, b.z - sp.z)).slice(0, 8);
  const cx = near.length ? near.reduce((s, q) => s + q.x, 0) / near.length : sp.x, cz = near.length ? near.reduce((s, q) => s + q.z, 0) / near.length : sp.z;
  const byCentre = structures.map((q, i) => ({ q, i })).filter(({ q }) => q.kind !== "bridge" && !/gate|torii|shrine|tower|bridge/.test(q.kind)).sort((a, b) => Math.hypot(a.q.x - cx, a.q.z - cz) - Math.hypot(b.q.x - cx, b.q.z - cz));
  const town: WestBuilding[] = [];
  ROLES.forEach((role, k) => { const names = ROLE_NAMES[role], name = names[Math.floor(R(k) * names.length)], got = byCentre[k];
    if (got) { structures[got.i] = { ...got.q, role, note: name } as Blueprint["structures"][number]; town.push({ role, id: got.q.id, name, x: got.q.x, z: got.q.z, r: (got.q.size || 8) / 2 }); return; }
    const base = structures[0]; for (let t = 0; t < 80; t++) { const a = R(k * 31 + t) * Math.PI * 2, d = 14 + t * 0.6, x = Math.round(cx + Math.cos(a) * d), z = Math.round(cz + Math.sin(a) * d); if (!free(x, z, 6, busy())) continue;
      const id = `west-${role}`; if (base) structures.push({ ...base, id, kind: "house", x, z, yaw: Math.atan2(cx - x, cz - z), size: 10, role, note: name, provenance: "expansion" } as Blueprint["structures"][number]); town.push({ role, id, name, x, z, r: 5 }); break; } });
  /* homesteads and camps out on the land, at least 70 m from the town */
  const far = (k0: number, n: number, rmin: number, rmax: number, r: number) => { const out: { x: number; z: number }[] = []; for (let t = 0; t < 400 && out.length < n; t++) { const a = R(k0 + t * 7) * Math.PI * 2, d = rmin + R(k0 + t * 13) * (rmax - rmin), x = Math.round(cx + Math.cos(a) * d), z = Math.round(cz + Math.sin(a) * d); if (!free(x, z, r, [...busy(), ...out.map((p) => [p.x, p.z, 30] as [number, number, number])])) continue; out.push({ x, z }); } return out; };
  const span = Math.max(90, half * 0.85), homes = far(100, 3, 70, span, 7).map((p, i) => ({ id: `west-home-${i}`, name: HOME_NAMES[(seed + i) % HOME_NAMES.length], ...p }));
  const base = structures[0]; if (base) for (const h of homes) structures.push({ ...base, id: h.id, kind: "house", x: h.x, z: h.z, yaw: Math.atan2(cx - h.x, cz - h.z), size: 9, role: "farm", note: h.name, provenance: "expansion" } as Blueprint["structures"][number]);
  /* roads: from the town to each homestead, kept on walkable ground where the land allows (a road bends round water) */
  const roads = homes.map((h, i) => { const pts: [number, number][] = []; const n = Math.max(4, Math.round(Math.hypot(h.x - cx, h.z - cz) / 18)); for (let j = 0; j <= n; j++) { const t = j / n; let x = cx + (h.x - cx) * t, z = cz + (h.z - cz) * t; if (F && F.wet[F.at(x, z)]) { const nx = -(h.z - cz), nz = h.x - cx, L = Math.hypot(nx, nz) || 1; for (const off of [8, -8, 16, -16, 24, -24]) { const px = x + (nx / L) * off, pz = z + (nz / L) * off; if (!F.wet[F.at(px, pz)]) { x = px; z = pz; break; } } } pts.push([Math.round(x), Math.round(z)]); } return { id: `west-road-${i}`, pts }; });
  const camps = roads.slice(0, 2).map((r, i) => { const m = r.pts[Math.floor(r.pts.length / 2)], side = i % 2 ? 9 : -9; return { id: `west-camp-${i}`, name: i ? "a drovers' camp" : "a quiet camp by the road", x: m[0] + side, z: m[1] + side }; });
  const paths = [...(bp.paths || []), ...roads.map((r) => ({ id: r.id, points: r.pts as unknown as Blueprint["paths"][number]["points"], width: 4, provenance: "expansion" as const, kind: "lane" as const }))];
  /* herds to hunt: deer in the open, rabbits near the town's edge, boars further out */
  const kinds: Western["herds"][number]["kind"][] = ["deer", "rabbit", "boar", "deer"], herds = far(500, 4, 45, span, 6).map((p, i) => ({ kind: kinds[i], n: kinds[i] === "rabbit" ? 4 : kinds[i] === "boar" ? 2 : 3, ...p }));
  /* the horse by the stable */
  const stable = town.find((b) => b.role === "stable") ?? { x: sp.x + 4, z: sp.z + 4, r: 4 }; let hx = sp.x + 3, hz = sp.z + 2;
  for (let t = 0; t < 48; t++) { const a = (t % 16) * (Math.PI / 8), d = stable.r + 2.5 + Math.floor(t / 16) * 2, x = stable.x + Math.cos(a) * d, z = stable.z + Math.sin(a) * d; if (free(x, z, 1.4, busy().map(([bx, bz, br]) => [bx, bz, br - 2.5] as [number, number, number]))) { hx = x; hz = z; break; } } /* beside the stable: the first clear spot round it */
  const horse = { id: "west-horse", x: Math.round(hx), z: Math.round(hz), name: HORSE_NAMES[seed % HORSE_NAMES.length] };
  const L0 = (bp.life ?? {}) as NonNullable<Blueprint["life"]>, rides = [...(L0.rides || []).filter((r) => r.id !== horse.id), { id: horse.id, kind: "horse" as const, x: horse.x, z: horse.z, yaw: 0, color: "#7a4a2a" }];
  /* mesas when the words ask for red rock, desert or canyon country: steep tables far from the town (the script's "plateau") */
  const mesas: Western["mesas"] = []; if (/mesa|butte|red rock|red mesas|desert|canyon|öken|kanjon|platå/i.test(words) && s0 && !(s0 as { void?: boolean }).void) {
    for (const p of far(900, 4, 90, half * 0.95, 22)) mesas.push({ x: p.x, z: p.z, r: 14 + Math.round(R(p.x) * 10), h: 14 + Math.round(R(p.z) * 12) });
    if (mesas.length) { const s = JSON.parse(JSON.stringify(s0)) as WS; for (const m of mesas) (s.ops as unknown as Record<string, unknown>[]).push({ op: "plateau", x: m.x, z: m.z, r: m.r, h: m.h, edge: 2.5 }); T.format = { ...T.format, script: s }; } }
  const western: Western = { seed, town, homesteads: homes, camps, roads, herds, horse, mesas, encounter: [120, 180], coin: 10 };
  return { ...bp, terrain: { ...bp.terrain }, structures, paths, life: { ...L0, rides }, kit: "western", western } as Blueprint;
}

export const WESTERN = { id: "western" as const, n: 6, name: "Western open world", needs: ["horse bond and gaits", "road encounters", "hunting with tracks and pelts", "Steady Eye", "honour", "camps"], space: "open" as const,
  controller: { profile: "adventurer", ride: "horse" }, hud: ["honour", "coin", "bond and stamina", "Steady Eye"],
  feel: [{ id: "gait", says: "the horse's gait matches its speed and the hooves do not slide", test: "tests/k6-cores.test.ts" }, { id: "encounter", says: "an encounter at most every 2 to 3 minutes of road riding", test: "tests/k6-cores.test.ts" }, { id: "game", says: "animals flee when approached fast and graze when not", test: "tests/k6-world.test.ts" }, { id: "eye", says: "Steady Eye marks up to 6 targets", test: "tests/k6-world.test.ts" }],
  words: WEST_WORDS, apply: (bp: Blueprint, words: string) => planWestern(bp, words) };
