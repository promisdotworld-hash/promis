// @ts-nocheck
/* Front K8: kit 8, tower defence, played headless on the engine's own core (engine/src/99990t-towers.js loaded alone) on lanes the kit lays
   over real planned worlds. Towers only ever hit what is within their range; a good placement (pkTowersBot "good") survives 20 waves on normal;
   a bad one (bolts only, on the spots that cover least, never upgraded) loses before wave 15; 200 foes step within the frame budget with no
   growth of the pools; tiers, branches, targeting, selling, the early call and the wave preview work. Fails on the code before it: the engine
   had no tower defence. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { planFor } from "./harness/see-world";
import { makeTowers } from "@/lib/kits/towers";

const K = () => new Function(fs.readFileSync("engine/src/99990t-towers.js", "utf8") + "; return { pkTowersSim, pkTowersBot, pkTdWave, PK_TD_TOWERS, PK_TD_KINDS };")();
const PLANS = new Map();
const plan = (w) => { if (!PLANS.has(w)) PLANS.set(w, makeTowers(planFor(w).bp, w).towers); return PLANS.get(w); };
const SENTENCES = ["defend the crystal from goblins in a canyon", "försvara kristallen mot troll i en kanjon", "hold the castle gate against waves of skeletons"];
function play(E, T, plan, seed, onStep) { const S = E.pkTowersSim({ lanes: T.lanes, spots: T.spots, core: T.core, seed }), bot = E.pkTowersBot(S, plan); while (!S.over && S.t < 3000) { bot(0.1); S.step(0.1); if (onStep) onStep(S); } return S; }

describe("front K8: tower defence, headless", () => {
  it("towers only ever hit what is within their range", () => {
    const E = K(), T = plan(SENTENCES[0]); let hits = 0;
    play(E, T, "good", 3, (S) => { const h = S.events.hits; for (let k = 0; k < h.length; k += 4) { hits++; expect(h[k + 2]).toBeLessThanOrEqual(h[k + 3] + 1e-3); } });
    expect(hits).toBeGreaterThan(300);
  }, 120000);

  it("a good placement survives 20 waves on normal, in every world and seed tried", () => {
    const E = K();
    for (const w of SENTENCES) for (const seed of [1, 2, 3]) { const S = play(E, plan(w), "good", seed); expect(S.won, `${w} seed ${seed}: wave ${S.wave}, lives ${S.lives}`).toBe(true); expect(S.wave).toBe(20); }
  }, 170000);

  it("a bad placement (bolts only, the spots that cover least, never upgraded) loses before wave 15", () => {
    const E = K();
    for (const w of SENTENCES) for (const seed of [1, 2, 3]) { const S = play(E, plan(w), "bad", seed); expect(S.won).toBe(false); expect(S.wave, `${w} seed ${seed}`).toBeLessThan(15); }
  }, 170000);

  it("200 foes step within the frame budget, and the pools never grow", () => {
    const E = K(), T = plan(SENTENCES[2]), S = E.pkTowersSim({ lanes: T.lanes, spots: T.spots, core: T.core, seed: 9, gold: 1e6 });
    T.spots.forEach((p, i) => S.build(i, E.PK_TD_KINDS[i % 5]));
    const before = S.MF; for (let k = 0; k < 200; k++) S._spawn(k % 4, k % T.lanes.length, (k % 40) * 1.5); for (const tw of S.towers) tw.cd = 99;
    for (let k = 0; k < 10; k++) S.step(1 / 60); expect(S.alive).toBeGreaterThanOrEqual(190);
    for (const tw of S.towers) tw.cd = 0; const t0 = performance.now(); for (let k = 0; k < 120; k++) S.step(1 / 60); const per = (performance.now() - t0) / 120;
    expect(per).toBeLessThan(3); expect(S.MF).toBe(before); expect(S.fx.length).toBe(before);
  });

  it("tiers, branches, targeting, selling, the early call and the preview", () => {
    const E = K(), T = plan(SENTENCES[2]), S = E.pkTowersSim({ lanes: T.lanes, spots: T.spots, core: T.core, seed: 4 });
    const g0 = S.gold, tw = S.build(0, "bolt"); expect(tw).toBeTruthy(); expect(S.gold).toBe(g0 - 70); expect(S.build(0, "frost")).toBe(null);
    const r1 = S.stats(tw).range; S.gold = 1000; expect(S.upgrade(tw.id)).toBe(true); expect(tw.tier).toBe(2); expect(S.stats(tw).range).toBeGreaterThan(r1);
    expect(S.upgrade(tw.id)).toBe(false); /* tier 3 needs a branch */ expect(S.upgrade(tw.id, "a")).toBe(true); expect(tw.branch).toBe("a"); expect(S.stats(tw).range).toBeGreaterThan(r1 + 5);
    expect(S.setTarget(tw.id)).toBe("strong"); expect(S.setTarget(tw.id)).toBe("close"); expect(S.setTarget(tw.id, "first")).toBe("first");
    const paid = tw.paid, gs = S.gold; expect(S.sell(tw.id)).toBe(Math.round(paid * 0.7)); expect(S.gold).toBe(gs + Math.round(paid * 0.7)); expect(S.spots[0].tower).toBe(-1);
    /* the early call pays for the time left in the break */
    const pv = S.preview(); expect(pv.wave).toBe(1); expect(pv.runner).toBeGreaterThan(0); const g1 = S.gold, b = S.callEarly(); expect(b).toBeGreaterThan(30); expect(S.gold).toBe(g1 + b); expect(S.wave).toBe(1);
    /* waves grow, flyers from wave 5, a boss at 10, two at 20 */
    expect(E.pkTdWave(5).flyer).toBeGreaterThan(0); expect(E.pkTdWave(4).flyer).toBe(0); expect(E.pkTdWave(10).boss).toBe(1); expect(E.pkTdWave(20).boss).toBe(2);
    expect(E.pkTdWave(18).runner + E.pkTdWave(18).armoured).toBeGreaterThan(E.pkTdWave(3).runner + E.pkTdWave(3).armoured);
  });

  it("the mortar cannot hit flyers, and a splitter leaves two shards", () => {
    const E = K(), T = plan(SENTENCES[2]), S = E.pkTowersSim({ lanes: T.lanes, spots: T.spots, core: T.core, seed: 5, gold: 1e4 });
    const tw = S.build(0, "splash"), i = S._spawn(2, 0, 0); S.fs[i] = 0; for (let k = 0; k < 600 && S.falive[i]; k++) S.step(1 / 30);
    expect(tw.dealt).toBe(0);
    const S2 = E.pkTowersSim({ lanes: T.lanes, spots: T.spots, core: T.core, seed: 6, gold: 1e4 }), bell = S2.build(0, "frost"), j = S2._spawn(3, 0, 0); S2.fhp[j] = 0.1;
    let shards = 0; for (let k = 0; k < 3000 && !S2.kills; k++) { S2.step(1 / 30); if (S2.kills) for (let q = 0; q < S2.MF; q++) if (S2.falive[q] && S2.ftype[q] === 5) shards++; }
    expect(S2.kills).toBe(1); expect(shards).toBe(2); /* the splitter's slot is taken by one of its shards */ expect(bell.dealt).toBeGreaterThan(0);
  });
});
