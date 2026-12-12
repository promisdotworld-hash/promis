// @ts-nocheck
/* FEEL-C, horror: a lab's or a hospital's lift is a real lift. A car stands in the shaft and rides between the floors with the hero on it
   (no jump, no falling through), doors close the shaft on a floor where the car is not, E inside sends the car, E at the door calls it, and
   the hero walks out on the floor it stopped at. */
import { describe, it, expect } from "vitest";
import { loadEngine } from "./harness/engine-env.mjs";
import { planFor } from "./harness/see-world";
import { tick, calibrate, runTo } from "./harness/torture-walker.mjs";
import { HORROR } from "@/lib/kits/horror";

const quiet = async (f) => { const w0 = console.warn, e0 = console.error; console.warn = () => {}; console.error = () => {}; try { return await f(); } finally { console.warn = w0; console.error = e0; } };
const WORDS = "an abandoned research lab on two floors where we collect samples before it finds us";
async function world(words = WORDS) { const bp = HORROR.apply(planFor(words).bp, words); const E = await loadEngine(); const w = await E.kit.blueprintWorld(bp, {}); w.horror.sim.threats.length = 0; /* FEEL-C2: threats ride the car too; these checks are the hero's alone */ await tick(10); return w; }

describe("FEEL-C: the horror lift", () => {
  it("rides the hero up and down on the car, opens only the doors of the floor it stands at, and lets the hero walk out", async () => { await quiet(async () => {
    const w = await world(), W = w.horror, P = w.phys, O = W.origin, H = W.horror, FH = H.floorH, b = w.ctl.body;
    expect(H.floors).toBe(2); expect(W.lift).toBeTruthy(); const L = W.lift, c = H.cells[L.low];
    expect(L.at).toBe(0); expect(L.doors.length).toBeGreaterThan(1);
    const open = (f) => L.doors.filter((d) => d.f === f).every((d) => d.open), shut = (f) => L.doors.filter((d) => d.f === f).every((d) => !d.open);
    expect(open(0)).toBe(true); expect(shut(1)).toBe(true);
    /* the shaft at the upper floor is closed: the ground under the lift is the car down at floor 0, not an upper slab */
    expect(P.groundAt(O.x + c.x, O.z + c.z, O.y + FH + 1) - O.y).toBeCloseTo(0, 1);
    /* on the car, E sends it up: the hero rises with it, never more than a step a frame, never below the car's top */
    w.ctl.place(O.x + c.x, O.y + 0.05, O.z + c.z, 0); await tick(20); expect(W.useStair()).toBe(true);
    let last = b.y, worst = 0, under = 0;
    await tick(60 * 8, 1000 / 60, () => { worst = Math.max(worst, Math.abs(b.y - last)); last = b.y; if (b.y < O.y + L.y - 0.3) under++; });
    expect(L.at).toBe(1); expect(L.moving).toBe(false); expect(worst).toBeLessThan(0.2); expect(under).toBe(0);
    expect(b.y - O.y).toBeGreaterThan(FH - 0.3); expect(b.y - O.y).toBeLessThan(FH + 0.5);
    expect(open(1)).toBe(true); expect(shut(0)).toBe(true);
    /* a shut door blocks: below, the floor-0 doorway now has a solid in it */
    const d0 = L.doors.find((d) => d.f === 0); expect(d0.box.max.y - d0.box.min.y).toBeGreaterThan(2);
    /* the hero walks out on the upper floor: the ground at the open door is the upper floor */
    const d1 = L.doors.find((d) => d.f === 1); expect(P.groundAt(O.x + d1.x, O.z + d1.z, O.y + FH + 1) - O.y).toBeCloseTo(FH, 1);
    /* and back down */
    expect(W.useStair()).toBe(true); last = b.y; worst = 0; under = 0;
    await tick(60 * 8, 1000 / 60, () => { worst = Math.max(worst, Math.abs(b.y - last)); last = b.y; if (b.y < O.y + L.y - 0.3) under++; });
    expect(L.at).toBe(0); expect(worst).toBeLessThan(0.2); expect(under).toBe(0); expect(b.y - O.y).toBeLessThan(0.5);
  }); }, 160000);

  it("E at the door calls the car to the hero's floor without moving the hero", async () => { await quiet(async () => {
    const w = await world(), W = w.horror, O = W.origin, H = W.horror, FH = H.floorH, b = w.ctl.body, L = W.lift;
    const d1 = L.doors.find((d) => d.f === 1), c = H.cells[L.low], ox = Math.sign(d1.x - c.x) * 1.0, oz = Math.sign(d1.z - c.z) * 1.0;
    w.ctl.place(O.x + d1.x + ox, O.y + FH + 0.05, O.z + d1.z + oz, 0); await tick(20); const x0 = b.x, z0 = b.z;
    expect(W.useStair()).toBe(true); await tick(60 * 8); expect(L.at).toBe(1); expect(Math.hypot(b.x - x0, b.z - z0)).toBeLessThan(0.3);
    expect(L.doors.filter((d) => d.f === 1).every((d) => d.open)).toBe(true);
  }); }, 160000);
  it("walks: rides up, walks out the open door onto the upper floor; a shut door keeps a walker out of the empty shaft", async () => { await quiet(async () => {
    const w = await world(), W = w.horror, O = W.origin, H = W.horror, FH = H.floorH, b = w.ctl.body, L = W.lift, c = H.cells[L.low];
    w.ctl.place(O.x + c.x, O.y + 0.05, O.z + c.z, 0); await tick(20); const cal = await calibrate(w.ctl); w.ctl.place(O.x + c.x, O.y + 0.05, O.z + c.z, 0); await tick(20);
    W.useStair(); await tick(60 * 8); expect(L.at).toBe(1);
    const d1 = L.doors.find((d) => d.f === 1), ox = Math.sign(d1.x - c.x) * 2.2, oz = Math.sign(d1.z - c.z) * 2.2;
    const ev = await runTo(w, cal, O.x + d1.x + ox, O.z + d1.z + oz, { groundAt: (x, z) => w.phys.groundAt(x, z, b.y + 1), sprint: false, max: 600 }); expect(ev.arrived).toBe(true); await tick(20);
    expect(b.y - O.y).toBeGreaterThan(FH - 0.3); expect(Math.abs(b.x - (O.x + c.x)) > L.half || Math.abs(b.z - (O.z + c.z)) > L.half).toBe(true);
    /* send the car down from outside? no: call it down from floor 0 is not possible here, so ride it down by standing on it, then walk at the shut door above */
    W.callLift(0); await tick(60 * 8); expect(L.at).toBe(0); expect(L.doors.filter((d) => d.f === 1).every((d) => !d.open)).toBe(true);
    await runTo(w, cal, O.x + c.x, O.z + c.z, { groundAt: (x, z) => w.phys.groundAt(x, z, b.y + 1), sprint: false, max: 240 }); await tick(30);
    expect(b.y - O.y).toBeGreaterThan(FH - 0.3); /* still on the upper floor: the door held */
  }); }, 160000);

  it("a hero who drops out under the building is put back at the way in", async () => { await quiet(async () => {
    const w = await world(), W = w.horror, O = W.origin, H = W.horror, b = w.ctl.body, e = H.cells[H.entry];
    w.ctl.place(O.x + 3, O.y - 20, O.z + 2, 0); await tick(30);
    expect(Math.abs(b.y - (O.y + e.y))).toBeLessThan(0.6); expect(Math.hypot(b.x - (O.x + e.x), b.z - (O.z + e.z))).toBeLessThan(1.5);
  }); }, 160000);
});
