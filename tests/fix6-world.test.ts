// @ts-nocheck: the page is a stand-in (tests/harness/engine-env.mjs); the engine is the real bundle
/* Fixer 6: the kart race in a real world, played. Before the fix a "kart" was the road sports car glued to the land, the hero was hidden, and two
   lap counters showed. */
import { describe, it, expect } from "vitest";
import { planFor } from "./harness/see-world";
import { loadEngine, advance, now, FakeRenderer } from "./harness/engine-env.mjs";
const quiet = () => { const w = console.warn, e = console.error; console.warn = () => {}; console.error = () => {}; return () => { console.warn = w; console.error = e; }; };
const flush = () => new Promise((r) => setTimeout(r, 0));
const tick = async (n, dt = 50) => { const R = FakeRenderer.last; for (let i = 0; i < n; i++) { advance(dt); R.loopFn(now()); if (i % 10 === 9) await flush(); } };
const key = (code, down = true) => globalThis.dispatchEvent({ type: down ? "keydown" : "keyup", code, target: {}, preventDefault() {} });

describe("a kart race in a real world", () => {
  it("the hero sits in a kart, rivals line up, a countdown holds everyone, then it drives on its physics; one race panel", async () => { const done = quiet();
    try { const E = await loadEngine(), { bp } = planFor("a fishing village on a small island in the sea"); const w = await E.kit.blueprintWorld(bp, {}); await tick(30); await flush();
      const M = w.playMode, b = w.ctl.body, home = { x: b.x, z: b.z }, R = 26, pts = [0, 1, 2, 3, 4, 5].map((i) => ({ x: home.x + Math.sin(i * 1.047) * R, z: home.z + Math.cos(i * 1.047) * R }));
      M.set({ move: "drive", vehicle: { kind: "kart" }, course: { laps: 2, points: pts } }, { replace: true }); await tick(2);
      const race = M.race, v = M.vehicle; expect(!!race, "a kart race runs").toBe(true); expect(race.rivals.length).toBe(6); expect(!!v.phys, "the kart rides on its physics").toBe(true); expect(!!v.model.seat).toBe(true);
      expect(w.hero.group.visible, "the hero is seen driving").toBe(true); { const s = new E.kit.THREE.Vector3(); v.model.seat.getWorldPosition(s); expect(Math.hypot(w.hero.group.position.x - s.x, w.hero.group.position.z - s.z)).toBeLessThan(0.2); }
      expect(globalThis.__pkRaceHud, "the rules' card gives way to the race panel").toBe(true);
      const p0 = { x: v.x, z: v.z }; key("KeyW"); await tick(30); expect(Math.hypot(v.x - p0.x, v.z - p0.z), "the countdown holds the kart").toBeLessThan(0.5);
      await tick(80); key("KeyW", false); expect(Math.hypot(v.x - p0.x, v.z - p0.z), "after GO it drives").toBeGreaterThan(12);
      M.set({ move: "walk" }, { replace: true }); await tick(2); expect(globalThis.__pkRaceHud).toBe(false); expect(M.race).toBe(null);
    } finally { done(); } }, 120000);
});
