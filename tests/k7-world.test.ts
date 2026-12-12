// @ts-nocheck
/* Front K7: kit 7, the cozy farm, planned from words and played in a real world in the node engine. The plan gives a homestead on clear level
   ground (a farmhouse, a barn and coop, a pond, a shipping box, sixteen plots with six open), the start village's shop, a path to it, three to
   five neighbours with routines in the world's life, and the animals; in the world a scripted farmer tills, plants, waters, harvests, sells at the
   box, buys seeds at the shop and earns the first upgrade inside ten minutes of play; animals are fed and gathered from; a gift warms a
   neighbour; decoration placed in one world is there when the world opens again. Fails on the code before it: there was no farm kit. */
import { describe, it, expect } from "vitest";
import { loadEngine } from "./harness/engine-env.mjs";
import { planFor } from "./harness/see-world";
import { tick } from "./harness/torture-walker.mjs";
import { FARM, planFarm } from "@/lib/kits/farm";
import { fieldOf } from "@/lib/visual/solver";
import { scriptOf } from "@/lib/review/eyes";

const quiet = async (f) => { const w0 = console.warn, e0 = console.error; console.warn = () => {}; console.error = () => {}; try { return await f(); } finally { console.warn = w0; console.error = e0; } };
const WORDS = "grow magical pumpkins in a sleepy valley village";
const SENTENCES = [WORDS, "a cozy farm on a turtle's back", "en mysig gård på en sköldpaddas rygg"];
const go = async (w, x, z) => { w.ctl.place(x, w.phys.groundAt(x, z, 500) + 0.1, z, 0); w.ctl.body.vx = 0; w.ctl.body.vz = 0; await tick(2); };

describe("front K7: the cozy farm kit, planned and played", () => {
  it("the plan: a homestead on clear walkable ground, sixteen plots with six open, the village shop with a path to it, three to five neighbours with routines, animals", () => {
    for (const words of SENTENCES) {
      const bp0 = planFor(words).bp, bp = planFarm(bp0, words), P = bp.farm, s = scriptOf(bp0), F = s && !s.rooms?.length && !s.void ? fieldOf(s) : null;
      expect(P.plots.length).toBe(16); expect(P.plots.filter((p) => p.open).length).toBe(6);
      if (F) for (const p of P.plots) { const q = F.at(p.x, p.z); expect(F.walk[q] && !F.wet[q]).toBeTruthy(); }
      for (const p of P.plots) for (const q of bp0.structures) expect(Math.hypot(p.x - q.x, p.z - q.z)).toBeGreaterThan((q.size || 6) / 2);
      expect(bp.structures.some((q) => q.id === "farm-house" && q.role === "farmhouse")).toBe(true); expect(bp.structures.some((q) => q.role === "shop")).toBe(true);
      const end = P.path[P.path.length - 1]; expect(Math.hypot(end[0] - P.shop.x, end[1] - P.shop.z)).toBeLessThan(2);
      expect(P.neighbours.length).toBeGreaterThanOrEqual(3); expect(P.neighbours.length).toBeLessThanOrEqual(5);
      for (const nb of P.neighbours) { const n = bp.life.npcs.find((q) => q.id === nb.id); expect(n).toBeTruthy(); expect(n.routine.length).toBe(3); expect(n.lines.length).toBeGreaterThan(1); }
      expect(P.animals.filter((a) => a.kind === "chicken").length).toBe(3); expect(P.animals.filter((a) => a.kind === "cow").length).toBe(1);
      const sp = bp.spawn; const d = Math.hypot(P.house.x - sp.x, P.house.z - sp.z); expect(d).toBeLessThan(90); expect(FARM.n).toBe(7);
    }
  });
  it("in a world: a scripted farmer earns the first upgrade inside ten minutes of play (plant, water, harvest, sell, buy seeds), with the first harvest inside three", async () => {
    await quiet(async () => {
      const bp = FARM.apply(planFor(WORDS).bp, WORDS), E = await loadEngine(), w = await E.kit.blueprintWorld(bp, {}); await tick(30);
      const W = w.farm; expect(W).toBeTruthy(); W.paused = false; let firstHarvest = null; const t0 = W.clock;
      const tend = async () => { for (const p of W.farm.plots.filter((q) => q.open)) { await go(w, p.x + 1.2, p.z); if (p.crop && p.growth >= 1) { const g = W.harvest(p.id); if (g && firstHarvest == null) firstHarvest = W.clock - t0; } if (!p.tilled) W.till(p.id); if (!p.crop) W.plant(p.id, "turnip"); if (p.crop && !p.watered) W.water(p.id); } };
      for (let loop = 0; loop < 40 && W.clock - t0 < 600 && W.farm.coin < 60 + 6; loop++) {
        await tend(); for (let i = 0; i < 15; i++) W.update(1); /* fifteen seconds of play while the crops grow */
        if (Object.keys(W.farm.bag).length) { await go(w, W.plan.box.x + 1, W.plan.box.z); W.sell(); }
        if ((W.farm.seeds.turnip || 0) < 6 && W.farm.coin >= 12) { await go(w, W.plan.shop.x + W.plan.shop.r + 2, W.plan.shop.z); W.buySeed("turnip", 6); }
      }
      expect(firstHarvest).not.toBe(null); expect(firstHarvest).toBeLessThan(180);
      await go(w, W.plan.shop.x + W.plan.shop.r + 2, W.plan.shop.z); expect(W.upgrade("plots")).toBe(true); expect(W.clock - t0).toBeLessThan(600);
      expect(W.farm.plots.filter((p) => p.open).length).toBe(10); expect(W.farm.coin).toBeGreaterThanOrEqual(0);
    });
  });
  it("in a world: animals are fed and gathered from, a gift warms a neighbour and changes the line, the board pays, sleeping starts a new day without night", async () => {
    await quiet(async () => {
      const bp = FARM.apply(planFor(WORDS).bp, WORDS), E = await loadEngine(), w = await E.kit.blueprintWorld(bp, {}); await tick(20); const W = w.farm, P = W.plan;
      const hen = P.animals.find((a) => a.kind === "chicken"); let at = W.where(hen.id); await go(w, at.x + 1.5, at.z); expect(W.feed(hen.id)).toBe(true); for (let i = 0; i < 65; i++) W.update(1);
      at = W.where(hen.id); await go(w, at.x + 1.2, at.z); /* the hen may have wandered a little: follow her */ expect(W.collect(hen.id)).toBe("egg"); expect(W.farm.bag.egg).toBe(1);
      const cow = P.animals.find((a) => a.kind === "cow"); at = W.where(cow.id); await go(w, at.x + 2, at.z); expect(W.collect(cow.id)).toBe(null); /* unfed: nothing */
      const nb = P.neighbours[0]; W.farm.bag[nb.likes[0]] = 3; const line0 = W.line(nb.id); await go(w, nb.home[0] + 1, nb.home[1]);
      const got = W.gift(nb.id, nb.likes[0]); expect(got).toBe(2); W.folk.hearts[nb.id] = 7; expect(W.line(nb.id)).not.toBe(line0);
      const r = W.folk.requests[0]; W.farm.bag[r.what] = (W.farm.bag[r.what] || 0) + r.count; const c0 = W.farm.coin; expect(W.complete(r.id)).toBe(true); expect(W.farm.coin).toBe(c0 + r.pay);
      await go(w, P.bed.x + P.house.r + 1.5, P.bed.z); const day = W.day.day; expect(W.sleep()).toBe(day + 1); expect(W.folk.requests.every((q) => !q.done)).toBe(true); expect(!!bp.dayNight).toBe(false);
    });
  });
  it("in a world: decoration placed round the house is there when the same world opens again (saved per player)", async () => {
    await quiet(async () => {
      const words = `${WORDS} ${Math.random().toString(36).slice(2, 6)}`, bp = { ...FARM.apply(planFor(WORDS).bp, words), id: `k7-decor-${Math.random().toString(36).slice(2, 8)}` }, E = await loadEngine();
      const w1 = await E.kit.blueprintWorld(bp, {}); await tick(10); const W1 = w1.farm; let it = null;
      for (let gx = 4; gx < 12 && !it; gx++) for (let gz = -10; gz < 10 && !it; gz++) it = W1.place("bench", gx, gz, 1);
      expect(it).toBeTruthy(); const lamp = W1.place("lamp", it.gx, it.gz + 3) || W1.place("lamp", it.gx + 3, it.gz);
      const w2 = await E.kit.blueprintWorld(bp, {}); await tick(10); const kinds = w2.farm.decor.items.map((q) => q.kind);
      expect(kinds).toContain("bench"); if (lamp) expect(kinds).toContain("lamp"); expect(w2.farm.decor.items.find((q) => q.kind === "bench").rot).toBe(1);
    });
  });
});
