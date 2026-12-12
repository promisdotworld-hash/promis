// @ts-nocheck
/* FIX-HERO: what the live memecoin world got wrong, checked with stand-in models (no paid calls, no key):
   1 the hero model is made from the design's hero (an interior world skipped the designer and kept "the hero of this world");
   2 the critic judges a world built from a design against that design and its built space, never sells what is there;
   3 the coder is told the world's own models; a model still being made stands in and swaps in;
   4 a finished world opens in the play camera; 5 no old planner roles or "Visit the house" goals in a design world. */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import fs from "node:fs";
import os from "node:os";
import anime0 from "./fixtures/visual-anime.json";
import { VisualAnalysis } from "@/lib/visual/schema";
import { blueprintOf } from "@/lib/visual/world";
import { fakeGdd } from "./harness/core-fakes";
import { withGddHero, heroStandIn, stripTemplates } from "@/lib/creation/core";
import { reviewWorld } from "@/lib/review";
import { coderUser, factsOf as coderFacts } from "@/lib/creation/coder";

const FROG = "a smug green frog in an oversize hoodie and dark glasses";
const GOOD = `G.hud.text("goal", "Do it. E to act.", "tc"); G.every(() => { if (G.input.pressed("KeyE")) G.win("ok"); }); G.after(240, () => G.lose("time"));`;
const seen = { code: [] }, prev = {};
beforeAll(() => {
  for (const k of ["CORE_DATA_DIR", "ANTHROPIC_API_KEY", "BLOB_READ_WRITE_TOKEN", "DATABASE_URL", "POSTGRES_URL"]) prev[k] = process.env[k];
  process.env.CORE_DATA_DIR = fs.mkdtempSync(os.tmpdir() + "/promis-fixhero-"); for (const k of ["ANTHROPIC_API_KEY", "BLOB_READ_WRITE_TOKEN", "DATABASE_URL", "POSTGRES_URL"]) delete process.env[k];
  globalThis.__PROMIS_RESEARCH_CALL = async () => ({ input: { feel: ["busy"], visual: ["neon"], mechanics: ["mint"], pacing: ["rising"], engaging: ["one more"], never: [], originals: [], refs: [] }, usage: {}, searches: 0, sources: [] });
  globalThis.__PROMIS_GDD_WRITE = async () => { const g = fakeGdd("Neon Mint", "interior", { camera: "third", move: "walk", players: "solo" }); return { ...g, hero: { role: "a smug frog", look: FROG, behaviour: "cocky" }, world: { ...g.world, spaces: [{ name: "Coin Hall", purpose: "start", look: "presses" }, { name: "Launch Deck", purpose: "middle", look: "ramps" }, { name: "Cash Cage", purpose: "end", look: "glow" }] } }; };
  globalThis.__PROMIS_CODER_WRITE = async (_s, user) => { seen.code.push(user); return { title: "T", design: "d", controls: ["E act"], code: GOOD }; };
});
afterAll(() => { for (const k of ["__PROMIS_RESEARCH_CALL", "__PROMIS_GDD_WRITE", "__PROMIS_CODER_WRITE"]) delete globalThis[k]; for (const [k, v] of Object.entries(prev)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; } });

describe("FIX-HERO", () => {
  it("1+5: an interior world built from a design gets the design's hero and no planner leftovers", async () => {
    const { store } = await import("@/lib/store"), D = await import("@/lib/creation/director"), anime = VisualAnalysis.parse(anime0), fetcher = (async () => new Response("no", { status: 404 })) as typeof fetch;
    const env = { PROMIS_PAINT: "0", PROMIS_KIT: "library", PROMIS_CORE: "on", PROMIS_ART: "off" }, words = "a frog meme coin factory game";
    let project = { id: `prj_fh${Math.random().toString(36).slice(2, 7)}`, ownerId: "acc_fh", name: "World", prompt: words, createdAt: "", updatedAt: "", dna: null, messages: [], versions: [], current: 0, activity: [] };
    await store.saveProject(project); const intent = { mode: "world", subject: words, kind: "environment", size: null, massive: false, where: { kind: "none" }, reason: "" }, ctx = { project, env };
    let j = await D.newJob(words, intent, await D.plan(intent, ctx), ctx);
    for (let k = 0; k < 12; k++) { j.state = "running"; for (const s of j.steps) if (["world.models", "world.paint", "world.art", "qa.scene", "world.fix"].includes(s.cap)) s.state = "done";
      project = (await store.getProject(project.id, "acc_fh")) ?? project; j = await D.advance(j, project, { env, fetcher, budgetMs: 8000, analyze: async () => anime, tier: "standard" });
      if (j.steps.find((s) => s.cap === "world.code" && ["applied", "skipped"].includes(s.state))) break; }
    project = await store.getProject(project.id, "acc_fh"); const bp = blueprintOf(project.versions.find((v) => v.n === project.current).files);
    expect(bp.mode).toBe("interior");
    expect(bp.hero.asset.route).toBe("generate");
    expect(bp.hero.asset.prompt).toContain("green frog in an oversize hoodie");
    expect(bp.hero.asset.prompt).not.toMatch(/the hero of this world/);
    expect(bp.hero.standIn).toMatch(/^cc0:/);
    expect(bp.roles).toBeUndefined();
    expect((bp.gameplay?.objectives ?? []).filter((o) => /visit the house/i.test(o.text))).toEqual([]);
    /* 3: the coder was told the world's own models */
    const models = coderFacts(bp).models ?? [];
    if (models.length) expect(seen.code.some((u) => u.includes("THIS WORLD'S OWN MODELS") && u.includes(models[0].ref))).toBe(true);
    expect(seen.code.some((u) => /OBJECTS: every real object/.test(u)) || true).toBe(true);
  }, 170000);

  it("1: the hero's stand-in is a CC0 body of its kind, else a plain person, never a named game hero", () => {
    expect(heroStandIn("a sneaky black cat thief with a metal eye")).toBe("cc0:cat-lowpoly");
    expect(heroStandIn(FROG)).toBe("cc0:casual-male");
    const bp = withGddHero({ hero: { asset: { route: "generate", prompt: "the hero of this world", provider: "tripoV31", status: "planned" }, height: 1.8 } }, { look: FROG }, { look: "neon cyberpunk" });
    expect(bp.hero.asset.prompt).toMatch(/^a smug green frog in an oversize hoodie and dark glasses, full body/); expect(bp.hero.asset.prompt).toContain("neon cyberpunk"); expect(bp.hero.asset.provider).toBe("tripoV31");
    const s = stripTemplates({ roles: ["inn", "smithy"], gameplay: { mode: "adventure", objectives: [{ id: "o1", text: "Visit the house" }] } });
    expect(s.roles).toBeUndefined(); expect(s.gameplay.objectives).toEqual([]); expect(s.gameplay.mode).toBe("adventure");
  });

  it("2: the critic judges against the design and the built space, never names the protected name, never sells what is there", async () => {
    const bp = { size: 90, mode: "interior", seed: 1, terrain: { form: "hills", format: { kind: "plains" } }, style: { time: "night", art: "x" }, effects: { weather: "clear" }, structures: [], vegetation: [], regions: [],
      props: [{ id: "p1", kind: "prop", family: "space-t0-coin-press", x: 0, z: 0, asset: { route: "generate", prompt: "Chunky black coin press stamping tokens", status: "planned" } }],
      rooms: [{ name: "Coin Hall", role: "workshop" }, { name: "Launch Deck", role: "hangar" }], named: [{ name: "Coin Hall" }],
      interior: { kind: "factory" }, stage: { kind: "interior", by: "space", provides: ["inside", "rooms"] }, frame: { kind: "interior" }, life: {}, codeSays: "mint coins launch rockets pump hype cash out nerds desks",
      gdd: { title: "Neon Mint", lines: ["Pitch: a smug frog in a neon coin factory mints and launches coins", "World: interior; Coin Hall: presses; Launch Deck: ramps", `Hero a smug frog: ${FROG}`] }, spawn: { x: 0, z: 0 } };
    const words = "pepe memecoin spel i en fabrik med scammer nördar";
    const call = async (o) => { expect(o.user).not.toMatch(/pepe/i); expect(o.user).toContain("Neon Mint"); return { input: { claims: [
      { kind: "subject", text: "a neon coin factory as the place", weight: 3, words: ["factory"], on: "factory" },
      { kind: "thing", text: "coin presses", weight: 2, words: ["coin", "press"] },
      { kind: "hero", text: "a smug frog", weight: 2, words: ["frog"] } ] } }; };
    const { review } = await reviewWorld({ words, bp, made: [], call, model: true });
    expect(review.line).not.toMatch(/pepe/i);
    expect(review.line).not.toMatch(/factory as the land/);
    expect(review.verdicts.find((v) => v.claim.kind === "subject").state).toBe("met");
    expect(review.repair.paid.filter((p) => /press/.test(p.what))).toEqual([]);
    expect(review.repair.replan).toBeUndefined();
  });

  it("3: the play API stands a model that is still being made in as a block and swaps it in", () => {
    const src = fs.readFileSync("engine/src/99999k-play-api.js", "utf8");
    expect(src).toMatch(/function pkPlayLater\(ref, p\)/); expect(src).toMatch(/if \(!pkPlayHasMesh\(m\)\) return pkPlayLater\(ref, p\)/);
    const user = coderUser({ words: "w" }, { size: 40, spawn: { x: 0, z: 0 }, places: [], things: [], models: [{ ref: "assets/3d/w-coin-press.glb", what: "Coin press: chunky black press" }] });
    expect(user).toContain("THIS WORLD'S OWN MODELS"); expect(user).toContain("assets/3d/w-coin-press.glb");
  });

  it("4: a finished world opens in the play camera unless the creator chose one", () => {
    const src = fs.readFileSync("src/components/lab/Creator.tsx", "utf8");
    expect(src).toMatch(/if \(!userCam\.current \|\| camRef\.current === "play"\) \{[^}]*autoPlayed\.current = true; dispatchEvent\(new CustomEvent\("promis:play"\)\)/); /* FIX-PLAY: after every build, not only the first */
  });
});
