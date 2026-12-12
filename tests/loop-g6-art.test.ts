// @ts-nocheck: the page is a stand-in (tests/harness/engine-env.mjs); the engine is the real bundle
/* Loop round 6, front G: a model made late reaches the thing of the game it was made for, end to end. The director writes the game and says
   which of its things want a model (what is carried, the broken machine); those are among the world's models to make, one for all things of
   one kind; the files they get are the refs the Lab sends the world when they are made (promis-models-ready); and the running world's things
   put the model on where they stand, the game going on untouched. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { lockFrom } from "@/lib/visual/style-lock";
import { blueprintFrom } from "@/lib/visual/blueprint";
import { VisualAnalysis } from "@/lib/visual/schema";
import { generationsOf, assignRefs } from "@/lib/visual/world";
import { withFirstShape, withThingArt } from "@/lib/creation/director";
import { loadEngine, advance, now, FakeRenderer } from "./harness/engine-env.mjs";

const plan = (prompt) => { const a = JSON.parse(fs.readFileSync("tests/fixtures/visual-anime.json", "utf8")); Object.assign(a.environment, { terrain: "valley", water: "lake" }); const v = VisualAnalysis.parse(a), lock = lockFrom(v, { prompt }); return blueprintFrom(v, lock, { prompt, tier: "standard", gameplay: true }); };
const flush = () => new Promise((r) => setTimeout(r, 0));
const WORDS = "a quiet village in a green valley: repair the broken windmill";

describe("a model made for a thing of the game", () => {
  it("the director asks for it, it is among the world's models to make, and its file is what the Lab tells the world", () => {
    const bp = withFirstShape(plan(WORDS), WORDS), things = bp.life.rules.script.things, parts = things.filter((t) => t.tag === "part"), mill = things.find((t) => t.id === "engine");
    expect(parts.length).toBe(5); for (const t of parts) expect(t.asset, "what is carried asks for a model").toMatchObject({ route: "generate" }); expect(mill.asset.prompt).toBe("broken windmill"); expect(things.find((t) => t.id === "wayon").asset, "a door keeps the engine's art").toBeFalsy();
    const gens = generationsOf(bp).filter((g) => g.id.startsWith("w-thing-")); expect(gens.length, "one model for the five parts, one for the windmill").toBe(2); expect(gens.find((g) => g.prompt === parts[0].asset.prompt).uses.length).toBe(5); for (const g of gens) expect(g.kind3d).toBe("prop");
    assignRefs(bp); for (const t of parts) expect(t.asset.ref).toMatch(/^assets\/3d\/w-thing-[a-z0-9-]+\.glb$/); expect(new Set(parts.map((t) => t.asset.ref)).size).toBe(1); expect(mill.asset.ref).not.toBe(parts[0].asset.ref);
    /* what the director puts in the step's output when the models are made (director.ts world.models: refs) is exactly these files */ const refs = gens.map((g) => `assets/3d/${g.id}.glb`); expect(refs).toContain(mill.asset.ref); expect(refs).toContain(parts[0].asset.ref);
    /* said twice, asked once; a thing that says nothing asks nothing */ const again = withThingArt(bp); expect(generationsOf(again).filter((g) => g.id.startsWith("w-thing-")).length).toBe(2); });
  it("in the running world the things stand as the engine's shapes, and wear the model when the Lab says it is made; the game goes on", async () => {
    const warn = console.warn; console.warn = () => {};
    try { const E = await loadEngine(), fetch0 = globalThis.fetch; let ready = false, asked = 0; const bytes = fs.readFileSync("public/games/casino/world/palm.glb");
      const bp = withFirstShape(plan(WORDS), WORDS); /* the files as assignRefs gives them, for the game's things only: the rest of this test world keeps its stand-ins */ for (const gen of generationsOf(bp).filter((q) => q.id.startsWith("w-thing-"))) for (const a of gen.uses) a.ref = `https://promis.world/api/models/g6/${gen.id}.glb`; /* the test page serves files by full address; in the product the same file is named assets/3d/<id>.glb on both sides (the test above) */ const things = bp.life.rules.script.things, partRef = things.find((t) => t.tag === "part").asset.ref, millRef = things.find((t) => t.id === "engine").asset.ref, refs = generationsOf(bp).filter((g) => g.id.startsWith("w-thing-")).map((g) => `https://promis.world/api/models/g6/${g.id}.glb`);
      globalThis.fetch = async (u) => { const s = String(u && u.url ? u.url : u); if (s.includes("w-thing-")) { asked++; if (!ready) throw new Error("not made yet"); return new Response(bytes, { status: 200 }); } return fetch0(u); };
      const w = await E.kit.blueprintWorld(bp, {}), R = FakeRenderer.last, tick = async (n) => { for (let i = 0; i < n; i++) { advance(50); R.loopFn(now()); if (i % 10 === 9) await flush(); } };
      await tick(20); const g = w.life.game, parts = g.entities().filter((e) => e.kind === "pickup" && e.def.tag === "part"), mill = g.entities().find((e) => e.id === "engine"); expect(parts.length).toBe(5); expect(mill).toBeTruthy();
      for (let i = 0; i < 150 && [...parts, mill].some((e) => e.dressing); i++) await new Promise((r) => setTimeout(r, 100)); for (const e of [...parts, mill]) expect(e.model, "the engine's own shape stands first").toBeFalsy(); expect(asked, "the world did ask for the files").toBeGreaterThan(0);
      /* one part is picked up before the models come: the count must stay */ const p0 = parts[0]; w.ctl.place(p0.x, w.land.heightAt(p0.x, p0.z) + 0.6, p0.z, 0); await tick(6); expect(g.state.parts).toBe(1);
      ready = true; globalThis.dispatchEvent({ type: "message", data: { type: "promis-models-ready", refs } }); const left = () => g.entities().filter((e) => e.kind === "pickup" && e.def.tag === "part" && e.alive !== false); for (let i = 0; i < 200 && !(mill.model && left().every((e) => e.model)); i++) { await tick(2); await flush(); }
      expect(mill.model, "the windmill wears its model").toBe(millRef); for (const e of left()) expect(e.model, "each part still lying there wears the model").toBe(partRef); expect(left().length).toBe(4); expect(g.state.parts, "the game's count is untouched").toBe(1); expect(g.over).toBeFalsy(); globalThis.fetch = fetch0;
    } finally { console.warn = warn; for (const k in globalThis.__pkListeners) globalThis.__pkListeners[k].length = 0; } }, 120000);
});

import { planFor } from "./harness/see-world";
import { kitByRules, applyKit, NAMED_MARKS } from "@/lib/assets/kit";
import { STAND_FIGURES } from "@/lib/assets/cast";
describe("what the place is known by looks like itself", () => {
  it("the foes a first game names are played by a figure of their sort, not by whoever the cast holds", () => {
    const tplOf = (words) => withFirstShape(plan(words), words).life.rules.script.templates.find((t) => t.kind === "foe"), refOf = (id) => STAND_FIGURES.find((f) => f.id === id).ref;
    const wolf = tplOf("a medieval walled town: light the beacons"), slime = tplOf("a haunted swamp: light the beacons"), drone = tplOf("a space station: light the beacons");
    for (const t of [wolf, slime, drone]) { expect(t.asset, t.name).toMatchObject({ route: "library", status: "ready" }); expect(STAND_FIGURES.map((f) => f.ref)).toContain(t.asset.ref); expect(t.asset.want).toBe(t.name); }
    expect(new Set([wolf.asset.ref, slime.asset.ref, drone.asset.ref]).size, "different sorts, different figures").toBeGreaterThanOrEqual(2);
    if (/drone/i.test(drone.name)) expect(drone.asset.ref).toBe(refOf("golem")); if (/slime/i.test(slime.name)) expect(slime.asset.ref).toBe(refOf("minion-red")); if (/wolf/i.test(wolf.name)) expect(wolf.asset.ref).toBe(refOf("boar")); });
  it("the land's named marks ask a model of their own by name: the three nearest the start, the rest keep the engine's form", () => {
    const words = "a pirate cove with a lighthouse", { bp } = planFor(words), lm0 = bp.structures.filter((s) => /^lm-/.test(s.id)); expect(lm0.length, "the land has named marks").toBeGreaterThan(0); for (const s of lm0) expect(s.asset.route).toBe("procedural");
    const names = lm0.map((s) => String(s.note)); applyKit(bp, kitByRules(words, "weathered wood and rope"), {}); const lm = bp.structures.filter((s) => /^lm-/.test(s.id)), made = lm.filter((s) => s.asset.route === "generate" && /the landmark of the place/.test(s.asset.prompt)), others = lm.filter((s) => !made.includes(s)); /* a mark the kit already gave one of its building types keeps that */
    expect(made.length).toBeGreaterThan(0); expect(made.length).toBeLessThanOrEqual(NAMED_MARKS); expect(made.length + others.length).toBe(lm0.length); if (lm0.length > NAMED_MARKS) expect(others.some((s) => s.asset.route === "procedural" || !/the landmark of the place/.test(s.asset.prompt || ""))).toBe(true); for (const s of made) { const name = String(s.note).replace(/^the\s+/i, ""); expect(s.asset.prompt).toContain(name); expect(s.asset.prompt).toMatch(/^a single /); expect(s.asset.prompt).not.toMatch(/\u2014/); } void names;
    const gens = generationsOf(bp).filter((g) => made.some((s) => s.asset.prompt === g.prompt)); expect(gens.length).toBe(made.length); for (const g of gens) expect(g.kind3d).toBe("building"); });
});
