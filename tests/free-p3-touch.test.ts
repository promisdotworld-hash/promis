// @ts-nocheck: the page is a stand-in; the engine is the real bundle
/* Front P, round 3: on a touch screen two fingers pinch to zoom wherever the wheel zooms. Before, a god view or a view from above could not be zoomed without a wheel. */
import { describe, it, expect } from "vitest";
import { planFor } from "./harness/see-world";
import { loadEngine, advance, now, FakeRenderer } from "./harness/engine-env.mjs";
const flush = () => new Promise((r) => setTimeout(r, 0));
const tick = async (n, dt = 33) => { const R = FakeRenderer.last; for (let i = 0; i < n; i++) { advance(dt); R.loopFn(now()); if (i % 10 === 9) await flush(); } };
const touch = (type, id, x, y) => globalThis.dispatchEvent({ type, pointerType: "touch", pointerId: id, clientX: x * 1280, clientY: y * 720, button: 0, target: { tagName: "CANVAS" } });
describe("two fingers zoom", () => {
  it("in a god view and from above, spreading two fingers comes closer and pinching goes further; while two are down nothing is clicked", async () => { const w0 = console.warn; console.warn = () => {};
    try { const E = await loadEngine(), { bp } = planFor("a fishing village on a small island in the sea"); const w = await E.kit.blueprintWorld(bp, {}); await tick(30); const M = w.playMode, cam = w.camera;
      for (const mode of [{ camera: "god" }, { camera: "top" }]) { M.set(mode, { replace: true }); await tick(20); const clicks = []; const offc = M.on("click", (e) => clicks.push(e)); const h0 = cam.position.y - w.ctl.body.y;
        touch("pointerdown", 1, 0.45, 0.5); touch("pointerdown", 2, 0.55, 0.5); await tick(2); const n0 = clicks.length;
        for (let i = 1; i <= 10; i++) { touch("pointermove", 1, 0.45 - i * 0.02, 0.5); touch("pointermove", 2, 0.55 + i * 0.02, 0.5); await tick(2); } await tick(20); const h1 = cam.position.y - w.ctl.body.y; expect(h1, `${mode.camera}: spreading comes closer`).toBeLessThan(h0 * 0.8);
        for (let i = 10; i >= 1; i--) { touch("pointermove", 1, 0.45 - i * 0.02, 0.5); touch("pointermove", 2, 0.55 + i * 0.02, 0.5); await tick(2); } await tick(20); const h2 = cam.position.y - w.ctl.body.y; expect(h2, `${mode.camera}: pinching goes further`).toBeGreaterThan(h1 * 1.2);
        touch("pointerup", 1, 0.45, 0.5); touch("pointerup", 2, 0.55, 0.5); await tick(4); expect(clicks.length, `${mode.camera}: no click while pinching`).toBe(n0); offc(); }
    } finally { console.warn = w0; } }, 160000);
});
