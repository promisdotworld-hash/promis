// @ts-nocheck
/* front PERF: the quality setting. Light draws clearly less than balanced, balanced clearly less than lush (the meadow and the made houses'
   copies), the Lab's message sets it, "auto" starts balanced, and the game loop makes next to no garbage per frame (GC pauses are stutter). */
import { describe, it, expect } from "vitest";
import inspector from "node:inspector";
import { loadEngine, holdReal, advance, now, FakeRenderer } from "./harness/engine-env.mjs";
import { sceneCost } from "./harness/scene-cost.mjs";
import { planFor } from "./harness/see-world";
const S = "a village on the back of a giant whale";
const post = (ss, m, p = {}) => new Promise((res, rej) => ss.post(m, p, (e, r) => (e ? rej(e) : res(r))));
async function world() { const bp = planFor(S).bp, E = await loadEngine(), w = await E.kit.blueprintWorld(bp, {}), R = FakeRenderer.last; const api = globalThis.window.__bp, st = api && api.stage ? api.stage : w.stage; return { w, R, st, scene: st.scene }; }
const run = (R, n) => { holdReal(true); for (let i = 0; i < n; i++) { advance(1000 / 60); R.loopFn(now()); } };
describe("quality: auto, high, low", () => {
  it("light < balanced < lush in triangles, and the Lab's message sets the level", async () => { const w0 = console.warn, e0 = console.error; console.warn = () => {}; console.error = () => {};
    try { globalThis.__pkQ = "balanced"; const { R, st, scene } = await world(); const at = {};
      for (const [msg, lvl] of [["high", "lush"], ["auto", "balanced"], ["low", "light"]]) { globalThis.dispatchEvent({ type: "message", data: { type: "promis-quality", q: msg } }); expect(st.quality()).toBe(lvl); run(R, 60); await new Promise((r) => setTimeout(r, 10)); run(R, 30); at[lvl] = sceneCost(scene).triangles; }
      expect(at.balanced).toBeLessThan(at.lush * 0.85); expect(at.light).toBeLessThan(at.balanced * 0.8);
    } finally { console.warn = w0; console.error = e0; globalThis.__pkQ = "balanced"; } }, 120000);
  it("the game loop allocates under 6 KB a frame (sampled over 400 frames)", async () => { const w0 = console.warn, e0 = console.error; console.warn = () => {}; console.error = () => {};
    try { globalThis.__pkQ = "balanced"; const { R } = await world(); run(R, 150); const ss = new inspector.Session(); ss.connect(); await post(ss, "HeapProfiler.enable"); await post(ss, "HeapProfiler.startSampling", { samplingInterval: 1024 });
      run(R, 400); const { profile } = await post(ss, "HeapProfiler.stopSampling"); let total = 0; const walk = (n) => { total += n.selfSize; for (const c of n.children) walk(c); }; walk(profile.head); ss.disconnect();
      expect(total / 400).toBeLessThan(6 * 1024); } finally { console.warn = w0; console.error = e0; } }, 120000);
});
