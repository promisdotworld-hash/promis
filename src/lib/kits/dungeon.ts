/* Front K11: kit 11, the dungeon RPG / MMO-lite (docs/loop/market.md section 6).
 *
 * A quest hub at the world's start (an inn, a trainer, a vendor, a quest board and three to five quest givers who speak in L1's voice
 * shape) and a dungeon entrance out on the land; the dungeon itself is an interior laid apart from the land: rooms joined by corridors,
 * packs of foes in the rooms, two lesser bosses and a final boss whose fight changes at 66 and 33 percent with a new telegraphed attack.
 * The party is four: a tank, a healer and two damage dealers; the player picks a role and bots take the others (humans replace bots in a
 * shared world). Hotbar combat, threat, levels to 10 with talents, loot by rarity, a vendor and quests (kill, collect, talk, escort) are
 * the engine's (engine/src/99990d-dungeon.js: pkDunSim headless, pkDunWorld in a world, pkDunNet through the session).
 * Original content only: references are for feel, never for names, classes, races, places, items or music. */
import type { Blueprint } from "@/lib/visual/blueprint";
import type { Kit } from "./index";
import type { WorldScript as WS } from "@/lib/visual/worldscript";
import { scriptOf } from "@/lib/review/eyes";
import { fieldOf } from "@/lib/visual/solver";

export type DunTheme = "dwarven" | "cursed" | "crypt" | "frost" | "ember" | "halls";
export type DunRole = "tank" | "healer" | "melee" | "ranged";
export interface DunRoom { id: string; x: number; z: number; w: number; d: number; kind: "start" | "trash" | "side" | "mini" | "boss" }
export interface DunCorridor { a: string; b: string; pts: [number, number][]; w: number }
export interface DunMob { id: string; kind: string; name: string; room: string; x: number; z: number; elite?: boolean }
export interface DunBoss { id: string; name: string; room: string; x: number; z: number; final: boolean; hp: number }
export interface DunGiver { id: string; name: string; role: string; x: number; z: number; quest: string }
export interface DunQuest { id: string; verb: "kill" | "collect" | "talk" | "escort"; title: string; giver: string; target: string; n: number; spots?: { room: string; x: number; z: number }[]; reward: { xp: number; gold: number; gear: boolean } }
export interface DunHubPlace { role: "inn" | "trainer" | "vendor" | "board"; id: string; name: string; x: number; z: number }
export interface DunBox { x: number; z: number; w: number; d: number }
export interface Dungeon {
  theme: DunTheme; seed: number; name: string; difficulty: "easy" | "normal" | "hard"; role: DunRole;
  hub: { cx: number; cz: number; places: DunHubPlace[]; givers: DunGiver[] };
  entrance: { x: number; z: number; name: string };
  origin: { x: number; y: number; z: number };
  rooms: DunRoom[]; corridors: DunCorridor[]; path: string[]; mobs: DunMob[]; bosses: DunBoss[]; quests: DunQuest[];
  /** the walkable floor (rooms and corridor segments) and the walls round it, local to the origin */ floors: DunBox[]; walls: DunBox[];
  look: { floor: string; wall: string; accent: string; mob: string };
}

const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
const rnd = (seed: number, salt: number) => (k: number) => { let h = (Math.imul((seed >>> 0) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul((k + salt) | 0, 0xc2b2ae35)) >>> 0; h = Math.imul(h ^ (h >>> 16), 0x7feb352d); h = Math.imul(h ^ (h >>> 15), 0x846ca68b); h ^= h >>> 16; return (h >>> 0) / 4294967296; };

const THEMES: Record<DunTheme, { re: RegExp; name: string; entrance: string; mobs: [string, string, string]; minis: [string, string]; boss: string; relic: string; captive: string; look: Dungeon["look"] }> = {
  dwarven: { re: /\b(dwar(?:f|ves|ven)|mines?|forge|deep halls?|mountain hall)\b|dvärg|gruva|smedja/, name: "the Sunken Forgehold", entrance: "the forgehold gate", mobs: ["rust golem", "tunnel lurker", "ember sprite"], minis: ["Overseer Grimbolt", "the Slag Hound"], boss: "Thane Korrumar the Hollow", relic: "a runed ingot", captive: "Brannoc the miner", look: { floor: "#5a5048", wall: "#3d3530", accent: "#e0903a", mob: "#a86a3a" } },
  cursed: { re: /\b(cursed|haunted|blighted|witch|hex|bog)\b|förbannad|hemsökt/, name: "the Withering Barrow", entrance: "the barrow mouth", mobs: ["thorn wight", "bog crawler", "hex wisp"], minis: ["Mother Nettle", "the Rootbound Knight"], boss: "the Pale Warden of Briars", relic: "a blessed seed", captive: "Ilsa the herbalist", look: { floor: "#3e4436", wall: "#2a2f25", accent: "#9fd86a", mob: "#6a7a4a" } },
  crypt: { re: /\b(crypt|tomb|undead|skeletons?|necro\w*|catacombs?)\b|krypta|grav|odöd/, name: "the Silent Ossuary", entrance: "the ossuary stair", mobs: ["bone sentry", "grave hound", "lantern shade"], minis: ["Keeper Morrow", "the Twin Reliquaries"], boss: "the Bell-King Asphodel", relic: "a silver bell", captive: "Brother Aldric", look: { floor: "#4a4850", wall: "#2e2c34", accent: "#b8a8ff", mob: "#b8b0a0" } },
  frost: { re: /\b(frost|ice|frozen|glacier|snow|winter)\b|frost|is\b|frusen|snö|vinter/, name: "the Rimefast Vaults", entrance: "the frozen door", mobs: ["rime stalker", "ice mite", "frost wraith"], minis: ["Howling Skaldra", "the Glacial Warden"], boss: "Queen Ysolde of the Long Night", relic: "a frost shard", captive: "Tove the guide", look: { floor: "#9fb2c4", wall: "#6f8498", accent: "#bfe8ff", mob: "#dfe8f0" } },
  ember: { re: /\b(volcan\w*|lava|fire|flame|molten|ember|magma)\b|vulkan|lava|eld/, name: "the Cinderdeep", entrance: "the smoking vent", mobs: ["magma imp", "ash beetle", "flame hound"], minis: ["Kiln-Lord Vazrek", "the Molten Twins"], boss: "Pyrrhax the Unquenched", relic: "an obsidian heart", captive: "Hela the smith", look: { floor: "#4a3430", wall: "#2e1e1a", accent: "#ff6a2a", mob: "#c8502a" } },
  halls: { re: /$^/, name: "the Old Deeps", entrance: "the old stair", mobs: ["cave brute", "skulking thief", "stone wisp"], minis: ["Captain Harrow", "the Gloom Beast"], boss: "Lord Vessith the Unseen", relic: "a sealed letter", captive: "Pell the scout", look: { floor: "#55504a", wall: "#38342f", accent: "#ffd08a", mob: "#8a7a6a" } },
};
const HUB_NAMES: Record<DunHubPlace["role"], string[]> = { inn: ["the Lantern & Pick", "the Weary Boar", "the Last Hearth"], trainer: ["the training yard", "the old drillmaster's yard"], vendor: ["the outfitter", "the trader's stall"], board: ["the quest board", "the notice post"] };
const GIVER_NAMES = ["Marta Quell", "Oren Ashby", "Sige the Lamplighter", "Dagny Fell", "Corwin Hale", "Yrsa Tallow", "Benedek Rook"];
const GIVER_ROLES = ["the innkeeper", "a worried captain", "the lamplighter", "a scholar", "the ranger", "the reeve", "a pilgrim"];

/** The dungeon's theme, from the words. */
export function dunTheme(words: string): DunTheme { const w = words.toLowerCase(); for (const k of ["dwarven", "crypt", "frost", "ember", "cursed"] as DunTheme[]) if (THEMES[k].re.test(w)) return k; return "halls"; }
/** The role the player asks to play (by the words), else damage. */
export function dunRole(words: string): DunRole { const w = words.toLowerCase();
  if (/\b(i(?:'m| am| play| want to (?:be|play)) (?:the |a )?(?:tank|protector|shield))\b|jag (?:är|spelar) tank/.test(w)) return "tank";
  if (/\b(i(?:'m| am| play| want to (?:be|play)) (?:the |a )?(?:healer|medic|priest))\b|jag (?:är|spelar) helare/.test(w)) return "healer";
  if (/\b(i(?:'m| am| play) (?:the |a )?(?:mage|caster|archer|ranged))\b/.test(w)) return "ranged"; return "melee"; }
export const dunDifficulty = (words: string): Dungeon["difficulty"] => /\b(easy|relaxed|chill|gentle|story)\b|lätt|enkel/i.test(words) ? "easy" : /\b(hard|heroic|brutal|mythic|nightmare)\b|svår|brutal/i.test(words) ? "hard" : "normal";

/** The dungeon's interior, apart from the land: a start room, a main path of rooms (trash, a lesser boss, more trash, the second lesser
    boss, trash, the final boss) joined by corridors, and side rooms off the path. Coordinates are local to the dungeon's origin. */
export function makeInterior(seed: number, theme: DunTheme): Pick<Dungeon, "rooms" | "corridors" | "path" | "mobs" | "bosses" | "floors" | "walls"> {
  const R = rnd(seed, 311), T = THEMES[theme], kinds: DunRoom["kind"][] = ["start", "trash", "trash", "mini", "trash", "trash", "mini", "trash", "boss"];
  const rooms: DunRoom[] = [], corridors: DunCorridor[] = []; let z = 0, x = 0;
  kinds.forEach((kind, i) => { const big = kind === "boss" ? 30 : kind === "mini" ? 22 : kind === "start" ? 14 : 16 + Math.round(R(i) * 4), w = big, d = big;
    if (i) { z += (rooms[i - 1].d / 2) + 12 + d / 2; x = Math.round((R(i + 40) - 0.5) * 24); }
    rooms.push({ id: `r${i}`, x, z, w, d, kind }); });
  const path = rooms.map((r) => r.id);
  /* side rooms: off two trash rooms, to the left or right, joined by a short corridor */
  const sides: DunRoom[] = []; [2, 5].forEach((ri, k) => { const b = rooms[ri], s = R(ri + 77) < 0.5 ? -1 : 1, w = 14; sides.push({ id: `s${k}`, x: b.x + s * (b.w / 2 + 12 + w / 2), z: b.z, w, d: w, kind: "side" }); });
  const link = (a: DunRoom, b: DunRoom) => { const pts: [number, number][] = Math.abs(a.x - b.x) < 1 || Math.abs(a.z - b.z) < 1 ? [[a.x, a.z], [b.x, b.z]] : [[a.x, a.z], [a.x, (a.z + b.z) / 2], [b.x, (a.z + b.z) / 2], [b.x, b.z]]; corridors.push({ a: a.id, b: b.id, pts, w: 5 }); };
  for (let i = 1; i < rooms.length; i++) link(rooms[i - 1], rooms[i]);
  sides.forEach((s, k) => link(rooms[[2, 5][k]], s));
  rooms.push(...sides);
  /* packs: three or four foes in each trash room, two in each side room; kinds by the theme */
  const mobs: DunMob[] = []; let n = 0;
  for (const r of rooms) { if (r.kind !== "trash" && r.kind !== "side") continue; const cnt = r.kind === "side" ? 2 : 3 + (R(n + 9) < 0.5 ? 1 : 0);
    for (let j = 0; j < cnt; j++) { const kk = Math.floor(R(n * 3 + j) * 3), a = (j / cnt) * Math.PI * 2 + R(n) * 0.8; mobs.push({ id: `m${n}-${j}`, kind: ["brute", "skulker", "caster"][kk], name: T.mobs[kk], room: r.id, x: Math.round((r.x + Math.cos(a) * r.w * 0.22) * 10) / 10, z: Math.round((r.z + Math.sin(a) * r.d * 0.22) * 10) / 10, elite: j === 0 && r.kind === "trash" }); }
    n++; }
  const minis = rooms.filter((r) => r.kind === "mini"), last = rooms.find((r) => r.kind === "boss")!;
  const bosses: DunBoss[] = [...minis.map((r, k) => ({ id: `mini${k}`, name: T.minis[k], room: r.id, x: r.x, z: r.z + r.d * 0.15, final: false, hp: 3200 + k * 600 })), { id: "boss", name: T.boss, room: last.id, x: last.x, z: last.z + last.d * 0.18, final: true, hp: 11000 }];
  const { floors, walls } = dunShell(rooms, corridors);
  return { rooms, corridors, path, mobs, bosses, floors, walls };
}

/** The floor (each room and each corridor segment as a box) and the walls round it: the floor is laid on a 1 m grid, every cell next to the
    floor that is not floor is wall, and the wall cells are joined into boxes row by row. So the walls follow any shape of rooms and
    corridors and never stand in a doorway. */
export function dunShell(rooms: DunRoom[], corridors: DunCorridor[]): { floors: DunBox[]; walls: DunBox[] } {
  const floors: DunBox[] = rooms.map((r) => ({ x: r.x, z: r.z, w: r.w, d: r.d }));
  for (const c of corridors) for (let i = 1; i < c.pts.length; i++) { const [ax, az] = c.pts[i - 1], [bx, bz] = c.pts[i]; floors.push({ x: (ax + bx) / 2, z: (az + bz) / 2, w: Math.abs(bx - ax) + c.w, d: Math.abs(bz - az) + c.w }); }
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const f of floors) { x0 = Math.min(x0, f.x - f.w / 2); x1 = Math.max(x1, f.x + f.w / 2); z0 = Math.min(z0, f.z - f.d / 2); z1 = Math.max(z1, f.z + f.d / 2); }
  x0 = Math.floor(x0) - 2; z0 = Math.floor(z0) - 2; const nx = Math.ceil(x1 - x0) + 4, nz = Math.ceil(z1 - z0) + 4, g = new Uint8Array(nx * nz);
  for (const f of floors) { const i0 = Math.max(0, Math.floor(f.x - f.w / 2 - x0)), i1 = Math.min(nx - 1, Math.ceil(f.x + f.w / 2 - x0) - 1), j0 = Math.max(0, Math.floor(f.z - f.d / 2 - z0)), j1 = Math.min(nz - 1, Math.ceil(f.z + f.d / 2 - z0) - 1); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) g[j * nx + i] = 1; }
  const wall = new Uint8Array(nx * nz); for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { if (g[j * nx + i]) continue; let n = false; for (let dj = -1; dj <= 1 && !n; dj++) for (let di = -1; di <= 1; di++) { const a = i + di, b = j + dj; if (a >= 0 && b >= 0 && a < nx && b < nz && g[b * nx + a]) { n = true; break; } } if (n) wall[j * nx + i] = 1; }
  const walls: DunBox[] = []; for (let j = 0; j < nz; j++) { let i = 0; while (i < nx) { if (!wall[j * nx + i]) { i++; continue; } let k = i; while (k < nx && wall[j * nx + k]) k++; walls.push({ x: x0 + (i + k) / 2, z: z0 + j + 0.5, w: k - i, d: 1 }); i = k; } }
  return { floors, walls };
}
/** Whether a point (local) is on the dungeon's floor. */
export const onFloor = (D: Pick<Dungeon, "floors">, x: number, z: number) => D.floors.some((f) => Math.abs(x - f.x) <= f.w / 2 && Math.abs(z - f.z) <= f.d / 2);

/** Lays the hub, the entrance and the dungeon for the words around the world's start. Nothing already placed is moved: hub roles go to the
    start settlement's own buildings (nearest its centre) and what it lacks is added on clear walkable ground; the givers stand by the hub
    centre with their lines; the entrance is 28 to 60 m out on walkable ground; the world's own foes are taken out (the dungeon is the fight). */
export function makeDungeon(bp: Blueprint, words: string, seed = hash(words)): { dungeon: Dungeon; bp: Blueprint } {
  const theme = dunTheme(words), T = THEMES[theme], R = rnd(seed, 17), sp = bp.spawn ?? { x: 0, z: 0, yaw: 0 };
  const Tf = bp.terrain as unknown as { format?: { script?: WS } }, s0 = Tf.format?.script ?? scriptOf(bp), F = s0 && !s0.rooms?.length ? fieldOf(s0) : null;
  const half = F ? F.half : (bp.size || 300) / 2, structures = [...(bp.structures || [])];
  const walk = (x: number, z: number) => { if (Math.abs(x) > half - 6 || Math.abs(z) > half - 6) return false; if (!F) return true; const q = F.at(x, z); return !!F.walk[q] && !F.wet[q]; };
  const busy = (): [number, number, number][] => structures.map((q) => [q.x, q.z, (q.size || 6) / 2 + 2] as [number, number, number]);
  const free = (x: number, z: number, r: number, keep: [number, number, number][]) => { for (let a = 0; a < 8; a++) for (const rr of [0, r * 0.6, r]) if (!walk(x + Math.cos(a * 0.785) * rr, z + Math.sin(a * 0.785) * rr)) return false; return !keep.some(([bx, bz, br]) => Math.hypot(bx - x, bz - z) < br + r); };
  const near = structures.filter((q) => q.kind !== "bridge").sort((a, b) => Math.hypot(a.x - sp.x, a.z - sp.z) - Math.hypot(b.x - sp.x, b.z - sp.z)).slice(0, 8);
  const cx = near.length ? near.reduce((s, q) => s + q.x, 0) / near.length : sp.x, cz = near.length ? near.reduce((s, q) => s + q.z, 0) / near.length : sp.z;
  const byCentre = structures.map((q, i) => ({ q, i })).filter(({ q }) => q.kind !== "bridge" && !/gate|torii|shrine|tower|bridge/.test(q.kind)).sort((a, b) => Math.hypot(a.q.x - cx, a.q.z - cz) - Math.hypot(b.q.x - cx, b.q.z - cz));
  const places: DunHubPlace[] = [], taken: [number, number, number][] = [];
  (["inn", "trainer", "vendor"] as const).forEach((role, k) => { const names = HUB_NAMES[role], name = names[Math.floor(R(k) * names.length)], got = byCentre[k];
    if (got) { structures[got.i] = { ...got.q, role, note: name } as Blueprint["structures"][number]; places.push({ role, id: got.q.id, name, x: got.q.x, z: got.q.z }); return; }
    const base = structures[0]; for (let t = 0; t < 90; t++) { const a = R(k * 31 + t) * Math.PI * 2, d = 12 + t * 0.6, x = Math.round(cx + Math.cos(a) * d), z = Math.round(cz + Math.sin(a) * d); if (!free(x, z, 5, busy())) continue;
      const id = `dun-${role}`; if (base) structures.push({ ...base, id, kind: "house", x, z, yaw: Math.atan2(cx - x, cz - z), size: 9, role, note: name, provenance: "expansion" } as Blueprint["structures"][number]); places.push({ role, id, name, x, z }); return; }
    places.push({ role, id: `dun-${role}`, name, x: Math.round(cx + 10 * Math.cos(k * 2.1)), z: Math.round(cz + 10 * Math.sin(k * 2.1)) }); });
  /* the board and the givers: on clear ground a few metres round the hub centre */
  const spot = (k0: number, r: number, dmin: number, dmax: number) => { for (let t = 0; t < 160; t++) { const a = R(k0 + t * 7) * Math.PI * 2, d = dmin + R(k0 + t * 13) * (dmax - dmin), x = Math.round((cx + Math.cos(a) * d) * 10) / 10, z = Math.round((cz + Math.sin(a) * d) * 10) / 10; if (free(x, z, r, [...busy(), ...taken])) { taken.push([x, z, r + 1.5]); return { x, z }; } } const x = Math.round(cx + dmin), z = Math.round(cz); taken.push([x, z, r]); return { x, z }; };
  const bspot = spot(200, 1.5, 4, 12); places.push({ role: "board", id: "dun-board", name: HUB_NAMES.board[seed % 2], x: bspot.x, z: bspot.z });
  const nGiv = 3 + Math.floor(R(5) * 3); /* 3 to 5 */
  const qverbs: DunQuest["verb"][] = ["kill", "collect", "escort", "talk", "kill"];
  const interior = makeInterior(seed, theme);
  const givers: DunGiver[] = [], quests: DunQuest[] = [];
  for (let i = 0; i < nGiv; i++) { const p = spot(300 + i * 17, 1.2, 5, 16), id = `dun-giver-${i}`, name = GIVER_NAMES[(seed + i) % GIVER_NAMES.length], role = GIVER_ROLES[(seed + i * 3) % GIVER_ROLES.length], verb = qverbs[i], qid = `q${i}`;
    givers.push({ id, name, role, x: p.x, z: p.z, quest: qid });
    const side = interior.rooms.filter((r) => r.kind === "side"), trash = interior.rooms.filter((r) => r.kind === "trash");
    if (verb === "kill") quests.push(i === 0 ? { id: qid, verb, title: `Clear the ${T.mobs[0]}s from ${T.name}`, giver: id, target: "packs", n: 4, reward: { xp: 300, gold: 40, gear: true } } : { id: qid, verb, title: `Bring down ${T.minis[0]}`, giver: id, target: "mini0", n: 1, reward: { xp: 350, gold: 50, gear: true } });
    else if (verb === "collect") quests.push({ id: qid, verb, title: `Recover three of ${T.relic}`, giver: id, target: "relic", n: 3, spots: [...side, trash[1]].slice(0, 3).map((r, k) => ({ room: r.id, x: r.x + (k % 2 ? 3 : -3), z: r.z + 3 })), reward: { xp: 250, gold: 35, gear: false } });
    else if (verb === "escort") quests.push({ id: qid, verb, title: `Bring ${T.captive} out alive`, giver: id, target: "captive", n: 1, spots: [{ room: interior.rooms.find((r) => r.kind === "mini" && r.id !== "r3")!.id, x: interior.rooms.find((r) => r.id === "r6")!.x + 4, z: interior.rooms.find((r) => r.id === "r6")!.z - 5 }], reward: { xp: 300, gold: 45, gear: true } });
    else quests.push({ id: qid, verb, title: `Take word to ${places.find((q) => q.role === "trainer")!.name}`, giver: id, target: "dun-trainer-talk", n: 1, reward: { xp: 120, gold: 15, gear: false } }); }
  /* the entrance: 28 to 60 m from the hub, on walkable ground clear of everything */
  let ent = { x: Math.round(cx + 34), z: Math.round(cz) }; for (let t = 0; t < 240; t++) { const a = R(900 + t) * Math.PI * 2, d = 28 + R(1200 + t) * 32, x = Math.round(cx + Math.cos(a) * d), z = Math.round(cz + Math.sin(a) * d); if (free(x, z, 4, [...busy(), ...taken])) { ent = { x, z }; break; } }
  const origin = { x: Math.round(half + 380), y: 70, z: 0 };
  const D: Dungeon = { theme, seed, name: T.name, difficulty: dunDifficulty(words), role: dunRole(words), hub: { cx: Math.round(cx), cz: Math.round(cz), places, givers }, entrance: { ...ent, name: T.entrance }, origin, ...interior, quests, look: T.look };
  /* the givers speak (L1's voice shape): a greeting by role, what they want, their lines, a line per stage and a done line */
  const npcs = [...((bp.life?.npcs) || []).filter((q) => !q.id.startsWith("dun-giver-")), ...givers.map((g) => { const q = quests.find((x) => x.id === g.quest)!;
    return { id: g.id, name: g.name, role: g.role, x: g.x, z: g.z, yaw: Math.atan2(cx - g.x, cz - g.z), wander: 0, gives: true, want: q.title,
      greet: `Well met. I am ${g.name}, ${g.role}.`, lines: [`${T.name} lies past ${T.entrance}.`, `${q.title}. Will you do it?`, `Take a tank and a healer; nobody walks those halls alone.`], stages: [[`${q.title}.`], [`Good. Come back when it is done.`]], done: `It is done, then. Take this, and my thanks.` }; })];
  const life = bp.life ? { ...bp.life, foes: [], npcs } : ({ npcs } as unknown as Blueprint["life"]);
  return { dungeon: D, bp: { ...bp, structures, life } as Blueprint };
}

export const DUNGEON_WORDS = /\b(dungeon (?:raid|crawl(?:er|ing)?|run|delve)|raid (?:boss|group|party)|tank and (?:a )?healer|healer and (?:a )?tank|tank,? healer|quest hub|mmo(?:rpg)?|mmo-lite|party of (?:four|4)|holy trinity|dps,? tank|classes and talents|hotbar)\b|dvärgräd|grottäd|räd i|helare och tank|tank och helare|uppdragsnav/i;

export const DUNGEON: Omit<Kit, "id" | "apply"> & { id: "dungeon"; apply(bp: Blueprint, words: string): Blueprint } = {
  id: "dungeon", n: 11, name: "Dungeon RPG / MMO-lite",
  needs: ["a quest hub with an inn, a trainer, a vendor, a quest board and quest givers", "a dungeon of rooms and corridors with packs, two lesser bosses and a final boss with phases", "hotbar combat with tab-target, cooldowns, a global cooldown, resources and threat", "four classes by role with levels to 10 and talents", "a party with bots in the other roles", "loot by rarity, gear slots and a vendor", "quests: kill, collect, talk and escort"],
  space: "rooms",
  controller: { mode: "third", target: "Tab", abilities: "1 to 7 on the target", interact: "F", enter: "E", talent: "T then 1 or 2" },
  hud: ["party frames", "target frame", "action bar with cooldowns", "resource bar", "quest tracker", "loot and gear"],
  feel: [
    { id: "threat", says: "a bot tank holds threat on a boss for its whole fight", test: "tests/k11-sim.test.ts" },
    { id: "healer", says: "the bot healer keeps the party alive in normal", test: "tests/k11-sim.test.ts" },
    { id: "phases", says: "boss phases change at 66 and 33 percent with a new attack", test: "tests/k11-sim.test.ts" },
    { id: "clear", says: "a scripted party clears the dungeon in 10 to 20 minutes", test: "tests/k11-sim.test.ts" },
    { id: "loot", says: "loot drops", test: "tests/k11-sim.test.ts" },
  ],
  words: DUNGEON_WORDS,
  apply(bp, words) { const r = makeDungeon(bp, words), b = r.dungeon.hub.places.find((p) => p.role === "board")!; return { ...r.bp, kit: "dungeon", dungeon: r.dungeon, spawn: { ...(r.bp.spawn || { x: 0, z: 0 }), x: b.x + 2, z: b.z + 2 } } as Blueprint; },
};
