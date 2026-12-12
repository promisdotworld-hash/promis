// @ts-nocheck
/* NEXT-A: a crowd member's legs step. Crowds (horde foes, tower foes, MOBA minions) stay one instanced mesh each (no draw is added); each
   member carries its stride phase and gait (aStep), and the material's vertex step swings the lower body, left half against right half,
   a foot lifting as it comes through. A standing member and a flyer do not step; a geometry two crowds share is copied first. Fails on the
   code before it: there was no aStep, no crowdLegs, and the crowd materials had no vertex step. */
import { describe, it, expect } from "vitest";
import * as THREE from "three";
import { loadEngine } from "./harness/engine-env.mjs";
import { planFor } from "./harness/see-world";
import { tick } from "./harness/torture-walker.mjs";
import { HORDE } from "@/lib/kits/horde";
import { TOWERS } from "@/lib/kits/towers";
import { MOBA } from "@/lib/kits/moba";

const quiet = async (f) => { const w0 = console.warn, e0 = console.error; console.warn = () => {}; console.error = () => {}; try { return await f(); } finally { console.warn = w0; console.error = e0; } };
const world = async (K, words) => { const bp = K.apply(planFor(words).bp, words), E = await loadEngine(); const w = await E.kit.blueprintWorld(bp, {}); await tick(10); return w; };
const crowds = (w) => { const out = []; w.scene.traverse((o) => { if (o.isInstancedMesh && o.instanceMatrix && o.instanceMatrix.count > 1 && o.count > 0) out.push(o); }); return out; };
/* what the material does to the vertex shader, as three would build it */
const built = (m) => { const sh = { vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: "", uniforms: {} }; m.onBeforeCompile(sh, {}); return sh; };
const stepping = (im) => { const a = im.geometry.getAttribute("aStep"); if (!a) return { has: false, walking: 0 }; let walking = 0; for (let i = 0; i < im.count; i++) if (a.array[i * 2 + 1] > 0.2) walking++; return { has: true, walking }; };

describe("NEXT-A: crowd legs step", () => {
  it("the vertex step: swings the lower body by phase and gait, once, behind begin_vertex", async () => { await loadEngine(); const vs = globalThis.__pkTest.crowdLegsVs;
    const out = vs(THREE.ShaderLib.standard.vertexShader); expect(out).toMatch(/attribute vec2 aStep/); expect(out).toMatch(/transformed\.z \+= sin\(pkPh\)/); expect(out.indexOf("#include <begin_vertex>")).toBeLessThan(out.indexOf("pkHf"));
    expect(vs(out)).toBe(out); expect(vs("void main(){}")).toBe("void main(){}"); });

  it("horde foes and tower foes: walking members step, the material carries the step, no draw is added; flyers do not step", async () => { await quiet(async () => {
    const h = await world(HORDE, "survive the zombie night in a neon city"); await tick(200); const hc = crowds(h); expect(hc.length).toBeGreaterThan(0);
    let walking = 0; for (const im of hc) { const s = stepping(im); if (!s.has) continue; walking += s.walking; const sh = built(im.material); expect(sh.vertexShader).toMatch(/aStep/); expect(sh.uniforms.uLeg).toBeTruthy(); expect(im.material.customProgramCacheKey()).toMatch(/pkLegs/); }
    expect(walking, "horde foes walk on their legs").toBeGreaterThan(0);
    const t = await world(TOWERS, "defend the crystal from goblins in a canyon"); const W = t.towers; W.call(); await tick(80);
    let tw = 0; for (let f = 0; f < 40 && tw === 0; f++) { await tick(1); for (const im of crowds(t)) tw += stepping(im).walking; } expect(tw, "tower foes walk on their legs").toBeGreaterThan(0);
        const rec = { seed: 1, ph: 1, g: 1 }, im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 2, 1), new THREE.MeshStandardMaterial(), 4); globalThis.__pkTest.crowdLegs(im, 2, rec, { fly: true }); expect(im.geometry.getAttribute("aStep").array[5], "a flyer does not step").toBe(0);
    globalThis.__pkTest.crowdLegs(im, 2, rec); expect(im.geometry.getAttribute("aStep").array[5]).toBe(1); expect(im.geometry.getAttribute("aStep").array[4]).toBe(1);
  }); }, 180000);

  it("MOBA minions step, each crowd with its own copy of a shared shape, and the draws stay as they were", async () => { await quiet(async () => {
    const w = await world(MOBA, "a three-lane battle of mages in a jungle temple"), W = w.moba, S = () => W.sim; S().spawnWave(); S().spawnWave(); await tick(2); const d0 = W.drawn.draws; await tick(60);
    const mc = crowds(w).filter((im) => im.geometry.getAttribute("aStep")); expect(mc.length, "minion crowds carry steps").toBeGreaterThanOrEqual(2);
    expect(new Set(mc.map((im) => im.geometry)).size, "no two crowds share one step buffer").toBe(mc.length); expect(mc.reduce((a, im) => a + stepping(im).walking, 0), "minions walk on their legs").toBeGreaterThan(0);
    expect(W.drawn.draws).toBe(d0);
    const shared = new THREE.BoxGeometry(1, 2, 1), a = new THREE.InstancedMesh(shared, new THREE.MeshStandardMaterial(), 3), b = new THREE.InstancedMesh(shared, new THREE.MeshStandardMaterial(), 3), r = { ph: 0.5, g: 0.8 };
    globalThis.__pkTest.crowdLegs(a, 0, r); globalThis.__pkTest.crowdLegs(b, 0, r); expect(a.geometry).not.toBe(b.geometry);
    const made = new THREE.MeshStandardMaterial(); made.userData.made = true; const c = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 2, 1), made, 3); globalThis.__pkTest.crowdLegs(c, 0, r); expect(c.material, "a made model's shared material is copied").not.toBe(made); expect(made.onBeforeCompile.toString()).not.toMatch(/pkCrowdLegsVs/);
  }); }, 180000);
});
