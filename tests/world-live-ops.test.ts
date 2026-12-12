// @ts-nocheck: the world, the kit and the page are stand-ins built by hand here
/* Live changes to a running world (promis-world-ops, src/lib/creation/live-ops.ts): every op is applied in place, nothing reloads, the blueprint
   in memory keeps step. The module runs in node on three.js with a stand-in kit and world. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import * as THREE from "three";

const world = () => {
  globalThis.THREE = THREE; globalThis.bpwRecolor = () => {}; globalThis.bpwSway = () => {}; globalThis.waterTones = (c) => ({ deep: new THREE.Color(c), shallow: new THREE.Color(c).offsetHSL(0, 0, 0.2) });
  const bpwLiveOps = new Function(fs.readFileSync("engine/src/99999c-live-ops.js", "utf8") + "\nreturn bpwLiveOps;")();
  const scene = new THREE.Scene(), objects = new Map(), solids = [], standIns = [], vegWaiting = [], events = [], placed = [], reveals = [];
  const bp = { palette: { grass: "#55aa44", foliage: "#3a8a3a", ground: "#887766", wood: "#7a5a3c", wall: "#eee", roof: "#a33" }, water: { kind: "sea", level: -0.6, color: "#3a8fd0" },
    structures: [{ id: "s1", kind: "house", family: "house", x: 10, z: 10, yaw: 0, size: 8, colors: {}, asset: { route: "procedural", builder: "house" }, provenance: "observed" }],
    props: [{ id: "r1", kind: "rocks", family: "rocks", x: 4, z: 4, s: 1, yaw: 0, asset: { route: "procedural", builder: "rock" }, provenance: "expansion" }],
    vegetation: [{ family: "trees", kind: "round", leaf: "#3a8a3a", spots: [[0, 0, 1, 0], [3, 0, 1, 0], [30, 30, 1, 0]], provenance: "inferred" }, { family: "bushes", kind: "bush", leaf: "#3a8a3a", spots: [[1, 1, 1, 0]], provenance: "inferred" }], life: null };
  const water = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), new THREE.ShaderMaterial({ uniforms: { deep: { value: new THREE.Color("#123") }, shallow: { value: new THREE.Color("#456") } } })); objects.set("water", water); scene.add(water);
  const phys = { add: (m) => solids.push(m), remove: (m) => { const i = solids.indexOf(m); if (i >= 0) solids.splice(i, 1); } };
  const place = async (t, kind, size, asset) => { const m = new THREE.Group(); m.position.set(t.x, 0, t.z); m.rotation.y = t.yaw || 0; m.userData.kind = kind; m.userData.size = size; if (asset.route === "generate" && asset.ref) { m.userData.standIn = true; standIns.push({ args: [t, kind, size, asset], m }); } else phys.add(m); scene.add(m); objects.set(t.id, m); placed.push(t.id); events.push("PLACE:" + t.id); return m; };
  const trees = []; const kit = { animeTrees: (pts) => { const g = new THREE.Group(); g.userData.n = pts.length; trees.push(pts.length); return g; }, scatter: async (ref, pts) => { const g = new THREE.Group(); g.add(new THREE.Mesh()); g.userData.n = pts.length; return g; } };
  for (const v of bp.vegetation) { const g = kit.animeTrees(v.spots); scene.add(g); objects.set("veg:" + v.family, g); }
  for (const s of bp.structures) place(s, s.kind, s.size, s.asset); for (const p of bp.props) place(p, p.kind, 1.6, p.asset);
  const under = bp.structures.map((q) => ({ b: 0, id: q.id, x: q.x, z: q.z, r: 4.4 })), gA = new THREE.Color("#55aa44"), gB = new THREE.Color("#44993a"); let lifeSet = "none";
  const B = { event: (t, id) => events.push(t + ":" + id), reveal: (m) => reveals.push(m), instances() {} };
  const live = bpwLiveOps({ bp, kit, scene, phys, objects, H: () => 0, place, standIns, vegWaiting, B, W: bp.water, P: bp.palette, under, gA, gB, live: false, plantH: () => 8, sway: 0, applyLife: async (L) => { lifeSet = L; } });
  return { bp, live, scene, objects, solids, standIns, events, placed, reveals, under, water, gA, gB, life: () => lifeSet };
};

describe("a running world changes live, nothing reloads", () => {
  it("adds, moves and removes buildings in place: solid, revealed, kept off the grass, kept in the blueprint", async () => {
    const w = world(); const before = w.solids.length;
    const r = await w.live.apply([{ op: "structure_add", s: { id: "x1", kind: "tower", family: "tower", x: 20, z: -5, yaw: 1, size: 12, colors: {}, asset: { route: "procedural", builder: "tower" }, provenance: "inferred" } }]);
    expect(r).toEqual({ ok: true, applied: 1, failed: [] }); expect(w.objects.has("x1")).toBe(true); expect(w.solids.length).toBe(before + 1); expect(w.reveals.length).toBe(1); expect(w.bp.structures.some((s) => s.id === "x1")).toBe(true); expect(w.under.some((u) => u.id === "x1")).toBe(true);
    await w.live.apply([{ op: "structure_move", id: "x1", x: 40, z: 2, yaw: 0, size: 14 }]); expect(w.objects.get("x1").position.x).toBe(40); expect(w.objects.get("x1").userData.size).toBe(14); expect(w.solids.length).toBe(before + 1); expect(w.under.find((u) => u.id === "x1").x).toBe(40);
    await w.live.apply([{ op: "structure_remove", id: "x1" }]); expect(w.objects.has("x1")).toBe(false); expect(w.solids.length).toBe(before); expect(w.bp.structures.some((s) => s.id === "x1")).toBe(false); expect(w.under.some((u) => u.id === "x1")).toBe(false); expect(w.events).toContain("REMOVE_OBJECT:x1");
  });
  it("a thing still being made stands in and is registered for the live swap", async () => { const w = world();
    await w.live.apply([{ op: "prop_add", p: { id: "lh", kind: "made", family: "made", x: 5, z: 5, s: 1, yaw: 0, size: 9, asset: { route: "generate", ref: "assets/3d/w-lighthouse.glb", prompt: "a lighthouse", provider: "tripoV31", status: "planned" }, provenance: "inferred" } }]);
    expect(w.standIns.some((e) => e.args[0].id === "lh")).toBe(true); expect(w.bp.props.some((p) => p.id === "lh")).toBe(true);
    await w.live.apply([{ op: "prop_move", id: "lh", x: 7, z: 9 }]); expect(w.standIns.filter((e) => e.args[0].id === "lh").length).toBe(1); expect(w.objects.get("lh").position.z).toBe(9);
    await w.live.apply([{ op: "prop_remove", id: "lh" }]); expect(w.standIns.some((e) => e.args[0].id === "lh")).toBe(false); expect(w.objects.has("lh")).toBe(false); });
  it("removes the plants in an area and grows new ones, rebuilding only the families touched", async () => { const w = world(); const bushes = w.objects.get("veg:bushes");
    const r = await w.live.apply([{ op: "veg_remove", x: 0, z: 0, r: 5, families: ["trees"] }]); expect(r.ok).toBe(true); expect(w.bp.vegetation[0].spots).toEqual([[30, 30, 1, 0]]); expect(w.objects.get("veg:trees").userData.n).toBe(1); expect(w.objects.get("veg:bushes")).toBe(bushes);
    await w.live.apply([{ op: "veg_add", v: { family: "palms", kind: "round", leaf: "#3a8a3a", spots: [[50, 50, 1, 0], [52, 50, 1, 0]], provenance: "inferred", model: { route: "library", ref: "https://promis.world/games/casino/world/palm.glb" } } }]);
    expect(w.objects.get("veg:palms").userData.n).toBe(2); expect(w.bp.vegetation.some((v) => v.family === "palms")).toBe(true);
    await w.live.apply([{ op: "veg_add", v: { family: "palms", kind: "round", leaf: "#3a8a3a", spots: [[54, 50, 1, 0]], provenance: "inferred" } }]); expect(w.objects.get("veg:palms").userData.n).toBe(3); });
  it("turns the water's colour and level live, sets the life and the greens, and reports what it could not do", async () => { const w = world();
    const r = await w.live.apply([{ op: "water", color: "#ff4a12", level: 0.4 }, { op: "life", life: { env: { time: "night" } } }, { op: "palette", grass: "#c0a040" }, { op: "structure_remove", id: "nope" }, { op: "teleport" }]);
    expect(r.applied).toBe(3); expect(r.ok).toBe(false); expect(r.failed.map((f) => f.op)).toEqual(["structure_remove", "teleport"]);
    expect(w.water.position.y).toBe(0.4); expect("#" + w.water.material.uniforms.deep.value.getHexString()).toBe("#ff4a12"); expect(w.bp.water.color).toBe("#ff4a12");
    expect(w.life()).toEqual({ env: { time: "night" } }); expect(w.bp.life).toEqual({ env: { time: "night" } }); expect("#" + w.gA.getHexString()).toBe("#c0a040"); expect(w.bp.palette.grass).toBe("#c0a040"); });
  it("is hooked into the world: a promis-world-ops message applies in place and answers", () => { const e = fs.readFileSync("engine/src/99999-blueprint-world.js", "utf8");
    expect(e).toMatch(/api\.applyOps = liveOps\.apply/); expect(e).toMatch(/d\.type !== "promis-world-ops"/); expect(e).toMatch(/type: "promis-world-ops-applied", id: d\.id/); expect(e).toMatch(/const under = bpwUnder = /); });
});
