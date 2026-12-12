// @ts-nocheck
/* Fixer 2, from the owner's recordings of 27 Nov 2026 ("the screen flickers in blue or whatever"; frames 33 and 161 of the first recording are a whole
   screen of dark blue sky over a black plain for one moment): a guard on what paints the whole screen. While the hero runs a fixed way through the
   hollow tree, the fog, the sky behind, the exposure, the pixel ratio and the camera's far plane never jump for a frame or two and come back, and
   nothing but the player's camera is drawn to the screen. (The cause found, review pictures drawn on the player's screen, has its own test in fix2-offscreen.) */
import { describe, it, expect } from "vitest";
import { loadEngine, FakeRenderer } from "./harness/engine-env.mjs";
import { planFor } from "./harness/see-world";
import { tick, key, calibrate } from "./harness/torture-walker.mjs";
import { liveTree } from "./harness/live-tree.mjs";
const quiet = async (f) => { const w0 = console.warn, e0 = console.error; console.warn = () => {}; console.error = () => {}; try { return await f(); } finally { console.warn = w0; console.error = e0; } };
describe("the picture holds steady", () => {
  it("a run through the hollow tree: no one-frame jump of fog, sky, exposure, pixel ratio or far plane, and only the player's camera on the screen", async () => { await quiet(async () => { const E = await loadEngine(), w = await E.kit.blueprintWorld(liveTree(planFor("a village inside a giant hollow tree").bp), {}); await tick(30); const R = FakeRenderer.last, cam = w.camera, sc = w.scene, ctl = w.ctl; await calibrate(ctl);
      let other = 0; const r0 = R.render.bind(R); R.render = (s, c) => { if (!(R.getRenderTarget && R.getRenderTarget()) && c !== cam) other++; return r0(s, c); };
      const rows = [], hex = (c) => (c && c.isColor ? c.getHex() : c ? 1 : 0), snap = () => rows.push([sc.fog ? +(sc.fog.density ?? sc.fog.far ?? 0) : 0, sc.fog ? hex(sc.fog.color) : 0, hex(sc.background), +(R.toneMappingExposure ?? 1), R.getPixelRatio ? +R.getPixelRatio() : 1, +cam.far, +cam.fov]);
      key("keydown", "KeyW"); key("keydown", "ShiftLeft"); for (let i = 0; i < 420; i++) { ctl.yaw = (ctl.yaw || 0) + 0.004; await tick(1); snap(); } key("keyup", "KeyW"); key("keyup", "ShiftLeft");
      const blips = []; for (let k = 0; k < rows[0].length; k++) for (let i = 1; i < rows.length - 3; i++) { const a = rows[i - 1][k], b = rows[i][k]; const big = typeof a === "number" && Math.abs(b - a) > Math.max(1e-9, Math.abs(a) * 0.2); if (!big) continue; for (let j = 1; j <= 3; j++) { const c = rows[i + j][k]; if (Math.abs(c - a) <= Math.abs(a) * 0.05 + 1e-9) { blips.push([k, i, a, b]); break; } } }
      expect(blips).toEqual([]); expect(other).toBe(0); const pr = rows.map((r) => r[4]); let changes = 0; for (let i = 1; i < pr.length; i++) if (pr[i] !== pr[i - 1]) changes++; expect(changes).toBeLessThanOrEqual(2); }); }, 150000);
});
