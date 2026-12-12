// @ts-nocheck
/* NEXT-B: crowd shadows step and arms swing. The shadow pass draws a crowd with its depth material, so a crowd whose shadow should step
   needs a depth material carrying the same vertex step; and the outer parts of the body between hip and shoulder (the arms) swing
   against the legs on the same side. Fails on the code before it: no customDepthMaterial was set and the vertex step had no arm swing. */
import { describe, it, expect } from "vitest";
import * as THREE from "three";
import { loadEngine } from "./harness/engine-env.mjs";
import { planFor } from "./harness/see-world";
import { tick } from "./harness/torture-walker.mjs";
import { HORDE } from "@/lib/kits/horde";

const quiet = async (f) => { const w0 = console.warn, e0 = console.error; console.warn = () => {}; console.error = () => {}; try { return await f(); } finally { console.warn = w0; console.error = e0; } };

/* run the patched vertex step on the CPU for one vertex: the GLSL lines read as JS */
function stepVertex(u, aStep, p) {
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const t = { ...p }; const Leg = u.uLeg.value, Arm = u.uArm.value, sw = u.uSideW.value;
  const hf = clamp((Leg.y - t.y) / Math.max(1e-4, Leg.y - Leg.x), 0, 1), sd = clamp(t.x / Math.max(1e-4, sw), -1, 1);
  const ph = aStep[0] + (sd < 0 ? Math.PI : 0), g = aStep[1] * Math.abs(sd) * hf;
  const ax = Math.abs(t.x) / Math.max(1e-4, Arm.w), aw = aStep[1] * smooth(0.55, 0.85, ax) * (t.y >= Arm.x ? 1 : 0) * clamp((Arm.y - t.y) / Math.max(1e-4, Arm.y - Arm.x), 0, 1);
  const ap = aStep[0] + (t.x > 0 ? Math.PI : 0);
  const z0 = t.z; t.z += Math.sin(ph) * Leg.z * g; t.y += Math.max(0, Math.cos(ph)) * Leg.w * g; t.z += Math.sin(ap) * Arm.z * aw; return t.z - z0;
}

describe("NEXT-B: crowd shadows step, arms swing", () => {
  it("the vertex step carries an arm swing, opposite the leg on the same side; torso middle and head stay put", async () => { await loadEngine();
    const vs = globalThis.__pkTest.crowdLegsVs(THREE.ShaderLib.standard.vertexShader); expect(vs).toMatch(/uniform vec4 uArm/); expect(vs).toMatch(/uArm\.z \* pkAw/);
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 2, 0.5), new THREE.MeshStandardMaterial(), 2), rec = { ph: Math.PI / 2, g: 1 };
    globalThis.__pkTest.crowdLegs(im, 0, rec); const u = im.material.userData.pkLegsU; expect(u.uArm).toBeTruthy();
    const st = [Math.PI / 2, 1];
    const leftLeg = stepVertex(u, st, { x: -0.2, y: -0.9, z: 0 }), leftArm = stepVertex(u, st, { x: -0.5, y: 0.1, z: 0 }), rightArm = stepVertex(u, st, { x: 0.5, y: 0.1, z: 0 });
    expect(Math.abs(leftArm), "an arm swings").toBeGreaterThan(0.05); expect(Math.sign(leftArm), "against the leg on its side").toBe(-Math.sign(leftLeg)); expect(Math.sign(rightArm)).toBe(-Math.sign(leftArm));
    expect(Math.abs(stepVertex(u, st, { x: 0, y: 0.1, z: 0 })), "the torso middle stays").toBeLessThan(1e-6); expect(Math.abs(stepVertex(u, st, { x: -0.5, y: 0.95, z: 0 })), "the head stays").toBeLessThan(1e-6);
    expect(Math.abs(stepVertex(u, [Math.PI / 2, 0], { x: -0.5, y: 0.1, z: 0 })), "standing, the arms hang").toBeLessThan(1e-6);
  });

  it("the crowd's shadow carries the same step: a depth material with aStep and the same uniforms", async () => { await loadEngine();
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 2, 1), new THREE.MeshStandardMaterial(), 3); globalThis.__pkTest.crowdLegs(im, 0, { ph: 1, g: 1 });
    const dm = im.customDepthMaterial; expect(dm, "a depth material").toBeTruthy(); expect(dm.isMeshDepthMaterial).toBe(true);
    const sh = { vertexShader: THREE.ShaderLib.depth.vertexShader, fragmentShader: "", uniforms: {} }; dm.onBeforeCompile(sh, {});
    expect(sh.vertexShader).toMatch(/attribute vec2 aStep/); expect(sh.uniforms.uLeg).toBe(im.material.userData.pkLegsU.uLeg); expect(sh.uniforms.uArm).toBeTruthy();
    globalThis.__pkTest.crowdLegs(im, 1, { ph: 2, g: 1 }); expect(im.customDepthMaterial, "set once").toBe(dm);
  });

  it("in a horde world the foe crowds that step cast stepping shadows", async () => { await quiet(async () => {
    const words = "survive the zombie night in a neon city", bp = HORDE.apply(planFor(words).bp, words), E = await loadEngine(); const w = await E.kit.blueprintWorld(bp, {}); await tick(200);
    const stepping = []; w.scene.traverse((o) => { if (o.isInstancedMesh && o.geometry && o.geometry.getAttribute("aStep")) stepping.push(o); });
    expect(stepping.length).toBeGreaterThan(0); for (const im of stepping) { expect(im.customDepthMaterial, "its shadow steps").toBeTruthy(); }
  }); }, 180000);
});
