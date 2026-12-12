// @ts-nocheck
/* Front Q2: the critic's half in the engine (engine/src/99998q-critic.js). Four views drawn off the screen (never with the player's camera,
   never on the canvas), the critic's fixes made live, and a block the critic set stays a block when the world is built again. Fails on the
   engine before (no criticViews, no criticFix, quality.massing ignored). */
import { describe, it, expect } from "vitest";
import * as THREE from "three";
import { loadEngine, FakeRenderer } from "./harness/engine-env.mjs";
import { planFor } from "./harness/see-world";
import { tick } from "./harness/torture-walker.mjs";
const quiet = async (f) => { const w0 = console.warn, e0 = console.error; console.warn = () => {}; console.error = () => {}; try { return await f(); } finally { console.warn = w0; console.error = e0; } };
const houseOf = (bp, w) => bp.structures.find((s) => /house|cottage|home|hut|inn|shop|hall|clay|granary|caravanserai/.test(`${s.kind} ${s.family} ${s.role ?? ""} ${s.note ?? ""}`) && w.objects.get(s.id) && !w.objects.get(s.id).userData.massing);

describe("front Q2: the critic's views and fixes in the engine", () => {
  it("draws the start, the main place, the view from above and the hero close up into targets of their own; the player's camera and screen are left alone", async () => { await quiet(async () => {
    const E = await loadEngine(), w = await E.kit.blueprintWorld(planFor("a medieval market town by a river").bp, {}); await tick(10); const R = FakeRenderer.last, cam = w.camera, p0 = cam.position.clone(), q0 = cam.quaternion.clone();
    const seen = [], r0 = R.render.bind(R); R.render = (s, c) => { seen.push({ screen: !R.getRenderTarget(), own: c === cam }); return r0(s, c); };
    const shots = w.criticViews(320); expect(shots.map((s) => s.name)).toEqual(["start", "place", "top", "hero"]); expect(w.criticShots).toBe(4);
    expect(seen.length).toBe(4); expect(seen.every((q) => !q.screen && !q.own)).toBe(true); expect(cam.position.distanceTo(p0)).toBeLessThan(1e-6); expect(Math.abs(cam.quaternion.dot(q0))).toBeGreaterThan(0.999999); expect(R.getRenderTarget()).toBe(null);
  }); }, 120000);
  it("makes the critic's fixes live: a thing taken out, a crate brought to size uniformly, a house stood as a plain block, the start camera turned", async () => { await quiet(async () => {
    const bp = JSON.parse(JSON.stringify(planFor("a medieval market town by a river").bp)), E = await loadEngine(), w = await E.kit.blueprintWorld(bp, {}); await tick(5);
    const house = houseOf(bp, w); expect(house).toBeTruthy(); const prop = bp.props.find((p) => w.objects.get(p.id) && p.kind !== "signature"); expect(prop).toBeTruthy();
    const crate = { id: "q2-crate", kind: "prop", family: "crate", x: bp.spawn.x + 5, z: bp.spawn.z + 5, provenance: "t", asset: { route: "none" } }; bp.props.push(crate); const box = new THREE.Mesh(new THREE.BoxGeometry(4, 4, 4), new THREE.MeshStandardMaterial()); box.position.set(crate.x, 2, crate.z); w.scene.add(box); w.objects.set(crate.id, box);
    const applied = w.criticFix([{ kind: "remove", target: prop.id }, { kind: "resize", target: crate.id, size: 1 }, { kind: "massing", target: house.id }, { kind: "face", yaw: 1.2 }, { kind: "remove", target: "nothing-here" }]);
    expect(applied.length).toBe(4); expect(w.objects.get(prop.id)).toBeFalsy(); expect(bp.props.some((p) => p.id === prop.id)).toBe(false);
    const s = new THREE.Vector3(); new THREE.Box3().setFromObject(w.objects.get(crate.id)).getSize(s); expect(s.y).toBeCloseTo(1, 2); expect(Math.abs(s.x - s.y)).toBeLessThan(0.01);
    expect(w.objects.get(house.id).userData.massing).toBe(true); expect(bp.quality.massing).toContain(house.id); expect(w.ctl.yaw).toBeCloseTo(1.2, 5); expect(bp.spawn.yaw).toBeCloseTo(1.2, 5);
  }); }, 120000);
  it("a house the critic set as a plain block is a block again when the world is built from its saved blueprint", async () => { await quiet(async () => {
    const plan = planFor("a medieval market town by a river").bp, E = await loadEngine(), w0 = await E.kit.blueprintWorld(JSON.parse(JSON.stringify(plan)), {}), house = houseOf(plan, w0); expect(house).toBeTruthy();
    const bp = JSON.parse(JSON.stringify(plan)); bp.quality = { ...(bp.quality ?? {}), massing: [house.id] }; const w = await E.kit.blueprintWorld(bp, {}); expect(w.objects.get(house.id).userData.massing).toBe(true);
    expect(w0.objects.get(house.id).userData.massing).toBeFalsy();
  }); }, 120000);
});
