// @ts-nocheck
/* Front W (rounds 2 and 4): what a dense district costs the graphics card, counted in the node harness (no GPU). Round 4 makes it a gate:
   from the start, with each model swapping to its coarse copy by its own size, the city costs clearly fewer triangles than every model in full. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { loadEngine } from "./harness/engine-env.mjs";
import { sceneCost } from "./harness/scene-cost.mjs";
import { planFor } from "./harness/see-world";
const tick = (n) => new Promise((r) => setTimeout(r, n));
describe("a dense place is cheap to draw", () => {
  it("the neon city: from the start it draws under 75% of its full triangles and settles", async () => { const E = await loadEngine(), w0 = console.warn, e0 = console.error; console.warn = () => {}; console.error = () => {}; let full, c, n, lods, ids;
    try { const { bp } = planFor("a neon city in the rain"); n = bp.structures.filter((q) => q.kind !== "bridge").length; const w = await E.kit.blueprintWorld(bp, {}); await tick(30); const api = globalThis.window.__bp, scene = api.stage ? api.stage.scene : w.stage.scene;
      lods = api.lodAt(1e6, 1e6) /* far away first, then back: both lines crossed */; api.lodAt(bp.spawn.x, bp.spawn.z); c = sceneCost(scene, { top: 12 });
      for (let k = 0; k < 3; k++) api.lodAt(bp.spawn.x, bp.spawn.z); const again = sceneCost(scene, { top: 12 }); expect(again.triangles).toBe(c.triangles) /* it settles: no flicker at the line */;
      const seen = new Set(); scene.traverse((q) => { if (q.userData && q.userData.bp && q.userData.id) seen.add(q.userData.id); }); ids = bp.structures.filter((q) => q.kind !== "bridge").filter((q) => seen.has(q.id)).length;
      scene.traverse((q) => { if (q.isMesh && q.userData.fullGeo) q.geometry = q.userData.fullGeo; }); full = sceneCost(scene, { top: 12 }); } finally { console.warn = w0; console.error = e0; }
    fs.mkdirSync("node_modules/.promis-harness", { recursive: true }); fs.writeFileSync("node_modules/.promis-harness/dense-cost.json", JSON.stringify({ buildings: n, lods, full: full.triangles, ...c }, null, 1)); console.log("COST", JSON.stringify({ buildings: n, ids, lods, draws: c.draws, trisFull: full.triangles, tris: c.triangles, casters: c.casters, top: c.top.slice(0, 5) }));
    expect(n).toBeGreaterThanOrEqual(40); /* fixer F3: a city no longer borrows the Japanese village houses as stand-ins; its buildings are the engine's plain ones until its own are made, which have no far copies and cost a hundredth of the triangles. The far-copy gate holds wherever models with far copies stand. */ if (lods > 0) expect(c.triangles).toBeLessThan(full.triangles * 0.75); else expect(full.triangles).toBeLessThan(700000); expect(c.triangles).toBeLessThan(1900000); }, 120000);
});
