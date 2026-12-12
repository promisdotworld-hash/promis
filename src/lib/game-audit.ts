import type { ProjectDNA } from "./dna";
import { readManifest } from "./game-models";

/**
 * Game audit: a free, instant read of what a game actually contains, so advice and the creator see the same honest picture.
 * It reads the game's own files (no model call): its own 3D models and how many are made, how much of the world is plain shapes,
 * how big and varied the world is, missions, enemies and bosses, progression, sound, controls and polish. Every area gets a score
 * and the gaps are named in plain words. It is a heuristic over code, so it measures what is there, not whether it is fun.
 */
export interface AuditArea { id: "look" | "world" | "missions" | "combat" | "progression" | "feel"; label: string; score: number; notes: string[] }
export interface GameAudit { engine: "template" | "kit" | "arcade" | "custom"; score: number; areas: AuditArea[]; gaps: string[]; strengths: string[]; facts: Record<string, number | boolean> }

const count = (s: string, re: RegExp) => (s.match(re) || []).length;
const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));
const base = (p: string) => p.split("/").pop() ?? p;

export function auditGame(files: Record<string, string>, dna: ProjectDNA | null, made = 0, /** models Promis is making right now: they come by themselves */ coming = 0): GameAudit | null {
  const gamePath = Object.keys(files).find((k) => base(k) === "game.js"); if (!gamePath) return null;
  const g = files[gamePath] ?? "", play = files[Object.keys(files).find((k) => base(k) === "play.html") ?? ""] ?? "", all = `${g}\n${play}`;
  const engine: GameAudit["engine"] = /PROMIS_ARCADE_SPEC/.test(g) ? "arcade" : /createGame\s*\(/.test(g) ? "template" : /\bkit\b/.test(g) && /promis-game\.js/.test(g) ? "kit" : "custom";
  const manifest = readManifest(g), models = manifest?.models ?? [], kinds = new Set(models.map((m) => m.kind));
  const creatures = models.filter((m) => m.kind === "creature" || (m.kind === "character" && !m.hero)).length, places = models.filter((m) => m.kind === "building" || m.kind === "nature" || m.kind === "prop").length;
  const primitives = count(g, /new\s+(?:THREE\.)?(?:Box|Cone|Cylinder|Sphere|Capsule|Torus|Octahedron|Dodecahedron|Icosahedron|Tetrahedron)Geometry/g);
  const loads = count(g, /kit\.(?:model|character)\s*\(/g) + count(g, /"lib:[a-z]/g) + (engine === "template" ? count(g, /model\s*:/g) : 0);
  const nums = [...g.matchAll(/(?:size|radius|width|depth|length)\s*[:=]\s*(\d{2,4})/g)].map((m) => Number(m[1])).concat([...g.matchAll(/(?:Plane|Circle)Geometry\(\s*(\d{2,4})/g)].map((m) => Number(m[1])));
  const span = nums.length ? Math.max(...nums) : 0;
  const regions = Math.max(count(g, /\b(?:region|zone|area|island|biome|district|level)s?\s*[:=]/gi), count(g, /landmarks\s*:/g) ? count(g, /\{\s*id\s*:\s*"[a-z0-9-]+"\s*,\s*(?:kind|type)\s*:/g) : 0);
  const missions = count(g, /\b(?:quest|mission|objective|task|goal)s?\b/gi), boss = /\bboss\b/i.test(g), enemyKinds = Math.max(creatures, count(g, /\b(?:enemy|monster|foe)Types?\b|monsters\s*:/gi));
  const progression = count(g, /\b(?:xp|experience|level ?up|upgrade|unlock|skill ?tree|loot|rarity|gear|inventory|shop|craft)\b/gi);
  const f = {
    title: /data-start|screen\s*\(\s*\{|title screen|startScreen/i.test(all), hud: /kit\.hud|class="hud|id="hud|hud\./i.test(all) || engine === "template", touch: engine !== "custom" || /touch|pointerdown/i.test(g),
    sound: /kit\.sfx|kit\.music|audio|sound/i.test(g) || engine === "template", music: /kit\.music|music/i.test(g) || engine === "template", particles: /kit\.burst|particle|emit\(/i.test(g) || engine === "template",
    save: /localStorage/.test(g) || engine === "template", end: /game ?over|victory|you win|you lose|defeat|restart/i.test(g) || engine === "template", multiplayer: /kit\.room|multiplayer|net\.|room/i.test(g),
  };
  /* what an engine game is made of, read from its config: the systems that make a world worth exploring */
  const T = engine === "template", dungeons = T ? count(g, /\brooms\s*:\s*\d/g) : 0, puzzles = T ? count(g, /\bpuzzle\s*:\s*"(?:plates|levers)"/g) : 0, wells = T ? count(g, /\bwells\s*:\s*\[\s*\{/g) && count(g, /\bradius\s*:\s*[\d.]+\s*,\s*color/g) : 0,
    traversal = T ? count(g, /\bkind\s*:\s*"(?:float|grapple|blink|dash|leap)"/g) : 0, bosses = T ? count(g, /\bboss\s*:\s*true/g) : 0, people = T ? count(g, /\blines\s*:\s*\[/g) : 0, questsN = T ? count(g, /\b(?:kill|collect|reach)\s*:\s*\{/g) : 0, portals = T ? count(g, /\bto\s*:\s*"[^"]+\.html"/g) : 0;
  const facts = { models: models.length, modelsMade: made, modelsComing: coming, creatures, places, hero: models.some((m) => m.hero), primitives, loads, span, regions, missions, boss, enemyKinds, progression, bytes: g.length, dungeons, puzzles, wells, traversal, bosses, people, quests: questsN, portals, ...f };

  const areas: AuditArea[] = [];
  { const notes: string[] = []; let s = Math.min(55, models.length * 5) + (models.some((m) => m.hero) ? 10 : 0) + Math.min(15, places * 2) + Math.min(10, creatures * 3) + (models.length && made + coming >= models.length ? 10 : 0);
    if (engine === "template" && !models.length) s = Math.max(s, 45);
    const plain = primitives > Math.max(6, loads * 2); if (plain) { s -= 25; notes.push(`much of the world is plain shapes (${primitives} raw shapes against ${loads} models)`); }
    if (!models.length) notes.push("no 3D models made for this game alone"); else if (models.length < 10) notes.push(`only ${models.length} own models: the hero, every enemy kind and the key buildings and props should have one`);
    if (models.length && !kinds.has("building") && !kinds.has("nature")) notes.push("no own buildings or nature, so the places look generic");
    if (coming) notes.push(`${coming} of its own models are being made right now and appear by themselves`);
    else if (models.length && made < models.length) notes.push(`${models.length - made} of its own models are not made and play with a stand-in`);
    areas.push({ id: "look", label: "Own look and 3D assets", score: clamp(s), notes }); }
  { const notes: string[] = []; const big = engine === "template" ? 1 : span >= 180 ? 1 : span >= 90 ? 0.7 : span >= 40 ? 0.4 : 0.15; let s = big * 50 + Math.min(50, regions * 12);
    if (big < 0.7) notes.push("the playable space is small: room for one short session at most"); if (regions < 3) notes.push("fewer than three distinct areas to discover");
    if (T) { s += Math.min(16, dungeons * 8) + Math.min(8, wells * 3) + Math.min(8, portals * 4) - 16; if (!dungeons) notes.push("no dungeon to go down into (world.dungeons: halls with foes, a puzzle and a boss)"); if (!traversal && !wells) notes.push("no way up: no gravity wells, grapple, boots or leap, so heights and rooftops are out of reach"); }
    areas.push({ id: "world", label: "World size and places", score: clamp(s), notes }); }
  { const notes: string[] = []; let s = Math.min(70, missions * 6) + (boss ? 20 : 0) + (f.end ? 10 : 0);
    if (missions < 5) notes.push("few missions or objectives: the player soon runs out of things to do"); if (!boss) notes.push("no boss or climax to work towards"); if (!f.end) notes.push("no clear win or end");
    if (T) { s = Math.min(70, questsN * 7) + Math.min(15, bosses * 7) + Math.min(10, puzzles * 5) + (people >= 3 ? 5 : 0); if (questsN < 6) notes.push(`only ${questsN} quests: a world this size wants eight or more, given by people with something to say`); if (!puzzles) notes.push("no puzzle: every challenge is a fight"); if (people < 3) notes.push("fewer than three people to talk to"); }
    areas.push({ id: "missions", label: "Missions and goals", score: clamp(s), notes }); }
  { const notes: string[] = []; let s = Math.min(60, enemyKinds * 15) + (boss ? 25 : 0) + (f.particles ? 15 : 0);
    if (enemyKinds < 3) notes.push("fewer than three kinds of enemy or obstacle"); if (!f.particles) notes.push("little visual feedback when things are hit");
    areas.push({ id: "combat", label: "Enemies and challenge", score: clamp(s), notes }); }
  { const notes: string[] = []; let s = Math.min(75, progression * 6) + (f.save ? 25 : 0);
    if (progression < 4) notes.push("little to earn or upgrade, so there is no reason to play on"); if (!f.save) notes.push("progress is not saved");
    areas.push({ id: "progression", label: "Progression and rewards", score: clamp(s), notes }); }
  { const notes: string[] = []; const parts = [f.title, f.hud, f.touch, f.sound, f.music, f.particles]; let s = (parts.filter(Boolean).length / parts.length) * 100;
    if (!f.title) notes.push("no title screen"); if (!f.sound) notes.push("no sound"); if (!f.music) notes.push("no music"); if (!f.touch) notes.push("no touch controls for phones");
    if (T) { s = Math.min(100, s * 0.8 + Math.min(20, traversal * 10)); if (!traversal) notes.push("moving is only walking and jumping: no dash, blink, leap, grapple or gravity boots"); }
    areas.push({ id: "feel", label: "Feel and polish", score: clamp(s), notes }); }
  if (dna?.game?.multiplayer.enabled && !f.multiplayer) areas.find((a) => a.id === "feel")!.notes.push("the Game DNA asks for multiplayer, but the game plays alone");

  const weights: Record<AuditArea["id"], number> = { look: 0.24, world: 0.2, missions: 0.18, combat: 0.14, progression: 0.12, feel: 0.12 };
  const score = clamp(areas.reduce((t, a) => t + a.score * weights[a.id], 0));
  const gaps = areas.filter((a) => a.score < 70).sort((a, b) => a.score - b.score).flatMap((a) => a.notes.map((n) => `${a.label}: ${n}`)).slice(0, 10);
  const strengths = areas.filter((a) => a.score >= 70).map((a) => a.label);
  return { engine, score, areas, gaps, strengths, facts };
}
