// @ts-nocheck
/* Fixer 8, from the owner's recordings of 30 Nov 2026 (the whale village): "the jumps are really weird, the whole feel is weird with hits,
   jumps and everything" and "why can I jump like that on the tree ... how I float up the tree just feels laggy". Frames showed: a jump that
   hangs at its top (the old arc eased gravity across 2.2 m/s at 0.45 g, about 0.3 s of float), a jump into a pine trunk that turned into a
   climb up it and a stand on its crown (a trunk's solid was a 4.2 m box whose top was ground), and a swing whose damage landed the instant the
   key went down, before the blade moved, with no step into the foe and through walls.
   Fails on the code before the fix: the trunk is climbed and stood on, a tree's top is ground, the apex hang is long, and a strike hurts at
   once and through a wall. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { loadEngine } from "./harness/engine-env.mjs";
import { planFor } from "./harness/see-world";
import { tick, key } from "./harness/torture-walker.mjs";
const quiet = async (f) => { const w0 = console.warn, e0 = console.error; console.warn = () => {}; console.error = () => {}; try { return await f(); } finally { console.warn = w0; console.error = e0; } };
const out = (n, d) => { fs.mkdirSync("node_modules/.promis-harness/f8", { recursive: true }); fs.writeFileSync("node_modules/.promis-harness/f8/" + n + ".json", JSON.stringify(d)); };
describe("the hero's jump and blows feel right", () => {
  it("a jump has a short hang and a fall firmer than its rise, at a hero's height", async () => { await quiet(async () => {
    const E = await loadEngine(), w = await E.kit.blueprintWorld(planFor("a desert canyon with a river").bp, {}); await tick(60); const b = w.ctl.body;
    const y0 = b.y, ys = []; key("keydown", "Space"); await tick(24, 1000 / 60, () => ys.push(b.y)); key("keyup", "Space"); await tick(60, 1000 / 60, () => ys.push(b.y));
    let ai = 0; ys.forEach((y, i) => { if (y > ys[ai]) ai = i; }); const apex = ys[ai] - y0; let land = ys.findIndex((y, i) => i > ai && y <= y0 + 0.02); if (land < 0) land = ys.length;
    const near = ys.filter((y, i) => i <= land && ys[ai] - y < 0.15).length / 60, rise = ai / 60, fall = (land - ai) / 60; out("arc", { apex, rise, fall, near });
    expect(apex).toBeGreaterThan(1.1); expect(apex).toBeLessThan(2.4); expect(near).toBeLessThan(0.24); expect(fall).toBeLessThan(rise * 1.05); }); }, 120000);
  it("a jump into a tree trunk never climbs it, and a tree's top is never ground", async () => { await quiet(async () => {
    const E = await loadEngine(), T = E.THREE || globalThis.THREE, w = await E.kit.blueprintWorld(planFor("a village on the back of a giant whale").bp, {}); await tick(60); const b = w.ctl.body;
    const grp = new T.Group(); w.scene.add(grp); const yaw = 0, tx = b.x + Math.sin(yaw) * 2.2, tz = b.z + Math.cos(yaw) * 2.2, gy = w.phys.groundAt(tx, tz, b.y + 3);
    w.phys.add(tx, gy - 0.2, tz, 0.8, 4.4, 0.8, grp, { noTop: true }); w.ctl.place(b.x, b.y, b.z, yaw); await tick(5);
    const ground = w.phys.groundAt(tx, tz, 1e4); expect(ground).toBeLessThan(gy + 0.6);
    let top = 0; key("keydown", "KeyW"); for (let k = 0; k < 6; k++) { key("keydown", "Space"); await tick(8, 1000 / 60, () => { top = Math.max(top, b.y - gy); }); key("keyup", "Space"); await tick(30, 1000 / 60, () => { top = Math.max(top, b.y - gy); }); } key("keyup", "KeyW"); await tick(40, 1000 / 60, () => { top = Math.max(top, b.y - gy); });
    out("trunk", { top, end: b.y - gy, climbing: !!w.ctl.climbing }); expect(top).toBeLessThan(2.6); expect(b.y - gy).toBeLessThan(0.6); }); }, 120000);
  it("the trees a world grows have no ground on top of them", async () => { await quiet(async () => {
    const E = await loadEngine(), w = await E.kit.blueprintWorld(planFor("a village on the back of a giant whale").bp, {}); await tick(30); const b = w.ctl.body;
    let checked = 0, bad = 0; for (let dx = -60; dx <= 60; dx += 3) for (let dz = -60; dz <= 60; dz += 3) { const x = b.x + dx, z = b.z + dz; for (const q of w.phys.solidsAt(x, z, 0.05)) { if (q.wide || q.name !== "box") continue; const wdt = q.max[0] - q.min[0], dpt = q.max[2] - q.min[2]; if (wdt > 1.6 || dpt > 1.6) continue; const tall = q.max[1] - q.min[1]; if (tall < 3.5) continue; checked++; const g = w.phys.groundAt((q.min[0] + q.max[0]) / 2, (q.min[2] + q.max[2]) / 2, 1e4); if (g > q.min[1] + 3.2) bad++; } }
    out("trees", { checked, bad }); if (checked) expect(bad).toBe(0); }); }, 120000);
  it("a blow lands at the swing's contact moment, steps toward the foe, and never through a wall", async () => { await quiet(async () => {
    const E = await loadEngine(), T = E.THREE || globalThis.THREE, bp = planFor("a medieval walled town").bp, s0 = bp.spawn || { x: 0, z: 0 }; bp.life = { ...(bp.life || {}), foes: [{ id: "f8", name: "brute", kind: "melee", count: 1, x: s0.x + 22, z: s0.z + 22, r: 2, hp: 400 }] }; const w = await E.kit.blueprintWorld(bp, {}); await tick(60); const L = w.life; expect(!!(L && L.strike)).toBe(true); expect((L.foes || []).length).toBeGreaterThan(0);
    const b = w.ctl.body, yaw = w.hero && w.hero.group ? w.hero.group.rotation.y : 0, f = L.foes.find((q) => q.alive) || L.foes[0], fx = Math.sin(yaw), fz = Math.cos(yaw);
    const set = () => { f.x = b.x + fx * 2.2; f.z = b.z + fz * 2.2; f.state = "idle"; f.stun = 9; };
    set(); const hp0 = f.hp, x0 = b.x, z0 = b.z; L.strike(); const now = f.hp; const seen = []; await tick(30, 1000 / 60, (i) => { seen.push(f.hp); if (i < 20) { f.x = x0 + fx * 2.2; f.z = z0 + fz * 2.2; } });
    const at = seen.findIndex((h) => h < hp0); const step = Math.hypot(b.x - x0, b.z - z0); out("blow", { hp0, now, at, step, seen });
    expect(now).toBe(hp0); expect(at).toBeGreaterThanOrEqual(4); expect(at).toBeLessThanOrEqual(20); expect(step).toBeGreaterThan(0.2);
    await tick(40); const grp = new T.Group(); w.scene.add(grp); const yy = w.phys.groundAt(b.x + fx * 1.1, b.z + fz * 1.1, b.y + 3); w.phys.add(b.x + fx * 1.15, yy, b.z + fz * 1.15, Math.abs(fz) > 0.5 ? 3 : 0.3, 3, Math.abs(fz) > 0.5 ? 0.3 : 3, grp);
    f.x = b.x + fx * 2.4; f.z = b.z + fz * 2.4; const hp1 = f.hp; L.strike(); await tick(30, 1000 / 60, () => { f.x = b.x + fx * 2.4; f.z = b.z + fz * 2.4; }); out("wall", { hp1, after: f.hp }); expect(f.hp).toBe(hp1); }); }, 120000);
});
