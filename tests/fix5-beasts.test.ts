// @ts-nocheck
/* Fixer 5, from the owner's recording of 28 Nov 2026 (the camels of the caravan): "animals must be living objects even if you ride them, they should
   not stand still like cars". Fails on the code before the fix: there was no life for a made beast at all (pkCreatureLife did not exist), a stand-in
   beast nobody rode only bobbed a few millimetres, and a ridden one moved its legs at a cadence unrelated to its speed. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { loadEngine } from "./harness/engine-env.mjs";
import { planFor } from "./harness/see-world";
import { tick } from "./harness/torture-walker.mjs";
const lib = (T) => { const src = fs.readFileSync("engine/src/99999c5-creature-life.js", "utf8"); return new Function("THREE", src + "; return { pkCreatureLife, pkBeastShape, pkBeastWord };")(T); };
const beast = (T, headAt = 1) => { const g = new T.Group(), m = new T.MeshStandardMaterial({ color: "#c9a56b" }), add = (w, h, d, x, y, z) => { const b = new T.Mesh(new T.BoxGeometry(w, h, d), m); b.position.set(x, y, z); g.add(b); };
  add(0.7, 0.7, 1.8, 0, 1.3, 0); for (const [x, z] of [[0.25, 0.7], [-0.25, 0.7], [0.25, -0.7], [-0.25, -0.7]]) add(0.15, 1.0, 0.15, x, 0.5, z); add(0.25, 0.9, 0.25, 0, 1.95, 1.0 * headAt); add(0.3, 0.3, 0.5, 0, 2.35, 1.2 * headAt); add(0.08, 0.5, 0.08, 0, 1.2, -1.0 * headAt); g.updateMatrixWorld(true); return g; };
describe("animals are alive", () => {
  it("reads which end carries the head, on either axis", async () => { const E = await loadEngine(), T = E.THREE || globalThis.THREE, L = lib(T);
    const a = L.pkBeastShape(beast(T, 1)), b = L.pkBeastShape(beast(T, -1)); expect(a.ax).toBe("z"); expect(a.s).toBe(1); expect(b.s).toBe(-1); const r = beast(T, 1); r.rotation.y = Math.PI / 2; const holder = new T.Group(); holder.add(r); r.updateMatrixWorld(true); const c = L.pkBeastShape(holder); expect(c.ax).toBe("x");
    expect(L.pkBeastWord("a camel caravan")).toBe(true); expect(L.pkBeastWord("a market stall")).toBe(false); });
  it("standing, it breathes, grazes, looks round and at the one who comes near, and wanders a little near home but no further", async () => { const E = await loadEngine(), T = E.THREE || globalThis.THREE, L = lib(T), g = beast(T), cl = L.pkCreatureLife(g, { rand: (() => { let a = 12345; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; })() });
    const seen = new Set(); let maxD = 0; for (let i = 0; i < 1800; i++) { cl.tick(1 / 30, { group: g, home: [0, 0], hero: { x: 40, z: 40 }, ground: () => 0 }); seen.add(cl.state.mode); maxD = Math.max(maxD, Math.hypot(g.position.x, g.position.z)); }
    expect(seen.size).toBeGreaterThan(2); expect(maxD).toBeGreaterThan(0.3); expect(maxD).toBeLessThan(6); const p0 = cl.uniforms.pkHeadP.value, y0 = cl.uniforms.pkHeadY.value; let changed = false; for (let i = 0; i < 600; i++) { cl.tick(1 / 30, { group: g, home: [0, 0], hero: { x: 40, z: 40 }, ground: () => 0 }); if (Math.abs(cl.uniforms.pkHeadP.value - p0) > 0.1 || Math.abs(cl.uniforms.pkHeadY.value - y0) > 0.1) changed = true; } expect(changed).toBe(true);
    /* someone comes near and stands still: the head turns to them */ g.position.set(0, 0, 0); g.rotation.y = 0; for (let i = 0; i < 120; i++) cl.tick(1 / 30, { group: g, home: [0, 0], hero: { x: 4, z: 3 }, ground: () => 0, wander: false }); expect(cl.uniforms.pkHeadY.value).toBeGreaterThan(0.4); });
  it("ridden, its legs step at the cadence of its speed and a planted foot does not slide", async () => { const E = await loadEngine(), T = E.THREE || globalThis.THREE, L = lib(T), g = beast(T), cl = L.pkCreatureLife(g, {});
    for (const v of [1.5, 4, 9, 16]) { for (let i = 0; i < 60; i++) cl.tick(1 / 30, { speed: v, ridden: true }); const ph0 = cl.uniforms.pkPh.value; for (let i = 0; i < 30; i++) cl.tick(1 / 30, { speed: v, ridden: true }); const dph = cl.uniforms.pkPh.value - ph0; expect(dph).toBeGreaterThan(0.5); expect(Math.abs(cl.state.foot - v) / v).toBeLessThan(0.08); expect(cl.uniforms.pkGait.value).toBeGreaterThan(0.3); }
    for (let i = 0; i < 90; i++) cl.tick(1 / 30, { speed: 0, ridden: true }); expect(cl.uniforms.pkGait.value).toBeLessThan(0.05); });
  it("the materials keep their own colours and the stand-in beast to ride gets the same life", async () => { const E = await loadEngine(), T = E.THREE || globalThis.THREE, L = lib(T), g = beast(T), before = []; g.traverse((o) => { if (o.isMesh) before.push(o.material.color.getHexString()); }); L.pkCreatureLife(g, {}); const after = []; g.traverse((o) => { if (o.isMesh) after.push(o.material.color.getHexString()); }); expect(after).toEqual(before);
    const src = fs.readFileSync("engine/src/99999b-world-life.js", "utf8"); expect(src).toMatch(/v\.life = pkCreatureLife\(v\.body, \{ legs: false \}\)/); expect(src).toMatch(/if \(k === riding\) continue; if \(k\.v\.life/); });
  it("in a world, a camel to ride stands, grazes, looks round and takes a few steps by itself", async () => { const w0 = console.warn, e0 = console.error; console.warn = () => {}; console.error = () => {}; try {
    const E = await loadEngine(), bp = planFor("a desert canyon with a river").bp; bp.life = { ...(bp.life || {}), rides: [{ id: "camel1", kind: "horse", mount: "camel", x: bp.spawn.x + 6, z: bp.spawn.z + 2 }] };
    const w = await E.kit.blueprintWorld(bp, {}); await tick(30); let camel = null; w.scene.traverse((o) => { if (!camel && o.userData && o.userData.mount === "camel") camel = o; }); expect(camel).toBeTruthy(); const L = camel.userData.life; expect(L).toBeTruthy();
    const p0 = camel.position.clone(), modes = new Set(); let head = 0; for (let i = 0; i < 60; i++) { await tick(30); modes.add(L.state.mode); head = Math.max(head, Math.abs(L.state.headP) + Math.abs(L.state.headY)); }
    expect(modes.size).toBeGreaterThan(2); expect(head).toBeGreaterThan(0.3); expect(camel.position.distanceTo(p0)).toBeGreaterThan(0.2); expect(camel.position.distanceTo(p0)).toBeLessThan(7); } finally { console.warn = w0; console.error = e0; } }, 150000);
});
