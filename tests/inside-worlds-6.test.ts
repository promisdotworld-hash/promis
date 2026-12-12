// @ts-nocheck
/* Loop round 6, front W: nobody falls by mistake inside a world with levels. The galleries inside a giant tree have a rail that holds, a lift
   holds its rider until it stops, the shaft is closed while the platform is away, and the upper deck of a station is furnished with the world's
   own things. Each test fails on the round 5 code. */
import { describe, it, expect } from "vitest";
import { loadEngine, advance, now, FakeRenderer } from "./harness/engine-env.mjs";
import { planFor } from "./harness/see-world";
const flush = () => new Promise((r) => setTimeout(r, 0));
const tick = async (n, dt = 50) => { const R = FakeRenderer.last; for (let i = 0; i < n; i++) { advance(dt); R.loopFn(now()); if (i % 10 === 9) await flush(); } };
const quiet = async (f) => { const w0 = console.warn, e0 = console.error; console.warn = () => {}; console.error = () => {}; try { return await f(); } finally { console.warn = w0; console.error = e0; } };
const build = (words) => quiet(async () => { const E = await loadEngine(), bp = planFor(words).bp, w = await E.kit.blueprintWorld(bp, {}); await tick(20); return { bp, w, api: globalThis.window.__bp }; });
const walk = async (ctl, x, z, max = 400, seen) => { for (let i = 0; i < max; i++) { const b = ctl.body, dx = x - b.x, dz = z - b.z, d = Math.hypot(dx, dz); if (d < 0.15) return true; const st = Math.min(0.22, d); ctl.place(b.x + (dx / d) * st, b.y, b.z + (dz / d) * st); await tick(1); if (seen) seen(ctl.body); } return false; };
const ride = async (ctl, l, toY, seen) => { await walk(ctl, l.x, l.z, 400, seen); for (let i = 0; i < 400 && Math.abs(ctl.body.y - toY) > 0.12; i++) { await tick(1); if (seen) seen(ctl.body); } await tick(6); return Math.abs(ctl.body.y - toY) < 0.15; };

describe("a lift never drops or traps its rider", () => {
  it("twenty rides between the decks of a station, a rider who walks off mid-ride is held, and the shaft is closed while the platform is below", async () => { const { bp, w, api } = await build("a space station"), ctl = w.ctl, I = bp.interior, l = api.lifts[0], gap = I.height + 0.4, hub = I.rooms.find((r) => r.id === "hub2"), sx = hub.x + (l.x > hub.x ? -4 : 4), sz = hub.z + (l.z > hub.z ? -1 : 1);
    for (let k = 0; k < 10; k++) { expect(await ride(ctl, l, l.y1)).toBe(true); expect(await walk(ctl, sx, sz)).toBe(true); await tick(4); expect(Math.abs(ctl.body.y - gap)).toBeLessThan(0.1); expect(await ride(ctl, l, l.y0)).toBe(true); expect(await walk(ctl, 0, 0)).toBe(true); await tick(4); expect(Math.abs(ctl.body.y)).toBeLessThan(0.2); }
    expect(l.rides).toBe(20);
    /* mid-ride the rider tries to walk off: held on the platform, and arrives */
    await walk(ctl, l.x, l.z); for (let i = 0; i < 60 && l.to == null; i++) await tick(1); expect(l.to).not.toBe(null); await tick(8); const midY = ctl.body.y; expect(midY).toBeGreaterThan(0.5); expect(midY).toBeLessThan(gap - 0.5);
    for (let i = 0; i < 6; i++) { ctl.place(ctl.body.x + 0.6, ctl.body.y, ctl.body.z + 0.6); await tick(1); expect(Math.hypot(ctl.body.x - l.x, ctl.body.z - l.z)).toBeLessThan(l.r); }
    for (let i = 0; i < 80 && l.to != null; i++) await tick(1); await tick(4); expect(Math.abs(ctl.body.y - gap)).toBeLessThan(0.15); expect(l.held).toBeGreaterThan(0); expect(l.rides).toBe(21);
    /* the platform is sent below: a hero walking into the shaft at the upper deck is kept on the slab, and the lift comes for them */
    { const hd = Math.hypot(hub.x - l.x, hub.z - l.z); expect(await walk(ctl, l.x + ((hub.x - l.x) / hd) * 2.4, l.z + ((hub.z - l.z) / hd) * 2.4)).toBe(true); } await tick(4); l.to = l.y0; l.carry = false; for (let i = 0; i < 80 && l.to != null; i++) await tick(1); expect(Math.abs(l.py - l.y0)).toBeLessThan(0.05);
    let lowest = 1e9; for (let i = 0; i < 14; i++) { const b = ctl.body, dx = l.x - b.x, dz = l.z - b.z, d = Math.hypot(dx, dz) || 1; ctl.place(b.x + (dx / d) * Math.min(0.22, d), b.y, b.z + (dz / d) * Math.min(0.22, d)); await tick(1); lowest = Math.min(lowest, ctl.body.y); }
    expect(lowest).toBeGreaterThan(gap - 0.15); expect(l.kept).toBeGreaterThan(0); expect(await ride(ctl, l, l.y0)).toBe(true); expect(l.rides).toBe(22); }, 170000);
});

describe("the galleries inside a giant tree have a rail", () => {
  it("a walker heading for the open middle is held at the edge on every ring, and the gate only opens when the lift stands level", async () => { const { bp, w, api } = await build("a village inside a giant hollow tree"), ctl = w.ctl, s = bp.terrain.format.script, cx = s.hollow.x, cz = s.hollow.z;
    let tree = null; api.scene.traverse((o) => { if (o.name === "hollow-tree") tree = o; }); const st = tree.userData.stats, rings = tree.userData.rings, L = api.lifts; expect(st.rails).toBeGreaterThan(900); expect(st.posts).toBeGreaterThan(250);
    const edgeAt = (lv, a) => { const N = lv.rad.length, ix = ((Math.round((a / 6.2832) * N) % N) + N) % N; return lv.rad[ix] - lv.w; };
    ctl.place(L[0].x, L[0].y0 + 0.3, L[0].z); await tick(10);
    for (const [k, l] of L.entries()) { const lv = rings[k]; if (k) { /* along the gallery to the next lift */ const p = rings[k - 1], a0 = Math.atan2(ctl.body.z - cz, ctl.body.x - cx), a1 = Math.atan2(l.z - cz, l.x - cx); let da = a1 - a0; while (da > Math.PI) da -= 6.2832; while (da < -Math.PI) da += 6.2832; const n = Math.ceil(Math.abs(da) / 0.05); for (let i = 1; i <= n; i++) { const a = a0 + (da * i) / n, rm = edgeAt(p, a) + p.w / 2 + 0.3; await walk(ctl, cx + Math.cos(a) * rm, cz + Math.sin(a) * rm, 60); } }
      expect(await ride(ctl, l, l.y1)).toBe(true); const a = Math.atan2(l.z - cz, l.x - cx) + 0.12, rm = edgeAt(lv, a) + lv.w / 2 + 0.3; expect(await walk(ctl, cx + Math.cos(a) * rm, cz + Math.sin(a) * rm, 120)).toBe(true); await tick(10); expect(Math.abs(ctl.body.y - lv.y)).toBeLessThan(0.12);
      /* straight for the middle, away from the gate: the rail holds */ const a2 = a + 0.25; await walk(ctl, cx + Math.cos(a2) * rm, cz + Math.sin(a2) * rm, 200); let low = 1e9, inner = 1e9; await walk(ctl, cx, cz, 70, (b) => { low = Math.min(low, b.y); inner = Math.min(inner, Math.hypot(b.x - cx, b.z - cz) - edgeAt(lv, Math.atan2(b.z - cz, b.x - cx))); }); await tick(10); expect(low).toBeGreaterThan(lv.y - 0.15); expect(inner).toBeGreaterThan(0.3); expect(Math.abs(ctl.body.y - lv.y)).toBeLessThan(0.12);
      /* the platform is sent below: the gate is shut, the hero waits at it, the lift comes, and they ride down and up again */ l.to = l.y0; l.carry = false; for (let i = 0; i < 120 && l.to != null; i++) await tick(1); let low2 = 1e9; for (let i = 0; i < 12; i++) { const b = ctl.body, dx = l.x - b.x, dz = l.z - b.z, d = Math.hypot(dx, dz) || 1; ctl.place(b.x + (dx / d) * Math.min(0.22, d), b.y, b.z + (dz / d) * Math.min(0.22, d)); await tick(1); low2 = Math.min(low2, ctl.body.y); if (process.env.W6DBG) console.log('DBG', k, i, d.toFixed(2), ctl.body.y.toFixed(3), (Math.hypot(ctl.body.x - cx, ctl.body.z - cz) - edgeAt(lv, Math.atan2(ctl.body.z - cz, ctl.body.x - cx))).toFixed(2), l.py.toFixed(2), l.to); if (d < 0.2) break; } expect(low2).toBeGreaterThan(lv.y - 0.15);
      expect(await ride(ctl, l, l.y0)).toBe(true); const back = Math.atan2(l.z - cz, l.x - cx); await walk(ctl, l.x + Math.cos(back) * 2.2, l.z + Math.sin(back) * 2.2, 60); await tick(4); expect(await ride(ctl, l, l.y1)).toBe(true); await walk(ctl, cx + Math.cos(a) * rm, cz + Math.sin(a) * rm, 120); await tick(6); expect(Math.abs(ctl.body.y - lv.y)).toBeLessThan(0.12); }
    expect(ctl.body.y).toBeGreaterThan(26); expect(tree.userData.railHeld).toBeGreaterThan(20); expect(L.reduce((n, l) => n + l.rides, 0)).toBeGreaterThanOrEqual(9); }, 170000);
});

describe("the upper deck is furnished with the world's own things", () => {
  it("a share of the things stand in rooms of the upper deck, at its floor, clear of the lift and the doors, and the engine sets them there", async () => { const { bp, api } = await build("a space station"), I = bp.interior, gap = I.height + 0.4, up = bp.props.filter((p) => p.deck === 1);
    expect(up.length).toBeGreaterThanOrEqual(3); const rooms = I.rooms.filter((r) => r.deck === 1 && r.role !== "corridor");
    for (const p of up) { expect(Math.abs(p.y - gap)).toBeLessThan(0.02); expect(rooms.some((r) => Math.abs(p.x - r.x) < r.w / 2 - 1 && Math.abs(p.z - r.z) < r.d / 2 - 1)).toBe(true); for (const l of I.lifts) expect(Math.hypot(l.x - p.x, l.z - p.z)).toBeGreaterThan(3); for (const d of I.doors.filter((q) => q.deck === 1)) expect(Math.hypot(d.x - p.x, d.z - p.z)).toBeGreaterThan(2.5);
      const m = api.objects ? api.objects.get(p.id) : null; if (m) expect(Math.abs(m.position.y - gap)).toBeLessThan(0.05); }
    let found = 0; api.scene.traverse((o) => { if (o.userData && o.userData.bp && up.some((p) => p.id === o.userData.bp)) { found++; expect(Math.abs(o.position.y - gap)).toBeLessThan(0.05); } }); expect(found).toBe(up.length);
    expect(bp.props.filter((p) => !p.deck).length).toBeGreaterThan(up.length); }, 120000);
});
