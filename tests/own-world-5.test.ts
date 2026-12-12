// @ts-nocheck
/* Loop round 5, front W: land that stood empty has something on it, a place that is inside something is built inside it, the first view is open,
   and a world saved before the world script still opens as it was. Each test but the last fails on the round 4 code (the last guards old worlds). */
import fs from "node:fs";
import { describe, it, expect } from "vitest";
import { loadEngine, advance, now, FakeRenderer } from "./harness/engine-env.mjs";
import { planFor, IDEAS } from "./harness/see-world";
import { landUse } from "@/lib/review/eyes";
import { enclosureOf, wantedMarks } from "@/lib/visual/worldscript-traits";
const flush = () => new Promise((r) => setTimeout(r, 0));
const tick = async (n, dt = 50) => { const R = FakeRenderer.last; for (let i = 0; i < n; i++) { advance(dt); R.loopFn(now()); if (i % 10 === 9) await flush(); } };
const open = async (bp) => { const w0 = console.warn, e0 = console.error; console.warn = () => {}; console.error = () => {}; try { const E = await loadEngine(), w = await E.kit.blueprintWorld(bp, {}); await tick(20); return { w, api: globalThis.window.__bp }; } finally { console.warn = w0; console.error = e0; } };
const S = (w) => planFor(w).bp.terrain.format.script;

describe("land that would stand empty has what the place would have", () => {
  it("a city has parks, plazas and yards, a wreck its debris, a frozen lake its huts, a canyon its camps, and the land is in use", () => {
    const kinds = (w) => new Set((S(w).sights || []).map((q) => q.kind)); expect([...kinds("a neon city in the rain")].sort()).toEqual(["park", "plaza", "yard"]); expect(kinds("a crashed starship in the dunes").has("debris")).toBe(true); expect(kinds("a frozen lake town").has("huts")).toBe(true); expect(kinds("a desert canyon with a river").has("camp")).toBe(true);
    for (const w of ["a neon city in the rain", "a crashed starship in the dunes", "a frozen lake town", "a desert canyon with a river"]) { const { bp } = planFor(w), s = bp.terrain.format.script; expect(landUse(bp).share, w).toBeGreaterThanOrEqual(0.6); for (const q of s.sights) for (const b of bp.structures) if (b.kind !== "bridge") expect(Math.hypot(b.x - q.x, b.z - q.z), w).toBeGreaterThan((b.size || 6) * 0.5 + (q.r || 10) - 2); for (const v of bp.vegetation) for (const [x, z] of v.spots) for (const q of s.sights) expect(Math.hypot(x - q.x, z - q.z)).toBeGreaterThan(q.r || 10); }
    let min = 1; for (const w of IDEAS) { const u = landUse(planFor(w).bp); if (u) min = Math.min(min, u.share); } expect(min).toBeGreaterThanOrEqual(0.58); });
  it("the engine builds every sight in one mesh, solid where it is large", async () => { const { bp } = planFor("a neon city in the rain"), { api } = await open(bp); let g = null; api.scene.traverse((o) => { if (o.name === "sights") g = o; }); expect(g).toBeTruthy(); const st = g.userData.stats; expect(st.sights).toBe(bp.terrain.format.script.sights.length); expect(st.draws).toBe(1); expect(st.boxes).toBeGreaterThan(st.sights * 8); expect(g.userData.solids.length).toBeGreaterThan(st.sights); const yard = bp.terrain.format.script.sights.find((q) => q.kind === "yard"); expect(yard).toBeTruthy(); }, 120000);
});

describe("a place that is inside something is built inside it", () => {
  it("nothing of a cave stands on the rock over it, and its land in use is counted under the roof", () => { for (const w of ["a cave of crystals", "a dwarven mine under a mountain"]) { const { bp } = planFor(w), s = bp.terrain.format.script, enc = enclosureOf(s); expect(enc).toBeTruthy(); for (const q of bp.structures) expect(Math.hypot(q.x - enc.x, q.z - enc.z), w + " " + q.id).toBeLessThan(enc.r / 0.8); for (const t of s.settle) expect(Math.hypot(t.x - enc.x, t.z - enc.z)).toBeLessThan(enc.r / 0.8); expect(landUse(bp).share, w).toBeGreaterThanOrEqual(0.58); }
    expect(enclosureOf(S("an underwater dome city"))).toBeTruthy(); expect(enclosureOf(S("a medieval walled town"))).toBeNull(); });
});

describe("the first view is open", () => {
  it("no wall fills it and no house stands on the start, in any of the forty", () => { for (const w of IDEAS) { const { bp } = planFor(w); if (bp.interior) continue; const sp = bp.spawn, fx = Math.sin(sp.yaw || 0), fz = Math.cos(sp.yaw || 0); for (const q of bp.structures) { if (q.kind === "bridge") continue; const dx = q.x - sp.x, dz = q.z - sp.z, rad = (q.size || 6) * 0.5, al = dx * fx + dz * fz, off = Math.abs(dx * fz - dz * fx); if (!/^lm-/.test(q.id)) expect(Math.hypot(dx, dz) - rad, w + " " + q.id).toBeGreaterThanOrEqual(6.9); if (al > 0 && off < rad + 1.5) expect(al - rad, w + " ahead " + q.id).toBeGreaterThanOrEqual(12); } } });
  it("a market town has its guild hall and buttercross, a walled town its church and cross", () => { const mk = wantedMarks("a medieval market town by a river").map((m) => m.name), wl = wantedMarks("a medieval walled town").map((m) => m.name); expect(mk).toContain("the guild hall"); expect(mk).not.toContain("the church"); expect(wl).toContain("the church"); expect(wl).not.toContain("the guild hall"); });
});

describe("a world saved before the world script opens as it was", () => {
  it("the stored outdoor blueprint builds with none of the new forms, the hero on its ground, and is not rewritten", async () => { const raw = fs.readFileSync("tests/fixtures/blueprint-before-script.json", "utf8"), bp = JSON.parse(raw); expect(bp.terrain.format && bp.terrain.format.script).toBeFalsy(); const { w, api } = await open(bp);
    const names = []; api.scene.traverse((o) => { if (/^(sights|hollow-tree|sea-floor|sea-dome|cave-roof|lift|deck-\d|decks|boardwalks)$/.test(o.name)) names.push(o.name); }); expect(names).toEqual([]); expect(api.lifts).toEqual([]); const b = w.ctl.body, gy = api.land.heightAt(b.x, b.z); expect(Math.abs(b.y - gy)).toBeLessThan(1.2);
    const after = JSON.parse(JSON.stringify(bp)), before = JSON.parse(raw); expect(after.structures.map((q) => [q.id, q.x, q.z])).toEqual(before.structures.map((q) => [q.id, q.x, q.z])); expect(Math.hypot(after.spawn.x - before.spawn.x, after.spawn.z - before.spawn.z)).toBeLessThan(0.5); /* the engine settles the start a hair, as it always did */ expect(after.terrain.format).toEqual(before.terrain.format); expect(after.paths.length).toBe(before.paths.length); }, 120000);
  it("the stored rooms blueprint is one deck with its walls, no slab and no lift", async () => { const bp = JSON.parse(fs.readFileSync("tests/fixtures/blueprint-rooms-before-decks.json", "utf8")); expect(bp.interior.rooms.every((r) => !r.deck)).toBe(true); const { w, api } = await open(bp); let slabs = 0, decks = 0; api.scene.traverse((o) => { if (o.name === "deck-slab") slabs++; if (/^deck-\d/.test(o.name)) decks++; }); expect(slabs).toBe(0); expect(decks).toBe(0); expect(api.lifts).toEqual([]); expect(api.land.userData.walls.length).toBeGreaterThan(3); expect(Math.abs(w.ctl.body.y)).toBeLessThan(0.3); }, 120000);
});
