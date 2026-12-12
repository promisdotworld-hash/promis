// @ts-nocheck
/* front LOOK2: in the running world a kit's stand-ins wear the made models when they arrive, in place. The makers are stubbed: a made model is a
   small coloured mesh the stub kit hands back. Fails on the code before it: there was no pkKitModels, and nothing in a kit world ever took a
   made figure for its heroes, foes or animals. */
import { describe, it, expect } from "vitest";
import * as THREE from "three";
import { loadEngine } from "./harness/engine-env.mjs";
import { planFor } from "./harness/see-world";
import { applyKit } from "../src/lib/kits/index";
import { applyStyle } from "../src/lib/visual/style";
import { withKitCast } from "../src/lib/kits/cast";

const quiet = async (f) => { const w0 = console.warn, e0 = console.error; console.warn = () => {}; console.error = () => {}; try { return await f(); } finally { console.warn = w0; console.error = e0; } };
async function sceneOf(words, style) { return quiet(async () => { let bp = applyKit(planFor(words).bp, words); if (style) bp = applyStyle(bp, style, words); bp = withKitCast(bp, words); const E = await loadEngine(); const w = await E.kit.blueprintWorld(bp, {}); const api = globalThis.window.__bp; return { bp, E, api, scene: api && api.stage ? api.stage.scene : w.stage.scene, w }; }); }
/* a stub maker: models "made" for the given cast ids, one mesh each, 1 unit tall, so the wearer must size them */
const stubKit = (made) => ({ calls: [], async model(ref, o) { this.calls.push(ref); const id = String(ref).match(/w-kit-(.+)\.glb$/)?.[1]; const g = new THREE.Group(); if (!id || !made.has(id)) return g;
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1, 0.3), new THREE.MeshStandardMaterial({ color: "#c04040" })); m.position.y = 0.5; m.name = "made-" + id; g.add(m); return g; } });
const actors = (scene) => { const out = []; scene.traverse((q) => { const k = (q.userData && q.userData.kitCast) || (q.geometry && q.geometry.userData && q.geometry.userData.dressed); if (k && (q.isMesh || q.userData.kitCast)) out.push(q); }); return out; };
const snap = (q) => ({ uuid: q.uuid, id: q.id, pos: q.position.toArray().map((v) => +v.toFixed(4)), parent: q.parent && q.parent.uuid, data: JSON.stringify(Object.fromEntries(Object.entries(q.userData).filter(([k]) => k !== "kitWorn"))), count: q.count });

describe("front LOOK2: stand-ins wear the made cast in place", () => {
  it("MOBA: the world sets up the wearer; six hero stand-ins wear six made heroes, same object, same place, same state", async () => {
    const { bp, scene, api } = await sceneOf("a three-lane battle of mages in a jungle temple", "toon"), T = globalThis.__pkTest;
    expect(api.kitModels, "the world built its own wearer").toBeTruthy(); expect(api.kitModels.cast.length).toBeGreaterThanOrEqual(6);
    const heroes = actors(scene).filter((q) => !q.isInstancedMesh && /^figure-/.test(q.geometry?.userData?.dressed || "")); expect(heroes.length).toBeGreaterThanOrEqual(6);
    const before = heroes.map(snap), all = [...bp.kitCast, ...(bp.kitCastLater || [])], kit = stubKit(new Set(all.map((c) => c.id)));
    const km = T.kitModels({ kit, bp, scene }); await km.first;
    heroes.forEach((q, i) => { expect(snap(q)).toEqual(before[i]); const worn = km.wornOf(q); expect(worn, q.geometry.userData.dressed).toMatch(/^moba-/);
      const made = q.children.find((c) => c.userData.made); expect(made, "the made model is inside the stand-in").toBeTruthy(); expect((Array.isArray(q.material) ? q.material : [q.material]).every((m) => m.visible === false)).toBe(true);
      const b = new THREE.Box3().setFromObject(made); q.geometry.computeBoundingBox(); const h = (q.geometry.boundingBox.max.y - q.geometry.boundingBox.min.y) * q.scale.y; expect(b.max.y - b.min.y).toBeCloseTo(h, 1); });
    expect(new Set(heroes.map((q) => km.wornOf(q))).size).toBe(6); /* each hero its own model */
    const n = await km.pass(null); expect(n, "a second pass wears nothing twice").toBe(0); km.dispose();
  }, 120000);

  it("a crowd drawn as one instanced mesh takes the model's shape for every member, keeping count and matrices", async () => {
    const { bp, scene } = await sceneOf("a three-lane battle of mages in a jungle temple", "toon"), T = globalThis.__pkTest;
    const crowd = actors(scene).filter((q) => q.isInstancedMesh); expect(crowd.length).toBeGreaterThan(0);
    const mats = crowd.map((q) => Array.from(q.instanceMatrix.array.slice(0, 32))), counts = crowd.map((q) => q.count), ids = crowd.map((q) => q.uuid);
    const km = T.kitModels({ kit: stubKit(new Set([...bp.kitCast, ...(bp.kitCastLater || [])].map((c) => c.id))), bp, scene }); await km.first;
    crowd.forEach((q, i) => { expect(q.uuid).toBe(ids[i]); expect(q.count).toBe(counts[i]); expect(Array.from(q.instanceMatrix.array.slice(0, 32))).toEqual(mats[i]); if (km.wornOf(q)) expect(q.geometry.userData.made).toBe(true); });
    expect(crowd.some((q) => km.wornOf(q))).toBe(true); km.dispose();
  }, 120000);

  it("late swap: nothing made yet keeps the stand-ins; when the model arrives the next pass (models-ready) wears it", async () => {
    const { bp, scene } = await sceneOf("a dwarven dungeon raid with a healer and a tank", "gothic"), T = globalThis.__pkTest, made = new Set(), kit = stubKit(made);
    const km = T.kitModels({ kit, bp, scene }); await km.first; expect(actors(scene).some((q) => km.wornOf(q))).toBe(false);
    const brute = bp.kitCast.find((c) => c.id === "dungeon-brute"); expect(brute).toBeTruthy(); made.add(brute.id);
    globalThis.window.dispatchEvent?.(Object.assign(new (globalThis.window.Event || Event)("message"), { data: { type: "promis-models-ready", refs: ["assets/3d/w-kit-dungeon-brute.glb"] } }));
    await km.pass(["assets/3d/w-kit-dungeon-brute.glb"]); const worn = actors(scene).filter((q) => km.wornOf(q)); expect(worn.length).toBeGreaterThan(0); expect(worn.every((q) => km.wornOf(q) === "dungeon-brute")).toBe(true); km.dispose();
  }, 120000);

  it("tagged groups wear too: the farm's hen and cow keep their place, their life and their id", async () => {
    const { bp, scene } = await sceneOf("a cozy farm on a turtle's back", "toon"), T = globalThis.__pkTest;
    const groups = actors(scene).filter((q) => q.userData.kitCast && /^farm-/.test(q.userData.kitCast)); expect(groups.length).toBeGreaterThan(0);
    const before = groups.map(snap), km = T.kitModels({ kit: stubKit(new Set(["farm-hen", "farm-cow"])), bp, scene }); await km.first;
    groups.forEach((q, i) => { expect(snap(q)).toEqual(before[i]); expect([...bp.kitCast, ...(bp.kitCastLater || [])].find((c) => c.id === km.wornOf(q)).dress).toContain(q.userData.kitCast); expect(q.children.filter((c) => !c.userData.made).every((c) => c.visible === false)).toBe(true); }); km.dispose();
  }, 120000);

  it("a model over the triangle budget leaves a crowd as its stand-in and says so", async () => {
    const { bp, scene } = await sceneOf("survive the zombie night in a neon city", "candy"), T = globalThis.__pkTest;
    const heavy = { async model() { const g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.SphereGeometry(0.5, 512, 512), new THREE.MeshStandardMaterial())); return g; } };
    const crowd = actors(scene).filter((q) => q.isInstancedMesh), g0 = crowd.map((q) => q.geometry); expect(crowd.length).toBeGreaterThan(0);
    const km = T.kitModels({ kit: heavy, bp, scene }); await km.first;
    crowd.forEach((q, i) => expect(q.geometry).toBe(g0[i])); expect(km.log.some((l) => /over budget/.test(l))).toBe(true); km.dispose();
  }, 120000);
});

describe("front LOOK2: a made figure faces the way its stand-in faces", () => {
  it("a Tripo figure (front along +x, spread along z) is turned to face +z; one already facing +z is left alone", async () => {
    await loadEngine(); const T = globalThis.__pkTest, scene = new THREE.Scene(), bp = { kitCast: [{ id: "x", dress: ["figure-mage"], height: 1.8 }, { id: "z", dress: ["figure-tank"], height: 1.8 }] };
    const stand = (k) => { const g = new THREE.BoxGeometry(0.5, 1.8, 0.3); g.userData.dressed = k; const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial()); scene.add(m); return m; }, a = stand("figure-mage"), b = stand("figure-tank");
    const kit = { async model(ref) { const g = new THREE.Group(), side = /w-kit-x/.test(ref); g.add(new THREE.Mesh(new THREE.BoxGeometry(side ? 0.3 : 0.6, 1, side ? 0.6 : 0.3), new THREE.MeshStandardMaterial())); return g; } };
    const km = T.kitModels({ kit, bp, scene }); await km.first;
    const box = (m) => new THREE.Box3().setFromObject(m.children.find((c) => c.userData.made)), wa = box(a), wb = box(b);
    expect(wa.max.x - wa.min.x).toBeGreaterThan(wa.max.z - wa.min.z); expect(wb.max.x - wb.min.x).toBeGreaterThan(wb.max.z - wb.min.z); km.dispose();
  });
});
