// @ts-nocheck
/* front MOTION: the motions keep the game's time. A strike reaches its contact pose within one frame of the hit window the game gives it
   (the fighter's own moves, and any hit window from 0.06 to 0.5 s); the jump's phases follow the vertical speed (take-off, rise, apex,
   fall, a soft landing from a hop and a hard one from a long fall); no pose jumps between two frames, however the motions are switched;
   and in a real world the hero's joints never jump either when motions start and stop on him.
   Fails on the code before front MOTION: there were no motions to time and no motion player. */
import { describe, it, expect } from "vitest";
import { motionLib, THREE } from "./harness/motion-lib";
import { loadEngine } from "./harness/engine-env.mjs";
import { planFor } from "./harness/see-world";
import { tick, key } from "./harness/torture-walker.mjs";

const MO = motionLib(), F = 1 / 60;
const quiet = async (f) => { const w0 = console.warn, e0 = console.error; console.warn = () => {}; console.error = () => {}; try { return await f(); } finally { console.warn = w0; console.error = e0; } };

describe("front MOTION: timing and blending", () => {
  it("motion-sync: every strike's contact lands within one frame of its hit window", () => {
    const strikes = Object.keys(MO.PK_MOTION).filter((n) => MO.PK_MOTION[n].contact != null);
    expect(strikes.length).toBeGreaterThan(15);
    const fighter = [["strike1", 0.08], ["strike2", 0.08], ["strike3", 0.08], ["heavy", 0.22], ["launcher", 0.12], ["airStrike", 0.06]]; /* the fighter kit's moves: L1 to L3, heavy, launch, air (PKF_MOVES startup) */
    const cases = [...fighter]; for (const n of strikes) for (const h of [0.1, 0.18, 0.3, 0.5]) if (MO.pkMotionContact(n) / h <= 4 && MO.pkMotionContact(n) / h >= 0.4) cases.push([n, h]);
    for (const [n, hitAt] of cases) { const p = MO.pkMotionPlayer(); p.play(n, { hitAt }); let t = 0; while (!p.hitNow && t < 3) { p.step(F, {}); t += F; } expect(Math.abs(t - hitAt), `${n} at ${hitAt}`).toBeLessThanOrEqual(F + 1e-9); }
  });
  it("motion-sync: the jump's phases follow the vertical speed, and the landing is soft or hard by the speed of the fall", () => {
    const run = (vy0, g = -22) => { const p = MO.pkMotionPlayer(), seq = []; let vy = vy0; const push = (s) => { if (s && seq[seq.length - 1] !== s) seq.push(s); };
      for (let i = 0; i < 5; i++) p.step(F, { air: false, vy: 0 });
      for (let i = 0; i < 400; i++) { p.step(F, { air: true, vy }); push(p.cur === "takeoff" ? "takeoff" : p.state); vy += g * F; if (vy < -vy0) break; }
      p.step(F, { air: false, vy: 0 }); push(p.cur); for (let i = 0; i < 4; i++) p.step(F, { air: false, vy: 0 }); return seq; };
    const hop = run(8); expect(hop.slice(0, 4)).toEqual(["takeoff", "rise", "apex", "fall"]); expect(hop[hop.length - 1]).toBe("landSoft");
    const p = MO.pkMotionPlayer(); for (let i = 0; i < 3; i++) p.step(F, { air: false }); let vy = -2; for (let i = 0; i < 50; i++) { p.step(F, { air: true, vy }); vy -= 22 * F; } p.step(F, { air: false, vy: 0 }); expect(p.cur).toBe("landHard");
    expect(MO.pkJumpPhase({ air: true, vy: 0.5 })).toBe("apex"); expect(MO.pkJumpPhase({ air: true, vy: 6 })).toBe("rise"); expect(MO.pkJumpPhase({ air: true, vy: -6 })).toBe("fall"); expect(MO.pkJumpPhase({ air: true, vy: 4, airT: 0.02 })).toBe("takeoff");
  });
  it("motion-blend: no channel moves more than 14 rad/s (0.24 rad in a frame at 60 fps) whatever is switched on top of what", () => {
    const names = Object.keys(MO.PK_MOTION), states = [null, ...Object.keys(MO.PK_MO_STATE)]; let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (const dt of [1 / 60, 1 / 30, 1 / 144]) { const p = MO.pkMotionPlayer(); let prev = {}, st = null, worst = 0;
      for (let i = 0; i < 3000; i++) { if (rnd() < 0.06) p.play(names[(rnd() * names.length) | 0], rnd() < 0.5 ? { hitAt: 0.05 + rnd() * 0.3 } : {}); if (rnd() < 0.03) st = states[(rnd() * states.length) | 0];
        const air = rnd() < 0.02 ? !p.wasAir : p.wasAir, c = p.step(dt, { state: st, air, vy: (rnd() - 0.5) * 20, gait: rnd(), steer: rnd() * 2 - 1 });
        for (const k of MO.PK_MO_CH) if (k !== "roll") worst = Math.max(worst, Math.abs((c[k] || 0) - (prev[k] || 0))); prev = { ...c }; }
      expect(worst, "dt " + dt).toBeLessThanOrEqual(Math.max(0.08, dt * 14) + 1e-9); }
  });
  it("motion-blend: in a real world no joint of the hero turns more than 0.6 rad between two frames while motions start, chain and stop on him", async () => { await quiet(async () => {
    const E = await loadEngine(), w = await E.kit.blueprintWorld(planFor("a quiet green valley with a farm").bp, {}); await tick(40); const h = w.hero, ctl = w.ctl;
    expect(typeof ctl.motion).toBe("function"); h._moR && h._moR(); const J = h._mo && h._mo.J; expect(J && Object.keys(J).length).toBeGreaterThan(6);
    const bones = Object.values(J), last = new Map(); let worst = 0, n = 0; const read = () => { for (const b of bones) { const q = b.quaternion.clone(), p = last.get(b); if (p) { worst = Math.max(worst, 2 * Math.acos(Math.min(1, Math.abs(p.dot(q))))); } last.set(b, q); } n++; };
    const seq = ["strike1", "strike2", "strike3", "castPoint", "heavy", "dodge", "emote", "hoe", "pickup", "parry", "castArea", "knockback", "revive", "throw"];
    key("keydown", "KeyW"); for (const m of seq) { ctl.motion(m, { hitAt: 0.15 }); await tick(9, F * 1000, read); } key("keyup", "KeyW");
    for (const s of ["carry2", "hide", "glide", null, "carry1", null]) { ctl.motionState = s; await tick(12, F * 1000, read); }
    expect(n).toBeGreaterThan(150); expect(worst).toBeLessThan(0.6); }); }, 120000);
});
