/* STAGE-B: the "level" stage, a shooter's world. Not an island: a level of rooms joined by corridors, under a ceiling, with cover to fight
   from, long sightlines down the corridors, a start room and an objective room at the far end, and patrols in the rooms between.
   It is laid on a grid whose columns and rows alternate room and corridor, so every room meets its corridors on whole walls and the engine's
   own interior (walls cut where a door stands, floors, ceilings, lights and furniture by room role) draws it. The engine's first person play
   (engine/src/99989f-fps.js) runs bp.fps: the weapon in hand, hitscan shots, ammo and reload, enemies that patrol, take cover and shoot back.
   The look is read off the place words: a space station, a warehouse, a castle, a jungle base, a city block. Original content only. */
import type { GameSpec, StageResult } from "./types";

type Room = { id: string; x: number; z: number; w: number; d: number; name: string; role?: string };
type Door = { x: number; z: number; along: "x" | "z"; w: number };
export type LevelTheme = "station" | "warehouse" | "castle" | "jungle" | "city";

const rng = (seed: number) => { let s = (seed >>> 0) || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };
const r1 = (v: number) => Math.round(v * 10) / 10;

/** The kind of place a shooter level is, read off its words. */
export function levelTheme(words: string): LevelTheme {
  const w = String(words || "").toLowerCase();
  if (/space|station|starship|ship\b|orbit|alien|sci-?fi|moon|mars|colony|lab\b|laboratory|rymd/.test(w)) return "station";
  if (/castle|medieval|knight|dungeon|keep|fortress|crypt|slott|borg/.test(w)) return "castle";
  if (/jungle|military|army|bunker|base\b|outpost|compound|soldier|djungel/.test(w)) return "jungle";
  if (/city|street|office|block|downtown|urban|skyscraper|mall|subway|metro|stad/.test(w)) return "city";
  return "warehouse";
}

/** What each theme is made of: the engine's interior kind, its colours, its rooms by name (the engine furnishes a room by its role). */
export const LEVEL_LOOK: Record<LevelTheme, { kind: string; height: number; floor: string; wall: string; trim: string; light: string; cover: string; rooms: string[]; weapon: string; foe: string; goal: string; extras: { pipes: boolean; strips: boolean; hazard: boolean } }> = {
  station: { kind: "station", height: 4.2, floor: "#5d6773", wall: "#3d4651", trim: "#9fb3c8", light: "#cfe8ff", cover: "#6d7a88", rooms: ["command deck", "reactor room", "hangar", "crew quarters", "med bay", "cargo hold", "workshop", "data archive", "airlock"], weapon: "pulse rifle", foe: "space", goal: "reactor core", extras: { pipes: true, strips: true, hazard: true } },
  warehouse: { kind: "industrial", height: 6, floor: "#7c7f84", wall: "#6f7a85", trim: "#f2c230", light: "#fff3dc", cover: "#8a6a45", rooms: ["loading bay", "cargo hold", "workshop", "storage", "control room", "store room", "garage", "office"], weapon: "assault rifle", foe: "city", goal: "the shipment", extras: { pipes: true, strips: false, hazard: true } },
  castle: { kind: "castle", height: 5.5, floor: "#6d6a64", wall: "#8a857c", trim: "#5b4a3a", light: "#ffd9a0", cover: "#7a6a58", rooms: ["great hall", "armoury", "chapel", "barracks", "library", "store room", "forge", "gatehouse"], weapon: "repeating crossbow", foe: "medieval", goal: "the war banner", extras: { pipes: false, strips: false, hazard: false } },
  jungle: { kind: "bunker", height: 4, floor: "#5f615e", wall: "#6b6862", trim: "#e8c43a", light: "#ffd9b0", cover: "#5a6b45", rooms: ["command post", "armoury", "barracks", "comms room", "med tent", "store room", "generator room", "motor pool"], weapon: "carbine", foe: "village", goal: "the radio mast", extras: { pipes: true, strips: false, hazard: true } },
  city: { kind: "lab", height: 4, floor: "#d9dde2", wall: "#c9ced6", trim: "#3a4048", light: "#f4f8ff", cover: "#5a6068", rooms: ["lobby", "office", "server room", "archive", "break room", "security", "conference room", "store room"], weapon: "smg", foe: "city", goal: "the server room", extras: { pipes: false, strips: true, hazard: false } },
};

/** STAGE-D: the second weapon of each theme: a sidearm that hits hard and fires slow, for close corners. */
export const SIDEARM: Record<LevelTheme, { name: string; mag: number; reserve: number; damage: number; rpm: number; reload: number; range: number }> = {
  station: { name: "arc pistol", mag: 8, reserve: 40, damage: 48, rpm: 240, reload: 1.2, range: 60 },
  warehouse: { name: "shotgun", mag: 6, reserve: 30, damage: 70, rpm: 80, reload: 2.4, range: 25 },
  castle: { name: "hand crossbow", mag: 4, reserve: 24, damage: 80, rpm: 70, reload: 1.6, range: 50 },
  jungle: { name: "revolver", mag: 6, reserve: 36, damage: 52, rpm: 160, reload: 1.8, range: 60 },
  city: { name: "pistol", mag: 12, reserve: 48, damage: 34, rpm: 300, reload: 1.1, range: 60 },
};

/** A shooter level for these words: rooms and corridors on a grid, doors where they meet, cover, patrols, a start and an objective. */
export function buildLevel(spec: Pick<GameSpec, "place" | "genre"> & Partial<GameSpec>, words: string, seed = 1): StageResult {
  const theme = levelTheme(`${spec.place || ""} ${words}`), L = LEVEL_LOOK[theme], R = rng(seed ^ 0x5b1e);
  /* columns and rows: room, corridor, room, corridor, room (a corridor is 4 m: two can pass, one can hold it) */
  const nC = 3 + (R() < 0.5 ? 1 : 0), nR = 3, COR = 4;
  const widths: number[] = [], depths: number[] = [];
  for (let i = 0; i < nC; i++) { widths.push(r1(12 + R() * 6)); if (i < nC - 1) widths.push(COR); }
  for (let i = 0; i < nR; i++) { depths.push(r1(11 + R() * 5)); if (i < nR - 1) depths.push(COR); }
  const W = widths.reduce((a, b) => a + b, 0), D = depths.reduce((a, b) => a + b, 0);
  const xs: number[] = []; { let x = -W / 2; for (const w of widths) { xs.push(x + w / 2); x += w; } } /* exact: a door must sit on the very wall two cells share */
  const zs: number[] = []; { let z = -D / 2; for (const d of depths) { zs.push(z + d / 2); z += d; } }
  /* every cell is a room (even column and row), a corridor, or a crossing; a room or two at the edge may be left out so no two levels are the same shape */
  const isRoom = (i: number, j: number) => i % 2 === 0 && j % 2 === 0, cells = new Map<string, Room>();
  const roomNames = [...L.rooms]; for (let i = roomNames.length - 1; i > 0; i--) { const k = Math.floor(R() * (i + 1)); [roomNames[i], roomNames[k]] = [roomNames[k], roomNames[i]]; }
  const roomCells: [number, number][] = []; for (let i = 0; i < widths.length; i += 2) for (let j = 0; j < depths.length; j += 2) roomCells.push([i, j]);
  const start = roomCells[0], goal = roomCells[roomCells.length - 1];
  const drop = new Set<string>(); { const edge = roomCells.filter(([i, j]) => !(i === start[0] && j === start[1]) && !(i === goal[0] && j === goal[1]) && (i === 0 || j === 0 || i === widths.length - 1 || j === depths.length - 1)); const n = Math.floor(R() * 2); for (let k = 0; k < n && edge.length; k++) drop.add(edge.splice(Math.floor(R() * edge.length), 1)[0].join(",")); }
  let nRoom = 0;
  for (let i = 0; i < widths.length; i++) for (let j = 0; j < depths.length; j++) {
    if (drop.has(`${i},${j}`)) continue; const room = isRoom(i, j), w = widths[i], d = depths[j];
    const name = room ? (i === start[0] && j === start[1] ? "spawn room" : i === goal[0] && j === goal[1] ? `${L.goal === "reactor core" ? "reactor room" : "objective"}` : roomNames[nRoom++ % roomNames.length]) : "corridor";
    cells.set(`${i},${j}`, { id: room ? `room-${i}-${j}` : `cor-${i}-${j}`, x: xs[i], z: zs[j], w, d, name, ...(room ? {} : { role: "corridor" }) });
  }
  /* doors: wherever a corridor meets a room or another corridor (two rooms never meet: a corridor is always between) */
  const doors: Door[] = [];
  for (const [k, c] of cells) { const [i, j] = k.split(",").map(Number); const right = cells.get(`${i + 1},${j}`), down = cells.get(`${i},${j + 1}`);
    if (right && (c.role === "corridor" || right.role === "corridor")) doors.push({ x: c.x + c.w / 2, z: c.z, along: "z", w: c.role === "corridor" && right.role === "corridor" ? COR : 2.4 });
    if (down && (c.role === "corridor" || down.role === "corridor")) doors.push({ x: c.x, z: c.z + c.d / 2, along: "x", w: c.role === "corridor" && down.role === "corridor" ? COR : 2.4 }); }
  const rooms = [...cells.values()];
  /* cover: low walls and crates in the rooms, kept off the doors and off the line between them, so there is always a way through */
  const cover: { x: number; z: number; w: number; d: number; h: number }[] = [];
  const nearDoor = (x: number, z: number) => doors.some((dd) => Math.hypot(dd.x - x, dd.z - z) < 3.4);
  for (const r of rooms) { if (r.role === "corridor") continue; const n = 2 + Math.floor(R() * 3);
    for (let k = 0, tries = 0; k < n && tries < 40; tries++) { const low = R() < 0.6, w = low ? r1(2 + R() * 2.2) : 1.2, d = low ? 0.6 : 1.2, h = low ? 1.1 : r1(1.2 + R() * 0.6), rot = R() < 0.5;
      const x = r1(r.x + (R() - 0.5) * (r.w - 4)), z = r1(r.z + (R() - 0.5) * (r.d - 4)); if (nearDoor(x, z) || Math.abs(x - r.x) < 1.6 && Math.abs(z - r.z) < 1.6) continue;
      if (cover.some((c) => Math.hypot(c.x - x, c.z - z) < 3)) continue; cover.push({ x, z, w: rot ? d : w, d: rot ? w : d, h }); k++; } }
  /* the start, the objective, and the patrols: one or two in every room but the start, walking the room's corners; a guard on each long corridor */
  const sRoom = cells.get(start.join(","))!, gRoom = cells.get(goal.join(","))!;
  const enemies: { id: string; x: number; z: number; patrol: [number, number][]; kind: string }[] = [];
  for (const r of rooms) { if (r === sRoom) continue; const corridor = r.role === "corridor", n = corridor ? (R() < 0.25 ? 1 : 0) : r === gRoom ? 3 : 1 + (R() < 0.5 ? 1 : 0);
    for (let k = 0; k < n; k++) { const hx = r.w / 2 - 2, hz = r.d / 2 - 2, pts: [number, number][] = corridor ? [[r1(r.x - (r.w > r.d ? hx : 0)), r1(r.z - (r.w > r.d ? 0 : hz))], [r1(r.x + (r.w > r.d ? hx : 0)), r1(r.z + (r.w > r.d ? 0 : hz))]] : [[r1(r.x - hx), r1(r.z - hz)], [r1(r.x + hx), r1(r.z - hz)], [r1(r.x + hx), r1(r.z + hz)], [r1(r.x - hx), r1(r.z + hz)]];
      const s = Math.floor(R() * pts.length), patrol = [...pts.slice(s), ...pts.slice(0, s)]; enemies.push({ id: `foe-${enemies.length + 1}`, x: patrol[0][0], z: patrol[0][1], patrol, kind: r === gRoom && k === 0 ? "heavy" : "rifle" }); } }
  const spawn = { x: r1(sRoom.x - sRoom.w / 4), y: 0, z: r1(sRoom.z - sRoom.d / 4), yaw: Math.atan2(gRoom.x - sRoom.x, gRoom.z - sRoom.z) };
  const interior = { kind: L.kind, height: L.height, rooms, doors, floor: L.floor, wall: L.wall, trim: L.trim, light: L.light, extras: L.extras };
  /* STAGE-D: a second weapon for close work, ammo in the rooms, and the rooms themselves for the foes' way-finding */
  const side = SIDEARM[theme], pickups = rooms.filter((r) => r.role !== "corridor" && r !== sRoom).map((r, i) => ({ x: r1(r.x + (i % 2 ? 1 : -1) * Math.min(3, r.w / 4)), z: r1(r.z - Math.min(2.5, r.d / 4)), mags: 1.5 }));
  const fps = { theme, weapon: { name: L.weapon, mag: theme === "castle" ? 12 : 30, reserve: theme === "castle" ? 48 : 120, damage: theme === "castle" ? 55 : 24, rpm: theme === "castle" ? 140 : 600, reload: theme === "castle" ? 2.2 : 1.7, range: 120 }, weapons: [side], pickups, nav: { rooms: rooms.map((r) => ({ x: r.x, z: r.z, w: r.w, d: r.d })), doors: doors.map((d) => ({ x: d.x, z: d.z, along: d.along, w: d.w })) }, cover, enemies, foe: L.foe, coverColor: L.cover, objective: { x: gRoom.x, z: gRoom.z, name: L.goal, room: gRoom.id }, health: 100 };
  return {
    stage: "level",
    parts: { mode: "interior", interior, fps, structures: [], props: [], landmarks: [], paths: [], water: null, vegetation: [], playMode: { camera: "first", move: "walk", aim: "camera", hero: "hands", hud: ["crosshair"] } },
    spawn,
    provides: ["first person view", "weapon in hand", "two weapons", "weapon swap", "ammo pickups", "shooting", "ammo and reload", "enemies that shoot back", "cover", "corridors", "rooms", "objective", theme],
  };
}
