// @ts-nocheck
/* FIX-STANDIN, 2 Dec 2026: the engine's default stand-in was Kaito (spiky hair, red scarf), who reads as a known anime hero. A plain CC0
   person (Quaternius casual-male) is now the default, and short-legged retargeted bodies get swing clearance so their feet do not drag. */
import fs from "node:fs";
import { describe, it, expect } from "vitest";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
const glb = (f) => new Promise((res, rej) => { globalThis.self ||= globalThis; const b = fs.readFileSync(f); const l = new GLTFLoader(); l.setMeshoptDecoder(MeshoptDecoder); l.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), "", res, rej); });
const anim = () => { const src = fs.readFileSync("engine/src/3n-anim.js", "utf8"), saved = globalThis.pkAnim; new Function("THREE", "LIB_BASE", src)(THREE, "x"); const A = globalThis.pkAnim; globalThis.pkAnim = saved || A; A.setPack(JSON.parse(fs.readFileSync("public/anim/ual1.json", "utf8"))); return A; };

describe("FIX-STANDIN: the default stand-in", () => {
  /* 11 Dec (Zeo): the stand-in is one of Promis's own made heroes, never a plain grey person, and a world picks the one its words fit from the whole cast (Kaizen, Shattermoon, Spellshot), not always the same face */
  it("is one of Promis's own heroes, picked from the whole cast by the design's words", () => {
    const ch = fs.readFileSync("engine/src/3-characters.js", "utf8"), kit = fs.readFileSync("engine/src/9-kit.js", "utf8"), bpw = fs.readFileSync("engine/src/99999-blueprint-world.js", "utf8");
    const line = ch.split("\n").find((l) => /def\.model\.standIn = \{ url:/.test(l)); expect(line).toMatch(/nextlevel/); expect(line).not.toMatch(/casual-male/);
    for (const who of ["shattermoon/chars/captain", "spellshot/heroes/pip", "nextlevel/tide", "nextlevel/cog"]) expect(bpw).toContain(who);
    expect(kit).toMatch(/PLAIN = "cc0:casual-male"/); expect(fs.existsSync("public/assetlib/m/casual-male.glb")).toBe(true);
  });
  it("Kaito is never picked on his own, only by hand", async () => {
    const { libraryFor, LIBRARY } = await import("@/lib/visual/blueprint"); const { ownModelFor } = await import("@/lib/creation/director");
    for (const looks of [["anime", "shonen", "hero"], ["anime", "cel-shaded", "hero"]]) expect(String(libraryFor("hero", looks))).not.toMatch(/kaito/);
    for (const s of ["a brave hero", "a shonen hero with a sword", "anime hero"]) expect(String(ownModelFor(s)?.ref ?? "")).not.toMatch(/kaito/);
    expect(LIBRARY.some((l) => l.ref.endsWith("/kaito.glb"))).toBe(true); /* still in the cast a creator can pick */
  });
});

describe("FIX-STANDIN: swing clearance on a short-legged body", () => {
  it("the swinging foot of the CC0 person clears the ground at a sprint, and the planted foot still reaches it", async () => {
    const A = anim(), g = await glb("public/assetlib/m/casual-male.glb"), rig = A.rig(g.scene); expect(rig.ok).toBe(true);
    const standH = rig.restP[rig.canon.head].y - rig.low, bones = []; g.scene.traverse((o) => { if (o.isBone) bones.push(o); });
    const feet = ["L", "R"].map((s) => bones.find((b) => b.name === "Foot" + s));
    const play = (clip) => { const mx = new THREE.AnimationMixer(g.scene); mx.clipAction(clip).play(); const N = 60, P = [[], []];
      for (let i = 0; i < N; i++) { mx.setTime((clip.duration * i) / N); g.scene.updateMatrixWorld(true); feet.forEach((b, k) => P[k].push(b.getWorldPosition(new THREE.Vector3()))); } mx.stopAllAction(); return { P, N, dur: clip.duration }; };
    const check = (r) => { const sc = g.scene.getWorldScale(new THREE.Vector3()).y, lo = Math.min(...r.P.flat().map((p) => p.y)); let drag = 0, low = 0;
      for (const P of r.P) { const v = P.map((p, i) => (P[(i + 1) % r.N].z - P[(i + r.N - 1) % r.N].z) * r.N / (2 * r.dur)), back = [...v].sort((a, b) => a - b), sp = -back[Math.floor(back.length * 0.2)];
        P.forEach((p, i) => { const h = (p.y - lo) / sc, wv = (v[i] + sp) / sp; if (h < 0.02 * standH) low++; if (wv > 0.5 && h < 0.03 * standH) drag++; }); } return { drag, low }; };
    globalThis.__pkNoSwingLift = true; rig.clips.clear(); const before = check(play(A.retarget(rig, "Sprint_Loop"))); globalThis.__pkNoSwingLift = false; rig.clips.clear(); const after = check(play(A.retarget(rig, "Sprint_Loop")));
    expect(before.drag).toBeGreaterThan(0); /* without the clearance the foot comes down while it still swings forward: the drag */
    expect(after.drag).toBeLessThanOrEqual(Math.floor(before.drag / 4)); expect(after.low).toBeGreaterThan(0); /* with it the swing clears (measured: 10 dragging samples of 120 before, 2 after, both between keys at touch-down), and the foot still comes down to bear; the in-game limit is ANIM's planted-foot test */
  }, 60000);
});
