// @ts-nocheck: the page is a stand-in; the engine is the real bundle
/* Front P, round 3: from the side nothing covers the run. What stands on the camera's side of the hero's line is not drawn while it would cover him, and comes back; what stands behind the line is left; a thing the game sets down is given its place on the line. */
import { describe, it, expect } from "vitest";
import { planFor } from "./harness/see-world";
import { loadEngine, advance, now, FakeRenderer } from "./harness/engine-env.mjs";
const flush = () => new Promise((r) => setTimeout(r, 0));
const tick = async (n, dt = 33) => { const R = FakeRenderer.last; for (let i = 0; i < n; i++) { advance(dt); R.loopFn(now()); if (i % 10 === 9) await flush(); } };
describe("the side view keeps the run in sight", () => {
  it("a house on the camera's side of the line is hidden while it covers the hero and shown again when the mode ends; one behind the line is never hidden", async () => { const w0 = console.warn; console.warn = () => {};
    try { const E = await loadEngine(), { bp } = planFor("a fishing village on a small island in the sea"); const w = await E.kit.blueprintWorld(bp, {}); await tick(30); const M = w.playMode, b = w.ctl.body, cam = w.camera;
      M.set({ camera: "side", move: "plane" }, { replace: true }); await tick(30);
      const cx = cam.position.x - b.x, cz = cam.position.z - b.z, cl = Math.hypot(cx, cz), nx = cx / cl, nz = cz / cl; expect(cl).toBeGreaterThan(4);
      const objs = [...w.objects.values()].filter((m) => m && m.position && m.visible !== false && m.userData && m.userData.bp && !m.userData.walkable && !/bridge|pier|dock/.test(m.userData.kind || "") /* a house, not a bridge laid along the way */ && new E.kit.THREE.Box3().setFromObject(m).getSize(new E.kit.THREE.Vector3()).x < 30); expect(objs.length).toBeGreaterThan(1); const near = objs[0], far = objs[1];
      near.position.set(b.x + nx * cl * 0.5, b.y, b.z + nz * cl * 0.5); far.position.set(b.x - nx * 8, b.y, b.z - nz * 8); await tick(24);
      expect(near.visible, "what covers the hero is not drawn").toBe(false); expect(far.visible, "what stands behind the line is drawn").toBe(true);
      const p = M.snap(b.x + nx * 7 + 3, b.z + nz * 7); const off = Math.abs((p.x - b.x) * nx + (p.z - b.z) * nz); expect(off, "a thing set down is given its place on the line").toBeLessThan(0.2);
      M.set({ camera: "third", move: "walk", hero: "figure" }, { replace: true }); await tick(6); expect(near.visible, "it is back when the mode ends").toBe(true); const q = M.snap(5, 7); expect(q).toEqual({ x: 5, z: 7 });
    } finally { console.warn = w0; } }, 160000);
});
