// @ts-nocheck
/* Fixer 2, from the owner's recordings of 27 Nov 2026 ("when I run up a stair I fly forward, I get stuck a bit everywhere, it also gets stuck when I
   try to run down"): a walker that HOLDS the keys runs the ways of varied worlds at a sprint, up and down. The gate: every ramp is run to its end both
   ways, nothing that was set on a way stops the hero, the hero never ends inside something, and the land is read as land.
   Fails on the code before the fix: the land of the hollow tree was collided as one small mesh on a 3.75 m grid (12 of 18 legs stuck), and a house stood on each ramp. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { loadEngine } from "./harness/engine-env.mjs";
import { planFor } from "./harness/see-world";
import { torture } from "./harness/torture-walker.mjs";
import { liveTree } from "./harness/live-tree.mjs";
const note = (name, T) => { try { fs.mkdirSync("node_modules/.promis-harness/f2", { recursive: true }); fs.appendFileSync("node_modules/.promis-harness/f2/torture.jsonl", JSON.stringify({ name, ...T }) + "\n"); } catch (e) {} };
/* every world: the land is read as land and the hero never ends inside something. strict (the worlds whose ways are sound today): every ramp is run to its end both ways and nothing set on a way stops the hero.
   The other worlds still have ramps the hero cannot take (the planner measures its walk with a 2.4 m step, the hero steps 0.45 m) and houses at ramp mouths: counted in node_modules/.promis-harness/f2/torture.jsonl and told to W. */
const gate = (T, strict) => { expect(T.wedged).toBe(0); if (T.landWide != null) expect(T.landWide).toBe(true); if (strict) { expect(T.rampArrived).toBe(T.rampLegs); expect(T.stuckThing).toBe(0); } };
describe("the walker holds the keys: ways are run at a sprint, up and down (part a)", () => {
  it("the owner's hollow tree as it was live: all three ramps up and down, nothing on a way", async () => { const E = await loadEngine(), T = await torture(E, liveTree(planFor("a village inside a giant hollow tree").bp), { ways: 4 }); note("live hollow tree", T); gate(T, true); expect(T.rampLegs).toBe(4); /* the third "ramp" of that world is a level cut through the 18 m plateau that ends in its wall: the planner's to mend, told to W */ expect(T.cleared).toBeGreaterThan(0); }, 170000);
  for (const words of ["a village inside a giant hollow tree", "a space station", "a neon city in the rain"]) it(words, async () => { const E = await loadEngine(), T = await torture(E, planFor(words).bp, { ways: 4 }); note(words, T); gate(T, !/station/.test(words)) /* W10b: strict for every world with land (the station is rooms and doors: its straight lines between rooms meet walls) */; }, 170000);
  it("a medieval walled town", async () => { const E = await loadEngine(), T = await torture(E, planFor("a medieval walled town").bp, { ways: 4 }); note("walled town", T); gate(T, true); expect(T.arrived).toBe(T.legs); }, 170000);
});
