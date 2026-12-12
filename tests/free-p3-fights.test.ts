// @ts-nocheck: the page is a stand-in (tests/harness/engine-env.mjs); the engine is the real bundle
/* Front P, round 3: a fight fits the way the game is played. From a seat the vehicle is the weapon (what it runs into at speed is hurt); as a hand over the land a click on a foe strikes it. Before, foes could only be fought on foot. */
import { describe, it, expect } from "vitest";
import { planFor } from "./harness/see-world";
import { loadEngine, advance, now, FakeRenderer } from "./harness/engine-env.mjs";
const quiet = () => { const w = console.warn, e = console.error; console.warn = () => {}; console.error = () => {}; return () => { console.warn = w; console.error = e; }; };
const flush = () => new Promise((r) => setTimeout(r, 0));
const tick = async (n, dt = 33) => { const R = FakeRenderer.last; for (let i = 0; i < n; i++) { advance(dt); R.loopFn(now()); if (i % 10 === 9) await flush(); } };
const key = (code, down = true) => globalThis.dispatchEvent({ type: down ? "keydown" : "keyup", code, target: {}, preventDefault() {} });
const ptr = (type, x, y, button = 0) => globalThis.dispatchEvent({ type, clientX: x * 1280, clientY: y * 720, button, target: { tagName: "CANVAS" } });
const foesOf = (w) => { const l = typeof w.life.foes === "function" ? w.life.foes() : w.life.foes; return (l || []).filter((f) => f.alive !== false); };
const hpOf = (f) => (Number.isFinite(f.hp) ? f.hp : Number.isFinite(f.health) ? f.health : NaN);
describe("a fight fits the way of playing", () => {
  it("a car driven into a foe at speed hurts it and loses pace; standing still beside it does nothing", async () => { const done = quiet();
    try { const E = await loadEngine(), { bp } = planFor("a fishing village on a small island in the sea"); bp.life = { ...(bp.life || {}), foes: [{ id: "f1", name: "Reef crab", kind: "minion", count: 2, x: bp.spawn.x + 6, z: bp.spawn.z + 6, hp: 400 }] };
      const w = await E.kit.blueprintWorld(bp, {}); await tick(30); await flush(); const M = w.playMode; expect(foesOf(w).length).toBeGreaterThan(0);
      M.set({ camera: "chase", move: "drive", hero: "vehicle" }, { replace: true }); await tick(6); const v = M.vehicle; expect(v).toBeTruthy(); const hits = []; M.on("strike", (e) => hits.push(e));
      /* beside a foe, at rest: no blow */ { const f = foesOf(w)[0], h0 = hpOf(f); v.x = f.x + 1; v.z = f.z; v.v = 0; await tick(3); expect(hits.length).toBe(0); expect(hpOf(f)).toBe(h0); }
      /* run at it: the driver holds the throttle and is pointed at the foe each frame, as a player steering at it would be */
      let struck = null; for (let tries = 0; tries < 10 && !struck; tries++) { const f = foesOf(w)[0]; if (!f) break; const h0 = hpOf(f), a = tries * 1.05; v.x = f.x - Math.sin(a) * 16; v.z = f.z - Math.cos(a) * 16; v.y = w.land.heightAt(v.x, v.z); v.v = 0; key("KeyW");
        for (let i = 0; i < 150 && !hits.length; i++) { v.yaw = Math.atan2(f.x - v.x, f.z - v.z); await tick(1); } key("KeyW", false); /* a foe that guards or has just been hit shrugs a blow off, as it does on foot: the driver comes round again */ if (hits.length) { const hurt = f.alive === false || hpOf(f) < h0; if (hurt) struck = { f, h0, sp: hits[0].speed, by: hits[0].by, after: Math.abs(v.v) }; else { hits.length = 0; await tick(30); } } }
      expect(struck, "the car reached a foe at speed").toBeTruthy(); expect(struck.by).toBe("vehicle"); expect(struck.sp).toBeGreaterThan(6); expect(struck.f.alive === false || hpOf(struck.f) < struck.h0, "the foe is hurt").toBe(true); expect(struck.after, "the car lost pace on it").toBeLessThan(struck.sp);
    } finally { done(); } }, 160000);
  it("as a hand over the land a click on a foe strikes it, and a click on bare ground does not", async () => { const done = quiet();
    try { const E = await loadEngine(), { bp } = planFor("a fishing village on a small island in the sea"); bp.life = { ...(bp.life || {}), foes: [{ id: "f1", name: "Reef crab", kind: "minion", count: 1, x: bp.spawn.x + 5, z: bp.spawn.z + 5, hp: 400 }] };
      const w = await E.kit.blueprintWorld(bp, {}); await tick(30); await flush(); const M = w.playMode, cam = w.camera, V3 = E.kit.THREE.Vector3;
      M.set({ camera: "god" }, { replace: true }); await tick(8); const hits = [], clicks = []; M.on("strike", (e) => hits.push(e)); M.on("click", (e) => clicks.push(e));
      const at = (x, y, z) => { cam.updateMatrixWorld(true); if (cam.updateProjectionMatrix) cam.updateProjectionMatrix(); const p = new V3(x, y, z).project(cam); return { x: (p.x + 1) / 2, y: (1 - p.y) / 2 }; };
      const click = async (sx, sy) => { ptr("pointermove", sx, sy); ptr("pointerdown", sx, sy); await tick(2); ptr("pointerup", sx, sy); await tick(14); };
      /* bare ground far from the foe */ { const f = foesOf(w)[0], g = M.cursor(0.5, 0.5); if (g && Math.hypot(g.x - f.x, g.z - f.z) > 6) { await click(0.5, 0.5); expect(hits.length).toBe(0); } }
      let ok = false; for (let i = 0; i < 8 && !ok; i++) { const f = foesOf(w)[0]; if (!f) break; const h0 = hpOf(f), s = at(f.x, w.land.heightAt(f.x, f.z) + 0.2, f.z); if (s.x < 0.03 || s.x > 0.97 || s.y < 0.03 || s.y > 0.97) { key("KeyW"); await tick(6); key("KeyW", false); continue; } const n0 = hits.length; await click(s.x, s.y); if (hits.length > n0) { ok = true; expect(hits[hits.length - 1].by).toBe("hand"); expect(f.alive === false || hpOf(f) < h0).toBe(true); } }
      expect(ok, "a click on the foe struck it").toBe(true); expect(clicks.length).toBeGreaterThan(0);
    } finally { done(); } }, 160000);
});
