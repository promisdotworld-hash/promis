import fs from "node:fs";
/* FIX-CODER (2026-12-02): live on checkpoint 37 the cat heist world had no game (no play.js) after six minutes of "Writing this game's own code".
   The provider refused every call (credit balance too low), the coder still ran its repair rounds, and people saw "The model is being updated".
   Also: the primitive lint could make a game that played be repaired until the rounds ran out; a space with no model answering could be empty;
   and the critic told a city full of the space builder's towers that it lacked a district. Mocks only, no model calls. */
import { describe, it, expect } from "vitest";
import { providerKind, providerNote, fatalProvider, ModelUnavailable, MODEL_DOWN } from "@/lib/anthropic";
import { coderRound, coderProviderFatal, type CoderState } from "@/lib/creation/coder";
import { stopOnProvider, MODEL_CAPS } from "@/lib/creation/director";
import { spaceByGdd, terrainScript } from "@/lib/creation/space";
import { placeVerdicts } from "@/lib/review/index";
import { fakeGdd as fakeGdd0 } from "./harness/core-fakes";
const fakeGdd = (...a: Parameters<typeof fakeGdd0>) => fakeGdd0(...a) as any; /* FIX-COMP: the fake lacks the newer GDD field move */

const GAME = (n: number, glow: boolean) => `
G.state.score = 0; G.state.goal = 10;
G.hud.text("goal", "Gather 10 sparks.", "tc");
const h = G.hero.pos();
for (let i = 0; i < ${n}; i++) { const a = i * 0.45; G.spawn.ball({ x: h.x + Math.cos(a) * 6, z: h.z + Math.sin(a) * 6, r: 0.4, color: "#ffd24a", glow: ${glow}, tag: "spark" }); }
G.every((dt) => {
  for (const s of G.things("spark")) { if (G.near(s, G.hero, 1.4)) { s.remove(); G.state.score++; } }
  G.hud.bar("prog", G.state.score / G.state.goal, "tl", "Sparks " + G.state.score);
  if (G.state.score >= G.state.goal) G.win("All sparks gathered!");
});
G.after(240, () => G.lose("Time is up"));
`;
const BROKEN = `G.every(() => { null.boom; }); G.hud.text("a", "b"); G.win();`;
const brief = { words: "a test game" }, facts = { size: 100, spawn: { x: 0, z: 0 }, places: [], things: [] };
const run = async (write: (s: string, u: string) => Promise<{ title: string; design: string; controls: string[]; code: string }>) => { let s: CoderState | null = null; for (let i = 0; i < 6 && !(s && s.done); i++) s = await coderRound(s, brief, facts, { sink: [], write }); return s!; };

describe("FIX-CODER: an honest stop when the model provider refuses", () => {
  it("reads why the provider refused, and never says the model is being updated", () => {
    expect(providerKind("400 Your credit balance is too low to access the Anthropic API")).toBe("credit");
    expect(providerKind("401 invalid x-api-key")).toBe("auth");
    expect(providerKind("429 rate limit exceeded")).toBe("rate");
    expect(providerKind("529 Overloaded")).toBe("outage");
    expect(fatalProvider("credit") && fatalProvider("auth") && !fatalProvider("rate") && !fatalProvider("outage")).toBe(true);
    expect(MODEL_DOWN).not.toMatch(/being updated/);
    const note = providerNote("credit", "400 Your credit balance is too low", false);
    expect(note).toMatch(/^Promis paused this step/); expect(note).not.toMatch(/provider|\bAI\b|key|credit|model/i); expect(note).not.toMatch(/being updated/); expect(note).not.toMatch(/Your credit balance/);
    expect(providerNote("credit", "400 Your credit balance is too low", true)).toMatch(/Your credit balance is too low/);
    expect(new ModelUnavailable("400 Your credit balance is too low").kind).toBe("credit");
  });
  it("the coder stops after the first refusal instead of running its repair rounds", async () => {
    let calls = 0; const s = await run(async () => { calls++; throw new ModelUnavailable("400 Your credit balance is too low"); });
    expect(calls).toBe(1); expect(s.done).toBe(true); expect(s.ok).toBe(false); expect(s.provider?.kind).toBe("credit"); expect(coderProviderFatal(s)).toBe(true);
  });
  it("a fatal refusal skips every step that needs the model, once, and leaves the steps that do not (the world's own models)", () => {
    const st = (id: string, cap: string, state = "queued") => ({ id, cap, state, needs: [], input: {}, usd: 0, tries: 0, label: cap } as any);
    const j: any = { steps: [st("s1", "world.research", "applied"), st("s2", "world.code"), st("s3", "world.fix"), st("s4", "world.models")], log: [], testTier: false };
    expect(stopOnProvider(j, { kind: "credit", detail: "400 Your credit balance is too low" })).toBe(true);
    expect(j.steps.map((x: any) => x.state)).toEqual(["applied", "skipped", "skipped", "queued"]);
    expect(j.providerDown.note).toMatch(/^Promis paused this step/); expect(j.providerDown.note).not.toMatch(/provider|credit/i); expect(j.providerDown.detail).toBeUndefined();
    expect(stopOnProvider(j, { kind: "credit", detail: "again" })).toBe(false);
    const k: any = { steps: [st("s1", "world.code")], log: [], testTier: true }; stopOnProvider(k, { kind: "auth", detail: "401 invalid x-api-key" }); expect(k.providerDown.detail).toMatch(/invalid x-api-key/);
    const r: any = { steps: [st("s1", "world.code")], log: [] }; expect(stopOnProvider(r, { kind: "rate", detail: "429" })).toBe(false); expect(r.steps[0].state).toBe("queued");
    expect(MODEL_CAPS.has("world.models")).toBe(false);
  });
  it("with the model down the world is still planned from the rules: the world step is never skipped and no longer waits on the skipped design steps", () => {
    const st = (id: string, cap: string, state = "queued", needs: string[] = []) => ({ id, cap, state, needs, input: {}, usd: 0, tries: 0, label: cap } as any);
    const j: any = { steps: [st("s1", "world.fromText", "queued", ["s3", "s4"]), st("s2", "world.research", "applied"), st("s3", "world.gdd", "running"), st("s4", "world.space", "queued", ["s3"]), st("s5", "qa.selfplay", "queued", ["s1"])], log: [] };
    expect(stopOnProvider(j, { kind: "auth", detail: "401 invalid x-api-key" })).toBe(true);
    expect(j.steps.map((x: any) => x.state)).toEqual(["queued", "applied", "skipped", "skipped", "queued"]); expect(j.steps[0].needs).toEqual([]); expect(j.core.fallback).toBeTruthy();
    expect(fs.readFileSync("src/lib/creation/director.ts", "utf8")).toContain("return instantAnalysis(j.vision ?? null)");
  });
});

describe("FIX-CODER: the primitive lint never drops a game that plays", () => {
  it("one polish round is asked for, and when it breaks the game the working one is kept", async () => {
    const codes = [GAME(14, false), BROKEN, BROKEN, BROKEN]; let i = 0;
    const s = await run(async () => ({ title: "T", design: "d", controls: [], code: codes[Math.min(i++, codes.length - 1)] }));
    expect(i).toBe(2); expect(s.done).toBe(true); expect(s.ok).toBe(true); expect(s.code).toBe(GAME(14, false)); expect(s.log.join(" ")).toMatch(/kept the working game/);
  });
  it("a polish round that plays is taken", async () => {
    const codes = [GAME(14, false), GAME(14, true)]; let i = 0;
    const s = await run(async () => ({ title: "T", design: "d", controls: [], code: codes[Math.min(i++, 1)] }));
    expect(s.ok).toBe(true); expect(s.code).toBe(GAME(14, true));
  });
});

describe("FIX-CODER: no model still builds the design's space, never an empty one", () => {
  it("an island or archipelago design gets islands in a sea; floating ones float", () => {
    const arch = fakeGdd("Isles", "island", { world: { framing: "island", spaces: [{ name: "Harbor", purpose: "a", look: "b" }, { name: "Reef", purpose: "a", look: "b" }, { name: "Volcano", purpose: "a", look: "b" }], layout: "an archipelago of small islands", landmarks: [], scale: "big", size: 300, time: "day", weather: "clear" } });
    const p = spaceByGdd(arch); expect(p.by).toBe("gdd"); expect(p.terrain?.islands?.length).toBeGreaterThanOrEqual(3);
    const sc = terrainScript(p.terrain!, p.size, 3) as any; expect(sc.masses.length).toBeGreaterThanOrEqual(3); expect(sc.sea).toBe(0);
    const fl = spaceByGdd(fakeGdd("Sky", "floating")); expect(fl.terrain?.floating).toBe(true); expect((terrainScript(fl.terrain!, fl.size, 3) as any).void).toBe(true);
  });
  it("a city design gets a city, an interior its rooms, an open design its features; every one has ground", () => {
    const city = spaceByGdd(fakeGdd("Vault", "open", { world: { framing: "open", spaces: [{ name: "Bank Tower", purpose: "a", look: "b" }, { name: "Neon Plaza", purpose: "a", look: "b" }], layout: "a rainy neon city block ringed by towers", landmarks: [], scale: "city", size: 200, time: "night", weather: "rain" } }));
    expect(city.tools).toContain("city"); expect(city.city?.places.some((q) => q.tall)).toBe(true); expect(city.city?.wet).toBe(true);
    const ins = spaceByGdd(fakeGdd("Office", "interior")); expect(ins.interior?.rooms.length).toBeGreaterThanOrEqual(3);
    const open = spaceByGdd(fakeGdd("Field", "open")); expect(open.terrain?.features.length).toBeGreaterThan(0);
    for (const f of ["track", "arena", "vertical", "space", "underground", "underwater"]) { const q = spaceByGdd(fakeGdd("X", f)); expect(q.tools.length).toBeGreaterThan(0); expect(q.terrain || q.interior).toBeTruthy(); }
  });
});

describe("FIX-CODER: the critic counts the space builder's city", () => {
  it("a city the space builder made meets the district check, a bare field does not", () => {
    const bp: any = { spawn: { x: 0, z: 0 }, structures: [], stage: { kind: "open", by: "space" }, city: { by: "space", towers: [[200, 200]] }, frame: { kind: "city" }, terrain: { surface: "asphalt" }, style: {}, effects: {} };
    expect(placeVerdicts("cats rob a bank in a neon city", bp).find((v) => /built up round the start/.test(v.claim.text))?.state).toBe("met");
    const field: any = { spawn: { x: 0, z: 0 }, structures: [], terrain: { surface: "grass" }, style: {}, effects: {} };
    expect(placeVerdicts("cats rob a bank in a neon city", field).find((v) => /built up round the start/.test(v.claim.text))?.state).toBe("missing");
  });
});
