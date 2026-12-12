/* Front K7: kit 7, the cozy farm (in the spirit of the gentle farming and village games; original content only: no names, characters,
 * crops, items or music from any of them). The kit lays into a planned world: a homestead on level ground near the start (a farmhouse, a
 * field of plots to till, a coop and barn, a small pond, a shipping box), a path to the start's own village, whose shop sells seeds and
 * upgrades, and three to five neighbours with routines, wants and lines that warm with friendship. The engine reads the plan
 * (engine/src/99991f-farm.js): till, plant, water, crops that grow through stages over real minutes (the first harvest under three), harvest,
 * sell, rare mutated crops to collect, chickens and a cow to feed and gather from, gifts, hearts, a request board, decoration on a grid round
 * the house saved per player, and a soft daily reset by the clock or by sleeping. No fail state, no forced night, earn-only. */
import type { Blueprint } from "@/lib/visual/blueprint";
import { scriptOf } from "@/lib/review/eyes";
import { fieldOf } from "@/lib/visual/solver";
import type { WorldScript as WS } from "@/lib/visual/worldscript";

export interface FarmPlot { id: string; x: number; z: number; open: boolean }
export interface FarmNeighbour { id: string; name: string; role: string; likes: string[]; home: [number, number]; /** POLISH-B: their own lines, from the world's voice (L1) */ lines?: string[]; voiced?: boolean }
export interface Farm {
  seed: number; house: { id: string; x: number; z: number; r: number }; barn: { id: string; x: number; z: number; r: number };
  bed: { x: number; z: number }; box: { x: number; z: number }; pond: { x: number; z: number; r: number };
  plots: FarmPlot[]; cell: number; shop: { id: string; name: string; x: number; z: number; r: number };
  path: [number, number][]; animals: { id: string; kind: "chicken" | "cow"; x: number; z: number }[];
  neighbours: FarmNeighbour[]; decor: { x: number; z: number; r: number; cell: number }; coin: number; dayLength: number;
}

export const FARM_WORDS = /\b(farm|farming|farmer|farmstead|homestead|harvest|harvesting|crops?|grow (?:magical |giant |my own )?\w+|gardening|plant(?:ing)? seeds?)\b|gård|odla|skörd|grönsak/i; /* C19: "cosy" alone is a mood, not a farm: a cosy house mystery picked the farm kit (turnips on the HUD) */
const NEIGHBOUR_NAMES = ["Wren Tallow", "Old Basil", "Pip Marrow", "Hazel Quint", "Tobin Reed", "Mara Fennick", "Ivo Bramble"];
const NEIGHBOUR_ROLES = ["baker", "fisher", "carpenter", "beekeeper", "weaver", "miller", "herbalist"];
const LIKES: Record<string, string[]> = { baker: ["pumpkin", "egg"], fisher: ["turnip", "milk"], carpenter: ["carrot", "egg"], beekeeper: ["glowberry", "milk"], weaver: ["glowberry", "carrot"], miller: ["turnip", "pumpkin"], herbalist: ["glowberry", "turnip"] };
const SHOP_NAMES = ["the seed and sundry shop", "the corner market", "the village store"];
const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };

/** Lays the farm into a planned world. Nothing already placed is moved: the homestead goes on clear level walkable ground 16 to 60 m from the
    start, the shop is the start village's building nearest its centre, the neighbours live in the village's own houses. */
export function planFarm(bp: Blueprint, words: string): Blueprint {
  const seed = hash(words), R = (k: number) => (((seed ^ Math.imul(k + 1, 2654435761)) >>> 0) % 100000) / 100000, sp = bp.spawn ?? { x: 0, z: 0, yaw: 0 };
  const T = bp.terrain as unknown as { format?: { script?: WS } }, s0 = T.format?.script ?? scriptOf(bp), F = s0 && !s0.rooms?.length && !(s0 as { void?: boolean }).void ? fieldOf(s0) : null;
  const structures = [...bp.structures], half = F ? F.half : (bp.size || 400) / 2;
  const busy = (): [number, number, number][] => [...structures.map((q) => [q.x, q.z, (q.size || 6) / 2 + 3] as [number, number, number]), ...bp.props.map((q) => [q.x, q.z, 1.5] as [number, number, number])];
  const ground = (x: number, z: number) => { if (!F) return Math.abs(x) < half - 10 && Math.abs(z) < half - 10; const q = F.at(x, z); return !!F.walk[q] && !F.wet[q] && !!F.level[q] && !F.way[q]; };
  const clear = (x: number, z: number, w: number, d: number, keep: [number, number, number][]) => {
    for (let gz = -d / 2; gz <= d / 2 + 0.01; gz += Math.min(3, d / 2)) for (let gx = -w / 2; gx <= w / 2 + 0.01; gx += Math.min(3, w / 2)) if (!ground(x + gx, z + gz)) return false;
    const rr = Math.hypot(w, d) / 2; return keep.every(([bx, bz, br]) => Math.hypot(bx - x, bz - z) > br + rr); };
  /* the homestead: a block of 30 x 26 m (house, field of 4 x 4 plots, barn, pond) on clear level ground, the nearer to the start the better */
  const cell = 2.6, W0 = 30, D0 = 26; let hx = sp.x + 22, hz = sp.z + 4, found = false;
  for (let t = 0; t < 900 && !found; t++) { const d = 16 + t * 0.06, a = R(t) * Math.PI * 2, x = Math.round(sp.x + Math.cos(a) * d), z = Math.round(sp.z + Math.sin(a) * d);
    if (Math.abs(x) > half - W0 || Math.abs(z) > half - D0) continue; if (Math.hypot(x - sp.x, z - sp.z) < 14) continue; if (clear(x, z, W0, D0, busy())) { hx = x; hz = z; found = true; } }
  const yaw = Math.atan2(sp.x - hx, sp.z - hz), fx = Math.sin(yaw), fz = Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
  const at = (u: number, v: number): [number, number] => [Math.round((hx + rx * u + fx * v) * 10) / 10, Math.round((hz + rz * u + fz * v) * 10) / 10];
  const base = structures.find((q) => q.kind === "house") ?? structures[0];
  const [houseX, houseZ] = at(-8, -6), [barnX, barnZ] = at(9, -7);
  if (base) { structures.push({ ...base, id: "farm-house", kind: "house", x: houseX, z: houseZ, yaw, size: 9, role: "farmhouse", note: "your farmhouse", provenance: "expansion" } as Blueprint["structures"][number]);
    structures.push({ ...base, id: "farm-barn", kind: "barn", x: barnX, z: barnZ, yaw, size: 8, role: "barn", note: "the barn and coop", provenance: "expansion" } as Blueprint["structures"][number]); }
  /* the field: 4 x 4 plots in front of the house, 6 open at first (more plots are an upgrade) */
  const plots: FarmPlot[] = []; for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const [x, z] = at(-6 + i * cell, 2 + j * cell); plots.push({ id: `plot-${j * 4 + i}`, x, z, open: j < 2 && i < 3 }); }
  const [bedX, bedZ] = at(-8, -6), [boxX, boxZ] = at(-3, -2), [pondX, pondZ] = at(9, 6);
  /* the village: the start's own settlement; its shop is the building nearest its centre (not ours, not a gate or bridge) */
  const village = structures.filter((q) => !String(q.id).startsWith("farm-") && !/gate|torii|shrine|tower|bridge|wall/.test(q.kind)).sort((a, b) => Math.hypot(a.x - sp.x, a.z - sp.z) - Math.hypot(b.x - sp.x, b.z - sp.z)).slice(0, 8);
  const vx = village.length ? village.reduce((s, q) => s + q.x, 0) / village.length : sp.x, vz = village.length ? village.reduce((s, q) => s + q.z, 0) / village.length : sp.z;
  const byCentre = [...village].sort((a, b) => Math.hypot(a.x - vx, a.z - vz) - Math.hypot(b.x - vx, b.z - vz));
  let shop: Farm["shop"]; const sq = byCentre[0], shopName = SHOP_NAMES[seed % SHOP_NAMES.length];
  if (sq) { const i = structures.indexOf(sq); structures[i] = { ...sq, role: "shop", note: shopName } as Blueprint["structures"][number]; shop = { id: sq.id, name: shopName, x: sq.x, z: sq.z, r: (sq.size || 8) / 2 }; }
  else { const [sx, sz] = at(-14, 14); shop = { id: "farm-shop", name: shopName, x: sx, z: sz, r: 4 }; if (base) structures.push({ ...base, id: "farm-shop", kind: "stall", x: sx, z: sz, yaw, size: 6, role: "shop", note: shopName, provenance: "expansion" } as Blueprint["structures"][number]); }
  /* the path from the farm gate to the shop, bending round water where the land allows */
  const [gx, gz] = at(0, 14), path: [number, number][] = []; const n = Math.max(3, Math.round(Math.hypot(shop.x - gx, shop.z - gz) / 10));
  for (let j = 0; j <= n; j++) { const t = j / n; let x = gx + (shop.x - gx) * t, z = gz + (shop.z - gz) * t; if (F && F.wet[F.at(x, z)]) { const dx = shop.x - gx, dz = shop.z - gz, L = Math.hypot(dx, dz) || 1; for (const off of [6, -6, 12, -12]) { const ax = x - (dz / L) * off, az = z + (dx / L) * off; if (!F.wet[F.at(ax, az)]) { x = ax; z = az; break; } } } path.push([Math.round(x), Math.round(z)]); }
  const paths = [...(bp.paths || []), { id: "farm-path", points: path as unknown as Blueprint["paths"][number]["points"], width: 2.4, provenance: "expansion" as const, kind: "lane" as const }];
  /* animals: three chickens by the barn, a cow in front of it */
  const animals: Farm["animals"] = [0, 1, 2].map((i) => { const [x, z] = at(6 + i * 1.6, -2.5 - (i % 2)); return { id: `hen-${i}`, kind: "chicken" as const, x, z }; }); { const [x, z] = at(12, -2); animals.push({ id: "cow-0", kind: "cow", x, z }); }
  /* neighbours: three to five, living in the village's houses, with a routine home, shop, farm gate */
  /* POLISH-B: the world's own people (L1's voice, written by the model when it answered) are the first neighbours, with their names, roles
     and lines; the quest giver keeps its own part. Invented neighbours fill the rest, with the kit's lines. */
  const L0 = (bp.life ?? {}) as NonNullable<Blueprint["life"]>;
  const voiced = (L0.npcs || []).filter((p) => !String(p.id).startsWith("farm-n") && Array.isArray(p.lines) && p.lines.length > 0 && !p.gives && !(p.stages && p.stages.length)).slice(0, 5);
  const count = Math.max(3 + (seed % 3), voiced.length), homes = byCentre.slice(1).concat(byCentre.slice(0, 1)), neighbours: FarmNeighbour[] = [];
  const likesOf = (role: string, k: number) => { const r = String(role || "").toLowerCase(), key = Object.keys(LIKES).find((q) => r.includes(q)); return LIKES[key ?? NEIGHBOUR_ROLES[(seed + k * 3) % NEIGHBOUR_ROLES.length]] || ["turnip"]; };
  for (let k = 0; k < count; k++) { const h = homes[k % Math.max(1, homes.length)], v = voiced[k], name = v ? v.name : NEIGHBOUR_NAMES[(seed + k) % NEIGHBOUR_NAMES.length], role = v ? v.role : NEIGHBOUR_ROLES[(seed + k * 3) % NEIGHBOUR_ROLES.length];
    const home: [number, number] = h ? [Math.round(h.x + (h.size || 8) / 2 + 1.5), Math.round(h.z)] : [Math.round(vx + 6 + k * 3), Math.round(vz)]; neighbours.push({ id: v ? v.id : `farm-n${k}`, name, role, likes: v ? likesOf(role, k) : LIKES[role] || ["turnip"], home, ...(v ? { lines: v.lines.slice(0, 6), voiced: true } : {}) }); }
  const taken = new Set(voiced.map((p) => p.id)), own = new Map((L0.npcs || []).map((p) => [p.id, p] as const));
  const npcs = [...(L0.npcs || []).filter((p) => !String(p.id).startsWith("farm-n") && !taken.has(p.id)), ...neighbours.map((nb, k) => ({ ...(nb.voiced ? own.get(nb.id) : {}), id: nb.id, name: nb.name, role: nb.role, x: nb.home[0], z: nb.home[1], yaw: 0,
    lines: nb.voiced && nb.lines ? nb.lines : [`I'm ${nb.name.split(" ")[0]}, the ${nb.role}. New on the old farm, are you?`, `If you ever grow ${nb.likes[0]}s, I'd trade a smile for one.`, "The shop restocks every morning."],
    greet: (nb.voiced && own.get(nb.id)?.greet) || `Morning, neighbour.`, want: (nb.voiced && own.get(nb.id)?.want) || `${nb.likes[0]}s from your field`, wander: 2,
    routine: [nb.home, [Math.round(shop.x + 3 + k), Math.round(shop.z + 2)], [Math.round(gx + k * 1.5), Math.round(gz + 2)]] as [number, number][] }))];
  const farm: Farm = { seed, house: { id: "farm-house", x: houseX, z: houseZ, r: 4.5 }, barn: { id: "farm-barn", x: barnX, z: barnZ, r: 4 }, bed: { x: bedX, z: bedZ }, box: { x: boxX, z: boxZ },
    pond: { x: pondX, z: pondZ, r: 3.2 }, plots, cell, shop, path, animals, neighbours, decor: { x: houseX, z: houseZ, r: 13, cell: 1 }, coin: 20, dayLength: 600 };
  return { ...bp, structures, paths, life: { ...L0, npcs }, kit: "farm", farm } as Blueprint;
}

export const FARM = { id: "farm" as const, n: 7, name: "Cozy farm", needs: ["tillable plots", "crops that grow in real minutes", "shop and upgrades", "animals to feed", "neighbours with hearts and requests", "decoration saved per player", "a soft daily reset"], space: "open" as const,
  controller: { profile: "adventurer", farm: true }, hud: ["coin", "seed in hand", "day", "requests"],
  feel: [{ id: "first-harvest", says: "plant to first harvest under 3 minutes", test: "tests/k7-cores.test.ts" }, { id: "upgrade", says: "a scripted player earns the first upgrade in under 10 minutes", test: "tests/k7-world.test.ts" }, { id: "no-fail", says: "no fail state: crops never die, coin never goes below zero", test: "tests/k7-cores.test.ts" }, { id: "decor", says: "decoration persists over reload", test: "tests/k7-world.test.ts" }],
  words: FARM_WORDS, apply: (bp: Blueprint, words: string) => planFarm(bp, words) };
