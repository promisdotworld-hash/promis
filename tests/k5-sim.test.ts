// @ts-nocheck
/* Front K5: kit 5, the survivors-like horde, played headless on the engine's own core (engine/src/99993a-horde.js loaded alone). An average
   player (pkHordeBot at skill 0.6) survives the first 3 minutes and dies before 15 more often than not on normal; level-ups come every 30 to
   60 s in the first 5 minutes; 300 foes and their shots step within the frame budget with no growth of the pools; evolutions, the boss and
   dawn, the revive and the boosts work. Fails on the code before it: the engine had no horde. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";

const K = () => new Function(fs.readFileSync("engine/src/99993a-horde.js", "utf8") + "; return { pkHordeSim, pkHordeBot, pkHordeNext, pkHordeRate, pkHordeCap, pkHordeBuy, PK_HORDE_BOOSTS, PK_HORDE_WEAPONS, PK_HORDE_EVOS };")();
const BLOCKS = [{ x: 10, z: 5, r: 2 }, { x: -12, z: -8, r: 2.5 }, { x: 4, z: -18, r: 1.8 }];
function run(E, seed, skill = 0.6, dt = 1 / 20, extra = {}) {
  const S = E.pkHordeSim({ R: 50, seed, ownHero: true, blocks: BLOCKS, ...extra }), bot = E.pkHordeBot(S, skill, seed);
  while (!S.over && S.t < 900) { bot(dt); S.step(dt); }
  return S;
}

describe("front K5: the horde, headless", () => {
  it("an average player survives the first 3 minutes and dies before 15 more often than not, on normal", () => {
    const E = K(), runs = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((s) => run(E, s));
    const past3 = runs.filter((S) => S.t >= 180).length, died = runs.filter((S) => S.over && !S.won && S.t < 900).length;
    expect(past3).toBeGreaterThan(5); expect(died).toBeGreaterThan(5);
    for (const S of runs) { expect(S.kills).toBeGreaterThan(50); expect(S.summary().coins).toBeGreaterThan(0); }
  }, 120000);

  it("level-ups come every 30 to 60 s in the first 5 minutes", () => {
    const E = K(); const meds = [];
    for (const s of [1, 2, 3, 4, 5, 6, 7, 8]) { const S = run(E, s), u = S.levelUps.filter((t) => t < 300); if (u.length < 3) continue; const iv = u.map((t, i) => (i ? t - u[i - 1] : t)).sort((a, b) => a - b); meds.push(iv[iv.length >> 1]); expect(u[0]).toBeGreaterThan(15); expect(u[0]).toBeLessThan(75); }
    expect(meds.length).toBeGreaterThan(5); const all = meds.sort((a, b) => a - b), m = all[all.length >> 1]; expect(m).toBeGreaterThanOrEqual(25); expect(m).toBeLessThanOrEqual(60);
  }, 120000);

  it("300 foes and their shots step within the frame budget, and the pools never grow", () => {
    const E = K(), S = E.pkHordeSim({ R: 50, seed: 3, ownHero: true, blocks: BLOCKS, meta: { hp: 5 } });
    S.weapons.push({ id: "seeker", lvl: 5, cd: 0, evo: false, ang: 0 }, { id: "orbit", lvl: 5, cd: 0, evo: false, ang: 0 }, { id: "spark", lvl: 5, cd: 0, evo: false, ang: 0 });
    for (let i = 0; i < 300; i++) { const a = i * 2.39996, d = 8 + (i % 40); S._spawn(i % 4, Math.cos(a) * d, Math.sin(a) * d); }
    expect(S.alive).toBe(300); const lens = [S.fx.length, S.px.length, S.ex.length, S.gx.length];
    S.hero.hp = 1e9; S.hero.maxHp = 1e9; let ms = 0, n = 0; const dt = 1 / 60;
    for (let k = 0; k < 240; k++) { while (S.alive < 300) { const a = k * 1.3 + S.alive, d = 20 + (S.alive % 20); S._spawn(S.alive % 4, Math.cos(a) * d, Math.sin(a) * d); } S.pending = null; S.paused = false; const t0 = process.hrtime.bigint(); S.step(dt); const e = Number(process.hrtime.bigint() - t0) / 1e6; if (k >= 20) { ms += e; n++; } }
    const avg = ms / n; console.log(`[k5] 300 foes: ${avg.toFixed(3)} ms a step (node)`); expect(avg).toBeLessThan(4);
    expect([S.fx.length, S.px.length, S.ex.length, S.gx.length]).toEqual(lens); expect(S.alive).toBeLessThanOrEqual(S.MF);
  }, 60000);

  it("a maxed weapon with its maxed partner evolves; the boss comes at 10:00 and dawn ends the run at 15:00", () => {
    const E = K(), S = E.pkHordeSim({ R: 50, seed: 5, ownHero: true, boss: 6, dawn: 12 });
    S.weapons[0].lvl = 5; S.passives.swift = 3; S.xp = S.next - 1; S.hero.hp = 1e9; S.hero.maxHp = 1e9;
    S._spawn(0, 0.8, 0); S.step(0.05); let k = 0; while (!S.pending && k++ < 400) { S._spawn(0, 1.5, 0.5); S.step(0.05); }
    expect(S.pending).toBeTruthy(); const evo = S.pending.findIndex((c) => c.kind === "evo"); expect(evo).toBe(0); expect(S.pending[0].name).toBe(E.PK_HORDE_EVOS.comet);
    S.choose(0); expect(S.weapons[0].evo).toBe(true);
    k = 0; while (!S.over && k++ < 2000) { if (S.pending) S.choose(0); S.step(0.05); }
    expect(S.bossUp).toBe(true); expect(S.over).toBe(true); expect(S.won).toBe(true); expect(S.summary().weapons[0]).toBe("Comet Tail");
  }, 30000);

  it("the revive gives one more go; coins buy boosts that make the next run stronger", () => {
    const E = K(); const S = E.pkHordeSim({ R: 50, seed: 2, ownHero: true, meta: { revive: 1 } });
    S.hero.hp = 3; S.hero.inv = 0; S._spawn(0, 0.3, 0); let k = 0; while (!S.revived && k++ < 200) S.step(0.05);
    expect(S.revived).toBe(true); expect(S.over).toBe(false); expect(S.hero.hp).toBeGreaterThan(0);
    const meta = { coins: 100, hp: 0, speed: 0, magnet: 0, revive: 0 }; expect(E.pkHordeBuy(meta, "hp")).toBe(true); expect(meta.hp).toBe(1); expect(meta.coins).toBe(80);
    expect(E.pkHordeBuy(meta, "revive")).toBe(true); expect(E.pkHordeBuy(meta, "revive")).toBe(false); expect(E.pkHordeBuy({ coins: 1 }, "speed")).toBe(false);
    const plain = E.pkHordeSim({ seed: 1 }), boosted = E.pkHordeSim({ seed: 1, meta: { hp: 5 } }); expect(boosted.hero.maxHp).toBeGreaterThan(plain.hero.maxHp);
  });

  it("foes walk round a block on the flow field instead of pressing into it", () => {
    const E = K(), S = E.pkHordeSim({ R: 50, seed: 9, ownHero: true, blocks: [{ x: 0, z: 6, r: 3 }] }); S.hero.hp = S.hero.maxHp = 1e9;
    const i = S._spawn(1, 0, 14); for (let k = 0; k < 200; k++) { S.step(0.05); if (Math.hypot(S.fx[i], S.fz[i]) < 2) break; }
    expect(Math.hypot(S.fx[i], S.fz[i])).toBeLessThan(2.5);
  });
});
