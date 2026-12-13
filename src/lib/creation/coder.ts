/* CODER: every game gets its own game code. Owner's order: never templates, quality and creativity.
   After the world is built, the model (as a senior game designer and programmer) writes this one game's code against the play API
   (src/lib/creation/play-api.ts, engine/src/99999k-play-api.js): its own rules, verbs, enemies, goal, camera, HUD and juice. The code is
   dry-run for 30 seconds with scripted input before anyone sees it; faults go back to the model to fix, one round per call, at most three
   repairs. A game that still fails is never shipped: the world keeps the play it already has (kits and rules). */
import { callToolStream, hasModel, providerFaultOf, fatalProvider, type ModelCall, type ProviderKind } from "@/lib/anthropic";
import { PLAY_REFERENCE, dryRun, staticFaults, type DryRun, type DrySpace } from "./play-api";
import { adminAccount } from "@/lib/assets/test-tier";
import { libraryHints } from "../assets/library";
import { generationsOf } from "@/lib/visual/world";
import type { Blueprint } from "@/lib/visual/blueprint";

type Env = Record<string, string | undefined>;
export const PLAY_PATH = "assets/js/play.js";
export const CODER_ROUNDS = 3;

/** Who gets their game written: PROMIS_CODER=on for everyone, off for no one; by default an admin's test world only. */
export function coderOn(o: { env?: Env; account?: { email?: string | null; wallet?: string | null } | null; testTier?: boolean }): boolean {
  const env = o.env ?? process.env, v = env.PROMIS_CODER; if (v === "off") return false; if (v === "on") return true;
  return !!o.testTier && (o.account === undefined || adminAccount(o.account, env)); /* a test world is only ever granted to an admin (testTierWanted) */
}

export interface CodeBrief { /** LIVE-FIX 12: solo, pvp, coop or multi */ players?: string; /** LIVE-FIX 12: the world designer's people (the hero, npcs, enemies) in a line each */ cast?: string[]; words: string; title?: string; genre?: string; camera?: string; move?: string; verbs?: string[]; place?: string; feel?: string[]; never?: string[]; goal?: string; kit?: string | null; style?: string | null; /** LOOK-C: the world's art bible in a few lines (src/lib/visual/art.ts artLines) */ art?: string; /** CORE: the game design document in lines: the game is written from all of it */ gdd?: string[] }
export interface WorldFacts { /** NO-CANDY: a cup of circuits, one per world of the design */ cup?: { name: string; theme: string }[]; size: number; spawn: { x: number; z: number }; places: { name: string; x: number; z: number; r?: number }[]; things: string[]; kit?: string | null; stage?: string | null; provides?: string[]; hasFoes?: boolean; /** FIX-HERO: this world's own models (made or being made), by id: the code places real objects with them */ models?: { ref: string; what: string }[]; /** FIXIN: the rooms of an inside world (bounds, floor height) and the walkable bounds */ space?: DrySpace | null }

export const CODER_SYSTEM = `You are the lead game designer and gameplay programmer of a small, very good studio. You write the complete gameplay code for ONE 3D browser game, made for the player's own idea.
The world (land, buildings, props, sky, the hero who walks, runs, jumps and is followed by the camera) is already built by the Promis engine. You write what makes it a GAME: the rules, the verbs, the enemies or rivals, the goal, the challenge curve, the HUD and the juice.
Never a template. Design this game from the idea: write the verbs, threats, goal and rules that THIS idea implies, never a genre's default loop. Make choices a strong designer would make, and make the first minute fun.
Original content only. Never use names, characters, places, items or logos from existing works, even when the player names them: take their FEEL only.
ITEMS, SPELLS AND SKILLS the design names (explosive items, power-ups, abilities, spells) are real mechanics with their own pickups or keys, cooldowns shown in the HUD, effects drawn with G.fx (beam, glow, burst, shake) and sounds; a game "through several worlds" moves through them (G.cup.go for a cup of circuits, G.room for places).\nOBJECTS: every real object of the game (machines, furniture, vehicles, enemies, rivals, pickups) is a model: this world's own models when the brief lists them, else a CC0 library model; boxes, balls and cylinders only for effects, markers, glows and triggers.
CREATIVITY: give this game at least one mechanic of its own that grows from the idea and the research notes (the feel of the works it names, never their content): a twist a player would describe to a friend. Combine the toolbox blocks freely (a race up a tower, a ki duel on a planet, a first person heist in a museum) and pick the camera that serves the idea (G.cam.mode).
JUICE on every action: screen shake on hits and blasts (G.fx.shake), a hit stop when a blow lands (G.fx.hitStop), particles (G.fx.burst), a sound cue (G.sound.play), a flash when the player is hurt, a toast or big text on every milestone.
THE FIRST 30 SECONDS: one line of goal and one line of controls on the HUD at second one, something to do within three seconds, the first small success within fifteen, the first threat within thirty.
LOOK AND READABILITY ARE MANDATORY, NOT EXTRAS: what you spawn, your particles, flashes and HUD colours use the art bible's palette; never a plain grey or default colour; every enemy, pickup and goal reads at a glance from its colour and silhouette. ONE clean HUD layout: goal and controls at the top, bars at the top left, score at the top right, toasts in the middle; nothing overlaps (the built-in panels step aside while your code runs, so you own the whole screen).
ALWAYS a way to WIN (G.win with a line that celebrates) and a way to LOSE (G.lose with a line that invites a retry), a score or progress bar, and a challenge that rises.
Write plain modern JavaScript, the BODY of an async function that receives G. Only the API below. No imports, no fetch, no eval, no while(true), no parent or top. Room to be ambitious (12 Dec 2026, the owner: more creative freedom, same quality): at most 400 lines and about 5500 tokens of code, dense and complete (the answer is cut off past that, and cut code is thrown away). Write the code field before anything long.
${PLAY_REFERENCE}`;

const TOOL = { name: "game_code", description: "The design and the complete gameplay code of this one game.", input_schema: { type: "object", required: ["title", "controls", "code", "design"], additionalProperties: false, properties: {
  title: { type: "string", description: "the game's own title, naming its place or idea, original" },
  controls: { type: "array", items: { type: "string" }, description: "one short line per control, as shown on the HUD" },
  code: { type: "string", description: "the body of async function play(G), complete, using only the play API, at most 400 lines" },
  design: { type: "string", description: "the design in 3 to 5 short lines: fantasy, core loop, the hook, win, lose" } } } };

/** ASSET-LIB: free CC0 library models that fit the idea, named so the code can place them (they wear the world's look in the engine) */
/** FIX-HERO: the world's own models, named for the code: real objects are these models, never boxes and cylinders */
const modelsLine = (w: WorldFacts) => (w.models?.length ? `\nTHIS WORLD'S OWN MODELS (made for this game, or being made right now; a model still being made shows a stand-in block of its size and swaps itself in when it is ready). Every real object your design needs (a machine, a ramp, a desk, a cart, an enemy, a rival, a pickup) is one of these or a CC0 library model, placed with await G.spawn.model(ref, { x, z, height, yaw, solid, color }) or G.enemy({ ..., model: ref }). Boxes, balls and cylinders are only for effects, markers, glows, triggers and floors. The models: ${w.models.slice(0, 20).map((m) => `${m.ref} (${m.what})`).join("; ")}\n` : "");
/** Promis's own made models: what a game falls back on when its own are missing, so nothing a player meets is a bare block */
const HOUSE_LINE = `\nPROMIS'S OWN LIBRARY (always there, loads at once; use it for anything this world has no model of its own for, never a box, ball or cylinder): foes ${["goblin", "slime", "beetle", "bat", "crab", "golem", "gnash", "tyrant"].map((n) => `"https://promis.world/games/shattermoon/chars/${n}.glb"`).join(", ")} (give one as model to every G.enemy without its own model; golem, gnash and tyrant are big foes and bosses); weapons to hold or pick up ${["sparkpistol", "boltcaster", "bramblebow", "emberlance", "starneedle", "mallet", "potlobber", "hexrepeater"].map((n) => `"https://promis.world/games/spellshot/weapons/${n}.glb"`).join(", ")}; pickups "https://promis.world/games/shattermoon/chest.glb", "https://promis.world/games/shattermoon/moonshard.glb", "https://promis.world/games/shattermoon/crystals.glb". The hero's spells are drawn with G.fx and G.shoot in the hero's colours, each with its own key, cooldown in the HUD, hero motion (G.hero.act("cast")) and sound.\n`;
const libLine = (b: CodeBrief) => { const h = libraryHints(`${b.words} ${b.genre ?? ""} ${b.place ?? ""}`, { style: b.style ?? null, max: 10 }); return h.length ? `\nFREE CC0 LIBRARY MODELS that fit this idea (place one with await G.spawn.model("cc0:<id>", { x, z, height }); it takes the world's look; use them only where they fit, the world's own models come first): ${h.join("; ")}\n` : ""; };
/** FIX-PLAY: the language the player wrote in. Live, a Swedish idea and a Swedish plan got an English HUD one run and a Swedish one the next:
    the coder is now told the language every time. Reads letters and common short words; English when nothing else is clear. */
const LANGS: [string, RegExp, RegExp | null][] = [
  ["Swedish", /\b(och|som|där|det|att|med|för|inte|från|utav|är|du|jag|vi|en|ett|på|till|spel|man)\b/g, /[åäö]/],
  ["Norwegian", /\b(og|som|der|det|å|med|for|ikke|fra|er|du|jeg|vi|en|et|på|til|spill)\b/g, /[æø]/],
  ["Danish", /\b(og|som|der|det|at|med|for|ikke|fra|er|du|jeg|vi|en|et|på|til|spil)\b/g, /[æø]/],
  ["German", /\b(und|der|die|das|ist|nicht|mit|für|ein|eine|ich|du|wir|von|auf|spiel)\b/g, /[äöüß]/],
  ["Spanish", /\b(y|el|la|los|las|que|de|con|para|una|un|es|no|juego|donde|eres)\b/g, /[ñ¿¡áéíóú]/],
  ["French", /\b(et|le|la|les|que|de|avec|pour|une|un|est|pas|jeu|où|tu|vous)\b/g, /[àâçèéêëîïôûù]/],
  ["Portuguese", /\b(e|o|a|os|as|que|de|com|para|uma|um|é|não|jogo|onde|você)\b/g, /[ãõçáéíóú]/],
  ["Finnish", /\b(ja|on|ei|se|että|kun|joka|peli|sinä|minä)\b/g, /[äö]/] ];
export function langOf(text: string): string {
  const t = ` ${String(text || "").toLowerCase().normalize("NFC")} `, en = (t.match(/\b(the|and|is|are|you|with|for|of|to|a|an|in|that|game|where)\b/g) || []).length;
  if (/[\u3040-\u30ff]/.test(t)) return "Japanese"; if (/[\u4e00-\u9fff]/.test(t)) return "Chinese"; if (/[\uac00-\ud7af]/.test(t)) return "Korean"; if (/[\u0400-\u04ff]/.test(t)) return "Russian"; if (/[\u0600-\u06ff]/.test(t)) return "Arabic";
  let best = "English", score = en;
  for (const [name, words, letters] of LANGS) { const n = (t.match(words) || []).length + (letters && letters.test(t) ? 2 : 0); if (n > score) { best = name; score = n; } }
  return best; }
const langLine = (b: CodeBrief) => { const l = langOf(b.words); return `\nLANGUAGE: the player wrote in ${l}. Every player-facing text (the goal, HUD labels, toasts, big messages, control hints, names of things, win and lose lines) is in ${l}, the same language everywhere, never mixed.\n`; };
export function coderUser(b: CodeBrief, w: WorldFacts, o: { small?: boolean } = {}): string {
  const L = (k: string, v: unknown) => (v == null || (Array.isArray(v) && !v.length) || v === "" ? "" : `${k}: ${Array.isArray(v) ? v.join("; ") : v}\n`);
  return `THE PLAYER'S IDEA (their own words): ${b.words.slice(0, 1500)}\n\n` + (b.gdd?.length ? `THE GAME DESIGN DOCUMENT (write THIS game: its loop, verbs, engagement plan, camera, controls, people, UI, audio, win and lose):\n${b.gdd.join("\n").slice(0, 6000)}\n\n` : "") + L("Genre as read", b.genre) + L("Players", b.players === "pvp" ? "PVP: several players in one world against each other (use G.net: players(), shared(), send(), listen()); with nobody online, bots play the rivals" : b.players === "coop" ? "CO-OP: several players together (use G.net); alone it must still play" : b.players === "multi" ? "MULTIPLAYER: others may join (use G.net); alone it must still play" : null) + L("Who is here (from the world designer)", b.cast) + L("Camera", b.camera) + L("Moves by", b.move) + L("Verbs", b.verbs) + L("Place", b.place) + L("Goal as read", b.goal) + L("Feel (from research)", b.feel) + L("Never use these names", b.never) + L("Style", b.style) + (b.art ? `\nART BIBLE (every colour, light, effect and HUD you add follows it):\n${b.art.slice(0, 1200)}\n` : "") +
    `\nTHE BUILT WORLD: about ${Math.round(w.size)} m across; the hero starts at x ${w.spawn.x.toFixed(1)}, z ${w.spawn.z.toFixed(1)}.\n` + spaceText(w) + L("Named places (x, z, radius)", w.places.slice(0, 14).map((p) => `${p.name} (${p.x.toFixed(0)}, ${p.z.toFixed(0)}${p.r ? `, r ${p.r.toFixed(0)}` : ""})`)) + L("Things standing in it", w.things.slice(0, 30)) + L("Stage the world is", w.stage) + L("The stage already provides", w.provides) +
    (w.kit ? `A ready play block (${w.kit}) already runs in this world with its own HUD and goal. Build ON it: add your own rules, twists, enemies, juice and win/lose on top, do not fight it.\n` : "") +
    modelsLine(w) + libLine(b) + HOUSE_LINE + langLine(b) + (o.small ? SMALL_LINE : "") + `\nWrite the game. Use the named places as the places of your design. Return the game_code tool.`;
}

/** CODERSPEED: the smaller job after a writing that ran out of time or tokens: the core of this game first, complete and playable. */
export const SMALL_LINE = `\nSMALLER JOB: the last answer ran out of time. Write the CORE of this game only: the main loop, the goal, one rival or threat, win and lose, the HUD; at most 150 lines and about 2000 tokens of code. Short design and controls. Code field first.\n`;
export function repairUser(prev: string, faults: string[], dry?: DryRun, w?: WorldFacts): string {
  /* CODERSPEED: a repair sends the code and the faults, not the whole brief again; the space (bounds and rooms) rides along, since a fault
     about placement cannot be fixed without it (live: four rounds placed the same two things outside a factory's rooms) */
  const sp = w ? spaceText(w) : "";
  return `${sp ? `${sp}\n` : ""}Your code was played for 30 seconds by the test runner with scripted input (W held, Shift, Space, E, F, Q, 1, R taps, clicks) and failed:\n- ${faults.slice(0, 8).join("\n- ")}\n${dry ? `What it saw: HUD calls ${dry.stats.hud}, loops ${dry.stats.every}, things ${dry.stats.spawned}, enemies ${dry.stats.enemies}, shots ${dry.stats.shots}, sounds ${dry.stats.sounds}.\n` : ""}Fix every fault and return the whole corrected game with the game_code tool. The code was:\n\n${prev.slice(0, 50000)}`;
}

export interface CoderState { round: number; code?: string; title?: string; design?: string; controls?: string[]; faults: string[]; ok: boolean; done: boolean; usd: number; log: string[];
  /** FIX-CODER: the last version that played clean, kept whatever later rounds do */ best?: { code: string; title?: string; design?: string; controls?: string[]; round: number };
  /** FIX-CODER: the single polish round for soft faults has been asked for */ polished?: boolean;
  /** FIX-CODER: the model provider refused (credit, key, limits, outage): no more rounds */ provider?: { kind: ProviderKind; detail: string };
  /** CODERSPEED: a writing ran out of time or tokens: the next writing is the smaller job; two such in a row end the coder */ small?: boolean; timeouts?: number;
  /** CODERSPEED: the game shipped is the stand-in loop from the design (the AI's code did not come) */ fallback?: boolean }

/** MAIN: a long dash the model writes into a string or a comment is turned into a comma, so one character never costs a whole round */
const noDash = (t: string) => String(t ?? "").replace(/\s*\u2014\s*/g, ", ").replace(/\u2013/g, "-");
type Writer = (system: string, user: string) => Promise<{ title: string; design: string; controls: string[]; code: string }>;
/* CODERSPEED: streamed, with the model's thinking off. Measured on a kart cup GDD: with its default thinking the model spent all 13000 output
   tokens thinking and never called the tool (112 s, then our abort, every round); thinking off gives the whole game in about 50 s. */
const writerOf = (sink: ModelCall[], signal?: AbortSignal): Writer => async (system, user) => (await callToolStream<{ title: string; design: string; controls: string[]; code: string }>({ system, user, tool: TOOL, maxTokens: 13000, signal, meter: { label: "coder", sink } })).input;

/** One round: the first writing, or one repair. Call again with the returned state until done. Never throws. */
export async function coderRound(st: CoderState | null, b: CodeBrief, w: WorldFacts, o: { sink: ModelCall[]; write?: Writer; signal?: AbortSignal; usdPerRound?: number }): Promise<CoderState> {
  const s: CoderState = st ? { ...st, log: [...st.log] } : { round: 0, faults: [], ok: false, done: false, usd: 0, log: [] };
  if (s.done) return s; const write = o.write ?? (globalThis as { __PROMIS_CODER_WRITE?: Writer }).__PROMIS_CODER_WRITE /* tests only: the director's flow with a stand-in model */ ?? (hasModel() ? writerOf(o.sink, o.signal) : null);
  if (!write) { s.done = true; s.log.push("no model: the world keeps its own play"); return s; }
  try { const r = await write(CODER_SYSTEM, s.round === 0 || !s.code ? coderUser(b, w, { small: s.small }) : repairUser(s.code, s.faults, undefined, w));
    s.round++; s.usd += o.usdPerRound ?? 0.12; s.code = noDash(String(r.code || "")); s.title = noDash(r.title); s.design = noDash(r.design); s.controls = (r.controls ?? []).map(noDash);
    const dry = await dryRun(s.code, { space: w.space ?? null }); s.faults = dry.faults; s.ok = dry.ok; s.log.push(dry.ok ? `round ${s.round}: plays clean for ${dry.stats.seconds}s (HUD ${dry.stats.hud}, enemies ${dry.stats.enemies}, shots ${dry.stats.shots})${dry.soft?.length ? `; polish: ${dry.soft[0].slice(0, 80)}` : ""}` : `round ${s.round}: ${dry.faults.slice(0, 3).join("; ")}`);
    if (dry.ok) { s.best = { code: s.code, title: s.title, design: s.design, controls: s.controls, round: s.round }; if (dry.soft?.length && !s.polished && s.round <= CODER_ROUNDS) { s.polished = true; s.faults = dry.soft; s.ok = false; /* one polish round; the game above is kept */ } } }
  catch (e) { s.round++; const pf = providerFaultOf(e); if (pf) s.provider = pf; const msg = String((e as Error)?.message ?? e);
    if (!pf && TIMEOUT_RE.test(msg)) { s.timeouts = (s.timeouts ?? 0) + 1; if (!s.best) { s.small = true; s.code = undefined; } } /* CODERSPEED: out of time or tokens: once more with the smaller job, never four long rounds */
    s.faults = [pf ? `the model provider refused (${pf.kind}): ${pf.detail.slice(0, 120)}` : `the model call failed: ${msg.slice(0, 120)}`]; s.ok = false; s.log.push(s.faults[0]); }
  if (s.ok || s.round > CODER_ROUNDS || s.provider || (s.timeouts ?? 0) >= 2 || (s.best && s.round > s.best.round && s.polished && !s.ok)) s.done = true;
  if (s.done && !s.ok && s.best) { Object.assign(s, { code: s.best.code, title: s.best.title, design: s.best.design, controls: s.best.controls, ok: true }); s.log.push(`kept the working game from round ${s.best.round}${s.faults.length ? ` (left: ${s.faults[0].slice(0, 80)})` : ""}`); }
  return s;
}
const TIMEOUT_RE = /abort|timed? ?out|ran out of output|cut off/i;
export const coderProviderFatal = (s: CoderState | null | undefined): boolean => !!s?.provider && fatalProvider(s.provider.kind);

/** All rounds at once (tests, scripts): write, then repair until it plays or the rounds run out. */
export async function writeGameCode(b: CodeBrief, w: WorldFacts, o: { sink: ModelCall[]; write?: Writer; signal?: AbortSignal }): Promise<CoderState> { let s: CoderState | null = null; for (let i = 0; i <= CODER_ROUNDS + 1 && !(s && s.done); i++) s = await coderRound(s, b, w, o); return s!; }

/** FIXIN: the rooms and bounds as the coder must use them: every placement inside, each room's own box and floor height. */
function spaceText(w: WorldFacts): string {
  const cupT = w.cup && w.cup.length > 1 ? `THE CUP: ${w.cup.length} circuits, one per world of the design, each with its own look: ${w.cup.map((c, i) => `${i}: ${c.name} (${c.theme})`).join("; ")}. The race starts on the first; race them in order (or as the design says) and move the race to the next with G.cup.go(index or name, { laps }). Show which world is raced in the HUD.\n` : "";
  const S = w.space; if (!S) return cupT;
  const b = S.bounds, rooms = S.rooms.filter((r) => !/^stairwell/i.test(r.name));
  return (b ? `THE PLAYABLE SPACE: x ${b.x0} to ${b.x1}, z ${b.z0} to ${b.z1}${b.floors && b.floors.length > 1 ? `, floors at y ${b.floors.join(", ")}` : ""}. Everything you spawn, every enemy and every goal MUST be inside it; outside is a wall or nothing.\n` : "") +
    cupT + (rooms.length ? `ROOMS (name: x0..x1, z0..z1, floor y; get one with G.room(name) and place inside its box, at its y): ${rooms.slice(0, 24).map((r) => `${r.name}: ${r.x0}..${r.x1}, ${r.z0}..${r.z1}, y ${r.y}`).join("; ")}\n` : "");
}
/** FIX-HERO: the models this world has or is making (not the hero, who is the player), as the refs the engine loads */
export function ownModels(bp: Record<string, unknown>): { ref: string; what: string }[] {
  try { return generationsOf(bp as unknown as Blueprint).filter((g) => !/^w-hero/.test(g.id)).map((g) => ({ ref: `assets/3d/${g.id}.glb`, what: noDash(`${g.kind}: ${String(g.prompt).split(/[,.]/)[0]}`).slice(0, 90) })).slice(0, 20); } catch { return []; }
}
/** The facts of a built world the coder needs, read off its blueprint. */
export function factsOf(bp: Record<string, unknown>): WorldFacts {
  const b = bp as { size?: number; spawn?: { x: number; z: number }; regions?: { name?: string; x?: number; z?: number; r?: number }[]; structures?: { kind?: string }[]; props?: { kind?: string }[]; kit?: string; stage?: string | { kind?: string }; spec?: { stage?: string }; play?: { foe?: unknown }; terrain?: { format?: { script?: { zones?: { name: string; x: number; z: number; r?: number }[] } } } };
  const zones = b.terrain?.format?.script?.zones ?? [], regs = (b.regions ?? []).filter((r) => r.name && r.x != null).map((r) => ({ name: String(r.name), x: +r.x!, z: +r.z!, r: r.r }));
  const count = new Map<string, number>(); for (const t of [...(b.structures ?? []), ...(b.props ?? [])]) { const k = String(t.kind ?? "thing"); count.set(k, (count.get(k) ?? 0) + 1); }
  const stage = typeof b.stage === "string" ? b.stage : b.stage?.kind ?? b.spec?.stage ?? null;
  const models = ownModels(bp), sp = spaceOf(bp), named = ((bp as { named?: { name: string; x: number; z: number; r?: number }[] }).named ?? []).filter((n) => n && n.name && !sp?.rooms.length); const cupL = (Array.isArray((bp as { cup?: unknown }).cup) ? ((bp as { cup: { name: string; theme: string }[] }).cup) : []).map((c) => ({ name: String(c.name), theme: String(c.theme) })); return { ...(models.length ? { models } : {}), ...(cupL.length > 1 ? { cup: cupL } : {}), space: sp, size: b.size ?? 300, spawn: b.spawn ?? { x: 0, z: 0 }, places: [...zones, ...regs, ...named].slice(0, 16), things: [...count.entries()].sort((a, c) => c[1] - a[1]).map(([k, n]) => `${n} ${k}`), kit: b.kit ?? null, stage, hasFoes: !!b.play?.foe };
}

/** game.js with the game's own code run after the world: the code rides inline as a string (compiled by pkRunPlay, so a fault in it never
    stops the world), and the file assets/js/play.js keeps it readable. Idempotent: an older block is replaced. */
export function withPlayCode(gameJs: string, code: string): string {
  const START = "/* PROMIS_PLAY */", END = "/* END_PROMIS_PLAY */";
  let g = String(gameJs); const at = g.indexOf(START); if (at >= 0) { const e = g.indexOf(END, at); g = g.slice(0, at) + g.slice(e >= 0 ? e + END.length : g.length); }
  g = g.replace(/\nawait kit\.blueprintWorld\(BLUEPRINT\);\n?/, "\nconst WORLD = await kit.blueprintWorld(BLUEPRINT);\n").replace(/\nconst WORLD = await kit\.blueprintWorld\(BLUEPRINT\);\n?$/, "\nconst WORLD = await kit.blueprintWorld(BLUEPRINT);\n");
  if (!/const WORLD = await kit\.blueprintWorld\(BLUEPRINT\);/.test(g)) return gameJs; /* not a world game.js: left alone */
  const src = JSON.stringify(String(code)).replace(/<\/script/gi, "<\\/script").replace(/\*\//g, "*\\u002f");
  return g.replace(/\n?$/, "\n") + `${START}\nif (globalThis.pkRunPlay) await globalThis.pkRunPlay(kit, WORLD, ${src});\n${END}\n`;
}

/** The static checks alone, for callers that only need a quick yes or no. */
export const codeFaults = staticFaults;

/** CODER2: the project still carries the name Promis took off the first word of the prompt (the creator never named it), so the game's own
    title may replace it. A name the creator gave (a heading, quotes, "called X", or any rename) is never replaced. */
export function autoNamed(name: string, prompt: string): boolean {
  const p = String(prompt || ""), first = p.trimStart().split(/\r?\n/)[0] ?? "";
  if (/^#+\s/.test(first) || /^([^:.!?\n]{2,40}):\s/.test(first) || /["\u201c][^"\u201d]{2,30}["\u201d]/.test(p) || /\b(?:called|named)\s+[A-Z]/.test(p)) return false;
  const stop = new Set(["build", "create", "make", "design", "a", "an", "the", "for", "with", "and", "on", "of", "to", "me", "my", "website", "site", "page", "landing", "app", "platform", "complete", "new", "next", "generation", "i", "want"]);
  const w = p.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter((x) => x.length > 2 && !stop.has(x))[0] ?? "untitled", auto = w[0].toUpperCase() + w.slice(1, 14);
  return String(name || "").trim() === auto || !String(name || "").trim();
}

/** CODER2: what the player's browser reported while the game ran (promis-play-error), cleaned for the model. */
export interface LiveError { kind: string; where?: string; message: string }
export function cleanLive(errs: unknown): LiveError[] {
  const a = Array.isArray(errs) ? errs : [], out: LiveError[] = [], seen = new Set<string>();
  for (const e of a.slice(0, 40)) { const o = (e ?? {}) as Record<string, unknown>, m = String(o.message ?? "").replace(/\u2014/g, ",").slice(0, 300), k = String(o.kind ?? "runtime").slice(0, 20), w = String(o.where ?? "").slice(0, 40); if (!m) continue; const key = `${k}|${w}|${m.slice(0, 80)}`; if (seen.has(key)) continue; seen.add(key); out.push({ kind: k, where: w, message: m }); if (out.length >= 8) break; }
  return out;
}
export function liveRepairUser(prev: string, errs: LiveError[]): string {
  return `Your game ran in a real player's browser and the engine reported these errors from your code:\n- ${errs.map((e) => `${e.kind}${e.where ? ` in ${e.where}` : ""}: ${e.message}`).join("\n- ")}\nFind the cause of each one and fix it without losing what works; keep the design. Return the whole corrected game with the game_code tool. The code was:\n\n${prev.slice(0, 50000)}`;
}
/** CODER2: one repair round from live errors (the Lab's "Fix the game code"). The fixed code must still pass the dry run. Never throws. */
export async function repairFromLive(code: string, errs: LiveError[], o: { sink: ModelCall[]; write?: Writer; signal?: AbortSignal; usdPerRound?: number }): Promise<CoderState> {
  const s: CoderState = { round: 1, code, faults: errs.map((e) => e.message), ok: false, done: true, usd: 0, log: [] };
  const write = o.write ?? (globalThis as { __PROMIS_CODER_WRITE?: Writer }).__PROMIS_CODER_WRITE ?? (hasModel() ? writerOf(o.sink, o.signal) : null);
  if (!write) { s.log.push("no model"); return s; } if (!errs.length) { s.log.push("no errors to fix"); return s; }
  try { const r = await write(CODER_SYSTEM, liveRepairUser(code, errs)); s.usd = o.usdPerRound ?? 0.12; s.code = noDash(String(r.code || "")); s.title = noDash(r.title); s.design = noDash(r.design); s.controls = (r.controls ?? []).map(noDash); const dry = await dryRun(s.code); s.faults = dry.faults; s.ok = dry.ok; s.log.push(dry.ok ? `live repair: plays clean for ${dry.stats.seconds}s` : `live repair failed the dry run: ${dry.faults.slice(0, 3).join("; ")}`); }
  catch (e) { s.faults = [`the model call failed: ${(e as Error).message.slice(0, 120)}`]; s.log.push(s.faults[0]); }
  return s;
}

/* LF10: what a world's own game code draws and does, in words, for the reviewer. Live, a world whose code ran a whole cooking game (a noodle
   cart, ingredients, forest spirits to serve) was judged "4 of 14, missing cooking, a noodle cart, spirits" and offered paid models for them,
   because the reviewer only read the blueprint. The title, the design and the short names in the code's strings say what the game holds. */
export function codeSaysOf(o: { title?: string | null; design?: string | null; controls?: string[] | null; code?: string | null }): string {
  const strs = [...String(o.code ?? "").matchAll(/["'`]([\p{L}][\p{L} ,'-]{2,40})["'`]/gu)].map((m) => m[1]).filter((x) => !/^(#|rgba?|hsl)/i.test(x));
  const words = [o.title ?? "", o.design ?? "", ...(o.controls ?? []), ...strs].join(" ").toLowerCase().normalize("NFC").replace(/[^\p{L}\s'-]+/gu, " ").split(/\s+/).filter((w) => w.length > 2); /* FIX-LOOK: any language's letters (månen, säckar), not only a to z: "månen" was read as "nen" */
  return [...new Set(words)].slice(0, 160).join(" ");
}
/** The project's files with the code's words on the blueprint (both the json file and the copy inlined in game.js), so the reviewer counts them. */
export function withCodeSays(files: Record<string, string>, says: string, paths: { blueprint: string; game: string }): Record<string, string> {
  const out = { ...files }, put = (src: string) => { try { const b = JSON.parse(src); b.codeSays = says; return JSON.stringify(b); } catch { return null; } };
  if (out[paths.blueprint]) { const j = put(out[paths.blueprint]); if (j) out[paths.blueprint] = j; }
  const g = out[paths.game], m = g ? /const BLUEPRINT = (\{[\s\S]*?\});\n/.exec(g) : null; if (g && m) { const j = put(m[1]); if (j) out[paths.game] = g.replace(/const BLUEPRINT = (\{[\s\S]*?\});\n/, () => `const BLUEPRINT = ${j};\n`); }
  return out;
}

/** FIXIN: the space of a built blueprint for the coder and the dry run: an inside world's rooms (written by the space builder), its bounds; a city's or a land's bounds. */
export function spaceOf(bp: Record<string, unknown>): DrySpace | null {
  const b = bp as { rooms?: DrySpace["rooms"]; bounds?: DrySpace["bounds"] };
  if (!b.bounds && !(b.rooms && b.rooms.length)) return null;
  return { rooms: (b.rooms ?? []).map((r) => ({ name: String(r.name), x: +r.x, z: +r.z, y: +r.y || 0, floor: +r.floor || 0, x0: +r.x0, x1: +r.x1, z0: +r.z0, z1: +r.z1 })), bounds: b.bounds ?? null };
}

/** CODERSPEED: when the AI's own code did not come (out of time, the provider down), the world still gets a game: the play API's own loop,
    built from this design's goal and its named places (or rooms): reach each place of the design, against a clock, with the HUD in the
    player's language. Not a genre template: the places, the goal line and the order come from the design. Marked as a stand-in. */
export function fallbackGame(b: CodeBrief, w: WorldFacts): string {
  const sv = langOf(b.words) === "Swedish";
  const S = w.space, B = S?.bounds ?? null, clamp = (v: number, a?: number, z?: number) => (a == null || z == null ? v : Math.min(z - 1.5, Math.max(a + 1.5, v)));
  const rooms = (S?.rooms ?? []).filter((r) => !/^stairwell|^hall-|corridor/i.test(r.name)).map((r) => ({ name: r.name, x: (r.x0 + r.x1) / 2, z: (r.z0 + r.z1) / 2, y: r.y ?? 0 }));
  const pl = (rooms.length ? rooms : w.places.map((p) => ({ name: p.name, x: p.x, z: p.z, y: 0 }))).filter((p) => isFinite(p.x) && isFinite(p.z));
  const far = pl.filter((p) => Math.hypot(p.x - w.spawn.x, p.z - w.spawn.z) > 4);
  const pts = (far.length ? far : pl).slice(0, 6).map((p) => ({ name: String(p.name).slice(0, 40), x: +clamp(p.x, B?.x0, B?.x1).toFixed(1), z: +clamp(p.z, B?.z0, B?.z1).toFixed(1), y: +(p.y || 0).toFixed(1) }));
  if (!pts.length) for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2, r = Math.min(30, (w.size || 60) * 0.3); pts.push({ name: `${sv ? "Plats" : "Place"} ${i + 1}`, x: +(w.spawn.x + Math.cos(a) * r).toFixed(1), z: +(w.spawn.z + Math.sin(a) * r).toFixed(1), y: 0 }); }
  const goal = noDash(String(b.goal || b.title || "")).replace(/[<>`$\\]/g, "").slice(0, 140);
  const T = sv ? { goal: "Mål", reach: "Ta dig till", left: "kvar", done: "Klar", time: "Tid", win: "Alla platser nådda!", lose: "Tiden tog slut. Försök igen!", note: "Ett enkelt reservspel: Promis skriver spelets eget." } : { goal: "Goal", reach: "Reach", left: "left", done: "Done", time: "Time", win: "Every place reached!", lose: "Time ran out. Try again!", note: "A simple stand-in game: Promis is writing this game's own." };
  const limit = 120 + pts.length * 45;
  return `/* PROMIS_FALLBACK: a stand-in game from the design's goal and places, until the AI's own code is written */
const P = ${JSON.stringify(pts)}, T = ${JSON.stringify(T)}, GOAL = ${JSON.stringify(goal)}, LIMIT = ${limit};
const marks = P.map((p) => G.spawn.ball({ x: p.x, y: p.y + 1.4, z: p.z, r: 0.6, color: "#ffd54a", glow: true }));
const reached = P.map(() => false); let next = 0;
G.hud.text("goal", "<b>" + T.goal + ":</b> " + (GOAL || T.reach + " " + P.map((p) => p.name).join(", ")), "tc");
G.hud.toast(T.note, 4000);
G.every(() => {
  if (G.over) return;
  for (let i = 0; i < P.length; i++) { if (reached[i]) continue; if (G.dist2(G.hero, P[i]) < 3.2) { reached[i] = true; marks[i].remove(); G.fx.burst(P[i].x, P[i].y + 1, P[i].z, "#ffd54a", 24); G.sound.play("coin"); G.hud.big(T.done + ": " + P[i].name, 1400); } }
  while (next < P.length && reached[next]) next++;
  const n = reached.filter(Boolean).length, t = Math.max(0, LIMIT - G.time);
  G.hud.bar("prog", n / P.length, "tl", n + " / " + P.length, "#ffd54a");
  G.hud.text("next", next < P.length ? T.reach + ": <b>" + P[next].name + "</b> (" + (P.length - n) + " " + T.left + ")" : "", "tr");
  G.hud.bar("time", t / LIMIT, "tl", T.time + " " + Math.ceil(t) + " s", "#7fd3ff");
  if (n === P.length) G.win(T.win);
  else if (t <= 0) G.lose(T.lose);
});
`;
}
