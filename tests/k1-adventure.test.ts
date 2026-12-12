// @ts-nocheck
/* Front K, round 1: the adventure kit's feel. Climb with stamina, the glider's 3x distance, fire that spreads to grass, water that puts it
   out, wind, a spark through metal, and a point of interest within 200 m of every walkable point. Fails on the code before it: none of
   pkStamina, pkGlide, pkElements or placePois existed. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { placePois } from "@/lib/kits";
import { planFor } from "./harness/see-world";
import { scriptOf } from "@/lib/review/eyes";
import { fieldOf } from "@/lib/visual/solver";

const adv = () => new Function(fs.readFileSync("engine/src/99996a-adventure.js", "utf8") + "; return { pkStamina, pkGlide, pkElements };")();
const body = (y) => ({ x: 0, y, z: 0, vx: 0, vy: 0, vz: 0, onGround: false });

describe("front K: the open-air adventure, feel checks", () => {
  it("stamina drains while climbing and gliding, a leap costs a bite, it refills on the ground, and at empty the hero is tired until a third is back", () => {
    const { pkStamina } = adv(), s = pkStamina(); for (let i = 0; i < 60; i++) s.step(1 / 60, { climbing: true, climbV: 1 }); const after1s = s.value; expect(after1s).toBeLessThan(0.9); expect(after1s).toBeGreaterThan(0.85);
    s.step(0, { climbing: true, leap: true }); expect(s.value).toBeLessThan(after1s - 0.15);
    for (let i = 0; i < 60 * 12; i++) s.step(1 / 60, { climbing: true, climbV: 1 }); expect(s.value).toBe(0); expect(s.can()).toBe(false);
    for (let i = 0; i < 30; i++) s.step(1 / 60, { grounded: true }); expect(s.can()).toBe(false); /* not yet a third */
    for (let i = 0; i < 60; i++) s.step(1 / 60, { grounded: true }); expect(s.can()).toBe(true);
  });
  it("the glider opens only when falling high enough, covers about three times the height, and closes on landing", () => {
    const { pkGlide } = adv(), g = pkGlide(), b = body(30); b.vy = -1; let t = 0;
    g.step(b, 1 / 60, { want: true, ground: 29.5 }); expect(g.open).toBe(false); /* half a metre up: no */
    while (b.y > 0 && t < 60) { g.step(b, 1 / 60, { want: true, faceX: 0, faceZ: 1, ground: 0 }); b.x += b.vx / 60; b.y += b.vy / 60; b.z += b.vz / 60; if (!g.open) b.vy -= 26 / 60; t += 1 / 60; if (b.y <= 0) { b.y = 0; b.onGround = true; g.step(b, 1 / 60, { want: true, ground: 0 }); } }
    const ratio = Math.hypot(b.x, b.z) / 30; expect(ratio).toBeGreaterThan(2.6); expect(ratio).toBeLessThan(3.6); expect(g.open).toBe(false); expect(g.opened).toBe(1);
  });
  it("an updraft over fire lifts the glider; letting go of jump closes it; empty stamina closes it", () => {
    const { pkGlide, pkStamina } = adv(), g = pkGlide(), b = body(20); b.vy = -2; for (let i = 0; i < 30; i++) g.step(b, 1 / 60, { want: true, ground: 0, lift: 1 }); expect(b.vy).toBeGreaterThan(0);
    g.step(b, 1 / 60, { want: false, ground: 0 }); expect(g.open).toBe(false);
    const s = pkStamina(); s.value = 0; s.tired = true; const g2 = pkGlide(), b2 = body(20); b2.vy = -3; g2.step(b2, 1 / 60, { want: true, ground: 0, stamina: s }); expect(g2.open).toBe(false);
  });
  it("fire spreads across grass within a few seconds, more slowly into wood, never into stone; water puts it out; a burning cell lifts", () => {
    const { pkElements } = adv(), E = pkElements({ cell: 2, kindAt: (x, z) => (x >= 20 ? "stone" : x >= 14 ? "wood" : "grass") });
    expect(E.ignite(1, 1)).toBe(true); let t = 0, reached = -1; while (t < 8) { E.step(0.05); t += 0.05; if (reached < 0 && E.at(9, 1).fire > 0) reached = t; }
    expect(reached).toBeGreaterThan(0); expect(reached).toBeLessThan(5); /* 4 cells of grass in under 5 s */
    for (let i = 0; i < 400; i++) E.step(0.05); expect(E.at(21, 1).fire).toBe(0); expect(E.at(21, 1).ash).toBe(false); expect(E.at(15, 1).ash || E.at(15, 1).fire > 0).toBe(true);
    const W = pkElements({ cell: 2, kindAt: () => "grass" }); W.ignite(0, 0); W.step(0.1); expect(W.updraft(1, 1)).toBeGreaterThan(0); W.douse(1, 1, 4); expect(W.burning().length).toBe(0); expect(W.ignite(1, 1)).toBe(false); /* soaked */
  });
  it("wind carries fire faster downwind; a spark runs through touching metal only", () => {
    const { pkElements } = adv(), run = (wx) => { const E = pkElements({ cell: 2, kindAt: () => "grass", windX: wx }); E.ignite(20, 0); let t = 0; while (E.at(28, 0).fire <= 0 && t < 20) { E.step(0.05); t += 0.05; } return t; };
    expect(run(2)).toBeLessThan(run(-2));
    const M = pkElements({ cell: 2, kindAt: (x, z) => (z >= 0 && z < 2 && x >= 0 && x < 10 ? "metal" : "stone") }), got = M.spark(1, 1); expect(got.has("4,0")).toBe(true); expect(got.has("6,0")).toBe(false);
  });
  it("puts a point of interest within 200 m of every walkable point, never a foe camp by the start, and at least one viewpoint", () => {
    for (const w of ["an adventure in a green valley with ruins to explore", "a floating island kingdom where I climb, glide and solve shrines"]) {
      const { bp } = planFor(w), pois = placePois(bp, 7), s = scriptOf(bp), F = fieldOf(s), sp = bp.spawn;
      expect(pois.length).toBeGreaterThan(1); expect(pois.some((p) => p.kind === "viewpoint")).toBe(true);
      for (const p of pois) if (p.kind === "foes") expect(Math.hypot(p.x - sp.x, p.z - sp.z)).toBeGreaterThanOrEqual(60);
      let worst = 0; for (let k = 0; k < F.walk.length; k += 7) { if (!F.walk[k]) continue; const x = F.xOf(k % F.n), z = F.xOf(Math.floor(k / F.n)); worst = Math.max(worst, Math.min(...pois.map((p) => Math.hypot(p.x - x, p.z - z)))); }
      expect(worst, w).toBeLessThanOrEqual(200); }
  });
});
