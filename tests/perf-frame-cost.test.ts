// @ts-nocheck
/* front PERF: what the live worlds the owner made ask of the graphics card, from the start, at the default setting (balanced). Measured
   on 30 Nov 2026 before the cuts: sci-fi colony 1.73 M triangles, desert canyon 1.13 M, whale village 2.39 M, candy kart 2.41 M, hollow tree
   1.66 M (the meadow's blades and the made houses in full were most of it). The gates hold the cut numbers with a little room. */
import { describe, it, expect } from "vitest";
import { loadEngine, holdReal, advance, now, FakeRenderer } from "./harness/engine-env.mjs";
import { sceneCost } from "./harness/scene-cost.mjs";
import { planFor } from "./harness/see-world";
import { applyKit } from "../src/lib/kits/index";
const CASES = [
  ["a sci-fi mining colony on a red alien planet: chrome domes, glowing pipes and hover bikes, endless red dunes to the horizon under a pale orange sky, no island", 1.48e6],
  ["a desert canyon with a river", 0.9e6],
  ["a village on the back of a giant whale", 1.68e6],
  ["a kart race through a candy kingdom", 1.5e6],
  ["a village inside a giant hollow tree", 1.22e6],
];
async function costOf(s, kit = false) { const w0 = console.warn, e0 = console.error; console.warn = () => {}; console.error = () => {};
  try { globalThis.__pkQ = "balanced"; let bp = planFor(s).bp; if (kit) bp = applyKit(bp, s) || bp; const E = await loadEngine(), w = await E.kit.blueprintWorld(bp, {}), R = FakeRenderer.last; holdReal(true); for (let i = 0; i < 90; i++) { advance(1000 / 60); R.loopFn(now()); }
    const api = globalThis.window.__bp, scene = api && api.stage ? api.stage.scene : w.stage.scene; return sceneCost(scene, { top: 4 }); } finally { console.warn = w0; console.error = e0; } }
describe("the owner's live worlds are cheap enough to draw at the default setting", () => {
  for (const [s, max] of CASES) it(`${s.slice(0, 44)}: under ${(max / 1e6).toFixed(2)} M triangles and 260 draws`, async () => { const c = await costOf(s); expect(c.triangles).toBeLessThan(max); expect(c.draws).toBeLessThan(260); }, 60000);
});
/* each kit's world, measured the same day: 0.6 to 1.3 M triangles, 180 to 307 draws */
const KITS = ["an adventure in a green valley with ruins to explore", "survive the zombie night in a neon city", "a frontier town in the wild west with my horse", "grow magical pumpkins in a sleepy valley village", "defend the crystal from goblins in a canyon", "a 12-player battle royale on a toy island", "a three-lane battle of mages in a jungle temple", "a rainbow obstacle course in the clouds"];
describe("each kit's world stays inside a frame budget", () => { for (const s of KITS) it(`${s.slice(0, 40)}: under 1.5 M triangles and 340 draws`, async () => { const c = await costOf(s, true); expect(c.triangles).toBeLessThan(1.5e6); expect(c.draws).toBeLessThan(340); }, 60000); });
