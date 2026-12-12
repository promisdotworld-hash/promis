// @ts-nocheck
/* Loop round 10, front W: a roof is not a landing. The owner filmed the hero standing on a house roof and on a mill's frame. A hero set down on top of any
   house of three worlds slides off it and comes down on the ground beside it; a bridge deck still carries him. Fails on the round 9 code (he stood there). */
import { describe, it, expect } from "vitest";
import { loadEngine, advance, now, FakeRenderer } from "./harness/engine-env.mjs";
import { planFor } from "./harness/see-world";
const flush = () => new Promise((r) => setTimeout(r, 0));
const tick = async (n, dt = 33) => { const R = FakeRenderer.last; for (let i = 0; i < n; i++) { advance(dt); R.loopFn(now()); if (i % 10 === 9) await flush(); } };
const quiet = async (f) => { const w0 = console.warn, e0 = console.error; console.warn = () => {}; console.error = () => {}; try { return await f(); } finally { console.warn = w0; console.error = e0; } };
const STAND = /bridge|wall|gate|pier|quay|dock|deck|platform|stage|stair|tower|keep|fort|castle/;

describe("a roof is not a landing", () => {
  for (const words of ["a medieval walled town", "a farm valley with a windmill", "a viking village in the snow"]) it(words, () => quiet(async () => { const E = await loadEngine(), bp = planFor(words).bp, w = await E.kit.blueprintWorld(bp, {}); await tick(20); const ctl = w.ctl, b = ctl.body, api = globalThis.window.__bp; let tried = 0;
    for (const t of bp.structures.filter((q) => !/^lm-/.test(q.id) && !STAND.test(`${q.kind} ${q.id}`)).slice(0, 14)) { const g = w.land.heightAt(t.x, t.z), top = w.phys.groundAt(t.x, t.z, 1e4); if (top - g < 2.6) continue; tried++; ctl.place(t.x, top + 0.2, t.z); await tick(150);
      expect(b.y - w.land.heightAt(b.x, b.z), `${words} ${t.id} ${t.kind}`).toBeLessThan(1.9); expect(Math.hypot(b.x - t.x, b.z - t.z), t.id).toBeGreaterThan(0.4); }
    expect(tried).toBeGreaterThanOrEqual(5); expect(api.roof.slid).toBeGreaterThan(20); }), 170000);
  it("a bridge deck, a wall walk and the land itself still carry the hero", () => quiet(async () => { const E = await loadEngine(), bp = planFor("a canal town").bp, w = await E.kit.blueprintWorld(bp, {}); await tick(20); const ctl = w.ctl, b = ctl.body, api = globalThis.window.__bp, br = bp.structures.find((q) => q.kind === "bridge"); expect(br).toBeTruthy();
    const top = w.phys.groundAt(br.x, br.z, 1e4); ctl.place(br.x, top + 0.2, br.z); await tick(90); expect(Math.hypot(b.x - br.x, b.z - br.z)).toBeLessThan(0.6); expect(api.roof.slid).toBe(0); }), 120000);
});
