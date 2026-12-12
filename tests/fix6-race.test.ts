// @ts-nocheck
/* Fixer 6: the owner asked in the chat of his kart world for a race that "feels much more like a kart racer, with the cars, characters, race".
   A kart race: a track, rivals with drivers that finish, items that work, boost pads, a countdown, places, and ONE race panel (his stills showed
   two lap counters, "Lap 1 of 3" above and "Lap 0/1" in the game's card). Fails on the code before the fix: pkKartRace did not exist, a kart was
   the road sports car, and the play mode's lap line and the rules' race card both showed. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { loadEngine } from "./harness/engine-env.mjs";
const lib = (T) => new Function("THREE", fs.readFileSync("engine/src/98-car.js", "utf8") + "\n" + fs.readFileSync("engine/src/99998k-kart.js", "utf8") + "; return { roadRibbon, pkKartRace, pkKartPhys, pkKartModel };")(T);
const loop = (n = 10, R = 70) => Array.from({ length: n }, (_, i) => ({ x: Math.sin((i / n) * Math.PI * 2) * R, z: Math.cos((i / n) * Math.PI * 2) * R }));
const hills = (x, z) => 1.5 * Math.sin(x * 0.05) * Math.cos(z * 0.04);

describe("a kart race", () => {
  it("a scripted driver finishes the laps; the rivals with seated drivers finish too; places are counted", async () => { const E = await loadEngine(), T = E.THREE || globalThis.THREE, L = lib(T), scene = new T.Scene();
    const race = L.pkKartRace({ scene, ground: hills, points: loop(), laps: 2, rivals: 6, figure: () => new T.Group(), hud: false }); expect(race).toBeTruthy(); expect(race.rivals).toHaveLength(6); expect(race.rivals.every((r) => r.km.seat.children.length === 1)).toBe(true);
    const at = race.grid(0), K = L.pkKartPhys({ ground: race.ground, x: at.x, z: at.z, yaw: at.yaw, top: 27 }); let counted = 0;
    for (let i = 0; i < 60 * 150 && !race.state.done; i++) { const p = race.road.pilot({ x: K.x, z: K.z, yaw: K.yaw, speed: K.v }, { skill: 1, top: 27 }); K.step(1 / 60, { throttle: p.throttle - p.brake, steer: p.steer, frozen: race.state.count > 0, offroad: race.offroad(K.x, K.z) }); const ev = race.step(1 / 60, K, {}); counted += ev.filter((e) => e.count !== undefined).length; }
    expect(counted).toBeGreaterThanOrEqual(2); expect(race.state.done).toBe(true); expect(race.state.lap).toBe(2); expect(race.state.place).toBeGreaterThanOrEqual(1); expect(race.state.place).toBeLessThanOrEqual(7);
    for (let i = 0; i < 60 * 90 && race.state.finished.length < 6; i++) race.step(1 / 60, K, {}); expect(race.state.finished.length).toBe(6); });
  it("items: a box gives one, the bolt strikes the rival ahead, the slick spins whoever drives through, the pepper boosts, the ward shields", async () => { const E = await loadEngine(), T = E.THREE || globalThis.THREE, L = lib(T), scene = new T.Scene();
    const race = L.pkKartRace({ scene, ground: () => 0, points: loop(), rivals: 1, hud: false }); race.state.count = 0; const b = race.boxes[0], K = L.pkKartPhys({ ground: () => 0, x: b.x, z: b.z, top: 27 });
    const ev = race.step(1 / 60, K, {}); expect(ev.some((e) => e.item)).toBe(true); expect(race.state.item).toBeTruthy();
    race.state.item = "pepper"; race.step(1 / 60, K, { use: true }); expect(K.boostT).toBeGreaterThan(1);
    race.state.item = "ward"; race.step(1 / 60, K, { use: true }); expect(K.shieldT).toBeGreaterThan(7);
    const r = race.rivals[0]; r.s = race.state.ps + 20; race.step(1 / 60, K, {}); race.state.item = "bolt"; race.step(1 / 60, K, { use: true }); let struck = false; for (let i = 0; i < 240 && !struck; i++) { r.v = 0; struck = race.step(1 / 60, K, {}).some((e) => e.struck === 0); } expect(struck).toBe(true); expect(r.spin).toBeGreaterThan(0);
    K.shieldT = 0; race.hazards.push(race.hazard(K.x, K.z, 0, 9)); race.step(1 / 60, K, {}); expect(K.spin).toBeGreaterThan(0); });
  it("boost pads boost; one race panel: the play mode's lap line and the rules' card give way to it", async () => { const E = await loadEngine(), T = E.THREE || globalThis.THREE, L = lib(T), scene = new T.Scene();
    const race = L.pkKartRace({ scene, ground: () => 0, points: loop(), rivals: 0, hud: false }); const p = race.pads[0], K = L.pkKartPhys({ ground: () => 0, x: p.x, z: p.z, top: 27 }); race.step(1 / 60, K, {}); expect(K.boostT).toBeGreaterThan(0.9);
    const pm = fs.readFileSync("engine/src/99998m-play-mode.js", "utf8"), rules = fs.readFileSync("engine/src/99999g-rules.js", "utf8");
    expect(pm).toContain('if (course && race) show("laps", false)'); expect(pm).toContain("globalThis.__pkRaceHud = true"); expect(rules).toContain("!globalThis.__pkRaceHud && (rows.length || objective)");
    expect(pm).toContain("rulesCourse()"); /* the world's own race gates are the course: one race */ });
  it("a race with no car named is a kart with the hero seated in it; a named car stays a car", async () => { const { modeFromWords } = await import("@/lib/creation/modes");
    expect(modeFromWords("a kart race through a candy kingdom")?.vehicle?.kind).toBe("kart"); expect(modeFromWords("a racing game on a mountain")?.vehicle?.kind).toBe("kart"); expect(modeFromWords("a racing game with sports cars in a neon city")?.vehicle?.kind).toBe("car"); expect(modeFromWords("ett lopp med bilar i öknen")?.vehicle?.kind).not.toBe("kart");
    const pm = fs.readFileSync("engine/src/99998m-play-mode.js", "utf8"); expect(pm).toContain('k === "kart" && typeof pkKartModel === "function"'); expect(pm).toContain("the world's own hero drives the kart, seated and seen");
    const E = await loadEngine(), T = E.THREE || globalThis.THREE, L = lib(T), m = L.pkKartModel({}); expect(m.seat).toBeTruthy(); expect(m.wheels).toHaveLength(4); const bb = new T.Box3().setFromObject(m.group), sz = bb.getSize(new T.Vector3()); expect(sz.z).toBeLessThan(2.8); expect(sz.y).toBeLessThan(1.3); });
});
