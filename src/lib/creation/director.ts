/**
 * The Promis Creation Director: one place that understands what a creator asks, plans it as steps over the capabilities Promis already
 * has, prices the plan before anything is spent, runs it as a durable job (it survives a closed tab and is advanced in short calls), and
 * writes every change to the project as a new version, so undo and rollback are the version history.
 *
 *   message -> understand (Claude, or plain rules without a key) -> plan (steps with dependencies) -> quote -> approve -> advance
 *   -> versions + assets + scene -> the Lab applies scene changes to the running world without a reload -> QA in the running game
 *
 * What it reuses rather than replaces: the visual world planner (/vision) for whole worlds, fal and Tripo through src/lib/creation/fal3d.ts,
 * the model preparation of the visual producer (thin, shrink, stand up, rig), the World Composer in the engine for placing and editing, the
 * legacy build pipeline (/api/projects/[id]/build) for code and gameplay it cannot express as scene data, the credit ledger and usage records.
 */
import { firstMinuteGate } from "@/lib/quality/first-minute";
import crypto from "node:crypto";
import { publicError, scrubProviders } from "@/lib/public-error";
import { store, type Project } from "@/lib/store";
import type { WorldScript } from "@/lib/visual/worldscript";
import { reportOf, mergeOps } from "./companion";
import { callTool, hasModel, providerFaultSince, providerFaultOf, fatalProvider, providerNote, type ModelCall, type ProviderKind } from "@/lib/anthropic";
import type { Vision } from "./vision";
import { modelFileKey } from "@/lib/game-models";
import { PROVIDER_COST, MARGIN, CARD_FEE, LIBRARY, TIERS } from "@/lib/visual/blueprint";
import { designPlay, playForBlueprint } from "./firstplay";
import { shapeFor, type Shape } from "./shapes";
import type { Twist } from "./play-flavour";
import { coreOn, runResearch, runGdd, modeFromGdd, designBriefFromGdd, codeBriefFromGdd, artFeelFromGdd, criticLinesFromGdd, stripTemplates, withGddHero, RESEARCH_USD, GDD_USD } from "./core"; /* CORE: the AI creative director */
import type { Research } from "./research";
import type { GDD } from "./gdd";
import { designSpace, spaceByGdd, spaceScript, applySpace, spaceLines, SPACE_USD, clearStart, moodOf, type SpacePlan } from "./space"; /* CORE-2: the space comes from the GDD */
import { fixRound, FIX_ROUNDS, FIX_USD } from "./fix";
import { instantWorld, isInstant, instantAnalysis } from "./instant";
import { analyzeText } from "@/lib/visual/analyze"; /* LIVE-BUILD */ /* CORE-2: self-play fix rounds that change the world */
import { gddLines } from "./gdd";
import { CODER_ROUNDS } from "./coder";
import { planGame, bindPlan, lifeOps, preferred, gamesIn, oneGame, type GamePlan } from "./game-plan";
import { composeRules } from "./rule-parts";
import { namedPlaces } from "@/lib/visual/coherence";
import { withPlayMode, modeLine, modeOpFromChat, applyModeOp, modeGame, type PlayMode, type ModeGame } from "./modes";
import { castByRules } from "@/lib/assets/cast";
import { buildKit, libraryKit, paintMode } from "@/lib/visual/kit";
import { TRIPO_USD } from "@/lib/visual/produce";
import { skylineFor, applyMotion, firstGeneration, FIRST_GEN_USD } from "@/lib/visual/library";
import { expandWorld, nextSize } from "@/lib/visual/expand";
import { readPaint } from "@/lib/visual/paint";
import type { QualityTier } from "@/lib/visual/schema";
import { blueprintOf, planWorldFromText, worldFiles , assignRefs} from "@/lib/visual/world";
import { makeIcons, iconNamesFor } from "@/lib/assets/icons";
import { kitFor } from "@/lib/assets/kit";
import { viaViews } from "@/lib/assets/views";
import { structuralReview } from "@/lib/review/service";
import { freeFixes } from "@/lib/review";
import { standFor, personLook } from "@/lib/assets/cast";
import { prepare, step as produceStep, produceQuote, readLibrary, libraryFor, makeUsd, firstWorldPlan, restOfKit, REST_OF_KIT } from "@/lib/visual/produce";
import { budgetFor } from "@/lib/visual/budget";
import { kitLand } from "@/lib/kits/land";
import { futureCityBlueprint, heroFromWords } from "@/lib/visual/future-city";
import { designWorld, applyPlan, designerOn } from "./designer";
import { standInFor } from "@/lib/visual/library";
import { generationsOf } from "@/lib/visual/world";
import { GAME_PATH } from "@/lib/visual/world";
import { dryRun } from "./play-api"; /* CODERSPEED: the stand-in game is dry-run too */
import { fallbackGame, coderOn, coderRound, factsOf, withPlayCode, autoNamed, PLAY_PATH, codeSaysOf, withCodeSays, type CoderState, type CodeBrief } from "./coder"; /* CODER: every game gets its own game code */
import { newPaint, stepPaint, paintQuote, type Paint } from "@/lib/visual/paint";
/** a world outdoors is painted all around (its look, from the words or the picture), unless this deployment turns it off */
export const paintOn = (env: Env) => paintMode(env) !== "off";
import { FAL, falQueue, falPoll, urlOf, startModel as startModel3d, startModelFromWords, pollModel, startFigure, figurePicturePrompt, isFigure, originalLook } from "./fal3d";
import { motionOn, startMotion, stepMotion, isBusy, MOTION_USD } from "./tripo-motion";
import { inspectGlb } from "@/lib/promis3d";
import { pick3d, type Env } from "./providers";
import { listAssets, putAsset, findByHash, findByName, askHash, assetId, imageKey, type Asset, type AssetType } from "./assets";
import { readScene, withScene, applySceneOps, type SceneItem, type SceneOp } from "./scene";
import { agentOps, applyOps, Op, placeWords } from "./world-agent";
import { applyKit } from "@/lib/kits";
import { withKitCast, promoteKitCast } from "@/lib/kits/cast";
import { understand as understandRequest, vetoAdds, questionOf, briefLine, type Brief } from "./understand";
import { restyle, styleFromChat } from "@/lib/visual/style";
import type { Blueprint } from "@/lib/visual/blueprint";
import { planChange } from "./agent-plan";
import { liveOpsOf } from "./live-translate";
import { testEnv } from "@/lib/assets/test-tier";
import { applyBlocks } from "@/lib/stage";
import { artOn, artBible, checkArt, withArt, artLines, ART_TOOL, ART_SYSTEM, artUser, type ArtBible } from "@/lib/visual/art"; /* LOOK-C: art direction */
import { stepKeyArt, KEY_ART_USD } from "@/lib/visual/key-art";
import { withBlueprintFiles } from "@/lib/quality/critic";
import { isBlockWorld, blockWorldFiles, BLOCK_MARK } from "./blockworld";
import { isCopyable, copyFiles, copyOf, copyHasHero, withCopyHero } from "./copy-game";
import { SHOWCASE_LOOK } from "./copyable";
import { editGame } from "./code-edit";
import { WORLDS } from "@/lib/catalog";
import { libraryByName } from "@/lib/visual/blueprint";
import { specOf } from "@/lib/stage/spec";
const hashSeed = (w: string) => { let h = 2166136261; for (let i = 0; i < w.length; i++) { h ^= w.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };

/* ---------- intent ---------- */
export type Mode = "world" | "image" | "asset" | "place" | "edit" | "gameplay" | "build" | "agent";
export interface Intent {
  mode: Mode; subject: string; kind: AssetType; size: number | null; massive: boolean;
  where: { kind: "selection" | "beside" | "near-player" | "center" | "none"; target?: string };
  /** a vehicle the player can get into and drive (E) */ drive?: boolean;
  target?: string; edits?: { scale?: number; height?: number; turnDeg?: number; tint?: string; moveM?: { dx?: number; dz?: number }; remove?: boolean };
  behavior?: "training"; reason: string;
}
export interface Ctx { project: Project; selection?: { kind: "object"; id: string; point?: number[] } | { kind: "point"; point: number[]; name?: string } | null; env?: Env }

const KINDS: AssetType[] = ["image", "character", "environment", "weapon", "building", "prop", "vehicle", "creature"];
const SYSTEM = `You are the Creation Director of Promis, a game creation studio. A creator writes one message about their game. Decide what it asks for, as one intent:
- world: a whole new world or level from words (a request that describes a place or a game to build).
- image: only a picture (concept art, a character sheet, a poster) and nothing else.
- asset: one new 3D thing for the project's library, not placed yet ("make a new anime sword").
- place: put something into the world ("add a massive dojo beside the river", "put a statue here").
- edit: change something already placed ("make it twice as big", "turn that building to face the start", "remove that tree", "paint it red").
- gameplay: give something already placed a playable function ("make the dojo a combat training area"). Use behavior "training" for training grounds, sparring, practice areas, dojos to train in.
- build: anything else that needs code (new mechanics, flying, UI, rules, fixing bugs, making combat feel better).
Fill subject with the thing in a few words, kind with its kind, size with metres if said or implied ("massive" building about 16, a house 8, a person 1.8), where with where it goes (selection when the creator says here/this/that and something is selected, beside with target the named feature like "river" or a placed thing, near-player when nothing is said), target with the id of the placed thing an edit or gameplay change is about (from the list given, or the selection). Never invent ids.`;
const TOOL = { name: "creation_intent", description: "What the creator's message asks for.", input_schema: { type: "object", required: ["mode", "subject", "kind", "reason"], properties: {
  mode: { type: "string", enum: ["world", "image", "asset", "place", "edit", "gameplay", "build"] }, subject: { type: "string" }, kind: { type: "string", enum: KINDS }, size: { type: "number" }, massive: { type: "boolean" },
  where: { type: "object", properties: { kind: { type: "string", enum: ["selection", "beside", "near-player", "center", "none"] }, target: { type: "string" } } },
  target: { type: "string" }, edits: { type: "object", properties: { scale: { type: "number" }, height: { type: "number" }, turnDeg: { type: "number" }, tint: { type: "string" }, moveM: { type: "object", properties: { dx: { type: "number" }, dz: { type: "number" } } }, remove: { type: "boolean" } } },
  behavior: { type: "string", enum: ["training"] }, reason: { type: "string" } } } };

/** Plain rules, for a deployment without a model key and for tests: the common asks, read by their words. */
export function understandByRules(message: string, items: SceneItem[], selection?: Ctx["selection"]): Intent {
  const t = message.toLowerCase(), sel = selection && selection.kind === "object" ? selection.id : undefined;
  const named = items.find((i) => t.includes(i.name.toLowerCase()) || i.name.toLowerCase().split(/\s+/).some((w) => w.length > 3 && t.includes(w)));
  const target = sel ?? named?.id ?? items[items.length - 1]?.id, base: Intent = { mode: "build", subject: message.slice(0, 80), kind: "prop", size: null, massive: /massive|huge|giant|enormous|stor|enorm/.test(t), where: { kind: "near-player" }, reason: "read by rules" };
  const kindOf = (s: string): AssetType => (/dojo|house|castle|temple|tower|hall|shrine|hut|building|fort|gate|bridge/.test(s) ? "building" : /sword|axe|bow|staff|gun|weapon|spear/.test(s) ? "weapon" : /dragon|wolf|beast|monster|creature/.test(s) ? "creature" : /knight|warrior|npc|person|hero|merchant|villager|ninja/.test(s) ? "character" : /car|ship|boat|cart|ship/.test(s) ? "vehicle" : "prop");
  if (/\b(train|training|spar|practice|combat area|träning)/.test(t) && target) return { ...base, mode: "gameplay", target, behavior: "training", subject: "training ground" };
  if (/^(create|build|make|generate|skapa|bygg)\b.*\b(world|forest|island|valley|level|map|land|värld|skog)\b/.test(t)) return { ...base, mode: "world", subject: message.slice(0, 300), kind: "environment" };
  if (/\b(image|picture|concept art|poster|sketch|bild)\b/.test(t) && !/\b3d\b/.test(t)) return { ...base, mode: "image", subject: message.replace(/^(create|make|draw|generate)\s+(an?\s+)?(image|picture)\s+(of\s+)?/i, "").slice(0, 200), kind: "image" };
  const ed: Intent["edits"] = {}; const by = /(twice|two times|double|dubbelt)/.test(t) ? 2 : /(half|halve|hälften)/.test(t) ? 0.5 : /(\d+(?:\.\d+)?)\s*(x|times)/.exec(t) ? Number(/(\d+(?:\.\d+)?)\s*(x|times)/.exec(t)![1]) : null;
  if (by && /(big|large|tall|size|scale|stor|större|small|mindre)/.test(t)) ed.scale = by; if (/\b(remove|delete|ta bort)\b/.test(t)) ed.remove = true; const turn = /(turn|rotate|vrid)\D*(\d+)/.exec(t); if (turn) ed.turnDeg = Number(turn[2]);
  if (Object.keys(ed).length && target) return { ...base, mode: "edit", target, edits: ed, subject: "edit" };
  const add = /^(add|place|put|build|spawn|lägg till|sätt|bygg)\s+(an?\s+|the\s+|en\s+|ett\s+)?(.+?)(\s+(beside|next to|by|near|on|at|here|bredvid|vid|här)\b(.*))?$/i.exec(message.trim());
  if (add) { const subject = add[3].replace(/\b(massive|huge|giant|big|large)\s+/gi, "").trim(), rest = (add[6] || "").trim().toLowerCase(); return { ...base, mode: "place", subject, kind: kindOf(subject.toLowerCase()), where: /here|här|this|that/.test(add[5] || "") && selection ? { kind: "selection" } : add[5] ? { kind: "beside", target: rest.replace(/^(the|a)\s+/, "") } : { kind: "near-player" } }; }
  if (/^(create|make|generate|skapa|gör)\b/.test(t)) { const subject = message.replace(/^(create|make|generate|skapa|gör)\s+(a|an|en|ett)?\s*(new\s+)?/i, "").slice(0, 120); return { ...base, mode: "asset", subject, kind: kindOf(subject.toLowerCase()) }; }
  return base;
}
/** A first request that is a game in a place (anything with ground to walk, explore or fight on) starts as a world: built live in front of
    the creator, playable early; its game systems follow as changes. Games that are not a place (2D, cards, casino, puzzles, sites) build as code. */
export const NOT_A_PLACE = /\b(2d|2-d|pixel|side.?scroll|platformer|card game|cards|casino|slots?|poker|blackjack|roulette|puzzle|tetris|match.?3|chess|sudoku|quiz|trivia|website|landing page|web ?app|dashboard|idle clicker|clicker|text adventure|visual novel)\b/i;
/** A world made by the world engine is never rewritten as code. What is asked of it is made and placed in it instead: a vehicle to drive, a
    thing, a building. "Add vehicles I can drive" becomes a vehicle made in the world's look, put by the player, that E gets into. */
const DRIVE = /\b(car|cars|vehicle|vehicles|truck|jeep|kart|buggy|motorcycle|motorbike|bike|tank|tractor|wagon|cart|boat|ship|raft|fordon|bil|bilar|båt|motorcykel|drive|driving|köra|kör)\b/i;
export function forEngineWorld(intent: Intent, message: string): Intent {
  if (intent.mode !== "build") return intent;
  /* DETEMPLATE: what is made comes from the understanding (the model's kind), never from a vehicle word list over the message */
  if (intent.kind === "vehicle") { const what = /boat|ship|raft|båt/i.test(message) ? "a small sailing boat" : /truck|jeep|buggy|tractor|tank/i.test(message) ? (message.match(/truck|jeep|buggy|tractor|tank/i)![0].toLowerCase()) : /motorcycle|motorbike|bike|motorcykel/i.test(message) ? "a motorcycle" : /kart/i.test(message) ? "a go-kart" : /wagon|cart/i.test(message) ? "a horse-less wooden cart" : "a car";
    return { ...intent, mode: "place", kind: "vehicle", subject: intent.subject && intent.subject !== message.slice(0, 80) ? intent.subject : `${what} that fits this world`, size: null, where: { kind: "near-player" }, drive: true }; }
  return { ...intent, mode: "place", where: intent.where?.kind && intent.where.kind !== "none" ? intent.where : { kind: "near-player" } };
}
/** One short line for a thing the world assistant does, shown in the chat as it is applied. */
export function opLine(o: { op: string; [k: string]: unknown }): string { const n = typeof o.count === "number" && o.count > 1 ? `${o.count} ` : "", nm = String(o.name ?? o.subject ?? o.kind ?? o.target ?? "").slice(0, 40);
  switch (o.op) { case "npc_add": return `Adding ${nm || "a person"}`; case "foe_add": return o.kind === "boss" ? `Adding a boss: ${nm}` : `Adding ${n}${nm || "foes"}`; case "quest_add": return `Writing the quest: ${String(o.title ?? "").slice(0, 50)}`; case "vehicle_add": return `Adding ${n}${o.kind === "boat" ? (n ? "boats" : "a boat") : n ? "vehicles" : "a vehicle"} to drive`; case "pickup_add": return `Scattering ${n}${nm || "things to pick up"}`;
    case "env_set": return `Making it ${[o.time, o.weather].filter(Boolean).join(" with ") || "look different"}`; case "hero_set": return `Changing what the hero can do`; case "hero_powers": { const ps = Array.isArray(o.powers) ? (o.powers as { name?: string }[]).map((q) => q.name).filter(Boolean).slice(0, 4).join(", ") : ""; return o.mode === "remove" ? "Taking powers away from the hero" : `Giving the hero ${ps ? `new powers: ${ps}` : "new powers"}`; } case "land_add": return o.kind === "island" ? "Raising an island with a bridge to it" : o.kind === "lake" ? "Digging a lake" : o.kind === "hill" ? "Raising a hill" : o.kind === "plateau" ? "Raising a plateau" : "Levelling the ground"; case "rules_set": return o.timeLimit ? `Adding a ${o.timeLimit} s timer` : "Setting the rules"; case "structure_add": return `Building ${n}${nm}`; case "make": return `Making ${nm}`; case "remove": return `Removing ${nm}`; case "move": return `Moving ${nm}`; case "scene_edit": return `Changing ${nm}`; case "hazard_add": return o.water ? `Turning the water to ${o.kind ?? "lava"}` : `Adding a ${o.kind ?? "lava"} ${o.kind === "heal" ? "spring" : "zone"}`; case "shop_add": return `Opening a shop${o.keeper ? ` kept by ${String(o.keeper).slice(0, 30)}` : ""}`; case "economy_set": return `Setting the money${o.coin ? `: ${String(o.coin).slice(0, 20)}` : ""}`; case "ride_add": return `Adding ${n}${o.kind ?? "a ride"}${n ? "s" : ""} to ride`; case "interior_add": return `Making ${nm || "a building"} enterable`;
    case "vegetation_remove": return "Clearing the plants there"; case "vegetation_add": return "Planting"; case "grow": return "Making the world larger"; case "remake": return `Making ${!o.target || /^(hero|me|my|player)/i.test(String(o.target)) ? "the hero" : String(o.target).slice(0, 30)} again, drawn first with a real face`; case "next_place": return "Starting the next place"; default: return "Changing the world"; } }
const modelName3d = (prompt: string) => { const t = prompt.replace(/^(a single|one|a|an)\s+/i, "").replace(/^(small |tall )?game (pickup item|character|creature|vehicle|asset)[:,]?\s*/i, "").split(/[,.:]/)[0].trim(); return `the ${t.slice(0, 40)}`; };
/** A world assistant change planned before the creator is asked: the model reads the message once, the operations are applied to a copy and
    capped by the account's budget, and the job is priced from them (the model call plus every 3D model they make). The plan is stored on the
    job and applied as it is after the yes, without asking the model again. */
export async function planAgent(message: string, ctx: Ctx, sink: ModelCall[], env: Env = process.env): Promise<{ steps: Step[]; summary: string; models: number }> {
  /* "make the rest of the kit" / "upgrade this world" (L2): no model call, the world's own unmade things planned on sheets and priced; made after the yes */
  if (REST_OF_KIT.test(message)) { const bp0 = blueprintOf(currentFiles(ctx.project)), lock0 = ctx.project.visual?.lock; if (bp0 && lock0) { const bpAll = structuredClone(bp0); promoteKitCast(bpAll); /* front LOOK2: the kit cast that waited joins the rest of the kit */ const r = await restOfKit(ctx.project.id, generationsOf(bpAll), lock0, ctx.project.ownerId, env).catch(() => null);
      if (r) return { steps: [step("s1", "world.models", `Making the rest of this world's kit: ${r.things} things`, [], { count: r.things, prepaid: true, plan: r.plan }, r.usd)], summary: `The rest of this world's kit: ${r.things} things for $${r.usd.toFixed(2)} (${r.plan.sheets.length} sheets${r.lines.some((l) => l.how === "cache") ? ", some from the cache for nothing" : ""}).`, models: r.things }; } }
  const files = currentFiles(ctx.project), bp = blueprintOf(files); if (!bp) return { steps: [step("s1", "world.agent", "Changing the world", [], { message, selection: ctx.selection ?? null }, PROVIDER_COST.analysisCall)], summary: "", models: 0 };
  const scene = readScene(files), r0 = await agentOps(message, bp, scene.items, ctx.selection ?? null, { sink, env }), r = { ...r0, ops: mergeOps(r0.ops) } /* FIX-COMP: "lots of vehicles" is one change with a count, never six identical steps */, cap = await budgetFor(ctx.project.ownerId, env).catch(() => Infinity), pl = planChange(bp, scene.items, r.ops, ctx.selection ?? null, cap);
  const steps = [step("s1", "world.agent", pl.summary || "Changing the world", [], { message, selection: ctx.selection ?? null, ops: r.ops, answer: r.answer }, PROVIDER_COST.analysisCall)];
  if (pl.fresh.length && ctx.project.visual?.lock) { const names = pl.fresh.map((g) => modelName3d(g.prompt)), list = names.length > 3 ? `${names.slice(0, 3).join(", ")} and ${names.length - 3} more` : names.join(names.length === 2 ? " and " : ", ");
    steps.push(step("s2", "world.models", `Making ${list} in 3D`, ["s1"], { count: pl.fresh.length, prepaid: true /* paid with the change, never asked about again */ }, pl.modelsUsd)); }
  return { steps, summary: pl.summary, models: pl.fresh.length };
}
export function firstAsWorld(intent: Intent, message: string, project: Project): Intent { if (project.current === 0 && intent.mode === "world" && message.trim()) return { ...intent, subject: message.slice(0, 300) } /* LF10: a first world is planned from the creator's own words, never from the intent model's paraphrase (live, "on the back of a giant walking turtle" lost the words the creature frame reads) */; return project.current === 0 && (intent.mode === "build" || intent.mode === "asset") && !NOT_A_PLACE.test(message.slice(0, 400)) /* a 2D or card game says so early; a long brief may mention a UI or a puzzle in passing */ ? { ...intent, mode: "world", subject: message.slice(0, 300), kind: "environment", reason: `${intent.reason}; a first request for a game in a place starts as its world` } : intent; }
export async function understand(message: string, ctx: Ctx, sink: ModelCall[], call: typeof callTool = callTool): Promise<Intent> {
  const v = ctx.project.versions.find((x) => x.n === ctx.project.current), items = v ? readScene(v.files).items : [];
  if (!(ctx.env ? !!ctx.env.ANTHROPIC_API_KEY : hasModel())) return understandByRules(message, items, ctx.selection);
  const bp = v ? blueprintOf(v.files) : null, scene = items.map((i) => `${i.id} (${i.name}${i.behaviors.length ? `, ${i.behaviors.map((b) => b.kind).join(" ")}` : ""})`).join(", ") || "nothing yet";
  const user = `The project: ${ctx.project.name}. ${bp ? `It is a world (${bp.style.art}, ${bp.water ? `water: ${bp.water.kind}` : "no water"}, ${bp.structures.length} buildings).` : v ? "It is a game." : "It has nothing built yet."} Placed things: ${scene}. Selected: ${ctx.selection ? JSON.stringify(ctx.selection) : "nothing"}.\nThe message: ${message.slice(0, 1200)}`;
  try { const r = await call<Intent>({ system: SYSTEM, user, tool: TOOL, maxTokens: 600, meter: { label: "Understand the request", sink } }); const i = r.input;
    return { mode: i.mode, subject: String(i.subject || message).slice(0, 300), kind: KINDS.includes(i.kind) ? i.kind : "prop", size: typeof i.size === "number" && i.size > 0 ? Math.min(400, i.size) : null, massive: !!i.massive, where: i.where?.kind ? { kind: i.where.kind, target: i.where.target } : { kind: "near-player" }, target: items.some((x) => x.id === i.target) ? i.target : ctx.selection?.kind === "object" ? ctx.selection.id : undefined, edits: i.edits, behavior: i.behavior === "training" ? "training" : undefined, reason: String(i.reason || "").slice(0, 300) };
  } catch { return understandByRules(message, items, ctx.selection); }
}

/* ---------- plan ---------- */
export type Cap = "copy.hero" | "world.agent" | "agent.op" | "world.fromText" | "world.research" | "world.gdd" | "world.space" | "world.fix" | "world.paint" | "world.models" | "world.code" | "world.art" | "image.generate" | "model3d.fromImage" | "asset.reuse" | "scene.place" | "scene.edit" | "behavior.attach" | "qa.scene" | "project.build";
export type StepState = "queued" | "waiting" | "running" | "asset-ready" | "applied" | "client" | "validated" | "done" | "failed" | "skipped" | "cancelled";
export interface Step { id: string; cap: Cap; label: string; state: StepState; needs: string[]; input: Record<string, unknown>; output?: Record<string, unknown>; provider?: string; usd: number; estUsd: number; job?: string; error?: string; tries: number; at: string; /** LIVE-BUILD: time spent in this step on the server, ms, and when it first started */ ms?: number; startedAt?: string }
export interface JobQuestion { text: string; choices: string[]; at: string; answered?: string; timedOut?: boolean }
export interface CreationJob {
  id: string; projectId: string; owner: string; message: string; intent: Intent; steps: Step[];
  /** CORE: the research notes and the game design document the world, its code and its look are made from; core.fallback when no model answered */ research?: Research; gdd?: GDD; core?: { fallback?: string; researchNote?: string; gddFaults?: string[] }; /** CORE-2: the space the level architect built from the GDD */ space?: SpacePlan;
  state: "awaiting-approval" | "running" | "waiting-client" | "done" | "failed" | "cancelled"; quote: { credits: number; directUsd: number }; chargeId?: string; charged: number; /** TESTMODE: an admin's test world, made by the cheapest makers (src/lib/assets/test-tier.ts) */ testTier?: boolean; /** FIX-CODER: the model provider refused for good (credit, key): the note people see, and the provider's words for an admin */ providerDown?: { kind: ProviderKind; note: string; detail?: string; at: string }; settled?: boolean; /** later charges, for steps priced only once the plan knew them (a world's own models) */ charges?: { id: string; amount: number; settled?: boolean }[]; approved?: string[]; spentUsd: number;
  versionBefore: number; versions: number[]; log: { at: string; msg: string }[]; createdAt: string; updatedAt: string; qaBudget: number;
  /** a world assistant change: one line of what it will do, shown on the approval card with its price */ summary?: string; /** FIX-COMP: the companion's own words to the creator for this message (what it understood, or the answer to a question) */ reply?: string;
  /** a world's vision: what Promis said it would create, said yes to (or changed) before anything was built */ vision?: Vision; /** front AI: what the understand step read from the request */ brief?: Brief; /** front UX: the one question the understand step asks, shown as a card with its choices (answered: the creator chose or wrote; timedOut: built on the best guess) */ question?: JobQuestion; /** said yes to the vision: what the world needs made after its plan (its own models) is made without asking again, while the credits allow */ preapproved?: boolean; /** what the creator was quoted for the whole job (build plus parts), shown with the vision */ price?: number; /** its own models wait only because the credits ran out */ short?: boolean;
}
const now = () => new Date().toISOString();
const step = (id: string, cap: Cap, label: string, needs: string[], input: Record<string, unknown>, estUsd = 0): Step => ({ id, cap, label, state: "queued", needs, input, usd: 0, estUsd, tries: 0, at: now() });
/** Promis's own models that a request may reuse before anything is generated (the anime village set and the cast). */
export function ownModelFor(subject: string): { ref: string; h: number; name: string } | null {
  const w = subject.toLowerCase(); for (const e of LIBRARY) { if ((e as { auto?: boolean }).auto === false) continue; const words = [e.kind, ...e.looks].filter((x) => !["anime", "japanese", "cartoon", "stylized", "cel-shaded", "hero"].includes(x)); /* FIX-STANDIN: the word "hero" alone never puts one of the cast on a request */ if (words.some((x) => new RegExp(`\\b${x}\\b`).test(w))) return { ref: e.ref, h: e.h, name: e.kind }; } return null;
}
const defaultSize = (k: AssetType, massive: boolean) => (k === "building" ? (massive ? 16 : 8) : k === "character" ? 1.8 : k === "creature" ? (massive ? 8 : 2.5) : k === "vehicle" ? 4 : k === "weapon" ? 1.2 : massive ? 4 : 1.4);
const figureOf = (k: AssetType) => (k === "character" || k === "creature" ? (k as "character" | "creature") : k === "building" ? "building" : k === "vehicle" ? "vehicle" : "prop");
export async function plan(intent: Intent, ctx: Ctx): Promise<Step[]> {
  const env = ctx.env ?? process.env, maker = pick3d(intent.kind, false, env), make3dUsd = makeUsd(intent.kind, env) /* a figure: its picture, the model and its rig */, size = intent.size ?? defaultSize(intent.kind, intent.massive);
  const genSteps = (): Step[] => [step("s1", "image.generate", `Describing ${intent.subject}`, [], { prompt: intent.subject, kind: intent.kind }, 0), step("s2", "model3d.fromImage", `Making ${intent.subject} in 3D`, ["s1"], { kind: intent.kind, height: size, provider: maker?.id ?? "fal-trellis" }, make3dUsd)];
  /* a world made by the world engine: the world assistant does whatever was asked, in it */
  if (intent.mode === "agent") return [step("s1", "world.agent", "Changing the world", [], { message: intent.subject, selection: ctx.selection ?? null }, PROVIDER_COST.analysisCall)];
  if (intent.mode === "world") return [step("s1", "world.fromText", "Planning the world", [], { prompt: intent.subject }) /* priced as a new build */, step("s2", "qa.scene", "Testing the world in the running game", ["s1"], {})];
  if (intent.mode === "image") return [step("s1", "image.generate", `Drawing ${intent.subject}`, [], { prompt: intent.subject, kind: "image" }, PROVIDER_COST.picture)];
  const reuse = async () => { const a = await findByName(ctx.project.id, intent.subject, ["character", "environment", "weapon", "building", "prop", "vehicle", "creature"]); if (a) return { ref: `assets/3d/${a.id}.glb`, asset: a.id, h: size, name: a.name }; const lib = libraryByName(intent.subject), own = lib ?? ownModelFor(intent.subject); return own ? { ref: own.ref, h: intent.size ?? (intent.massive ? own.h * 1.8 : own.h), name: own.name } : null; };
  if (intent.mode === "asset") { const r = await reuse(); return r ? [step("s1", "asset.reuse", `Using the ${r.name} Promis already has`, [], r)] : genSteps(); }
  if (intent.mode === "place") { const r = await reuse(); const s = r ? [step("s1", "asset.reuse", `Using the ${r.name} Promis already has`, [], { ...r, h: intent.size ?? r.h })] : genSteps(); const last = s[s.length - 1].id;
    return [...s, step(`s${s.length + 1}`, "scene.place", `Placing ${intent.subject}`, [last], { name: intent.subject, where: intent.where, height: r ? (intent.size ?? r.h) : size, selection: ctx.selection ?? null, ...(intent.drive ? { behaviors: [{ kind: "drive" }] } : {}) }), step(`s${s.length + 2}`, "qa.scene", "Testing it in the running game", [`s${s.length + 1}`], {})]; }
  if (intent.mode === "edit" && intent.target) return [step("s1", "scene.edit", `Changing ${intent.target}`, [], { target: intent.target, edits: intent.edits ?? {} }), step("s2", "qa.scene", "Testing the change", ["s1"], { ids: [intent.target] })];
  if (intent.mode === "gameplay" && intent.target && intent.behavior) return [step("s1", "behavior.attach", `Making ${intent.target} a ${intent.behavior} ground`, [], { target: intent.target, behavior: intent.behavior }), step("s2", "qa.scene", "Playing it to check it works", ["s1"], { ids: [intent.target] })];
  return [step("s1", "project.build", "Changing the game's code", [], { instruction: intent.subject })];
}
/** An image already in the project (made in Vision Studio, or uploaded) made into a 3D asset: no new drawing, only the 3D step. */
export function planFromImage(image: Asset, kind: AssetType, height: number, env: Env = process.env): Step[] {
  const maker = pick3d(kind, false, env); const s1: Step = { ...step("s1", "image.generate", `Using the picture ${image.name}`, [], { prompt: image.name, kind: "image" }), state: "done", output: { asset: image.id, url: image.storage.url, remote: (image as Asset & { remote?: string }).remote, reused: true } };
  return [s1, step("s2", "model3d.fromImage", `Making ${image.name} in 3D`, ["s1"], { kind, height, provider: maker?.id ?? "fal-trellis" }, TRIPO_USD + (motionOn(env) && (kind === "character" || kind === "creature") ? MOTION_USD : 0))];
}
/** The price before anything is spent: what the providers will cost, at the platform margin, in credits. Free steps cost nothing. */
export const quoteOf = (steps: Step[], usdPerCredit = 1) => { const directUsd = +steps.reduce((n, s) => n + s.estUsd, 0).toFixed(3); return { directUsd, credits: directUsd > 0 ? Math.max(1, Math.ceil(directUsd / (1 - MARGIN) / (1 - CARD_FEE) / (usdPerCredit || 1))) : 0 }; };

/* ---------- jobs ---------- */
const JOBS = (p: string) => `creation-jobs/${p.replace(/[^a-zA-Z0-9_-]/g, "_")}.json`;
export async function readJobs(project: string): Promise<CreationJob[]> { return (await store.getDoc<CreationJob[]>(JOBS(project))) ?? []; }
export async function saveJob(j: CreationJob) { j.updatedAt = now(); const all = await readJobs(j.projectId), i = all.findIndex((x) => x.id === j.id); if (i >= 0) all[i] = j; else all.push(j); await store.putDoc(JOBS(j.projectId), all.slice(-40)); return j; }
export async function newJob(message: string, intent: Intent, steps: Step[], ctx: Ctx, usdPerCredit = 1): Promise<CreationJob> {
  const q = quoteOf(steps, usdPerCredit), j: CreationJob = { id: `cj_${crypto.randomBytes(6).toString("hex")}`, projectId: ctx.project.id, owner: ctx.project.ownerId, message: message.slice(0, 8000), intent, steps, state: q.credits > 0 ? "awaiting-approval" : "running", quote: q, charged: 0, spentUsd: 0, versionBefore: ctx.project.current, versions: [], log: [{ at: now(), msg: `Understood as ${intent.mode}: ${intent.reason}` }], createdAt: now(), updatedAt: now(), qaBudget: 1 };
  return saveJob(j);
}
const say = (j: CreationJob, msg: string) => { j.log.push({ at: now(), msg: scrubProviders(msg) }); j.log = j.log.slice(-60); }; /* the build log is read by the person: no provider names in it */

/* ---------- versions ---------- */
async function commit(project: Project, files: Record<string, string>, summary: string, j: CreationJob): Promise<number> {
  const fresh = (await store.getProject(project.id, project.ownerId)) ?? project, n = Math.max(0, ...fresh.versions.map((v) => v.n)) + 1;
  fresh.versions.push({ n, at: now(), summary: summary.slice(0, 200), files, findings: [], mode: "model" }); fresh.current = n; fresh.updatedAt = now(); if (project.visual) fresh.visual = project.visual; /* a world made by words keeps its style lock */
  await store.saveProject(fresh); Object.assign(project, fresh); j.versions.push(n); return n;
}
const currentFiles = (p: Project) => p.versions.find((v) => v.n === p.current)?.files ?? {};

/* ---------- where things go ---------- */
export function placeFor(project: Project, where: Intent["where"], height: number, selection: Ctx["selection"]): { x: number; z: number; yaw: number; why: string } {
  const files = currentFiles(project), bp = blueprintOf(files), scene = readScene(files), foot = Math.max(2, height * 0.6), taken = [...(bp?.structures ?? []).map((s) => [s.x, s.z, (s.size || 6) * 0.6]), ...scene.items.map((i) => [i.x, i.z, i.height * i.scale * 0.6])] as [number, number, number][];
  const free = (x: number, z: number) => !taken.some(([a, b, r]) => Math.hypot(a - x, b - z) < r + foot) && (!bp?.water || bp.water.kind === "river" || bp.water.kind === "sea" || Math.hypot(x - bp.water.x, z - bp.water.z) > bp.water.r + foot);
  const near = (cx: number, cz: number, ring: number, face?: [number, number]) => { for (let r = ring; r < ring + 60; r += 3) for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r; if (free(x, z) && (!bp || Math.hypot(x, z) < bp.size * 0.42)) return { x, z, yaw: face ? Math.atan2(face[0] - x, face[1] - z) : Math.atan2(cx - x, cz - z) }; } return { x: cx + ring, z: cz, yaw: 0 }; };
  if (where.kind === "selection" && selection) { const p = selection.kind === "point" ? selection.point : selection.point ?? [0, 0, 0]; return { ...near(p[0], p[2], 0), why: "where you pointed" }; }
  const t = (where.target || "").toLowerCase(), vil = bp?.regions.find((r) => r.kind === "village");
  if (where.kind === "beside" && bp?.water && /river|stream|water|lake|pond|sea|shore|å|flod|sjö|vatten/.test(t)) {
    const W = bp.water, pts = W.points && W.points.length ? W.points : [[W.x, W.z]] as [number, number][], from = vil ? [vil.x, vil.z] : [bp.spawn.x, bp.spawn.z];
    let best = pts[0]; for (const p of pts) if (Math.hypot(p[0] - from[0], p[1] - from[1]) < Math.hypot(best[0] - from[0], best[1] - from[1])) best = p;
    const clear = W.kind === "river" ? 7 + foot : W.kind === "sea" ? 0 : W.r + foot + 2, a = Math.atan2(from[1] - best[1], from[0] - best[0]);
    for (let d = clear; d < clear + 40; d += 2) { const x = best[0] + Math.cos(a) * d, z = best[1] + Math.sin(a) * d; if (free(x, z) && !(W.points || []).some((q) => Math.hypot(q[0] - x, q[1] - z) < 6 + foot)) return { x, z, yaw: Math.atan2(best[0] - x, best[1] - z), why: `beside the ${W.kind}, on the village side` }; }
  }
  if (where.kind === "beside" && t) { const s = scene.items.find((i) => i.id === t || i.name.toLowerCase().includes(t) || t.includes(i.name.toLowerCase()) || t.replace(/-/g, " ").includes(i.name.toLowerCase())); if (s) return { ...near(s.x, s.z, s.height * s.scale * 0.6 + foot + 2), why: `beside ${s.name}` }; }
  if (where.kind === "center" && vil) return { ...near(vil.x, vil.z, 0), why: "in the middle of the village" };
  const sp = bp?.spawn ?? { x: 0, z: 0, yaw: 0 }; return { ...near(sp.x + Math.sin(sp.yaw) * (12 + foot), sp.z + Math.cos(sp.yaw) * (12 + foot), 0, [sp.x, sp.z]), why: "in front of where the player starts" };
}

/* ---------- running steps ---------- */
/** The lands of the creator's other worlds, newest first (at most six): a new world is not laid as the same map as one they already made. */
export async function earlierWorlds(project: Pick<Project, "id" | "ownerId">, io: { list?: (owner: string) => Promise<{ id: string }[]>; get?: (id: string, owner: string) => Promise<Project | null> } = {}): Promise<Blueprint[]> {
  const list = io.list ?? ((o: string) => store.listProjects(o)), get = io.get ?? ((id: string, o: string) => store.getProject(id, o)), out: Blueprint[] = [];
  try { const all = (await list(project.ownerId)).filter((x) => x.id !== project.id).slice(0, 12);
    for (const x of all) { if (out.length >= 6) break; const p = await get(x.id, project.ownerId).catch(() => null); if (!p) continue; const bp = blueprintOf(currentFiles(p)); if ((bp?.terrain as unknown as { format?: { script?: WorldScript } } | undefined)?.format?.script) out.push(bp as Blueprint); } } catch { /* a creator whose list cannot be read gets the plain plan */ }
  return out; }
export async function earlierScripts(project: Pick<Project, "id" | "ownerId">, io: Parameters<typeof earlierWorlds>[1] = {}): Promise<WorldScript[]> { return (await earlierWorlds(project, io)).map((bp) => (bp.terrain as unknown as { format: { script: WorldScript } }).format.script); }
export interface Advance { /** the creator's earlier lands; left out, they are read from the creator's own projects */ earlier?: WorldScript[]; /** pays for a world's own models when the plan asks for them: they are made at once, never waiting for a yes */ pay?: (j: CreationJob) => Promise<{ ok: boolean; error?: string }>; usdPerCredit?: number; env?: Env; fetcher?: typeof fetch; budgetMs?: number; sink?: ModelCall[]; analyze?: Parameters<typeof planWorldFromText>[2]["analyze"]; tier?: QualityTier }
const kindOf3d = (k: AssetType) => (k === "character" ? "character" : k === "creature" ? "creature" : k === "building" ? "building" : k === "vehicle" ? "vehicle" : "prop") as "character" | "creature" | "building" | "vehicle" | "prop";
function stylePrompt(project: Project, subject: string, kind: AssetType) {
  const lock = project.visual?.lock, look = lock ? `${lock.rules.slice(0, 3).join(" ")} Palette: ${Object.values(lock.palette).slice(0, 8).join(" ")}.` : project.dna ? `In the look of the game ${project.name}.` : "";
  return kind === "image" ? `${subject}. ${look}`.slice(0, 1400) : `ONE ${subject}, the whole of it, front three-quarter view, alone on a plain light grey background, no ground, no shadow, no text. ${kind === "character" || kind === "creature" ? "Standing in a relaxed A-pose, arms away from the body, empty hands. " : ""}${look}`.slice(0, 1400);
}
/** Moves a job on by as much as fits in the time given. Safe to call again and again: a step that waits on a provider is picked up where it was. */
/** CODERSPEED: the lock of each job this instance runs, so a long step (the coder) can hold it for as long as it may run */
const JOB_LOCKS = new Map<string, { lk: string; me: string }>();
/** CODERSPEED: how long one coder round may run. The creation routes run up to 800 s (Vercel Pro, fluid compute); a round takes 1 to 2 min. */
export const CODER_ABORT_MS = Math.max(60000, Number(process.env.PROMIS_CODER_ABORT_MS) || 740000);
export async function advance(j: CreationJob, project: Project, o: Advance = {}): Promise<CreationJob> {
  const env = j.testTier ? testEnv(o.env ?? process.env) : o.env ?? process.env, f = o.fetcher ?? fetch, t0 = Date.now(), budget = o.budgetMs ?? 40000, sink = o.sink ?? [];
  if (j.state === "awaiting-approval" || j.state === "cancelled" || j.state === "done" || j.state === "failed") return j;
  /* one runner at a time per job: a second tab (or a second poll) that finds the job being run takes what it said yes to into the saved job and
     shows that, so no step (a change committed, a model asked of Tripo) is ever run twice */
  const lk = `creation-locks/${j.id.replace(/[^a-zA-Z0-9_-]/g, "_")}.json`, me = crypto.randomBytes(6).toString("hex"), held = await store.getDoc<{ until: number; by: string }>(lk).catch(() => null);
  if (held && held.until > Date.now()) { const cur = (await readJobs(j.projectId).catch(() => [])).find((x) => x.id === j.id); if (!cur) return j;
    cur.approved = [...new Set([...(cur.approved ?? []), ...(j.approved ?? [])])]; if (j.chargeId && !cur.chargeId) { cur.chargeId = j.chargeId; cur.charged = j.charged; }
    for (const c of j.charges ?? []) if (!(cur.charges ?? []).some((x) => x.id === c.id)) cur.charges = [...(cur.charges ?? []), c];
    if (cur.state === "awaiting-approval" && cur.steps.every((x) => !x.input.needsApproval || (cur.approved ?? []).includes(x.id))) cur.state = "running"; return saveJob(cur); }
  await store.putDoc(lk, { until: Date.now() + budget + 30000, by: me }).catch(() => {}); JOB_LOCKS.set(j.id, { lk, me });
  try { return await advanceHeld(j, project, o, env, f, t0, budget, sink); }
  finally { JOB_LOCKS.delete(j.id); const now0 = await store.getDoc<{ until: number; by: string }>(lk).catch(() => null); if (now0?.by === me) await store.putDoc(lk, { until: 0, by: me }).catch(() => {}); }
}
/** The saved job, when it was cancelled while this copy of it ran: the cancel is what stands. */
const cancelledCopy = async (j: CreationJob) => { const st = (await readJobs(j.projectId).catch(() => [])).find((x) => x.id === j.id); return st?.state === "cancelled" ? st : null; };
async function advanceHeld(j: CreationJob, project: Project, o: Advance, env: Env, f: typeof fetch, t0: number, budget: number, sink: ModelCall[]): Promise<CreationJob> {
  j.state = "running";
  for (let guard = 0; guard < 20 && (guard === 0 || Date.now() - t0 < budget); guard++) { /* closer 9: the first pass always runs, even when the lock and store took the budget under load */
    /* cancelled meanwhile (another tab, or a changed vision): it stops here and the cancel stands, never written over */
    { const st = await cancelledCopy(j); if (st) return st; }
    const ready = j.steps.filter((s) => (s.state === "queued" || s.state === "running" || s.state === "waiting") && s.needs.every((n) => ["done", "validated", "applied", "asset-ready"].includes(j.steps.find((x) => x.id === n)!.state)));
    const blocked = j.steps.filter((s) => s.state === "queued" && s.needs.some((n) => ["failed", "cancelled", "skipped"].includes(j.steps.find((x) => x.id === n)!.state)));
    for (const s of blocked) { s.state = "skipped"; s.error = s.input.optional ? undefined : "a step it needs did not finish"; }
    if (!ready.length) break;
    const gate = ready.find((x) => x.input.needsApproval && !(j.approved ?? []).includes(x.id));
    if (gate) { j.quote = quoteOf([gate], o.usdPerCredit);
      /* a world's painting and its own models are never asked about: paid from the credits (all of them at once) and made */
      if ((gate.cap === "world.models" || gate.cap === "world.paint") && o.pay) { j.quote = quoteOf(j.steps.filter((x) => x.input.needsApproval && !(j.approved ?? []).includes(x.id) && (x.cap === "world.models" || x.cap === "world.paint")), o.usdPerCredit); const r = await o.pay(j); if (r.ok) { j.short = false; say(j, `${gate.label}${j.quote.credits ? ` (${j.quote.credits} credits)` : ""}.`); await saveJob(j); continue; } j.short = true; j.state = "awaiting-approval"; say(j, `Not enough credits to make the world's own models (${j.quote.credits} credits). They stand in until credits are added.`); return saveJob(j); }
      j.state = "awaiting-approval"; say(j, `Waiting for approval: ${gate.label}.`); return saveJob(j); }
    let moved = false;
    for (const s of ready) { if (j.providerDown && MODEL_CAPS.has(s.cap) && !RULE_FALLBACK.has(s.cap)) { s.state = "skipped"; s.error = j.providerDown.note; continue; } const before = s.state, tS = Date.now(); if (!s.startedAt) s.startedAt = now(); try { await run(s, j, project, { env, f, sink, analyze: o.analyze, tier: o.tier, earlier: o.earlier }); if (s.error && ["applied", "done", "validated", "asset-ready", "client"].includes(s.state)) s.error = undefined; /* a retry that worked: its first error is history, not the state */ } catch (e) { s.tries++; console.warn("[director] step", s.cap, (e as Error).message.slice(0, 400)); /* the raw text for us, in the logs */ s.error = publicError((e as Error).message); s.state = s.tries >= 2 || (e as { final?: boolean }).final ? "failed" : "queued"; say(j, `${s.label}: ${s.error}`);
        if (s.state === "failed" && s.input.optional) { s.output = { ...(s.output ?? {}), note: s.error }; s.error = undefined; s.state = "skipped"; say(j, "Your own hero could not be made right now, so the game keeps its own hero. You can make one later in Assets."); } /* 12 Dec 2026: an extra (a copy's own hero) that cannot be made is no failure of the game */ } s.at = now(); s.ms = (s.ms ?? 0) + (Date.now() - tS); /* LIVE-BUILD: each step timed */ if (["applied", "done", "validated", "asset-ready", "failed"].includes(s.state) && !["applied", "done", "validated", "asset-ready", "failed"].includes(before)) say(j, `Timing: ${s.label} took ${((s.ms ?? 0) / 1000).toFixed(1)} s.`); if (s.state !== before || s.state === "done") moved = true; stopOnProvider(j, providerFaultSince(tS)); }
    await saveJob(j); if (!moved) await new Promise((r) => setTimeout(r, 1500));
  }
  { const st = await cancelledCopy(j); if (st) return st; }
  const open = j.steps.filter((s) => !["done", "validated", "applied", "asset-ready", "failed", "skipped", "cancelled"].includes(s.state));
  j.state = open.length === 0 ? (j.steps.some((s) => s.state === "failed") ? "failed" : "done") : open.every((s) => s.state === "client") ? "waiting-client" : "running";
  j.spentUsd = +j.steps.reduce((n, s) => n + s.usd, 0).toFixed(4); return saveJob(j);
}
/** FIX-CODER: live on 37 the provider refused every call (credit balance too low), and the build still ran four code repairs and showed
    "The model is being updated". A refusal that waiting cannot cure (credit, key) stops every step that needs the model, at once, with one
    honest line; an admin's test world also gets the provider's own words. Steps that need no model (the world's own models at fal) go on. */
/** steps that need the model but have a whole path without it: they are run, not skipped, when the model is down */
export const RULE_FALLBACK = new Set<string>(["world.fromText"]);
export const MODEL_CAPS = new Set<string>(["world.agent", "agent.op", "world.research", "world.gdd", "world.space", "world.fix", "world.code", "world.art", "world.fromText"]);
export function stopOnProvider(j: CreationJob, pf: { kind: ProviderKind; detail: string } | null): boolean {
  if (!pf || !fatalProvider(pf.kind) || j.providerDown) return false;
  const note = providerNote(pf.kind, pf.detail, false); j.providerDown = { kind: pf.kind, note, ...(j.testTier ? { detail: pf.detail.slice(0, 300) } : {}), at: new Date().toISOString() };
  for (const x of j.steps) if (MODEL_CAPS.has(x.cap) && !RULE_FALLBACK.has(x.cap) && ["queued", "running", "waiting"].includes(x.state)) { x.state = "skipped"; x.error = note; }
  /* never a world left at its first look: the world is still planned, from the rules and the vision's own lines, with every model step it waited on let go */
  j.core = { ...(j.core ?? {}), fallback: j.core?.fallback ?? "the model is down" } as typeof j.core;
  for (const x of j.steps) if (RULE_FALLBACK.has(x.cap) && ["queued", "running", "waiting"].includes(x.state)) { x.needs = x.needs.filter((n) => j.steps.find((y) => y.id === n)?.state !== "skipped"); if (x.state === "running" && !j.gdd) x.state = "queued"; }
  say(j, j.testTier ? providerNote(pf.kind, pf.detail, true) : note); return true;
}
const out = (j: CreationJob, id: string) => j.steps.find((s) => s.id === id)?.output ?? {};
/** 12 Dec 2026: a copy of a showcase game or a block world is code: changed by exact edits the model writes, checked to compile */
const isCodeGame = (files: Record<string, string>) => !!copyOf(files) || String(files[GAME_PATH] ?? "").includes(BLOCK_MARK);
async function changeCodeGame(project: Project, files: Record<string, string>, msg: string, s: Step, j: CreationJob, sink: ModelCall[]): Promise<void> {
  const cp = copyOf(files), kind: "kit" | "config" = cp ? cp.kind : "config"; s.state = "running"; await saveJob(j).catch(() => {});
  const ac = new AbortController(), timer = setTimeout(() => ac.abort(), 240000);
  const r = await editGame(String(files[GAME_PATH]), msg.trim(), { kind, title: project.name || "the game", sink, signal: ac.signal }).finally(() => clearTimeout(timer));
  if (!r.ok) throw Object.assign(new Error(r.error), { final: true });
  const n = await commit(project, { ...files, [GAME_PATH]: r.code }, msg.trim().slice(0, 120) || "A change", j); s.output = { version: n, edited: true }; s.state = "applied"; say(j, r.said);
  for (const x of j.steps) if (x !== s && ["queued", "waiting"].includes(x.state) && /^world\.(research|gdd|space|code|models|paint|art|fix)$/.test(x.cap)) { x.state = "skipped"; x.error = "a code game is changed in one step"; }
  for (const x of j.steps) if (x.cap === "qa.scene" && ["queued", "waiting"].includes(x.state)) { x.state = "done"; x.output = { note: "checked to compile" }; }
}
async function run(s: Step, j: CreationJob, project: Project, c: { env: Env; f: typeof fetch; sink: ModelCall[]; analyze?: Advance["analyze"]; tier?: QualityTier; earlier?: WorldScript[] }) {
  const { env, f } = c;
  switch (s.cap) {
    case "world.agent": {
      const files = currentFiles(project), bp = blueprintOf(files); if (!bp && isCodeGame(files)) { await changeCodeGame(project, files, String(s.input.message ?? ""), s, j, c.sink); return; } if (!bp) throw Object.assign(new Error("this world has no blueprint to change"), { final: true }); /* closer 9: a retry cannot add a blueprint, so it fails at once */
      const scene = readScene(files), msg = String(s.input.message ?? ""), sel = (s.input.selection ?? null) as Ctx["selection"] | null; s.state = "running";
      /* the plan the creator was quoted (and said yes to) is applied as it was: the model is not asked again; a job made without a quote asks it now */
      const stored = Array.isArray(s.input.ops) ? (s.input.ops as unknown[]).flatMap((x) => { const q = Op.safeParse(x); return q.success ? [q.data] : []; }) : null;
      /* front AI: the request is understood first; an unsure one gets one question and changes nothing; a request about feel or look never adds things */
      const ub = stored ? null : await understandRequest(msg, { env, sink: c.sink, chat: { summary: `${bp.style?.art ?? ""} ${((bp as unknown as { brief?: { kit?: string } }).brief?.kit) ?? ""} ${JSON.stringify((bp as unknown as { playMode?: unknown }).playMode ?? "third person")}`.slice(0, 600) } }).catch(() => null);
      const ask = questionOf(ub?.brief);
      if (ask && ub?.brief.question) j.question = { text: ub.brief.question.text, choices: ub.brief.question.choices.slice(0, 4), at: new Date().toISOString() }; /* front UX: the chat shows it as a card */
      const r0 = stored ? { ops: stored, answer: String(s.input.answer ?? "Done.") } : ask ? { ops: [] as Op[], answer: ask } : await agentOps(msg, bp, scene.items, sel, { sink: c.sink, env, brief: ub?.brief.by === "model" ? briefLine(ub.brief) : undefined });
      const vt = vetoAdds(r0.ops as unknown as { op: string }[], ub?.brief, msg), r = { ...r0, ops: vt.ops as unknown as Op[] }; if (vt.dropped.length) say(j, `Left out what a change of feel does not need: ${vt.dropped.join(", ")}.`);
      /* each thing to do is a line in the chat, ticked as it is applied */
      const lines = r.ops.map((o) => { const st: Step = { ...step(`s${j.steps.length + 1}`, "agent.op", opLine(o), [s.id], {}), state: "queued" }; j.steps.push(st); return st; }); if (lines.length) await saveJob(j);
      const cap = await budgetFor(project.ownerId, env).catch(() => Infinity), pl = planChange(bp, scene.items, r.ops, sel, cap), a = pl.a;
      /* how the game is seen and played, asked in the chat ("make it first person", "turn this into a top-down racing game"): the pieces named change, in the saved world and in the running one */
      const mop = modeOpFromChat(msg) ?? (!ask && ub?.brief && (ub.brief.intent === "feel" || ub.brief.intent === "style") && Object.keys(ub.brief.mode).length ? { op: "mode.set" as const, mode: ub.brief.mode } : null); if (mop) { a.bp = applyModeOp(a.bp, mop); a.changed.push("mode"); }
      /* front AI: a look the request asks for ("cel-shaded", "mer som en Pixar-film") restyles the world's light and its own forms; made models keep their colours */
      if (!ask && ub?.brief?.style && (ub.brief.intent === "style" || ub.brief.intent === "feel") && ub.brief.style !== ((a.bp as unknown as { render?: { style?: string } }).render?.style)) { try { a.bp = restyle(a.bp as Blueprint, ub.brief.style, msg) as typeof a.bp; a.changed.push("style"); } catch { /* the look stays */ } }
      /* front W12: the look is asked by its own words too when the understand step gave none (its model failed or is off): "make it cel-shaded", "mer realistiskt", "gör det i pixelstil", "darker and gothic" */
      else if (!ask && !a.changed.includes("style")) { const sid = styleFromChat(msg); if (sid && sid !== ((a.bp as unknown as { render?: { style?: string } }).render?.style)) { try { a.bp = restyle(a.bp as Blueprint, sid, msg) as typeof a.bp; a.changed.push("style"); } catch { /* the look stays */ } } }
      /* a first game written for another way of playing is written again for this one */
      let refit: string | undefined; { const og = oneGame(bp, a.bp, msg); if (og.note) { a.bp = og.bp; refit = og.note; if (!a.changed.includes("rules")) a.changed.push("rules"); } } if (mop || r.ops.some((q) => (q as { op: string }).op === "mode_set")) { const rf = refitGame(a.bp, String(project.prompt ?? "")); if (rf.note) { a.bp = rf.bp; refit = rf.note; if (!a.changed.includes("rules")) a.changed.push("rules"); } }
      for (const ln of lines) { ln.state = "applied"; ln.output = { note: true }; } await saveJob(j);
      let sc = scene; if (a.sceneOps.length) { const x = applySceneOps(scene, a.sceneOps); sc = x.scene; }
      const n = a.changed.length ? await commit(project, withScene(worldFiles(a.bp, project.name || "World", project.visual?.lock), sc), `World assistant: ${msg.slice(0, 60)}`, j) : project.current;
      /* into the running world as it is: nothing reloads unless the change needs new land (a larger world, the next place) */
      if (a.changed.length) assignRefs(a.bp); /* the files the saved version gives its new models, so the running world swaps them in when made */
      const live0 = a.changed.length ? (a.changed.includes("style") ? null /* front W12: a new look is drawn by the stage itself (its post pass, sky, light and the engine's own forms): the running world is built again from the new version, so the style shows at once */ : liveOpsOf(a, bp)) : [], mset = !mop && r.ops.some((q) => (q as { op: string }).op === "mode_set") && (a.bp as unknown as { playMode?: PlayMode }).playMode ? { op: "mode.set", mode: (a.bp as unknown as { playMode: PlayMode }).playMode, replace: true } : null /* R: the model chose the way of playing (world-agent op mode_set): the running world gets the same change */, liveMode = mop ?? mset, live = live0 && liveMode ? [...live0, liveMode as unknown as (typeof live0)[number]] : live0;
      s.usd = stored ? 0 /* the model call was paid when the plan was quoted */ : PROVIDER_COST.analysisCall; s.state = "applied"; say(j, r.answer); if (mop) say(j, modeLine((a.bp as unknown as { playMode: PlayMode }).playMode)); if (refit) say(j, refit);
      s.output = { version: n, answer: r.answer, done: [...r.ops.map((o) => o.op), ...(mop ? ["mode.set"] : [])], ...(a.lifeOnly ? { life: a.bp.life ?? {} } : {}), ...(live ? { live, ...(a.sceneOps.length ? { ops: a.sceneOps } : {}) } : { construct: true }) };
      /* a larger world, and the models this change needs (a vehicle, a person, a thing of its own look): made now, swapped in as they arrive */
      if (a.grow) j.steps.push({ ...step(`s${j.steps.length + 1}`, "world.fromText", "Making the world larger", [s.id], { prompt: msg }) });
      const planned = j.steps.find((x) => x.cap === "world.models" && x.needs.includes(s.id));
      if (pl.fresh.length && project.visual?.lock && !planned) { const names = pl.fresh.map((g) => modelName3d(g.prompt)), list = names.length > 3 ? `${names.slice(0, 3).join(", ")} and ${names.length - 3} more` : names.join(names.length === 2 ? " and " : ", ");
        j.steps.push({ ...step(`s${j.steps.length + 1}`, "world.models", `Making ${list} in 3D`, [s.id], { count: pl.fresh.length, needsApproval: true }, pl.modelsUsd) }); }
      if (planned && !pl.fresh.length) { planned.state = "skipped"; planned.error = undefined; }
      /* the next place: started now, as its own job the Lab drives (the creator asked for it, so it is their yes) */
      if (a.nextPlace) { const nb = blueprintOf(currentFiles(project)); if (nb?.play && (nb.paint || nb.skyline)) { const { startNextPlace } = await import("./next-place"); const np = await startNextPlace(project, nb); if (np.ok) { s.output = { ...s.output, nextJob: np.job }; say(j, `Building the next place: ${nb.play.next.name}.`); } else say(j, `The next place could not start: ${np.error}`); } else say(j, "This world has no next place to build yet."); }
      return; }
    case "world.research": { /* CORE: the idea looked up on the web, its own call (under 100 s) */ s.state = "running"; say(j, await runResearch(String(s.input.prompt), j, { sink: c.sink, env, signal: AbortSignal.timeout(100000) })); s.usd = j.research?.error ? 0 : RESEARCH_USD; s.output = { searches: j.research?.searches ?? 0, never: j.research?.never ?? [], originals: j.research?.originals ?? [] }; s.state = "applied"; return; }
    case "world.gdd": { /* CORE: the game design document, its own call */ s.state = "running"; say(j, await runGdd(String(s.input.prompt), j, { sink: c.sink, signal: AbortSignal.timeout(105000) })); s.usd = j.gdd ? GDD_USD : 0; s.output = { gdd: !!j.gdd, title: j.gdd?.title ?? null, fallback: j.core?.fallback ?? null }; s.state = "applied"; return; }
    case "world.space": { /* CORE-2: the level architect turns the GDD's world into a space, its own call; with no GDD (the emergency fallback) nothing to do */
      if (!j.gdd) { s.state = "applied"; s.output = { fallback: true }; return; } /* applied, so the world step that waits on it runs its fallback */ s.state = "running";
      const sp = await designSpace(j.gdd, gddLines(j.gdd), { sink: c.sink, signal: AbortSignal.timeout(80000), visual: j.research?.visual?.slice(0, 6) }); j.space = sp.plan;
      s.usd = sp.plan.by === "model" ? SPACE_USD : 0; s.output = { by: sp.plan.by, tools: sp.plan.tools, faults: sp.faults.slice(0, 4), error: sp.error ?? null }; s.state = "applied";
      say(j, `Space planned ${sp.plan.by === "model" ? "by the level architect" : "from the design's own structure (no model answered)"}: ${spaceLines(sp.plan).join(" ").slice(0, 300)}`); return; }
    case "world.fromText": {
      /* 12 Dec 2026, the owner: any game can be made. A game of blocks (mine, build, craft, survive) is made in the engine's own block
         style, a whole playable world in one step: its own name, places, people and creatures, its climate read from the words */
      /* 12 Dec 2026, the owner: "Build one like this" is the showcase game itself, an exact copy, played with the creator's own hero:
         Promis makes them a character of their own (words to Tripo, rigged) and the copy is played with it when it is ready */
      { const cur = currentFiles(project), like = (project as { like?: string }).like;
        /* 12 Dec 2026, the owner: the showcase's own text unchanged is a copy of that game; the creator's own words (the text changed,
           something added) make a new game of their own in that game's style and format, never the copy */
        const idea0 = like ? (WORLDS.find((w) => w.id === like)?.idea ?? "") : "", norm = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(), asked = String(s.input.prompt ?? "");
        const sameText = !!idea0 && norm(asked) === norm(idea0);
        if (like && isCopyable(like) && !sameText && !copyOf(cur) && !blueprintOf(cur) && !s.input.styled) { s.input.styled = true; s.input.prompt = `${asked}\n\nMake it in the style and format of this kind of game (its look, how it plays, how much it holds), but as a new game of its own with its own world, story, names and characters: ${idea0}. The look: ${SHOWCASE_LOOK[like] ?? "the same art style"}.`.slice(0, 7000); say(j, "A new game of your own, in the style of the game you started from."); }
        if (like && isCopyable(like) && sameText && !copyOf(cur) && !blueprintOf(cur)) { s.state = "running";
          const files = await copyFiles(like, project.name || "My game", f, project.id), n = await commit(project, files, `A copy of the showcase game, ready to play`, j);
          for (const x of j.steps) if (x !== s && ["queued", "waiting"].includes(x.state) && /^world\.(research|gdd|space|code|models|paint|art|fix)$/.test(x.cap)) { x.state = "skipped"; x.error = "a copy plays as the showcase game"; } for (const x of j.steps) if (x.cap === "qa.scene" && ["queued", "waiting"].includes(x.state)) { x.state = "done"; x.output = { note: "a copy of a showcase game Promis has tested" }; }
          if (copyHasHero(like)) { const base = j.steps.length, a = `s${base + 1}`, b = `s${base + 2}`, h = `s${base + 3}`, who = originalLook(String(s.input.heroWords ?? "") || `the player's own hero for this game, a new character made to stand in it: ${SHOWCASE_LOOK[like] ?? String(s.input.prompt).slice(0, 300)}`);
            j.steps.push(step(a, "image.generate", "Describing your own hero", [s.id], { prompt: who, kind: "character", optional: true }, 0), step(b, "model3d.fromImage", "Making your own hero in 3D", [a], { kind: "character", height: 1.8, provider: "tripo", hero: true, optional: true }, TRIPO_USD + (motionOn(env) ? MOTION_USD : 0)), step(h, "copy.hero", "Playing the game as your own hero", [b], { optional: true }, 0)); }
          s.usd = 0; s.output = { version: n, construct: false, copy: like }; s.state = "applied";
          say(j, `Your copy of the game is ready to play (version ${n}).${copyHasHero(like) ? " Promis is making your own hero now; the game switches to it when it is ready." : ""}`); return; } }
      { const words = String(s.input.prompt), cur = currentFiles(project), already = String(cur[GAME_PATH] ?? "").includes(BLOCK_MARK);
        if (isCodeGame(cur) && !blueprintOf(cur)) { await changeCodeGame(project, cur, words, s, j, c.sink); return; } /* a code game already here is changed, never made again */
        if (!already && !blueprintOf(cur) && isBlockWorld(words, (j.brief as unknown as { style?: string | null } | undefined)?.style ?? null)) { s.state = "running";
          const seed = hashSeed(`${project.id}:${words}`), files = blockWorldFiles(`${project.prompt ?? ""} ${words}`, project.name || "Block World", seed, `w-${project.id}`.slice(0, 40));
          const n = await commit(project, files, already ? "The block world made again" : "A world of blocks: dig, build and survive", j);
          for (const x of j.steps) if (x !== s && ["queued", "waiting"].includes(x.state) && /^world\.(research|gdd|space|code|models|paint|art|fix)$/.test(x.cap)) { x.state = "skipped"; x.error = "a block world is complete in its first step"; }
          s.usd = 0; s.output = { version: n, construct: false, blocks: true }; s.state = "applied";
          say(j, "Your block world is ready: a world of cubes in first person where you dig, build and fight, with a camp, places to find, creatures, quests and a boss. Click the world to play."); return; } }
      /* a world that stands already is made larger, never made again: it keeps all it has, its look and its hero, and gains new land round it */
      { const before = blueprintOf(currentFiles(project)), lock0 = project.visual?.lock;
        if (before && lock0 && !isInstant(before) /* LIVE-BUILD: a first look is replaced, never grown */ && before.mode !== "interior" && before.structures.length + before.vegetation.length > 0) { s.state = "running";
          const ask = String(s.input.prompt), words = `${project.prompt ?? ""}. ${ask}`.slice(0, 2000), size = nextSize(before.size);
          const plan = await planWorldFromText(words, { prompt: words, tier: c.tier ?? "standard", gameplay: true, sizeM: size }, { sink: c.sink, analyze: c.analyze });
          const th = TIERS[c.tier ?? "standard"].hero; if (libraryKit(env)) buildKit(plan.blueprint, th === "library" ? "hunyuan3d" : th, { lock: lock0, words, env });
          const grown = expandWorld(before, plan.blueprint), name = project.name || "World";
          const files = withScene(worldFiles(grown.bp, name, lock0), { version: 1, look: grown.bp.style.art, items: readScene(currentFiles(project)).items });
          const n = await commit(project, files, `The world made larger: ${before.size} m to ${grown.bp.size} m`, j);
          s.usd = PROVIDER_COST.analysisCall; s.output = { version: n, construct: true, grown: true, size: grown.bp.size, ...grown.added };
          s.state = "applied"; say(j, `The world grew from ${before.size} m to ${grown.bp.size} m across, keeping all it had: ${grown.added.regions} new places, ${grown.added.structures} buildings, ${grown.added.props} things and ${grown.added.plants} plants round it.`); return; } }
      /* CORE: the main path. Before anything is built the idea is researched and its game design written, each in its own step; this step waits for them */
      if (coreOn({ env, testTier: !!j.testTier }) && !j.gdd && !j.core?.fallback && !s.input.core) { s.input.core = true; const rId = `s${j.steps.length + 1}`, gId = `s${j.steps.length + 2}`, pr = String(s.input.prompt).slice(0, 2000);
        j.steps.push({ ...step(rId, "world.research", "Researching your idea on the web", [], { prompt: pr }, RESEARCH_USD) }, { ...step(gId, "world.gdd", "Writing this game's design", [rId], { prompt: pr }, GDD_USD) });
        const spId = `s${j.steps.length + 1}`; j.steps.push({ ...step(spId, "world.space", "Building this game's space from its design", [gId], { prompt: pr }, SPACE_USD) }); /* CORE-2 */
        s.needs = [...s.needs, gId, spId]; s.state = "queued"; say(j, "The AI creative director researches your idea and writes its game design before anything is built.");
        /* LIVE-BUILD: the creator sees a place at once. A first look from the vision and the understand step's framing (no model call), saved as
           a version so the Lab builds it in front of them instead of the empty staging grid; the real world replaces it when the design is done. */
        if (!blueprintOf(currentFiles(project)) && env.PROMIS_INSTANT !== "off" /* 12 Dec 2026: on again (five minutes of an empty grid was worse); the Lab now swaps it once for the real world and holds everything after that until the job is done */) { const t0 = Date.now(); try { const br = j.brief as unknown as { place?: { framing?: string }; spec?: { stage?: string } } | undefined;
          const iw = await instantWorld({ prompt: pr, vision: j.vision ?? null, framing: br?.place?.framing ?? null, stage: br?.spec?.stage ?? null }, { seed: hashSeed(pr) });
          const n = await commit(project, withScene(iw.files, { version: 1, look: iw.bp.style.art, items: readScene(currentFiles(project)).items }), "A first look while the design is written", j);
          say(j, `First look ready in ${((Date.now() - t0) / 1000).toFixed(1)} s (version ${n}): ${iw.line.slice(0, 160)}`); } catch (e) { say(j, `The first look could not be built (${(e as Error).message.slice(0, 80)}); the world comes with its design.`); } }
        return; }
      const core = !!j.gdd, G = j.gdd ?? null; /* CORE: with a design, no keyword rule, kit, recipe play or template quest runs below; without one (no model after retries) the emergency templates run and the job has said so */
      s.state = "running"; const earlier = c.earlier ?? await earlierScripts(project);
      /* G2b, one game owner: the first play's names (designPlay) and the one game plan are written BEFORE the land, and the places the game needs go to the land planner, so the land holds "the bazaar" or "the reactor" where the game is played */
      const fp0 = core ? (null as unknown as Awaited<ReturnType<typeof designPlay>>) : await designPlay({ brief: String(s.input.prompt), look: j.vision?.look, places: j.vision?.places, chapters: j.vision?.chapters }, { sink: c.sink, env }); let gplan: GamePlan = core ? ({} as GamePlan) : planGame(String(s.input.prompt), { vision: j.vision, play: fp0 });
      const plan = await planWorldFromText(String(s.input.prompt), { prompt: String(s.input.prompt), tier: c.tier ?? "standard", gameplay: true, ...(G ? { designed: true, renderer: G.art.renderer, palette: G.art.palette, framing: G.world.framing, styleWords: [G.art.reference, G.art.shapes, G.art.materials.join(", "), G.art.lighting].filter(Boolean).join(". ").slice(0, 600), sizeM: G.world.size, script: spaceScript(j.space ?? (j.space = spaceByGdd(G)), hashSeed(String(s.input.prompt))) } : {}) }, { sink: c.sink, analyze: async (pr, oo) => { if (j.providerDown) return instantAnalysis(j.vision ?? null); try { return await (c.analyze ?? analyzeText)(pr, oo); } catch (e) { if (providerFaultOf(e) || j.providerDown) return instantAnalysis(j.vision ?? null); throw e; } } /* the model down: the look is read from the vision's own lines */, earlier, needs: core ? undefined : gplan.needs }); /* CORE-2: with a design the land is the space's own script; the old planner only lays it */
      const lib = libraryKit(env) && plan.blueprint.mode !== "interior", painted = !lib && paintOn(env) && plan.blueprint.mode !== "interior", horizon = painted && paintMode(env) === "horizon"; if (painted) plan.blueprint.paint = { pano: "assets/paint/pano.jpg", depth: "assets/paint/depth.png", meta: "assets/paint/meta.json", eye: 1.6, front: 0.5, place: 1, mode: horizon ? "horizon" : "place" };
      /* a world of its own kit: its trees, rocks and buildings made from its painting, so all of it is one look and all of it can be changed */
      if (horizon || lib) { const th = TIERS[c.tier ?? "standard"].hero; buildKit(plan.blueprint, th === "library" ? "hunyuan3d" : th, { lock: plan.dna.lock, words: String(s.input.prompt), env }); }
      /* a world from the library is not painted: its mountains and cliffs are the library's, in its own colours */
      { const mw = G ? [G.world.framing, G.world.time, G.world.weather, G.art.lighting, G.art.reference, G.art.shapes].join(". ") : String(s.input.prompt); /* CORE-2: with a design, the skyline and the motion read the design, never the player's words */
        if (lib && !(G && j.space?.tools.includes("interior"))) { plan.blueprint.skyline = skylineFor(plan.dna.lock, mw); plan.blueprint.place = 1; applyMotion(plan.blueprint, plan.dna.lock, mw); } }
      /* a painted world is a small game from the start: something to gather, foes to beat, the way on */
      if (!core && plan.blueprint.mode !== "interior") { const tierHero = TIERS[c.tier ?? "standard"].hero; plan.blueprint.play = playForBlueprint(fp0, tierHero === "library" ? "hunyuan3d" : tierHero); if (lib) firstGeneration(plan.blueprint, tierHero === "library" ? "hunyuan3d" : tierHero, Infinity /* no trimming here: the first world's one budget is the plan's (firstWorldBudget) */, { words: String(s.input.prompt), library: libraryFor(await readLibrary().catch(() => []), project.ownerId), kit: await kitFor(kitWords(String(s.input.prompt), plan.blueprint), [j.vision?.look, plan.dna.lock?.rules?.slice(0, 3).join(" ")].filter(Boolean).join(" "), { sink: c.sink, env }).then((k) => (k.by === "model" ? k : undefined) /* the rules kit is firstGeneration's own default, with its handling of known themes */).catch(() => undefined) }); /* its hero, weapon and landmark made new, within what Promis gives; its kit written by the model from its words and its planned place, by the rules when the model cannot */
        /* the first play's foe when the first budget cannot make it: played by one of Promis's own rigged figures from the start (never an egg, never "left for later"); the world's own foe is offered with the rest of the kit */
        if (lib && plan.blueprint.play) { try { const fw = await firstWorldPlan(generationsOf(plan.blueprint), plan.dna.lock, project.ownerId, env).catch(() => null); if (fw?.stand?.includes("w-play-foe") && plan.blueprint.play.foe.asset.route === "generate") { plan.blueprint.play.foe.asset = { route: "library", ref: standFor(`${plan.blueprint.play.foe.name} ${(plan.blueprint.play.foe.asset as { prompt?: string }).prompt ?? ""}`, { library: libraryFor(await readLibrary().catch(() => []), project.ownerId), owner: project.ownerId, style: plan.dna.lock?.styleId, place: String(s.input.prompt) }).ref }; /* chosen by what the foe is (a wolf is not played by a goblin), a made figure of this look first */ say(j, `The ${plan.blueprint.play.foe.name} are played by one of Promis's own figures for now: this world's own can be made later.`); } } catch { /* the plan in the models step still holds */ } } }
      /* the life the creator's words ask for (people to talk to, foes, a boss, vehicles, rides, the hero's powers, the weather) is in the first world,
         not only in the quest: the world assistant reads the words once; land, buildings and bridges are already laid, and the first world stays in daylight */
      if (!core && plan.blueprint.mode !== "interior") { /* G2b: no second model call for the life; the people are the plan's own, at the places the land holds for them, with the plan's lines; extra foes, rides, powers and weather the words name come from the free fixes below */
        try { gplan = bindPlan(gplan, namedPlaces(plan.blueprint)); plan.blueprint = withFirstLife(plan.blueprint, { ops: lifeOps(gplan) as unknown as Op[] }); plan.blueprint = castLooks(plan.blueprint, String(s.input.prompt)); } catch (e) { say(j, `The world's people could not be set (${(e as Error).message.slice(0, 80)}).`); }
        try { plan.blueprint = layGame(plan.blueprint, String(s.input.prompt), gplan); plan.blueprint = withFirstCast(plan.blueprint, String(s.input.prompt)); } catch { /* the world still plays its first play */ } /* front K: the game kit the brief (or the plan, or the words) names is laid into the world: the adventure kit's crags, places to find and puzzle rooms */
        try { const bpk = plan.blueprint as unknown as { brief?: { kit?: string } }, inb = (s.input as unknown as { brief?: { kit?: string } }).brief; { const br = (bpk.brief ?? inb ?? null) as { kit?: string; by?: string } | null; /* DETEMPLATE: the fallback never turns one word of the creator's into a whole genre game ("odla" was a farm with its control sheet): only a kit the model's own reading named is laid */ plan.blueprint = applyKit(plan.blueprint, "", { brief: br && br.by === "model" ? br : null, plan: null, wordsOff: true }); } plan.blueprint = kitLand(plan.blueprint, String(s.input.prompt)); /* LIVE-FIX 3: a course, a track or an arena keeps its own land: no village, piers or shrines unless asked, a sky course alone in the sky */ plan.blueprint = withKitCast(plan.blueprint, String(s.input.prompt)); /* front LOOK2: the kit asks for its own cast as made models */ plan.blueprint = futureCityBlueprint(plan.blueprint, String(s.input.prompt)); plan.blueprint = heroFromWords(plan.blueprint, String(s.input.prompt)); /* LIVE-FIX 12: a future city is towers, signs and traffic; a game about a cat is played as the cat */ } catch { /* the plain world plays */ } }
      /* how the game is seen and played (first person, from above, from the side, driving, flying, a god view...) is read from the words, piece by piece; third person on foot is only what is left when they say nothing */
      if (G) { plan.blueprint = applyModeOp(plan.blueprint, { op: "mode.set", mode: modeFromGdd(G), replace: true }); say(j, modeLine((plan.blueprint as unknown as { playMode: PlayMode }).playMode)); } else { const pm = withPlayMode(plan.blueprint, String(s.input.prompt)); if (pm !== plan.blueprint) { plan.blueprint = pm; say(j, modeLine((pm as unknown as { playMode: PlayMode }).playMode)); } }
      { const mo = moodOf(String(s.input.prompt ?? "")), pb = plan.blueprint as unknown as { theme?: string; leafTint?: string[] }; if (mo.theme) pb.theme = mo.theme; if (mo.foliage && mo.foliage[0] !== "#3dff9a") pb.leafTint = [...mo.foliage]; } /* 12 Dec 2026: a theme the land cannot carry alone (crypto) stays in the real world too */
      { const kk = (plan.blueprint as unknown as { kit?: string }).kit; /* 12 Dec 2026: the new kits play their own way whatever the design said: a flight course is flown, the rest are on foot behind the hero */
        if (kk === "flight") plan.blueprint = applyModeOp(plan.blueprint, { op: "mode.set", mode: { camera: "chase", move: "fly" }, replace: true });
        else if (kk === "stealth" || kk === "soccer" || kk === "builder" || kk === "survival" || kk === "puzzle" || kk === "rhythm" || kk === "footrace" || kk === "fishing") plan.blueprint = applyModeOp(plan.blueprint, { op: "mode.set", mode: { camera: "third", move: "walk" }, replace: true }); }
      /* front AI: a way of playing the brief read from the request (a kart race is driven, a reference's own way) when the words named none; the brief is kept on the world for the kits */
      if (j.brief && !core) { const bpx = plan.blueprint as unknown as { playMode?: unknown; brief?: unknown }; if (!bpx.playMode && Object.keys(j.brief.mode).length) { const pm = applyModeOp(plan.blueprint, { op: "mode.set", mode: j.brief.mode, replace: true }); if (pm !== plan.blueprint) { plan.blueprint = pm; say(j, modeLine((pm as unknown as { playMode: PlayMode }).playMode)); } } (plan.blueprint as unknown as { brief?: unknown }).brief = { kit: j.brief.kit, style: j.brief.style, framing: j.brief.place.framing, by: j.brief.by, references: j.brief.references.map((r) => ({ work: r.work, feel: r.feel })) }; }
      /* STAGE-A: the game decides the world. A stage with a builder (a racing game's circuit) REPLACES the open-world land laid above: no island,
         no sea, no village, no houses; the kit runs on it. The spec is the understand step's (model and web search, checked by the words), or the words' own. */
      /* LOOK-C: the art bible, before the blocks and everything after them read the world: palette with roles, light (day unless asked), materials, shapes, silhouettes, density. By the rules always; a model refines it when one is there. */
      if (artOn({ env, testTier: !!j.testTier })) { const words = G ? [G.world.time, G.world.weather, G.art.lighting].filter(Boolean).join(". ") /* DETEMPLATE: with a design, only the design's own time, weather and light; the player's sentence is not re-read by word rules */ : String(s.input.prompt) /* FIX-LOOK: with a design, the hour and the weather are the design's, not a guess from the player's words */, sp0 = j.brief?.spec as { feel?: string[]; place?: string } | undefined; let art: ArtBible = artBible(words, G ? { feel: artFeelFromGdd(G), place: G.world.framing, design: { landmarks: G.world.landmarks, shapes: G.art.shapes, materials: G.art.materials, palette: G.art.palette, lighting: G.art.lighting } /* NO-CANDY: the design's own art, never a theme's fixed list */ } : { feel: sp0?.feel, place: sp0?.place });
        if (hasModel() && env.PROMIS_ART_MODEL !== "off") { try { const r = await callTool<unknown>({ system: ART_SYSTEM, user: artUser(words, art, G ? artFeelFromGdd(G) : sp0?.feel ?? []), tool: ART_TOOL, maxTokens: 700, signal: AbortSignal.timeout(9000), meter: { label: "Art direction", sink: c.sink } }); art = checkArt(r.input, art, words); } catch { /* the rules' bible stands */ } }
        plan.blueprint = withArt(plan.blueprint, art); say(j, `Art direction: ${art.theme}, ${art.time}, ${art.mood.slice(0, 80)}.`); }
      if (G) { const sp = j.space ?? spaceByGdd(G), bpa0 = plan.blueprint as unknown as { art?: ArtBible }, r = applySpace(plan.blueprint, sp, G, { seed: hashSeed(String(s.input.prompt)), look: (bpa0.art ? artLines(bpa0.art).split("\n")[0] : "").slice(0, 160), provider: "trellis" }); plan.blueprint = clearStart(r.bp); say(j, r.line); } /* FIX-PLAY: the start stays clear. CORE-2: the GDD's space, built with the tools the architect chose */
      else { const words = String(s.input.prompt), spec = j.brief?.spec ?? specOf(words); try { const st = applyBlocks(plan.blueprint, spec, words, hashSeed(words)); if (st.built.length) { plan.blueprint = st.bp; say(j, `The world is built from the blocks this ${spec.genre} game needs (${st.built.map((r) => r.stage).join(", ")}), not an open-world island: ${st.built.flatMap((r) => r.provides).slice(0, 6).join(", ")}.`); } } catch (e) { say(j, `The ${spec.stage} stage could not be built (${(e as Error).message.slice(0, 60)}); the open world plays.`); } (plan.blueprint as unknown as { spec?: unknown }).spec = { genre: spec.genre, stage: spec.stage, blocks: spec.blocks ?? [], camera: spec.camera, move: spec.move, verbs: spec.verbs, by: spec.by }; }
      /* LIVE-FIX 12: the AI world designer. The place is designed by the model from the words, the research and the art bible (its
         districts, every notable building described on its own, what dresses each area, the light, the player and who else is there),
         checked and repaired, and laid in place of the recipe's settlements and house kit. A world built from stage blocks keeps its blocks.
         When the model cannot be reached the recipe world stands and the job says so. */
      { const words = String(s.input.prompt), built = !!(plan.blueprint as unknown as { stage?: unknown }).stage;
        if (!built && plan.blueprint.mode !== "interior" && (core || (designerOn({ env, testTier: !!j.testTier }) && hasModel()))) {
          const sp = (j.brief?.spec ?? specOf(words)) as { genre?: string; feel?: string[]; never?: string[]; verbs?: string[]; players?: string }, bpa = plan.blueprint as unknown as { art?: ArtBible; style?: { art?: string } }, al = bpa.art ? artLines(bpa.art) : "";
          try { const d = await designWorld(G ? { ...designBriefFromGdd(G, words, { art: al || undefined, style: (j.brief?.style as string | null | undefined) ?? null, research: j.research ?? null }), size: plan.blueprint.size || G.world.size } : { words, size: plan.blueprint.size || 400, research: sp.feel, never: sp.never, art: al || undefined, style: (j.brief?.style as string | null | undefined) ?? null, spec: [sp.genre, (sp.verbs ?? []).join(", "), sp.players].filter(Boolean).join("; ") }, { sink: c.sink, signal: AbortSignal.timeout(70000) });
            plan.blueprint = applyPlan(plan.blueprint, d.plan, { words, ...(G ? { hero: G.hero.look } : {}), look: (al.split("\n")[0] || bpa.style?.art || "").slice(0, 160), provider: "trellis" });
            say(j, `World designed by Promis: ${d.plan.zones.length} places, ${d.plan.buildings.length} buildings of its own, ${plan.blueprint.props.length} things; the player: ${d.plan.hero.description.slice(0, 90)}.${d.faults.length ? ` Fixed in its plan: ${d.faults.slice(0, 2).join("; ")}.` : ""}`);
          } catch (e) { const why = String((e as { detail?: string }).detail ?? (e as Error).message).slice(0, 160); console.error(`[designer] ${why}`); say(j, j.testTier ? `The AI world designer failed (${why}); the world was laid from Promis's own rules for now.` : "Promis could not reach its AI world designer, so this world was laid from its own rules for now. Ask again in a few minutes for a world designed from your idea."); } } }
      /* the reviewer's free fixes, once, before the world is first saved: what the words plainly ask for (foes, a boss, a ride, powers, people, the weather) and the plan still lacks */
      if (!core && plan.blueprint.mode !== "interior") { try { const fx = freeFixes(String(s.input.prompt), plan.blueprint); if (fx.ops.length) { plan.blueprint = withFirstLife(plan.blueprint, { ops: fx.ops }); say(j, `Added what your words ask for and the plan lacked: ${fx.line}.`); } } catch { /* the review after the models says what is missing */ } }
      /* front Q: the first-minute gate. Version 1 is what the creator judges, so it is held to the first-minute checks before it is saved: a thing with no purpose is taken out, a thing out of its size is brought to it, a foe is moved off the start, one game is kept, the place gets its own sound; a land against the words is planned once more by the rules. What is left is said in one line. */
      if (!core && plan.blueprint.mode !== "interior") { try { let g = firstMinuteGate(plan.blueprint as never, String(s.input.prompt)); if (g.checks.some((q) => q.id === "words" && !q.pass) && !(plan.blueprint as unknown as { stage?: unknown }).stage /* STAGE-A: a stage world is never planned again as an open island */) { const again = await planWorldFromText(String(s.input.prompt), { prompt: String(s.input.prompt), tier: c.tier ?? "standard", gameplay: true }, { sink: c.sink, analyze: c.analyze, earlier, needs: gplan.needs }).catch(() => null); if (again) { const keep = { play: plan.blueprint.play, life: (plan.blueprint as unknown as { life?: unknown }).life, playMode: (plan.blueprint as unknown as { playMode?: unknown }).playMode }; const g2 = firstMinuteGate({ ...(again.blueprint as object), ...keep } as never, String(s.input.prompt)); if (g2.checks.filter((q) => !q.pass).length < g.checks.filter((q) => !q.pass).length) { g = g2; g.fixed.unshift("planned the land once more: it did not keep to your words"); } } } plan.blueprint = g.bp as unknown as Blueprint; (plan.blueprint as unknown as { quality?: unknown }).quality = { checks: g.checks.map((q) => ({ id: q.id, pass: q.pass, faults: q.faults.slice(0, 4) })), fixed: g.fixed.length, at: "v1", critic: "pending" /* front Q2: the picture critic looks before the Lab shows it */ }; if (g.fixed.length) say(j, `Checked before you see it: ${g.fixed.slice(0, 4).join("; ")}${g.fixed.length > 4 ? ` and ${g.fixed.length - 4} more` : ""}.`); if (g.note) say(j, g.note); } catch (e) { say(j, `The first-minute check could not run (${(e as Error).message.slice(0, 60)}).`); } }
      if (G) { const bpaH = plan.blueprint as unknown as { art?: ArtBible }; plan.blueprint = withGddHero(plan.blueprint, G.hero, { look: (bpaH.art ? artLines(bpaH.art).split("\n")[0] : "").slice(0, 120) }); /* FIX-HERO: the design's hero, in every world built from a GDD (an interior or a stage world skips the designer, which used to set it) */ plan.blueprint = stripTemplates(plan.blueprint); (plan.blueprint as unknown as { gdd?: unknown }).gdd = { title: G.title, lines: criticLinesFromGdd(G) }; } /* CORE: no template plays; the critics judge against the design */
      const name = project.name || plan.dna.merged.style.summary.split(/[.,]/)[0].slice(0, 60), files = withScene(worldFiles(plan.blueprint, name, plan.dna.lock), { version: 1, look: plan.blueprint.style.art, items: readScene(currentFiles(project)).items });
      project.visual = plan.dna; const n = await commit(project, files, "World built from your words", j);
      /* CODER: the game's own code is written next, against the play API, dry-run and repaired before it is saved (an admin's test world first: PROMIS_CODER) */
      if ((plan.blueprint as { art?: ArtBible }).art) j.steps.push({ ...step(`s${j.steps.length + 1}`, "world.art", "Drawing this world's concept art", [s.id], { prompt: String(s.input.prompt).slice(0, 2000) }, KEY_ART_USD) }); /* LOOK-C: one key-art picture, the look the art critic holds the world to */
      if (core || coderOn({ env, testTier: !!j.testTier })) j.steps.push({ ...step(`s${j.steps.length + 1}`, "world.code", "Writing this game's own code", [s.id], { prompt: String(s.input.prompt).slice(0, 2000) }, 0.36) });
      s.usd = PROVIDER_COST.analysisCall; s.output = { version: n, construct: true, structures: plan.blueprint.structures.length, vegetation: plan.blueprint.vegetation.reduce((t, v) => t + v.spots.length, 0), water: plan.blueprint.water?.kind ?? null, models: plan.manifest.filter((m) => m.costUsd > 0).length };
      s.state = "applied"; say(j, `World planned and saved as version ${n}; it builds itself in the preview.`);
      let paintId = ""; if (painted) { const look = [j.vision?.look, plan.dna.lock?.rules?.slice(0, 4).join(" ")].filter(Boolean).join(" "); paintId = `s${j.steps.length + 1}`; j.steps.push({ ...step(paintId, "world.paint", horizon ? "Painting the world's horizon and look" : "Painting the world all around", [s.id], { needsApproval: true, from: "words", brief: String(s.input.prompt).slice(0, 2000), look, horizon }, paintQuote("words")) }); }
      /* in a world of its own kit the models are drawn from the painting, so they wait for it */
      const gens = generationsOf(plan.blueprint); if (gens.length) { /* a first world is planned against its target: what the cache has is free, the hero and the weapon come first, the things round about ride one sheet, and what does not fit waits. The price shown is the plan's own total. */
        const ap = await firstWorldPlan(gens, plan.dna.lock, project.ownerId, env, (plan.blueprint as { kit?: string }).kit ?? null).catch(() => null), q = produceQuote(gens, 1, ap), nMake = ap ? ap.make.length : gens.length;
        if (ap) say(j, `Plan for this world's models, ${ap.totalUsd.toFixed(2)} of ${ap.targetUsd.toFixed(2)} USD: ${ap.lines.map((l) => `${l.id.replace(/^w-/, "")} ${l.how === "cache" ? "from the cache, free" : `$${l.usd.toFixed(2)}${l.how === "sheet" ? " on the sheet" : ""}`}`).join("; ")}${ap.left.length ? `. Waiting (ask in the chat to make them): ${ap.left.map((id) => id.replace(/^w-/, "")).join(", ")}` : ""}.`);
        j.steps.push({ ...step(`s${j.steps.length + 1}`, "world.models", `Making the world's ${nMake} own models`, horizon && paintId ? [s.id, paintId] : [s.id], { count: nMake, needsApproval: true, ...(ap ? { plan: { sheet: ap.sheet, sheets: ap.sheets, left: ap.left, targetUsd: ap.targetUsd, ...(ap.rest ? { rest: ap.rest } : {}) } } : {}) }, q.directUsd) }); say(j, `${gens.length} things in this world have no model yet: they stand in as drawings until they are made (${q.credits} credits).`); }
      return; }
    case "copy.hero": { /* the copy played with the hero just made */
      const m = out(j, s.needs[0]) as { ref?: string } | undefined, files = m?.ref ? withCopyHero(currentFiles(project), m.ref) : null;
      if (!files) { s.state = "skipped"; s.error = "the copy keeps its own hero"; return; }
      const n = await commit(project, files, "Plays as your own hero", j); s.output = { version: n, ref: m!.ref }; s.state = "applied"; say(j, "Your own hero is in the game."); return; }
    case "world.paint": {
      if (s.input.noPaint && typeof s.input.next === "string") { const bp = JSON.parse(s.input.next) as NonNullable<ReturnType<typeof blueprintOf>>; const n = await commit(project, worldFiles(bp, project.name, project.visual?.lock), `The next place: ${String(s.input.name ?? "").slice(0, 60)}`, j); s.usd = 0; s.output = { version: n, construct: true }; s.state = "asset-ready"; say(j, "The next place is laid out from the library."); return; } /* a world from the library is never painted */
      let p = (s.output?.paint as Paint | undefined) ?? newPaint(s.input.from === "picture" ? "picture" : "words", String(s.input.brief ?? ""), String(s.input.look ?? ""), s.input.ref ? String(s.input.ref) : undefined, String(s.input.place ?? ""));
      s.provider = "fal"; s.state = "running";
      for (let k = 0; k < 4 && p.stage !== "done"; k++) { const before = `${p.stage}|${p.job ?? ""}`; p = await stepPaint(p, project.id, env, f); if (`${p.stage}|${p.job ?? ""}` === before) break; }
      s.usd = +p.usd.toFixed(3); s.output = { paint: p, stage: p.stage, horizon: !!s.input.horizon, preview: `/api/paint/${project.id}/${p.place ?? ""}preview.jpg?s=${p.stage}` };
      if (p.stage === "done") {
        /* a next place: its world (the painting, its first play, the same hero) becomes the current version only now it is painted, so the
           running world never opens a place without its painting */
        if (typeof s.input.next === "string") { const bp = JSON.parse(s.input.next) as NonNullable<ReturnType<typeof blueprintOf>>; const n = await commit(project, worldFiles(bp, project.name, project.visual?.lock), `The next place: ${String(s.input.name ?? "").slice(0, 60)}`, j); s.output = { ...s.output, version: n, construct: true }; }
        s.state = "asset-ready"; say(j, `The world is painted all around ($${s.usd}).`); }
      return; }
    case "world.art": { /* LOOK-C: the concept key art, one step per call (start, then poll); kept in the store and cached by theme and subject; the world's bible gets where it is. Never fails the job. */
      const files0 = currentFiles(project), bp = blueprintOf(files0) as unknown as ({ art?: ArtBible } & Record<string, unknown>) | null; if (!bp?.art) { s.state = "skipped"; return; }
      const calls = Number(s.output?.calls ?? 0); if (calls >= 8) { s.state = "skipped"; s.error = "the concept art took too long"; return; }
      const k = await stepKeyArt(bp.art, String(s.input.prompt ?? ""), { getDoc: (key) => store.getDoc(key), putDoc: (key, d) => store.putDoc(key, d) }, env, f);
      s.usd = +k.usd.toFixed(3); s.provider = "fal"; s.output = { calls: calls + 1, state: k.state, cached: !!k.cached };
      if (k.state === "drawing" || k.state === "wanted") { s.state = "running"; const fresh0 = (await store.getProject(project.id, project.ownerId)) ?? project, v0 = fresh0.versions.find((q) => q.n === fresh0.current); if (v0) { const b0 = blueprintOf(v0.files ?? {}) as unknown as ({ art?: ArtBible } & Record<string, unknown>) | null; if (b0?.art) { b0.art = { ...b0.art, keyArt: k }; v0.files = withBlueprintFiles(v0.files ?? {}, b0); await store.saveProject(fresh0); Object.assign(project, fresh0); } } return; }
      const fresh = (await store.getProject(project.id, project.ownerId)) ?? project, v = fresh.versions.find((q) => q.n === fresh.current); if (v) { const b = blueprintOf(v.files ?? {}) as unknown as ({ art?: ArtBible } & Record<string, unknown>) | null; if (b?.art) { b.art = { ...b.art, keyArt: { ...k, job: undefined } }; v.files = withBlueprintFiles(v.files ?? {}, b); fresh.updatedAt = new Date().toISOString(); await store.saveProject(fresh); Object.assign(project, fresh); } }
      s.state = k.state === "done" ? "applied" : "skipped"; say(j, k.state === "done" ? `Concept art ${k.cached ? "from the cache, free" : `drawn ($${k.usd.toFixed(2)})`}: the critic holds the world to it.` : "The concept art could not be drawn; the critic judges against the art bible alone.");
      return; }
    case "world.fix": { /* CORE-2: a self-play fix round: the director model reads the design, the built world, the dry run and the critics, and answers with world ops and code repairs together; the world is saved as a new version, the code repairs go to the coder as one round. At most FIX_ROUNDS, each one call. */
      const round = Math.max(1, Math.min(FIX_ROUNDS, Number(s.input.round ?? 1))), files0 = currentFiles(project), bp = blueprintOf(files0) as unknown as Record<string, any> | null; if (!bp || !j.gdd) { s.state = "skipped"; return; } s.state = "running";
      const codeStep = [...j.steps].reverse().find((x) => x.cap === "world.code" && x.state === "applied"), cs = codeStep?.output?.coder as CoderState | undefined;
      const dry = cs ? [...cs.log.slice(-2), ...cs.faults.slice(0, 3)] : ["no game code yet"], critic = [...(bp.art?.critic?.faults ?? []).map((f: string) => `art fault: ${f}`), ...((bp.quality?.checks ?? []) as { id: string; pass: boolean; faults?: string[] }[]).filter((q) => !q.pass).map((q) => `${q.id}: ${(q.faults ?? []).slice(0, 2).join(", ")}`)];
      const r = await fixRound({ bp, gdd: gddLines(j.gdd), dry, critic, round, sink: c.sink, signal: AbortSignal.timeout(60000) });
      if (!r) { s.state = "skipped"; s.error = "no model answered the fix round"; return; } s.usd = FIX_USD;
      let n: number | null = null; if (r.applied.length) n = await commit(project, withBlueprintFiles(files0, r.bp as never), `Fix round ${round}: ${r.applied.slice(0, 4).join(", ")}`.slice(0, 200), j);
      let codeId: string | null = null; if (r.plan.codeFixes.length && cs?.code && codeStep) { codeId = `s${j.steps.length + 1}`; j.steps.push({ ...step(codeId, "world.code", "Repairing this game's code from the play test", [s.id], { prompt: String(codeStep.input.prompt ?? ""), fixes: r.plan.codeFixes, from: codeStep.id }, 0.12) }); }
      s.output = { round, version: n, applied: r.applied, codeFixes: r.plan.codeFixes, verdict: r.plan.verdict, construct: n != null }; s.state = "applied";
      say(j, `Play test, round ${round}: ${r.plan.verdict || "looked over"}${r.applied.length ? ` World fixed: ${r.applied.slice(0, 5).join(", ")}.` : ""}${r.plan.codeFixes.length ? ` Code to repair: ${r.plan.codeFixes.slice(0, 2).join("; ").slice(0, 160)}.` : ""}`.slice(0, 400));
      if (round < FIX_ROUNDS && (r.applied.length || codeId)) j.steps.push({ ...step(`s${j.steps.length + 1}`, "world.fix", "Play-testing the fixed world", [codeId ?? s.id], { round: round + 1 }, FIX_USD) });
      return; }
    case "world.code": { /* CODER: one round per call (the first writing or one repair), so a call never runs past its time; a round is marked before it starts, so a call cut off is never paid twice */
      const files0 = currentFiles(project), bp = blueprintOf(files0); if (!bp) throw Object.assign(new Error("the world's blueprint is missing"), { final: true });
      const fixFrom = !s.output?.coder && Array.isArray(s.input.fixes) && s.input.from ? (j.steps.find((x) => x.id === s.input.from)?.output?.coder as CoderState | undefined) : undefined; /* CORE-2: a fix round's code repairs */
      const prev = (s.output?.coder as CoderState | undefined) ?? (fixFrom?.code ? { ...fixFrom, faults: (s.input.fixes as string[]).slice(0, 4), ok: false, done: false, round: CODER_ROUNDS } : null), calls = Number(s.output?.calls ?? 0);
      if (calls >= 6) { s.state = "skipped"; s.error = "This world has no game of its own yet: the game code did not finish in time. Ask Promis to write the game again."; say(j, s.error); return; }
      s.output = { ...(s.output ?? {}), coder: prev, calls: calls + 1 }; s.state = "running"; await saveJob(j).catch(() => {});
      const br = (j.brief ?? null) as unknown as { game?: { goal?: string }; references?: { feel?: string[]; never?: string[] }[]; kit?: string; style?: string | null; spec?: { genre?: string; camera?: string; move?: string; verbs?: string[]; place?: string; feel?: string[]; never?: string[] } } | null;
      const sp = br?.spec ?? (bp as unknown as { spec?: { genre?: string; camera?: string; move?: string; verbs?: string[] } }).spec ?? null;
      const dsg = (bp as unknown as { design?: { hero?: string; npcs?: { name: string; role: string; description: string }[]; enemies?: { name: string; description: string }[] } }).design;
      const brief: CodeBrief = { players: (sp as { players?: string } | null)?.players, cast: dsg ? [`the player: ${dsg.hero ?? ""}`, ...(dsg.npcs ?? []).map((n) => `${n.name} (${n.role}): ${n.description}`.slice(0, 160)), ...(dsg.enemies ?? []).map((n) => `enemy ${n.name}: ${n.description}`.slice(0, 160))].slice(0, 10) : undefined, words: String(s.input.prompt ?? ""), title: project.name, genre: sp?.genre, camera: sp?.camera, move: sp?.move, verbs: sp?.verbs, place: (sp as { place?: string } | null)?.place, goal: br?.game?.goal, feel: [...((sp as { feel?: string[] } | null)?.feel ?? []), ...(br?.references ?? []).flatMap((r) => r.feel ?? [])].slice(0, 10), never: [...((sp as { never?: string[] } | null)?.never ?? []), ...(br?.references ?? []).flatMap((r) => r.never ?? [])].slice(0, 30), kit: (bp as { kit?: string }).kit ?? null, style: br?.style ?? null, art: artLines((bp as { art?: ArtBible }).art) || undefined };
      if (j.gdd) Object.assign(brief, codeBriefFromGdd(j.gdd, j.research), { kit: null }); /* CORE: the game is written from the whole design */
      { const L = JOB_LOCKS.get(j.id); if (L) await store.putDoc(L.lk, { until: Date.now() + CODER_ABORT_MS + 60000, by: L.me }).catch(() => {}); } /* CODERSPEED: a round may run minutes: no second runner starts the same round meanwhile */
      const facts = factsOf(bp as unknown as Record<string, unknown>), ac = new AbortController(), timer = setTimeout(() => ac.abort(), CODER_ABORT_MS); /* CODERSPEED: the route may run 800 s (Pro, fluid compute); a normal round takes 1 to 2 min, this is the safety net */
      const st = await coderRound(prev, brief, facts, { sink: c.sink, signal: ac.signal }).finally(() => clearTimeout(timer));
      s.usd = +st.usd.toFixed(3); s.output = { coder: st, calls: calls + 1 }; say(j, `Game code ${st.log[st.log.length - 1] ?? ""}`.slice(0, 240));
      if (!st.done) { s.state = "running"; return; }
      if (st.ok && st.code) { const files = withCodeSays({ ...files0, [PLAY_PATH]: st.code, [GAME_PATH]: withPlayCode(files0[GAME_PATH] ?? "", st.code) }, codeSaysOf({ title: st.title, design: (st as { design?: string }).design, controls: (st as { controls?: string[] }).controls, code: st.code }), { blueprint: "world/blueprint.json", game: GAME_PATH }) /* LF10: the reviewer reads what the code makes */; const n = await commit(project, files, `This game's own code: ${(st.title ?? "").slice(0, 60)}`, j); s.output = { ...s.output, version: n, construct: true }; s.state = "applied"; if (j.gdd && !j.steps.some((x) => x.cap === "world.fix")) j.steps.push({ ...step(`s${j.steps.length + 1}`, "world.fix", "Play-testing and fixing the world and the code", [s.id], { round: 1 }, FIX_USD) }); /* CORE-2 */ if (st.title && autoNamed(project.name, String(project.prompt ?? s.input.prompt ?? ""))) { try { const fresh = (await store.getProject(project.id, project.ownerId)) ?? project, t = String(st.title).replace(/\u2014/g, ",").replace(/[\n#]/g, " ").trim().slice(0, 60); if (t && autoNamed(fresh.name, String(fresh.prompt ?? ""))) { fresh.name = t; fresh.updatedAt = new Date().toISOString(); await store.saveProject(fresh); project.name = t; say(j, `Named the game: ${t}`); } } catch { /* the name stays */ } } /* CODER2: the game's own title names a project the creator never named */ say(j, `${st.title ? `${st.title}: ` : ""}the game's own code is written and plays clean (${st.round} round${st.round > 1 ? "s" : ""}). ${(st.design ?? "").split("\n")[0].slice(0, 160)}`); }
      else { /* CODERSPEED: never a world without a game: the design's own stand-in loop plays until the AI's code is written again */
        const why = st.provider ? providerNote(st.provider.kind, st.provider.detail, !!j.testTier) : `the game code did not come after ${st.round} round${st.round === 1 ? "" : "s"} (${(st.faults[0] ?? "unknown").slice(0, 90)})`;
        if (st.provider) stopOnProvider(j, st.provider);
        const fb = fallbackGame(brief, facts), dr = await dryRun(fb, { space: facts.space ?? null }).catch(() => null);
        if (dr?.ok) { const files = { ...files0, [PLAY_PATH]: fb, [GAME_PATH]: withPlayCode(files0[GAME_PATH] ?? "", fb) }; const n = await commit(project, files, "A stand-in game from the design (its own code comes later)", j);
          s.state = "applied"; s.error = `${why}. The world plays a simple stand-in game from its design for now: ask Promis to write the game again.`.slice(0, 300); s.output = { ...s.output, version: n, construct: true, fallback: true }; say(j, s.error.slice(0, 260)); }
        else { s.state = "skipped"; s.error = `This world has no game of its own yet: ${why}. Ask Promis to write the game again.`.slice(0, 300); say(j, s.error.slice(0, 240)); } }
      return; }
    case "world.models": {
      const lock = project.visual?.lock; if (!lock) throw new Error("this world has no style lock to make its models in");
      const bp = blueprintOf(currentFiles(project)); if (!bp) throw Object.assign(new Error("the world's blueprint is missing"), { final: true }); const gens = generationsOf(bp);
      /* a world of its own kit draws every model from its painting (or the creator's picture), so all of it shares one look */
      let reference: { mime: string; base64: string } | null = null; if (bp.paint?.mode === "horizon") { const pic = typeof s.input.reference === "string" ? await store.getDoc<{ mime: string; base64: string }>(s.input.reference).catch(() => null) : null; const pn = pic ?? await readPaint(project.id, `${(bp.paint.place ?? 1) > 1 ? `p${bp.paint.place}-` : ""}pano.jpg`).then((x) => (x ? { mime: x.mime, base64: x.buf.toString("base64") } : null)).catch(() => null); reference = pn; }
      const st = await produceStep(project.id, project.ownerId, gens, reference, lock, { budgetMs: 18000, env, fetcher: f, ...(typeof project.assetCapUsd === "number" ? { capUsd: project.assetCapUsd } : {}), ...(s.input.plan && typeof s.input.plan === "object" ? { plan: s.input.plan as { sheet?: string[]; left?: string[] } } : {}) }); s.provider = "fal"; s.usd = +st.spentUsd.toFixed(3); s.state = "running";
      const done = gens.filter((g) => st.items[g.id]?.state === "done"), failed = gens.filter((g) => st.items[g.id]?.state === "failed");
      { const told = new Set<string>(Array.isArray(s.output?.told) ? (s.output!.told as string[]) : []); for (const g of [...done, ...failed]) { if (told.has(g.id)) continue; told.add(g.id); const it = st.items[g.id]; const pt = it?.parts ?? {}, parts = [pt.picture ? `picture $${pt.picture.toFixed(2)}` : "", pt.model ? `model $${pt.model.toFixed(2)}` : "", pt.rig ? `rig $${pt.rig.toFixed(2)}` : ""].filter(Boolean).join(", "), tgt = (s.input.plan as { targetUsd?: number } | undefined)?.targetUsd;
          say(j, it?.state === "done" ? `${g.kind} made: $${(it.usd || 0).toFixed(2)} (${it.provider}, ${priceKind(it.provider)}${parts ? `: ${parts}` : ""})${it.note ? `. Note: ${it.note}` : ""}. Total so far $${st.spentUsd.toFixed(2)}${tgt ? ` of $${tgt.toFixed(2)}` : ""}.` : `${g.kind} not made: ${String(it?.error ?? "").slice(0, 120)}`); } /* what each asset cost, in the log */
      s.output = { made: done.length, failed: failed.length, of: gens.length, refs: done.map((g) => `assets/3d/${g.id}.glb`), told: [...told], ...(s.output?.icons != null ? { icons: s.output.icons } : {}), ...(s.output?.offered ? { offered: true } : {}) }; }
      { const have = new Set((await listAssets(project.id)).map((a) => a.id)); for (const g of done) if (!have.has(g.id)) { const it = st.items[g.id]; await putAsset({ id: g.id, projectId: project.id, type: (g.kind3d === "nature" ? "environment" : g.kind3d) as AssetType, name: g.kind, prompt: g.prompt, source: "visual-world", references: [], provider: it?.provider, costUsd: +(it?.usd ?? 0).toFixed(3), storage: { kind: "model", key: modelFileKey(project.id, g.id), url: `/api/models/${project.id}/${g.id}.glb` }, versions: [{ n: 1, at: now(), storage: modelFileKey(project.id, g.id) }], dependencies: [], approval: "approved", runtime: { format: "glb", ready: true, rigged: g.kind3d === "character" || g.kind3d === "creature" }, hash: askHash("world-model", project.id, g.id), thumb: it?.picture, createdAt: now(), updatedAt: now() }); } } /* the world's own models are this project's assets: in Assets, placeable again */
      /* the server's own review when the models are done (structure only, no model call, nothing applied): kept for the Lab, said in the log */
      if (done.length + failed.length >= gens.length && !s.output?.reviewed) { try { const pre = await structuralReview(project, bp, done.map((g) => g.id), { getDoc: (k) => store.getDoc(k), putDoc: (k, v) => store.putDoc(k, v) }, await earlierWorlds(project)); say(j, pre.line); s.output = { ...s.output, reviewed: true }; } catch { /* the Lab can still ask for the review */ } }
      if (done.length + failed.length >= gens.length) {
        /* the hero's powers get their icons: ONE picture of up to sixteen, cut apart, cached by style and name; the power bar draws them by name */
        if (s.output && s.output.icons == null) { const inf = iconNamesFor(bp), names = inf.names; let n = 0; /* powers and items on the one picture (L2) */ if (names.length) { const r = await makeIcons(project.id, project.ownerId, names, lock, { env, fetcher: f }).catch(() => null); n = r ? r.icons.length : 0; if (r && r.usd > 0) { s.usd = +(s.usd + r.usd).toFixed(3); say(j, `Icons made: ${r.icons.length} on one picture (${inf.powers} powers, ${inf.items} items), $${r.usd.toFixed(2)} (${r.artist}).`); } } s.output.icons = n; }
        /* what the first world's money did not reach is offered, with its price */
        { const rest = (s.input.plan as { rest?: { things: number; usd: number } } | undefined)?.rest; if (rest && rest.things > 0 && s.output && !s.output.offered) { s.output.offered = true; say(j, `Make the rest of this world's kit: ${rest.things} things, $${rest.usd.toFixed(2)}. Ask for it in the chat ("make the rest of the kit").`); } }
        /* none made (a service out of reach, out of credit, too slow): the world never breaks for it. Promis's own models stand in (heroes, foes,
           weapons, houses, plants from the library) and the step ends quietly; the raw reasons go to the logs, never to the person */
        if (!done.length) { const why = [...new Set(failed.map((g) => String(st.items[g.id]?.error ?? "")).filter(Boolean))]; console.warn("[director] world models: none made", why.slice(0, 3).join(" | ").slice(0, 400)); s.state = "skipped"; s.error = undefined; say(j, "The world's own models could not be made right now. Promis's own models stand in, and the world plays as it is."); } else { s.state = "asset-ready"; say(j, `World models: ${done.length} made, ${failed.length} failed, $${s.usd}.`); } }
      return; }
    case "image.generate": {
      const hash = askHash("image", s.input.prompt, s.input.kind, project.visual?.lock?.styleId ?? null), kept = await findByHash(project.id, hash);
      if (kept) { s.output = { asset: kept.id, url: kept.storage.url, remote: (kept as Asset & { remote?: string }).remote, reused: true }; s.state = "done"; say(j, `Reused the picture made before: ${kept.name}`); return; }
      /* Promis does not draw pictures any more (no fal): the thing is made by Tripo from its words in the next step */
      if (!s.job) { s.output = { words: String(s.input.prompt) }; s.provider = "tripo"; s.state = "done"; say(j, "No picture is drawn: Tripo makes it from its words."); return; }
      const p = await falPoll(s.job, env, f); if (!p.done) return; const url = urlOf(p.result); if (!url) throw new Error("no picture came back");
      const bytes = Buffer.from(await (await f(url)).arrayBuffer()), taken = new Set((await listAssets(project.id)).map((a) => a.id)), id = assetId(`${String(s.input.prompt).split(/\s+/).slice(0, 4).join("-")}-image`, taken);
      await store.putDoc(imageKey(project.id, id), { mime: "image/png", base64: bytes.toString("base64") });
      const a = await putAsset({ id, projectId: project.id, type: "image", name: String(s.input.prompt).slice(0, 80), prompt: String(s.input.prompt), source: "vision-studio", references: [], styleId: project.visual?.lock?.styleId, provider: "fal-nano-banana", costUsd: PROVIDER_COST.picture, storage: { kind: "doc", key: imageKey(project.id, id), url: `/api/assets/${project.id}/${id}` }, versions: [{ n: 1, at: now(), storage: imageKey(project.id, id), bytes: bytes.length }], dependencies: [], approval: "approved", runtime: { format: "png", ready: true }, hash, createdAt: now(), updatedAt: now(), ...({ remote: url } as object) } as Asset);
      s.usd = PROVIDER_COST.picture; s.output = { asset: a.id, url: a.storage.url, remote: url }; s.state = "done"; say(j, `Picture made: ${a.name}`); return; }
    case "model3d.fromImage": {
      const img = out(j, s.needs[0]) as { asset?: string; remote?: string }, kind = s.input.kind as AssetType, hash = askHash("model", img.asset, kind, s.input.height), kept = await findByHash(project.id, hash);
      if (kept) { s.output = { asset: kept.id, ref: `assets/3d/${kept.id}.glb`, reused: true }; s.state = "asset-ready"; return; }
      if (!s.job && (img as { words?: string }).words) { const w = (img as { words?: string }).words!, words = `A single game ${String(kind)}, the whole of it: ${w}. ${project.visual?.lock?.brief?.slice(0, 300) ?? ""} Alone, no ground, no scenery, no text.`; const m = await viaViews({ id: `w-${String(kind)}`, kind3d: String(kind), hero: !!s.input.hero, provider: "tripoV31", prompt: w }, project.visual?.lock?.brief ?? "", words, env as Record<string, string | undefined>, f, async () => (isFigure(String(kind)) ? await startFigure({ provider: "tripoV31", hero: !!s.input.hero }, figurePicturePrompt(w, project.visual?.lock?.brief ?? "", kind === "creature"), words, env, f, { creature: kind === "creature" }) : await startModelFromWords({ provider: "tripoV31", hero: false }, words, env, f))); /* R: four views first, as the world's own models (src/lib/assets/views.ts) */ s.job = m.job; s.provider = m.provider; s.state = "running"; return; } /* a figure is drawn first, then made from the picture */
      if (!s.job) { let pic = img.remote; if (!pic && img.asset) { const d = await store.getDoc<{ mime: string; base64: string }>(imageKey(project.id, img.asset)); if (d) pic = `data:${d.mime};base64,${d.base64}`; } if (!pic) throw new Error("the picture to make it from is missing");
        const m = await startModel3d({ provider: String(s.input.provider || "trellis").replace(/^fal-/, "").replace("tripo", "tripoV31"), hero: false, figure: isFigure(String(kind)) }, pic, env, f); s.job = m.job; s.provider = m.provider; s.state = "running"; return; }
      const gen = { id: "x", prompt: "", kind, kind3d: kindOf3d(kind) === "prop" ? "prop" : kindOf3d(kind), provider: s.provider ?? "trellis", height: Number(s.input.height) || 2, hero: false, uses: [] } as Parameters<typeof prepare>[1];
      let made: { glb: Buffer; triangles: number; rigged: boolean }, extra = 0;
      if (s.job.startsWith("tm:")) { /* Tripo is rigging the figure and giving it its motion; the in-house rigger is the fallback */
        let r; try { r = await stepMotion(s.job, env, f); } catch { r = null; }
        if (r && !r.done) { if (r.job) s.job = r.job; return; }
        if (r && r.done) { const rep = inspectGlb(r.glb); made = { glb: r.glb, triangles: rep.triangles, rigged: true }; extra = r.usd; } else made = await prepare(Buffer.from(await (await f(String(s.input.model))).arrayBuffer()), gen); }
      else { const p = await pollModel(s.job, env, f); if (!p.done) { if (p.job) { s.job = p.job; if (p.usd) s.usd = (s.usd ?? 0) + p.usd; if (p.picture) say(j, "The figure is drawn; now it is made in 3D from the picture"); } return; } const raw = Buffer.from(await (await f(p.url)).arrayBuffer());
        if (motionOn(env) && (gen.kind3d === "character" || gen.kind3d === "creature")) { try { s.job = await startMotion((await prepare(raw, gen, { forTripo: true })).glb, env, f); s.input = { ...s.input, model: p.url }; say(j, "Tripo is rigging the figure and giving it its motion"); return; } catch (e) { if (isBusy(e)) return; /* otherwise rigged here below */ } }
        made = await prepare(raw, gen); }
      const taken = new Set((await listAssets(project.id)).map((a) => a.id)), id = assetId(String((j.intent.subject || "asset")).split(/\s+/).slice(0, 4).join("-"), taken);
      await store.putDoc(modelFileKey(project.id, id), { base64: made.glb.toString("base64"), bytes: made.glb.length, hash: crypto.createHash("sha256").update(made.glb).digest("hex").slice(0, 16), at: now() });
      const cost = ((PROVIDER_COST as Record<string, number>)[s.provider ?? "trellis"] ?? PROVIDER_COST.trellis) + extra;
      await putAsset({ id, projectId: project.id, type: kind === "image" ? "prop" : kind, name: j.intent.subject.slice(0, 80), prompt: j.intent.subject, source: "image-to-3d", references: img.asset ? [img.asset] : [], styleId: project.visual?.lock?.styleId, provider: s.provider, costUsd: cost, storage: { kind: "model", key: modelFileKey(project.id, id), url: `/api/models/${project.id}/${id}.glb` }, versions: [{ n: 1, at: now(), storage: modelFileKey(project.id, id), bytes: made.glb.length }], dependencies: img.asset ? [img.asset] : [], approval: "approved", runtime: { format: "glb", triangles: made.triangles, rigged: made.rigged, ready: true }, hash, createdAt: now(), updatedAt: now() });
      s.usd = cost; s.output = { asset: id, ref: `assets/3d/${id}.glb`, triangles: made.triangles, rigged: made.rigged }; s.state = "asset-ready"; say(j, `3D model ready: ${id} (${made.triangles} triangles)`); return; }
    case "asset.reuse": s.output = { ref: s.input.ref, asset: s.input.asset ?? null, height: s.input.h, reused: true }; s.state = "asset-ready"; return;
    case "scene.place": {
      const src = out(j, s.needs[0]) as { ref?: string; asset?: string }; if (!src.ref) throw new Error("there is no model to place");
      const files = currentFiles(project), scene = readScene(files), h = Number(s.input.height) || 2, at = placeFor(project, s.input.where as Intent["where"], h, s.input.selection as Ctx["selection"]);
      const id = assetId(String(s.input.name), new Set(scene.items.map((i) => i.id))), item: SceneItem = { id, name: String(s.input.name).slice(0, 80), ref: src.ref, x: +at.x.toFixed(2), z: +at.z.toFixed(2), y: null, yaw: +at.yaw.toFixed(3), height: h, scale: 1, tint: null, solid: true, behaviors: Array.isArray(s.input.behaviors) ? (s.input.behaviors as SceneItem["behaviors"]) : [], ...(src.asset ? { asset: src.asset } : {}) };
      const r = applySceneOps(scene, [{ op: "add", item }]); if (r.errors.length) throw new Error(r.errors.join("; "));
      const n = await commit(project, withScene(files, r.scene), `Placed ${item.name} ${at.why}`, j); s.output = { version: n, ops: [{ op: "add", item }], why: at.why }; s.state = "applied"; say(j, `${item.name} placed ${at.why} (version ${n}).`); return; }
    case "scene.edit": case "behavior.attach": {
      const files = currentFiles(project), scene = readScene(files), it = scene.items.find((i) => i.id === s.input.target); if (!it) throw new Error(`nothing placed is called ${s.input.target}`);
      let ops: SceneOp[];
      if (s.cap === "behavior.attach") ops = [{ op: "update", id: it.id, patch: { behaviors: [...it.behaviors.filter((b) => b.kind !== s.input.behavior), { kind: "training", count: 4 }] } }];
      else { const e = (s.input.edits ?? {}) as NonNullable<Intent["edits"]>; if (e.remove) ops = [{ op: "remove", id: it.id }]; else { const patch: Partial<SceneItem> = {}; if (e.scale) patch.scale = +(it.scale * e.scale).toFixed(3); if (e.height) patch.height = e.height; if (e.turnDeg) patch.yaw = +(it.yaw + (e.turnDeg * Math.PI) / 180).toFixed(3); if (e.tint && /^#[0-9a-f]{6}$/i.test(e.tint)) patch.tint = e.tint; if (e.moveM) { patch.x = it.x + (e.moveM.dx ?? 0); patch.z = it.z + (e.moveM.dz ?? 0); } if (!Object.keys(patch).length) throw new Error("the change was not understood as a change to size, turn, colour, place or removal"); ops = [{ op: "update", id: it.id, patch }]; } }
      const r = applySceneOps(scene, ops); if (r.errors.length) throw new Error(r.errors.join("; "));
      const n = await commit(project, withScene(files, r.scene), s.cap === "behavior.attach" ? `${it.name} became a training ground` : `Changed ${it.name}`, j); s.output = { version: n, ops }; s.state = "applied"; say(j, `${s.label}: version ${n}.`); return; }
    case "agent.op": s.state = "applied"; s.output = s.output ?? { note: true }; return; /* a line of what the world assistant did, shown as it is applied */
    case "qa.scene": case "project.build": s.state = "client"; return; /* the running game checks itself; code changes go through the build pipeline */
  }
}
/** The QA the running game reported. A failed check of a placed thing is fixed once, when the fix is clear (stand it on the ground, move it off the player), then tested again. */
export async function recordQa(j: CreationJob, project: Project, stepId: string, report: { ok: boolean; items: { id: string; ok: boolean; checks: { name: string; ok: boolean; detail: string }[] }[] }) {
  const s = j.steps.find((x) => x.id === stepId && x.cap === "qa.scene"); if (!s) throw new Error("no such check");
  s.output = { report }; s.state = report.ok ? "validated" : "failed"; say(j, report.ok ? "Tested in the running game: everything passed." : `Tested in the running game: ${report.items.filter((i) => !i.ok).map((i) => `${i.id} (${i.checks.filter((c) => !c.ok).map((c) => c.name).join(", ")})`).join("; ")}`);
  if (!report.ok && j.qaBudget > 0) { const files = currentFiles(project), scene = readScene(files), ops: SceneOp[] = [];
    for (const r of report.items.filter((i) => !i.ok)) { const it = scene.items.find((i) => i.id === r.id); if (!it) continue; const bad = new Set(r.checks.filter((c) => !c.ok).map((c) => c.name)); const patch: Partial<SceneItem> = {}; if (bad.has("grounded")) patch.y = null; if (bad.has("clear of the player")) { patch.x = it.x + 4; patch.z = it.z + 4; } if (Object.keys(patch).length) ops.push({ op: "update", id: it.id, patch }); }
    if (ops.length) { j.qaBudget--; const r = applySceneOps(scene, ops), n = await commit(project, withScene(files, r.scene), "Fixed what the test found", j); const fix = { ...step(`s${j.steps.length + 1}`, "scene.edit", "Fixing what the test found", [], {}), state: "applied" as StepState, output: { version: n, ops } }, again = step(`s${j.steps.length + 2}`, "qa.scene", "Testing the fix", [fix.id], { ids: ops.map((o) => (o as { id: string }).id) }); j.steps.push(fix, again); say(j, `Fixed and saved as version ${n}; testing again.`); } }
  const open = j.steps.filter((x) => !["done", "validated", "applied", "asset-ready", "failed", "skipped", "cancelled"].includes(x.state)); if (!open.length) j.state = j.steps.some((x) => x.state === "failed") ? "failed" : "done"; else if (open.every((x) => x.state === "client")) j.state = "waiting-client";
  return saveJob(j);
}
export function jobView(j: CreationJob) { return { question: j.question ?? null, id: j.id, message: j.message, mode: j.intent.mode, intent: { subject: j.intent.subject, kind: j.intent.kind, where: j.intent.where, target: j.intent.target ?? null, behavior: j.intent.behavior ?? null }, state: j.state, short: !!j.short, quote: j.quote, charged: j.charged, spentUsd: j.spentUsd, versions: j.versions, versionBefore: j.versionBefore, steps: j.steps.map((s) => ({ id: s.id, cap: s.cap, label: s.label, state: s.state, provider: s.provider ?? null, usd: s.usd, error: s.error ?? null, ms: s.ms ?? null, startedAt: s.startedAt ?? null, output: s.output ?? (s.cap === "qa.scene" ? { ids: s.input.ids ?? null } : null), needs: s.needs })), log: j.log.slice(-12), vision: j.vision ?? null, price: j.price ?? null, summary: j.summary ?? null, reply: j.reply ?? null, report: reportOf(j.message, j.steps.map((s) => ({ label: s.label, state: s.state, error: s.error ?? null })), j.state), createdAt: j.createdAt, updatedAt: j.updatedAt }; }

/** The life a first world takes from the assistant's reading of the words: never land, buildings, new models, a night or a turning day. */
const FIRST_LIFE = new Set(["rules_script", "hammer_set", "thing_add", "puzzle_add", "npc_add", "foe_add", "vehicle_add", "ride_add", "hero_powers", "env_set", "hazard_add", "quest_add", "pickup_add", "shop_add", "rules_set", "economy_set", "hero_set"]);
export function withFirstLife(bp: Blueprint, r: { ops: Op[] }): Blueprint {
  const ops = r.ops.filter((o) => FIRST_LIFE.has(o.op)).map((o) => { const q = { ...o } as Record<string, unknown>; delete q.make; if (q.op === "env_set") { delete q.time; delete q.cycle; } return q as Op; }).filter((o) => o.op !== "env_set" || Object.keys(o).length > 1);
  if (!ops.length) return bp; return applyOps(bp, [], ops).bp; }
/** A first world with no game of its own written yet gets one from its words: a first-play shape set at the world's own named places. */
export function withFirstShape(bp: Blueprint, words: string, o: ModeGame & { /** G2b: the plan's shape, twist and places */ shape?: Shape; twist?: Twist | "none"; prefer?: string[] } = {}): Blueprint {
  const life = (bp as unknown as { life?: { rules?: { script?: unknown }; quests?: { steps?: unknown[] }[] } }).life; if (life?.rules?.script) return bp;
  /* fixer F3, one game at a time: a world whose life already tells a quest of its own (written from the creator's words: "The Dying River, talk to Elder Odra, gather the water beads") plays that quest. No second game is laid over it and nothing else is gathered or beaten beside it: the owner's canyon ran its quest and a caravan game with a clock at once, one panel over the other. The way on opens when the quest is done. */
  if (life?.quests?.some((q) => (q.steps?.length ?? 0) >= 1)) { const pl = (bp as unknown as { play?: Record<string, unknown> }).play; return pl ? ({ ...bp, play: { ...pl, shaped: true, quest: true } } as unknown as Blueprint) : bp; }
  const zs = ((bp as unknown as { terrain?: { format?: { script?: { zones?: { name?: string; x?: number; z?: number }[] } } } }).terrain?.format?.script?.zones ?? []).filter((z) => z && z.name && Number.isFinite(z.x) && Number.isFinite(z.z)).map((z) => ({ name: String(z.name).slice(0, 40), x: z.x as number, z: z.z as number }));
  /* inside (a station, a temple, a cave of rooms) the game's places are the rooms themselves, by their own names: never "the old well" on a space station, never a goal inside a wall */
  type Room = { id: string; x: number; z: number; w: number; d: number; name?: string; role?: string; deck?: number }; const deck0 = ((bp as unknown as { interior?: { rooms?: Room[] } }).interior?.rooms ?? []).filter((r) => r && Number.isFinite(r.x) && Number.isFinite(r.z) && (r.deck ?? 0) === 0), isHall = (r: Room) => /corridor|hall|passage/i.test(`${r.name ?? ""} ${r.role ?? ""}`);
  if (!zs.length) { const rooms = deck0.filter((r) => Math.hypot(r.x - bp.spawn.x, r.z - bp.spawn.z) > 3).sort((a, b) => Number(isHall(a)) - Number(isHall(b))), named = rooms.filter((r) => !isHall(r)); for (const r of named.length >= 2 ? named : rooms) zs.push({ name: String(r.name || (r.role ? `the ${r.role}` : "the next room")).slice(0, 40), x: r.x, z: r.z }); }
  /* the game fits how it is played: from a seat or as a hand over the land nobody swings a weapon, so the shape is one that is driven or clicked through and its twist is a calm one; from the side everything the game sets down stands on the line the hero runs along */
  const W = { spawn: bp.spawn, size: bp.size }, PL = placeWords(bp), CALM = new Set(["clock", "storm", "none"]);
  const pick = () => { if (!o.only) return shapeFor(words, W, zs, 0, { place: PL, prefer: o.prefer, ...(o.shape ? { shape: o.shape } : {}), ...(o.twist ? { twist: o.twist } : {}) }); for (let sd = 0; sd < 24; sd++) { const r = shapeFor(words, W, zs, sd, { place: PL }); if (!o.only.includes(r.shape)) continue; return CALM.has(r.twist) ? r : shapeFor(words, W, zs, sd, { place: PL, twist: "none" }); } if (o.else === "none" || !o.only.length) return null; /* the sentence's own verb asks for a game this way of playing cannot hold (a hunt, with no hero): the calm game is one of those it can, picked by the sentence */ let h = 0; for (let i = 0; i < words.length; i++) h = (h * 31 + words.charCodeAt(i)) >>> 0; return shapeFor(words, W, zs, 0, { place: PL, twist: "none", shape: o.only[h % o.only.length] as Parameters<typeof shapeFor>[4] extends { shape?: infer S } ? S : never }); };
  const got = pick(); if (!got) return bp; const { script } = got; if (!script.rules.length) return bp;
  if (o.line) { const ax = o.line.axis ?? ((bp.spawn as { yaw?: number }).yaw ?? 0) + Math.PI / 2, tx = Math.sin(ax), tz = Math.cos(ax), lim = bp.size / 2 - 6, sc = script as unknown as { things?: { x?: number; z?: number }[]; zones?: { x?: number; z?: number }[] };
    const all = [...(sc.things ?? []), ...(sc.zones ?? [])].filter((q) => Number.isFinite(q.x) && Number.isFinite(q.z)).map((q) => ({ q, t: ((q.x as number) - bp.spawn.x) * tx + ((q.z as number) - bp.spawn.z) * tz })).sort((a, b) => a.t - b.t);
    /* kept in their order along the line, at least 5 m apart and 5 m from the start, inside the land */
    let last = -Infinity; for (const e of all) { let t = e.t; if (Math.abs(t) < 5) t = t < 0 ? -5 : 5; if (t - last < 5) t = last + 5; last = t; const x = bp.spawn.x + tx * t, z = bp.spawn.z + tz * t, k = Math.max(1, Math.abs(x) / lim, Math.abs(z) / lim); e.q.x = +(x / k).toFixed(1); e.q.z = +(z / k).toFixed(1); } }
  /* inside, everything the game sets down stands within a room: what the shape scattered past a wall is brought to the nearest spot inside the nearest room */
  if (deck0.length) { const fit = (q: { x?: number; z?: number }) => { if (!Number.isFinite(q.x) || !Number.isFinite(q.z)) return; const x = q.x as number, z = q.z as number; let best: [number, number] | null = null, bd = Infinity; for (const r of deck0) { const hx = Math.max(0.5, r.w / 2 - 1.2), hz = Math.max(0.5, r.d / 2 - 1.2), cx = Math.min(r.x + hx, Math.max(r.x - hx, x)), cz = Math.min(r.z + hz, Math.max(r.z - hz, z)), d = Math.hypot(cx - x, cz - z); if (d < bd) { bd = d; best = [cx, cz]; } } if (best && bd > 0.01) { q.x = +best[0].toFixed(1); q.z = +best[1].toFixed(1); } };
    const sc = script as unknown as { things?: { x?: number; z?: number }[]; zones?: { x?: number; z?: number }[] }; for (const t of sc.things ?? []) fit(t); for (const zn of sc.zones ?? []) fit(zn); }
  return withThingArt(applyOps(bp, [], [{ op: "rules_script", script } as unknown as Op]).bp); }
/** The way of playing changed after the world had its first game ("make it a kart racer", "show it from above with no hero"): a first game that no longer fits is written again for the new way (a fight is not fought from a seat, nothing is swung by a hand over the land, from the side everything stands on the line). Only the game the world wrote itself is touched (it carries the way on): a game the creator asked for in their own words stays as they asked. Returns the line to say, or nothing when the game already fits. */
export function refitGame(bp: Blueprint, words: string): { bp: Blueprint; note?: string } {
  type Scr = { title?: string; things?: { id?: string }[]; templates?: { kind?: string }[]; rules?: unknown[] }; const life = (bp as unknown as { life?: { rules?: { script?: Scr } } }).life, sc = life?.rules?.script;
  if (!sc || !(sc.things ?? []).some((t) => t && t.id === "wayon")) return { bp };
  const g = modeGame(words, bp); if (!g.only && !g.line) return { bp };
  const bare = { ...bp, life: { ...(life as object), rules: { ...((life as { rules?: object }).rules ?? {}) } } } as unknown as Blueprint; delete (bare as unknown as { life: { rules: { script?: unknown } } }).life.rules.script;
  const next = withFirstShape(bare, words, g), ns = (next as unknown as { life?: { rules?: { script?: Scr } } }).life?.rules?.script;
  if (!ns) return g.else === "none" ? { bp: bare, note: "The first game was a fight on foot and is put away: played this way, the course is the game." } : { bp };
  if (JSON.stringify(ns) === JSON.stringify(sc)) return { bp };
  return { bp: next, note: `The game is now "${ns.title ?? "a new first game"}", so it fits how the world is played.` }; }
/** What the game sets down and a player would look at (what is carried, the broken machine, the stalls, the cart, the prize) asks for a model of its own in the world's look: the thing says what it is (`art`), and here that becomes an asset the world's models are made from (one model for all things of one kind), on the sheet with the rest of the kit. The engine's own shape stands until the model is there and is swapped where it stands. Doors, levers, beacons and cages keep the engine's art: they move and light. */
export function withThingArt(bp: Blueprint): Blueprint { const things = ((bp as unknown as { life?: { rules?: { script?: { things?: { kind?: string; art?: string; asset?: unknown; height?: number }[] } } } }).life?.rules?.script?.things ?? []);
  /* the foes the game names look like their sort: a crab, a wolf, a drone, a slime are played by one of Promis's own figures of that kind (or one this world's library already has) until their own is made, never by whoever the cast happens to hold */
  for (const t of ((bp as unknown as { life?: { rules?: { script?: { templates?: { kind?: string; name?: string; asset?: unknown }[] } } } }).life?.rules?.script?.templates ?? [])) { if (t.kind !== "foe" || t.asset || !t.name) continue; try { const st = standFor(String(t.name)); if (st?.ref) t.asset = { route: "library", ref: st.ref, status: "ready", want: String(t.name).slice(0, 60) }; } catch { /* the cast's own choice stands */ } }
  for (const t of things) { if (t.asset || typeof t.art !== "string" || t.art.trim().length < 3 || !["pickup", "base", "marker", "flag", "tower"].includes(String(t.kind))) continue; t.asset = { route: "generate", prompt: t.art.trim().slice(0, 60), provider: "trellis" }; } return bp; }

/** A first world with nobody in it gets two or three people of the place (L2's cast), standing as Promis figures until their own are made; the first of them tells what the game asks. */
export function withFirstCast(bp: Blueprint, words: string): Blueprint {
  const life = (bp as unknown as { life?: { npcs?: unknown[]; rules?: { script?: { rules?: { on: { t: string }; do: { a: string; text?: string }[] }[] } } } }).life; if (life?.npcs?.length) return bp;
  const cast = castByRules(words, { count: 3 }); if (!cast.length) return bp; const goal = life?.rules?.script?.rules?.find((r) => r.on.t === "start")?.do.find((a) => a.a === "objective")?.text;
  const cap = (n: string) => n.charAt(0).toUpperCase() + n.slice(1), out = applyOps(bp, [], cast.map((m, i) => ({ op: "npc_add", name: `The ${cap(m.name)}`, role: m.name, near: "village", wander: 4, lines: i === 0 && goal ? [`Good that you came. ${goal}.`, "Come back when it is done."] : [`I am the ${m.name} here.`, "Mind how you go."] }) as unknown as Op)).bp;
  const npcs = ((out as unknown as { life?: { npcs?: { role?: string; asset?: unknown }[] } }).life?.npcs ?? []); for (const m of cast) { const n = npcs.find((q) => q.role === m.name && !q.asset); if (n) { n.asset = { ...personLook(m.name, words), status: "ready", want: m.prompt }; (n as { look?: string }).look = words.slice(0, 120); } } return out; }
/** G2b: the world's one game, as its plan says: a game composed from parts, or the plan's shape at the places the land holds for it. The first play keeps the hero's weapon and the landmark and gathers and beats nothing beside it; the plan is kept on the blueprint (bp.game) with the goal as laid. */
export function layGame(bp: Blueprint, words: string, plan: GamePlan): Blueprint {
  let out = bp; const life = (bp as unknown as { life?: { rules?: { script?: unknown } } }).life;
  if (!life?.rules?.script && plan.kind === "composed") { const c = composeRules(words, { spawn: bp.spawn, size: bp.size, calm: plan.calm, place: placeWords(bp), places: namedPlaces(bp) }); if (c && c.script.rules.length) out = withThingArt(applyOps(bp, [], [{ op: "rules_script", script: c.script } as unknown as Op]).bp); }
  if (out === bp) out = withFirstShape(bp, words, { ...modeGame(words, bp), ...(plan.kind === "shape" && plan.shape ? { shape: plan.shape, twist: plan.twist } : {}), prefer: preferred(plan) });
  const g = gamesIn(out), pl = (out as unknown as { play?: Record<string, unknown> }).play, sc = (out as unknown as { life?: { rules?: { script?: { title?: string; rules?: { on: { t: string }; do: { a: string; text?: string }[] }[] } } } }).life?.rules?.script;
  if (g.rules && pl && !pl.shaped) out = { ...out, play: { ...pl, shaped: true } } as unknown as Blueprint;
  const goal = sc?.rules?.find((r) => r.on.t === "start")?.do.find((a) => a.a === "objective")?.text;
  (out as unknown as { game?: GamePlan }).game = { ...plan, ...(goal ? { goal: String(goal).slice(0, 140) } : {}), ...(sc?.title ? { title: String(sc.title).slice(0, 80) } : {}) };
  return out; }
/** The plan's people stand as Promis figures of the place until their own are made (the cast's looks, in order). */
export function castLooks(bp: Blueprint, words: string): Blueprint { const npcs = ((bp as unknown as { life?: { npcs?: { role?: string; name?: string; asset?: unknown; look?: string }[] } }).life?.npcs ?? []).filter((n) => !n.asset); if (!npcs.length) return bp;
  /* front L1: each person by their own role in this place: a made figure that is that kind of person, one of Promis's own only where it fits the place, else the engine's plain figure dressed as people here dress */
  for (const n of npcs) { const role = `${n.role ?? ""} ${n.name ?? ""}`.trim(); n.asset = { ...personLook(role, words), status: "ready" }; n.look = words.slice(0, 120); } return bp; }
/** One of Promis's own rigged creatures, for a first play whose own foe is not made yet. */
export const STAND_FOE = "https://promis.world/games/spirebreak/grimble.glb";
/** The words a kit is written from: the creator's own, then what was planned for the place (its script's name, how it is settled, its named zones), read from the blueprint only. */
export function kitWords(words: string, bp: unknown): string { const f = (bp as { terrain?: { format?: { script?: { name?: string; settle?: { kind?: string }[]; zones?: { name?: string }[] } } } })?.terrain?.format?.script; if (!f) return words;
  const bits = [f.name ? `Place: ${f.name}` : "", f.settle?.[0]?.kind ? `settled as: ${f.settle[0].kind}` : "", f.zones?.length ? `its places: ${f.zones.map((z) => z.name).filter(Boolean).slice(0, 8).join(", ")}` : ""].filter(Boolean).join("; "); return bits ? `${words}\n(${bits})` : words; }

/** How sure a logged price is: Tripo's model and rig are its own credit prices; pictures and Trellis models are estimates until the providers' bills are read; a cached thing is free. */
export const priceKind = (provider: string) => (provider === "cache" ? "free" : /^tripo/.test(provider) ? "Tripo's credit price, the picture an estimate" : "an estimate");
