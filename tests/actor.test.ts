import { describe, it, expect } from "vitest";
import fs from "node:fs";

/* Character brains (engine/src/93-actor.js) are pure, so whole fights are run here and their behaviour is measured. */
const src = fs.readFileSync("engine/src/93-actor.js", "utf8");
const { actorSystem } = new Function(`${src}; return { actorSystem };`)() as { actorSystem: (o?: unknown) => any };
const rocks = () => [{ x: -6, z: 12, r: 1.6 }, { x: 5, z: 14, r: 1.8 }, { x: 0, z: 20, r: 2 }, { x: -11, z: 18, r: 1.5 }, { x: 10, z: 21, r: 1.6 }, { x: -3, z: 6, r: 1.2 }, { x: 4, z: 7, r: 1.2 }];
const run = (s: any, secs: number, player: any, each?: (ev: any[], t: number) => void) => { for (let t = 0; t < secs; t += 1 / 30) { const ev = s.step(1 / 30, { player }); each?.([...ev], t); } };
const P = () => ({ x: 0, z: 0, yaw: 0, hp: 100, moving: 0 });

describe("character brains", () => {
  it("spot the player, raise the alarm, and never more than two soldiers shoot at once", () => {
    const s = actorSystem({ obstacles: rocks(), seed: 3 }); for (const x of [-8, 0, 8, 14]) s.add({ role: "grunt", x, z: 30, yaw: Math.PI });
    const shooters: number[] = [], spots: string[] = [], calls: string[] = []; let window: Set<string> = new Set(), wt = 0;
    run(s, 25, P(), (ev, t) => { for (const e of ev) { if (e.t === "spot") spots.push(e.id); if (e.t === "callout") calls.push(e.to); if (e.t === "shot") window.add(e.id); } if (t - wt >= 0.5) { shooters.push(window.size); window = new Set(); wt = t; } });
    expect(spots.length).toBeGreaterThan(0); expect(spots.length + calls.length).toBeGreaterThanOrEqual(4); expect(Math.max(...shooters)).toBeLessThanOrEqual(2); expect(Math.max(...shooters)).toBeGreaterThan(0);
  });
  it("soldiers take cover that really hides them, crouch behind it and peek out to shoot", () => {
    const s = actorSystem({ obstacles: rocks(), seed: 5 }); const g = s.add({ role: "grunt", x: 2, z: 28, yaw: Math.PI, stats: { flank: 0 } });
    let hiddenCrouched = 0, peekShots = 0, frames = 0; run(s, 40, P(), (ev) => { if (g.state !== "cover") return; frames++; if (g.crouch && !s.los(g.x, g.z, 0, 0)) hiddenCrouched++; for (const e of ev) if (e.t === "shot" && e.id === g.id && s.los(g.x, g.z, 0, 0)) peekShots++; });
    expect(frames).toBeGreaterThan(200); expect(hiddenCrouched / frames).toBeGreaterThan(0.15); /* of its time in the fight; the rest it steps out to fire or dashes between the two */ expect(peekShots).toBeGreaterThan(2);
  });
  it("some soldiers flank: they swing round to the player's side", () => {
    const s = actorSystem({ obstacles: rocks(), seed: 11 }); const g = s.add({ role: "grunt", x: 0, z: 30, yaw: Math.PI, stats: { flank: 1, cover: false } });
    const a0 = Math.atan2(g.x, g.z); let flank = false; run(s, 12, P(), (ev) => { for (const e of ev) if (e.t === "flank") flank = true; });
    const a1 = Math.atan2(g.x, g.z); expect(flank).toBe(true); expect(Math.abs(a1 - a0)).toBeGreaterThan(0.6);
  });
  it("a beast closes in and strikes; a brute advances while firing", () => {
    const s = actorSystem({ seed: 2 }); const m = s.add({ role: "melee", x: 0, z: 25, yaw: Math.PI }), h = s.add({ role: "heavy", x: 6, z: 28, yaw: Math.PI });
    let strikes = 0, heavyShots = 0; run(s, 15, P(), (ev) => { for (const e of ev) { if (e.t === "strike" && e.id === m.id) strikes++; if (e.t === "shot" && e.id === h.id) heavyShots++; } });
    expect(strikes).toBeGreaterThan(2); expect(Math.hypot(h.x, h.z)).toBeLessThan(14); expect(heavyShots).toBeGreaterThan(10);
  });
  it("a sniper aims before it fires, and fires seldom but hard", () => {
    const s = actorSystem({ seed: 4 }); const sn = s.add({ role: "sniper", x: 0, z: 40, yaw: Math.PI }); let aimAt = -1, firstShot = -1, shots = 0;
    run(s, 20, P(), (ev, t) => { for (const e of ev) { if (e.t === "aim" && aimAt < 0) aimAt = t; if (e.t === "shot" && e.id === sn.id) { shots++; if (firstShot < 0) firstShot = t; } } });
    expect(aimAt).toBeGreaterThanOrEqual(0); expect(firstShot - aimAt).toBeGreaterThanOrEqual(1.3); expect(shots).toBeGreaterThan(1); expect(shots).toBeLessThan(10);
  });
  it("a badly hurt soldier falls back to cover farther away", () => {
    const s = actorSystem({ obstacles: rocks(), seed: 8 }); const g = s.add({ role: "grunt", x: 3, z: 16, yaw: Math.PI, stats: { flank: 0 } }); run(s, 3, P());
    const before = Math.hypot(g.x, g.z); g.hp = 15; let fell = false; run(s, 8, P(), (ev) => { for (const e of ev) if (e.t === "fallback") fell = true; });
    expect(fell).toBe(true); expect(Math.hypot(g.x, g.z)).toBeGreaterThan(before + 2);
  });
  it("an ally follows the player in peace and wins fights beside them", () => {
    const s = actorSystem({ obstacles: rocks(), seed: 9 }); const al = s.add({ role: "ally", x: 4, z: -4 }); const p = P(); run(s, 6, p); expect(Math.hypot(al.x - p.x, al.z - p.z)).toBeLessThan(6);
    const foes = [s.add({ role: "grunt", x: -5, z: 26, yaw: Math.PI }), s.add({ role: "grunt", x: 6, z: 27, yaw: Math.PI })]; let allyShots = 0; run(s, 60, p, (ev) => { for (const e of ev) if (e.t === "shot" && e.id === al.id) allyShots++; });
    expect(allyShots).toBeGreaterThan(5); expect(foes.filter((f) => f.dead).length).toBeGreaterThan(0); expect(Math.hypot(al.x - p.x, al.z - p.z)).toBeLessThan(14);
  });
  it("walking away from its target, a figure faces the target and steps back", () => {
    const s = actorSystem({ seed: 1 }); const g = s.add({ role: "grunt", x: 0, z: 6, yaw: Math.PI, stats: { cover: false, flank: 0, keep: 18 } }); let back = 0; run(s, 3, P(), () => { if (g.back) back++; });
    expect(back).toBeGreaterThan(10);
  });
  it("is the same every time for the same seed, and cheap", () => {
    const go = () => { const s = actorSystem({ obstacles: rocks(), seed: 21 }); for (let i = 0; i < 4; i++) s.add({ role: ["grunt", "sniper", "heavy", "melee"][i], x: i * 4 - 6, z: 30 }); s.add({ role: "ally", x: 2, z: -2 }); run(s, 10, P()); return s.actors.map((a: any) => [a.x.toFixed(3), a.z.toFixed(3), a.hp]).join("|"); };
    expect(go()).toBe(go());
    const s = actorSystem({ obstacles: rocks(), seed: 1 }); for (let i = 0; i < 30; i++) s.add({ role: "grunt", x: (i % 10) * 3 - 15, z: 30 + Math.floor(i / 10) * 3 }); const t0 = performance.now(); run(s, 10, P()); const ms = (performance.now() - t0) / 300;
    expect(ms).toBeLessThan(2); console.log(`actors: 30 brains, ${ms.toFixed(3)} ms per step`);
  });
});
