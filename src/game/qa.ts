import { parseSpec, type GameSpec, type Entity } from "./spec";

/**
 * QA & playtest checks. Deterministic, zero model cost, run after every generation and every change.
 * Each rule looks at whether the game can actually be played and won the way its rules say,
 * repairs what it safely can, and reports everything it saw so nothing is fixed silently.
 */
export type Level = "error" | "warn" | "info";
export interface Finding { level: Level; code: string; message: string; fixed: boolean }
export interface QAReport { score: number; playable: boolean; findings: Finding[]; bodies: number }

const BODY_BUDGET = 260; // physics bodies alive at start, kept low so older phones hold 60 fps

function luminance(hex: string) {
  const n = parseInt(hex.slice(1), 16), c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
export const contrast = (a: string, b: string) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

const mk = (e: Partial<Entity> & Pick<Entity, "id" | "name" | "role">): Entity => ({
  shape: { kind: "circle", color: "#ff7ab6", accent: "#ffffff", eyes: false }, size: 28, count: 1, spawn: "start", interval: 4, behavior: "none",
  speed: 0, health: 1, damage: 1, value: 1, effect: "none", duration: 6, positions: [], ...e,
});

export function runQA(input: GameSpec): { spec: GameSpec; report: QAReport } {
  const spec: GameSpec = structuredClone(parseSpec(input));
  const f: Finding[] = [];
  const add = (level: Level, code: string, message: string, fixed = false) => f.push({ level, code, message, fixed });
  const of = (role: Entity["role"]) => spec.entities.filter((e) => e.role === role);

  // ---- identity ----
  const seen = new Set<string>();
  for (const e of spec.entities) { let k = e.id, i = 2; while (seen.has(k)) k = `${e.id}_${i++}`; if (k !== e.id) { add("warn", "dup-id", `Two things were called "${e.id}". Renamed one to "${k}".`, true); e.id = k; } seen.add(k); }

  // ---- the goal must be reachable ----
  const goal = spec.rules.goal;
  if (goal === "collect_all") {
    let c = of("collectible").filter((e) => e.count > 0);
    if (!c.length) { spec.entities.push(mk({ id: "star", name: "Star", role: "collectible", shape: { kind: "star", color: spec.world.accent, accent: "#ffffff", eyes: false }, size: 24, count: 12 })); add("error", "goal-no-items", "The goal is to collect everything, but nothing could be collected. Added 12 stars.", true); c = of("collectible"); }
    for (const e of c) if (e.spawn !== "start") { e.spawn = "start"; add("warn", "goal-endless-items", `"${e.name}" kept respawning, so "collect all" could never finish. It now spawns once.`, true); }
  }
  if (goal === "reach_goal" && !of("goal").length) {
    spec.entities.push(mk({ id: "exit", name: spec.mode === "topdown" ? "Portal" : "Flag", role: "goal", shape: { kind: spec.mode === "topdown" ? "portal" : "flag", color: spec.world.accent, accent: "#ffffff", eyes: false }, size: 48, count: 1, value: 0 }));
    add("error", "goal-missing", "The goal is to reach an exit, but there was none. Added one at the far end of the level.", true);
  }
  if (goal === "defeat_boss" && !of("boss").length) {
    spec.entities.push(mk({ id: "boss", name: "Boss", role: "boss", shape: { kind: "skull", color: "#ff5d73", accent: "#ffffff", eyes: true }, size: 96, health: 40, damage: 1, speed: spec.player.speed * 0.45, behavior: "chase", value: 50 }));
    add("error", "boss-missing", "The goal is to defeat a boss, but there was none. Added one.", true);
  }
  const fighters = [...of("enemy"), ...of("boss")];
  const canHit = spec.player.abilities.some((a) => a.kind === "shoot") || (spec.mode === "topdown" && spec.player.abilities.some((a) => a.kind === "dash")) || spec.mode === "platformer";
  if ((goal === "defeat_boss" || fighters.some((e) => e.value > 0 && goal === "score" && !of("collectible").length)) && !canHit) {
    spec.player.abilities.push({ kind: "shoot", cooldown: 0.3, power: 1, color: spec.world.accent });
    add("error", "no-attack", "Enemies had to be defeated but the player had no way to attack. Added shooting.", true);
  }
  if (goal === "survive" && spec.rules.timeLimit <= 0) { spec.rules.timeLimit = 60; add("warn", "survive-time", "A survival goal needs a time to survive. Set to 60 seconds.", true); }
  if (goal === "score") {
    if (spec.rules.target <= 0) { spec.rules.target = 25; add("warn", "score-target", "The score target was zero. Set to 25.", true); }
    const endless = spec.entities.some((e) => (e.role === "collectible" || e.role === "enemy" || e.role === "boss") && e.value > 0 && e.spawn !== "start");
    if (!endless) {
      const total = spec.entities.filter((e) => e.role !== "hazard").reduce((s, e) => s + e.count * e.value, 0);
      if (total <= 0) {
        spec.entities.push(mk({ id: "coin", name: "Coin", role: "collectible", shape: { kind: "coin", color: "#ffb547", accent: "#fff3c4", eyes: false }, size: 20, count: 10, spawn: "interval", interval: 1.2, value: 1 }));
        add("error", "score-nothing", "Nothing gave points. Added coins that keep appearing.", true);
      } else if (total < spec.rules.target) { add("warn", "score-unreachable", `Only ${total} points existed but the target was ${spec.rules.target}. Lowered the target to ${total}.`, true); spec.rules.target = total; }
    }
  }
  const threats = fighters.length + of("hazard").length;
  if ((goal === "survive" || goal === "endless") && !threats) add("warn", "no-threat", "Nothing can hurt the player, so surviving is not a challenge yet. Ask for enemies or hazards.");

  // ---- mode specific physics ----
  if (spec.mode !== "topdown") {
    if (spec.world.gravity < 300) { spec.world.gravity = 1400; add("warn", "gravity", "A side-view game needs gravity. Set to a normal value.", true); }
    const h = (spec.player.jump ** 2) / (2 * spec.world.gravity);
    if (h < 110) { spec.player.jump = Math.ceil(Math.sqrt(2 * spec.world.gravity * 130)); add("error", "jump-too-low", "The jump was too low to reach the next platform. Raised it.", true); }
    if (h > 520) { spec.player.jump = Math.floor(Math.sqrt(2 * spec.world.gravity * 360)); add("warn", "jump-too-high", "The jump would leave the screen. Lowered it.", true); }
  }
  if (spec.mode === "runner" && !of("hazard").length && !fighters.length) {
    spec.entities.push(mk({ id: "spike", name: "Spikes", role: "hazard", shape: { kind: "triangle", color: "#ff5d73", accent: "#ffffff", eyes: false }, size: 34, count: 6, spawn: "interval", interval: 1.6 }));
    add("error", "runner-empty", "A runner needs something to jump over. Added spikes.", true);
  }
  if (spec.mode === "platformer" && goal !== "reach_goal" && !of("goal").length && goal === "collect_all") add("info", "platformer-goal", "Platformers usually end at a flag. Ask for one if you want a finish line.");

  // ---- fairness ----
  const dash = spec.player.abilities.some((a) => a.kind === "dash");
  for (const e of fighters) if (e.behavior === "chase" && e.speed > spec.player.speed * (dash ? 1.15 : 0.95)) {
    const to = Math.round(spec.player.speed * (dash ? 1.0 : 0.85));
    add("warn", "unfair-speed", `"${e.name}" was faster than the player and could never be escaped. Slowed to ${to}.`, true); e.speed = to;
  }
  if (spec.player.health <= 0) spec.player.health = 1;

  // ---- currency and upgrades ----
  if (spec.progression.upgrades.length && !spec.rules.currency) { spec.rules.currency = "Coins"; add("warn", "currency", "Upgrades need something to pay with. Added Coins.", true); }
  if (spec.rules.currency && !spec.entities.some((e) => e.value > 0 && e.role !== "hazard")) add("warn", "currency-source", `Nothing pays out ${spec.rules.currency}.`);

  // ---- performance budget ----
  let bodies = spec.world.obstacles.count + spec.entities.reduce((s, e) => s + (e.spawn === "waves" ? Math.ceil(e.count * 1.5) : e.count), 0);
  if (bodies > BODY_BUDGET) {
    const k = BODY_BUDGET / bodies;
    spec.world.obstacles.count = Math.floor(spec.world.obstacles.count * k);
    for (const e of spec.entities) if (e.count > 1) e.count = Math.max(1, Math.floor(e.count * k));
    add("warn", "perf-budget", `About ${bodies} moving objects would slow older phones. Scaled counts down to fit.`, true);
    bodies = spec.world.obstacles.count + spec.entities.reduce((s, e) => s + e.count, 0);
  }

  // ---- readability ----
  if (contrast(spec.player.shape.color, spec.world.background) < 1.6) add("warn", "contrast", "The player's color is close to the background and may be hard to see.");

  // ---- HUD shows what the rules use ----
  const want = new Set(spec.ui.hud);
  if (spec.rules.timeLimit > 0) want.add("timer");
  if (spec.player.health > 1) want.add("health");
  if (spec.rules.currency) want.add("coins");
  if (spec.entities.some((e) => e.spawn === "waves")) want.add("wave");
  if (spec.rules.lives > 1) want.add("lives");
  if (spec.mode === "runner") want.add("distance");
  if (goal === "score" || goal === "endless") want.add("score");
  spec.ui.hud = [...want].slice(0, 6) as GameSpec["ui"]["hud"];

  if (spec.multiplayer.mode === "online") add("info", "online", "Online multiplayer is on the roadmap. This game runs as single player until the multiplayer service is live.");

  const unfixed = f.filter((x) => x.level === "error" && !x.fixed).length;
  const score = Math.max(0, 100 - unfixed * 30 - f.filter((x) => x.level === "error" && x.fixed).length * 6 - f.filter((x) => x.level === "warn").length * 3);
  return { spec: parseSpec(spec), report: { score, playable: unfixed === 0, findings: f, bodies } };
}
