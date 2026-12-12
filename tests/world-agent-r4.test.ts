/* The world assistant, round 4: the creator sees the real price before saying yes, the plan they said yes to is the one applied, and the
   change goes into the running world live, nothing reloading. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import os from "node:os";
import { lockFrom } from "@/lib/visual/style-lock";
import { blueprintFrom } from "@/lib/visual/blueprint";
import { VisualAnalysis } from "@/lib/visual/schema";
import { worldFiles, blueprintOf, assignRefs } from "@/lib/visual/world";
import { produceQuote, TRIPO_USD } from "@/lib/visual/produce";
import { planChange, summaryOf } from "@/lib/creation/agent-plan";
import { liveOpsOf } from "@/lib/creation/live-translate";
import { applyOps, type Op } from "@/lib/creation/world-agent";
import type { Project } from "@/lib/store";

const lv0 = () => fs.readFileSync("src/components/lab/live-versions.ts", "utf8");
const P = "a pirate harbour town on a tropical coast";
const setup = () => { const v = VisualAnalysis.parse(JSON.parse(fs.readFileSync("tests/fixtures/visual-anime.json", "utf8"))), lock = lockFrom(v, { prompt: P }); const bp = blueprintOf(worldFiles(blueprintFrom(v, lock, { prompt: P, tier: "standard", gameplay: true }), "Pirate", lock))!; /* as saved: its own models already have their files */ return { bp, lock }; };
const BIG: Op[] = [
  { op: "npc_add", name: "Captain Redtide", role: "pirate captain", near: "village", lines: ["Find my chests."], make: "a pirate captain in a red coat and tricorn hat" },
  { op: "pickup_add", name: "treasure chest", count: 5, near: "village", make: "a wooden treasure chest with gold" },
  { op: "foe_add", name: "Skeleton", kind: "melee", count: 3, near: "edge", make: "a skeleton warrior with a rusty cutlass" },
  { op: "quest_add", title: "The Captain's Treasure", giver: "Captain Redtide", steps: [{ kind: "collect", target: "treasure chest", count: 5 }, { kind: "defeat", target: "Skeleton", count: 3 }] },
  { op: "vehicle_add", kind: "jeep", near: "player" }, { op: "ride_add", kind: "dragon", near: "player" }, { op: "env_set", time: "night", weather: "storm" },
] as Op[];

describe("the price is known before the yes", () => {
  it("counts every 3D model the change makes and prices them as the world's models step does", () => { const { bp } = setup(); const pl = planChange(bp, [], BIG, null, Infinity);
    expect(pl.fresh.length).toBe(3); expect(pl.modelsUsd).toBe(produceQuote(pl.fresh).directUsd); expect(pl.modelsUsd).toBeGreaterThanOrEqual(3 * TRIPO_USD);
    expect(pl.summary).toMatch(/Captain Redtide/); expect(pl.summary).toMatch(/night with a storm/); expect(pl.summary).toMatch(/a jeep/); expect(pl.summary).toMatch(/a dragon/); expect(pl.summary).toMatch(/made in 3D: /); expect(pl.summary).not.toMatch(/[\u2013\u2014]/); });
  it("a capped account is quoted only what its budget makes; the rest stand in", () => { const { bp } = setup(); expect(planChange(bp, [], BIG, null, TRIPO_USD).fresh.length).toBe(1); expect(planChange(bp, [], BIG, null, 0).fresh.length).toBe(0); });
  it("a change that makes nothing in 3D costs no models", () => { const { bp } = setup(); const pl = planChange(bp, [], [{ op: "env_set", time: "night" }] as Op[], null, Infinity); expect(pl.fresh.length).toBe(0); expect(pl.modelsUsd).toBe(0); expect(summaryOf([{ op: "env_set", time: "night" }] as Op[], [])).toBe("Night"); });
  it("the route quotes from the plan, the card shows it, small changes go in at once", () => { const route = fs.readFileSync("src/app/api/creation/[id]/route.ts", "utf8"), creator = fs.readFileSync("src/components/lab/Creator.tsx", "utf8");
    expect(route).toMatch(/const ag = await planAgent\(/); expect(route).toMatch(/if \(agentSummary\) j\.summary = agentSummary/); expect(route).toMatch(/intent\.mode === "agent" && agentModels === 0/);
    expect(creator).toMatch(/waiting\.summary \? `\$\{waiting\.summary\.length > 160 \?[^\n]*askPrice\(waiting\)\} credits`/); expect(lv0()).toMatch(/export const askPrice = [^\n]*j\.price \?\? j\.quote\.credits/); });
});

describe("the plan said yes to is the plan applied, live", () => {
  it("plans with the price, then applies the stored ops without asking the model again, and hands the running world live ops", async () => {
    const prev = { dir: process.env.CORE_DATA_DIR, blob: process.env.BLOB_READ_WRITE_TOKEN, db: process.env.DATABASE_URL, pg: process.env.POSTGRES_URL, key: process.env.ANTHROPIC_API_KEY };
    process.env.CORE_DATA_DIR = fs.mkdtempSync(os.tmpdir() + "/promis-r4-"); delete process.env.BLOB_READ_WRITE_TOKEN; delete process.env.DATABASE_URL; delete process.env.POSTGRES_URL; delete process.env.ANTHROPIC_API_KEY;
    try {
      const { store } = await import("@/lib/store"), D = await import("@/lib/creation/director"); const { bp, lock } = setup();
      let project = { id: "prj_r4test", ownerId: "acc_r4", name: "Pirate", prompt: P, createdAt: "", updatedAt: "", dna: null, messages: [], versions: [{ n: 1, at: "", summary: "", files: worldFiles(bp, "Pirate", lock), findings: [], mode: "model" }], current: 1, activity: [], visual: { lock } } as unknown as Project; await store.saveProject(project);
      const sink: never[] = [], ctx = { project, selection: null }; (globalThis as { __PROMIS_AGENT_CALL?: unknown }).__PROMIS_AGENT_CALL = async () => ({ input: { ops: [{ op: "make", subject: "a lighthouse", kind: "building", near: "player" }], answer: "A lighthouse, here." } }); /* DETEMPLATE: the model reads the ask; no rules guess */ const ag = await D.planAgent("add a lighthouse here", ctx, sink, {}); delete (globalThis as { __PROMIS_AGENT_CALL?: unknown }).__PROMIS_AGENT_CALL;
      expect(ag.models).toBe(1); expect(ag.steps.map((s) => s.cap)).toEqual(["world.agent", "world.models"]); expect(ag.steps[1].input.prepaid).toBe(true); expect(ag.steps[1].estUsd).toBeGreaterThan(0);
      const stored = ag.steps[0].input.ops as Op[]; expect(stored.some((o) => o.op === "make")).toBe(true);
      /* change the stored plan: what is applied must be the stored ops, never a fresh reading of the message */
      ag.steps[0].input.ops = [{ op: "env_set", time: "dusk", weather: "rain" }, { op: "vehicle_add", kind: "jeep", near: "player" }]; ag.steps.splice(1);
      const intent = { mode: "agent" as const, subject: "x", kind: "prop" as const, size: null, massive: false, where: { kind: "none" as const }, reason: "test" };
      let j = await D.newJob("add a lighthouse here and make it night with a storm", intent as never, ag.steps, ctx); expect(D.quoteOf(ag.steps).credits).toBeGreaterThan(0);
      j.state = "running"; j = await D.advance(j, project, { env: {}, budgetMs: 4000 });
      const s1 = j.steps.find((s) => s.cap === "world.agent")!; expect(s1.state).toBe("applied"); expect(s1.usd).toBe(0);
      project = (await store.getProject(project.id, "acc_r4"))!; const after = blueprintOf(project.versions.find((v) => v.n === project.current)!.files)!;
      expect(after.life?.env).toMatchObject({ time: "dusk", weather: "rain" }); expect(after.life?.vehicles?.[0].kind).toBe("jeep");
      const live = s1.output!.live as { op: string; life?: { env?: unknown } }[]; expect(Array.isArray(live)).toBe(true); expect(s1.output!.construct).toBeUndefined(); expect(live.find((o) => o.op === "life")?.life?.env).toMatchObject({ time: "dusk" });
    } finally { for (const [k, v] of Object.entries({ CORE_DATA_DIR: prev.dir, BLOB_READ_WRITE_TOKEN: prev.blob, DATABASE_URL: prev.db, POSTGRES_URL: prev.pg, ANTHROPIC_API_KEY: prev.key })) if (v === undefined) delete process.env[k]; else process.env[k] = v; }
  });
});

describe("every assistant op becomes a live op", () => {
  const live = (ops: Op[], items = []) => { const { bp } = setup(), lockless = JSON.parse(JSON.stringify(bp)); const a = applyOps(lockless, items, ops); assignRefs(a.bp); return liveOpsOf(a, bp)!; };
  it("buildings, things, removals and moves", () => { const { bp } = setup(), s0 = bp.structures[0];
    expect(live([{ op: "structure_add", kind: "house", count: 2, near: "village" }] as Op[]).filter((o) => o.op === "structure_add")).toHaveLength(2);
    const made = live([{ op: "make", subject: "a striped lighthouse", kind: "building", near: "player" }] as Op[]).find((o) => o.op === "prop_add") as { p: { asset: { ref?: string } } }; expect(made.p.asset.ref).toMatch(/^assets\/3d\/w-made-/);
    expect(live([{ op: "remove", target: s0.id }] as Op[])).toContainEqual({ op: "structure_remove", id: s0.id });
    expect(live([{ op: "move", target: s0.id, near: "spawn" }] as Op[]).find((o) => o.op === "structure_move")).toMatchObject({ id: s0.id }); });
  it("plants, water and life", () => { expect(live([{ op: "vegetation_remove", near: "village", radius: 30 }] as Op[])[0]).toMatchObject({ op: "veg_remove", r: 30 });
    const add = live([{ op: "vegetation_add", kind: "round", count: 10, near: "village" }] as Op[]).find((o) => o.op === "veg_add") as { v: { spots: unknown[] } }; expect(add.v.spots.length).toBeGreaterThan(0);
    expect(live([{ op: "water_set", color: "#ff4a12" }] as Op[])).toContainEqual({ op: "water", color: "#ff4a12", level: expect.any(Number) });
    for (const o of [{ op: "npc_add", name: "A" }, { op: "foe_add", name: "B" }, { op: "quest_add", title: "Q", steps: [{ kind: "reach", target: "spawn" }] }, { op: "vehicle_add" }, { op: "pickup_add", name: "C" }, { op: "env_set", time: "night" }, { op: "hero_set", glide: true }, { op: "rules_set", timeLimit: 60 }, { op: "hazard_add", kind: "lava" }, { op: "shop_add", keeper: "Peg" }, { op: "economy_set", coin: "pearls" }, { op: "ride_add", kind: "horse" }, { op: "interior_add", kind: "tavern" }] as Op[])
      expect(live([o]).some((x) => x.op === "life")).toBe(true); });
  it("new land is not live: a larger world or the next place opens it again", () => { const { bp } = setup(); expect(liveOpsOf(applyOps(bp, [], [{ op: "grow" }] as Op[]), bp)).toBeNull(); expect(liveOpsOf(applyOps(bp, [], [{ op: "next_place" }] as Op[]), bp)).toBeNull(); });
});

describe("the Lab does not reload a live version", () => {
  it("marks it live, posts promis-world-ops, falls back to opening the world again only when it cannot take it", () => { const c = fs.readFileSync("src/components/lab/Creator.tsx", "utf8"), lab = fs.readFileSync("src/components/lab/Lab.tsx", "utf8"), lv = fs.readFileSync("src/components/lab/live-versions.ts", "utf8");
    expect(c).toMatch(/post\(\{ type: "promis-world-ops", id, ops \}\)/); expect(c).toMatch(/d\.type === "promis-world-ops-applied" && d\.id === id/); expect(c).toMatch(/markLive\(projectId, n\);[^]*if \(!ok\) \{ unmarkLive\(projectId, n\); done\.current = null; onConstruct\(\)/); expect(c).toMatch(/\(ops: unknown\[\], ms = 6000\)/);
    expect(lab).toMatch(/keepRunning\(lastFiles\.current, files0, [^\n]*isLive\(id, version\?\.n\)\)/); expect(lv).toMatch(/export const isLive/); });
  it("the live-versions store", async () => { const L = await import("@/components/lab/live-versions"); expect(L.isLive("p", 3)).toBe(false); L.markLive("p", 3); expect(L.isLive("p", 3)).toBe(true); L.unmarkLive("p", 3); expect(L.isLive("p", 3)).toBe(false); });
});
