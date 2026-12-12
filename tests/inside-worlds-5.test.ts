// @ts-nocheck
/* Loop round 5, front W: inside worlds have levels. A station has decks joined by a lift, a giant tree has ring galleries with lifts between
   them, a cave is lit by shafts and crystals under its roof, and the sea floor stands outside the dome. A scripted walker reaches every level.
   Each test fails on the round 4 code. */
import { describe, it, expect } from "vitest";
import { loadEngine, advance, now, FakeRenderer } from "./harness/engine-env.mjs";
import { planFor } from "./harness/see-world";
const flush = () => new Promise((r) => setTimeout(r, 0));
const tick = async (n, dt = 50) => { const R = FakeRenderer.last; for (let i = 0; i < n; i++) { advance(dt); R.loopFn(now()); if (i % 10 === 9) await flush(); } };
const quiet = async (f) => { const w0 = console.warn, e0 = console.error; console.warn = () => {}; console.error = () => {}; try { return await f(); } finally { console.warn = w0; console.error = e0; } };
const build = (words) => quiet(async () => { const E = await loadEngine(), bp = planFor(words).bp, w = await E.kit.blueprintWorld(bp, {}); await tick(20); return { bp, w, api: globalThis.window.__bp }; });
/* the walker: steps toward a point at walking pace, keeping the height the world gives it */
const walk = async (ctl, x, z, max = 400) => { for (let i = 0; i < max; i++) { const b = ctl.body, dx = x - b.x, dz = z - b.z, d = Math.hypot(dx, dz); if (d < 0.15) return true; const st = Math.min(0.22, d); ctl.place(b.x + (dx / d) * st, b.y, b.z + (dz / d) * st); await tick(1); } return false; };
const ride = async (ctl, l, toY) => { await walk(ctl, l.x, l.z); for (let i = 0; i < 400 && Math.abs(ctl.body.y - toY) > 0.12; i++) await tick(1); await tick(6); return Math.abs(ctl.body.y - toY) < 0.15; };

describe("a station has decks", () => {
  it("the plan sets rooms on two decks, doors within a deck, and a lift where one room stands over another", () => { const { bp } = planFor("a space station"), I = bp.interior, up = I.rooms.filter((r) => r.deck === 1), low = I.rooms.filter((r) => !r.deck);
    expect(up.length).toBeGreaterThanOrEqual(5); expect(low.length).toBeGreaterThanOrEqual(9); expect(I.lifts.length).toBe(1); const l = I.lifts[0]; expect([l.from, l.to]).toEqual([0, 1]);
    for (const d of I.doors) { const near = I.rooms.filter((r) => Math.abs(d.x - r.x) <= r.w / 2 + 0.4 && Math.abs(d.z - r.z) <= r.d / 2 + 0.4 && (r.deck || 0) === (d.deck || 0)); expect(near.length).toBeGreaterThanOrEqual(2); }
    expect(I.doors.some((d) => d.deck === 1)).toBe(true); for (const d of I.doors) expect(Math.hypot(d.x - l.x, d.z - l.z)).toBeGreaterThan(2.5); expect(up.some((r) => /observation|cabin|comms/.test(r.name))).toBe(true); });
  it("a walker rides the lift to the upper deck, stands in every room there, and rides down again", async () => { const { bp, w, api } = await build("a space station"), ctl = w.ctl, I = bp.interior, L = api.lifts; expect(L.length).toBe(1); const gap = I.height + 0.4, l = L[0];
    expect(Math.abs(ctl.body.y)).toBeLessThan(0.3); expect(await ride(ctl, l, l.y1)).toBe(true); expect(l.rides).toBe(1);
    const hub = I.rooms.find((r) => r.id === "hub2"), side = l.x > hub.x ? -4 : 4; expect(await walk(ctl, hub.x + side, hub.z + (l.z > hub.z ? -1 : 1))).toBe(true); await tick(20); expect(Math.abs(ctl.body.y - gap)).toBeLessThan(0.08); /* the slab is stood on */
    for (const r of I.rooms.filter((q) => q.deck === 1 && q.role !== "corridor" && q.id !== "hub2")) { ctl.place(r.x + 1.8, gap + 0.3, r.z + 1.8); await tick(25); expect(Math.abs(ctl.body.y - gap)).toBeLessThan(0.15); }
    ctl.place(hub.x + side, gap + 0.1, hub.z); await tick(5); expect(await ride(ctl, l, l.y0)).toBe(true); expect(l.rides).toBe(2); expect(await walk(ctl, 0, 0)).toBe(true); await tick(10); expect(Math.abs(ctl.body.y)).toBeLessThan(0.2);
    let slabs = 0, furnUp = 0; api.scene.traverse((o) => { if (o.name === "deck-slab") slabs++; if (/^furn-/.test(o.name) && o.parent && o.parent.name === "deck-1") furnUp++; }); expect(slabs).toBeGreaterThanOrEqual(5); expect(furnUp).toBeGreaterThanOrEqual(3); }, 170000);
});

describe("inside a giant tree", () => {
  it("three ring galleries stand on the inner wall and a walker rides from the floor to the top one", async () => { const { bp, w, api } = await build("a village inside a giant hollow tree"), ctl = w.ctl, s = bp.terrain.format.script; expect(s.hollow).toBeTruthy();
    let tree = null; api.scene.traverse((o) => { if (o.name === "hollow-tree") tree = o; }); expect(tree).toBeTruthy(); const st = tree.userData.stats; expect(st.rings).toBe(3); expect(st.lifts).toBe(3); expect(st.boards).toBeGreaterThan(600); expect(tree.children.some((c) => c.name === "trunk-wall")).toBe(true); expect(tree.children.some((c) => c.name === "crown")).toBe(true);
    const L = api.lifts, rings = tree.userData.rings, cx = s.hollow.x, cz = s.hollow.z; expect(L.length).toBe(3);
    for (const [k, l] of L.entries()) { if (k === 0) { ctl.place(l.x, l.y0 + 0.3, l.z); await tick(10); } else { /* along the gallery to the next lift, standing on boards all the way */ const lv = rings[k - 1], a0 = Math.atan2(ctl.body.z - cz, ctl.body.x - cx), a1 = Math.atan2(l.z - cz, l.x - cx); let da = a1 - a0; while (da > Math.PI) da -= 6.2832; while (da < -Math.PI) da += 6.2832; const n = Math.ceil(Math.abs(da) / 0.05);
        for (let i = 1; i <= n; i++) { const a = a0 + (da * i) / n, ix = ((Math.round((a / 6.2832) * lv.rad.length) % lv.rad.length) + lv.rad.length) % lv.rad.length, rw = lv.rad[ix]; expect(rw).toBeGreaterThan(0); const rm = rw - lv.w / 2 + 0.3; await walk(ctl, cx + Math.cos(a) * rm, cz + Math.sin(a) * rm, 60); if (i % 5 === 0) expect(Math.abs(ctl.body.y - lv.y)).toBeLessThan(0.12); } }
      expect(await ride(ctl, l, l.y1)).toBe(true); /* step onto the gallery and stand there */ const lv = rings[k], a = Math.atan2(l.z - cz, l.x - cx), ix = ((Math.round((a / 6.2832) * lv.rad.length) % lv.rad.length) + lv.rad.length) % lv.rad.length, rm = lv.rad[ix] - lv.w / 2 + 0.3; expect(await walk(ctl, cx + Math.cos(a) * rm, cz + Math.sin(a) * rm, 80)).toBe(true); await tick(20); expect(Math.abs(ctl.body.y - lv.y)).toBeLessThan(0.12); }
    expect(ctl.body.y).toBeGreaterThan(26); }, 170000);
});

describe("under rock and under the sea", () => {
  it("a cave has its roof overhead everywhere a figure stands, shafts of light through it and crystals that glow", async () => { const { bp, api } = await build("a crystal cave deep underground"); let roof = null; api.scene.traverse((o) => { if (o.name === "cave-roof") roof = o; }); expect(roof).toBeTruthy(); const st = roof.userData.stats; expect(st.shafts).toBeGreaterThanOrEqual(2); expect(st.crystals).toBeGreaterThan(20); expect(st.clear).toBeGreaterThan(8);
    expect(Math.hypot(bp.spawn.x, bp.spawn.z)).toBeLessThan(st.R * 0.9); for (const q of bp.structures) expect(Math.hypot(q.x, q.z)).toBeLessThan(st.R); let n = 0; roof.traverse((o) => { if (o.name === "light-shaft") n++; }); expect(n).toBe(st.shafts); }, 120000);
  it("kelp and rock stand on the sea floor outside the dome", async () => { const { api } = await build("an underwater dome city"); let sf = null, dome = null; api.scene.traverse((o) => { if (o.name === "sea-floor") sf = o; if (o.name === "sea-dome") dome = o; }); expect(dome).toBeTruthy(); expect(sf).toBeTruthy(); const st = sf.userData.stats; expect(st.kelp).toBeGreaterThan(150); expect(st.rocks).toBeGreaterThan(40);
    const kelp = sf.children.find((c) => c.name === "kelp"), m = new (kelp.matrix.constructor)(), R = dome.userData.R; for (let i = 0; i < kelp.count; i += 7) { kelp.getMatrixAt(i, m); const e = m.elements; expect(Math.hypot(e[12] - dome.position.x, e[14] - dome.position.z)).toBeGreaterThan(R); } }, 120000);
});
