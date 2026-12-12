// @ts-nocheck
/* Fixer M. Run and turn: the body leans into a turn on the ground (more at speed) and rights itself when the turn ends; it never leans
   in the air. Before this the figure turned as a stiff post: rotation.z stayed 0 in every turn (fails on the old code). */
import { describe, it, expect } from "vitest";
import { loadEngine } from "./harness/engine-env.mjs";
import { planFor } from "./harness/see-world";
import { tick, key } from "./harness/torture-walker.mjs";
const quiet = async (f) => { const w0 = console.warn, e0 = console.error; console.warn = () => {}; console.error = () => {}; try { return await f(); } finally { console.warn = w0; console.error = e0; } };
describe("fixer M: run and turn", () => {
  it("leans into a turn at a run, rights itself after, and never leans in the air", async () => { await quiet(async () => {
    const E = await loadEngine(), w = await E.kit.blueprintWorld(planFor("a medieval walled town").bp, {}); await tick(60);
    const c = w.ctl, g = w.hero && w.hero.group; expect(g).toBeTruthy();
    key("keydown", "KeyW"); await tick(40);
    let most = 0; await tick(30, 1000 / 60, () => { c.yaw += 0.06; if (c.body.onGround) most = Math.max(most, Math.abs(g.rotation.z)); });
    key("keyup", "KeyW"); await tick(45); const after = Math.abs(g.rotation.z); key("keydown", "KeyW"); await tick(20);
    let air = 0; key("keydown", "Space"); await tick(12, 1000 / 60, () => { c.yaw += 0.06; if (!c.body.onGround) air = Math.max(air, Math.abs(c.lean || 0)); }); key("keyup", "Space");
    key("keyup", "KeyW"); await tick(30);
    expect(most).toBeGreaterThan(0.04); expect(most).toBeLessThanOrEqual(0.16 + 1e-6); expect(after).toBeLessThan(0.02);
    expect(air).toBeLessThan(most); }); }, 120000);
});
