// @ts-nocheck
/* front MOTION: a clip set and a state machine for every figure. Every action the games ask for has a motion (or a held state) that
   moves the body; the joints are found on any rig by name (Mixamo, a second naming as Tripo-style rigs use, Promis's own); and each
   channel bends the body the same way in the world whatever the rig's local axes are, facing any way. The plain figure (the engine's
   stand-in) plays the same motions on its pivots. Fails on the code before front MOTION: engine/src/3m-motion.js did not exist. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { motionLib, plainFigureLib, buildRig, NAMESETS, THREE } from "./harness/motion-lib";

const MO = motionLib();
/* the actions of the directive, by the motion or state that plays each (gait, swim, crouch and the climb up are clips of every library rig; see the last test) */
const ACTIONS = { "jump take-off": "takeoff", "jump rise": "rise", "jump apex": "apex", "jump fall": "fall", "land soft": "landSoft", "land hard": "landHard", "climb side": "climbSide", "ledge pull-up": "ledgeUp", glide: "glide", hide: "hide",
  "ride (sit, by gait)": "ride", "drive (sit, steer)": "drive", "light strike 1": "strike1", "light strike 2": "strike2", "light strike 3": "strike3", heavy: "heavy", launcher: "launcher", "air strike": "airStrike", charge: "charge",
  "cast point": "castPoint", "cast area": "castArea", "cast beam": "castBeam", block: "block", parry: "parry", "dodge roll": "dodge", "hurt light": "hurtLight", "hurt heavy": "hurtHeavy", knockback: "knockback", down: "down", revive: "revive", emote: "emote",
  "carry one hand": "carry1", "carry two hands": "carry2", throw: "throw", "pick up": "pickup", open: "open", use: "use", hoe: "hoe", water: "water", harvest: "harvest", "bow aim": "aimBow", "bow fire": "fireBow", "gun aim": "aimGun", "gun fire": "fireGun" };
const peak = (name) => { let most = 0; for (let i = 0; i <= 40; i++) { const c = MO.PK_MOTION[name] ? MO.pkMotionAt(name, i / 40) : MO.PK_MO_STATE[name](i / 10, { gait: 0.8, steer: 0.7 }); for (const k in c) if (k !== "roll") most = Math.max(most, Math.abs(c[k] || 0)); } return most; };
const hand = (B, s) => B["hd" + s].getWorldPosition(new THREE.Vector3());

describe("front MOTION: the clip set and the poses", () => {
  it("motion-poses: every action of the brief has a motion or a state, and each one moves the body well away from idle", () => {
    for (const [what, name] of Object.entries(ACTIONS)) { expect(MO.PK_MOTION[name] || MO.PK_MO_STATE[name], what).toBeTruthy(); expect(peak(name), what).toBeGreaterThan(0.25); }
    for (const [kit, m] of Object.entries(MO.PK_MO_KIT)) for (const [a, n] of Object.entries(m)) { expect(MO.PK_MOTION[n] || MO.PK_MO_STATE[n], kit + " " + a).toBeTruthy(); expect(peak(n), kit + " " + a).toBeGreaterThan(0.25); }
  });
  it("motion-poses: the joints are found on Mixamo, Tripo-style and Promis rigs, each on its own side", () => {
    for (const [set, names] of Object.entries(NAMESETS)) { const { root, B } = buildRig(names), J = MO.pkMotionJoints(root);
      for (const r of ["uaL", "uaR", "faL", "faR", "thL", "thR", "shL", "shR", "ftL", "ftR"]) expect(J[r] && J[r].name, set + " " + r).toBe(B[r === "ftL" || r === "ftR" ? r : r].name);
      expect(J.head && J.head.name, set).toBe(names.head); expect(J.chest || J.spine, set).toBeTruthy(); expect(J.hips && J.hips.name, set).toBe(names.hips); }
  });
  it("motion-poses: each channel bends the body the same way in the world, on rigs with any local axes, facing any way", () => {
    for (const [set, names] of Object.entries(NAMESETS)) for (const rot of [0, 0.37]) for (const yaw of [0, Math.PI / 2, -2.4]) {
      const tag = `${set} rot ${rot} yaw ${yaw.toFixed(1)}`, { root, B } = buildRig(names, rot), face = new THREE.Group(); face.rotation.y = yaw; face.add(root); face.updateWorldMatrix(true, true);
      const J = MO.pkMotionJoints(face), F = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)), L = new THREE.Vector3(F.z, 0, -F.x);
      const rest = {}; const keep = Object.values(J).map((b) => [b, b.quaternion.clone()]); const back = () => { for (const [b, q] of keep) b.quaternion.copy(q); face.updateWorldMatrix(true, true); };
      const rel = (fn) => { const a = fn(); return a; };
      const try1 = (ch, fn) => { back(); const a = fn(); MO.pkMotionApplyBones(J, ch, 1, face); face.updateWorldMatrix(true, true); const b = fn(); back(); return b.sub(a); };
      /* the right arm forward: the right hand goes ahead of the body */ let d = try1({ armFR: 1.3 }, () => hand(B, "R")); expect(d.dot(F), tag + " armFR").toBeGreaterThan(0.3);
      /* the left arm out: the left hand goes to the figure's left, the right arm out to its right */ d = try1({ armOutL: 1.2 }, () => hand(B, "L")); expect(d.dot(L), tag + " armOutL").toBeGreaterThan(0.25); d = try1({ armOutR: 1.2 }, () => hand(B, "R")); expect(d.dot(L), tag + " armOutR").toBeLessThan(-0.25);
      /* the knee bends back, the hip lifts the thigh forward, the chest bends forward, the elbow brings the hand forward and up */
      d = try1({ kneeL: 1.2 }, () => B.ftL.getWorldPosition(new THREE.Vector3())); expect(d.dot(F), tag + " kneeL").toBeLessThan(-0.2);
      d = try1({ hipFR: 1.0 }, () => B.shR.getWorldPosition(new THREE.Vector3())); expect(d.dot(F), tag + " hipFR").toBeGreaterThan(0.2);
      d = try1({ chestF: 0.8 }, () => B.head.getWorldPosition(new THREE.Vector3())); expect(d.dot(F), tag + " chestF").toBeGreaterThan(0.1);
      d = try1({ elbowL: 1.4 }, () => hand(B, "L")); expect(d.dot(F) + d.y, tag + " elbowL").toBeGreaterThan(0.2);
      d = try1({ chestTurn: 0.8 }, () => hand(B, "R")); expect(d.dot(F), tag + " turn left brings the right hand ahead").toBeGreaterThan(0.05); }
  });
  it("motion-poses: the plain figure plays motions on its pivots: a strike swings its right arm ahead, a hide crouches it", () => {
    const pk = plainFigureLib(), f = pk({ height: 1.75, id: "t" }), arm = () => { f.group.updateWorldMatrix(true, true); return f.group.children[0].children.find((c) => c.position && c.position.x < -0.2 && c.position.y > 1.3); };
    const R = arm(); expect(R).toBeTruthy(); const hp = () => R.localToWorld(new THREE.Vector3(0, -0.6, 0)); for (let i = 0; i < 20; i++) f.animate(1 / 60, 0); const h0 = hp();
    expect(typeof f.motion).toBe("function"); expect(f.motion("strike1")).toBe(true); let ahead = 0; for (let i = 0; i < 30; i++) { f.animate(1 / 60, 0); ahead = Math.max(ahead, hp().z - h0.z); } expect(ahead).toBeGreaterThan(0.25);
    const top = () => { f.group.updateWorldMatrix(true, true); return new THREE.Box3().setFromObject(f.group).max.y; }, t0 = top(); for (let i = 0; i < 40; i++) f.animate(1 / 60, 0, { motionState: "hide" }); expect(f.motionState).toBe("hide"); expect(top()).toBeLessThan(t0 - 0.3);
  });
  it("motion-poses: a kit's action plays its motion through the controller, and a held state (glide, ride, hide, carry) is let go only by its own kit", () => {
    const ctl = { played: [], motion(n, o) { this.played.push([n, o]); return true; }, motionState: null };
    expect(MO.pkMotionKit(ctl, "anime-arena", "L1", { hitAt: 0.08 })).toBe("strike1"); expect(ctl.played[0]).toEqual(["strike1", { hitAt: 0.08 }]);
    for (const [kit, a, st] of [["adventure", "glide", "glide"], ["western", "ride", "ride"], ["horror", "hide", "hide"], ["horror", "carryHeavy", "carry2"], ["adventure", "climbSide", "climbSide"]]) { MO.pkMotionHold(ctl, kit, a, true); expect(ctl.motionState, a).toBe(st); MO.pkMotionHold(ctl, "farm", "till", false); expect(ctl.motionState, a).toBe(st); MO.pkMotionHold(ctl, kit, a, false); expect(ctl.motionState, a).toBe(null); }
    expect(MO.pkMotionKit(ctl, "farm", "encounter")).toBe(null); expect(MO.pkMotionKit(null, "farm", "till")).toBe(null);
    const p = MO.pkMotionPlayer(); let mx = 0; for (let i = 0; i < 30; i++) { const c = p.step(1 / 60, { state: "drive", steer: 1 }); mx = c.chestTurn; } expect(mx).toBeGreaterThan(0.1); for (let i = 0; i < 30; i++) mx = p.step(1 / 60, { state: "drive", steer: -1 }).chestTurn; expect(mx).toBeLessThan(-0.1);
  });
  it("motion-poses: the gait, swim, crouch and climb-up clips every library rig carries are still asked for (the clip set beneath the motions)", () => {
    const src = fs.readFileSync("engine/src/3-characters.js", "utf8"); for (const k of ["idle", "walk", "run", "sprint", "swim", "crouch", "climb", "drive", "sit", "jump"]) expect(new RegExp(`\\b${k}: \\[`).test(src), k).toBe(true);
    expect(src).toContain("pkMotionFrame(M, dt"); /* the motions are laid on every figure the engine animates */
  });
});
