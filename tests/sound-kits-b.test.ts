// @ts-nocheck
// front SOUND: each kit's own moments make their sound, in real kit worlds (part two: farm, towers, royale, moba, dungeon, horror).
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { loadEngine } from "./harness/engine-env.mjs";
import { kitSound } from "./harness/sound-kit";

let E, w0; const CPU = {};
beforeAll(async () => { w0 = console.warn; console.warn = () => {}; E = await loadEngine(); });
afterAll(() => { console.warn = w0; });
const T = 60000;

describe("sound: kits, part two", () => {
  it("sound-kits: farm tools (till, water, plant), harvest, selling, a new day", async () => {
    const S = await kitSound(E, "farm"); const F = S.w.farm; expect(F && F.farm).toBeTruthy(); S.step();
    F.farm.sold++; F.farm.harvested++; let h = S.step(); expect(h).toEqual(expect.arrayContaining(["coin", "pluck"]));
    if (!Array.isArray(F.events)) F.events = []; F.events.push({ kind: "till", t: 5 }, { kind: "water", t: 5 }); h = S.step(); expect(h).toEqual(expect.arrayContaining(["dig", "pour"]));
    CPU.farm = S.cpu();
  }, T);

  it("sound-kits: towers fire, waves start, a leak sounds the alarm, building", async () => {
    const S = await kitSound(E, "towers"); const s = S.w.towers && S.w.towers.sim; expect(s).toBeTruthy(); S.step();
    s.wave++; s.lives--; s.kills++; const h = S.step(); expect(h).toEqual(expect.arrayContaining(["wave", "alarm", "hit"]));
    if (s.llife && s.llife.length) { s.llife[0] = 0.2; expect(S.step()).toContain("zap"); }
    CPU.towers = S.cpu();
  }, T);

  it("sound-kits: royale shots placed in the world, builds, the storm", async () => {
    const S = await kitSound(E, "royale"); const s = S.w.royale && S.w.royale.sim; expect(s).toBeTruthy(); S.step();
    if (!Array.isArray(s.events)) s.events = []; const a = s.actors[0]; s.events.push({ k: "shot", t: 2, x: a.x + 5, z: a.z }, { k: "build", t: 2, x: a.x, z: a.z });
    const h = S.step(); expect(h).toEqual(expect.arrayContaining(["shot", "build"])); expect(S.w.sound.held.storm || h.includes("hold:storm")).toBeTruthy();
    CPU.royale = S.cpu();
  }, T);

  it("sound-kits: moba casts by ability, minion waves, kills", async () => {
    const S = await kitSound(E, "moba"); const M = S.w.moba; expect(M && M.sim).toBeTruthy();
    if (!M._me) M._me = { kills: 0, deaths: 0, cd: [0, 0, 0, 0], cs: 0, team: 0 }; S.step();
    if (!Array.isArray(M.sim.events)) M.sim.events = []; M.sim.events.push({ k: "cast", t: 1, h: M._me.i, slot: 0, kind: "line" }, { k: "cast", t: 1, h: M._me.i, slot: 3, kind: "area", x: 0, z: 0 }); M._me.kills++; M.sim.waveN = (M.sim.waveN || 0) + 1; const h = S.step(); expect(h).toEqual(expect.arrayContaining(["cast", "ultimate", "sting", "horn"]));
    CPU.moba = S.cpu();
  }, T);

  it("sound-kits: dungeon door on the way in, hits, heals, the boss phase", async () => {
    const S = await kitSound(E, "dungeon"); const D = S.w.dungeon; expect(D).toBeTruthy();
    if (!D.sim) D.sim = { events: [] }; if (!Array.isArray(D.sim.events)) D.sim.events = []; S.step();
    D.inside = true; D.sim.events.push({ t: 3, k: "kick" }, { t: 3, k: "tele", kind: "wipe" }, { t: 3, k: "quest" }); const h = S.step(); expect(h).toEqual(expect.arrayContaining(["door", "hit", "wave", "bell"]));
    CPU.dungeon = S.cpu();
  }, T);

  it("sound-kits: horror heartbeat and drone as the threat comes near, a stinger when spotted", async () => {
    const S = await kitSound(E, "horror"); const H = S.w.horror, s = H && H.sim; expect(s).toBeTruthy(); const me = s.players[0], th = s.threats[0]; expect(me && th).toBeTruthy();
    th.x = me.x + 40; th.z = me.z; let h = S.step(120); expect(h).not.toContain("heartbeat");
    th.x = me.x + 3; th.z = me.z; h = S.step(120); expect(h).toContain("heartbeat"); expect(S.w.sound.held.drone).toBeTruthy();
    if (!Array.isArray(s.events)) s.events = []; s.events.push({ k: "spotted", t: 9 }); expect(S.step()).toContain("stinger");
    CPU.horror = S.cpu();
  }, T);

  it("sound-cpu: one frame of the sound costs well under a millisecond in every kit above (node)", () => {
    for (const [k, ms] of Object.entries(CPU)) expect(ms, k + " " + ms.toFixed(3) + " ms").toBeLessThan(1);
    expect(Object.keys(CPU).length).toBe(6);
  });
});
