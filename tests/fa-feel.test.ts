// @ts-nocheck
/* FEEL-A: a kit's made figures move like the hero. When a stand-in wears its made model, a rigged model plays its own clips (idle, walk,
   run, and the clip each motion names) with its own bones; a model with no rig bobs with its steps, leans into its speed, breathes when it
   stands, faces the way it goes, and lunges with a blow; the kits' sims (an attack begun, health lost, down) play on it. A gamepad's
   right-stick flick switches the target in the MOBA (and [ ] on the keyboard). Fails on the code before it: a worn model stood frozen (no
   driver, a plain clone that shared the file's bones), and the MOBA had no target of the player's own. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import * as THREE from "three";
import * as SkeletonUtils from "three/examples/jsm/utils/SkeletonUtils.js";
import { loadEngine } from "./harness/engine-env.mjs";
import { planFor } from "./harness/see-world";
import { tick } from "./harness/torture-walker.mjs";
import { MOBA } from "@/lib/kits/moba";

const quiet = async (f) => { const w0 = console.warn, e0 = console.error; console.warn = () => {}; console.error = () => {}; try { return await f(); } finally { console.warn = w0; console.error = e0; } };
const NAMES = ["Hips", "Spine", "Spine2", "Neck", "Head", "LeftArm", "LeftForeArm", "RightArm", "RightForeArm", "LeftUpLeg", "LeftLeg", "RightUpLeg", "RightLeg"];
const PARENT = { Spine: "Hips", Spine2: "Spine", Neck: "Spine2", Head: "Neck", LeftArm: "Spine2", LeftForeArm: "LeftArm", RightArm: "Spine2", RightForeArm: "RightArm", LeftUpLeg: "Hips", LeftLeg: "LeftUpLeg", RightUpLeg: "Hips", RightLeg: "RightUpLeg" };
const swing = (name, bone, a, dur) => new THREE.AnimationClip(name, dur, [new THREE.QuaternionKeyframeTrack(bone + ".quaternion", [0, dur / 2, dur], [...new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -a).toArray(), ...new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), a).toArray(), ...new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -a).toArray()])]);
/* a made, rigged figure as kit.model hands it back: its own bones, its clips, and a clone that copies the skeleton */
function riggedTemplate() {
  const bones = {}; for (const n of NAMES) { const b = new THREE.Bone(); b.name = n; bones[n] = b; } for (const n of NAMES) if (PARENT[n]) bones[PARENT[n]].add(bones[n]);
  bones.Spine.position.y = 0.3; bones.Spine2.position.y = 0.3; bones.Neck.position.y = 0.3; bones.Head.position.y = 0.15; bones.LeftArm.position.set(0.25, 0.2, 0); bones.RightArm.position.set(-0.25, 0.2, 0); bones.LeftForeArm.position.y = -0.3; bones.RightForeArm.position.y = -0.3; bones.LeftUpLeg.position.set(0.12, -0.05, 0); bones.RightUpLeg.position.set(-0.12, -0.05, 0); bones.LeftLeg.position.y = -0.45; bones.RightLeg.position.y = -0.45; bones.Hips.position.y = 1;
  const g = new THREE.BoxGeometry(0.5, 2, 0.3); g.translate(0, 1, 0); const n = g.attributes.position.count; g.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(new Array(n * 4).fill(0), 4)); g.setAttribute("skinWeight", new THREE.Float32BufferAttribute(Array.from({ length: n * 4 }, (_, i) => (i % 4 ? 0 : 1)), 4));
  const sm = new THREE.SkinnedMesh(g, new THREE.MeshStandardMaterial()); const root = new THREE.Group(); root.add(bones.Hips); root.add(sm); sm.bind(new THREE.Skeleton(NAMES.map((k) => bones[k])));
  const w = new THREE.Group(); w.add(root); w.userData.clips = [swing("Idle", "Spine", 0.05, 2), swing("Walk", "LeftUpLeg", 0.5, 1), swing("Run", "LeftUpLeg", 0.8, 0.6), swing("Attack", "RightArm", 1.2, 0.6), swing("Hurt", "Spine", 0.4, 0.4)];
  w.userData.skClone = (x) => { const c = SkeletonUtils.clone(x); c.userData.clips = x.userData.clips; c.userData.skClone = x.userData.skClone; return c; }; return w;
}
const plainTemplate = () => { const w = new THREE.Group(), m = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1, 0.3), new THREE.MeshStandardMaterial()); m.position.y = 0.5; w.add(m); return w; };
async function wearer(tpl) {
  await loadEngine(); const T = globalThis.__pkTest, scene = new THREE.Scene(), g = new THREE.BoxGeometry(0.6, 2, 0.6); g.translate(0, 1, 0); g.userData.dressed = "figure-mage";
  const q = new THREE.Mesh(g, new THREE.MeshStandardMaterial()); scene.add(q); const bp = { kit: "moba", kitCast: [{ id: "moba-test", dress: ["figure-mage"], kind3d: "character", height: 2 }] };
  const km = T.kitModels({ kit: { async model() { return tpl; } }, bp, scene }); await km.first; return { T, scene, q, km, D: q.userData.actorMotion };
}
const run = (km, q, n, dx = 0, dz = 0, each) => { for (let i = 0; i < n; i++) { q.position.x += dx; q.position.z += dz; q.updateMatrixWorld(true); km.tick(1 / 60); if (each) each(i); } };

describe("FEEL-A: made kit figures move", () => {
  it("a rigged made figure has its own bones and plays idle, walk or run by its speed, and the clip of a kit action", async () => { await quiet(async () => {
    const tpl = riggedTemplate(), { q, km, D } = await wearer(tpl); expect(D, "a worn figure gets a driver").toBeTruthy(); expect(D.rigged).toBe(true); expect(D.mixer).toBeTruthy();
    const mine = []; q.traverse((o) => { if (o.isBone) mine.push(o); }); const theirs = new Set(); tpl.traverse((o) => { if (o.isBone) theirs.add(o); }); expect(mine.length).toBe(NAMES.length); expect(mine.some((b) => theirs.has(b)), "the worn model does not share the file's bones").toBe(false);
    let sk = null; q.traverse((o) => { if (o.isSkinnedMesh) sk = o; }); expect(sk.skeleton.bones.every((b) => mine.includes(b)), "its skin follows its own bones").toBe(true);
    const leg = mine.find((b) => b.name === "LeftUpLeg"), seen = []; run(km, q, 90, 0.1, 0, () => seen.push(leg.quaternion.x)); expect(D.gait).toBeGreaterThan(0.6); expect(Math.max(...seen) - Math.min(...seen), "the legs swing while it runs").toBeGreaterThan(0.3);
    const runA = D.mixer.existingAction(tpl.userData.clips[2]); expect(runA.getEffectiveWeight()).toBeGreaterThan(0.5);
    run(km, q, 60); expect(D.gait).toBeLessThan(0.05); expect(D.mixer.existingAction(tpl.userData.clips[0]).getEffectiveWeight(), "standing, it idles").toBeGreaterThan(0.9);
    expect(globalThis.__pkTest.kitAct(q, "moba", "attack")).toBe("strike1"); const atk = D.mixer.existingAction(tpl.userData.clips[3]); expect(atk && atk.isRunning(), "the Attack clip plays").toBe(true);
    const arm = mine.find((b) => b.name === "RightArm"), r0 = arm.quaternion.clone(); let most = 0; run(km, q, 36, 0, 0, () => { most = Math.max(most, arm.quaternion.angleTo(r0)); }); expect(most, "the arm swings with the blow").toBeGreaterThan(0.3);
  }); }, 60000);

  it("a made model with no rig steps, leans, breathes, faces the way it goes and lunges with a blow", async () => { await quiet(async () => {
    const { q, km, D } = await wearer(plainTemplate()); expect(D).toBeTruthy(); expect(D.rigged).toBe(false);
    let bob = 0, lean = 0; run(km, q, 90, 0.1, 0, () => { bob = Math.max(bob, D.mo.position.y); lean = Math.max(lean, D.mo.rotation.x); }); expect(bob, "it bobs with its steps").toBeGreaterThan(0.05); expect(lean, "it leans into its speed").toBeGreaterThan(0.05);
    const f = new THREE.Vector3(0, 0, 1).applyQuaternion(D.yawG.getWorldQuaternion(new THREE.Quaternion())); expect(f.x, "it faces the way it goes (+x)").toBeGreaterThan(0.9);
    const ys = []; run(km, q, 150, 0, 0, () => ys.push(D.mo.scale.y)); expect(Math.max(...ys) - Math.min(...ys), "standing, it breathes").toBeGreaterThan(0.01);
    globalThis.__pkTest.kitAct(q, "moba", "attack"); let lunge = 0; run(km, q, 30, 0, 0, () => { lunge = Math.max(lunge, D.mo.position.z); }); expect(lunge, "a blow carries the body into it").toBeGreaterThan(0.03);
    globalThis.__pkTest.kitAct(q, "moba", "hurt"); let back = 0; run(km, q, 20, 0, 0, () => { back = Math.min(back, D.mo.rotation.x); }); expect(back, "a hurt rocks it back").toBeLessThan(-0.05);
  }); }, 60000);

  it("the kit's sim plays on the figure: an attack begun, health lost, down and back up", async () => { await quiet(async () => {
    const { T, q, km, D } = await wearer(plainTemplate()), a = { hp: 100, maxHp: 100, alive: true, atkCd: 0, cd: [0, 0, 0, 0] }, sync = () => { T.actorSync(q, "moba", a); run(km, q, 2); };
    sync(); a.atkCd = 0.8; sync(); expect(D.last.at(-1)).toBe("strike1"); a.cd[1] = 6; sync(); expect(D.last.at(-1)).toBe("castArea"); a.hp = 90; sync(); expect(D.last.at(-1)).toBe("hurtLight"); a.hp = 50; sync(); expect(D.last.at(-1)).toBe("hurtHeavy");
    a.alive = false; sync(); expect(D.last.at(-1)).toBe("down"); a.alive = true; a.hp = 100; sync(); expect(D.last.at(-1)).toBe("revive");
    const src = fs.readFileSync("engine/src/99990m-moba.js", "utf8") + fs.readFileSync("engine/src/99990d-dungeon.js", "utf8") + fs.readFileSync("engine/src/99990r-royale.js", "utf8"); expect((src.match(/pkActorSync\(/g) || []).length, "moba heroes, raid heroes and bosses, royale players").toBeGreaterThanOrEqual(4);
    expect(fs.readFileSync("engine/src/9-kit.js", "utf8"), "kit.model clones a rigged file with its skeleton and keeps its clips").toMatch(/w\.userData\.clips = e\.gltf\.animations/);
    expect(fs.readFileSync("engine/src/99999-blueprint-world.js", "utf8")).toMatch(/kitModels\.tick\(dt\)/);
  }); }, 60000);

  it("MOBA: a right-stick flick (or ] and [) switches the target, and the player's blows go to it", async () => { await quiet(async () => {
    const words = "a three-lane battle of mages in a jungle temple", bp = MOBA.apply(planFor(words).bp, words), E = await loadEngine(), w = await E.kit.blueprintWorld(bp, {}); await tick(10); const W = w.moba, S = W.sim, me = S.heroes[0];
    const foes = S.heroes.filter((h) => h.team !== me.team).slice(0, 2); foes.forEach((f, i) => { f.x = me.x + (i ? -2 : 2); f.z = me.z + 0.5; f.alive = true; }); for (const m of S.minions) m.alive = false;
    const pads = { axes: [0, 0, 0, 0] }, gp = { connected: true, axes: pads.axes, buttons: Array.from({ length: 16 }, () => ({ pressed: false, value: 0 })) }, nav = globalThis.navigator, old = nav.getGamepads; nav.getGamepads = () => [gp]; const KE = globalThis.KeyboardEvent; if (!KE) globalThis.KeyboardEvent = class { constructor(type, o = {}) { Object.assign(this, o, { type, key: o.code, target: globalThis.document.body }); } preventDefault() {} stopPropagation() {} };
    const pump = async (n) => { for (let i = 0; i < n; i++) { await new Promise((r) => setTimeout(r, 3)); await tick(1); } }; /* the pad is read on animation frames, which the harness runs on timers */
    try { globalThis.dispatchEvent(Object.assign(new (globalThis.Event || Event)("gamepadconnected"), {})); await pump(4); expect(W.target).toBe(null);
      gp.axes[2] = 1; await pump(3); gp.axes[2] = 0; await pump(4); expect(W.target && W.target.k, "the flick picked a foe hero").toBe("h"); const first = W.target.o;
      await pump(12); gp.axes[2] = 1; await pump(3); gp.axes[2] = 0; await pump(4); expect(W.target.o, "a second flick takes the next").not.toBe(first);
      globalThis.dispatchEvent({ type: "keydown", code: "BracketLeft", key: "[", target: globalThis.document.body, preventDefault() {} }); await tick(1); expect(W.target.o, "[ steps back").toBe(first);
      for (const f of foes) f.hp = f.maxHp; const tgt = W.target.o, other = foes.find((f) => f !== tgt); other.x = me.x + 0.5; other.z = me.z; tgt.x = me.x + 1.5; tgt.z = me.z; me.atkCd = 0; const h0 = tgt.hp, o0 = other.hp; await tick(3);
      expect(tgt.hp, "the blow goes to the chosen target").toBeLessThan(h0); expect(other.hp, "not to the nearer one").toBe(o0); expect(W.hudText()).toMatch(/target: /);
    } finally { nav.getGamepads = old; if (!KE) delete globalThis.KeyboardEvent; }
  }); }, 120000);
});
