import { describe, it, expect } from "vitest";
import { instantWorld, gddFromVision, isInstant } from "@/lib/creation/instant";
import type { Vision } from "@/lib/creation/vision";

/* LIVE-BUILD: the creator sees a place within seconds of "Create": a first look from the vision, built with no model call. */
const vision = { title: "Puff och Solstrålarna", logline: "Du är Puff och räddar solstrålarna.", world: "Flytande molnöar i solnedgång med regnbågsbroar.",
  places: [{ name: "Solön", what: "den största ön" }, { name: "Molnbyn", what: "små hus av moln" }, { name: "Stormtoppen", what: "skurkens topp" }],
  hero: { name: "Puff", who: "en liten fluffig molnvarelse med stora ögon" }, play: ["rädda solstrålar"], look: "varm solnedgång, rosa och guld", sound: "vind",
  first: ["molnöarna"], chapters: [], by: "model" } as unknown as Vision;

describe("LIVE-BUILD instant world", () => {
  it("reads the framing from the understand step, the places and hero from the vision", () => {
    const g = gddFromVision({ prompt: "moln", vision, framing: "floating" });
    expect(g.world.framing).toBe("floating");
    expect(g.world.spaces.map((s) => s.name)).toEqual(["Solön", "Molnbyn", "Stormtoppen"]);
    expect(g.hero.look).toContain("molnvarelse");
  });
  it("builds a playable first look with no model key, fast", async () => {
    const k = process.env.ANTHROPIC_API_KEY; delete process.env.ANTHROPIC_API_KEY;
    const t0 = Date.now();
    try {
      const r = await instantWorld({ prompt: "Ett äventyr bland molnen", vision, framing: "floating" }, { seed: 7 });
      expect(Date.now() - t0).toBeLessThan(5000);
      expect(isInstant(r.bp)).toBe(true);
      expect(r.files["index.html"]).toBeTruthy();
      expect(JSON.parse(r.files["world/blueprint.json"]).instant).toBe(true);
      expect(r.space.tools).toContain("terrain");
      expect(r.space.terrain?.floating).toBe(true);
      expect(r.space.terrain?.islands?.length).toBeGreaterThanOrEqual(3);
    } finally { if (k) process.env.ANTHROPIC_API_KEY = k; }
  });
  it("an interior vision is a building with the vision's rooms, not open ground", async () => {
    const r = await instantWorld({ prompt: "fabrik", vision, framing: "interior" }, { seed: 3 });
    expect(r.space.tools).toContain("interior");
    expect(r.space.interior?.rooms.map((x) => x.name)).toContain("Molnbyn");
  });
});

/* the director: the first look is the project's first version, saved before the research and the design run; the real world replaces it */
import fs from "node:fs";
import os from "node:os";
import anime0 from "./fixtures/visual-anime.json";
import { VisualAnalysis } from "@/lib/visual/schema";
import { blueprintOf } from "@/lib/visual/world";
import { fakeGdd } from "./harness/core-fakes";
import { narrate, currentStep } from "@/lib/creation/narrate";

describe("LIVE-BUILD in the director", () => {
  it("saves a first look before the research, then replaces it with the designed world (never grows it)", async () => {
    /* 12 Dec 2026: the first look is off unless asked for (PROMIS_INSTANT on below; the owner: no world that jumps out and in) */
    const prev = { d: process.env.CORE_DATA_DIR, k: process.env.ANTHROPIC_API_KEY, b: process.env.BLOB_READ_WRITE_TOKEN, db: process.env.DATABASE_URL, pg: process.env.POSTGRES_URL };
    process.env.CORE_DATA_DIR = fs.mkdtempSync(os.tmpdir() + "/promis-lb-"); for (const k of ["ANTHROPIC_API_KEY", "BLOB_READ_WRITE_TOKEN", "DATABASE_URL", "POSTGRES_URL"]) delete process.env[k];
    const order: string[] = [];
    const g = globalThis as Record<string, unknown>;
    g.__PROMIS_RESEARCH_CALL = async () => { order.push("research"); return { input: { feel: ["soft"], visual: ["clouds"], mechanics: ["glide"], pacing: ["rising"], engaging: ["more"], never: [], originals: [] } }; };
    g.__PROMIS_GDD_WRITE = async () => { order.push("gdd"); return fakeGdd("Puff", "floating"); };
    g.__PROMIS_DESIGN_WRITE = async () => ({ size: 220, time: "dusk", weather: "clear", light: "warm", ground: "cloud", zones: [{ name: "Solön", x: 0, z: 0, r: 20, kind: "area", description: "start" }], paths: [], buildings: [], dressing: [], hero: { name: "Puff", description: "a cloud" }, npcs: [], enemies: [], spawn: { x: 0, z: 0 } });
    g.__PROMIS_CODER_WRITE = async () => ({ title: "T", design: "d", controls: ["E"], code: `G.hud.text("goal","Go","tc"); G.every(()=>{});` });
    try {
      const { store } = await import("@/lib/store"), D = await import("@/lib/creation/director"), anime = VisualAnalysis.parse(anime0), fetcher = (async () => new Response("no", { status: 404 })) as typeof fetch;
      const env = { PROMIS_PAINT: "0", PROMIS_KIT: "library", PROMIS_CORE: "on", PROMIS_ART: "off", PROMIS_INSTANT: "on" };
      let project: any = { id: `prj_lb${Math.random().toString(36).slice(2, 7)}`, ownerId: "acc_lb", name: "World", prompt: "moln", createdAt: "", updatedAt: "", dna: null, messages: [], versions: [], current: 0, activity: [] };
      await store.saveProject(project); const words = "Ett äventyr bland molnen med Puff", intent: any = { mode: "world", subject: words, kind: "environment", size: null, massive: false, where: { kind: "none" }, reason: "" }, ctx: any = { project, env };
      let j: any = await D.newJob(words, intent, await D.plan(intent, ctx), ctx); j.state = "running";
      j.vision = { title: "Puff och Solstrålarna", logline: "", world: "Flytande molnöar", places: [{ name: "Solön", what: "start" }, { name: "Molnbyn", what: "by" }, { name: "Stormtoppen", what: "topp" }], hero: { name: "Puff", who: "ett litet moln" }, play: [], look: "solnedgång", sound: "", first: [], chapters: [], by: "model" };
      j.brief = { place: { framing: "floating" } };
      for (let k = 0; k < 12; k++) { j.state = "running"; for (const s of j.steps) if (["world.models", "world.paint", "world.art", "qa.scene"].includes(s.cap)) s.state = "done";
        project = (await store.getProject(project.id, "acc_lb")) ?? project; j = await D.advance(j, project, { env, fetcher, budgetMs: 8000, analyze: async () => anime, tier: "standard" } as any);
        if (j.steps.find((s: any) => s.cap === "world.code" && ["applied", "skipped"].includes(s.state))) break; }
      project = await store.getProject(project.id, "acc_lb");
      const first = project.versions[0];
      expect(first.summary).toBe("A first look while the design is written");
      expect((blueprintOf(first.files) as any)?.instant).toBe(true);
      expect(j.log.some((l: any) => /First look ready in [0-9.]+ s/.test(l.msg))).toBe(true);
      const last = blueprintOf(project.versions.find((v: any) => v.n === project.current).files) as any;
      expect(last.instant).toBeFalsy();
      expect(project.versions.some((v: any) => /made larger/.test(v.summary))).toBe(false);
      expect(j.steps.find((s: any) => s.cap === "world.research").ms).toBeGreaterThanOrEqual(0);
      expect(order[0]).toBe("research");
    } finally { for (const k of ["__PROMIS_RESEARCH_CALL", "__PROMIS_GDD_WRITE", "__PROMIS_DESIGN_WRITE", "__PROMIS_CODER_WRITE"]) delete g[k];
      const r = (k: string, v?: string) => { if (v === undefined) delete process.env[k]; else process.env[k] = v; }; r("CORE_DATA_DIR", prev.d); r("ANTHROPIC_API_KEY", prev.k); r("BLOB_READ_WRITE_TOKEN", prev.b); r("DATABASE_URL", prev.db); r("POSTGRES_URL", prev.pg); }
  }, 60000);
});

describe("LIVE-BUILD narration", () => {
  const job = (steps: any[], message = "Ett äventyr bland molnen") => ({ message, state: "running", steps });
  it("tells the step being worked on, not the play test waiting at the end", () => {
    const j = job([{ id: "s1", cap: "world.fromText", label: "Planning", state: "queued", needs: ["s4", "s5"] }, { id: "s2", cap: "qa.scene", label: "Testing the world in the running game", state: "queued", needs: ["s1"] },
      { id: "s3", cap: "world.research", label: "Researching", state: "applied", needs: [] }, { id: "s4", cap: "world.gdd", label: "Writing", state: "running", needs: ["s3"], startedAt: new Date(Date.now() - 10000).toISOString() }, { id: "s5", cap: "world.space", label: "Space", state: "queued", needs: ["s4"] }]);
    expect(currentStep(j)?.cap).toBe("world.gdd");
    const n = narrate(j)!;
    expect(n.line).toMatch(/^Skriver spelets design… steg 2 av 5, cirka/);
    expect(n.line).not.toMatch(/Starting|Quality/);
    expect(n.leftS).toBeGreaterThan(0);
  });
  it("speaks English to an English creator", () => {
    const n = narrate(job([{ id: "s1", cap: "world.code", label: "Writing code", state: "running", needs: [] }], "a duel in a bamboo forest"))!;
    expect(n.line).toMatch(/^Writing the game's own code and missions… step 1 of 1/);
  });
});

import { planWorldFromText } from "@/lib/visual/world";
import { spaceByGdd, spaceScript } from "@/lib/creation/space";
import { instantAnalysis } from "@/lib/creation/instant";
describe("LIVE-BUILD: a designed land keeps its shape", () => {
  it("floating cloud islands stay floating whatever the player's words frame (live they became pink plateaus on the ground)", async () => {
    const g = gddFromVision({ prompt: "moln", vision, framing: "floating" }), s = spaceScript(spaceByGdd(g), 5);
    const p = await planWorldFromText("Ett äventyr bland molnen. Du är Puff, en liten fluffig varelse i en söt värld i solnedgång.", { prompt: "moln", tier: "standard", gameplay: true, script: s, sizeM: 220 } as any, { sink: [], analyze: async () => instantAnalysis(vision), env: { PROMIS_WORLD_SCRIPT: "off" } });
    const f = (p.blueprint.terrain as any).format;
    expect(f.kind).toBe("sky"); expect(f.script.void).toBe(true); expect(f.script.masses.every((m: any) => m.edge <= 4)).toBe(true);
  });
});

import { stillBuilding, phaseLine } from "@/lib/creation/narrate";
import fsx from "node:fs";
describe("LIVE-BUILD: one source of truth for the build's state", () => {
  const j = { message: "katter som rånar en bank", state: "running", steps: [{ id: "s1", cap: "world.fromText", label: "Planning", state: "applied" }, { id: "s2", cap: "world.code", label: "Writing this game's own code", state: "running" }, { id: "s3", cap: "world.models", label: "Making the world's 2 own models", state: "queued" }, { id: "s4", cap: "qa.scene", label: "Test", state: "queued" }] };
  it("is still building while any step works, and says so in one phase line", () => {
    expect(stillBuilding(j as any)).toBe(true);
    expect(phaseLine(j as any)).toBe("Spelbar nu, resten byggs klart: spelets egen kod, 2 modeller kvar");
    expect(stillBuilding({ ...j, state: "done", steps: j.steps.map((s) => ({ ...s, state: "applied" })) } as any)).toBe(false);
  });
  it("the Lab never says complete or ready while a job still works", () => {
    const src = fsx.readFileSync("src/components/lab/Creator.tsx", "utf8");
    expect(src).toMatch(/readiness = \{ \.\.\.readiness0, complete: readiness0\.complete && !building0 \}/);
    expect(src).toContain(": phase ? phase /* LIVE-BUILD");
  });
});
