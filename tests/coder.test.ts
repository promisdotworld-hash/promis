// @ts-nocheck
/* CODER: every game gets its own code. The model is mocked here (no paid calls): the prompt carries the play API and the spec, a written game
   is dry-run and played in the real engine, a broken one is repaired or falls back, and nobody but an admin's test world gets it while flagged. */
import { describe, it, expect } from "vitest";
import { loadEngine } from "./harness/engine-env.mjs";
import { planFor } from "./harness/see-world";
import { tick } from "./harness/torture-walker.mjs";
import { PLAY_API, PLAY_REFERENCE, dryRun, staticFaults } from "@/lib/creation/play-api";
import { CODER_SYSTEM, coderUser, coderRound, writeGameCode, coderOn, withPlayCode, factsOf, CODER_ROUNDS } from "@/lib/creation/coder";

/* a small original game, as the model would write it: gather sparks, beat the wardens, reach 10 */
const GOOD = `
G.state.score = 0; G.state.goal = 10;
G.hud.text("goal", "Gather 10 sparks. Space to jump, F to fire.", "tc");
const h = G.hero.pos();
for (let i = 0; i < 12; i++) { const a = i * 0.52; const s = G.spawn.ball({ x: h.x + Math.cos(a) * 6, z: h.z + Math.sin(a) * 6, r: 0.4, color: "#ffd24a", glow: true, tag: "spark" }); }
G.enemy({ x: h.x + 9, z: h.z, hp: 20, brain: "patrol", damage: 5, onDie: () => { G.state.score += 2; G.sound.play("coin"); } });
G.every((dt) => {
  for (const s of G.things("spark")) { s.spin(dt * 2); if (G.near(s, G.hero, 1.4)) { s.remove(); G.state.score++; G.fx.burst(s.x, s.y, s.z, "#ffd24a", 12); G.sound.play("pickup"); } }
  if (G.input.pressed("KeyF")) G.shoot({ damage: 10 });
  G.hud.bar("prog", G.state.score / G.state.goal, "tl", "Sparks " + G.state.score + "/" + G.state.goal);
  if (G.state.score >= G.state.goal) G.win("All sparks gathered!");
});
G.after(240, () => G.lose("Time is up"));
`;
const THROWS = GOOD.replace("G.every((dt) => {", "G.every((dt) => { null.boom;");
const NO_HUD = `G.every(() => {}); if (false) G.win();`;
const LOOP = `G.every(() => { let i = 0; for (;;) { i++; } }); G.hud.text("a","b"); G.win();`;

describe("CODER: the play API", () => {
  it("the engine's G has exactly the names of PLAY_API", async () => {
    const E = await loadEngine(), w = await E.kit.blueprintWorld(planFor("a quiet meadow with a few trees").bp, {}); await tick(4);
    const G = globalThis.pkPlayApi(E.kit, w, { loop: false }), miss = [];
    for (const [ns, names] of Object.entries(PLAY_API)) { const o = ns ? G[ns] : G; for (const n of names) if (!(n in o)) miss.push(ns ? `${ns}.${n}` : n); }
    expect(miss).toEqual([]);
    for (const ns of Object.keys(PLAY_API).filter(Boolean)) { const extra = Object.keys(G[ns]).filter((k) => !PLAY_API[ns].includes(k)); expect(extra, ns).toEqual([]); }
  }, 120000);

  it("a written game plays in the real engine: HUD, things, an enemy shot, no errors", async () => {
    const E = await loadEngine(), w = await E.kit.blueprintWorld(planFor("a quiet meadow with a few trees").bp, {}); await tick(4);
    globalThis.__pkPlayErrors = [];
    const r = await globalThis.pkRunPlay(E.kit, w, GOOD); expect(r.ok).toBe(true);
    const G = r.G, h = G.hero.pos(); expect(G.things("spark").length).toBe(12); expect(G.enemies().length).toBe(1);
    const foe = G.enemies()[0]; foe.move(h.x + Math.sin(G.hero.yaw) * 4, null, h.z + Math.cos(G.hero.yaw) * 4); foe.brain = "still"; const hp0 = foe.hp;
    G.shoot({ damage: 10 }); await tick(60);
    expect(foe.hp).toBeLessThan(hp0);
    await tick(240);
    expect(globalThis.__pkPlayErrors).toEqual([]);
    expect(w.ctl.body.y).toBeGreaterThan(G.ground(w.ctl.body.x, w.ctl.body.z) - 1); /* the hero stands on the land */
  }, 150000);

  it("a game that throws in its loop is reported and switched off, never the world", async () => {
    const E = await loadEngine(), w = await E.kit.blueprintWorld(planFor("a quiet meadow with a few trees").bp, {}); await tick(4);
    globalThis.__pkPlayErrors = [];
    const r = await globalThis.pkRunPlay(E.kit, w, THROWS); expect(r.ok).toBe(true); await tick(40);
    expect(globalThis.__pkPlayErrors.some((e) => e.kind === "runtime")).toBe(true);
    expect(globalThis.__pkPlayErrors.some((e) => e.kind === "disabled")).toBe(true);
    const bad = await globalThis.pkRunPlay(E.kit, w, "G.hud.text('a', ;"); expect(bad.ok).toBe(false); /* a syntax fault: the world still stands */
    await tick(10); expect(w.ctl.body).toBeTruthy();
  }, 150000);
});

describe("CODER: the dry run", () => {
  it("passes a good game and says what it saw", async () => { const d = await dryRun(GOOD); expect(d.faults).toEqual([]); expect(d.ok).toBe(true); expect(d.stats.hud).toBeGreaterThan(0); expect(d.stats.spawned).toBeGreaterThan(10); });
  it("catches a runtime error, no HUD, no end, and a frame that never ends", async () => {
    expect((await dryRun(THROWS)).faults.some((f) => /runtime/.test(f))).toBe(true);
    const n = await dryRun(NO_HUD); expect(n.faults.some((f) => /no HUD/.test(f))).toBe(true);
    expect((await dryRun(`G.hud.text("a","b"); G.every(() => {});`)).faults.some((f) => /no way to end/.test(f))).toBe(true);
    expect((await dryRun(LOOP)).faults.some((f) => /longer than 250 ms/.test(f))).toBe(true);
  }, 30000);
  it("refuses what a game may never do", () => { for (const c of ["fetch('/x')", "eval('1')", "parent.postMessage(1)", "while (true) {}", "import('x')", "document.cookie = 1"]) expect(staticFaults(c).length, c).toBeGreaterThan(0); });
});

describe("CODER: writing and repair (mocked model)", () => {
  const brief = { words: "a cat thief sneaks through a neon bank vault at night", genre: "stealth heist", camera: "third", verbs: ["sneak", "hack", "dash"], place: "a neon bank", feel: ["tense alarms"], never: ["Some Studio Name"] };
  const facts = factsOf(planFor("a neon city bank at night").bp);
  it("the prompt carries the play API, the spec, the never-list and the world's places", () => {
    expect(CODER_SYSTEM).toContain(PLAY_REFERENCE.slice(0, 80)); expect(CODER_SYSTEM).toMatch(/Never a template/);
    const u = coderUser(brief, facts); for (const s of ["cat thief", "stealth heist", "sneak", "Some Studio Name", "tense alarms"]) expect(u).toContain(s); expect(u).toMatch(/hero starts at/);
  });
  it("a broken first writing is repaired in the next round", async () => {
    let n = 0, seen = ""; const write = async (sys, user) => { n++; seen = user; return { title: "Velvet Paws", design: "sneak", controls: ["WASD move"], code: n === 1 ? THROWS : GOOD }; };
    const s = await writeGameCode(brief, facts, { sink: [], write }); expect(s.ok).toBe(true); expect(s.round).toBe(2); expect(seen).toMatch(/failed:/); expect(s.code).toBe(GOOD);
  });
  it("a game that never plays clean falls back after the last round, never shipped", async () => {
    const write = async () => ({ title: "x", design: "x", controls: [], code: THROWS }); const s = await writeGameCode(brief, facts, { sink: [], write });
    expect(s.ok).toBe(false); expect(s.done).toBe(true); expect(s.round).toBe(CODER_ROUNDS + 1);
  });
  it("one round per call: state carries over", async () => { const write = async () => ({ title: "x", design: "x", controls: [], code: THROWS }); const a = await coderRound(null, brief, facts, { sink: [], write }); expect(a.done).toBe(false); const b = await coderRound(a, brief, facts, { sink: [], write: async () => ({ title: "x", design: "x", controls: [], code: GOOD }) }); expect(b.ok).toBe(true); expect(b.done).toBe(true); });
});

describe("CODER: who gets it, and where it goes", () => {
  it("off by default, on for an admin's test world, switchable by PROMIS_CODER", () => {
    expect(coderOn({ env: {}, testTier: false })).toBe(false);
    expect(coderOn({ env: {}, testTier: true })).toBe(true);
    expect(coderOn({ env: { PROMIS_CODER: "off" }, testTier: true })).toBe(false);
    expect(coderOn({ env: { PROMIS_CODER: "on" }, testTier: false })).toBe(true);
    expect(coderOn({ env: { PROMIS_ADMIN_EMAILS: "boss@x.y" }, testTier: true, account: { email: "someone@else.z" } })).toBe(false);
  });
  it("game.js runs the code after the world, inline and safe, and is rewritten in place", () => {
    const g0 = `// W\nimport { kit } from "./promis-game.js";\nconst BLUEPRINT = {"a":1};\nawait kit.blueprintWorld(BLUEPRINT);\n`;
    const g1 = withPlayCode(g0, GOOD + "\n// */ </script>"); expect(g1).toContain("const WORLD = await kit.blueprintWorld(BLUEPRINT);"); expect(g1).toContain("pkRunPlay(kit, WORLD,"); expect(g1).not.toMatch(/<\/script/i);
    expect(g1.split("*/").length).toBe(g0.split("*/").length + 2); /* only the block's own two comment ends */
    const g2 = withPlayCode(g1, "G.win();"); expect(g2.match(/\/\* PROMIS_PLAY \*\//g).length).toBe(1); expect(g2).toContain('"G.win();"');
    expect(withPlayCode("export default 1;", GOOD)).toBe("export default 1;");
  });
});

/* the director's flow: a new world from words, then its own code written, dry-run and saved into game.js (stand-in model, no key) */
import fs from "node:fs";
import os from "node:os";
import anime0 from "./fixtures/visual-anime.json";
import { VisualAnalysis } from "@/lib/visual/schema";
import { blueprintOf } from "@/lib/visual/world";
describe("CODER: in the director", () => {
  it("a world with PROMIS_CODER gets a world.code step that saves play.js and runs it from game.js; without it, nothing changes", async () => {
    const prev = { dir: process.env.CORE_DATA_DIR, key: process.env.ANTHROPIC_API_KEY, blob: process.env.BLOB_READ_WRITE_TOKEN, db: process.env.DATABASE_URL, pg: process.env.POSTGRES_URL };
    process.env.CORE_DATA_DIR = fs.mkdtempSync(os.tmpdir() + "/promis-coder-"); for (const k of ["ANTHROPIC_API_KEY", "BLOB_READ_WRITE_TOKEN", "DATABASE_URL", "POSTGRES_URL"]) delete process.env[k];
    let n = 0; globalThis.__PROMIS_CODER_WRITE = async () => { n++; return { title: "Spark Run", design: "gather sparks", controls: ["F fire"], code: n === 1 ? THROWS : GOOD }; };
    try {
      const { store } = await import("@/lib/store"), D = await import("@/lib/creation/director"), anime = VisualAnalysis.parse(anime0), fetcher = (async () => new Response("no", { status: 404 })) as typeof fetch;
      for (const coder of ["on", "off"]) {
        const env = { PROMIS_PAINT: "0", PROMIS_KIT: "library", PROMIS_CODER: coder }, words = "a quiet meadow where sparks drift between the trees";
        let project = { id: `prj_c${coder}${Math.random().toString(36).slice(2, 8)}`, ownerId: "acc_c1", name: "World", prompt: "", createdAt: "", updatedAt: "", dna: null, messages: [], versions: [], current: 0, activity: [] };
        await store.saveProject(project); const intent = { mode: "world", subject: words, kind: "environment", size: null, massive: false, where: { kind: "none" }, reason: "" }, ctx = { project, env };
        let j = await D.newJob(words, intent, await D.plan(intent, ctx), ctx); j.state = "running";
        j = await D.advance(j, project, { env, fetcher, budgetMs: 8000, analyze: async () => anime, tier: "standard" });
        const code = j.steps.find((s) => s.cap === "world.code");
        if (coder === "off") { expect(code).toBeUndefined(); continue; }
        expect(code).toBeTruthy();
        for (const s of j.steps) if (s.cap === "world.models" || s.cap === "world.paint") s.state = "done"; /* the models are not this test's business */
        for (let k = 0; k < 8 && code.state !== "applied" && code.state !== "skipped"; k++) { j.state = "running"; project = (await store.getProject(project.id, "acc_c1")); j = await D.advance(j, project, { env, fetcher, budgetMs: 8000 }); }
        const c2 = j.steps.find((s) => s.cap === "world.code"); expect(c2.state, c2.error).toBe("applied"); expect(c2.output.coder.round).toBe(2);
        project = await store.getProject(project.id, "acc_c1"); const files = project.versions.find((v) => v.n === project.current).files;
        expect(files["assets/js/play.js"]).toBe(GOOD); expect(files["assets/js/game.js"]).toContain("pkRunPlay(kit, WORLD,"); expect(blueprintOf(files)).toBeTruthy();
      }
    } finally { delete globalThis.__PROMIS_CODER_WRITE; for (const [k, v] of [["CORE_DATA_DIR", prev.dir], ["ANTHROPIC_API_KEY", prev.key], ["BLOB_READ_WRITE_TOKEN", prev.blob], ["DATABASE_URL", prev.db], ["POSTGRES_URL", prev.pg]]) { if (v === undefined) delete process.env[k]; else process.env[k] = v; } }
  }, 170000);
});
