/* The world assistant, round 2: big and odd asks become the closest real changes with an honest line; the next place starts from the chat;
   a change to what lives in the world goes in live without a reload; each thing done is a line in the chat. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { lockFrom } from "@/lib/visual/style-lock";
import { blueprintFrom } from "@/lib/visual/blueprint";
import { VisualAnalysis } from "@/lib/visual/schema";
import { agentOps, applyOps, opsByRules } from "@/lib/creation/world-agent";
import { opLine } from "@/lib/creation/director";
import type { ModelCall } from "@/lib/anthropic";

const world = (p = "a pirate harbour town on a tropical coast") => { const v = VisualAnalysis.parse(JSON.parse(fs.readFileSync("tests/fixtures/visual-anime.json", "utf8"))), lock = lockFrom(v, { prompt: p }); return blueprintFrom(v, lock, { prompt: p, tier: "standard", gameplay: true }); };
const model = (input: unknown) => (async () => ({ input, usage: { inputTokens: 1, outputTokens: 1 } })) as never;
const ask = async (input: unknown, msg: string) => { const bp = world(), sink: ModelCall[] = []; const r = await agentOps(msg, bp, [], null, { sink, env: { ANTHROPIC_API_KEY: "k" }, call: model(input) }); return { r, a: applyOps(bp, [], r.ops) }; };
const rules = (msg: string) => { const r = opsByRules(msg); return { r, a: applyOps(world(), [], r.ops) }; };
const noDash = (s: string) => expect(s).not.toMatch(/[\u2013\u2014]/);

describe("big and odd asks, from the model's reply", () => {
  it("make it like GTA: cars, a truck, people, warehouses, bandits, score", async () => { const { a, r } = await ask({ answer: "Bilar, folk och lager. Polis och stad finns inte än.", ops: [{ op: "vehicle_add", kind: "car", count: 3, near: "village" }, { op: "vehicle_add", kind: "truck", near: "village" }, { op: "npc_add", name: "Townsfolk", near: "village", lines: ["Nice car."] }, { op: "structure_add", kind: "warehouse", count: 3, near: "village" }, { op: "foe_add", name: "Bandits", count: 5, near: "edge" }, { op: "rules_set", score: true }] }, "make it like GTA");
    expect(a.bp.life!.vehicles!.length).toBe(4); expect(a.bp.structures.filter((s) => s.kind === "warehouse").length).toBeGreaterThanOrEqual(3); expect(a.bp.life!.rules!.score).toBe(true); noDash(r.answer); });
  it("a racing track round the island: a car, a timer and checkpoints at the edge", async () => { const { a } = await ask({ answer: "A race round the island.", ops: [{ op: "vehicle_add", kind: "sport", near: "player" }, { op: "rules_set", timeLimit: 180, score: true }, { op: "quest_add", title: "Round the island", steps: [{ kind: "reach", target: "checkpoint 1", near: "edge" }, { kind: "reach", target: "checkpoint 2", near: "water" }] }] }, "add a racing track around the island");
    expect(a.bp.life!.rules!.timeLimit).toBe(180); expect(a.bp.life!.quests![0].steps.every((s) => typeof s.x === "number")).toBe(true); expect(a.lifeOnly).toBe(true); });
  it("everyone into zombies: a swarm at night in fog", async () => { const { a } = await ask({ answer: "Zombies in the village.", ops: [{ op: "foe_add", name: "Zombies", kind: "swarm", count: 12, near: "village" }, { op: "env_set", time: "night", weather: "fog" }] }, "turn everyone into zombies");
    expect(a.bp.life!.foes![0]).toMatchObject({ name: "Zombies", kind: "swarm", count: 12 }); expect(a.bp.life!.env).toMatchObject({ time: "night", weather: "fog" }); });
  it("the sea is lava: the water turns lava coloured, and the answer says it does not burn yet", async () => { const { a, r } = await ask({ answer: "The sea glows like lava. It does not burn yet.", ops: [{ op: "water_set", color: "#ff4a12" }, { op: "env_set", time: "dusk" }] }, "make the sea lava");
    expect(a.bp.water!.color).toBe("#ff4a12"); expect(a.lifeOnly).toBe(false); expect(r.answer).toMatch(/not burn yet/); });
  it("I want to fly: glide, double jump and a higher jump", async () => { const { a } = await ask({ answer: "Glide and double jump. Real flight is not here yet.", ops: [{ op: "hero_set", glide: true, doubleJump: true, jump: 16 }] }, "I want to fly"); expect(a.bp.life!.hero).toMatchObject({ glide: true, doubleJump: true, jump: 16 }); });
  it("multiplayer: when the model gives nothing, its own honest answer stands and no rule guesses (DETEMPLATE)", async () => { const { r } = await ask({ answer: "Multiplayer is not possible here yet.", ops: [] }, "multiplayer"); expect(r.ops).toEqual([]); expect(r.answer).toMatch(/not possible/); });
});

describe("the same asks without a model (the rules)", () => {
  it("GTA", () => { const { a, r } = rules("make it like GTA"); expect(a.bp.life!.vehicles!.length).toBeGreaterThanOrEqual(3); expect(a.bp.life!.npcs!.length).toBeGreaterThan(0); expect(r.answer).toMatch(/not here yet/); noDash(r.answer); });
  it("a racing track", () => { const { a } = rules("add a racing track around the island"); const sc = (a.bp.life!.rules as { script?: { genre: string; rules: { do: { a: string }[] }[]; zones: unknown[] } }).script!; expect(sc.genre, "a race is rules of play now: laps, rings and a clock").toBe("race"); expect(sc.zones.length).toBe(6); expect(sc.rules.some((r) => r.do.some((x) => x.a === "win"))).toBe(true); expect(a.bp.life!.vehicles!.length).toBeGreaterThan(0); });
  it("zombies", () => { const { a } = rules("turn everyone into zombies"); expect(a.bp.life!.foes![0].name).toBe("Zombies"); expect(a.bp.life!.env!.time).toBeUndefined(); expect(a.bp.life!.env!.weather).toBe("fog"); /* night only when the creator asks for it */ });
  it("lava: now a water hazard that burns, live", () => { const { a, r } = rules("make the sea lava"); expect(a.bp.life!.hazards![0]).toMatchObject({ kind: "lava", water: true }); expect(a.lifeOnly).toBe(true); expect(r.answer).toMatch(/lava sea that burns/); });
  it("fly", () => { const { a } = rules("I want to fly"); expect(a.bp.life!.hero).toMatchObject({ glide: true, doubleJump: true }); });
  it("multiplayer", () => { const { r, a } = rules("multiplayer"); expect(r.ops).toEqual([{ op: "rules_set", multiplayer: true }]); expect(a.bp.life!.rules!.multiplayer).toBe(true); });
  it("build the next place", () => { const { a } = rules("build the next place"); expect(a.nextPlace || opsByRules("build the next place").ops.some((o) => o.op === "next_place")).toBe(true); });
});

describe("in the chat and in the running world", () => {
  it("each thing done is a short line", () => { expect(opLine({ op: "vehicle_add", kind: "car", count: 2 })).toBe("Adding 2 vehicles to drive"); expect(opLine({ op: "env_set", time: "night", weather: "rain" })).toBe("Making it night with rain"); expect(opLine({ op: "foe_add", kind: "boss", name: "Kraken" })).toBe("Adding a boss: Kraken"); for (const o of ["npc_add", "quest_add", "pickup_add", "hero_set", "rules_set", "structure_add", "make", "remove", "water_set", "grow", "next_place"]) noDash(opLine({ op: o })); });
  it("the next place starts from the chat, through the same code as the button", () => { const d = fs.readFileSync("src/lib/creation/director.ts", "utf8"), r = fs.readFileSync("src/app/api/creation/[id]/next/route.ts", "utf8"), c = fs.readFileSync("src/components/lab/Creator.tsx", "utf8");
    expect(d).toMatch(/startNextPlace\(project, nb\)/); expect(r).toMatch(/startNextPlace\(got\.project, got\.bp, \{ max: b\.data\.credits \}\)/); expect(c).toMatch(/s\.output\?\.nextJob/); });
  it("a change to what lives in the world keeps the running world (no reload); a change to the land rebuilds it", () => { const l = fs.readFileSync("src/components/lab/Lab.tsx", "utf8"); expect(l).toMatch(/const lifeOnly = /); expect(l).toMatch(/keepRunning\(lastFiles\.current, files0, \(a, b\) => sceneOnly\(a, b\) \|\| lifeOnly\(a, b\)/); });
  it("made models are named in the chat while they are made, and a free capped account gets only what its budget pays for", () => { const d = fs.readFileSync("src/lib/creation/director.ts", "utf8"); expect(d).toMatch(/`Making \$\{list\} in 3D`/); expect(d).toMatch(/budgetFor\(project\.ownerId, env\)/); });
});
