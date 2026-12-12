/* Front K10: kit 10, the mini MOBA (docs/loop/market.md section 6).
 *
 * Two bases at opposite corners, one lane (a duel) or three lanes with a jungle between, towers along each lane, a core in each base, jungle
 * camps with buffs, laid around the world's start on its own ground and cleared so the lanes read from above. The heroes, abilities, minion
 * waves, towers, shop, bots and the match are the engine's (engine/src/99990m-moba.js: pkMobaSim headless, pkMobaWorld in a world, pkMobaNet
 * shared through the session). The camera looks down at an angle and the hero goes where the player clicks (front P's iso + click mode; it
 * never moves without input, fixer M). Original content only: references are for feel, never for names, heroes, items or maps. */
import type { Blueprint } from "@/lib/visual/blueprint";
import type { Kit } from "./index";
import { scriptOf } from "@/lib/review/eyes";
import { fieldOf } from "@/lib/visual/solver";

export type MobaTheme = "jungle" | "sky" | "neon" | "desert" | "snow" | "ruins";
export interface MobaLane { pts: [number, number][]; len: number }
export interface MobaTower { team: 0 | 1; lane: number; x: number; z: number; tier: 1 | 2 }
export interface MobaCamp { x: number; z: number; kind: "red" | "blue" | "gold"; name: string }
export interface Moba {
  theme: MobaTheme; seed: number; cx: number; cz: number; half: number;
  lanes: MobaLane[]; bases: { x: number; z: number }[]; towers: MobaTower[]; camps: MobaCamp[];
  team: 1 | 3; difficulty: "easy" | "normal" | "hard"; name: string; walkable: number;
  look: { lane: string; ground: string; teams: [string, string]; camp: string };
}

const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };

const THEMES: Record<MobaTheme, { re: RegExp; name: string; lane: string; ground: string; camp: string; camps: [string, string, string] }> = {
  jungle: { re: /\b(jungle|temple|ruins? in the jungle|rainforest|vines?)\b|djungel|tempel/, name: "the Temple of Vines", lane: "#b39a6e", ground: "#4f7a3a", camp: "#7fbf5a", camps: ["the Ember Ape", "the Moss Serpent", "a nest of stingwings"] },
  sky: { re: /\b(sky|clouds?|citadel|floating|heaven|celestial)\b|himmel|moln|citadell/, name: "the Sky Citadel", lane: "#e8e2d4", ground: "#c9d8e8", camp: "#ffe08a", camps: ["the Storm Roc", "the Cloud Wyrm", "a flock of gustlings"] },
  neon: { re: /\b(neon|cyber|arena|city|synth)\b|neonstad|cyber/, name: "the Neon Arena", lane: "#3a3f58", ground: "#22263a", camp: "#ff4fd8", camps: ["the Overclocked Sentinel", "the Glitch Hydra", "a swarm of sparkbots"] },
  desert: { re: /\b(desert|dunes?|sand|canyon|mesa)\b|öken|sand|kanjon/, name: "the Dune Basin", lane: "#d8b884", ground: "#c9a36a", camp: "#ffb35a", camps: ["the Sand Colossus", "the Glass Scorpion", "a pack of dust hounds"] },
  snow: { re: /\b(snow|ice|frozen|winter|glacier|tundra)\b|snö|is\b|frusen|vinter/, name: "the Frost Valley", lane: "#dfe6ee", ground: "#b8c8d8", camp: "#9fd8ff", camps: ["the Frost Giant", "the Ice Drake", "a pack of snow wolves"] },
  ruins: { re: /$^/, name: "the Old Field", lane: "#b8a888", ground: "#6f8a4a", camp: "#d8c46a", camps: ["the Stone Brute", "the Ember Wisp", "a band of ruin goblins"] },
};
/** The map's theme, from the words. */
export function mobaTheme(words: string): MobaTheme { const w = words.toLowerCase(); for (const k of ["neon", "sky", "snow", "desert", "jungle"] as MobaTheme[]) if (THEMES[k].re.test(w)) return k; return "ruins"; }
/** One lane and one hero a side (a duel), or three lanes and three heroes a side. */
export function mobaTeam(words: string): 1 | 3 {
  const w = words.toLowerCase();
  if (/\b(1v1|1 ?vs\.? ?1|one ?on ?one|duel|one lane|single lane|1-lane|solo lane)\b|en mot en|duell|en fil\b|enfil/.test(w)) return 1;
  return 3;
}
export const mobaDifficulty = (words: string): Moba["difficulty"] => /\b(easy|relaxed|chill|gentle|beginner)\b|lätt|enkel|nybörjar/i.test(words) ? "easy" : /\b(hard|brutal|nightmare|insane|pro)\b|svår|brutal/i.test(words) ? "hard" : "normal";

const lenOf = (p: [number, number][]) => p.reduce((a, q, i) => (i ? a + Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) : 0), 0);
/** Points every `step` metres along a polyline. */
export function resample(p: [number, number][], step = 4): [number, number][] {
  const out: [number, number][] = [p[0]]; let carry = 0;
  for (let i = 1; i < p.length; i++) { const [x0, z0] = p[i - 1], [x1, z1] = p[i], d = Math.hypot(x1 - x0, z1 - z0); let s = step - carry;
    while (s <= d) { out.push([Math.round((x0 + (x1 - x0) * s / d) * 10) / 10, Math.round((z0 + (z1 - z0) * s / d) * 10) / 10]); s += step; } carry = d - (s - step); }
  const last = p[p.length - 1]; if (Math.hypot(out[out.length - 1][0] - last[0], out[out.length - 1][1] - last[1]) > 0.5) out.push(last); return out;
}
/** The point a fraction t along a polyline. */
export function along(p: [number, number][], t: number): [number, number] {
  const L = lenOf(p) * Math.max(0, Math.min(1, t)); let acc = 0;
  for (let i = 1; i < p.length; i++) { const d = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); if (acc + d >= L) { const k = (L - acc) / (d || 1); return [Math.round((p[i - 1][0] + (p[i][0] - p[i - 1][0]) * k) * 10) / 10, Math.round((p[i - 1][1] + (p[i][1] - p[i - 1][1]) * k) * 10) / 10]; } acc += d; }
  return p[p.length - 1];
}
/** The shortest distance from a point to a polyline. */
export function laneD(p: [number, number][], x: number, z: number): number {
  let best = 1e9; for (let i = 1; i < p.length; i++) { const [ax, az] = p[i - 1], [bx, bz] = p[i], vx = bx - ax, vz = bz - az, L = vx * vx + vz * vz || 1, t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / L)); best = Math.min(best, Math.hypot(ax + vx * t - x, az + vz * t - z)); } return best;
}

/** The map's shape around a centre: bases at opposite corners, the lanes between them, towers at 22 % and 40 % of each lane from each base,
    jungle camps in the two triangles between the side lanes and the middle (three lanes only). */
function layout(cx: number, cz: number, H: number, team: 1 | 3, theme: MobaTheme, flip = false) {
  const T = THEMES[theme]; let bases: { x: number; z: number }[], raw: [number, number][][];
  if (team === 1) { bases = [{ x: cx - H, z: cz }, { x: cx + H, z: cz }]; raw = [[[cx - H, cz], [cx + H, cz]]]; }
  else { const a = H * 0.8; bases = [{ x: cx - a, z: cz + a }, { x: cx + a, z: cz - a }];
    raw = [[[cx - a, cz + a], [cx - a, cz - a], [cx + a, cz - a]], [[cx - a, cz + a], [cx + a, cz - a]], [[cx - a, cz + a], [cx + a, cz + a], [cx + a, cz - a]]]; }
  const lanes: MobaLane[] = raw.map((p) => { const pts = resample(p); return { pts, len: Math.round(lenOf(pts)) }; });
  const towers: MobaTower[] = [];
  lanes.forEach((L, li) => { for (const [t, tier] of [[0.22, 2], [0.4, 1]] as [number, 1 | 2][]) { const p0 = along(L.pts, t), p1 = along(L.pts, 1 - t); towers.push({ team: 0, lane: li, x: p0[0], z: p0[1], tier }); towers.push({ team: 1, lane: li, x: p1[0], z: p1[1], tier }); } });
  const camps: MobaCamp[] = team === 1 ? [] : [
    { x: cx - H * 0.42, z: cz - H * 0.12, kind: "red", name: T.camps[0] }, { x: cx + H * 0.42, z: cz + H * 0.12, kind: "red", name: T.camps[0] },
    { x: cx - H * 0.12, z: cz - H * 0.42, kind: "blue", name: T.camps[1] }, { x: cx + H * 0.12, z: cz + H * 0.42, kind: "blue", name: T.camps[1] },
    { x: cx - H * 0.5, z: cz + H * 0.25, kind: "gold", name: T.camps[2] }, { x: cx + H * 0.5, z: cz - H * 0.25, kind: "gold", name: T.camps[2] },
  ].map((c) => ({ ...c, x: Math.round(c.x * 10) / 10, z: Math.round(c.z * 10) / 10 })) as MobaCamp[];
  if (!flip) return { bases, lanes, towers, camps };
  /* the other way round: a duel's lane north to south, three lanes mirrored (the bases in the other two corners) */
  const f = (x: number, z: number): [number, number] => team === 1 ? [cx + (z - cz), cz + (x - cx)] : [x, cz - (z - cz)];
  const fp = <T extends { x: number; z: number }>(o: T): T => { const [x, z] = f(o.x, o.z); return { ...o, x, z }; };
  return { bases: bases.map(fp), lanes: lanes.map((L) => ({ ...L, pts: L.pts.map(([x, z]) => f(x, z)) })), towers: towers.map(fp), camps: camps.map(fp) };
}

/** Lays out the map for the words around the world's start: the centre is moved a little where that puts more of the lanes on dry walkable
    ground, and the map shrinks to fit the land. Everything on the lanes, the bases and the camps is cleared (buildings anywhere inside the map
    too, since they would block the fight), the world's own foes are taken out (the minions and the camps are the fight). */
export function makeMoba(bp: Blueprint, words: string, seed = hash(words)): { moba: Moba; bp: Blueprint } {
  const theme = mobaTheme(words), team = mobaTeam(words), sp = bp.spawn ?? { x: 0, z: 0 }, s = scriptOf(bp), F = s && !s.rooms?.length ? fieldOf(s) : null;
  const landHalf = F ? F.half : (bp.size || 200) / 2;
  const H0 = team === 1 ? 52 : 68, Hfit = Math.max(team === 1 ? 36 : 44, Math.min(H0, landHalf - 14));
  const wetOrOff = (x: number, z: number) => { if (Math.abs(x) > landHalf - 3 || Math.abs(z) > landHalf - 3) return true; if (!F) return false; const q = F.at(x, z); return !F.walk[q] || !!F.wet[q]; };
  const score = (cx: number, cz: number, H: number, flip: boolean, worst = false) => { const L = layout(cx, cz, H, team, theme, flip); let ok = 0, all = 0, low = 1; for (const ln of L.lanes) { let a = 0, o = 0; for (const [x, z] of ln.pts) { a++; if (!wetOrOff(x, z)) o++; } all += a; ok += o; low = Math.min(low, o / (a || 1)); } for (const b of L.bases) { all += 4; if (!wetOrOff(b.x, b.z)) ok += 4; else low = 0; } return worst ? low : 0.5 * ok / (all || 1) + 0.5 * low; };
  let best = { cx: sp.x, cz: sp.z, H: Hfit, flip: false, v: -1 };
  for (const H of [Hfit, Hfit * 0.85, Hfit * 0.72]) { if (H < 34) continue;
    for (const flip of [false, true]) for (let k = 0; k < 17; k++) { const a = k === 0 ? 0 : ((k - 1) % 8) * Math.PI / 4, d = k === 0 ? 0 : k <= 8 ? 14 : 26, cx = Math.round(sp.x + Math.cos(a) * d), cz = Math.round(sp.z + Math.sin(a) * d), v = score(cx, cz, H, flip) - (H < Hfit ? 0.02 : 0) - d * 0.0004; if (v > best.v + 1e-6) best = { cx, cz, H, flip, v }; }
    if (best.v >= 0.97) break; }
  const L = layout(best.cx, best.cz, best.H, team, theme, best.flip), T = THEMES[theme];
  const M: Moba = { theme, seed, cx: best.cx, cz: best.cz, half: Math.round(best.H), lanes: L.lanes, bases: L.bases, towers: L.towers, camps: L.camps, team, difficulty: mobaDifficulty(words), name: T.name, walkable: Math.round(score(best.cx, best.cz, best.H, best.flip, true) * 1000) / 1000,
    look: { lane: T.lane, ground: T.ground, teams: ["#4aa8ff", "#ff5a5a"], camp: T.camp } };
  /* readable from above and free to fight in: nothing stands inside the map; plants only off the lanes, bases and camps; no props on them */
  const box = best.H + 6, inMap = (x: number, z: number) => Math.abs(x - best.cx) < box && Math.abs(z - best.cz) < box;
  const onWay = (x: number, z: number, pad: number) => M.lanes.some((ln) => laneD(ln.pts, x, z) < 3 + pad) || M.bases.some((b) => Math.hypot(b.x - x, b.z - z) < 9 + pad) || M.camps.some((c) => Math.hypot(c.x - x, c.z - z) < 4 + pad) || M.towers.some((t) => Math.hypot(t.x - x, t.z - z) < 2.5 + pad);
  const structures = (bp.structures || []).filter((q) => !inMap(q.x, q.z));
  const vegetation = (bp.vegetation || []).map((v) => ({ ...v, spots: ((v as { spots?: number[][] }).spots || []).filter((p) => !onWay(p[0], p[1], 2.5)) })) as Blueprint["vegetation"];
  const props = (bp.props || []).filter((q) => !inMap(q.x, q.z) || !onWay(q.x, q.z, 2));
  const life = bp.life ? { ...bp.life, foes: [] } : bp.life;
  return { moba: M, bp: { ...bp, structures, vegetation, props, life } as Blueprint };
}

export const MOBA_WORDS = /\b(moba|mobas|lane battle|lane duel|three[- ]lane|3[- ]lane|towers and minions|minions and towers|push (?:the )?lanes?|destroy (?:the|their) (?:core|nexus|base)|lanes? (?:of|with) (?:mages|heroes|champions))\b|trefilig|tre filer|filstrid|minioner/i;

export const MOBA: Omit<Kit, "id" | "apply"> & { id: "moba"; apply(bp: Blueprint, words: string): Blueprint } = {
  id: "moba", n: 10, name: "Mini MOBA",
  needs: ["one or three lanes between two bases", "towers along the lanes and a core in each base", "six heroes with four abilities each", "minion waves every 30 s", "last-hit gold and levels to 12", "a shop of twelve items", "jungle camps with buffs", "bots for allies and enemies", "a top-down click-to-move camera"],
  space: "arena",
  controller: { mode: "iso", move: "click", abilities: "Q W E R at the pointer", levelUp: "Ctrl + Q W E R", shop: "keys 1 to 0, - and = in the base", score: "Tab" },
  hud: ["team kills and time", "ability bar with cooldowns", "health, mana, level and gold", "shop in the base", "scoreboard", "end screen"],
  feel: [
    { id: "skillshot", says: "skillshots hit what they show", test: "tests/k10-sim.test.ts" },
    { id: "waves", says: "minion waves every 30 s per lane", test: "tests/k10-sim.test.ts" },
    { id: "length", says: "a 3v3 bot match ends in 10 to 15 minutes with a winner", test: "tests/k10-sim.test.ts" },
    { id: "skill", says: "a good player beats easy bots in 1v1", test: "tests/k10-sim.test.ts" },
  ],
  words: MOBA_WORDS,
  apply(bp, words) { const r = makeMoba(bp, words); return { ...r.bp, kit: "moba", moba: r.moba, spawn: { ...(r.bp.spawn || { x: 0, z: 0 }), x: r.moba.bases[0].x, z: r.moba.bases[0].z }, playMode: { camera: "iso", move: "click", aim: "cursor", hero: "figure", hud: ["hint"], dist: 30 } } as Blueprint; },
};
