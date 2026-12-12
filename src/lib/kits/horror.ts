/* Front K12: kit 12, co-op horror (docs/loop/market.md section 6), in the spirit of crews who sneak through a dark building, grab what is
 * worth taking and get out before something finds them. Original content only: references are for feel, never for names, creatures, maps,
 * items or sounds.
 *
 * The building is made here: a mansion, a lab or a hospital by the words, one or two floors joined by stairs (a lift in a lab or a hospital),
 * rooms off a corridor, two doors locked with keys that are proved reachable before their lock, closets and beds to hide in, a lamp per room
 * (some dead), relics with a value and a weight (a heavy one needs two carriers), a quota and an extraction timer, and the threats: always a
 * stalker, plus a crawler or a mimic when the words or the brief ask for one. The play is the engine's (engine/src/99990h-horror.js:
 * pkHorrorSim headless, pkHorrorWorld in a world, pkHorrorNet through the session).
 *
 * Day by default (the owner's rule): the world outside keeps its day sky. The horror happens INSIDE: the building is a closed box with walls
 * and a ceiling, stood off the open land, so its darkness is the interior's own; the dark fog is set only while the hero is inside and the
 * world's own look comes back outside. Light flicker is always a scripted event with a reason (the threat is near), never the renderer.
 *
 * Which words pick it (documented rule): a horror-GAME phrase picks the kit ("horror game", "survival horror", "co-op horror", "before it
 * finds us", "before it hears you", "escape the creature", "hide from the monster", "skräck", "innan det hittar oss"). A place word alone
 * ("a haunted graveyard", "a spooky mansion", "spökhus") never picks it: that is a place and gets the plain world; the brief's kit "horror"
 * (front AI's understand step) picks it whatever the words. */
import type { Blueprint } from "@/lib/visual/blueprint";
import type { Kit } from "./index";

export type HorrorPlace = "mansion" | "lab" | "hospital";
export type ThreatKind = "stalker" | "crawler" | "mimic";
export interface HCell { id: number; f: number; cx: number; cz: number; x: number; y: number; z: number; kind: "room" | "hall" | "stair"; name: string; lamp: "on" | "dead" }
export interface HEdge { a: number; b: number; door?: { locked: boolean; key?: string } ; vent?: boolean }
export interface HHide { id: string; cell: number; x: number; z: number; kind: "closet" | "bed" | "locker" }
export interface HItem { id: string; cell: number; x: number; z: number; name: string; value: number; weight: 1 | 2; key?: string }
export interface Horror {
  place: HorrorPlace; seed: number; name: string; floors: number; nx: number; nz: number; cell: number; floorH: number;
  cells: HCell[]; edges: HEdge[]; hides: HHide[]; items: HItem[]; exit: number; entry: number;
  quota: number; timer: number; difficulty: "easy" | "normal" | "hard"; threats: { kind: ThreatKind; cell: number; name: string }[];
  /** how the inside looks: wall, floor, ceiling and lamp colours, and the inside fog */ look: { wall: string; floor: string; ceil: string; lamp: string; fog: string };
}

const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
const rng = (seed: number) => { let s = (seed >>> 0) || 1; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

const PLACES: Record<HorrorPlace, { name: string; rooms: string[]; relics: string[]; hide: HHide["kind"][]; look: Horror["look"] }> = {
  mansion: { name: "the shuttered manor", rooms: ["parlour", "library", "bedroom", "kitchen", "study", "nursery", "dining room", "music room", "gallery", "chapel"],
    relics: ["silver candlestick", "music box", "painted locket", "brass clock", "porcelain doll", "jewel case", "old violin", "gilt mirror", "ivory chess set", "bronze bust"],
    hide: ["closet", "bed"], look: { wall: "#4a3b33", floor: "#3a2a20", ceil: "#2a221d", lamp: "#ffc980", fog: "#0b0a0c" } },
  lab: { name: "the sealed research wing", rooms: ["lab", "server room", "cold store", "office", "specimen room", "clean room", "control room", "storage", "decon room", "break room"],
    relics: ["data core", "sample case", "prototype drive", "lens array", "reactor cell", "field recorder", "circuit slate", "cryo vial rack", "signal beacon", "optic module"],
    hide: ["locker", "closet"], look: { wall: "#9aa3a8", floor: "#5d666b", ceil: "#7d878c", lamp: "#cfe8ff", fog: "#05080a" } },
  hospital: { name: "the closed east ward", rooms: ["ward", "surgery", "morgue", "pharmacy", "office", "x-ray room", "waiting room", "laundry", "records room", "nursery"],
    relics: ["medicine chest", "old monitor", "brass scale", "records box", "surgeon's kit", "film reel", "silver tray", "glass syringe set", "wheel chair badge", "ward bell"],
    hide: ["bed", "locker"], look: { wall: "#b9c2b4", floor: "#6f776b", ceil: "#9aa395", lamp: "#e8ffe0", fog: "#060807" } },
};
const THREAT_NAMES: Record<ThreatKind, string[]> = { stalker: ["the Hollow Tall", "the Long Listener", "the Quiet Coat"], crawler: ["the Under-Thing", "the Vent Skitter", "the Low Crawl"], mimic: ["the Copycat", "the Borrowed Voice", "the Twin Shade"] };

export function horrorPlace(words: string): HorrorPlace {
  const w = words.toLowerCase();
  if (/\b(lab|laboratory|research|facility|bunker|reactor|station)\b|labb|forskning/.test(w)) return "lab";
  if (/\b(hospital|asylum|clinic|ward|sanatorium)\b|sjukhus|klinik|dårhus/.test(w)) return "hospital";
  return "mansion";
}
export const horrorDifficulty = (words: string): Horror["difficulty"] => /\b(easy|relaxed|gentle)\b|lätt|enkel/i.test(words) ? "easy" : /\b(hard|brutal|nightmare|insane)\b|svår|brutal/i.test(words) ? "hard" : "normal";
/** The second threat, only when the words ask: a crawler (crawls, spider, in the vents, under the floor) or a mimic (copies, mimics, pretends). */
export function secondThreat(words: string, brief?: { threat?: string } | null): ThreatKind | null {
  if (brief?.threat === "crawler" || brief?.threat === "mimic") return brief.threat;
  const w = words.toLowerCase();
  if (/\b(mimic|mimics|copies|copycat|pretends?|disguised?|imitat\w*)\b|härma|härmar|låtsas/.test(w)) return "mimic";
  if (/\b(crawl\w*|spiders?|vents?|under the floor|skitter\w*)\b|kryp\w*|spindel|ventil/.test(w)) return "crawler";
  return null;
}
export const HORROR_WORDS = /\b(horror game|survival horror|co-?op horror|horror|before (?:it|they|the \w+) (?:finds?|hears?|gets?|catch(?:es)?) (?:us|you|me)|escape (?:the|from the) (?:\w+ )?(?:monster|creature|thing|beast|stalker|entity)|hide from (?:the|a) (?:\w+ )?(?:monster|creature|thing|stalker)|don't let (?:it|the \w+) (?:find|hear|catch))\b|skräck|innan (?:det|den|de|monstret|varelsen) (?:hittar|hör|tar) (?:oss|dig|mig)|fly från (?:monstret|varelsen)/i;

/* ---------- the building ---------- */
function bfs(n: number, edges: HEdge[], from: number, open: (e: HEdge) => boolean): Set<number> {
  const adj: number[][] = Array.from({ length: n }, () => []); edges.forEach((e, i) => { if (!e.vent) { adj[e.a].push(i); adj[e.b].push(i); } });
  const seen = new Set([from]), q = [from]; while (q.length) { const c = q.shift()!; for (const i of adj[c]) { const e = edges[i]; if (!open(e)) continue; const o = e.a === c ? e.b : e.a; if (!seen.has(o)) { seen.add(o); q.push(o); } } } return seen;
}
/** Every key is reachable before its lock opens, and the exit reaches every cell once all keys are held (a solver's proof). */
export function keysSolvable(H: Horror): boolean {
  const held = new Set<string>(); for (let round = 0; round < 6; round++) {
    const reach = bfs(H.cells.length, H.edges, H.entry, (e) => !e.door?.locked || (!!e.door.key && held.has(e.door.key)));
    const before = held.size; for (const it of H.items) if (it.key && reach.has(it.cell)) held.add(it.key);
    if (reach.size === H.cells.length) return true; if (held.size === before) return false;
  } return false;
}

export function makeHorror(bp: Blueprint, words: string, o: { seed?: number; brief?: { threat?: string } | null } = {}): Horror {
  const seed = o.seed ?? hash(words), r = rng(seed), place = horrorPlace(words), P = PLACES[place], diff = horrorDifficulty(words);
  const floors = /\b(one floor|single floor|bungalow)\b|ett plan/i.test(words) ? 1 : 2, nx = 6, nz = 3, cell = 8, floorH = 4.5;
  const cells: HCell[] = [], edges: HEdge[] = [], idOf = (f: number, cx: number, cz: number) => f * nx * nz + cz * nx + cx;
  let roomK = 0;
  for (let f = 0; f < floors; f++) for (let cz = 0; cz < nz; cz++) for (let cx = 0; cx < nx; cx++) {
    const hall = cz === 1, stair = hall && cx === nx - 1 && floors > 1;
    const name = stair ? (place === "mansion" ? "the stair" : "the lift") : hall ? (f ? "upper hall" : "hall") : P.rooms[(roomK++ + (seed % P.rooms.length)) % P.rooms.length];
    cells.push({ id: idOf(f, cx, cz), f, cx, cz, x: (cx - (nx - 1) / 2) * cell, y: f * floorH, z: (cz - (nz - 1) / 2) * cell, kind: stair ? "stair" : hall ? "hall" : "room", name, lamp: r() < 0.22 && !hall ? "dead" : "on" });
  }
  for (let f = 0; f < floors; f++) {
    for (let cx = 0; cx < nx - 1; cx++) edges.push({ a: idOf(f, cx, 1), b: idOf(f, cx + 1, 1) }); /* the corridor */
    for (let cx = 0; cx < nx; cx++) for (const cz of [0, 2]) { edges.push({ a: idOf(f, cx, cz), b: idOf(f, cx, 1), door: { locked: false } }); /* a room off the corridor */
      if (cx < nx - 1 && r() < 0.35) edges.push({ a: idOf(f, cx, cz), b: idOf(f, cx + 1, cz), door: { locked: false } }); } /* a door between rooms now and then */
    /* the crawler's ways: vents between neighbouring rooms the walkers cannot use */
    for (let cx = 0; cx < nx - 1; cx++) edges.push({ a: idOf(f, cx, 0), b: idOf(f, cx + 1, 0), vent: true }), edges.push({ a: idOf(f, cx, 2), b: idOf(f, cx + 1, 2), vent: true });
  }
  if (floors > 1) edges.push({ a: idOf(0, nx - 1, 1), b: idOf(1, nx - 1, 1) }); /* stairs or the lift */
  const entry = idOf(0, 0, 1), exit = entry;
  /* two locked rooms, far from the entry, each with a key placed in a room reachable before it */
  const rooms = cells.filter((c) => c.kind === "room"), far = [...rooms].sort((a, b) => (b.f * 100 + b.cx) - (a.f * 100 + a.cx) || r() - 0.5);
  const lockedRooms = far.slice(0, 2), items: HItem[] = [];
  lockedRooms.forEach((c, k) => { const key = `key-${k}`; for (const e of edges) if (e.door && (e.a === c.id || e.b === c.id) && (cells[e.a].kind !== "room" || cells[e.b].kind !== "room" || true)) e.door = { locked: true, key }; });
  let H0: Horror | null = null;
  for (let tries = 0; tries < 20; tries++) {
    items.length = 0; const open = bfs(cells.length, edges, entry, (e) => !e.door?.locked), openRooms = rooms.filter((c) => open.has(c.id) && !lockedRooms.includes(c));
    lockedRooms.forEach((_, k) => { const c = openRooms[Math.floor(r() * openRooms.length)]; items.push({ id: `key-${k}`, cell: c.id, x: c.x + (r() - 0.5) * 3, z: c.z + (r() - 0.5) * 3, name: k ? "a brass key" : "an iron key", value: 0, weight: 1, key: `key-${k}` }); });
    const nRelic = diff === "hard" ? 10 : 12; for (let i = 0; i < nRelic; i++) { const c = rooms[(i * 5 + seed) % rooms.length], heavy = i % 4 === 3;
      items.push({ id: `relic-${i}`, cell: c.id, x: c.x + (r() - 0.5) * 4, z: c.z + (r() - 0.5) * 4, name: P.relics[i % P.relics.length], value: heavy ? 140 + Math.round(r() * 60) : 30 + Math.round(r() * 50), weight: heavy ? 2 : 1 }); }
    const hides: HHide[] = []; rooms.forEach((c, i) => { if (i % 2 === 0 || c.name.match(/bed|ward/)) hides.push({ id: `hide-${i}`, cell: c.id, x: c.x + (i % 4 < 2 ? -2.6 : 2.6), z: c.z + (c.cz === 0 ? -2.6 : 2.6), kind: P.hide[i % P.hide.length] }); });
    const total = items.filter((q) => !q.key).reduce((s, q) => s + q.value, 0);
    const threats: Horror["threats"] = [{ kind: "stalker", cell: idOf(floors - 1, nx - 2, 1), name: THREAT_NAMES.stalker[seed % 3] }];
    const second = secondThreat(words, o.brief); if (second) threats.push({ kind: second, cell: idOf(0, nx - 2, second === "crawler" ? 0 : 2), name: THREAT_NAMES[second][seed % 3] });
    H0 = { place, seed, name: P.name, floors, nx, nz, cell, floorH, cells, edges, hides, items: [...items], exit, entry, quota: Math.round(total * (diff === "easy" ? 0.5 : diff === "hard" ? 0.7 : 0.62) / 10) * 10,
      timer: diff === "easy" ? 1080 : diff === "hard" ? 720 : 900, difficulty: diff, threats, look: P.look };
    if (keysSolvable(H0)) break;
  }
  return H0!;
}

export const HORROR: Omit<Kit, "id" | "apply"> & { id: "horror"; apply(bp: Blueprint, words: string): Blueprint } = {
  id: "horror", n: 12, name: "Co-op horror",
  needs: ["a dark building with rooms, a corridor and stairs or a lift", "locked doors with keys proved reachable", "closets and beds to hide in", "a flashlight with a battery",
    "a stalker that hears, searches, sees and chases", "a crawler or a mimic when asked", "relics with weight, a quota and an extraction timer", "1 to 4 players through the session, a ping, an emote, revive", "scripted light flicker and sound cues"],
  space: "rooms",
  controller: { profile: "sneak", run: "Shift (loud)", pick: "E", drop: "G", hide: "C", light: "F", ping: "Q", emote: "Z", revive: "hold E by a downed friend" },
  hud: ["quota and timer", "battery", "carried relic", "heartbeat", "ping marks"],
  feel: [
    { id: "hear", says: "a running player is found by sound within 20 s; a hidden one is lost", test: "tests/k12-sim.test.ts" },
    { id: "flicker", says: "lights flicker only by script, when the threat is near", test: "tests/k12-sim.test.ts" },
    { id: "pair", says: "a scripted pair meets the quota in 8 to 15 minutes on normal", test: "tests/k12-sim.test.ts" },
    { id: "moving", says: "the threat never stands still for long", test: "tests/k12-sim.test.ts" },
  ],
  words: HORROR_WORDS,
  apply(bp, words) { const horror = makeHorror(bp, words); return { ...bp, kit: "horror", horror } as Blueprint; },
};
