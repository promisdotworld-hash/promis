// @ts-nocheck
/* CORE: the AI creative director's main path, end to end in the director with stand-in models (no paid calls, no key).
   Six very different requests: each is researched, gets its own game design document, and the world and the code are built FROM that
   document. No kit, recipe play, rules game or world-life quest is chosen by keywords, and no template HUD can show.
   The stand-in models answer generically from what they are given (they echo the request and the design back); nothing here encodes
   what a real model should design for a given prompt: that is judged live (scripts/core-live.mjs). */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import fs from "node:fs";
import os from "node:os";
import anime0 from "./fixtures/visual-anime.json";
import { VisualAnalysis } from "@/lib/visual/schema";
import { blueprintOf } from "@/lib/visual/world";
import { fakeGdd } from "./harness/core-fakes";
import { normMode } from "@/lib/creation/modes";

const PROMPTS = [
  ["a cat robbery PvP in a futuristic Altered-Carbon-like city", { framing: "open", camera: "third", move: "walk", players: "pvp" }],
  ["a manga duel on a rooftop at sunset", { framing: "arena", camera: "side", move: "walk", players: "solo" }],
  ["a meme game where everything is deep fried and loud", { framing: "interior", camera: "first", move: "walk", players: "solo" }],
  ["a noodle cart on a walking turtle", { framing: "floating", camera: "chase", move: "drive", players: "solo" }],
  ["a kart race through a candy volcano", { framing: "track", camera: "chase", move: "drive", players: "multi" }],
  ["a haunted house mystery", { framing: "interior", camera: "first", move: "walk", players: "coop" }],
];

const GOOD = `G.state.score = 0; G.hud.text("goal", "Do the thing. E to act.", "tc");
G.every(() => { if (G.input.pressed("KeyE")) { G.state.score++; G.fx.burst(0, 1, 0, "#ff0066", 6); } G.hud.bar("p", Math.min(1, G.state.score / 5), "tl", "Score " + G.state.score); if (G.state.score >= 5) G.win("Done!"); });
G.after(240, () => G.lose("Time is up"));`;

const seen = { research: [], gdd: [], design: [], code: [] };
const prev = {};
beforeAll(() => {
  for (const k of ["CORE_DATA_DIR", "ANTHROPIC_API_KEY", "BLOB_READ_WRITE_TOKEN", "DATABASE_URL", "POSTGRES_URL"]) prev[k] = process.env[k];
  process.env.CORE_DATA_DIR = fs.mkdtempSync(os.tmpdir() + "/promis-core-"); for (const k of ["ANTHROPIC_API_KEY", "BLOB_READ_WRITE_TOKEN", "DATABASE_URL", "POSTGRES_URL"]) delete process.env[k];
  globalThis.__PROMIS_RESEARCH_CALL = async (o) => { seen.research.push(o.user); return { input: { feel: ["the feel of " + o.user.slice(22, 60)], visual: ["its own look"], mechanics: ["its own verbs"], pacing: ["rising"], engaging: ["one more go"], never: [], originals: [], refs: ["a game like it"] }, usage: {}, searches: 1, sources: [] }; };
  globalThis.__PROMIS_GDD_WRITE = async (_s, user) => { seen.gdd.push(user); const i = PROMPTS.findIndex(([w]) => user.includes(w)); const [, o] = PROMPTS[i];
    return fakeGdd(`Design ${i}`, o.framing, { camera: o.camera, move: o.move, players: o.players, world: { ...fakeGdd("x", o.framing).world, spaces: [{ name: `Hall ${i}A`, purpose: "start", look: "bright" }, { name: `Yard ${i}B`, purpose: "middle", look: "busy" }, { name: `Peak ${i}C`, purpose: "end", look: "loud" }] } }); };
  /* the stand-in world designer lays out whatever spaces the design document it is given names */
  globalThis.__PROMIS_DESIGN_WRITE = async (_s, user) => { seen.design.push(user); const names = [...user.matchAll(/Space ([^:]+):/g)].map((m) => m[1]).slice(0, 6);
    const zones = names.map((n, k) => ({ name: n, x: [-60, 0, 60, -60, 0, 60][k], z: [-40, 40, -40, 40, -40, 40][k], r: 20, kind: "area", description: n }));
    return { size: 300, time: "day", weather: "clear", light: "bright", ground: "stone", zones: [...zones, { name: "Edge", x: 80, z: 80, r: 15, kind: "edge", description: "edge" }], paths: zones.slice(1).map((z, k) => ({ from: zones[k].name, to: z.name, width: 6 })),
      buildings: zones.map((z) => ({ name: `${z.name} hall`, zone: z.name, x: z.x + 10, z: z.z + 10, w: 10, d: 10, h: 8, description: `the ${z.name} building` })), dressing: zones.map((z) => ({ zone: z.name, items: [{ name: "crate", description: "a crate", count: 3, size: 1 }] })),
      hero: { name: "Hero", description: "an original hero" }, npcs: [], enemies: [], spawn: { x: 0, z: 0 } }; };
  globalThis.__PROMIS_CODER_WRITE = async (_s, user) => { seen.code.push(user); return { title: "T", design: "d", controls: ["E act"], code: GOOD }; };
});
afterAll(() => { for (const k of ["__PROMIS_RESEARCH_CALL", "__PROMIS_GDD_WRITE", "__PROMIS_DESIGN_WRITE", "__PROMIS_CODER_WRITE"]) delete globalThis[k]; for (const [k, v] of Object.entries(prev)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; } });

describe("CORE: one main path for very different ideas", () => {
  it.each(PROMPTS.map(([w, o], i) => [i, w, o]))("%i %s: researched, designed, built and coded from its own GDD; no template", async (i, words, o) => {
    const { store } = await import("@/lib/store"), D = await import("@/lib/creation/director"), anime = VisualAnalysis.parse(anime0), fetcher = (async () => new Response("no", { status: 404 })) as typeof fetch;
    const env = { PROMIS_PAINT: "0", PROMIS_KIT: "library", PROMIS_CORE: "on", PROMIS_ART: "off" };
    let project = { id: `prj_core${i}${Math.random().toString(36).slice(2, 7)}`, ownerId: "acc_core", name: "World", prompt: words, createdAt: "", updatedAt: "", dna: null, messages: [], versions: [], current: 0, activity: [] };
    await store.saveProject(project); const intent = { mode: "world", subject: words, kind: "environment", size: null, massive: false, where: { kind: "none" }, reason: "" }, ctx = { project, env };
    let j = await D.newJob(words, intent, await D.plan(intent, ctx), ctx); j.state = "running";
    for (let k = 0; k < 12; k++) { j.state = "running"; for (const s of j.steps) if (s.cap === "world.models" || s.cap === "world.paint" || s.cap === "world.art" || s.cap === "qa.scene") s.state = "done"; /* not this test's business */
      project = (await store.getProject(project.id, "acc_core")) ?? project; j = await D.advance(j, project, { env, fetcher, budgetMs: 8000, analyze: async () => anime, tier: "standard" });
      if (j.steps.find((s) => s.cap === "world.code" && ["applied", "skipped"].includes(s.state))) break; }
    const st = (cap) => j.steps.find((s) => s.cap === cap);
    /* the research and the design are their own steps, done before the world */
    expect(st("world.research")?.state).toBe("applied"); expect(st("world.gdd")?.state).toBe("applied");
    expect(st("world.fromText").needs).toContain(st("world.gdd").id);
    expect(j.gdd?.title).toBe(`Design ${i}`); expect(j.core?.fallback).toBeUndefined();
    expect(seen.gdd.some((u) => u.includes(words) && u.includes("RESEARCH NOTES"))).toBe(true);
    /* the world was built from the GDD */
    project = await store.getProject(project.id, "acc_core"); const files = project.versions.find((v) => v.n === project.current).files, bp = blueprintOf(files);
    /* CORE-2: an indoor design is built as the inside of its building by the space step (its spaces are its rooms); open designs go through the world designer */
    if (o.framing === "interior") { expect(bp.mode).toBe("interior"); expect(bp.interior.rooms.map((r) => r.name)).toEqual(expect.arrayContaining([`Hall ${i}A`, `Yard ${i}B`, `Peak ${i}C`])); expect(bp.structures).toEqual([]); }
    else { expect(seen.design.some((u) => u.includes("THE GAME DESIGN DOCUMENT") && u.includes(`Design ${i}`))).toBe(true);
      const names = JSON.stringify(bp.structures ?? []) + JSON.stringify(bp.regions ?? bp.places ?? []); expect(names).toContain(`Hall ${i}A`); }
    const want = normMode({ camera: o.camera, move: o.move }); /* the engine settles pieces that go together (from the side, walking runs along a plane) */ expect(bp.playMode?.camera).toBe(want.camera); expect(bp.playMode?.move).toBe(want.move);
    expect(bp.gdd?.title).toBe(`Design ${i}`);
    /* no keyword choice, no template play: no kit, no recipe first play, no rules game, no world-life quests, no stage block the GDD did not ask for */
    expect(bp.kit).toBeFalsy(); expect(bp.play).toBeFalsy(); expect(bp.brief).toBeFalsy(); if (o.framing === "interior") expect(bp.stage?.by).toBe("space"); else expect(bp.stage).toBeFalsy();
    expect(bp.life?.rules).toBeFalsy(); expect(bp.life?.quests ?? []).toEqual([]);
    expect(j.log.map((l) => l.msg).join("\n")).not.toMatch(/Added what your words ask for|built from the blocks/);
    /* the code was written from the whole GDD and the play code owns the HUD */
    const code = st("world.code"); expect(code?.state, code?.error).toBe("applied");
    expect(seen.code.some((u) => u.includes("THE GAME DESIGN DOCUMENT") && u.includes(`Design ${i}`) && u.includes("First 10 s"))).toBe(true);
    expect(files["assets/js/play.js"]).toBe(GOOD); expect(files["assets/js/game.js"]).toContain("pkRunPlay(kit, WORLD,");
  }, 170000);

  it("with no model reachable the job says so and only then falls back to the templates", async () => {
    const keep = globalThis.__PROMIS_GDD_WRITE; delete globalThis.__PROMIS_GDD_WRITE;
    try {
      const { store } = await import("@/lib/store"), D = await import("@/lib/creation/director"), anime = VisualAnalysis.parse(anime0), fetcher = (async () => new Response("no", { status: 404 })) as typeof fetch;
      const env = { PROMIS_PAINT: "0", PROMIS_KIT: "library", PROMIS_CORE: "on", PROMIS_CODER: "off" }, words = "a quiet meadow";
      let project = { id: `prj_corefb${Math.random().toString(36).slice(2, 7)}`, ownerId: "acc_core", name: "World", prompt: words, createdAt: "", updatedAt: "", dna: null, messages: [], versions: [], current: 0, activity: [] };
      await store.saveProject(project); const intent = { mode: "world", subject: words, kind: "environment", size: null, massive: false, where: { kind: "none" }, reason: "" }, ctx = { project, env };
      let j = await D.newJob(words, intent, await D.plan(intent, ctx), ctx);
      for (let k = 0; k < 6 && st0(j) !== "applied"; k++) { j.state = "running"; for (const s of j.steps) if (s.cap !== "world.research" && s.cap !== "world.gdd" && s.cap !== "world.fromText") s.state = "done"; project = (await store.getProject(project.id, "acc_core")) ?? project; j = await D.advance(j, project, { env, fetcher, budgetMs: 8000, analyze: async () => anime, tier: "standard" }); }
      expect(j.core?.fallback).toBeTruthy(); expect(j.log.map((l) => l.msg).join("\n")).toMatch(/emergency templates/);
    } finally { globalThis.__PROMIS_GDD_WRITE = keep; }
  }, 170000);
});
const st0 = (j) => j.steps.find((s) => s.cap === "world.fromText")?.state;
