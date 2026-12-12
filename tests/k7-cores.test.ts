// @ts-nocheck
/* Front K7: kit 7, the cozy farm, its cores run alone (engine/src/99991f-farm.js loaded by itself). Fails on the code before it: none of
   pkFarmState, pkFarmAnimal, pkNeighbours, pkDecor or pkFarmDay existed. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";

const K = () => new Function(fs.readFileSync("engine/src/99991f-farm.js", "utf8") + "; return { pkFarmState, pkFarmAnimal, pkNeighbours, pkDecor, pkFarmDay, PK_CROPS, PK_UPGRADES };")();
const plots = (n = 16, open = 6) => Array.from({ length: n }, (_, i) => ({ id: `plot-${i}`, x: (i % 4) * 2.6, z: Math.floor(i / 4) * 2.6, open: i < open }));

describe("front K7: the cozy farm's cores", () => {
  it("till, plant, water: a watered turnip is ripe well inside three minutes, an unwatered one still grows (slower) and never withers", () => {
    const { pkFarmState } = K(), F = pkFarmState({ seed: 5, plots: plots() });
    expect(F.plant("plot-0", "turnip")).toBe(false); /* untilled ground takes no seed */
    expect(F.till("plot-0")).toBe(true); expect(F.plant("plot-0", "turnip")).toBe(true); expect(F.water("plot-0")).toBe(true);
    expect(F.till("plot-1")).toBe(true); expect(F.plant("plot-1", "turnip")).toBe(true);
    let t = 0; const stages = new Set(); while (!F.ripe("plot-0") && t < 400) { F.step(1); t++; stages.add(F.plots[0].stage); }
    expect(t).toBeLessThan(180); expect([...stages].sort()).toEqual([0, 1, 2, 3]); expect(F.ripe("plot-1")).toBe(false);
    for (let i = 0; i < 2000; i++) F.step(1); expect(F.ripe("plot-1")).toBe(true); /* left alone for half an hour it is ripe, not dead */
    const got = F.harvest("plot-0"); expect(got.crop).toBe("turnip"); expect(F.plots[0].crop).toBe(null); expect(F.plots[0].tilled).toBe(true);
    expect(F.till("plot-9")).toBe(false); /* a closed plot cannot be tilled until bought */
  });
  it("sell, buy seeds and upgrades; more plots open four, the sprinkler waters each morning, the hoe and the can work three plots; coin never below zero", () => {
    const { pkFarmState, PK_UPGRADES } = K(), F = pkFarmState({ seed: 5, coin: 0, plots: plots() });
    expect(F.buySeed("pumpkin", 1)).toBe(false); expect(F.upgrade("sprinkler")).toBe(false); expect(F.coin).toBe(0);
    F.bag.turnip = 10; expect(F.sell()).toBe(80); expect(F.coin).toBe(80);
    expect(F.upgrade("plots")).toBe(true); expect(F.plots.filter((p) => p.open).length).toBe(10); expect(F.coin).toBe(80 - PK_UPGRADES.plots.cost);
    F.coin = 500; expect(F.upgrade("hoe")).toBe(true); expect(F.till("plot-0")).toBe(true); expect(F.plots.slice(0, 3).every((p) => p.tilled)).toBe(true);
    expect(F.upgrade("can")).toBe(true); F.seeds.turnip = 9; for (const id of ["plot-0", "plot-1", "plot-2"]) F.plant(id, "turnip"); F.water("plot-0"); expect(F.plots.slice(0, 3).every((p) => p.watered)).toBe(true);
    expect(F.upgrade("sprinkler")).toBe(true); for (const p of F.plots) p.watered = false; F.morning(); expect(F.plots.filter((p) => p.crop).every((p) => p.watered)).toBe(true);
    expect(F.buySeed("glowberry", 2)).toBe(true); expect(F.seeds.glowberry).toBe(2);
  });
  it("rare mutated crops come now and then, are worth more, and fill a collection", () => {
    const { pkFarmState, PK_CROPS } = K(), F = pkFarmState({ seed: 11, plots: plots(16, 16) }); F.seeds.turnip = 999; const muts = new Set(); let worth = 0;
    for (let round = 0; round < 40; round++) for (const p of F.plots) { F.till(p.id); F.plant(p.id, "turnip"); F.water(p.id); }
    for (let round = 0; round < 40; round++) { for (const p of F.plots) { if (!p.crop) { F.till(p.id); F.plant(p.id, "turnip"); F.water(p.id); } } F.step(60); for (const p of F.plots) { const g = F.harvest(p.id); if (g) { if (g.mutation) { muts.add(g.mutation); worth = Math.max(worth, g.worth); } } } }
    expect(muts.size).toBeGreaterThan(0); expect(worth).toBeGreaterThan(PK_CROPS.turnip.sell); expect(Object.keys(F.collection).length).toBeGreaterThan(0);
  });
  it("animals: fed once a day, a hen gives an egg and the cow milk; unfed they give nothing; the morning makes them hungry again", () => {
    const { pkFarmAnimal } = K(), hen = pkFarmAnimal({ id: "h", kind: "chicken" }), cow = pkFarmAnimal({ id: "c", kind: "cow" });
    for (let i = 0; i < 200; i++) { hen.step(1); cow.step(1); } expect(hen.collect()).toBe(null);
    expect(hen.feed()).toBe(true); expect(hen.feed()).toBe(false); expect(cow.feed()).toBe(true);
    for (let i = 0; i < 95; i++) { hen.step(1); cow.step(1); } expect(hen.collect()).toBe("egg"); expect(cow.collect()).toBe("milk");
    hen.morning(); expect(hen.fed).toBe(false);
  });
  it("neighbours: one gift a day, a liked gift gives two hearts, lines warm with hearts, the board posts three requests that pay coin and a heart", () => {
    const { pkNeighbours, pkFarmState } = K(), F = pkFarmState({ seed: 2, plots: plots() }), N = pkNeighbours({ seed: 2, list: [{ id: "n0", name: "Wren Tallow", likes: ["pumpkin"] }, { id: "n1", name: "Old Basil", likes: ["turnip"] }] });
    F.bag = { pumpkin: 2, turnip: 6, egg: 4, milk: 4, carrot: 6 }; const l0 = N.line("n0");
    expect(N.gift("n0", "pumpkin", F)).toBe(2); expect(N.gift("n0", "pumpkin", F)).toBe(0); expect(N.gift("n1", "carrot", F)).toBe(1);
    expect(N.requests.length).toBe(3); for (const r of N.requests) F.bag[r.what] = (F.bag[r.what] || 0) + r.count; const c0 = F.coin; for (const r of N.requests) expect(N.complete(r.id, F)).toBe(true); expect(F.coin).toBeGreaterThan(c0);
    for (let d = 0; d < 4; d++) { N.morning(); N.gift("n0", "pumpkin", F) || (F.bag.pumpkin = 3, N.gift("n0", "pumpkin", F)); } expect(N.tier("n0")).toBe("close"); expect(N.line("n0")).not.toBe(l0); expect(N.requests.every((r) => !r.done)).toBe(true);
  });
  it("decoration: place, turn and take away on a grid round the house, never on a blocked cell or on top of another; saved and loaded by key", () => {
    const { pkDecor } = K(), key = `k7-test-${Math.random()}`, D = pkDecor({ key, x: 0, z: 0, r: 8, blocked: (x, z) => Math.abs(x) < 2 && Math.abs(z) < 2 });
    expect(D.place("bench", 0, 0)).toBe(null); const a = D.place("bench", 3, 3); expect(a).toBeTruthy(); expect(D.place("lamp", 4, 3)).toBe(null); expect(D.place("lamp", 20, 0)).toBe(null);
    const b = D.place("fence", 5, -3); expect(D.rotate(a.id)).toBe(true); expect(D.items.find((q) => q.id === a.id).rot).toBe(1);
    const E = pkDecor({ key, x: 0, z: 0, r: 8 }); expect(E.items.map((q) => q.kind).sort()).toEqual(["bench", "fence"]); expect(E.items.find((q) => q.kind === "bench").rot).toBe(1);
    expect(D.remove(b.id)).toBe(true); expect(pkDecor({ key }).items.length).toBe(1);
  });
  it("the day resets softly by the clock or by sleeping, and the hooks run each morning", () => {
    const { pkFarmDay } = K(), Y = pkFarmDay({ length: 600 }); let mornings = 0; Y.on(() => mornings++);
    for (let i = 0; i < 599; i++) Y.step(1); expect(Y.day).toBe(1); Y.step(2); expect(Y.day).toBe(2); expect(Y.sleep()).toBe(3); expect(mornings).toBe(2); expect(Y.t).toBe(0);
  });
});
