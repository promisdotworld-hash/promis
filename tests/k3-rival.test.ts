// @ts-nocheck
/* Front K3: the rival AI against a scripted average player, whole matches on the engine's cores. Fails on the code before it: pkRival and
   pkMatch did not exist. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";

const K = () => new Function(fs.readFileSync("engine/src/99995a-anime.js", "utf8") + fs.readFileSync("engine/src/99995b-fighter.js", "utf8") + "; return { pkFighter, pkMatch, pkRival };")();
const play = (lvl, seed) => { const { pkFighter, pkMatch, pkRival } = K(), a = pkFighter({ id: "a", z: -10 }), b = pkFighter({ id: "b", z: 10, face: Math.PI });
  const M = pkMatch({ a, b, ai: [pkRival(a, b, "average", seed * 7 + 1), pkRival(b, a, lvl, seed * 13 + 5)] }); let t = 0; while (!M.over && t < 400) { M.step(1 / 60); t += 1 / 60; } return { M, a, b, t }; };

describe("front K3: the rival, rounds and the match", () => {
  it("on normal the rival wins at least 20 and at most 80 percent of 30 matches against a scripted average player", () => {
    let wins = 0, ko = 0; for (let s = 1; s <= 30; s++) { const { M, b } = play("normal", s); expect(M.over).toBe(true); if (M.winner === b) wins++; ko += M.events.filter((e) => e.kind === "roundEnd" && e.ko).length; }
    expect(wins).toBeGreaterThanOrEqual(6); expect(wins).toBeLessThanOrEqual(24); expect(ko, "rounds end by knockout, not only on time").toBeGreaterThan(30);
  }, 60000);
  it("difficulty matters: hard beats easy most of the time", () => {
    let hard = 0; for (let s = 1; s <= 10; s++) { const { pkFighter, pkMatch, pkRival } = K(), a = pkFighter({ id: "a", z: -10 }), b = pkFighter({ id: "b", z: 10, face: Math.PI }), M = pkMatch({ a, b, ai: [pkRival(a, b, "easy", s), pkRival(b, a, "hard", s + 99)] }); let t = 0; while (!M.over && t < 400) { M.step(1 / 60); t += 1 / 60; } if (M.winner === b) hard++; }
    expect(hard).toBeGreaterThanOrEqual(7);
  }, 60000);
  it("the rival telegraphs a heavy smash, a beam or an ultimate before it comes, and uses the whole kit over a match", () => {
    /* C14: since LF2 pushes the two bodies apart (live: the hero stood on the rival), one seed is one sample of a changed match; the rival lands more than 10 hits in at least 4 of 5 matches, and uses its ranged kit across them */ const runs = [1, 2, 3, 4, 5].map((sd) => play("normal", sd).b.stats); expect(runs.filter((q) => q.hits > 10).length).toBeGreaterThanOrEqual(4); expect(runs.reduce((n, q) => n + q.shots + q.beams + q.blinks, 0)).toBeGreaterThan(0);
    const { pkFighter, pkRival } = K(), me = pkFighter({ id: "b", z: 1, face: Math.PI, energy: 300 }), foe = pkFighter({ id: "a", z: 0 }), ai = pkRival(me, foe, "hard", 4); let told = false;
    for (let i = 0; i < 600 && !told; i++) { ai.step(1 / 60, { clash: null, mash() {} }); if (me.tell > 0) { told = true; expect(["ult", "heavy", "beam"]).toContain(me.tellMove); expect(me.queue.length).toBe(0); } if (me.queue.length) me.queue.length = 0; }
    expect(told).toBe(true);
  });
  it("rounds: best of three with a timer; a knockout ends a round, the winner strikes a victory pose, and the next round starts reset", () => {
    const { pkFighter, pkMatch } = K(), a = pkFighter({ id: "a", z: -1.2 }), b = pkFighter({ id: "b", z: 0.3, face: Math.PI, hp: 60 }), M = pkMatch({ a, b, roundTime: 20 });
    a.cmd("L"); a.cmd("L"); for (let i = 0; i < 60; i++) M.step(1 / 60); expect(M.wins.a).toBe(1); expect(a.pose).toBe("victory");
    for (let i = 0; i < 150; i++) M.step(1 / 60); expect(M.round).toBe(2); expect(b.hp).toBe(b.maxHp); expect(b.dead).toBe(false);
    for (let i = 0; i < 60 * 21; i++) M.step(1 / 60); expect(M.wins.a + M.wins.b).toBe(2); /* round 2 ended on time */
  });
});
