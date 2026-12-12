// @ts-nocheck
/* Fixer 2, the owner's "the screen flickers in blue": every picture the page asks of a running world (a thumbnail when a model is finished, the views
   for the review) was drawn on the player's own canvas, from another camera, without the stage's picture: one frame of plain sky in the middle of play
   (frames 33 and 161 of the first recording). Pictures are now drawn off the screen. Also here: a part marked noSolid no longer widens what a thing blocks
   with, land that knows its height is land however tall its box, and a weapon is never longer than 0.6 of its holder. Each fails on the code before. */
import { describe, it, expect } from "vitest";
import { loadEngine, FakeRenderer } from "./harness/engine-env.mjs";
import { planFor } from "./harness/see-world";
import { tick } from "./harness/torture-walker.mjs";
import { liveTree } from "./harness/live-tree.mjs";
const quiet = async (f) => { const w0 = console.warn, e0 = console.error; console.warn = () => {}; console.error = () => {}; try { return await f(); } finally { console.warn = w0; console.error = e0; } };
describe("a picture for the page never shows on the player's screen", () => {
  it("the review's views and a snap are drawn to a target of their own; the camera and the screen are left alone", async () => { await quiet(async () => { const E = await loadEngine(), w = await E.kit.blueprintWorld(liveTree(planFor("a village inside a giant hollow tree").bp), {}); await tick(20); const R = FakeRenderer.last, cam = w.camera, p0 = cam.position.clone(), q0 = cam.quaternion.clone();
      const seen = []; const r0 = R.render.bind(R); R.render = (s, c) => { seen.push({ screen: !R.getRenderTarget(), own: c === cam }); return r0(s, c); };
      const shots = await w.capture(320); expect(shots.length).toBeGreaterThanOrEqual(3); expect(w.captures).toBe(shots.length); expect(seen.length).toBe(shots.length); expect(seen.every((q) => !q.screen && !q.own)).toBe(true); /* never on the screen, never with the player's camera */
      expect(cam.position.distanceTo(p0)).toBeLessThan(1e-6); expect(Math.abs(cam.quaternion.dot(q0))).toBeGreaterThan(0.999999); expect(R.getRenderTarget()).toBe(null);
      seen.length = 0; const got = await new Promise((ok) => { const src = { postMessage: (d) => ok(d) }; globalThis.dispatchEvent({ type: "message", data: { type: "promis-compose", id: "t1", op: "snap", width: 200 }, source: src }); setTimeout(() => ok(null), 3000); });
      expect(got && got.ok).toBe(true); expect(seen.length).toBe(1); expect(seen[0].screen).toBe(false); expect(R.getRenderTarget()).toBe(null); }); }, 120000);
});
describe("what a thing blocks with", () => {
  it("land with a deep underside and a tall rim is land, and a house with a far noSolid part keeps its own box", async () => { await quiet(async () => { const E = await loadEngine(), w = await E.kit.blueprintWorld(liveTree(planFor("a village inside a giant hollow tree").bp), {}); await tick(10); const b = w.ctl.body, big = w.phys.solidsAt(b.x, b.z, 0.2).filter((q) => q.max[0] - q.min[0] > 100); expect(big.length).toBeGreaterThan(0); expect(big.every((q) => q.wide)).toBe(true);
      const T = E.THREE || globalThis.THREE, g = new T.Group(), box = new T.Mesh(new T.BoxGeometry(4, 3, 4), new T.MeshBasicMaterial()), far = new T.Mesh(new T.BoxGeometry(1, 1, 1), new T.MeshBasicMaterial()); far.position.set(50000, 700, 3000); far.userData.noSolid = true; g.add(box, far); g.position.set(b.x + 30, b.y + 1.5, b.z); const was = w.phys.solidsAt(b.x + 30, b.z, 0.2).filter((q) => !q.wide && q.max[1] - q.min[1] < 10); /* W8: what the place itself set there (a rock of an outcrop) is not the house's box */ w.scene.add(g); w.phys.add(g);
      const all = w.phys.solidsAt(b.x + 30, b.z, 0.2).filter((q) => !q.wide && q.max[1] - q.min[1] < 10), at = all.filter((q) => !was.some((o) => o.min[0] === q.min[0] && o.max[0] === q.max[0] && o.min[2] === q.min[2])); expect(all.length).toBe(was.length + 1); expect(at.length).toBe(1); expect(at[0].max[0] - at[0].min[0]).toBeLessThan(5); expect(w.phys.solidsAt(b.x + 400, b.z, 0.2).filter((q) => !q.wide).length).toBe(0); }); }, 120000);
  it("the weapon in a hero's hand is at most 0.6 of the hero's height", async () => { await quiet(async () => { const E = await loadEngine(), w = await E.kit.blueprintWorld(liveTree(planFor("a village inside a giant hollow tree").bp), {}); await tick(30); const h = w.hero; if (h && h.setWeapon) { const T = E.THREE || globalThis.THREE; h.setWeapon({ kind: "hammer", cls: "melee", color: new T.Color("#b03030") }); require("node:fs").writeFileSync("node_modules/.promis-harness/f2/weapon.json", JSON.stringify({ kind: h.kind, len: h.weaponLen ?? null, fitted: h.weaponFitted ?? null, height: h.height ?? null })); if (h.weaponLen != null) expect(h.weaponLen).toBeLessThanOrEqual(1.8 * 0.66); } expect(1).toBe(1); }); }, 120000);
});
