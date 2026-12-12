// @ts-nocheck
/* Front POLISH-B: the towers' leftovers from K8. Hard is a real step up: a scripted good placement still wins hard in at least half the
   seeds on every map tried but loses lives doing it, and a bad one always loses; the opening view frames every lane, its gate and what is
   defended, then hands back to the play camera when the hero walks off; a click lands on the pad (or tower) under the pointer, raised or
   sunken, every time. Fails on the code before it: hard was won with no life lost on every map and seed, the opening was the iso follow view
   around the hero (the gates far off screen), and a click was read on a flat plane at the hero's height. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { loadEngine } from "./harness/engine-env.mjs";
import { planFor } from "./harness/see-world";
import { tick } from "./harness/torture-walker.mjs";
import { TOWERS, makeTowers } from "@/lib/kits/towers";

const K = () => new Function(fs.readFileSync("engine/src/99990t-towers.js", "utf8") + "; return { pkTowersSim, pkTowersBot };")();
const quiet = async (f) => { const w0 = console.warn, e0 = console.error; console.warn = () => {}; console.error = () => {}; try { return await f(); } finally { console.warn = w0; console.error = e0; } };
const MAPS = ["defend the crystal from goblins in a canyon", "försvara kristallen mot troll i en kanjon", "hold the castle gate against waves of skeletons"];
const SEEDS = [1, 2, 3, 4, 5, 6];

describe("front POLISH-B: the towers", () => {
  it("hard: a good placement wins at least half the seeds on every map but pays lives for it; a bad one always loses", () => {
    const E = K(); let lost = 0;
    for (const w of MAPS) { const T = makeTowers(planFor(w).bp, w).towers; let wins = 0;
      for (const seed of SEEDS) for (const plan of ["good", "bad"]) { const S = E.pkTowersSim({ lanes: T.lanes, spots: T.spots, core: T.core, seed, difficulty: "hard" }), bot = E.pkTowersBot(S, plan); while (!S.over && S.t < 3000) { bot(0.1); S.step(0.1); }
        if (plan === "good") { if (S.won) wins++; lost += 20 - S.lives; } else expect(S.won, `${w} bad seed ${seed}`).toBe(false); }
      expect(wins, w).toBeGreaterThanOrEqual(SEEDS.length / 2); }
    expect(lost).toBeGreaterThanOrEqual(30);
  }, 170000);

  it("in a world: the opening view frames all lanes, gates and the core; a click on each pad picks that pad; walking off gives the play camera back", async () => { await quiet(async () => {
    for (const words of [MAPS[1], MAPS[2]]) {
      const bp = TOWERS.apply(planFor(words).bp, words), E = await loadEngine(), w = await E.kit.blueprintWorld(bp, {}); await tick(4); const W = w.towers, cam = w.camera, T3 = E.THREE || globalThis.THREE; expect(W.overview).toBe(true);
      cam.updateMatrixWorld(); const V = new T3.Vector3();
      for (const [x, y, z] of W.framePoints()) { V.set(x, y, z).project(cam); expect(Math.abs(V.x), words).toBeLessThanOrEqual(1); expect(Math.abs(V.y), words).toBeLessThanOrEqual(1); expect(V.z).toBeLessThan(1); }
      /* clicks: the middle of each pad's top, and a point 1 m in from its rim, through the real pointer path */
      const Wd = 1280, Hd = Math.round(1280 / (cam.aspect || 16 / 9)), canvas = { tagName: "CANVAS", getBoundingClientRect: () => ({ left: 0, top: 0, width: Wd, height: Hd }) };
      const click = (x, y, z) => { V.set(x, y, z).project(cam); globalThis.dispatchEvent({ type: "pointerdown", button: 0, target: canvas, clientX: (V.x + 1) / 2 * Wd, clientY: (1 - V.y) / 2 * Hd, preventDefault() {}, stopPropagation() {} }); return W.clicked; };
      let tried = 0;
      for (let i = 0; i < W.spotMeshes.length; i++) { const m = W.spotMeshes[i], p = m.position, sp = W.sim.spots[i]; const top = p.y + 0.13;
        for (const [ox, oz] of [[0, 0], [0.5, 0], [0, -0.5]]) { V.set(p.x + ox, top, p.z + oz).project(cam); if (Math.abs(V.x) > 0.98 || Math.abs(V.y) > 0.98) continue; tried++; const got = click(p.x + ox, top, p.z + oz); expect(got && got.spot, `${words} pad ${i}`).toBe(sp.i); } }
      expect(tried).toBeGreaterThanOrEqual(W.spotMeshes.length * 2);
      /* the hero walks off: the play camera comes back */
      const b = w.ctl.body; w.ctl.place(b.x + 4, w.phys.groundAt(b.x + 4, b.z, 500) + 0.1, b.z, w.ctl.yaw); await tick(3); expect(W.overview).toBe(false); await tick(60); expect(cam.position.distanceTo(new T3.Vector3(b.x, b.y, b.z))).toBeLessThan(W.ovDist * 0.8);
    }
  }); }, 160000);
});
