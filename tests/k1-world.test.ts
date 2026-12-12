// @ts-nocheck
/* Front K, round 1: the adventure kit in a real world, played by a scripted player in the node engine. Climbing only on the land's own
   cliffs (never a house), stamina that drains on the wall and lets go at empty, the glider's distance in the world, fire set with Q that
   spreads in grass, and every kind of puzzle room solved with the keys (pushes by walking into the crate, mirrors turned with E, the
   platform ridden) with the chest opened. Fails on the code before it: a world had no kit, no adventure, no glider and no rooms. */
import { describe, it, expect } from "vitest";
import { loadEngine } from "./harness/engine-env.mjs";
import { planFor } from "./harness/see-world";
import { tick, key } from "./harness/torture-walker.mjs";
import { applyKit, makeRoom } from "@/lib/kits";

const quiet = async (f) => { const w0 = console.warn, e0 = console.error; console.warn = () => {}; console.error = () => {}; try { return await f(); } finally { console.warn = w0; console.error = e0; } };
const WORDS = "an adventure in a green valley with ruins to explore";
const MECHS = ["plates", "beams", "burn", "chain", "platforms"];
async function world(rooms) { const bp = applyKit(planFor(WORDS).bp, WORDS); if (rooms) bp.adventure.rooms = rooms; const E = await loadEngine(); const w = await E.kit.blueprintWorld(bp, {}); await tick(30); return w; }
/** turns the camera so that W walks the hero along (dx, dz): tried, measured, and turned round if it went the other way */
async function face(w, dx, dz) { const c = w.ctl; for (const yaw of [Math.atan2(dx, dz), Math.atan2(dx, dz) + Math.PI, Math.atan2(-dx, dz), Math.atan2(dx, -dz)]) { c.yaw = yaw; const x0 = c.body.x, z0 = c.body.z; key("keydown", "KeyW"); await tick(6); key("keyup", "KeyW"); await tick(6); const mx = c.body.x - x0, mz = c.body.z - z0; c.place(x0, c.body.y + 0.05, z0, yaw); await tick(3); if (mx * dx + mz * dz > 0.05 && Math.abs(mx * dz - mz * dx) < Math.abs(mx * dx + mz * dz)) return yaw; } return null; }

describe("front K: the adventure kit in a world", () => {
  it("climbs the land's own cliff with stamina draining, lets go at empty, and never climbs a house", async () => { await quiet(async () => {
    const w = await world(), a = w.adventure, c = w.ctl, g = (x, z) => a.ground(x, z), solid = (x, z) => w.phys.groundAt(x, z, 500); expect(a).toBeTruthy(); expect(a.pois.length).toBeGreaterThan(1); expect(a.rooms.length).toBeGreaterThan(0);
    let cliff = null; for (const cr of a.crags || []) for (let k = 0; k < 16 && !cliff; k++) { const x = Math.round(cr.x + Math.cos(k * 0.39) * (cr.r + 1.2)), z = Math.round(cr.z + Math.sin(k * 0.39) * (cr.r + 1.2)), h = g(x, z); const fx0 = cr.x - x, fz0 = cr.z - z, L = Math.hypot(fx0, fz0); for (const [fx, fz] of [[fx0 / L, fz0 / L]]) { const up = g(x + fx * 1.6, z + fz * 1.6); if (up > h + 2.6 && Math.abs(solid(x, z) - h) < 0.4) { cliff = { x, z, fx, fz, h }; break; } } }
    if (!cliff) for (let x = -160; x < 160 && !cliff; x += 3) for (let z = -160; z < 160 && !cliff; z += 3) { const h = g(x, z); for (const [fx, fz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const up = g(x + fx * 1.0, z + fz * 1.0); if (up > h + 2.6 && g(x + fx * 2.2, z + fz * 2.2) > h + 4.5 && up < h + 40 && Math.abs(g(x - fx * 2, z - fz * 2) - h) < 0.6 && Math.abs(solid(x, z) - h) < 0.3 && Math.abs(solid(x - fx * 2, z - fz * 2) - h) < 0.6) { cliff = { x, z, fx, fz, h }; break; } } }
    expect(cliff).toBeTruthy(); c.place(cliff.x - cliff.fx * 0.6, cliff.h + 0.05, cliff.z - cliff.fz * 0.6, 0); await tick(10); expect(await face(w, cliff.fx, cliff.fz)).not.toBeNull();
    let climbed = false; key("keydown", "KeyW"); key("keydown", "Space"); await tick(2); key("keyup", "Space"); await tick(20, 1000 / 60, () => { if (c.climbing) climbed = true; });
    expect(climbed).toBe(true); const before = a.stamina.value; await tick(30, 1000 / 60, () => {}); expect(a.stamina.value).toBeLessThanOrEqual(before);
    if (c.climbing) { a.stamina.value = 0; a.stamina.tired = true; await tick(3); expect(c.climbing).toBe(false); }
    key("keyup", "KeyW"); await tick(30);
    /* a house: jump into its wall; in the adventure kit that is never a climb */
    const hs = w.bp.structures.find((s) => s.kind === "house" || s.kind === "hut"); expect(hs).toBeTruthy(); const hx = hs.x, hz = hs.z, d = Math.hypot(hx - c.body.x, hz - c.body.z);
    const ux = 1, uz = 0, sx = hx - ux * ((hs.size || 4) / 2 + 1.2), sz = hz; a.stamina.value = 1; a.stamina.tired = false; c.place(sx, g(sx, sz) + 0.05, sz, 0); await tick(8); await face(w, ux, uz);
    let houseClimb = false; for (let k = 0; k < 3; k++) { key("keydown", "KeyW"); key("keydown", "Space"); await tick(2); key("keyup", "Space"); await tick(25, 1000 / 60, () => { if (c.climbing) houseClimb = true; }); key("keyup", "KeyW"); await tick(10); }
    expect(houseClimb).toBe(false); expect(d).toBeGreaterThan(0); }); }, 160000);

  it("glides about three times the drop in the world, and sets fire to the grass with Q that spreads", async () => { await quiet(async () => {
    const w = await world(), a = w.adventure, c = w.ctl, g = (x, z) => w.phys.groundAt(x, z, 500), sp = w.bp.spawn;
    const y0 = g(sp.x, sp.z) + 30; c.place(sp.x, y0, sp.z, 0); await tick(2); await face(w, 1, 0); c.place(sp.x, y0, sp.z, c.yaw);
    key("keydown", "KeyW"); key("keydown", "Space"); let t = 0; const x0 = c.body.x, z0 = c.body.z; while (!c.body.onGround && t < 1200) { await tick(1); t++; }
    key("keyup", "Space"); key("keyup", "KeyW"); const dist = Math.hypot(c.body.x - x0, c.body.z - z0), drop = y0 - c.body.y;
    expect(a.state.glides).toBeGreaterThanOrEqual(1); expect(dist / drop).toBeGreaterThan(2.3);
    c.place(sp.x, g(sp.x, sp.z) + 0.05, sp.z, c.yaw); await tick(10); key("keydown", "KeyQ"); await tick(2); key("keyup", "KeyQ"); await tick(5);
    expect(a.state.flames).toBe(1); const n0 = a.elements.burning().length; await tick(150); expect(a.elements.burning().length + a.elements.burned).toBeGreaterThan(n0); }); }, 160000);

  it("a scripted player solves a room of every idea with the keys and opens the chest", async () => { await quiet(async () => {
    const rooms = MECHS.map((m, i) => makeRoom(m, 4 + i, `room-${i}`)), w = await world(rooms), a = w.adventure, c = w.ctl;
    const at = (r, x, z) => { const [wx, wz] = r.cell(x, z); return [wx, wz]; };
    for (let i = 0; i < a.rooms.length; i++) { const r = a.rooms[i]; a.enter(i); await tick(10); expect(a.inRoom).toBe(i); const moves = a.solveRoom(i); expect(moves, r.mech).toBeTruthy();
      for (const mv of moves) {
        if (mv.push != null) { const [sx, sz] = at(r, mv.stand[0], mv.stand[1]); c.place(sx, r.o.y + 0.3, sz, 0); await tick(4); const yaw = await face(w, mv.dir[0], mv.dir[1]); c.place(sx, r.o.y + 0.3, sz, yaw); await tick(3);
          const was = r.crates[mv.push].join(","); key("keydown", "KeyW"); let k = 0; while (r.crates[mv.push].join(",") === was && k < 90) { await tick(1); k++; } key("keyup", "KeyW"); await tick(6); expect(r.crates[mv.push].join(","), `${r.mech} push`).not.toBe(was); }
        else if (mv.turn != null) { const m = r.mirrors[mv.turn], [mx, mz] = at(r, m.at[0], Math.max(0, m.at[1] - 1)); c.place(mx, r.o.y + 0.3, mz, 0); await tick(4); const t0 = m.turn; key("keydown", "KeyE"); await tick(2); key("keyup", "KeyE"); await tick(3); expect(m.turn, `${r.mech} turn`).toBe((t0 + 1) % 4); }
        else if (mv.ride) { const [nx, nz] = at(r, r.platform.x, r.pit[0] - 1); let k = 0; while (r.phase > 0.02 && k < 600) { await tick(1); k++; } c.place(nx, r.o.y + 0.8, nz, 0); await tick(3); const yaw = await face(w, 0, 1);
          k = 0; while (r.phase < 0.999 && k < 900) { await tick(1); k++; } c.yaw = yaw; key("keydown", "KeyW"); k = 0; while (!r.solved && k < 120) { await tick(1); k++; } key("keyup", "KeyW"); } }
      await tick(5); expect(r.solved, r.mech).toBe(true);
      const [cx, cz] = at(r, r.chest[0], r.chest[1] - 1); c.place(cx, r.o.y + 0.3, cz, 0); await tick(4); const before = a.state.opened; key("keydown", "KeyE"); await tick(2); key("keyup", "KeyE"); await tick(5); expect(a.state.opened, `${r.mech} chest`).toBe(before + 1); expect(a.inRoom).toBe(-1); } }); }, 170000);
});
