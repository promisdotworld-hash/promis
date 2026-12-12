/* Front K8: kit 8, tower defence (docs/loop/market.md section 6).
 *
 * Defend the thing the words name (the crystal, the gate, the well) at the world's start: one or two lanes walk from spawn gates out on the land
 * to it, bending round water and cliffs (a shortest walk over the relation solver's field), readable from above (nothing stands or grows on
 * them), with build spots beside them. The towers, the waves and the gold are the engine's (engine/src/99990t-towers.js: pkTowersSim headless,
 * pkTowersWorld in a world). The camera looks down at an angle (front P's iso play mode). Original content only: references are for feel,
 * never for names, towers, foes or maps. */
import type { Blueprint } from "@/lib/visual/blueprint";
import type { Kit } from "./index";
import { scriptOf } from "@/lib/review/eyes";
import { fieldOf } from "@/lib/visual/solver";

export type TowersPlace = "canyon" | "castle" | "forest" | "snow" | "cave" | "scifi" | "grave" | "candy" | "field";
export interface Lane { pts: [number, number][]; len: number; gate: [number, number] }
export interface Spot { x: number; z: number; lane: number; cover: number }
export interface Towers {
  place: TowersPlace; seed: number; core: { x: number; z: number; name: string }; lanes: Lane[]; spots: Spot[]; width: number;
  waves: number; difficulty: "easy" | "normal" | "hard"; name: string;
  /** what the foes are called (plural) and each kind's name: runner, armoured, flyer, splitter, boss */ foeWord: string; foeNames: string[];
  look: { path: string; foes: string[]; gate: string; core: string; foeShape: "walker" | "blob" | "bot" };
}

const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
const rng = (seed: number) => { let s = (seed >>> 0) || 1; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

const PLACES: Record<TowersPlace, { re: RegExp; foeWord: string; names: string[]; foes: string[]; path: string; gate: string; core: string; shape: Towers["look"]["foeShape"] }> = {
  canyon: { re: /\b(canyon|desert|dune|mesa|sand|wasteland)\b|kanjon|öken/, foeWord: "goblins", names: ["scurrier", "shieldback", "kite rider", "splitskull", "the Rust Chieftain"], foes: ["#8fb35a", "#6f7d4a", "#c9a14a", "#a8c35a", "#5e6b32"], path: "#c9a273", gate: "#7a5536", core: "#7fe0ff", shape: "walker" },
  castle: { re: /\b(castle|keep|fort|fortress|walls?|gate|kingdom|medieval|knights?)\b|borg|slott|fästning/, foeWord: "raiders", names: ["skirmisher", "ironhide", "bat rider", "twinblade", "the Black Warlord"], foes: ["#b07a5a", "#6d6f78", "#7a5ea8", "#a85a5a", "#3a3238"], path: "#a8987f", gate: "#5b5048", core: "#ffd76a", shape: "walker" },
  forest: { re: /\b(forest|woods|jungle|grove|swamp|marsh)\b|skog|djungel|träsk/, foeWord: "thornlings", names: ["thornling", "barkback", "moth swarm", "seedpod", "the Bramble King"], foes: ["#7fb45a", "#6a5232", "#d8c46a", "#a3c85a", "#3e5a2a"], path: "#9a7a52", gate: "#5a4630", core: "#9fffb0", shape: "walker" },
  snow: { re: /\b(snow|ice|frozen|winter|tundra|arctic)\b|snö|frusen|vinter/, foeWord: "frostlings", names: ["frostling", "ice hulk", "snow owl", "shardling", "the White Hunger"], foes: ["#cfe8ff", "#9fc2e0", "#ffffff", "#bfe0ff", "#7fa6c8"], path: "#d8dde4", gate: "#7f8a96", core: "#9fd8ff", shape: "walker" },
  cave: { re: /\b(cave|cavern|crystal cave|mine|underground|grotto)\b|grotta|gruva/, foeWord: "slimes", names: ["skitter slime", "boulder slime", "glow bat", "pop slime", "the Gloam Heart"], foes: ["#6fe0c9", "#4aa6b8", "#c8a0ff", "#9be06f", "#2f6f7a"], path: "#6f6a74", gate: "#4a4652", core: "#c8a0ff", shape: "blob" },
  scifi: { re: /\b(sci-?fi|space|station|alien|planet|robot|drone|mars|moon|colony|reactor)\b|rymd|planet|robot/, foeWord: "drones", names: ["dart drone", "hull drone", "hover drone", "split drone", "the Rust Warden"], foes: ["#c9d2dc", "#8a96a6", "#7fe0ff", "#e0c87f", "#4a5462"], path: "#9aa4b0", gate: "#55606e", core: "#7fffd4", shape: "bot" },
  grave: { re: /\b(grave|graveyard|cemetery|crypt|haunted|undead|bones?|skeletons?)\b|kyrkog|grav|spök|skelett/, foeWord: "skeletons", names: ["rattler", "ossuary brute", "wisp", "bonepile", "the Lantern Saint"], foes: ["#e6e0cf", "#b8b09a", "#9fd8ff", "#d8cfb8", "#6a6458"], path: "#8a8270", gate: "#4a4640", core: "#ffcf6a", shape: "walker" },
  candy: { re: /\b(candy|sweet|sugar|gingerbread|cake)\b|godis|pepparkak/, foeWord: "gummies", names: ["gummy", "fudge brute", "cotton puff", "jelly twin", "the Sour Queen"], foes: ["#ff8ac8", "#a8643a", "#ffe0f4", "#7af0c8", "#c83a7a"], path: "#f4c8a0", gate: "#c87a5a", core: "#ff6ab0", shape: "blob" },
  field: { re: /$^/, foeWord: "goblins", names: ["scurrier", "shieldback", "kite rider", "splitskull", "the Rust Chieftain"], foes: ["#8fb35a", "#6f7d4a", "#c9a14a", "#a8c35a", "#5e6b32"], path: "#b39a6e", gate: "#6a5236", core: "#7fe0ff", shape: "walker" },
};
/** The place a defence happens in, from the words (the words' own foes win: "goblins", "skeletons", "trolls"). */
export function towersPlace(words: string): TowersPlace {
  const w = words.toLowerCase(); for (const k of ["candy", "castle", "grave", "scifi", "cave", "snow", "canyon", "forest"] as TowersPlace[]) if (PLACES[k].re.test(w)) return k; return "field";
}
export const towersDifficulty = (words: string): Towers["difficulty"] => /\b(easy|relaxed|chill|gentle)\b|lätt|enkel/i.test(words) ? "easy" : /\b(hard|brutal|nightmare|insane)\b|svår|brutal/i.test(words) ? "hard" : "normal";
/** What is defended: the noun after "defend the" / "hold the" / "protect the" / "försvara", else the place's own. */
export function coreName(words: string, place: TowersPlace): string {
  const en = /\b(?:defend|protect|guard|hold|save)\s+(?:the\s+|our\s+|my\s+)?([a-z][a-z' -]{1,24}?)(?=\s+(?:from|against|in|on|at|with|before)\b|[,.!]|$)/i.exec(words);
  if (en) return `the ${en[1].trim().toLowerCase()}`;
  const sv = /\bförsvara\s+(?:den\s+|det\s+)?([a-zåäö][a-zåäö -]{1,24}?)(?=\s+(?:mot|från|i|på|vid)\b|[,.!]|$)/i.exec(words);
  const SV: Record<string, string> = { kristallen: "the crystal", porten: "the gate", slottet: "the castle", byn: "the village", brunnen: "the well", tornet: "the tower", templet: "the temple", staden: "the town", borgen: "the keep", hjärtat: "the heart", reaktorn: "the reactor" };
  if (sv) { const n = sv[1].trim().toLowerCase(); return SV[n] ?? n; }
  return place === "castle" ? "the castle gate" : place === "scifi" ? "the reactor" : place === "candy" ? "the sugar heart" : place === "grave" ? "the lantern shrine" : "the crystal";
}
/** The words' own foes ("goblins", "skeletons", "troll", "zombies") name the horde. */
function foeWordOf(words: string, fallback: string): string {
  const m = /\b(goblins?|orcs?|trolls?|skeletons?|zombies?|slimes?|robots?|drones?|bandits?|raiders?|wolves|spiders?|ghosts?|demons?|aliens?|imps?)\b/i.exec(words) ?? /\b(troll|skelett|zombier|spöken|vargar|robotar)\w*/i.exec(words);
  if (!m) return fallback; const w = m[1].toLowerCase(); const sv: Record<string, string> = { troll: "trolls", skelett: "skeletons", zombier: "zombies", spöken: "ghosts", vargar: "wolves", robotar: "robots" };
  return sv[w] ?? (w.endsWith("s") || w === "wolves" ? w : w + "s");
}
const lanesWanted = (words: string, seed: number) => /\b(two|2|both|twin|double)\s+(?:lanes?|paths?|roads?|sides?)\b|två\s+(?:vägar|stigar|filer)/i.test(words) ? 2 : /\b(one|single|a single)\s+(?:lane|path|road)\b|en\s+(?:väg|stig)\b/i.test(words) ? 1 : seed % 3 === 0 ? 2 : 1;

/* ---------- the lanes: a shortest walk over the field's grid, then pulled straight where the ground allows ---------- */
type F = ReturnType<typeof fieldOf>;
function walkPath(F: F, from: [number, number], to: [number, number]): [number, number][] | null {
  const n = F.n, N = n * n, a = F.at(from[0], from[1]), b = F.at(to[0], to[1]); if (!F.walk[a] || !F.walk[b]) return null;
  const g = new Float32Array(N).fill(1e9), came = new Int32Array(N).fill(-1), done = new Uint8Array(N); g[a] = 0;
  const hx = (k: number) => Math.hypot(F.xOf(k % n) - to[0], F.xOf(Math.floor(k / n)) - to[1]);
  /* a binary heap of [f, k] on the open cells */
  const hf: number[] = [], hk: number[] = [];
  const push = (f: number, k: number) => { let i = hf.length; hf.push(f); hk.push(k); while (i > 0) { const p = (i - 1) >> 1; if (hf[p] <= hf[i]) break; [hf[p], hf[i]] = [hf[i], hf[p]]; [hk[p], hk[i]] = [hk[i], hk[p]]; i = p; } };
  const pop = () => { const k = hk[0], lf = hf.pop()!, lk = hk.pop()!; if (hf.length) { hf[0] = lf; hk[0] = lk; let i = 0; for (;;) { const l = i * 2 + 1, r = l + 1; let m = i; if (l < hf.length && hf[l] < hf[m]) m = l; if (r < hf.length && hf[r] < hf[m]) m = r; if (m === i) break; [hf[m], hf[i]] = [hf[i], hf[m]]; [hk[m], hk[i]] = [hk[i], hk[m]]; i = m; } } return k; };
  push(hx(a), a);
  while (hf.length) { const k = pop(); if (k === b) break; if (done[k]) continue; done[k] = 1; const i = k % n, j = Math.floor(k / n);
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { if (!di && !dj) continue; const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= n || jj >= n) continue; const q = jj * n + ii; if (!F.walk[q] || done[q]) continue;
      if (di && dj && (!F.walk[j * n + ii] || !F.walk[jj * n + i])) continue; /* no corner cutting past water or a cliff */
      const climb = Math.abs(F.h[q] - F.h[k]), step = F.c * (di && dj ? Math.SQRT2 : 1) * (1 + (F.level[q] ? 0 : 2.5) + climb * 0.8 + (F.wd[q] < 8 ? 0.6 : 0));
      if (g[k] + step < g[q]) { g[q] = g[k] + step; came[q] = k; push(g[q] + hx(q), q); } } }
  if (came[b] < 0 && a !== b) return null; const out: [number, number][] = []; for (let k = b; k >= 0; k = came[k]) { out.push([F.xOf(k % n), F.xOf(Math.floor(k / n))]); if (k === a) break; } out.reverse(); out[0] = [from[0], from[1]]; out[out.length - 1] = [to[0], to[1]]; return out;
}
/** A straight run is clear when every point along it is walkable ground and the height changes gently. */
function clearRun(F: F, a: [number, number], b: [number, number]): boolean {
  const d = Math.hypot(b[0] - a[0], b[1] - a[1]), steps = Math.max(2, Math.ceil(d / (F.c * 0.5))); let h0 = F.h[F.at(a[0], a[1])];
  for (let s = 1; s <= steps; s++) { const t = s / steps, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t, q = F.at(x, z); if (!F.walk[q]) return false; if (Math.abs(F.h[q] - h0) > F.c * 0.9) return false; h0 = F.h[q]; } return true;
}
function pull(F: F, p: [number, number][]): [number, number][] {
  const out: [number, number][] = [p[0]]; let i = 0;
  while (i < p.length - 1) { let j = Math.min(p.length - 1, i + 12); while (j > i + 1 && !clearRun(F, p[i], p[j])) j--; out.push(p[j]); i = j; } return out;
}
/** Points every `step` metres along a polyline, so the engine and the rings read it evenly. */
function resample(p: [number, number][], step = 4): [number, number][] {
  const out: [number, number][] = [p[0]]; let carry = 0;
  for (let i = 1; i < p.length; i++) { const [x0, z0] = p[i - 1], [x1, z1] = p[i], d = Math.hypot(x1 - x0, z1 - z0); let s = step - carry;
    while (s <= d) { out.push([Math.round((x0 + (x1 - x0) * s / d) * 10) / 10, Math.round((z0 + (z1 - z0) * s / d) * 10) / 10]); s += step; } carry = d - (s - step); }
  const last = p[p.length - 1]; if (Math.hypot(out[out.length - 1][0] - last[0], out[out.length - 1][1] - last[1]) > 0.5) out.push(last); return out;
}
const lenOf = (p: [number, number][]) => p.reduce((a, q, i) => (i ? a + Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) : 0), 0);
/** The shortest distance from a point to a polyline. */
export function laneD(p: [number, number][], x: number, z: number): number {
  let best = 1e9; for (let i = 1; i < p.length; i++) { const [ax, az] = p[i - 1], [bx, bz] = p[i], vx = bx - ax, vz = bz - az, L = vx * vx + vz * vz || 1, t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / L)); best = Math.min(best, Math.hypot(ax + vx * t - x, az + vz * t - z)); } return best;
}
/** How much of the lanes a tower at (x, z) with range r covers, in metres of lane. */
export function coverOf(lanes: Lane[], x: number, z: number, r: number): number {
  let m = 0; for (const L of lanes) for (let i = 1; i < L.pts.length; i++) { const [ax, az] = L.pts[i - 1], [bx, bz] = L.pts[i], mx = (ax + bx) / 2, mz = (az + bz) / 2; if (Math.hypot(mx - x, mz - z) <= r) m += Math.hypot(bx - ax, bz - az); } return Math.round(m);
}

/** Lays out the defence for the words around the world's start: the core at the start, one or two lanes from gates out on the land (reached by a
    walk over the field, bending round water and cliffs), build spots beside them on dry ground, the lanes and spots cleared of buildings, plants
    and props (readable from above), the world's own foes taken out (the waves are the fight). Returns the plan and the cleared blueprint. */
export function makeTowers(bp: Blueprint, words: string, seed = hash(words)): { towers: Towers; bp: Blueprint } {
  const place = towersPlace(words), P = PLACES[place], sp = bp.spawn ?? { x: 0, z: 0 }, s = scriptOf(bp), F = s && !s.rooms?.length ? fieldOf(s) : null; /* a floating land (void) is walked the same way: its edge is not walkable */
  const half = F ? F.half : (bp.size || 200) / 2, r = rng(seed), want = lanesWanted(words, seed), lanes: Lane[] = [], width = 4;
  const core: [number, number] = [sp.x, sp.z];
  const dist = Math.max(55, Math.min(105, half * 0.72)), a0 = r() * Math.PI * 2;
  for (let tries = 0; lanes.length < want && tries < 36; tries++) {
    const a = a0 + (lanes.length ? Math.PI * (0.55 + r() * 0.5) : 0) + (tries % 6) * 0.45 * (tries % 2 ? 1 : -1), d = dist * (0.8 + r() * 0.3);
    let gx = core[0] + Math.cos(a) * d, gz = core[1] + Math.sin(a) * d; gx = Math.max(-half + 12, Math.min(half - 12, gx)); gz = Math.max(-half + 12, Math.min(half - 12, gz));
    if (lanes.some((L) => Math.hypot(L.gate[0] - gx, L.gate[1] - gz) < dist * 0.7)) continue;
    let pts: [number, number][] | null;
    if (F) { const raw = walkPath(F, [gx, gz], core); if (!raw || raw.length < 4) continue; pts = resample(pull(F, raw)); }
    else pts = resample([[gx, gz], [core[0] + (gx - core[0]) * 0.5 + Math.sin(a) * 12, core[1] + (gz - core[1]) * 0.5 - Math.cos(a) * 12], core]);
    /* a lane is 90 to 190 m: a longer walk keeps only its last 190 m (the gate moves in along it), a shorter one is tried elsewhere */
    if (lenOf(pts) > 190) { let acc = 0, k = pts.length - 1; while (k > 0 && acc < 190) { acc += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]); k--; } pts = pts.slice(k); gx = pts[0][0]; gz = pts[0][1]; }
    const len = lenOf(pts); if (len < (tries < 24 ? 90 : 50)) continue; lanes.push({ pts, len: Math.round(len), gate: [Math.round(gx), Math.round(gz)] });
  }
  /* no gate far out was reachable (the start is on a small island, a ledge or a shelf): the gate is the walkable ground farthest from the core
     by walking, so the lane never crosses water */
  if (!lanes.length && F) { const n = F.n, N = n * n, d = new Float32Array(N).fill(-1), qu = new Int32Array(N); let h = 0, t = 0; const c0 = F.at(core[0], core[1]); if (F.walk[c0]) { d[c0] = 0; qu[t++] = c0; }
    while (h < t) { const k = qu[h++], i = k % n, j = Math.floor(k / n); for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= n || jj >= n) continue; const q = jj * n + ii; if (d[q] >= 0 || !F.walk[q]) continue; d[q] = d[k] + F.c; qu[t++] = q; } }
    let far = -1, fd = 0; for (let k = 0; k < N; k++) if (d[k] > fd && d[k] < 230) { fd = d[k]; far = k; }
    if (far >= 0 && fd > 20) { const raw = walkPath(F, [F.xOf(far % n), F.xOf(Math.floor(far / n))], core); if (raw && raw.length > 2) { let pts = resample(pull(F, raw)); if (lenOf(pts) > 190) { let acc = 0, k = pts.length - 1; while (k > 0 && acc < 190) { acc += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]); k--; } pts = pts.slice(k); } lanes.push({ pts, len: Math.round(lenOf(pts)), gate: [Math.round(pts[0][0]), Math.round(pts[0][1])] }); } } }
  if (!lanes.length) { const gx = core[0] + dist, gz = core[1]; const pts = resample([[gx, gz], [core[0] + dist / 2, core[1] + 14], core]); lanes.push({ pts, len: Math.round(lenOf(pts)), gate: [Math.round(gx), Math.round(gz)] }); }
  /* build spots: beside each lane every ~10 m, sides alternating, on dry level ground, clear of every lane, of the core and of each other */
  const spots: Spot[] = [], okAt = (x: number, z: number) => { if (Math.abs(x) > half - 6 || Math.abs(z) > half - 6) return false; if (!F) return true; const q = F.at(x, z); return !!F.walk[q] && !!F.level[q]; };
  lanes.forEach((L, li) => { let side = li ? -1 : 1, acc = 8;
    for (let i = 1; i < L.pts.length - 1 && spots.length < 36; i++) { const [ax, az] = L.pts[i - 1], [bx, bz] = L.pts[i]; acc += Math.hypot(bx - ax, bz - az); if (acc < 8) continue;
      const dx = bx - ax, dz = bz - az, dl = Math.hypot(dx, dz) || 1, nx = -dz / dl, nz = dx / dl;
      for (const off of [5.5, 7, 4.6]) for (const sd of [side, -side]) { const x = Math.round((bx + nx * off * sd) * 10) / 10, z = Math.round((bz + nz * off * sd) * 10) / 10;
        if (!okAt(x, z) || Math.hypot(x - core[0], z - core[1]) < 7 || lanes.some((M) => laneD(M.pts, x, z) < width / 2 + 2) || spots.some((q) => Math.hypot(q.x - x, q.z - z) < 5)) continue;
        spots.push({ x, z, lane: li, cover: 0 }); acc = 0; side = -sd; break; }
      /* every other stretch a second spot faces it across the lane */
      if (acc === 0 && i % 2 === 0) for (const off of [6, 7.5]) { const sd = side, x = Math.round((bx + nx * off * sd) * 10) / 10, z = Math.round((bz + nz * off * sd) * 10) / 10; if (!okAt(x, z) || lanes.some((M) => laneD(M.pts, x, z) < width / 2 + 2) || spots.some((q) => Math.hypot(q.x - x, q.z - z) < 5) || Math.hypot(x - core[0], z - core[1]) < 7) continue; spots.push({ x, z, lane: li, cover: 0 }); break; }
      if (acc === 0) continue; } });
  /* few spots (steep or busy ground): a second pass takes walkable ground that is not level, a little farther out */
  if (spots.length < 18) { /* C15: unsettled land is no longer levelled by hamlets, so a canyon map found 12 level spots and the best plan lost every seed */ const okLoose = (x: number, z: number) => Math.abs(x) <= half - 6 && Math.abs(z) <= half - 6 && (!F || !!F.walk[F.at(x, z)]);
    lanes.forEach((L, li) => { for (let i = 2; i < L.pts.length - 1 && spots.length < 24; i += 2) { const [ax, az] = L.pts[i - 1], [bx, bz] = L.pts[i], dx = bx - ax, dz = bz - az, dl = Math.hypot(dx, dz) || 1, nx = -dz / dl, nz = dx / dl;
      for (const off of [6, 7.5, 9]) for (const sd of [1, -1]) { const x = Math.round((bx + nx * off * sd) * 10) / 10, z = Math.round((bz + nz * off * sd) * 10) / 10;
        if (!okLoose(x, z) || Math.hypot(x - core[0], z - core[1]) < 7 || lanes.some((M) => laneD(M.pts, x, z) < width / 2 + 2) || spots.some((q) => Math.hypot(q.x - x, q.z - z) < 5)) continue; spots.push({ x, z, lane: li, cover: 0 }); } } }); }
  /* still few (a lane through a busy town): dry ground near the lane's own height, whatever stands there now (cleared below) */
  if (spots.length < 10 && F) lanes.forEach((L, li) => { for (let i = 2; i < L.pts.length - 1 && spots.length < 20; i += 2) { const [ax, az] = L.pts[i - 1], [bx, bz] = L.pts[i], dx = bx - ax, dz = bz - az, dl = Math.hypot(dx, dz) || 1, nx = -dz / dl, nz = dx / dl, hl = F.h[F.at(bx, bz)];
    for (const off of [6, 8]) for (const sd of [1, -1]) { const x = Math.round((bx + nx * off * sd) * 10) / 10, z = Math.round((bz + nz * off * sd) * 10) / 10, q = F.at(x, z);
      if (Math.abs(x) > half - 6 || Math.abs(z) > half - 6 || F.wet[q] || Math.abs(F.h[q] - hl) > 2.5 || Math.hypot(x - core[0], z - core[1]) < 7 || lanes.some((M) => laneD(M.pts, x, z) < width / 2 + 2) || spots.some((q2) => Math.hypot(q2.x - x, q2.z - z) < 5)) continue; spots.push({ x, z, lane: li, cover: 0 }); } } });
  const T: Towers = { place, seed, core: { x: core[0], z: core[1], name: coreName(words, place) }, lanes, spots, width, waves: 20, difficulty: towersDifficulty(words), name: "",
    foeWord: foeWordOf(words, P.foeWord), foeNames: P.names, look: { path: P.path, foes: P.foes, gate: P.gate, core: P.core, foeShape: P.shape } };
  for (const q of spots) q.cover = coverOf(lanes, q.x, q.z, 11);
  T.name = `Hold ${T.core.name}`;
  /* readable from above: nothing stands, grows or lies on a lane, a spot or the core */
  const onWay = (x: number, z: number, pad: number) => lanes.some((L) => laneD(L.pts, x, z) < width / 2 + pad) || spots.some((q) => Math.hypot(q.x - x, q.z - z) < 2.2 + pad) || Math.hypot(x - core[0], z - core[1]) < 5 + pad;
  const structures = (bp.structures || []).filter((q) => !onWay(q.x, q.z, (q.size || 6) / 2 + 1));
  const vegetation = (bp.vegetation || []).map((v) => ({ ...v, spots: ((v as { spots?: number[][] }).spots || []).filter((p) => !onWay(p[0], p[1], 2.5)) })) as Blueprint["vegetation"];
  const props = (bp.props || []).filter((q) => !onWay(q.x, q.z, 1.5));
  const life = bp.life ? { ...bp.life, foes: [] } : bp.life;
  return { towers: T, bp: { ...bp, structures, vegetation, props, life } as Blueprint };
}

export const TOWERS_WORDS = /\b(tower defen[cs]e|td game|defend (?:the|our|my)\b|protect (?:the|our|my) \w+ (?:from|against)|hold (?:the|our) [a-z ]+ against (?:waves|the)|against waves of|waves of (?:goblins|orcs|skeletons|zombies|enemies|slimes|trolls|robots|drones|raiders)|build towers|place towers)\b|försvara\b|tornförsvar/i;

export const TOWERS: Omit<Kit, "id" | "apply"> & { id: "towers"; apply(bp: Blueprint, words: string): Blueprint } = {
  id: "towers", n: 8, name: "Tower defence",
  needs: ["lanes walked over the land to what is defended", "build spots beside them", "five towers with three tiers and a branch", "targeting modes", "escalating waves by the place", "gold, lives and an early call", "a camera that looks down at an angle"],
  space: "open",
  controller: { mode: "iso", place: "keys 1 to 5 or a click", upgrade: "U", branch: "B or N", target: "T", sell: "X", call: "G" },
  hud: ["wave, gold and lives", "wave preview", "build menu", "range ring", "tower panel", "end screen"],
  feel: [
    { id: "hit", says: "towers hit what they target, within range", test: "tests/k8-sim.test.ts" },
    { id: "good", says: "a good placement survives 20 waves on normal", test: "tests/k8-sim.test.ts" },
    { id: "bad", says: "a bad placement loses before wave 15", test: "tests/k8-sim.test.ts" },
    { id: "read", says: "every lane tile is clear and seen from the angled camera", test: "tests/k8-plan.test.ts" },
    { id: "budget", says: "200 foes within the frame budget", test: "tests/k8-sim.test.ts" },
  ],
  words: TOWERS_WORDS,
  apply(bp, words) { const r = makeTowers(bp, words); return { ...r.bp, kit: "towers", towers: r.towers, playMode: { camera: "iso", move: "walk", aim: "forward", hero: "figure", hud: ["hint"], dist: 34 } } as Blueprint; },
};
