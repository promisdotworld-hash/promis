// @ts-nocheck
/* Loop round 7, front W: the free forms of a place are built by the engine and are real ground. A hero the size of an ant rides the lift up to
   the tabletop of a giant's kitchen and walks across it; the raised cogs of a clock are reached one from the other. On the round 6 code the
   script had no forms, the engine drew none and there was nothing to stand on (the test fails: no lift, no tabletop). */
import { describe, it, expect } from "vitest";
import { loadEngine, advance, now, FakeRenderer } from "./harness/engine-env.mjs";
import { planFor } from "./harness/see-world";
const flush = () => new Promise((r) => setTimeout(r, 0));
const tick = async (n, dt = 50) => { const R = FakeRenderer.last; for (let i = 0; i < n; i++) { advance(dt); R.loopFn(now()); if (i % 10 === 9) await flush(); } };
const quiet = async (f) => { const w0 = console.warn, e0 = console.error; console.warn = () => {}; console.error = () => {}; try { return await f(); } finally { console.warn = w0; console.error = e0; } };
const build = (words) => quiet(async () => { const E = await loadEngine(), bp = planFor(words).bp, w = await E.kit.blueprintWorld(bp, {}); await tick(20); return { bp, w, api: globalThis.window.__bp, script: bp.terrain.format.script }; });
const walk = async (ctl, x, z, max = 3000) => { for (let i = 0; i < max; i++) { const b = ctl.body, dx = x - b.x, dz = z - b.z, d = Math.hypot(dx, dz); if (d < 0.15) return true; const st = Math.min(0.22, d); ctl.place(b.x + (dx / d) * st, b.y, b.z + (dz / d) * st); if (i % 4 === 0) await tick(1); } return false; };
const ride = async (ctl, l, toY) => { ctl.place(l.x - l.ox * 3, l.y0, l.z - l.oz * 3); await tick(4); await walk(ctl, l.x, l.z, 400); for (let i = 0; i < 600 && Math.abs(ctl.body.y - toY) > 0.12; i++) await tick(1); await tick(6); return Math.abs(ctl.body.y - toY) < 0.2; };

describe("free forms are real ground", () => {
  it("the size of an ant: a lift goes up to the tabletop, the hero walks across it and stays on it", async () => { const { w, api, script } = await build("a kitchen where you are the size of an ant"), ctl = w.ctl, top = script.forms.find((f) => f.name === "the tabletop"), l = (api.lifts || []).find((q) => q.form === top.id);
    expect(script.scale).toBe(0.05); expect(top.lift).toBeTruthy(); expect(l).toBeTruthy(); expect(l.y1 - l.y0).toBeGreaterThan(20);
    expect(await ride(ctl, l, l.y1)).toBe(true); expect(await walk(ctl, top.x, top.z)).toBe(true); await tick(10); expect(Math.abs(ctl.body.y - top.y)).toBeLessThan(0.25);
    /* and off the lift again at the bottom */ expect(await walk(ctl, l.x, l.z)).toBe(true); for (let i = 0; i < 600 && Math.abs(ctl.body.y - l.y0) > 0.15; i++) await tick(1); expect(Math.abs(ctl.body.y - l.y0)).toBeLessThan(0.3); }, 120000);
  it("a city inside a clock: every form of the script is drawn, and the three raised cogs each have their lift", async () => { const { api, script, w } = await build("a city inside a clock"), cogs = script.forms.filter((f) => f.kind === "gear" && f.walk !== false);
    expect(cogs.length).toBe(3); for (const c of cogs) expect((api.lifts || []).some((q) => q.form === c.id)).toBe(true);
    const ctl = w.ctl, c0 = cogs[0], l = api.lifts.find((q) => q.form === c0.id); expect(await ride(ctl, l, l.y1)).toBe(true); expect(await walk(ctl, c0.x, c0.z, 600)).toBe(true); await tick(8); expect(Math.abs(ctl.body.y - c0.y)).toBeLessThan(0.25); }, 120000);
});
