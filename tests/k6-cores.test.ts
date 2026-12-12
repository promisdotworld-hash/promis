// @ts-nocheck
/* Front K6: kit 6, the western open world, its cores run alone (engine/src/99992a-western.js loaded by itself). Fails on the code before it:
   none of pkHorseGait, pkHorseBond, pkEncounters, pkGameAnimal, pkTracks, pkPelt, pkSteadyEye, pkHonour or pkCamp existed. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";

const K = () => new Function(fs.readFileSync("engine/src/99992a-western.js", "utf8") + "; return { pkHorseGait, pkHorseBond, pkEncounters, pkGameAnimal, pkTracks, pkPelt, pkSteadyEye, pkHonour, pkCamp, PK_GAME };")();

describe("front K6: the western kit's cores", () => {
  it("the horse's gait follows its speed (walk, trot, canter, gallop) and the hoof cadence keeps a planted hoof still at every speed", () => {
    const { pkHorseGait } = K();
    expect(pkHorseGait(0).gait).toBe("stand"); expect(pkHorseGait(1.5).gait).toBe("walk"); expect(pkHorseGait(4).gait).toBe("trot"); expect(pkHorseGait(8).gait).toBe("canter"); expect(pkHorseGait(14).gait).toBe("gallop");
    for (let v = 0.5; v <= 17; v += 0.5) { const g = pkHorseGait(v); expect(Math.abs(g.cadence * g.len - v)).toBeLessThan(1e-9); } /* a stride covers its length per beat: no slide */
  });
  it("the bond grows with riding, brushing and feeding (each at most so often), and a bonded horse is faster, calmer and hears the whistle further", () => {
    const { pkHorseBond } = K(), B = pkHorseBond({ bond: 0.1 }), top0 = B.top, calm0 = B.calm, w0 = B.whistle;
    for (let i = 0; i < 600; i++) B.ride(1, 6); const afterRide = B.bond; expect(afterRide).toBeGreaterThan(0.1);
    expect(B.brush(1000)).toBe(true); expect(B.brush(1010)).toBe(false); expect(B.brush(1061)).toBe(true); expect(B.feed(1100)).toBe(true); expect(B.feed(1110)).toBe(false);
    expect(B.bond).toBeGreaterThan(afterRide + 0.1); expect(B.top).toBeGreaterThan(top0); expect(B.calm).toBeGreaterThan(calm0); expect(B.whistle).toBeGreaterThan(w0);
    const S = pkHorseBond(); for (let i = 0; i < 40; i++) S.ride(0.5, 14); expect(S.canGallop()).toBe(false); for (let i = 0; i < 60; i++) S.ride(0.5, 3); expect(S.canGallop()).toBe(true); /* the gallop spends stamina, a walk gives it back */
  });
  it("encounters come only on a road, at most one every 2 to 3 minutes of road riding, and each has choices that move honour", () => {
    const { pkEncounters, pkHonour } = K(), E = pkEncounters({ seed: 7 }); let t = 0, last = null; const gaps = [];
    for (let i = 0; i < 60 * 60 * 20; i++) { const e = E.step(1 / 60, true, 0); t += 1 / 60; if (e) { if (last !== null) gaps.push(t - last); last = t; E.resolve(e.choices[0].id); } }
    expect(gaps.length).toBeGreaterThan(4); for (const g of gaps) { expect(g).toBeGreaterThanOrEqual(119.9); expect(g).toBeLessThanOrEqual(180.1); }
    const Off = pkEncounters({ seed: 7 }); for (let i = 0; i < 60 * 600; i++) expect(Off.step(1 / 60, false, 0)).toBe(null); /* off the road, nothing */
    const H = pkHonour(), E2 = pkEncounters({ seed: 3, min: 1, max: 1 }); let e; for (let i = 0; i < 120 && !e; i++) e = E2.step(1 / 60, true, 0); expect(e).toBeTruthy(); expect(e.choices.length).toBeGreaterThanOrEqual(2);
    const kinds = new Set(); const E3 = pkEncounters({ seed: 11, min: 1, max: 1 }); for (let i = 0; i < 6000; i++) { const x = E3.step(1 / 60, true, 0); if (x) { kinds.add(x.kind); const r = E3.resolve(x.choices[1].id); H.add(r.honour); } }
    expect([...kinds].sort()).toEqual(["ambush", "duel", "lost", "stranger"]);
  });
  it("a game animal grazes when the hero is slow and far, notices a fast or loud hero and flees away from it, and leaves tracks to follow", () => {
    const { pkGameAnimal, pkTracks } = K(), T = pkTracks(), A = pkGameAnimal({ kind: "deer", x: 0, z: 0, tracks: T });
    for (let i = 0; i < 600; i++) A.step(1 / 60, { x: 40, z: 0, speed: 1 }); expect(A.state).toBe("graze");
    for (let i = 0; i < 180; i++) A.step(1 / 60, { x: 18, z: 0, speed: 10 }); expect(A.state).toBe("flee"); expect(A.x).toBeLessThan(-3); /* away from the hero, on the far side */
    const tr = T.follow(A.x + 1, A.z, A.t, 12); expect(tr).toBeTruthy(); expect(tr.kind).toBe("deer");
    const R = pkGameAnimal({ kind: "rabbit", x: 0, z: 0 }); for (let i = 0; i < 300; i++) R.step(1 / 60, { x: 8, z: 0, speed: 1.4 }); expect(R.state).not.toBe("graze"); /* a rabbit startles at a walker close by */
  });
  it("a clean single shot gives the best pelt, worth more; Steady Eye slows time, marks up to six and fires at all of them; honour changes greetings and prices", () => {
    const { pkPelt, pkSteadyEye, pkHonour, pkCamp } = K(); const a = pkPelt("deer", 1, "heart"), b = pkPelt("deer", 1, "body"), c = pkPelt("deer", 3, "body");
    expect(a.grade).toBe(3); expect(b.grade).toBe(2); expect(c.grade).toBe(1); expect(a.worth).toBeGreaterThan(b.worth); expect(b.worth).toBeGreaterThan(c.worth);
    const S = pkSteadyEye(); expect(S.start()).toBe(true); expect(S.step(1 / 60)).toBe(0.25); for (let i = 0; i < 8; i++) S.mark("t" + i); expect(S.marks.length).toBe(6); expect(S.fire()).toEqual(["t0", "t1", "t2", "t3", "t4", "t5"]); expect(S.on).toBe(false);
    const H = pkHonour(); const plain = H.greet("keeper"), p0 = H.price; H.add(0.8); expect(H.greet("keeper")).not.toBe(plain); expect(H.price).toBeLessThan(p0); H.add(-1.7); expect(H.tier).toBe("feared"); expect(H.price).toBeGreaterThan(1);
    const C = pkCamp({ raw: 1 }), hero = { hp: 1, max: 5 }; expect(C.cook()).toBe(true); expect(C.food).toBe(1); expect(C.cook()).toBe(false); expect(C.rest(hero, {}).time).toBe(0); expect(hero.hp).toBe(5); /* day by default: resting does not move the clock */
  });
});
