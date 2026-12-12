// @ts-nocheck: the page is a stand-in (tests/harness/engine-env.mjs); the engine is the real bundle
/* Fixer 9. A still mouse never moves the hero, in any way of playing but an explicit ride on rails, and nothing lifts the hero without a jump.
   The owner, live: "my character floats by itself and moves by itself too". */
import { describe, it, expect } from "vitest";
import { planFor } from "./harness/see-world";
import { loadEngine, advance, now, FakeRenderer } from "./harness/engine-env.mjs";

const quiet = () => { const w = console.warn, e = console.error; console.warn = () => {}; console.error = () => {}; return () => { console.warn = w; console.error = e; }; };
const flush = () => new Promise((r) => setTimeout(r, 0));
const tick = async (n, dt = 50) => { const R = FakeRenderer.last; for (let i = 0; i < n; i++) { advance(dt); R.loopFn(now()); if (i % 10 === 9) await flush(); } };
const ptr = (type, x, y, button = 0) => globalThis.dispatchEvent({ type, clientX: x * 1280, clientY: y * 720, button, target: { tagName: "CANVAS" } });

describe("fixer 9: nothing moves the hero but the player", () => {
  it("in every pointer and walking mode a mouse held still for 10 s leaves the hero where it stood, on the ground", async () => { const done = quiet();
    try { const E = await loadEngine(), { bp } = planFor("a sci-fi mining colony on a red alien planet"); const w = await E.kit.blueprintWorld(bp, {}); await tick(30); await flush();
      const M = w.playMode, b = w.ctl.body, H = (x, z) => w.land.heightAt(x, z);
      const modes = [{ camera: "third", move: "walk" }, { camera: "top", move: "click" }, { camera: "iso", move: "click" }, { camera: "top", move: "walk", aim: "cursor" }, { camera: "first" }, { camera: "side" }];
      for (const m of modes) { M.set(m, { replace: true }); await tick(10); const p0 = { x: b.x, y: b.y, z: b.z };
        ptr("pointermove", 0.71, 0.33); await tick(4); ptr("pointermove", 0.29, 0.66); await tick(200); /* the mouse moved once, then stayed still for 10 s */
        const moved = Math.hypot(b.x - p0.x, b.z - p0.z); expect(moved, `${JSON.stringify(m)}: the hero walked by itself ${moved.toFixed(2)} m`).toBeLessThan(0.05);
        expect(b.y - H(b.x, b.z), `${JSON.stringify(m)}: the hero floats`).toBeLessThan(0.3); }
    } finally { done(); } }, 120000);
});
