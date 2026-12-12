import crypto from "node:crypto";

/**
 * World draw for games. Before a new game is designed, the server draws a combination the engine can build (a world form, a climate,
 * a look) and one signature mechanic, steering away from what this creator's last games used. The request always wins: a named look,
 * genre or game decides, and the draw only fills what the request leaves open. It is kept in the project's seed so the next draw differs.
 */
export interface WorldDraw { form: string; climate: string; look: string; signature: string; twist: string }

export const FORMS = ["isles", "spiral", "stairway", "halo", "round", "crescent", "ring", "twin", "ridge", "lagoon", "peninsula", "archipelago"] as const;
export const CLIMATES = ["meadow", "desert", "snow", "volcano", "swamp", "candy", "alien", "cloud", "neon", "ruins", "tropic", "autumn"] as const;
export const LOOKS = ["toon", "anime", "painted", "clean", "ink", "pixel", "psx", "synth", "noir"] as const;

/** Mechanics a whole game can be built around. Each is one thing the player does that the game is remembered for. */
export const SIGNATURES = [
  "time rewinds a few seconds on a button, so mistakes become moves",
  "gravity flips toward whatever surface the player last touched",
  "every enemy defeated leaves a platform or a bridge behind",
  "the world changes season when the player rings a bell, and each season opens other paths",
  "the player's shadow is a second character that copies moves a moment later",
  "light is health: standing in darkness drains it, lanterns and glowing creatures restore it",
  "the player swaps bodies with any creature they touch, each body moves and fights its own way",
  "islands drift on slow orbits, so routes open and close as the sky turns",
  "sound is a weapon: a shout knocks things back, a whisper sneaks past",
  "everything the player throws sticks and becomes something to stand on",
  "the floor is a rhythm: tiles pulse to the music, moving on the beat gives speed and damage",
  "a companion creature grows from what it eats and learns a new ability every stage",
  "painting surfaces changes them: blue is bouncy, red burns, green grows vines",
  "the player shrinks and grows at will, small to sneak and climb, large to smash and wade",
  "a rope or grapple swings between anything, and momentum is kept",
  "the camera is a tool: what the player photographs becomes real or vanishes",
  "two worlds overlap, and a button shifts between them, each with its own dangers and paths",
  "magnets: the player pulls and pushes metal things, enemies included",
  "weather is cast like a spell: rain grows plants, wind carries the player, lightning powers machines",
  "the player builds the level while playing, placing a limited set of blocks to reach the goal",
];
const TWISTS = [
  "a rival who races the player to every goal", "a moving home base that travels across the world", "a day and night cycle that changes which creatures come out",
  "a market whose prices shift with what the player does", "a giant creature walking slowly across the whole world", "secrets that only show in a mirror or reflection",
  "a storm front that sweeps the map and must be outrun", "a town that grows as the player brings things back", "an announcer or narrator who reacts to how the player plays",
  "collectible pieces that assemble into a final key", "a boss who appears early, escapes, and returns stronger", "co-op ghosts of earlier runs that help the player",
];

const pick = <T,>(arr: readonly T[], avoid: unknown[] = []): T => { const fresh = arr.filter((x) => !avoid.includes(x)); const pool = fresh.length ? fresh : arr; return pool[crypto.randomInt(pool.length)]; };

/** Draw a fresh combination, avoiding what the recent draws used. */
export function drawWorld(recent: (Partial<WorldDraw> | undefined)[] = []): WorldDraw {
  const r = recent.filter(Boolean) as Partial<WorldDraw>[], used = <K extends keyof WorldDraw>(k: K) => r.map((x) => x[k]).filter(Boolean);
  return { form: pick(FORMS, used("form")), climate: pick(CLIMATES, used("climate")), look: pick(LOOKS, used("look")), signature: pick(SIGNATURES, used("signature")), twist: pick(TWISTS, used("twist")) };
}

/** The draw as a brief for the designer of a new game. */
export function worldBrief(w: WorldDraw): string {
  return `WORLD DRAW (a starting point; the request outranks it). This creator's games must not repeat each other, so this combination was drawn for this one:
- Signature mechanic: ${w.signature}. Make it the game's first rule in game.rules, starting "Signature: ", and build the game around it, unless the request already gives the game a mechanic of its own (then that one is the signature, written the same way).
- World form: ${w.form} (world.shape for the engine; a floating or kit game builds that form itself). Climate: ${w.climate}. Look (art): ${w.look}. Use each one the request leaves open; a look, place or genre the request names wins.
- Twist: ${w.twist}. Use it if it fits the request, otherwise leave it.
Never fall back on the last game made: a new concept, a new world, new names.`;
}
