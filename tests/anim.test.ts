// @ts-nocheck
/* ANIM, 2 Dec 2026: the owner said yes to the Quaternius Universal Animation Library (CC0) and asked for an animation system of our own on top.
   Before this change the engine had no retargeting, no measured stride and no move author: engine/src/3n-anim.js did not exist, the stand-in hero
   had 12 clips of its own (no sprint, land, roll, punches or jump start) and its planted foot slid 2.0 m/s in the run and 2.6 to 3.0 m/s in the
   sprint (measured below with the same probe on the old bundle). */
import fs from "node:fs";
import { describe, it, expect, beforeAll } from "vitest";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { loadEngine } from "./harness/engine-env.mjs";
import { planFor } from "./harness/see-world";
import { tick, key } from "./harness/torture-walker.mjs";

let A: any;
const glb = (f: string) => new Promise((res, rej) => { (globalThis as any).self ||= globalThis; const b = fs.readFileSync(f); new GLTFLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), "", res, rej); });
const V = () => new THREE.Vector3();
beforeAll(() => {
  const src = fs.readFileSync("engine/src/3n-anim.js", "utf8") + "\n;globalThis.__pkaSole = pkaSoleWorld;";
  const saved = (globalThis as any).pkAnim; new Function("THREE", "LIB_BASE", src)(THREE, "https://promis.world/library/"); A = (globalThis as any).pkAnim; (globalThis as any).pkAnim = saved || A;
  A.setPack(JSON.parse(fs.readFileSync("public/anim/ual1.json", "utf8")));
});

/** A Mixamo skeleton in a T-pose, built bone by bone (a rig kind with no file in the repo). */
function mixamo() { const root = new THREE.Group(), mk = (n, p, x, y, z) => { const b = new THREE.Bone(); b.name = "mixamorig" + n; /* as GLTFLoader names them: PropertyBinding drops the colon of "mixamorig:Hips" */ b.position.set(x, y, z); (p || root).add(b); return b; };
  const hips = mk("Hips", null, 0, 1.0, 0), s = mk("Spine", hips, 0, 0.1, 0), s1 = mk("Spine1", s, 0, 0.12, 0), s2 = mk("Spine2", s1, 0, 0.12, 0), neck = mk("Neck", s2, 0, 0.15, 0); mk("Head", neck, 0, 0.1, 0);
  for (const [S, k] of [["Left", 1], ["Right", -1]]) { const sh = mk(S + "Shoulder", s2, 0.06 * k, 0.1, 0), arm = mk(S + "Arm", sh, 0.12 * k, 0, 0), fa = mk(S + "ForeArm", arm, 0.26 * k, 0, 0); mk(S + "Hand", fa, 0.24 * k, 0, 0);
    const ul = mk(S + "UpLeg", hips, 0.09 * k, -0.05, 0), lg = mk(S + "Leg", ul, 0, -0.43, 0), ft = mk(S + "Foot", lg, 0, -0.42, 0); mk(S + "ToeBase", ft, 0, -0.06, 0.12); }
  root.updateWorldMatrix(true, true); return root; }

/** Play a clip on a body and return per frame: the soles, the hands and the shoulders in the body's own space. */
function sample(root, rig, clip, n = 24) { const mixer = new THREE.AnimationMixer(root), act = mixer.clipAction(clip); act.play(); const inv = new THREE.Matrix4(), out = [];
  const at = (r) => rig.bones[rig.canon[r]].getWorldPosition(V()).applyMatrix4(inv);
  for (let f = 0; f < n; f++) { mixer.setTime((clip.duration * f) / n); root.updateWorldMatrix(true, true); inv.copy(root.matrixWorld).invert();
    out.push({ L: (globalThis as any).__pkaSole(rig, "L").applyMatrix4(inv), R: (globalThis as any).__pkaSole(rig, "R").applyMatrix4(inv), hL: at("handL"), hR: at("handR"), sL: at("upperArmL"), sR: at("upperArmR"), hip: at("hips"), head: at("head") }); }
  act.stop(); mixer.uncacheRoot(root); return out; }

describe("ANIM: retargeting the pack onto every rig kind", () => {
  it("maps the bones of four rig kinds to the same roles and rejects a spider", async () => {
    const kaito: any = await glb("public/games/nextlevel/kaito.glb"), hero: any = await glb("public/games/shattermoon/wanderer.glb"), widow: any = await glb("public/promis3d/world/chars/widow.glb");
    const name = (root, rig, r) => rig.bones[rig.canon[r]].name;
    const k = A.rig(kaito.scene), h = A.rig(hero.scene), m = A.rig(mixamo()), w = A.rig(widow.scene);
    expect([k.ok, h.ok, m.ok]).toEqual([true, true, true]);
    expect([name(0, k, "hips"), name(0, k, "upperLegL"), name(0, k, "lowerArmR"), name(0, k, "chest")]).toEqual(["Hip", "L_Thigh", "R_Forearm", "Spine02"]); /* Tripo / the stand-in hero */
    expect([name(0, h, "upperLegL"), name(0, h, "lowerLegL"), name(0, h, "handR"), name(0, h, "chest")]).toEqual(["leg_l", "shin_l", "hand_r", "spine"]); /* the in-house rig of generated figures */
    expect([name(0, m, "upperLegL"), name(0, m, "lowerLegL"), name(0, m, "toesR"), name(0, m, "neck")]).toEqual(["mixamorigLeftUpLeg", "mixamorigLeftLeg", "mixamorigRightToeBase", "mixamorigNeck"]);
    expect(w.ok).toBe(false); /* a spider is not a humanoid: it keeps its own clips */
  }, 60000);

  for (const [kind, load] of [["stand-in (Tripo)", () => glb("public/games/nextlevel/kaito.glb").then((g: any) => g.scene)], ["in-house rig", () => glb("public/games/shattermoon/wanderer.glb").then((g: any) => g.scene)], ["Mixamo", async () => mixamo()]] as const)
    it(`a jog and an idle read right on the ${kind}`, async () => {
      const root: any = await load(), rig = A.rig(root), H = rig.hipH; root.updateWorldMatrix(true, true); const inv0 = root.matrixWorld.clone().invert(), rest = Math.min(...["L", "R"].map((s) => (globalThis as any).__pkaSole(rig, s).applyMatrix4(inv0).y));
      const jog = sample(root, rig, A.retarget(rig, "Jog_Fwd_Loop")), idle = sample(root, rig, A.retarget(rig, "Idle_Loop"), 8);
      const fw = (p) => p.z; /* every rig here faces +z */
      const dz = jog.map((f) => fw(f.L) - fw(f.R)), span = Math.max(...dz) - Math.min(...dz);
      expect(span).toBeGreaterThan(0.6 * H); /* the legs stride: left and right take turns in front */
      expect(Math.max(...dz)).toBeGreaterThan(0.2 * H); expect(Math.min(...dz)).toBeLessThan(-0.2 * H);
      const lowest = Math.min(...jog.flatMap((f) => [f.L.y, f.R.y]));
      expect(Math.abs(lowest - rest)).toBeLessThan(0.25 * H); /* the feet come down to the ground the body stands on, neither floating nor sunk */
      for (const f of idle) { expect(f.hL.y).toBeLessThan(f.sL.y); expect(f.hR.y).toBeLessThan(f.sR.y); expect(f.hL.x * f.hR.x).toBeLessThan(0); expect(f.head.y).toBeGreaterThan(f.hip.y); } /* at rest the arms hang, one each side, the head up */
      for (const f of jog) for (const p of [f.L, f.R, f.hL, f.hR]) expect(Number.isFinite(p.x + p.y + p.z)).toBe(true);
    }, 60000);
});

describe("ANIM: stride matched to speed", () => {
  it("measures the speed at which each gait's planted foot passes, on the body itself", async () => {
    const g: any = await glb("public/games/nextlevel/kaito.glb"), rig = A.rig(g.scene), H = rig.hipH, sp = (c) => A.measureSpeed(g.scene, c, rig) / H;
    const walk = sp(A.retarget(rig, "Walk_Loop")), jog = sp(A.retarget(rig, "Jog_Fwd_Loop")), sprint = sp(A.retarget(rig, "Sprint_Loop")), ownRun = sp(g.animations.find((a) => a.name === "Run"));
    expect(walk).toBeGreaterThan(0.6); expect(walk).toBeLessThan(2); /* hip heights a second */
    expect(jog).toBeGreaterThan(walk * 3); expect(sprint).toBeGreaterThan(jog * 1.2);
    expect(ownRun).toBeGreaterThan(2.5); expect(ownRun).toBeLessThan(jog); /* the stand-in's own run covers far less ground than GAIT.jog assumed: the old slide */
  }, 60000);

  it("weights the gaits by speed: they sum to one and hand over smoothly", () => {
    const S = { walk: 1.2, jog: 5.9, sprint: 8.9 }; let prev = null;
    for (let v = 0; v <= 11; v += 0.05) { const g = A.gait(v, S), sum = g.w.idle + g.w.walk + g.w.jog + g.w.sprint; expect(Math.abs(sum - 1)).toBeLessThan(1e-9);
      if (prev) for (const k of ["idle", "walk", "jog", "sprint"]) expect(Math.abs(g.w[k] - prev.w[k])).toBeLessThan(0.15); /* no gait snaps in: every hand-over takes at least a third of a metre a second */ prev = g; }
    expect(A.gait(0, S).main).toBe("idle"); expect(A.gait(1.2, S).main).toBe("walk"); expect(A.gait(5.8, S).main).toBe("jog"); expect(A.gait(8.7, S).main).toBe("sprint");
    expect(A.gait(5.8, S).rate.jog).toBeCloseTo(5.8 / 5.9, 5); /* the stride keeps pace with the body */
  });

  it("the hero's planted foot stays put at FEEL-2's 5.8 m/s run and 8.7 m/s sprint", async () => { const w0 = console.warn; console.warn = () => {};
    try { const E = await loadEngine(), w = await E.kit.blueprintWorld(planFor("a quiet meadow with a few trees").bp, {}); await tick(60); const h = w.hero, B = w.ctl.body, p0 = { x: B.x, y: B.y, z: B.z };
      const bones = []; h.group.traverse((o) => { if (o.isBone) bones.push(o); }); const toe = (s) => bones.find((b) => b.name === s + "_ToeBase") || bones.find((b) => b.name === "Foot" + s); /* FIX-STANDIN: the default stand-in is a plain CC0 person (Quaternius bones "FootL"/"FootR", no toe bone), not Kaito; the limits below are unchanged */
      const slide = async (sprint) => { Object.assign(B, p0, { vx: 0, vy: 0, vz: 0 }); await tick(30); key("keydown", "KeyW"); if (sprint) key("keydown", "ShiftLeft"); await tick(60); const tr = [[], []], vs = [];
        await tick(120, 1000 / 60, () => { vs.push(Math.hypot(B.vx, B.vz)); ["L", "R"].forEach((s, k) => tr[k].push(toe(s).getWorldPosition(new THREE.Vector3()))); }); key("keyup", "KeyW"); key("keyup", "ShiftLeft"); await tick(40);
        const per = tr.map((t) => { const lo = Math.min(...t.map((p) => p.y)), sp = []; for (let i = 1; i < t.length; i++) if (t[i].y < lo + 0.05 && t[i - 1].y < lo + 0.05) sp.push(Math.hypot(t[i].x - t[i - 1].x, t[i].z - t[i - 1].z) * 60); sp.sort((a, b) => a - b); return sp[Math.floor(sp.length / 2)]; });
        return { foot: Math.max(...per), body: vs.reduce((a, b) => a + b, 0) / vs.length }; };
      expect(h.debug().clips.run).toBe("Jog_Fwd_Loop"); expect(h.debug().clips.sprint).toBe("Sprint_Loop"); expect(h.debug().clips.land).toBe("Jump_Land"); expect(h.debug().clips.roll).toBe("Roll");
      const run = await slide(false), sprint = await slide(true);
      expect(run.body).toBeGreaterThan(5.5); expect(sprint.body).toBeGreaterThan(8.3); /* FEEL-2's numbers, untouched */
      expect(run.foot).toBeLessThan(0.5); expect(sprint.foot).toBeLessThan(0.8); /* was 2.0 and 3.0 m/s */
    } finally { console.warn = w0; } }, 160000);
});

describe("ANIM: IK and hits", () => {
  it("puts both feet on a slope and keeps the legs' length", async () => {
    const g: any = await glb("public/games/nextlevel/kaito.glb"), root = g.scene, rig = A.rig(root); root.updateWorldMatrix(true, true);
    const len = (s) => rig.bones[rig.canon["upperLeg" + s]].getWorldPosition(V()).distanceTo(rig.bones[rig.canon["lowerLeg" + s]].getWorldPosition(V()));
    const L0 = [len("L"), len("R")], ground = (x) => 0.35 * x, sole = (s) => (globalThis as any).__pkaSole(rig, s), sc = root.getWorldScale(V()).y;
    A.footIK(rig, (x, z) => ground(x)); root.updateWorldMatrix(true, true);
    for (const s of ["L", "R"]) { const p = sole(s); expect(Math.abs(p.y - (ground(p.x) + rig.soleH * sc))).toBeLessThan(0.02 * rig.hipH); }
    expect(Math.abs(len("L") - L0[0])).toBeLessThan(1e-4); expect(Math.abs(len("R") - L0[1])).toBeLessThan(1e-4);
    expect(Math.abs(sole("L").y - sole("R").y)).toBeGreaterThan(0.02 * rig.hipH); /* one foot higher than the other, as the slope is */
  }, 60000);

  it("reaches a hand to a point and turns the head to look", async () => {
    const root = mixamo(), rig = A.rig(root), T = new THREE.Vector3(-0.2, 1.5, 0.4);
    expect(A.handIK(rig, "R", T)).toBeLessThan(0.01);
    const head = rig.bones[rig.canon.head], before = new THREE.Vector3(0, 0, 1).applyQuaternion(head.getWorldQuaternion(new THREE.Quaternion()));
    A.lookAt(rig, new THREE.Vector3(3, 1.6, 0.5), { weight: 1 }); const after = new THREE.Vector3(0, 0, 1).applyQuaternion(head.getWorldQuaternion(new THREE.Quaternion()));
    expect(after.x).toBeGreaterThan(before.x + 0.5);
  });

  it("a hit flinches the chest away and springs back; a heavy one knocks down", () => {
    const root = mixamo(), rig = A.rig(root), chest = rig.bones[rig.canon.chest], fl = A.flinch(rig), q0 = chest.quaternion.clone();
    fl.hit(new THREE.Vector3(0, 0, -1), 1); let peak = 0; for (let i = 0; i < 20; i++) { chest.quaternion.copy(q0); fl.step(1 / 60); peak = Math.max(peak, chest.quaternion.angleTo(q0)); }
    expect(peak).toBeGreaterThan(0.05); for (let i = 0; i < 120; i++) { chest.quaternion.copy(q0); fl.step(1 / 60); } expect(Math.abs(fl.state.amt)).toBeLessThan(0.02);
    fl.hit(new THREE.Vector3(1, 0, 0), 2); expect(fl.state.down).toBeGreaterThan(0.5);
  });
});

describe("ANIM: the move author", () => {
  it("rejects a bad move with reasons and lays a good one on any body", async () => {
    const bad = A.author({ name: "x!", dur: 9, keys: [{ t: 2, pose: { tail: [0, 0, 0] } }] });
    expect(bad.ok).toBe(false); expect(bad.errors.join(" ")).toMatch(/name/); expect(bad.errors.join(" ")).toMatch(/dur/); expect(bad.errors.join(" ")).toMatch(/tail/);
    const r = A.author({ name: "raise", dur: 1, layer: "upper", keys: [{ t: 0.5, pose: { upperArmR: [-160, 0, 0] } }] }); expect(r.ok).toBe(true);
    for (const root of [mixamo(), ((await glb("public/games/nextlevel/kaito.glb")) as any).scene]) { const rig = A.rig(root), f = sample(root, rig, A.retarget(rig, r.clip), 9);
      expect(f[4].hR.y).toBeGreaterThan(f[4].head.y); expect(f[0].hR.y).toBeLessThan(f[0].sR.y); expect(f[4].hL.y).toBeLessThan(f[4].sL.y); } /* the right hand goes up over the head mid move, the left arm stays down */
  }, 60000);

  it("G.anim plays the pack's moves and a defined move on the real hero", async () => { const w0 = console.warn; console.warn = () => {};
    try { const E = await loadEngine(), w = await E.kit.blueprintWorld(planFor("a quiet meadow with a few trees").bp, {}); await tick(10); const G = (globalThis as any).pkPlayApi(E.kit, w, { loop: false });
      expect(G.anim.list()).toContain("Roll"); expect(G.anim.play("Punch_Jab")).toBe(true); expect(G.anim.play("NoSuchMove")).toBe(false);
      expect(G.anim.define({ name: "kiCharge", dur: 1.2, layer: "upper", keys: [{ t: 0.5, pose: { upperArmL: [-40, 0, 30], upperArmR: [-40, 0, -30] } }] }).ok).toBe(true);
      expect(G.anim.play("kiCharge")).toBe(true); await tick(20); expect(w.hero.debug().cur).toBe("@kiCharge");
    } finally { console.warn = w0; } }, 160000);
});
