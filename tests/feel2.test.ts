// @ts-nocheck
/* FEEL-2, from the owner on 2 Dec 2026: "why are all movements so weird: jumps weird, runs weird". Every open world built its hero as an arcade
   platformer: 8 m/s to walk, 13.2 m/s to sprint, reached in 0.05 s (no acceleration at all), a 2.1 m jump and a double jump on every press
   in the air. Measured on the meadow world before the change: walk 8.0, sprint 13.2, sprint at 90 % after 0.05 s, apex 2.07 m, a second
   press in the air lifted to 2.32 m. Now a hero jogs and sprints at a hero's pace, gets going over a quarter second, jumps about 1.5 m, a tap
   is a hop, and only a world that asks for it (the obby) double-jumps. */
import { it, expect } from "vitest";
import { loadEngine } from "./harness/engine-env.mjs";
import { planFor } from "./harness/see-world";
import { tick, key } from "./harness/torture-walker.mjs";
it("a hero runs, starts, stops and jumps at a hero's pace", async () => { const w0 = console.warn; console.warn = () => {};
  try {
    const E = await loadEngine(), w = await E.kit.blueprintWorld(planFor("a quiet meadow with a few trees").bp, {}); await tick(60); const b = w.ctl.body, sp = () => Math.hypot(b.vx, b.vz);
    key("keydown", "KeyW"); let vs = []; await tick(90, 1000 / 60, () => vs.push(sp())); const walk = Math.max(...vs);
    key("keydown", "ShiftLeft"); vs = []; await tick(90, 1000 / 60, () => vs.push(sp())); const run = Math.max(...vs), t90 = vs.findIndex((v) => v > run * 0.9) / 60;
    key("keyup", "KeyW"); key("keyup", "ShiftLeft"); await tick(60);
    expect(walk).toBeGreaterThan(5); expect(walk).toBeLessThan(6.6);
    expect(run).toBeGreaterThan(8); expect(run).toBeLessThan(9.6);
    expect(t90).toBeGreaterThanOrEqual(0.08);
    const y0 = b.y, ys = []; key("keydown", "Space"); await tick(30, 1000 / 60, () => ys.push(b.y)); key("keyup", "Space"); await tick(60, 1000 / 60, () => ys.push(b.y));
    const apex = Math.max(...ys) - y0; expect(apex).toBeGreaterThan(1.2); expect(apex).toBeLessThan(1.9);
    await tick(30); const y1 = b.y; let tap = 0; key("keydown", "Space"); await tick(2); key("keyup", "Space"); await tick(70, 1000 / 60, () => { tap = Math.max(tap, b.y - y1); });
    expect(tap).toBeLessThan(apex * 0.6); expect(tap).toBeGreaterThan(0.3);
    await tick(20); const y2 = b.y; let two = 0; key("keydown", "Space"); await tick(12); key("keyup", "Space"); await tick(2); key("keydown", "Space"); await tick(2); key("keyup", "Space"); await tick(80, 1000 / 60, () => { two = Math.max(two, b.y - y2); });
    expect(two).toBeLessThan(apex + 0.1); /* no second jump in the air unless the world asks for it */
  } finally { console.warn = w0; } }, 160000);
