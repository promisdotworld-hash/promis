// @ts-nocheck
// front SOUND: each kit's own moments make their sound, in real kit worlds (part one: kart, adventure, arena, obby, horde, western).
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { loadEngine } from "./harness/engine-env.mjs";
import { kitSound } from "./harness/sound-kit";

let E, w0; const CPU = {};
beforeAll(async () => { w0 = console.warn; console.warn = () => {}; E = await loadEngine(); });
afterAll(() => { console.warn = w0; });
const T = 60000;

describe("sound: kits, part one", () => {
  it("sound-kits: kart engine follows the car, drift squeal, the race's count, go, laps, pads, items, hits and the finish", async () => {
    const S = await kitSound(E, "kart"); expect(S.pre).toBe(false); expect(S.w.sound).toBeTruthy();
    const saved = globalThis.__promisMode; globalThis.__promisMode = { vehicle: { phys: {}, v: 25, kmh: 90, drifting: true, boost: 0, air: false } };
    try { let h = S.step(2); expect(h).toContain("hold:engine"); expect(S.w.sound.held.engine).toBeTruthy();
      globalThis.__promisMode.vehicle.boost = 1; h = S.step(); expect(h).toContain("boost");
      globalThis.pkSnd("kart.events", { ev: [{ count: 3 }, { go: true }, { lap: 2 }, { pad: true }, { item: "shell" }, { struck: 0 }, { slipped: true }] });
      h = S.step(0); const all = []; S.eng.play = ((p) => (n, o) => { all.push(n); return p(n, o); })(S.eng.play);
      globalThis.pkSnd("kart.events", { ev: [{ count: 2 }, { go: true }, { lap: 2 }, { pad: true }, { item: "shell" }, { struck: 0 }, { finished: true, place: 1 }] });
      expect(all).toEqual(expect.arrayContaining(["click", "bell", "boost", "pickup", "hit", "sting"]));
      CPU.kart = S.cpu();
      globalThis.__promisMode = { vehicle: null }; S.step(); expect(S.w.sound.held.engine).toBeFalsy();
    } finally { globalThis.__promisMode = saved; }
  }, T);

  it("sound-kits: adventure ambience starts, footsteps on the ground, glide wind, fire casts, a found secret", async () => {
    const S = await kitSound(E, "adventure"); expect(S.pre).toBe(false); const ad = S.w.adventure; expect(ad).toBeTruthy();
    let h = S.step(); expect(h.some((x) => /^hold:(wind|river|sea|rain|hum|traffic)$/.test(x))).toBe(true);
    const b = S.w.ctl.body; b.vx = 5; b.vz = 0; b.onGround = true; h = S.step(60); expect(h).toContain("step");
    ad.state.flames++; ad.glide.open = true; h = S.step(); expect(h).toEqual(expect.arrayContaining(["cast", "whoosh", "hold:wind"]));
    ad.state.opened++; h = S.step(); expect(h).toContain("sting");
    CPU.adventure = S.cpu();
  }, T);

  it("sound-kits: arena hits by weight, swings, the ultimate, the end of the match with its sting", async () => {
    const S = await kitSound(E, "anime-arena"); const m = S.w.arenaFight && S.w.arenaFight.match; expect(m).toBeTruthy(); S.step();
    m.b.hp -= 30; m.a.act = "heavy"; let h = S.step(); expect(h).toEqual(expect.arrayContaining(["hit", "swing"]));
    m.b.hp -= 90; h = S.step(); expect(h).toContain("explode");
    m.events.push({ kind: "ult", by: m.a.id }, { kind: "parry", by: m.b.id }); h = S.step(); expect(h).toContain("block"); expect(h).toContain("ultimate");
    m.over = true; m.winner = m.a; h = S.step(); expect(h).toContain("sting"); expect(S.w.sound.music.wanted).toBe("victory");
    CPU.arena = S.cpu();
  }, T);

  it("sound-kits: obby checkpoints, bounce pads, gems, respawns, the finish", async () => {
    const S = await kitSound(E, "obby"); const s = S.w.obby && S.w.obby.state; expect(s).toBeTruthy(); S.step();
    s.section++; s.bounces++; s.gems++; s.respawns++; const h = S.step(); expect(h).toEqual(expect.arrayContaining(["bell", "boing", "coin", "whoosh"]));
    s.finished = true; expect(S.step()).toContain("sting");
    CPU.obby = S.cpu();
  }, T);

  it("sound-kits: horde kills, level-ups, the boss wave, and the score turns to combat", async () => {
    const S = await kitSound(E, "horde"); const s = S.w.horde && S.w.horde.sim; expect(s).toBeTruthy(); S.step();
    s.kills += 3; s.level++; const h = S.step(); expect(h).toEqual(expect.arrayContaining(["hit", "levelup"]));
    s.bossUp = true; expect(S.step()).toContain("wave"); S.step(400); expect(S.w.sound.music.state).toBe("combat");
    CPU.horde = S.cpu();
  }, T);

  it("sound-kits: western hooves by gait, shots, coins, a held-up road", async () => {
    const S = await kitSound(E, "western"); const W = S.w.western; expect(W).toBeTruthy(); S.step();
    W.coin = (W.coin || 0) + 5; W.lastShot = 12345; let h = S.step(); expect(h).toEqual(expect.arrayContaining(["coin", "shot"]));
    if (W.gait && Object.getOwnPropertyDescriptor(W.gait, "gait")?.writable !== false) { W.gait.gait = "gallop"; W.gait.cadence = 3; h = S.step(60); expect(h).toContain("hoof"); }
    CPU.western = S.cpu();
  }, T);

  it("sound-cpu: one frame of the sound costs well under a millisecond in every kit above (node)", () => {
    for (const [k, ms] of Object.entries(CPU)) expect(ms, k + " " + ms.toFixed(3) + " ms").toBeLessThan(1);
    expect(Object.keys(CPU).length).toBe(6);
  });
});
