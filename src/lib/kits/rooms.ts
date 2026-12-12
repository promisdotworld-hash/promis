/* Front K, round 1: small puzzle rooms, one idea each, made on the server and proved solvable before a world gets them.
 *
 * A room is a grid of 2 m cells (w across, d deep), entered at `door` (x, z cells) with the reward chest at the far wall. Five ideas:
 *   plates     push the crates onto every pressure plate
 *   beams      turn the mirrors until the lamp's beam reaches the crystal
 *   burn       push a wooden crate into the gap of a line of dry fuel so the brazier's fire runs to the wooden barrier and burns it
 *   chain      push a metal block into the gap of a metal chain so the spark reaches the switch
 *   platforms  ride the moving platform over the pit when it waits at your ledge
 * The engine runs the same rules (engine/src/99996a-adventure.js: pkRoomStep, pkRoomSolve); a test checks the two agree. Original content
 * only: the rooms, their look and their names are Promis's own. */

export type Mech = "plates" | "beams" | "burn" | "chain" | "platforms";
export type Cell = [number, number];
export interface Room {
  id: string; mech: Mech; w: number; d: number; door: Cell; chest: Cell; walls: Cell[]; name: string;
  crates?: Cell[]; plates?: Cell[];
  lamp?: { at: Cell; dir: Cell }; mirrors?: { at: Cell; turn: number }[]; crystal?: Cell;
  line?: Cell[]; source?: Cell; target?: Cell;
  pit?: [number, number]; platform?: { x: number; ends: [number, number]; speed: number; wait: number };
}
export type Move = { push: number; dir: Cell; stand: Cell } | { turn: number } | { ride: true };

const DIRS: Cell[] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const rng = (seed: number) => { let s = seed >>> 0 || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };
const eq = (a: Cell, b: Cell) => a[0] === b[0] && a[1] === b[1];

export function free(r: Room, x: number, z: number, skip = -1): boolean {
  return x >= 0 && z >= 0 && x < r.w && z < r.d && !r.walls.some((p) => p[0] === x && p[1] === z) && !(r.crates || []).some((p, i) => i !== skip && p[0] === x && p[1] === z) && !(r.pit && z >= r.pit[0] && z <= r.pit[1]);
}
function reach(r: Room, a: Cell, b: Cell): boolean {
  const seen = new Set([a.join(",")]), todo: Cell[] = [a];
  while (todo.length) { const [x, z] = todo.pop()!; if (x === b[0] && z === b[1]) return true; for (const [dx, dz] of DIRS) { const nx = x + dx, nz = z + dz, k = nx + "," + nz; if (!seen.has(k) && free(r, nx, nz)) { seen.add(k); todo.push([nx, nz]); } } }
  return false;
}
export function beam(r: Room): { lit: Cell[]; hit: boolean } {
  let [x, z] = r.lamp!.at, [dx, dz] = r.lamp!.dir; const lit: Cell[] = []; let hit = false;
  for (let n = 0; n < r.w * r.d * 2; n++) { x += dx; z += dz; if (x < 0 || z < 0 || x >= r.w || z >= r.d) break; if (r.walls.some((p) => p[0] === x && p[1] === z)) break; lit.push([x, z]);
    if (r.crystal![0] === x && r.crystal![1] === z) { hit = true; break; }
    const m = (r.mirrors || []).find((q) => q.at[0] === x && q.at[1] === z); if (m) { const t = ((m.turn % 4) + 4) % 4; if (t === 0) [dx, dz] = [dz, dx]; else if (t === 1) [dx, dz] = [-dz, -dx]; else if (t === 2) break; } }
  return { lit, hit };
}
function line(r: Room): boolean {
  const cells = new Set<string>(); for (const p of r.line || []) cells.add(p.join(",")); for (const p of r.crates || []) cells.add(p.join(","));
  const seen = new Set([r.source!.join(",")]), todo: Cell[] = [r.source!];
  while (todo.length) { const [x, z] = todo.pop()!; for (const [dx, dz] of DIRS) { const nx = x + dx, nz = z + dz, k = nx + "," + nz; if (nx === r.target![0] && nz === r.target![1]) return true; if (!seen.has(k) && cells.has(k)) { seen.add(k); todo.push([nx, nz]); } } }
  return false;
}
export function done(r: Room & { across?: boolean }): boolean {
  if (r.mech === "plates") return r.plates!.every((p) => r.crates!.some((c) => eq(c, p)));
  if (r.mech === "beams") return beam(r).hit; if (r.mech === "burn" || r.mech === "chain") return line(r); return !!r.across;
}
/** The moves that solve a room (breadth-first over pushes or over mirror turns), or null when it cannot be solved. */
export function solve(def: Room, limit = 20000): Move[] | null {
  const r: Room = JSON.parse(JSON.stringify(def));
  if (r.mech === "beams") { const n = r.mirrors!.length, total = 4 ** n; for (let c = 0; c < total; c++) { let v = c; const turns: number[] = []; for (let i = 0; i < n; i++) { turns.push(v % 4); v = Math.floor(v / 4); } r.mirrors!.forEach((m, i) => (m.turn = turns[i])); if (beam(r).hit) { const moves: Move[] = []; def.mirrors!.forEach((m, i) => { let k = (((turns[i] - m.turn) % 4) + 4) % 4; while (k-- > 0) moves.push({ turn: i }); }); return moves; } } return null; }
  if (r.mech === "platforms") { const p = r.platform; return p && p.ends[0] <= r.pit![0] - 1 && p.ends[1] >= r.pit![1] + 1 && p.wait >= 1 && p.speed > 0 ? [{ ride: true }] : null; }
  type S = { hero: Cell; crates: Cell[] }; const sig = (s: S) => s.hero.join(",") + "|" + s.crates.map((c) => c.join(",")).sort().join(";");
  const start: S = { hero: r.door, crates: r.crates! }, seen = new Set([sig(start)]), q: { s: S; moves: Move[] }[] = [{ s: start, moves: [] }];
  while (q.length && seen.size < limit) { const { s, moves } = q.shift()!; const st: Room = { ...r, crates: s.crates }; if (done(st)) return moves;
    s.crates.forEach((c, i) => { for (const [dx, dz] of DIRS) { const stand: Cell = [c[0] - dx, c[1] - dz], to: Cell = [c[0] + dx, c[1] + dz]; if (!free(st, stand[0], stand[1]) || !free(st, to[0], to[1], i)) continue; if (!reach(st, s.hero, stand)) continue;
        const crates = s.crates.map((q2, j) => (j === i ? to : q2)), ns: S = { hero: c.slice() as Cell, crates }, k = sig(ns); if (seen.has(k)) continue; seen.add(k); q.push({ s: ns, moves: [...moves, { push: i, dir: [dx, dz], stand }] }); } }); }
  return null;
}

const NAMES: Record<Mech, string[]> = { plates: ["the weighing hall", "the room of stones"], beams: ["the hall of mirrors", "the lantern room"], burn: ["the kindling vault", "the ember room"], chain: ["the spark chamber", "the copper hall"], platforms: ["the drifting floor", "the chasm room"] };

/** Makes a room of one idea from a seed and proves it can be solved; tries other seeds until one can (or gives null after 40). */
export function makeRoom(mech: Mech, seed: number, id = `room-${mech}-${seed}`): Room | null {
  for (let t = 0; t < 40; t++) { const R = rng(seed * 97 + t * 13 + mech.length), w = 7, d = 9, door: Cell = [3, 0], chest: Cell = [3, d - 1], name = NAMES[mech][Math.floor(R() * 2)];
    const base: Room = { id, mech, w, d, door, chest, walls: [], name };
    let r: Room | null = null;
    if (mech === "plates") { const pick = (): Cell => [1 + Math.floor(R() * (w - 2)), 2 + Math.floor(R() * (d - 4))]; const plates = [pick(), pick()], crates = [pick(), pick()]; if (eq(plates[0], plates[1]) || eq(crates[0], crates[1]) || plates.some((p) => crates.some((c) => eq(c, p)))) continue; const walls: Cell[] = R() < 0.5 ? [[Math.floor(R() * w), 4]] : []; r = { ...base, plates, crates, walls }; }
    if (mech === "beams") { const crystal: Cell = [1 + Math.floor(R() * (w - 2)), d - 2], m1: Cell = [1 + Math.floor(R() * (w - 2)), 3], m2: Cell = [crystal[0], m1[1]]; if (eq(m1, m2)) continue; r = { ...base, lamp: { at: [-1, 3], dir: [1, 0] }, mirrors: [{ at: m1, turn: Math.floor(R() * 4) }, { at: m2, turn: Math.floor(R() * 4) }], crystal }; if (beam(r).hit) continue; /* already lit: no puzzle */ }
    if (mech === "burn" || mech === "chain") { /* a line of fuel (or metal) from the brazier (or spark) on the left wall to the barrier (or switch) on the right, with one gap; the crate (or block) waits two cells before the gap, so two pushes carry it in */
      const z = 3 + Math.floor(R() * 2), source: Cell = [0, z], target: Cell = [w - 1, z + 2], gap = 2 + Math.floor(R() * (w - 4)), ln: Cell[] = [];
      for (let x = 1; x < w - 1; x++) if (x !== gap) ln.push([x, z]); ln.push([w - 2, z + 1], [w - 2, z + 2]);
      r = { ...base, line: ln, source, target, crates: [[gap, z - 2]] }; }
    if (mech === "platforms") { const pit: [number, number] = [3, 5]; r = { ...base, pit, platform: { x: 3, ends: [2, 6], speed: 1.6 + R() * 0.8, wait: 1.4 + R() * 0.6 } }; }
    if (r && solve(r)) { const moves = solve(r)!; if (r.mech !== "platforms" && moves.length < 1) continue; return r; } }
  return null;
}
