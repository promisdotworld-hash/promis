// @ts-nocheck
/* Fixer 5, from the owner's recording of 28 Nov 2026 (the live canyon): "the character becomes upside down and stretched like some figure from
   Fantastic Four" (frames 11 and 21 to 25: the second jump turned the whole figure head over heels about its hips, and with dt held at 0.05 in a
   full world the 0.42 s spin filled a second of screen), and "the sword the wrong way" (a made sword whose guard sits in the last tenth of its
   length was held by its blade; on a rig made elsewhere the blade, laid once, turned with every twist of the hand bone).
   Fails on the code before the fix: the double jump put the hero's hip-to-head line below level, and the sword below was held at its tip. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { loadEngine } from "./harness/engine-env.mjs";
import { planFor } from "./harness/see-world";
import { tick, key } from "./harness/torture-walker.mjs";
const quiet = async (f) => { const w0 = console.warn, e0 = console.error; console.warn = () => {}; console.error = () => {}; try { return await f(); } finally { console.warn = w0; console.error = e0; } };
const fnFrom = (file, name, T) => { const src = fs.readFileSync(file, "utf8"), i = src.indexOf(`function ${name}(`), j = src.indexOf("\nfunction ", i + 10); return new Function("THREE", src.slice(i, j < 0 ? undefined : j) + `; return ${name};`)(T); };
describe("the hero keeps his body", () => {
  it("a double jump never turns the hero head down, and the body never stretches or shrinks by more than 5 percent", async () => { await quiet(async () => {
    const E = await loadEngine(), T = E.THREE || globalThis.THREE, w = await E.kit.blueprintWorld(planFor("a desert canyon with a river").bp, {}); await tick(60); const h = w.hero;
    let hip = null, head = null; h.group.traverse((o) => { if (!o.isBone) return; if (!hip && /hip|pelvis/i.test(o.name)) hip = o; if (!head && /head/i.test(o.name) && !/end|top/i.test(o.name)) head = o; });
    const read = () => { h.group.updateWorldMatrix(true, true); const up = new T.Vector3(0, 1, 0).applyQuaternion(h.group.getWorldQuaternion(new T.Quaternion())); let line = null; if (hip && head) { const a = hip.getWorldPosition(new T.Vector3()), b = head.getWorldPosition(new T.Vector3()); line = b.sub(a); } let len = null; if (hip && head) { len = 0; for (let o = head; o && o !== hip && o.parent; o = o.parent) len += o.getWorldPosition(new T.Vector3()).distanceTo(o.parent.getWorldPosition(new T.Vector3())); } return { up: up.y, dy: line ? line.y : null, len }; }; /* ANIM (2 Dec 2026): the length is measured along the bones from the hips to the head. The hero now jumps on real motion capture (the pack's Jump_Start crouches and tucks the spine, as a body does: hips to head 9 percent shorter in the source clip itself), so the straight line between them is no measure of a stretch; the bones' own lengths are */
    const rest = read(), seen = []; key("keydown", "Space"); await tick(3); key("keyup", "Space"); await tick(6); key("keydown", "Space"); await tick(2, 1000 / 60, () => seen.push(read())); key("keyup", "Space"); await tick(70, 1000 / 60, () => seen.push(read()));
    fs.mkdirSync("node_modules/.promis-harness/f5", { recursive: true }); fs.writeFileSync("node_modules/.promis-harness/f5/flip.json", JSON.stringify({ rest, min: Math.min(...seen.map((s) => s.up)), dy: seen.map((s) => s.dy).filter((v) => v != null).slice(0, 80) }));
    for (const s of seen) { expect(s.up).toBeGreaterThan(0.6); if (s.dy != null && rest.len) { expect(s.dy).toBeGreaterThan(0); expect(Math.abs(s.len - rest.len) / rest.len).toBeLessThan(0.05); } } }); }, 120000);
  it("a made sword with its guard close to the end is held by its grip, blade forward (and with no guard, by its round end)", async () => { const E = await loadEngine(), T = E.THREE || globalThis.THREE, gripOf = fnFrom("engine/src/3-characters.js", "gripOf", T), mat = new T.MeshBasicMaterial();
    const sword = (guardAt, flipIt) => { const g = new T.Group(), add = (w, h, d, z) => { const m = new T.Mesh(new T.BoxGeometry(w, h, d), mat); m.position.z = flipIt ? 1 - z : z; g.add(m); }; add(0.03, 0.03, guardAt, guardAt / 2); add(0.26, 0.04, 0.03, guardAt + 0.015); add(0.08, 0.01, 1 - guardAt - 0.03, (1 + guardAt + 0.03) / 2); g.updateMatrixWorld(true); return g; };
    const a = gripOf(sword(0.05, false), "sword"), b = gripOf(sword(0.05, true), "sword"); expect(a.flip).toBe(false); expect(b.flip).toBe(true); expect(a.z).toBeLessThan(0.1); expect(b.z).toBeGreaterThan(0.9);
    const bare = (flipIt) => { const g = new T.Group(), add = (w, h, d, z) => { const m = new T.Mesh(new T.BoxGeometry(w, h, d), mat); m.position.z = flipIt ? 1 - z : z; g.add(m); }; add(0.035, 0.035, 0.2, 0.1); add(0.09, 0.012, 0.8, 0.6); g.updateMatrixWorld(true); return g; };
    expect(gripOf(bare(false), "sword").flip).toBe(false); expect(gripOf(bare(true), "sword").flip).toBe(true); }, 60000);
  it("on a rig made elsewhere the blade is laid from the forearm every frame: the tip stays ahead at rest and all through a run", async () => { await quiet(async () => {
    const E = await loadEngine(), T = E.THREE || globalThis.THREE, w = await E.kit.blueprintWorld(planFor("a pirate cove with a lighthouse").bp, {}); await tick(40); const h = w.hero, hand = h.parts && h.parts.handR; if (!hand || !hand.isBone) return;
    h.setWeapon({ kind: "sword", cls: "melee", color: new T.Color("#b0b0b0") }); await tick(30);
    const ahead = () => { const wp = hand.children[hand.children.length - 1]; h.group.updateWorldMatrix(true, true); const b = new T.Vector3(0, 0, 1).applyQuaternion(wp.getWorldQuaternion(new T.Quaternion())), fw = new T.Vector3(0, 0, 1).applyQuaternion(h.group.getWorldQuaternion(new T.Quaternion())); return b.dot(fw); };
    const rest = ahead(); const run = []; key("keydown", "KeyW"); await tick(40, 1000 / 60, (i) => { if (i % 5 === 4) run.push(ahead()); }); key("keyup", "KeyW"); await tick(30);
    fs.writeFileSync("node_modules/.promis-harness/f5/grip.json", JSON.stringify({ rest, run }));
    expect(rest).toBeGreaterThan(0.5); for (const r of run) expect(r).toBeGreaterThan(0.3); }); }, 120000);
});
