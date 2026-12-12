import { z } from "zod";

/**
 * GameSpec: the typed, versioned description of one playable game.
 *
 * The AI never writes free-form code that runs on our servers or in the player's browser. It writes this document,
 * and the Promis runtime (src/game/runtime) turns it into a real Phaser game from a library of tested systems:
 * movement controllers, combat, enemy behaviours, spawning, scoring, health, upgrades, level generation, touch controls.
 *
 * Every field is lenient on input: a value out of range is clamped and an unknown value falls back to a safe default,
 * so a slightly wrong answer from a model never breaks a build. Structural problems are reported by QA (src/game/qa.ts).
 */

const clamp = (min: number, max: number) => (v: number) => Math.min(max, Math.max(min, v));
export const num = (min: number, max: number, def: number) => z.coerce.number().catch(def).transform((v) => (Number.isFinite(v) ? clamp(min, max)(v) : def));
export const int = (min: number, max: number, def: number) => num(min, max, def).transform((v) => Math.round(v));
export const hex = (def: string) => z.string().trim().regex(/^#[0-9a-fA-F]{6}$/).catch(def);
const text = (max: number, def = "") => z.string().catch(def).transform((v) => v.replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max));
const id = z.string().catch("x").transform((v) => v.toLowerCase().replace(/[^a-z0-9_]/g, "_").replace(/^_+|_+$/g, "").slice(0, 32) || "x");
const list = <T extends z.ZodTypeAny>(item: T, max: number) => z.array(z.unknown()).catch([]).transform((a) => a.slice(0, max * 2).map((x) => item.safeParse(x)).filter((r) => r.success).map((r) => r.data as z.output<T>).slice(0, max));

export const SHAPES = ["circle", "square", "triangle", "diamond", "star", "hex", "blob", "ship", "slime", "bot", "gem", "coin", "heart", "skull", "tree", "rock", "crate", "flag", "portal", "orb", "fish", "bolt", "car", "ghost", "flower", "house"] as const;
export type ShapeKind = (typeof SHAPES)[number];
export const Shape = z.object({
  kind: z.enum(SHAPES).catch("circle"),
  color: hex("#7c5cff"),
  accent: hex("#ffffff"),
  eyes: z.boolean().catch(false),
}).default({});
export type Shape = z.output<typeof Shape>;

export const MODES = ["topdown", "platformer", "runner"] as const;
export const LAYOUTS = ["arena", "islands", "maze", "rooms", "platforms", "open"] as const;
export const MOTIFS = ["grass", "ocean", "space", "desert", "snow", "city", "cave", "neon", "candy", "lava", "forest", "sky"] as const;
export const ROLES = ["collectible", "enemy", "hazard", "powerup", "goal", "boss"] as const;
export const BEHAVIORS = ["none", "chase", "wander", "patrol", "turret", "orbit", "flee", "charge"] as const;
export const SPAWNS = ["start", "interval", "waves"] as const;
export const EFFECTS = ["none", "heal", "speed", "shield", "double_score", "magnet", "grow"] as const;
export const ABILITIES = ["dash", "shoot", "double_jump", "shield", "magnet"] as const;
export const GOALS = ["score", "survive", "collect_all", "reach_goal", "defeat_boss", "endless"] as const;
export const STATS = ["speed", "damage", "health", "fire_rate", "magnet", "jump"] as const;
export const TOUCH = ["joystick", "dpad", "tap", "swipe"] as const;
export const HUD = ["score", "health", "timer", "coins", "wave", "lives", "distance"] as const;

export const Point = z.object({ x: num(0, 10000, 0), y: num(0, 10000, 0) });

export const Ability = z.object({
  kind: z.enum(ABILITIES).catch("dash"),
  cooldown: num(0.05, 30, 1),
  power: num(0.1, 10, 1),
  color: hex("#ff7ab6"),
});
export type Ability = z.output<typeof Ability>;

export const Entity = z.object({
  id,
  name: text(40, "Thing"),
  role: z.enum(ROLES).catch("collectible"),
  shape: Shape,
  size: num(8, 220, 28),
  count: int(0, 120, 6),
  spawn: z.enum(SPAWNS).catch("start"),
  /** Seconds between spawns for "interval" (keeps `count` alive) and the gap between waves for "waves". */
  interval: num(0.5, 120, 4),
  behavior: z.enum(BEHAVIORS).catch("none"),
  speed: num(0, 900, 80),
  health: int(1, 5000, 1),
  damage: int(0, 500, 1),
  /** Points (collectibles, enemies when defeated) or coins when the game has a currency. */
  value: int(0, 100000, 1),
  effect: z.enum(EFFECTS).catch("none"),
  /** Seconds a power-up effect lasts. */
  duration: num(0, 120, 6),
  /** Fixed positions set in the editor. Empty means the runtime places them from the seed. */
  positions: list(Point, 120),
});
export type Entity = z.output<typeof Entity>;

export const Upgrade = z.object({
  id,
  name: text(40, "Upgrade"),
  stat: z.enum(STATS).catch("speed"),
  amount: num(0.01, 5, 0.15),
  cost: int(1, 100000, 10),
  max: int(1, 20, 5),
});
export type Upgrade = z.output<typeof Upgrade>;

export const GameSpec = z.object({
  schema: z.literal(1).catch(1),
  meta: z.object({ title: text(48, "Untitled game"), tagline: text(120), seed: int(1, 2 ** 31 - 1, 1337) }).default({}),
  mode: z.enum(MODES).catch("topdown"),
  orientation: z.enum(["landscape", "portrait", "any"]).catch("any"),
  world: z.object({
    width: int(600, 8000, 2400),
    height: int(400, 8000, 1600),
    motif: z.enum(MOTIFS).catch("grass"),
    layout: z.enum(LAYOUTS).catch("arena"),
    background: hex("#eef0ff"),
    ground: hex("#dfe6ff"),
    accent: hex("#7c5cff"),
    obstacles: z.object({ count: int(0, 160, 18), shape: Shape, size: num(16, 260, 64) }).default({}),
    /** Decoration density, 0 to 1. Decorations never collide. */
    decor: num(0, 1, 0.5),
    gravity: num(0, 3000, 1400),
  }).default({}),
  player: z.object({
    name: text(32, "Player"),
    shape: Shape,
    size: num(14, 120, 34),
    speed: num(40, 900, 240),
    jump: num(100, 1600, 620),
    health: int(1, 1000, 3),
    start: Point.optional().catch(undefined),
    abilities: list(Ability, 4),
  }).default({}),
  entities: list(Entity, 16),
  rules: z.object({
    goal: z.enum(GOALS).catch("score"),
    target: int(0, 1_000_000, 50),
    /** Seconds. 0 means no time limit. For "survive" this is the time to survive. */
    timeLimit: int(0, 3600, 0),
    lives: int(1, 9, 1),
    scoreLabel: text(16, "Score"),
    currency: text(16, ""),
    /** 0 = flat, 1 = gets hard quickly. Scales spawn rate and enemy speed over time. */
    difficultyRamp: num(0, 1, 0.3),
    /** For a "boss" entity with spawn "start" or "interval": seconds before (or between) appearances. */
    bossEvery: int(0, 3600, 0),
  }).default({}),
  progression: z.object({ upgrades: list(Upgrade, 8), levels: int(1, 20, 1) }).default({}),
  ui: z.object({
    hud: z.array(z.enum(HUD).catch("score")).catch(["score", "health"]).transform((a) => [...new Set(a)].slice(0, 6)),
    font: z.enum(["rounded", "clean", "pixel"]).catch("rounded"),
    startText: text(80, "Tap or press Space to start"),
    winText: text(80, "You win!"),
    loseText: text(80, "Game over"),
  }).default({}),
  controls: z.object({ touch: z.enum(TOUCH).catch("joystick") }).default({}),
  audio: z.object({ music: z.enum(["none", "calm", "upbeat", "tense"]).catch("upbeat"), sfx: z.boolean().catch(true) }).default({}),
  monetization: z.object({
    rewarded: z.enum(["none", "revive", "double_reward"]).catch("none"),
    interstitial: z.boolean().catch(false),
  }).default({}),
  multiplayer: z.object({
    /** Online play needs the multiplayer service (roadmap phase 3). Until then a game marked "online" runs as single player and says so. */
    mode: z.enum(["single", "online"]).catch("single"),
    maxPlayers: int(1, 100, 1),
  }).default({}),
});
export type GameSpec = z.output<typeof GameSpec>;
export type GameSpecInput = z.input<typeof GameSpec>;

export function parseSpec(raw: unknown): GameSpec { return GameSpec.parse(raw ?? {}); }

/** A small, valid game every other path can fall back to. */
export function baseSpec(seed = 1337): GameSpec {
  return parseSpec({
    meta: { title: "Untitled game", tagline: "", seed },
    player: { shape: { kind: "blob", color: "#7c5cff", accent: "#ffffff", eyes: true }, abilities: [{ kind: "dash", cooldown: 1.2, power: 1 }] },
    world: { obstacles: { count: 14, shape: { kind: "rock", color: "#c9cdf2" }, size: 64 } },
    entities: [{ id: "gem", name: "Gem", role: "collectible", shape: { kind: "gem", color: "#ff7ab6" }, size: 22, count: 14, spawn: "interval", interval: 1.5, value: 1 }],
    rules: { goal: "score", target: 30, timeLimit: 90 },
    ui: { hud: ["score", "timer"] },
  });
}
