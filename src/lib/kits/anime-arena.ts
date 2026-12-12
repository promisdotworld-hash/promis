/* Front K3: kit 3, the anime arena fighter (docs/loop/market.md section 6), and the arena it is fought in.
 *
 * A 1v1 fight in a bounded 3D arena chosen by the words: a shattered moon, a rocky plateau, a ruined city block or a temple courtyard.
 * The arena holds things that break (rocks and pillars into debris, craters on heavy hits), walls to run on where the place has them, and a
 * soft rim instead of a cliff into nothing. The fight itself (moves, energy, beams, transformation, ultimates, the rival) is the engine's
 * (engine/src/99995b-fighter.js), and the anime layer other kits can wear is engine/src/99995a-anime.js.
 * Original content only: the fighters, their names, moves, sounds and looks are Promis's own; references are for feel, never for names,
 * characters, techniques or designs. */
import type { Blueprint } from "@/lib/visual/blueprint";
import type { Kit } from "./index";

export type ArenaKind = "moon" | "plateau" | "city" | "temple" | "sky";
export interface ArenaProp { id: string; kind: "rock" | "pillar" | "wall" | "lantern" | "crate" | "statue"; x: number; z: number; r: number; h: number; hp: number; yaw: number; /** LF2: a pillar or wall already broken: drawn with a jagged top */ broken?: boolean }
export interface ArenaFighter { name: string; title: string; x: number; z: number; yaw: number; aura: string }
export interface Arena {
  kind: ArenaKind;
  /** the floor's radius in metres; the rim rises softly beyond it */ r: number;
  props: ArenaProp[];
  /** where a fighter can run along a wall: the walls among the props */ walls: string[];
  hero: ArenaFighter; rival: ArenaFighter;
  rounds: number; roundTime: number;
  /** hints for the look; the style system (front S) decides how they are drawn */ look: { ground: string; sky: string; light: string };
  /** the rival's skill: "easy" | "normal" | "hard" */ difficulty: "easy" | "normal" | "hard";
}

const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
const rnd = (seed: number) => { let a = seed || 1; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

/** The arena's kind from the words (English and Swedish); a plateau when nothing says otherwise. */
export function arenaKind(words: string): ArenaKind {
  const w = words.toLowerCase();
  /* LF2: a floating rock, an island in the sky or a ring above the clouds is the sky arena, even when it is also ruined (live: "a ruined arena on a floating rock above the clouds" got the grey city blocks) */
  if (/\bfloating (rock|island|arena|ring|platform|stone)|above the clouds|in the sky|sky (island|arena|platform)|sea of clouds|over the clouds|svävande|ovanför molnen|i himlen/.test(w)) return "sky";
  if (/\bmoon|lunar|måne|månen|asteroid|in space/.test(w) || (/\bcraters?\b|krater/.test(w) && !/wasteland|desert|spires?|needles?|mesas?|canyon|badlands|rock|ödemark|öken/.test(w))) return "moon"; /* LF6: craters in a wasteland of rock spires are battle scars, not the moon (live: a night moon for a dusty orange wasteland) */
  if (/\btemple|shrine|dojo|courtyard|monastery|tempel|gård|kloster|ninja/.test(w)) return "temple";
  if (/\bcity|street|ruins|ruined|downtown|rooftop|stad|gata|ruin/.test(w)) return "city";
  return "plateau";
}

/* Names are made from syllables, so they are Promis's own and never a known character's. */
const SYL = ["ka", "ri", "zen", "to", "mi", "ra", "sho", "en", "ai", "ku", "ro", "va", "ze", "ni", "ha", "yu", "ren", "sa", "ko", "da"];
const TITLES = ["of the Broken Sky", "the Storm Fist", "the Quiet Blade", "of the Burning Step", "the Last Ember", "of the Ninth Gate", "the Falling Star", "the Iron Wind"];
const nameOf = (R: () => number) => { const n = 2 + Math.floor(R() * 2); let s = ""; for (let i = 0; i < n; i++) s += SYL[Math.floor(R() * SYL.length)]; return s[0].toUpperCase() + s.slice(1); };

const LOOK: Record<ArenaKind, Arena["look"]> = {
  moon: { ground: "grey regolith with craters", sky: "black with stars and a large planet low on the horizon", light: "hard white sun" },
  plateau: { ground: "red-brown rock with dust", sky: "wide blue with tall clouds", light: "warm afternoon" },
  city: { ground: "cracked asphalt and broken paving", sky: "hazy dusk orange", light: "low sun through smoke" },
  temple: { ground: "worn stone flags with moss in the joints", sky: "pale morning with drifting petals", light: "soft gold" },
  sky: { ground: "pale cracked stone ring on a floating rock", sky: "open sky over a sea of clouds", light: "bright high sun" },
};

/** Lays out an arena for the words: props spread on the floor clear of the two starts and of each other, walls where the place has them. */
export function makeArena(words: string, seed = hash(words)): Arena {
  const kind = arenaKind(words), R = rnd(seed), r = kind === "moon" ? 38 : kind === "city" ? 30 : kind === "temple" ? 26 : kind === "sky" ? 28 : 34;
  const props: ArenaProp[] = [], hero = { x: 0, z: -r * 0.32 }, rival = { x: 0, z: r * 0.32 };
  const clear = (x: number, z: number, rr: number) => Math.hypot(x - hero.x, z - hero.z) > rr + 5 && Math.hypot(x - rival.x, z - rival.z) > rr + 5 && props.every((p) => Math.hypot(p.x - x, p.z - z) > p.r + rr + 2.2);
  const add = (kind2: ArenaProp["kind"], n: number, rr: [number, number], hh: [number, number], hp: number, band: [number, number]) => {
    for (let i = 0, tries = 0; i < n && tries < 400; tries++) {
      const a = R() * Math.PI * 2, d = r * (band[0] + R() * (band[1] - band[0])), x = Math.cos(a) * d, z = Math.sin(a) * d, pr = rr[0] + R() * (rr[1] - rr[0]);
      if (!clear(x, z, pr)) continue;
      props.push({ id: `${kind2}-${props.length}`, kind: kind2, x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10, r: Math.round(pr * 10) / 10, h: Math.round((hh[0] + R() * (hh[1] - hh[0])) * 10) / 10, hp, yaw: Math.round(R() * 628) / 100 }); i++;
    }
  };
  if (kind === "moon") { add("rock", 9, [1.2, 3], [1.2, 3.5], 260, [0.15, 0.9]); add("pillar", 3, [0.9, 1.4], [5, 9], 420, [0.3, 0.8]); }
  else if (kind === "plateau") { add("rock", 8, [1.4, 3.2], [1.5, 4], 300, [0.15, 0.9]); add("pillar", 4, [1, 1.6], [6, 11], 450, [0.35, 0.85]); }
  else if (kind === "city") { add("wall", 6, [3.5, 6], [4, 8], 600, [0.55, 0.92]); add("crate", 6, [0.7, 1.1], [0.9, 1.6], 120, [0.2, 0.8]); add("pillar", 3, [0.6, 0.9], [4, 6], 300, [0.2, 0.7]); }
  else if (kind === "sky") { add("pillar", 7, [0.8, 1.2], [2.5, 7], 380, [0.55, 0.88]); add("rock", 6, [0.9, 1.8], [0.8, 1.8], 220, [0.2, 0.85]); add("statue", 1, [1.1, 1.4], [2.5, 3.5], 480, [0.85, 0.92]); for (const p of props) if (p.kind === "pillar" && R() < 0.6) p.broken = true; /* LF2: a row of broken pillars and rubble on the cracked ring */ }
  else { add("wall", 4, [4, 7], [3.5, 5], 650, [0.75, 0.95]); add("pillar", 6, [0.6, 0.9], [4.5, 6.5], 320, [0.4, 0.75]); add("lantern", 4, [0.5, 0.7], [1.6, 2.2], 90, [0.2, 0.6]); add("statue", 1, [1.2, 1.5], [3, 4], 500, [0, 0.12]); }
  const aura = ["gold", "azure", "crimson", "violet", "white", "emerald"], a1 = Math.floor(R() * aura.length), a2 = (a1 + 1 + Math.floor(R() * (aura.length - 1))) % aura.length;
  const w = words.toLowerCase(), difficulty: Arena["difficulty"] = /\beasy|lätt|gentle|casual/.test(w) ? "easy" : /\bhard|brutal|svår|tough|master/.test(w) ? "hard" : "normal";
  return {
    kind, r, props, walls: props.filter((p) => p.kind === "wall").map((p) => p.id),
    hero: { name: nameOf(R), title: TITLES[Math.floor(R() * TITLES.length)], x: hero.x, z: hero.z, yaw: 0, aura: aura[a1] },
    rival: { name: nameOf(R), title: TITLES[Math.floor(R() * TITLES.length)], x: rival.x, z: rival.z, yaw: Math.PI, aura: aura[a2] },
    rounds: 3, roundTime: 99, look: LOOK[kind], difficulty,
  };
}

export const ARENA: Kit = {
  id: "anime-arena", n: 3, name: "Anime arena fighter",
  needs: ["arena with things that break", "lock-on camera", "dash, air dash, flight, teleport dodge, wall run", "combos with launchers and air juggles", "energy, shots, beams and beam clashes", "transformation", "ultimates with cut-ins", "a rival AI", "rounds"],
  space: "arena",
  controller: { mode: "arena", lockOn: true, flight: true },
  hud: ["two health bars", "energy bars", "round timer", "round dots", "name cards"],
  feel: [
    { id: "combo", says: "a 5-hit combo with a launcher lands on the rival", test: "tests/k3-fight.test.ts" },
    { id: "clash", says: "a beam clash resolves by input within 5 s", test: "tests/k3-fight.test.ts" },
    { id: "ultimate", says: "an ultimate plays in under 4 s", test: "tests/k3-fight.test.ts" },
    { id: "hitstop", says: "hit-stop between 60 and 80 ms", test: "tests/k3-fight.test.ts" },
    { id: "rival", says: "on normal the rival wins 20 to 80 percent against an average player", test: "tests/k3-rival.test.ts" },
  ],
  words: /\b(anime fight|anime fighting|arena fight|fighting game|fighter|duel|1v1|one on one|versus|beam clash|martial arts tournament)\b|animefight|duell|kampspel|slagsmål/i,
  apply(bp, words) { return { ...bp, kit: "anime-arena", arena: makeArena(words) } as Blueprint; },
};
