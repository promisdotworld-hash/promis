/* STAGE-B: the "interior" stage, a world that is the inside of one place: a house, a hospital, a ship, a castle hall, a school, a mansion, a shop.
   Not an island with a building on it: the player starts on a floor inside, under a ceiling, in rooms with walls, doors and furniture that
   fit what each room is (a kitchen, a ward, a galley, a throne room), lit room by room. A hall runs down the middle with the rooms off both
   sides; a place with floors ("upstairs", a mansion, a hospital, a tower of floors) gets the same plan again above, joined by a lift in the
   hall. The engine's own interior draws it (walls cut where a door stands, floors, ceilings, lights, furniture by room role); the camera is
   the close third person the engine gives inside, pulled in so it never goes through a wall. Original content only. */
import type { GameSpec, StageResult } from "./types";

type Room = { id: string; x: number; z: number; w: number; d: number; name: string; role?: string; deck?: number };
type Door = { x: number; z: number; along: "x" | "z"; w: number; deck?: number };
export type PlaceKind = "house" | "hospital" | "ship" | "spaceship" | "castle" | "school" | "shop" | "office" | "museum";

const rng = (seed: number) => { let s = (seed >>> 0) || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };
const r1 = (v: number) => Math.round(v * 10) / 10;

/** What kind of place the words are the inside of. */
export function placeKind(words: string): PlaceKind {
  const w = String(words || "").toLowerCase();
  if (/hospital|clinic|asylum|infirmary|ward\b|sjukhus/.test(w)) return "hospital";
  if (/space ?ship|starship|spacecraft|station|rymdskepp/.test(w)) return "spaceship";
  if (/\bship\b|galleon|boat|submarine|yacht|ferry|skepp|båt/.test(w)) return "ship";
  if (/castle|palace|throne|keep|manor hall|great hall|slott/.test(w)) return "castle";
  if (/school|academy|college|classroom|skola/.test(w)) return "school";
  if (/shop|store|bakery|cafe|café|tavern|inn\b|restaurant|butik|affär/.test(w)) return "shop";
  if (/office|bank|hotel|kontor/.test(w)) return "office";
  if (/museum|gallery|library|museet/.test(w)) return "museum";
  return "house";
}

/** Each kind: the engine's interior kind (floors and walls), its colours, the rooms off its hall (the engine furnishes a room by its role). */
export const PLACE_LOOK: Record<PlaceKind, { kind: string; height: number; floor: string; wall: string; trim: string; light: string; hall: string; rooms: [string, string][]; floors: number }> = {
  house: { kind: "house", height: 3.2, floor: "#8a5a36", wall: "#e8dcc8", trim: "#6b4a2f", light: "#ffe2b8", hall: "hallway", floors: 1, rooms: [["living room", "living"], ["kitchen", "kitchen"], ["bedroom", "bedroom"], ["bathroom", "bathroom"], ["dining room", "dining"], ["study", "archive"], ["kids' room", "bedroom"], ["laundry", "cargo"]] },
  hospital: { kind: "lab", height: 3.4, floor: "#d9dde2", wall: "#e9eef0", trim: "#5f8fa0", light: "#eef6ff", hall: "corridor", floors: 2, rooms: [["reception", "reception"], ["ward", "med"], ["operating room", "med"], ["doctor's office", "archive"], ["pharmacy", "cargo"], ["waiting room", "living"], ["x-ray room", "workshop"], ["morgue", "bunks"]] },
  ship: { kind: "shop", height: 2.8, floor: "#9a6a42", wall: "#7a5434", trim: "#3b2a1e", light: "#ffd59a", hall: "gangway", floors: 2, rooms: [["captain's cabin", "bedroom"], ["galley", "kitchen"], ["crew bunks", "bunks"], ["cargo hold", "cargo"], ["chart room", "archive"], ["mess", "dining"], ["armoury", "cargo"], ["brig", "bunks"]] },
  spaceship: { kind: "station", height: 3.4, floor: "#5d6773", wall: "#3d4651", trim: "#9fb3c8", light: "#cfe8ff", hall: "corridor", floors: 1, rooms: [["bridge", "command"], ["engine room", "reactor"], ["crew quarters", "bunks"], ["med bay", "med"], ["cargo bay", "cargo"], ["hydroponics", "garden"], ["airlock", "airlock"], ["lab", "workshop"]] },
  castle: { kind: "castle", height: 5.5, floor: "#6d6a64", wall: "#8a857c", trim: "#5b4a3a", light: "#ffd9a0", hall: "gallery", floors: 2, rooms: [["throne room", "throne"], ["great hall", "dining"], ["kitchen", "kitchen"], ["chapel", "shrine"], ["library", "archive"], ["armoury", "cargo"], ["bedchamber", "bedroom"], ["treasury", "cargo"]] },
  school: { kind: "lab", height: 3.4, floor: "#c9b48a", wall: "#e6e2d6", trim: "#4f6b8a", light: "#f6f8ff", hall: "corridor", floors: 2, rooms: [["classroom", "classroom"], ["science lab", "workshop"], ["library", "archive"], ["cafeteria", "dining"], ["gym", "hub"], ["principal's office", "archive"], ["music room", "classroom"], ["art room", "workshop"]] },
  shop: { kind: "shop", height: 3.4, floor: "#9a6a42", wall: "#e8d8bc", trim: "#5b3a22", light: "#ffe0b0", hall: "shop floor", floors: 1, rooms: [["counter", "reception"], ["kitchen", "kitchen"], ["store room", "cargo"], ["back office", "archive"], ["dining room", "dining"]] },
  office: { kind: "lab", height: 3.2, floor: "#8f959c", wall: "#e3e6ea", trim: "#3a4048", light: "#f4f8ff", hall: "corridor", floors: 2, rooms: [["lobby", "reception"], ["open office", "classroom"], ["meeting room", "dining"], ["server room", "archive"], ["break room", "kitchen"], ["boss's office", "archive"], ["vault", "cargo"]] },
  museum: { kind: "castle", height: 5, floor: "#c9c2b4", wall: "#ece6da", trim: "#8a6a45", light: "#fff3dc", hall: "grand hall", floors: 1, rooms: [["sculpture hall", "gallery"], ["painting gallery", "gallery"], ["fossil room", "gallery"], ["reading room", "archive"], ["gift shop", "reception"], ["vault", "cargo"]] },
};

/** The inside of one place for these words: a hall with rooms off both sides, on one or more floors joined by a lift. */
export function buildInterior(spec: Pick<GameSpec, "place"> & Partial<GameSpec>, words: string, seed = 1): StageResult {
  const all = `${spec.place || ""} ${words}`, pk = placeKind(all), L0 = PLACE_LOOK[pk], R = rng(seed ^ 0x1a7e);
  /* LF8: an old house (Victorian, manor, gothic, haunted) has deep wallpaper colours, dark wood and warm light, not a modern beige */
  const L = pk === "house" && /victorian|edwardian|manor|mansion|gothic|haunted|old (family )?house|antique|1800s|19th/i.test(all) ? { ...L0, wall: "#6e7d5c", floor: "#6b4226", trim: "#3e2616", light: "#ffd29a" } : L0;
  const floors = /upstairs|floors|storey|stories|story|levels|tower|mansion|two-storey|våningar|övervåning/.test(all.toLowerCase()) ? Math.max(2, L.floors) : L.floors;
  /* rooms off a hall: n on each side, each its own width; the hall runs along x through the middle */
  const nSide = pk === "shop" ? 2 : 3 + (R() < 0.5 ? 1 : 0), hallD = pk === "castle" || pk === "museum" ? 6 : 3.2, depth = pk === "castle" ? 12 : pk === "house" ? 6.5 : 8;
  const mix = <T,>(a: T[]) => { for (let i = a.length - 1; i > 0; i--) { const k = Math.floor(R() * (i + 1)); [a[i], a[k]] = [a[k], a[i]]; } return a; };
  /* the first three rooms of a kind are what make it that place (a house has a living room, a kitchen and a bedroom): always there, in places of their own */
  const names = [...L.rooms.slice(0, 3), ...mix(L.rooms.slice(3))]; { const n = Math.min(names.length, (pk === "shop" ? 2 : 3) * 2); const head = mix(names.slice(0, n)); names.splice(0, n, ...head); }
  const widths: number[] = []; for (let i = 0; i < nSide; i++) widths.push(r1((pk === "house" ? 5 : 7) + R() * (pk === "castle" ? 6 : 3)));
  const W = widths.reduce((a, b) => a + b, 0), rooms: Room[] = [], doors: Door[] = [];
  let nName = 0;
  for (let deck = 0; deck < floors; deck++) {
    const hall: Room = { id: `hall-${deck}`, x: 0, z: 0, w: r1(W), d: hallD, name: deck ? `${L.hall} upstairs` : L.hall, role: pk === "castle" || pk === "museum" ? "hub" : "corridor", ...(deck ? { deck } : {}) }; rooms.push(hall);
    let x = -W / 2;
    for (let i = 0; i < nSide; i++) { const w = widths[i], cx = x + w / 2; x += w; /* exact: a door must sit on the very wall two rooms share */
      for (const side of [-1, 1]) { const [name, role] = names[nName++ % names.length], z = side * (hallD / 2 + depth / 2);
        rooms.push({ id: `r${deck}-${i}-${side < 0 ? "n" : "s"}`, x: cx, z, w, d: depth, name: nName > names.length ? `${name} ${Math.ceil(nName / names.length)}` : name, role, ...(deck ? { deck } : {}) });
        doors.push({ x: cx + (R() - 0.5) * Math.max(0, w - 3.2), z: side * hallD / 2, along: "x", w: 1.4, ...(deck ? { deck } : {}) }); } }
    /* rooms side by side on one side open into each other now and then (a kitchen into a dining room) */
    for (let i = 0; i < nSide - 1; i++) if (R() < 0.35) { const side = R() < 0.5 ? -1 : 1, xb = -W / 2 + widths.slice(0, i + 1).reduce((a, b) => a + b, 0); doors.push({ x: xb, z: side * (hallD / 2 + depth / 2), along: "z", w: 1.4, ...(deck ? { deck } : {}) }); }
  }
  /* the way up: a lift at the far end of the hall from every floor to the next */
  const liftPairs: number[] = floors > 1 ? Array.from({ length: floors - 1 }, (_, k) => k) : [];
  /* STAGE-D: stairs too, walked by the controller (a lift alone is no way up for a ghost hunt or a heist): a stairwell, the same side room on
     both floors, the flight along its far wall (clear of its door on the hall); where no room is long enough for the flight, the lift is the way */
  const stairs: { x0: number; x1: number; z: number; w: number; from: number; to: number }[] = [];
  if (floors > 1) for (let k = 0; k < floors - 1; k++) { const gap = L.height + 0.4, len = r1(Math.ceil(gap / 0.28) * 0.36), sw = 1.2;
    const lo = rooms.filter((q) => (q.deck ?? 0) === k && q.id.startsWith(`r${k}-`) && q.w >= len + 1.2), pick = lo.sort((a, b) => b.w - a.w || a.x - b.x)[0]; if (!pick) continue;
    const up = rooms.find((q) => (q.deck ?? 0) === k + 1 && q.id === pick.id.replace(`r${k}-`, `r${k + 1}-`)); if (!up) continue;
    const side = Math.sign(pick.z), z = r1(pick.z + side * (pick.d / 2 - sw / 2 - 0.1)), x0 = r1(pick.x - len / 2), x1 = r1(pick.x + len / 2);
    pick.name = "stairwell"; pick.role = "hub"; up.name = "stairwell upstairs"; up.role = "hub"; stairs.push({ x0, x1, z, w: sw, from: k, to: k + 1 }); }
  /* LF8: a lift only where a lift belongs (a hospital, an office, a spaceship) or where no stairwell could be laid; a home, a castle, a ship or a shop climbs by its stairs (live: a Victorian house had a glowing round lift at the end of its hall) */
  const liftKind = pk === "hospital" || pk === "office" || pk === "spaceship", lifts0 = liftPairs.filter((k) => liftKind || !stairs.some((st) => st.from === k)).map((k) => ({ x: r1(W / 2 - 1.6), z: 0, from: k, to: k + 1 })), lifts = lifts0.length ? lifts0 : undefined;
  const interior = { kind: L.kind, height: L.height, rooms, doors, ...(lifts ? { lifts } : {}), ...(stairs.length ? { stairs } : {}), floor: L.floor, wall: L.wall, trim: L.trim, light: L.light, extras: { pipes: pk === "spaceship", strips: pk === "spaceship" || pk === "hospital", hazard: false } };
  const spawn = { x: r1(-W / 2 + 1.8), y: 0, z: 0, yaw: Math.PI / 2 }; /* at the near end of the ground floor's hall, looking down it */
  return {
    stage: "interior",
    parts: { mode: "interior", interior, structures: [], props: [], landmarks: [], paths: [], water: null, vegetation: [], playMode: { camera: "third", move: "walk", aim: "camera", hero: "figure", hud: [] } },
    spawn,
    provides: ["inside", "rooms", "doors", "furniture", "ceiling", pk, ...(floors > 1 ? ["upstairs"] : []), ...(lifts ? ["lift"] : []), ...(stairs.length ? ["stairs"] : [])],
  };
}
