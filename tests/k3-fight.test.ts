// @ts-nocheck
/* Front K3: the anime arena fighter's feel checks, run on the engine's own cores (engine/src/99995a-anime.js and 99995b-fighter.js loaded
   alone). Fails on the code before it: none of pkFighter, pkMatch, pkRival, pkImpact, pkUltimate or pkLockOn existed. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";

const K = () => new Function(fs.readFileSync("engine/src/99995a-anime.js", "utf8") + fs.readFileSync("engine/src/99995b-fighter.js", "utf8") + "; return { pkImpact, pkUltimate, pkLockOn, pkPanels, pkNameCard, pkAnimeLayer, pkFighter, pkMatch, pkRival, pkArenaProps, PKF_MOVES };")();
const run = (M, s) => { for (let i = 0; i < Math.round(s * 60); i++) M.step(1 / 60); };

describe("front K3: the anime arena fighter, feel checks", () => {
  it("a 5-hit string ending in the launcher lands on the rival, sends it up, and air hits keep it up (a juggle)", () => {
    const { pkFighter, pkMatch, pkRival } = K(), a = pkFighter({ id: "a", z: -1.2, face: 0 }), b = pkFighter({ id: "b", z: 0.3, face: Math.PI });
    const M = pkMatch({ a, b, ai: [pkRival(b, a, "dummy", 1)] }); for (const c of ["L", "L", "L", "L", "H"]) a.cmd(c); run(M, 2);
    expect(a.stats.hits).toBe(5); expect(a.stats.launches).toBe(1); expect(b.hp).toBeLessThan(b.maxHp - 200);
    const airs = M.events.filter((e) => e.kind === "hit").map((e) => e.combo); expect(Math.max(...airs)).toBe(5);
    const { pkFighter: F2, pkMatch: M2f } = K(), c = F2({ id: "a", z: -1.2, face: 0 }), d = F2({ id: "b", z: 0.3, face: Math.PI }), N = M2f({ a: c, b: d });
    for (const x of ["L", "L", "H"]) c.cmd(x); run(N, 0.9); expect(d.air).toBe(true); c.cmd("jump"); c.cmd("dash"); c.cmd("L"); c.cmd("L"); run(N, 1.6);
    expect(c.stats.airHits).toBeGreaterThanOrEqual(2); expect(d.juggle === 0 || d.grounded).toBe(true); /* it comes down in the end */
  });
  it("hit-stop is 60 to 80 ms for every kind of hit; heavy hits flash impact frames, light ones do not", () => {
    const { pkImpact } = K(), I = pkImpact(); for (const k of ["light", "heavy", "launch", "ult", "parry"]) { const h = I.hit(k, k === "heavy" ? 1.5 : 1); expect(h.stop).toBeGreaterThanOrEqual(0.06); expect(h.stop).toBeLessThanOrEqual(0.08); }
    expect(I.hit("light").frames).toBe(0); expect(I.hit("heavy", 1.5).frames).toBeGreaterThanOrEqual(1); expect(I.hit("ult").frames).toBe(3);
    const { pkFighter, pkMatch } = K(), a = pkFighter({ id: "a", z: -1.2 }), b = pkFighter({ id: "b", z: 0.3, face: Math.PI }), M = pkMatch({ a, b }); a.cmd("L"); let i = 0; while (!M.events.some((e) => e.kind === "hit") && i++ < 30) M.step(1 / 60);
    const ev = M.events.find((e) => e.kind === "hit"); expect(ev.stop).toBeGreaterThanOrEqual(0.06); expect(ev.stop).toBeLessThanOrEqual(0.08);
    const t0 = a.at; M.step(1 / 60); expect(a.at).toBe(t0); /* the world holds still during the hit-stop */
  });
  it("a beam clash resolves by mashing: a hard masher wins fast, an even clash still ends within 5 s", () => {
    for (const [ra, rb, max] of [[10, 0, 2.5], [8, 8, 5], [6, 9, 5]]) {
      const { pkFighter, pkMatch } = K(), a = pkFighter({ id: "a", z: -10, energy: 300 }), b = pkFighter({ id: "b", z: 10, face: Math.PI, energy: 300 }), M = pkMatch({ a, b });
      a.cmd("beam"); b.cmd("beam"); let t = 0, x = 0, y = 0, seen = false; while (t < 8 && !M.lastClash) { M.step(1 / 60); t += 1 / 60; if (M.clash) { seen = true; x += ra / 60; y += rb / 60; while (x >= 1) { x--; M.mash(a); } while (y >= 1) { y--; M.mash(b); } } }
      expect(seen, "the beams meet in a clash").toBe(true); expect(M.lastClash.t).toBeLessThanOrEqual(max); if (ra > rb + 1) expect(M.lastClash.winner).toBe("a"); if (rb > ra + 1) expect(M.lastClash.winner).toBe("b");
    }
  });
  it("an ultimate plays in under 4 s with a cut-in first, lands once, and can be skipped", () => {
    const { pkUltimate, pkFighter, pkMatch } = K(), u = pkUltimate(); expect(u.phase).toBe("cutin"); let t = 0; while (!u.done) { u.step(1 / 60); t += 1 / 60; } expect(t).toBeLessThan(4); expect(u.hit).toBe(true);
    const s = pkUltimate(); s.step(0.3); s.skip(); expect(s.done && s.skipped && s.hit).toBe(true);
    const a = pkFighter({ id: "a", z: -6, energy: 300 }), b = pkFighter({ id: "b", z: 6, face: Math.PI }), M = pkMatch({ a, b }); a.cmd("ult"); run(M, 4.2);
    expect(a.stats.ults).toBe(1); expect(b.hp).toBeLessThanOrEqual(b.maxHp - 320); expect(a.energy).toBeLessThanOrEqual(8); /* spent all 300; the landing hit gives back a little */ expect(M.events.filter((e) => e.kind === "hit" && e.move === "ult").length).toBe(1);
  });
  it("a perfect dodge slows the world, a parry staggers the attacker, energy fills from hits and the charge stance", () => {
    const { pkFighter, pkMatch } = K(), a = pkFighter({ id: "a", z: -1.2 }), b = pkFighter({ id: "b", z: 0.3, face: Math.PI }), M = pkMatch({ a, b });
    a.cmd("L"); M.step(1 / 60); b.cmd("dodge"); run(M, 0.3); expect(b.stats.perfect).toBe(1); expect(M.events.some((e) => e.kind === "perfect")).toBe(true);
    const c = pkFighter({ id: "a", z: -1.2 }), d = pkFighter({ id: "b", z: 0.3, face: Math.PI }), N = pkMatch({ a: c, b: d }); c.cmd("H"); for (let i = 0; i < 8; i++) N.step(1 / 60); d.cmd("parry"); run(N, 0.4);
    expect(d.stats.parries).toBe(1); expect(d.hp).toBe(d.maxHp); expect(N.events.some((e) => e.kind === "parry")).toBe(true);
    const e = pkFighter({ id: "a", z: -20 }), f = pkFighter({ id: "b", z: 20, face: Math.PI }), P = pkMatch({ a: e, b: f }); e.cmd({ c: "charge", dur: 1 }); run(P, 1.1); expect(e.energy).toBeGreaterThan(50);
  });
  it("movement: dash, a double jump, flight that rises and dives, the Afterstep to the foe's back, a run along a wall, Overdrive with a timer", () => {
    const { pkFighter, pkMatch } = K(), a = pkFighter({ id: "a", z: -12, energy: 300 }), b = pkFighter({ id: "b", z: 12, face: Math.PI }), M = pkMatch({ a, b, props: [{ id: "wall-0", kind: "wall", x: 1.6, z: -8, r: 1, h: 6, hp: 600 }] });
    const z0 = a.z; a.cmd("dash"); run(M, 0.3); expect(a.z - z0).toBeGreaterThan(2.5);
    a.cmd("jump"); run(M, 0.15); const y1 = a.y; a.cmd("jump"); run(M, 0.15); expect(a.y).toBeGreaterThan(y1); run(M, 1.5); expect(a.grounded).toBe(true);
    a.cmd("fly"); run(M, 0.2); a.cmd("rise"); run(M, 0.4); const hy = a.y; expect(hy).toBeGreaterThan(1.5); a.cmd("dive"); run(M, 0.2); expect(a.y).toBeLessThan(hy); a.cmd("fly"); run(M, 1.5);
    const bf = b.face; a.cmd("blink"); M.step(1 / 60); const behind = (a.x - b.x) * Math.sin(bf) + (a.z - b.z) * Math.cos(bf); expect(behind).toBeLessThan(0); expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(2.6);
    const c = pkFighter({ id: "a", x: 0.4, z: -8.4 }), d = pkFighter({ id: "b", x: 0.4, z: 4, face: Math.PI }), N = pkMatch({ a: c, b: d, props: [{ id: "wall-0", kind: "wall", x: 1.6, z: -8, r: 1, h: 6, hp: 600 }] }); c.cmd("dash"); run(N, 0.05); expect(c.stats.wallRuns).toBe(1);
    a.energy = 300; a.cmd("transform"); run(M, 0.05); expect(a.overdrive).toBeGreaterThan(9); run(M, 10.2); expect(a.overdrive).toBe(0);
  });
  it("lock-on picks the foe in front, switches round the circle, and drops low and wide for a big move", () => {
    const { pkLockOn } = K(), L = pkLockOn(), me = { x: 0, y: 0, z: 0, face: 0 }, t1 = { x: 0, z: 10 }, t2 = { x: 10, z: 0 }, t3 = { x: 0, z: -10 };
    expect(L.pick(me, [t1, t2, t3])).toBe(t1); const n1 = L.next(me, [t1, t2, t3]); expect(n1).not.toBe(t1);
    const c0 = L.camera(me, t1, false), c1 = L.camera(me, t1, true); expect(c1.y).toBeLessThan(c0.y); expect(Math.hypot(c1.x, c1.z)).toBeGreaterThan(Math.hypot(c0.x, c0.z));
  });
});
