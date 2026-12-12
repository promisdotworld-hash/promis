/* 12 Dec 2026, the owner ("vi måste kunna göra alla typer utav spel som är intressant"): five more kinds of game. The server only names
 * the kit and its small plan; the engine (engine/src/99990n-new-kits.js) lays everything out on level ground it measures itself, so any
 * world becomes that game. Original content only. */
import type { Blueprint } from "@/lib/visual/blueprint";
import type { Kit, KitKey } from "./index";

const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
const num = (words: string, re: RegExp, d: number, lo: number, hi: number) => { const m = re.exec(words); const n = m ? parseInt(m[1], 10) : NaN; return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : d; };
type K<I extends string> = Omit<Kit, "id" | "apply"> & { id: I; apply(bp: Blueprint, words: string): Blueprint };

export const STEALTH_KEYS: KitKey[] = [{ key: "C", does: "crouch, harder to see", code: "KeyC", tap: true, label: "Crouch" }, { key: "E", does: "take the intel", code: "KeyE", tap: true, label: "Take" }];
export const STEALTH: K<"stealth"> = {
  id: "stealth", n: 13, name: "Stealth infiltration", space: "open",
  needs: ["guards on patrol with lantern cones", "line of sight over the land", "a suspicion meter", "intel to take", "a way out", "checkpoints"],
  controller: { profile: "adventurer" }, hud: ["intel count", "suspicion meter"], keys: STEALTH_KEYS,
  feel: [{ id: "sneak", says: "a crouched hero passes behind a guard unseen; standing in its cone it is caught in about a second", test: "tests/new-kits.test.ts" }],
  words: /\b(stealth|sneak(?:ing)?|infiltrat\w*|heist|spy|assassin|thief|burglar|undetected|guards? patrol\w*)\b|smyg|spion|kupp|tjuv/i,
  apply: (bp, words) => ({ ...bp, kit: "stealth", stealth: { seed: hash(words), intel: num(words, /(\d+)\s+(?:intel|documents?|secrets?|files?)/i, 3, 2, 5), guards: num(words, /(\d+)\s+guards?/i, 5, 3, 9) } } as Blueprint),
};
export const SOCCER_KEYS: KitKey[] = [{ key: "F", does: "kick toward the red goal", code: "KeyF", tap: true, label: "Kick" }, { key: "Space", does: "jump", code: "Space" }];
export const SOCCER: K<"soccer"> = {
  id: "soccer", n: 14, name: "Football match", space: "arena",
  needs: ["a level pitch with lines and goals", "a ball with bounce and roll", "two teams of three with a keeper", "kick and dribble", "score and a match clock"],
  controller: { profile: "adventurer" }, hud: ["score", "match clock"], keys: SOCCER_KEYS,
  feel: [{ id: "goal", says: "a kick from the box at an open goal scores", test: "tests/new-kits.test.ts" }],
  words: /\b(soccer|football(?! field of)|futbol|penalt(?:y|ies)|striker|goalkeeper|five[- ]a[- ]side|ball game|sports? game)\b|fotboll|straff|målvakt/i,
  apply: (bp, words) => ({ ...bp, kit: "soccer", soccer: { seed: hash(words) } } as Blueprint),
};
export const BUILDER_KEYS: KitKey[] = [{ key: "Q", does: "pick the next building", code: "KeyQ", tap: true, label: "Next" }, { key: "F", does: "build it ahead of you", code: "KeyF", tap: true, label: "Build" }, { key: "1 to 5", does: "house, farm, mill, quarry, market" }];
export const BUILDER: K<"builder"> = {
  id: "builder", n: 15, name: "Town and city builder", space: "open",
  needs: ["a build grid on level ground", "a placement ghost", "wood, stone, food and gold", "people who come for homes and food", "goals that grow the town"],
  controller: { profile: "adventurer" }, hud: ["resources", "people", "goal", "building to place"], keys: BUILDER_KEYS,
  feel: [{ id: "grow", says: "a house, a farm and a mill make a town that grows within two minutes", test: "tests/new-kits.test.ts" }],
  words: /\b(city[- ]?build\w*|town[- ]?build\w*|colony[- ]?sim\w*|settlement builder|build (?:a|your|my) (?:own )?(?:\w+ )?(?:town|city|village|kingdom|colony)|base[- ]?build\w*|strategy game|tycoon|empire)\b|stadsbygg|bygg (?:en|din|min) (?:stad|by)|strategispel/i,
  apply: (bp, words) => ({ ...bp, kit: "builder", builder: { seed: hash(words) } } as Blueprint),
};
export const FLIGHT_KEYS: KitKey[] = [{ key: "W S", does: "dive, climb" }, { key: "A D", does: "bank" }, { key: "Space", does: "boost", code: "Space" }];
export const FLIGHT: K<"flight"> = {
  id: "flight", n: 16, name: "Flight course", space: "open",
  needs: ["the hero flies (play mode fly)", "a ring course in the sky", "stars off the line", "a clock"],
  controller: { mode: "fly" }, hud: ["ring count", "stars", "clock"], keys: FLIGHT_KEYS,
  feel: [{ id: "rings", says: "rings come in order, each reachable from the last", test: "tests/new-kits.test.ts" }],
  words: /\b(flight|flying game|fly (?:a|the|your) (?:plane|jet|glider|dragon)|pilot|air ?race|sky ?race|dogfight|aerobatic\w*|dragon ?rider)\b|flyg(?:spel|plan|a)|pilot/i,
  apply: (bp, words) => ({ ...bp, kit: "flight", flight: { seed: hash(words), rings: num(words, /(\d+)\s+rings?/i, 14, 8, 24) }, playMode: { camera: "chase", move: "fly", aim: "camera", hero: "vehicle", hud: [], vehicle: { kind: /dragon/i.test(words) ? "dragon" : /glider/i.test(words) ? "glider" : "plane" } } } as unknown as Blueprint),
};
export const SURVIVAL_KEYS: KitKey[] = [{ key: "F", does: "gather, strike", code: "KeyF", tap: true, label: "Gather" }, { key: "E", does: "pick berries, eat", code: "KeyE", tap: true, label: "Eat" }, { key: "C", does: "build a fire (5 wood, 2 stone)", code: "KeyC", tap: true, label: "Fire" }, { key: "B", does: "build a wall (6 wood)", code: "KeyB", tap: true, label: "Wall" }];
export const SURVIVAL: K<"survival"> = {
  id: "survival", n: 17, name: "Survival and crafting", space: "open",
  needs: ["trees, rocks and berry bushes to gather", "hunger and warmth", "fires and walls to build", "day and night", "creatures at night that fear fire"],
  controller: { profile: "adventurer" }, hud: ["health, food and warmth", "what you carry", "day and night"], keys: SURVIVAL_KEYS,
  feel: [{ id: "night", says: "a player with a fire lives through the first night", test: "tests/new-kits.test.ts" }],
  words: /\b(survival|survive in the wild|crafting|craft (?:tools|weapons)|gather (?:wood|resources)|stranded|castaway|wilderness survival|shipwrecked)\b|överlevnad|hantverk|strandsatt/i,
  apply: (bp, words) => ({ ...bp, kit: "survival", survival: { seed: hash(words) } } as Blueprint),
};
export const PUZZLE_KEYS: KitKey[] = [{ key: "W A S D", does: "walk into a stone to push it" }, { key: "R", does: "reset the puzzle", code: "KeyR", tap: true, label: "Reset" }];
export const PUZZLE: K<"puzzle"> = {
  id: "puzzle", n: 18, name: "Push-stone puzzles", space: "rooms",
  needs: ["a walled puzzle floor on level ground", "stones pushed one cell at a time", "glowing plates", "three puzzles that each can be solved", "a reset"],
  controller: { profile: "adventurer" }, hud: ["puzzle count"], keys: PUZZLE_KEYS,
  feel: [{ id: "solve", says: "each puzzle is solved by pushes from the start", test: "tests/new-kits.test.ts" }],
  words: /\b(puzzles?|sokoban|push(?:ing)? (?:blocks|stones|boxes|crates)|brain ?teaser|logic game|escape room)\b|pussel|klurig/i,
  apply: (bp, words) => ({ ...bp, kit: "puzzle", puzzle: { seed: hash(words) } } as Blueprint),
};
export const RHYTHM_KEYS: KitKey[] = [{ key: "1", does: "left pad", code: "Digit1", tap: true, label: "1" }, { key: "2", does: "second pad", code: "Digit2", tap: true, label: "2" }, { key: "3", does: "third pad", code: "Digit3", tap: true, label: "3" }, { key: "4", does: "right pad", code: "Digit4", tap: true, label: "4" }];
export const RHYTHM: K<"rhythm"> = {
  id: "rhythm", n: 19, name: "Rhythm stage", space: "arena",
  needs: ["four pads in front of the hero", "notes that fall on the beat", "a song made in the browser", "perfect, good and miss", "combo and score"],
  controller: { profile: "adventurer" }, hud: ["score", "combo", "judgement"], keys: RHYTHM_KEYS,
  feel: [{ id: "beat", says: "a note hit on its beat scores, a late tap is a miss", test: "tests/new-kits.test.ts" }],
  words: /\b(rhythm|dance (?:game|battle|off)|music game|beat ?(?:game|em)|guitar hero|on the beat|dj game|concert game)\b|rytm|dansspel|musikspel/i,
  apply: (bp, words) => ({ ...bp, kit: "rhythm", rhythm: { seed: hash(words), bpm: num(words, /(\d{2,3})\s*bpm/i, 112, 80, 150) } } as Blueprint),
};
export const FOOTRACE: K<"footrace"> = {
  id: "footrace", n: 20, name: "Foot race", space: "course",
  needs: ["gates in a loop round the land", "three rivals that run it", "laps, places and a countdown"],
  controller: { profile: "adventurer" }, hud: ["lap", "place", "next gate"], keys: [{ key: "W A S D", does: "run through the gates in order" }, { key: "Shift", does: "sprint" }],
  feel: [{ id: "race", says: "the rivals finish the course; a player who runs the gates finishes it too", test: "tests/new-kits.test.ts" }],
  words: /\b(foot ?race|running race|marathon|sprint race|race on foot|parkour race|cross[- ]country|track and field)\b|löplopp|springa ikapp|terränglöpning/i,
  apply: (bp, words) => ({ ...bp, kit: "footrace", footrace: { seed: hash(words), laps: num(words, /(\d)\s*laps?/i, 2, 1, 4) } } as Blueprint),
};
export const FISHING_KEYS: KitKey[] = [{ key: "F", does: "cast, hook, reel", code: "KeyF", tap: true, label: "Fish" }];
export const FISHING: K<"fishing"> = {
  id: "fishing", n: 21, name: "Fishing", space: "open",
  needs: ["a pond and a jetty near the start", "cast, wait, bite, hook", "reel against line tension", "ten kinds of fish to collect"],
  controller: { profile: "adventurer" }, hud: ["fish and kinds", "line tension", "reeled in"], keys: FISHING_KEYS,
  feel: [{ id: "catch", says: "a hooked fish reeled steadily is caught; reeling too hard snaps the line", test: "tests/new-kits.test.ts" }],
  words: /\b(fishing|fish(?:ing)? game|angler|catch fish|go fishing|lure|fishing rod)\b|fiske|fiska|metspö/i,
  apply: (bp, words) => ({ ...bp, kit: "fishing", fishing: { seed: hash(words) } } as Blueprint),
};
export const NEW_KITS = { stealth: STEALTH, soccer: SOCCER, builder: BUILDER, flight: FLIGHT, survival: SURVIVAL, puzzle: PUZZLE, rhythm: RHYTHM, footrace: FOOTRACE, fishing: FISHING };
