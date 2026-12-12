import arcade from "@/engine/arcade.json";
import { zodToJsonSchema } from "zod-to-json-schema";
import { GameSpec, parseSpec, baseSpec, type GameSpec as Spec } from "@/game/spec";
import { runQA, type QAReport } from "@/game/qa";
import { applyOps, type Applied } from "@/game/ops";
import { callTool, type Meter, type ModelUsage } from "./anthropic";
import type { ProjectDNA } from "./dna";

/**
 * Promis Arcade, the typed 2D engine. A 2D game is a GameSpec: the model fills a validated document, never free code,
 * and a fixed, tested runtime (engine2d/arcade.js, joined into src/engine/arcade.json by scripts/build-engine.mjs) plays it.
 * play.html and game.css are written from templates in the game's palette, so a 2D build costs one structured call for the game itself.
 */
export const ARCADE_PATH = "assets/js/promis-arcade.js";
export const ARCADE_RUNTIME: string = arcade.source;
export const ARCADE_VERSION: string = arcade.version;
export const usesArcade = (style: string | undefined | null) => style === "arcade2d";

const SPEC_START = "/* PROMIS_ARCADE_SPEC */", SPEC_END = "/* END_PROMIS_ARCADE_SPEC */";
/** game.js of a 2D game: the spec as data, and one call to the runtime. */
export function gameJs(spec: Spec): string {
  return `import { createArcade } from "./promis-arcade.js";\n\n// This game is described as data. Change it in the Promis Lab, or edit the values below by hand: the engine validates them.\n${SPEC_START}\nconst spec = ${JSON.stringify(spec, null, 2)};\n${SPEC_END}\n\ncreateArcade({ mount: "#game", spec });\n`;
}
/** The spec inside a 2D game's game.js, or null when this is not one. */
export function readSpec(source: string | undefined): Spec | null {
  if (!source) return null;
  const a = source.indexOf(SPEC_START), b = source.indexOf(SPEC_END);
  if (a < 0 || b < a) return null;
  const body = source.slice(a + SPEC_START.length, b).trim().replace(/^const spec\s*=\s*/, "").replace(/;\s*$/, "");
  try { return parseSpec(JSON.parse(body)); } catch { return null; }
}
const escHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
export function playHtml(name: string, spec: Spec, docs = false): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, user-scalable=no">
<meta name="theme-color" content="${spec.world.background}">
<title>${escHtml(name)}: play</title>
<link rel="stylesheet" href="assets/css/game.css">
</head>
<body>
<h1 class="sr-only">${escHtml(name)}</h1>
<main id="game" aria-label="${escHtml(name)}, the game"></main>
<nav class="back"><a href="index.html">${escHtml(name)}</a>${docs ? `<a href="docs.html">How to play</a>` : ""}</nav>
<script type="module" src="assets/js/game.js"></script>
</body>
</html>
`;
}
export function gameCss(spec: Spec): string {
  return `/* The game page. The engine styles its own HUD and menus from the game's palette. */
html, body { margin: 0; height: 100%; overflow: hidden; background: ${spec.world.background}; overscroll-behavior: none; }
#game { position: fixed; inset: 0; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
.back { position: fixed; left: 12px; bottom: 12px; z-index: 10; display: flex; gap: 6px; font: 600 12px/1 system-ui, sans-serif; }
.back a { color: #17143a; background: rgba(255, 255, 255, 0.8); padding: 7px 11px; border-radius: 999px; text-decoration: none; }
.back a:focus-visible { outline: 2px solid ${spec.world.accent}; outline-offset: 2px; }
@media (pointer: coarse) { .back { top: max(10px, env(safe-area-inset-top)); bottom: auto; left: auto; right: 96px; } }
@media (prefers-reduced-motion: reduce) { * { animation: none !important; transition: none !important; } }
`;
}
/** The three game files of a 2D game for a spec. */
export function arcadeFiles(name: string, spec: Spec, docs = false): Record<string, string> {
  return { "play.html": playHtml(name, spec, docs), "assets/css/game.css": gameCss(spec), "assets/js/game.js": gameJs(spec), [ARCADE_PATH]: ARCADE_RUNTIME };
}

// ---------------- the model writes specs, never code ----------------
const SPEC_SCHEMA = zodToJsonSchema(GameSpec, { $refStrategy: "none", effectStrategy: "input" }) as Record<string, unknown>;
delete SPEC_SCHEMA.$schema;
export const SPEC_GUIDE = `You design a 2D game for Promis Arcade, a tested engine. You write its GameSpec (the tool input). The engine supplies everything else: physics, movement, combat, AI behaviours, spawning, waves, bosses, power-ups, upgrades, HUD, menus, touch controls and sound.
Read the Game DNA first and make the spec its faithful, ORIGINAL expression: its own title, world, characters, colours and rules. Never copy existing games or their characters (take their aura and vibe instead); real brands, logos and products are welcome when the request asks for them. Do not make every game a reskin: choose the mode, layout, roles, behaviours and goal that create THIS game's loop.
MODES: "topdown" (arenas, .io style collecting and growing, twin stick shooters, survival, mazes, exploration), "platformer" (jump between generated platforms to a flag, stomp enemies), "runner" (auto-run, jump over hazards, endless or to a score).
WORLD: topdown width 1600 to 3600, height 1000 to 2600; platformer width 2400 to 6000 (the level length), height 700 to 1000; runner width is ignored. layout for topdown: "arena", "open", "islands", "maze" (narrow corridors, great for chase games), "rooms". motif sets the decoration. Colours: background a light or deep base, ground a close tone, accent the hero colour of the world. Obstacles: count 0 to 60 in topdown, 0 to 12 in platformers.
PLAYER: size 26 to 48, speed 180 to 320 (topdown) or 200 to 300 (side), jump 560 to 760 with gravity 1300 to 1700, health 1 to 10. abilities: up to 4 of dash (cooldown about 1.2), shoot (cooldown 0.18 to 0.6, power is damage), double_jump, shield, magnet.
ENTITIES (up to 16 kinds, each with a short lowercase id): role "collectible" (points or currency, often spawn "interval" so the world refills), "enemy" (behavior chase, wander, patrol, turret, orbit, flee, charge; health, damage, speed), "hazard" (damage on touch), "powerup" (effect heal, speed, shield, double_score, magnet, grow, for duration seconds), "goal" (an exit or flag), "boss" (big, health 20 to 200, shoots in rings). spawn "start" (count placed at once), "interval" (keeps count alive, one every interval seconds), "waves" (count per wave, a wave every interval seconds, growing). Keep chasers slower than the player unless the player can dash.
RULES: goal "score" (reach target), "survive" (last timeLimit seconds), "collect_all", "reach_goal", "defeat_boss", "endless" (high score). lives 1 to 5. difficultyRamp 0.2 to 0.6 for most games. bossEvery seconds makes a boss return. A currency name turns values into coins for upgrades.
PROGRESSION: upgrades bought with the currency from the upgrade menu (stat speed, damage, health, fire_rate, magnet or jump; amount 0.1 to 0.3; cost; max levels). levels 1 to 5 for platformers that should continue to new generated levels.
UI: hud items; startText, winText and loseText in the game's voice. controls.touch "joystick" for topdown, "dpad" for side view. audio.music "calm", "upbeat" or "tense".
MONETIZATION: rewarded "revive" only when the Game DNA plans it (the engine shows it in test mode, no ad network is connected). Otherwise "none".
MULTIPLAYER: mode "online" only when the Game DNA asks for it. It is on Promis's roadmap: the engine plays alone and says so.
Every number you choose is checked by a QA pass that fixes impossible goals, unfair speeds and performance limits, and reports what it changed.`;

const SPEC_TOOL = { name: "write_game_spec", description: "The complete GameSpec of this 2D game.", input_schema: SPEC_SCHEMA };
const OPS_TOOL = {
  name: "change_game", description: "Change the game with small typed operations on its spec.",
  input_schema: { type: "object", required: ["reply", "summary", "ops"], properties: {
    reply: { type: "string", description: "One or two sentences to the creator: what changes in the game." },
    summary: { type: "string", description: "Short version label, under 80 characters." },
    ops: { type: "array", maxItems: 30, items: { type: "object", required: ["op"], properties: {
      op: { type: "string", enum: ["set", "add_entity", "update_entity", "remove_entity", "add_upgrade", "remove_upgrade", "add_ability", "remove_ability"] },
      path: { type: "string", description: 'For set: a dotted path such as "player.speed", "world.motif", "rules.goal", "world.obstacles.count".' },
      value: { description: "For set: the new value." },
      id: { type: "string", description: "For update_entity, remove_entity, remove_upgrade: the id." },
      kind: { type: "string", description: "For remove_ability: the ability kind." },
      entity: { type: "object", description: "For add_entity: a whole entity as in the spec." },
      changes: { type: "object", description: "For update_entity: only the fields that change." },
      upgrade: { type: "object", description: "For add_upgrade: a whole upgrade." },
      ability: { type: "object", description: "For add_ability: { kind, cooldown, power, color }." },
    } } },
  } },
};

export interface SpecResult { spec: Spec; report: QAReport; usage: ModelUsage }
/** The first spec of a game, from its Game DNA. */
export async function designSpec(dna: ProjectDNA, prompt: string, o: { signal?: AbortSignal; meter?: Meter }): Promise<SpecResult> {
  const r = await callTool<unknown>({ system: SPEC_GUIDE, user: `Game DNA:\n${JSON.stringify({ identity: dna.identity, creative: { artDirection: dna.creative.artDirection, palette: dna.creative.palette, toneOfVoice: dna.creative.toneOfVoice }, game: dna.game })}\n\nThe creator's request:\n${prompt}\n\nWrite the GameSpec now. meta.title is "${dna.identity.name}".`, tool: SPEC_TOOL, maxTokens: 6000, signal: o.signal, meter: o.meter });
  const raw = parseSpec(r.input);
  const { spec, report } = runQA({ ...raw, meta: { ...raw.meta, title: dna.identity.name } });
  return { spec, report, usage: r.usage };
}
export interface ChangeResult extends SpecResult { reply: string; summary: string; applied: Applied[] }
/** A change request as typed operations: only what the request asks for changes, everything else stays as it is. */
export async function changeSpec(current: Spec, dna: ProjectDNA | null, instruction: string, o: { signal?: AbortSignal; meter?: Meter }): Promise<ChangeResult> {
  const r = await callTool<{ reply: string; summary: string; ops: unknown[] }>({
    system: `${SPEC_GUIDE}\n\nA game exists. Change it with the smallest set of operations that fully does what the creator asks. Keep every system the request does not mention exactly as it is. Prefer set and update_entity over replacing things. Use add_entity for new kinds of things, with a new id.`,
    user: `Game DNA:\n${JSON.stringify(dna?.game ?? {})}\n\nCurrent GameSpec:\n${JSON.stringify(current)}\n\nThe creator asks:\n${instruction}`, tool: OPS_TOOL, maxTokens: 4000, signal: o.signal, meter: o.meter,
  });
  const { spec, applied } = applyOps(current, Array.isArray(r.input.ops) ? r.input.ops : []);
  const qa = runQA(spec);
  return { spec: qa.spec, report: qa.report, applied, usage: r.usage, reply: String(r.input.reply ?? "").slice(0, 600), summary: String(r.input.summary ?? "Game change").slice(0, 80) };
}

// ---------------- offline: no model key ----------------
const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
/**
 * The offline generator: reads keywords of the request and assembles a spec from the mechanic library. No intelligence, labeled as such,
 * but always a real, playable game. Used when no model provider is connected.
 */
export function offlineSpec(prompt: string, title: string): Spec {
  const p = prompt.toLowerCase(), h = hash(prompt), has = (re: RegExp) => re.test(p), s = baseSpec((h % 2147483646) + 1) as Spec & Record<string, unknown>;
  s.meta.title = title; s.meta.tagline = prompt.slice(0, 110);
  const motif = has(/ocean|sea|pirate|ship|island|fish|water|hav|sjö/) ? "ocean" : has(/space|star|galax|alien|planet|rymd/) ? "space" : has(/desert|sand|öken/) ? "desert" : has(/snow|ice|winter|frost|snö/) ? "snow" : has(/city|street|car|stad/) ? "city" : has(/cave|dungeon|mine|grotta/) ? "cave" : has(/neon|cyber|synth/) ? "neon" : has(/candy|sweet|sugar|godis/) ? "candy" : has(/lava|fire|volcano|eld/) ? "lava" : has(/forest|wood|skog/) ? "forest" : has(/sky|cloud|himmel/) ? "sky" : "grass";
  const PAL: Record<string, [string, string, string]> = { ocean: ["#d8f1ff", "#f6e7c1", "#1f7ae0"], space: ["#14123a", "#221f55", "#ff7ab6"], desert: ["#fff1d6", "#f3d9a4", "#e2683c"], snow: ["#eef6ff", "#ffffff", "#5b7cff"], city: ["#eef0f7", "#d9dcea", "#7c5cff"], cave: ["#2a2440", "#3a3358", "#ffb547"], neon: ["#120c2c", "#1d1544", "#3df5d6"], candy: ["#fff0f7", "#ffd9ec", "#ff5fa2"], lava: ["#2a1410", "#3d1d16", "#ff8a3d"], forest: ["#e9f6e6", "#cfe9c7", "#2f9e57"], sky: ["#e6f3ff", "#ffffff", "#7c5cff"], grass: ["#eaf7e4", "#d4efc8", "#7c5cff"] };
  const [bg, ground, accent] = PAL[motif];
  Object.assign(s.world, { motif, background: bg, ground, accent });
  s.player.shape = { kind: has(/ship|pirate|boat|båt|skepp/) ? "ship" : has(/car|race|drive|bil/) ? "car" : has(/robot|bot/) ? "bot" : has(/fish/) ? "fish" : has(/ghost|spök/) ? "ghost" : has(/snake|orm|worm/) ? "blob" : "blob", color: accent, accent: "#ffffff", eyes: !has(/ship|car|boat/) };
  const ents: Spec["entities"] = [];
  const e = (x: Partial<Spec["entities"][number]> & { id: string; name: string; role: Spec["entities"][number]["role"] }) => ents.push({ shape: { kind: "circle", color: "#ff7ab6", accent: "#ffffff", eyes: false }, size: 26, count: 6, spawn: "start", interval: 4, behavior: "none", speed: 80, health: 1, damage: 1, value: 1, effect: "none", duration: 6, positions: [], ...x });
  const treasure = has(/pirate|treasure|skatt/) ? { id: "treasure", name: "Treasure", kind: "coin" as const, color: "#ffb547" } : has(/space|star/) ? { id: "star", name: "Star", kind: "star" as const, color: "#ffd56b" } : { id: "gem", name: "Gem", kind: "gem" as const, color: "#ff7ab6" };
  if (has(/platform|jump|hoppa|mario|level/)) {
    s.mode = "platformer"; s.world.width = 4200; s.world.height = 900; s.world.obstacles.count = 6;
    e({ id: treasure.id, name: treasure.name, role: "collectible", shape: { kind: treasure.kind, color: treasure.color, accent: "#fff6d8", eyes: false }, size: 22, count: 18, value: 1 });
    e({ id: "crawler", name: "Crawler", role: "enemy", shape: { kind: "slime", color: "#ff5d73", accent: "#ffffff", eyes: true }, size: 30, count: 6, behavior: "patrol", speed: 90 });
    e({ id: "spikes", name: "Spikes", role: "hazard", shape: { kind: "triangle", color: "#5b5f7a", accent: "#ffffff", eyes: false }, size: 30, count: 5 });
    e({ id: "flag", name: "Flag", role: "goal", shape: { kind: "flag", color: accent, accent: "#ffffff", eyes: false }, size: 56, count: 1, value: 0 });
    s.rules = { ...s.rules, goal: "reach_goal", target: 0, timeLimit: 0, lives: 3 }; s.progression.levels = 3; s.ui.hud = ["score", "lives"]; s.controls.touch = "dpad";
  } else if (has(/run|endless|dodge|spring/)) {
    s.mode = "runner"; s.world.obstacles.count = 0;
    e({ id: treasure.id, name: treasure.name, role: "collectible", shape: { kind: treasure.kind, color: treasure.color, accent: "#fff6d8", eyes: false }, size: 22, count: 8, spawn: "interval", interval: 0.9 });
    e({ id: "spikes", name: "Spikes", role: "hazard", shape: { kind: "triangle", color: "#ff5d73", accent: "#ffffff", eyes: false }, size: 34, count: 4, spawn: "interval", interval: 1.4 });
    s.rules = { ...s.rules, goal: "endless", target: 0, timeLimit: 0, lives: 1 }; s.player.abilities = [{ kind: "double_jump", cooldown: 1, power: 1, color: accent }]; s.controls.touch = "tap";
  } else {
    s.mode = "topdown"; s.world.layout = has(/maze|labyrint/) ? "maze" : motif === "ocean" ? "islands" : "arena";
    const fight = has(/fight|battle|shoot|war|kamp|skjut|zombie|monster|boss|survive|överlev/);
    e({ id: treasure.id, name: treasure.name, role: "collectible", shape: { kind: treasure.kind, color: treasure.color, accent: "#fff6d8", eyes: false }, size: 22, count: 22, spawn: "interval", interval: 1.2, value: 1 });
    e({ id: "raider", name: has(/zombie/) ? "Zombie" : has(/pirate/) ? "Rival pirate" : "Raider", role: "enemy", shape: { kind: has(/pirate|ship/) ? "ship" : has(/zombie|ghost/) ? "ghost" : "skull", color: "#ff5d73", accent: "#ffffff", eyes: true }, size: 34, count: fight ? 5 : 3, spawn: fight ? "waves" : "interval", interval: fight ? 14 : 6, behavior: "chase", speed: 120, health: fight ? 3 : 1, value: 2 });
    e({ id: "boost", name: "Boost", role: "powerup", shape: { kind: "bolt", color: "#ffb547", accent: "#ffffff", eyes: false }, size: 24, count: 2, spawn: "interval", interval: 12, effect: "speed", duration: 5 });
    if (has(/boss/)) e({ id: "boss", name: "Boss", role: "boss", shape: { kind: "skull", color: "#7c2d6b", accent: "#ffffff", eyes: true }, size: 96, count: 1, behavior: "chase", speed: 90, health: 60, damage: 2, value: 50 });
    s.player.abilities = fight ? [{ kind: "shoot", cooldown: 0.28, power: 1, color: accent }, { kind: "dash", cooldown: 1.2, power: 1, color: accent }] : [{ kind: "dash", cooldown: 1.2, power: 1, color: accent }];
    s.player.health = 5;
    s.rules = { ...s.rules, goal: has(/boss/) ? "defeat_boss" : has(/survive|överlev/) ? "survive" : "score", target: 40, timeLimit: has(/survive|överlev/) ? 90 : 0, lives: 1, currency: has(/upgrade|uppgrader|shop/) ? "Coins" : "" };
    if (s.rules.currency) s.progression.upgrades = [{ id: "speed", name: "Faster", stat: "speed", amount: 0.15, cost: 10, max: 5 }, { id: "hull", name: "Tougher", stat: "health", amount: 0.3, cost: 15, max: 4 }];
    s.controls.touch = "joystick";
  }
  s.entities = ents;
  if (has(/multiplayer|online|friends|vänner/)) s.multiplayer = { mode: "online", maxPlayers: 8 };
  return runQA(parseSpec(s)).spec;
}
/** An offline change: a few understood words, applied as the same typed operations the model would send. */
export function offlineChange(spec: Spec, instruction: string): { spec: Spec; applied: Applied[]; report: QAReport } {
  const t = instruction.toLowerCase(), ops: unknown[] = [];
  if (/faster|snabbare/.test(t)) ops.push({ op: "set", path: "player.speed", value: Math.round(spec.player.speed * 1.25) });
  if (/slower|långsammare/.test(t)) ops.push({ op: "set", path: "player.speed", value: Math.round(spec.player.speed * 0.8) });
  if (/bigger (map|world|ocean)|larger|större (karta|värld|hav)/.test(t)) { ops.push({ op: "set", path: "world.width", value: Math.round(spec.world.width * 1.4) }, { op: "set", path: "world.height", value: Math.round(spec.world.height * 1.4) }); }
  if (/more enem|fler fiend/.test(t)) for (const e of spec.entities.filter((x) => x.role === "enemy")) ops.push({ op: "update_entity", id: e.id, changes: { count: e.count + 3 } });
  if (/harder|svårare/.test(t)) ops.push({ op: "set", path: "rules.difficultyRamp", value: Math.min(1, spec.rules.difficultyRamp + 0.25) });
  if (/easier|lättare/.test(t)) ops.push({ op: "set", path: "rules.difficultyRamp", value: Math.max(0, spec.rules.difficultyRamp - 0.2) }, { op: "set", path: "player.health", value: spec.player.health + 2 });
  if (/boss/.test(t) && !spec.entities.some((e) => e.role === "boss")) ops.push({ op: "add_entity", entity: { id: "boss", name: "Boss", role: "boss", shape: { kind: "skull", color: "#7c2d6b", accent: "#ffffff", eyes: true }, size: 96, count: 1, behavior: "chase", speed: Math.round(spec.player.speed * 0.4), health: 60, damage: 2, value: 50 } }, { op: "set", path: "rules.bossEvery", value: 60 });
  if (/shoot|skjut/.test(t)) ops.push({ op: "add_ability", ability: { kind: "shoot", cooldown: 0.3, power: 1, color: spec.world.accent } });
  if (/dash/.test(t)) ops.push({ op: "add_ability", ability: { kind: "dash", cooldown: 1.2, power: 1, color: spec.world.accent } });
  if (/double jump|dubbelhopp/.test(t)) ops.push({ op: "add_ability", ability: { kind: "double_jump", cooldown: 1, power: 1, color: spec.world.accent } });
  const { spec: next, applied } = applyOps(spec, ops);
  const qa = runQA(next);
  return { spec: qa.spec, applied, report: qa.report };
}
