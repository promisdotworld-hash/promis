// @ts-nocheck
/* front MOTION feel checks in a real world: the feet do not slide when a motion of the arms plays over the walk or a state is held while
   walking (the planted foot keeps its place as well as it does in the plain walk), and the kart's driver sits and turns the wheel with the
   kart. Fails on the code before front MOTION: the controller had no motion() and no motion state, and the seated driver had no steer. */
import { describe, it, expect } from "vitest";
import { THREE } from "./harness/motion-lib";
import { loadEngine } from "./harness/engine-env.mjs";
import { planFor } from "./harness/see-world";
import { tick, key } from "./harness/torture-walker.mjs";
import { withPlayMode } from "@/lib/creation/modes";

const quiet = async (f) => { const w0 = console.warn, e0 = console.error; console.warn = () => {}; console.error = () => {}; try { return await f(); } finally { console.warn = w0; console.error = e0; } };
/* how fast the planted foot slides along the ground (m/s), over n frames of walking forward; during(i) runs each frame */
/* ANIM (2 Dec 2026): the hero now runs on the pack's jog, whose foot lands on the forefoot and lifts the heel at once. Measured at the ankle and
   averaged, the heel-off frames of the short contact made this number swing from 1.2 to 2.6 m/s between two plain runs from the same place (the
   old clip slid about 3 m/s everywhere, which hid it). The planted foot is now the toe (the foot bone's child, where the rig has one) and the
   slide is the median over the planted frames: the same question, a steady answer (plain run 0.2 m/s, was 3.0). */
const slip = async (h, n, during) => { const J = h._mo.J, feet = [J.ftL, J.ftR].map((f) => (f.children || []).find((o) => o.isBone) || f), P = new THREE.Vector3(); let last = null, moved = 0, time = 0, low = Infinity; const sp = [];
  const pos = () => feet.map((f) => f.getWorldPosition(new THREE.Vector3()));
  await tick(n, 1000 / 60, (i) => { if (during) during(i); h.group.updateWorldMatrix(true, true); const p = pos(), k = p[0].y < p[1].y ? 0 : 1, rel = p[k].y - h.group.position.y; low = Math.min(low, rel);
    if (last && last.k === k && rel < low + 0.04) { const d = Math.hypot(p[k].x - last.p.x, p[k].z - last.p.z); moved += d; time += 1 / 60; sp.push(d * 60); } last = { k, p: p[k].clone() }; });
  sp.sort((a, b) => a - b); return { v: sp.length ? sp[Math.floor(sp.length / 2)] : moved / Math.max(1e-6, time), time }; };

describe("front MOTION: feel in a real world", () => {
  it("motion-feel: the planted foot slides no more with a cast, a carry or a strike over the walk than in the plain walk", async () => { await quiet(async () => {
    const E = await loadEngine(), w = await E.kit.blueprintWorld(planFor("a quiet green valley with a farm").bp, {}); await tick(40); const h = w.hero, ctl = w.ctl;
    expect(typeof ctl.motion).toBe("function"); h._moR(); expect(h._mo.J.ftL && h._mo.J.ftR).toBeTruthy();
    const home = [ctl.body.x, ctl.body.y, ctl.body.z, ctl.yaw], back = async () => { ctl.place(home[0], home[1], home[2], home[3]); await tick(30); }; /* FEEL-2: at a hero's pace (5.8 m/s, was 8) the long straight run of this test reached the valley's pond and the carry was measured swimming; each measure now starts from the same place on land */
    key("keydown", "KeyW"); await tick(40); const plain = await slip(h, 120);
    await back(); const cast = await slip(h, 120, (i) => { if (i % 40 === 0) ctl.motion("castPoint"); });
    await back(); ctl.motionState = "carry2"; const carry = await slip(h, 120); ctl.motionState = null;
    await back(); const strike = await slip(h, 120, (i) => { if (i % 30 === 0) ctl.motion(i % 60 ? "strike2" : "strike1", { hitAt: 0.15 }); }); key("keyup", "KeyW");
    for (const [k, r] of Object.entries({ cast, carry, strike })) { expect(r.time, k).toBeGreaterThan(0.3); expect(r.v, k + " vs plain " + plain.v.toFixed(2)).toBeLessThan(plain.v + 0.25); } }); }, 150000);
  it("motion-feel: the kart's driver is seated, and turns the wheel the way the kart turns", async () => { await quiet(async () => {
    const E = await loadEngine(), words = "a kart race through a candy kingdom", bp = withPlayMode(planFor(words).bp, words); expect(bp.playMode.vehicle.kind).toBe("kart");
    const w = await E.kit.blueprintWorld(bp, {}); await tick(30); await new Promise((r) => setTimeout(r, 0)); await tick(200); const h = w.hero, ctl = w.ctl; expect(ctl.seated).toBeTruthy();
    expect(["steer", "drive"]).toContain(h.motionState);
    key("keydown", "KeyW"); key("keydown", "KeyA"); let left = 0; await tick(50, 1000 / 60, () => { left = ctl.steer; }); key("keyup", "KeyA"); const chL = { ...(h.motionCh || {}) };
    key("keydown", "KeyD"); let right = 0; await tick(70, 1000 / 60, () => { right = ctl.steer; }); key("keyup", "KeyD"); key("keyup", "KeyW"); const chR = { ...(h.motionCh || {}) };
    expect(Math.sign(left)).not.toBe(Math.sign(right)); expect(Math.abs(left)).toBeGreaterThan(0.2); expect(Math.sign(chL.chestTurn || 0)).toBe(Math.sign(left)); expect(Math.sign(chR.chestTurn || 0)).toBe(Math.sign(right)); }); }, 150000);
});
