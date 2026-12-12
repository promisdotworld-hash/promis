// @ts-nocheck
/* LOOK-D (1 Dec 2026): the owner said the worlds felt cheap; main's review of the candy kart render: candy props seemed to float (plain white
   stems vanished against a pale ground, heads hovered), red boxes stood along the road with no reason (barrier posts with nothing between
   them), the horizon was a flat haze, the karts were plain boxes with box drivers and the finish arch was thin boxes. Now: scenery grouped
   with a reason and standing on the land, striped stems, a landmark on the horizon, crafted karts with helmeted drivers, a gantry with start
   lights, kerbs and continuous rails, chevron boost pads and ? item cubes, and the planner's generic plants kept off the circuit. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { loadEngine } from "./harness/engine-env.mjs";
import { buildTrack, toLoop } from "@/lib/stage/track";
import { applyStage } from "@/lib/stage";
import { planFor } from "./harness/see-world";
import { briefByRules } from "@/lib/creation/understand";

const loop = (n = 12, R = 80) => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return { x: Math.cos(a) * R * (i % 3 ? 1 : 0.8), z: Math.sin(a) * R * 0.75 }; });
const H = (x, z) => 4 + 6 * Math.sin(x / 23) * Math.cos(z / 31) + (Math.hypot(x, z) > 130 ? (Math.hypot(x, z) - 130) * 0.3 : 0);
const stageLib = (T) => new Function("THREE", fs.readFileSync("engine/src/99998t-track-stage.js", "utf8") + "; return { pkTrackStage, pktLandmark };")(T);
const kartLib = (T) => new Function("THREE", fs.readFileSync("engine/src/98-car.js", "utf8") + "\n" + fs.readFileSync("engine/src/99998k-kart.js", "utf8") + "; return { pkKartRace, pkKartModel, pkkItemMesh, pkkHelmet: typeof pkkHelmet === 'function' ? pkkHelmet : null };")(T);

describe("LOOK-D: a kart race that looks crafted", () => {
  it("scenery stands on the land, keeps clear of the road, is grouped with a reason, and a landmark stands on the horizon", async () => {
    const E = await loadEngine(), T = E.THREE || globalThis.THREE; globalThis.THREE = T; const L = stageLib(T), pts = loop();
    const g = L.pkTrackStage({ scene: new T.Scene(), H, bp: { seed: 5, palette: {}, stage: { kind: "track", theme: "candy", points: pts, clear: 16, grandstands: 2 } } });
    const M = new T.Matrix4(), v = new T.Vector3(), sc = new T.Vector3(), q = new T.Quaternion();
    for (const m of g.children.filter((c) => c.isInstancedMesh && c.name.startsWith("track-") && c.name !== "track-neon")) { m.geometry.computeBoundingBox(); const gb = m.geometry.boundingBox; if (gb.min.y > 0.5) continue; /* a head on its stem: the stem stands, not the head */
      for (let i = 0; i < m.count; i++) { m.getMatrixAt(i, M); M.decompose(v, q, sc); const bottom = v.y + gb.min.y * sc.y; expect(bottom - H(v.x, v.z), m.name).toBeLessThanOrEqual(0.1); expect(toLoop(pts, v.x, v.z), m.name).toBeGreaterThan(16); } }
    /* grouped: the lollipops stand in a few forests (each has a neighbour within 9 m), the canes fence the outside of bends */
    const pos = (name) => { const m = g.children.find((c) => c.name === name); const out = []; for (let i = 0; i < m.count; i++) { m.getMatrixAt(i, M); M.decompose(v, q, sc); out.push([v.x, v.z]); } return out; };
    const lol = pos("track-lollipop"); expect(lol.length).toBeGreaterThan(20); const near = lol.filter(([x, z]) => lol.some(([a, b]) => (a !== x || b !== z) && Math.hypot(a - x, b - z) < 9)).length; expect(near / lol.length).toBeGreaterThan(0.85);
    const canes = pos("track-cane"); expect(canes.length).toBeGreaterThan(8); for (const [x, z] of canes) expect(toLoop(pts, x, z)).toBeLessThan(34); /* a fence along the road's outside, not scattered over the hills */
    /* the stems and canes carry stripes */
    for (const n of ["track-lollipop", "track-cane"]) { const m = g.children.find((c) => c.name === n); expect(!!m.geometry.attributes.color, n).toBe(true); expect(m.material.vertexColors, n).toBe(true); }
    const lm = g.children.find((c) => c.name === "track-landmark"); expect(lm).toBeTruthy(); expect(toLoop(pts, lm.position.x, lm.position.z)).toBeGreaterThan(56); expect(g.userData.stats.landmark).toBe("candy");
    expect(L.pktLandmark("city")).toBe(null); for (const t of ["mountain", "jungle", "desert", "beach", "lava", "meadow"]) expect(L.pktLandmark(t), t).toBeTruthy();
  });

  it("a kart is a crafted toy racer in a few draws: one body mesh, turning tyres with treads and spoked rims, a spoiler; drivers wear helmets", async () => {
    const E = await loadEngine(), T = E.THREE || globalThis.THREE; const K = kartLib(T), km = K.pkKartModel({ color: "#3b8ae2" });
    let meshes = 0; km.group.traverse((o) => { if (o.isMesh && o.material && !o.material.transparent) meshes++; }); expect(meshes).toBeLessThanOrEqual(10);
    const body = km.body.children.find((c) => c.name === "kart-body"); expect(body).toBeTruthy(); expect(body.material.vertexColors).toBe(true); expect(body.geometry.attributes.position.count).toBeGreaterThan(900);
    body.geometry.computeBoundingBox(); expect(body.geometry.boundingBox.max.y).toBeGreaterThan(1.0); /* the rear wing stands above the engine cover */
    for (const w of km.wheels) { expect(w.children[0].geometry.attributes.position.count).toBeGreaterThan(300); expect(w.children[1].geometry.attributes.position.count).toBeGreaterThan(200); }
    const race = K.pkKartRace({ scene: new T.Scene(), ground: () => 0, points: loop(), rivals: 3, figure: () => { const f = new T.Group(); const m = new T.Mesh(new T.BoxGeometry(0.4, 1.6, 0.3).translate(0, 0.8, 0), new T.MeshStandardMaterial()); f.add(m); return f; }, hud: false });
    for (const r of race.rivals) { const drv = r.km.seat.children[0]; const hel = drv.children.find((c) => c.name === "kart-helmet"); expect(hel, "helmet").toBeTruthy(); expect(hel.position.y).toBeGreaterThan(1.2); }
  });

  it("the circuit's edge and start are crafted: kerbs, continuous rails, a gantry with five start lights, chevron pads and ? item cubes", async () => {
    const E = await loadEngine(), T = E.THREE || globalThis.THREE; const K = kartLib(T), scene = new T.Scene();
    const race = K.pkKartRace({ scene, ground: () => 0, points: loop(), rivals: 0, hud: false, style: { kerb: "#ff4f9a", barrier: "#ffffff" } });
    const named = (n) => { const out = []; race.group.traverse((o) => { if (o.name === n) out.push(o); }); return out; };
    expect(named("kart-kerb").length).toBe(2); const rails = named("kart-barrier"); expect(rails.length).toBe(3); expect(rails.reduce((t, m) => t + m.count, 0)).toBeGreaterThan(200);
    const gantry = race.group.userData.gantry; expect(gantry).toBeTruthy(); let lamps = 0; gantry.traverse((o) => { if (o.isMesh && o.geometry.type === "SphereGeometry") lamps++; }); expect(lamps).toBe(5);
    expect(named("kart-boost").length).toBe(3); expect(race.boxes[0].m.userData.cube).toBe(true);
  });

  it("the circuit brings its own scenery: the planner's generic plants are not scattered round it, and the hills roll", () => {
    const tr = buildTrack({ words: "a candy mountain", seed: 3 }); expect(tr.parts.vegetation).toEqual([]);
    const peaks = (tr.parts.script.ops as { op: string; h?: number; r?: number }[]).filter((o) => o.op === "peak"); expect(peaks.length).toBeGreaterThanOrEqual(24); expect(Math.min(...peaks.map((p) => p.h))).toBeLessThan(30);
    const KART = "a kart racing game on a candy mountain track with drifting, boost pads and item boxes, cartoon style", { bp } = planFor(KART), { bp: out } = applyStage(bp, briefByRules(KART).spec, KART, 7);
    expect((out.vegetation ?? []).reduce((t, v) => t + (v.spots?.length ?? 0), 0)).toBe(0);
  });
});
