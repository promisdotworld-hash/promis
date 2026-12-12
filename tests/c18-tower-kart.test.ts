// @ts-nocheck
/* C18 2026-12-01: (a) inside the clock tower the sun came down through the open top and, past the fitted shadow box, a wide patch of the
   ground floor clipped to white (LOOK-E's render). The tower is lit by its lamps: the sun keeps its colour but only a fraction of its strength.
   (b) the rivals wore helmets (LOOK-D) but the player's own driver did not. */
import { describe, it, expect, beforeAll } from "vitest";
import { loadEngine } from "./harness/engine-env.mjs";
import { planFor } from "./harness/see-world";
import { tick } from "./harness/torture-walker.mjs";
import { applyFrame } from "@/lib/visual/framing";
import { applyKit } from "@/lib/kits";
import { kitLand } from "@/lib/kits/land";
import { briefByRules } from "@/lib/creation/understand";
import { applyBlocks } from "@/lib/stage";

const TOWER = "a steampunk city built inside a giant clock tower, with rotating gear platforms you climb, brass bridges between the floors, steam vents that launch you upward and a sky-pirate boss waiting at the top";
const KART = "a kart racing game on a candy mountain track with drifting, boost pads and item boxes, cartoon style";
const MEADOW = "a quiet meadow with a few trees";
const bpOf = (w) => { const { bp } = planFor(w), k = kitLand(applyKit(applyFrame(bp, w), w), w), spec = briefByRules(w).spec; return applyBlocks(k, spec, w, 7).bp; };
const suns = (scene) => { const out = []; scene.traverse((o) => { if (o.isDirectionalLight) out.push(o); }); return out; };
let E;
beforeAll(async () => { E = await loadEngine(); }, 120000);

describe("C18: no blown-out tower floor, a helmet on the player", () => {
  it("in a clock tower the sun is clamped to a fraction of an open world's, and the clamp is applied once", async () => {
    const wo = await E.kit.blueprintWorld(planFor(MEADOW).bp, {}); await tick(4);
    const open = Math.max(...suns(globalThis.__pkScene || wo.scene).map((s) => s.intensity));
    const w = await E.kit.blueprintWorld(bpOf(TOWER), {}); await tick(4);
    const sc = globalThis.__pkScene || w.scene, s = suns(sc);
    expect(s.length).toBeGreaterThan(0);
    const tower = Math.max(...s.map((x) => x.intensity));
    expect(tower).toBeLessThanOrEqual(open * 0.4);
    expect(tower).toBeGreaterThan(0);
    const again = globalThis.pkTowerSunClamp({ sun: s[0] }); expect(again).toBe(s[0].intensity); /* a second call does not darken it further */
  }, 150000);

  it("the player's own kart driver wears a helmet, like the rivals", async () => {
    const w = await E.kit.blueprintWorld(bpOf(KART), {}); await tick(30);
    const sc = globalThis.__pkScene || w.scene; let helmets = 0, onHero = false;
    sc.traverse((o) => { if (o.name === "kart-helmet") { helmets++; let p = o.parent, seat = false; while (p) { if (p.name === "seat" || (p.userData && p.userData.kitCast === "kart-driver")) seat = true; p = p.parent; } if (!seat) onHero = true; } });
    expect(onHero).toBe(true);
    expect(helmets).toBeGreaterThanOrEqual(2);
  }, 150000);
});
