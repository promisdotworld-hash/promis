// @ts-nocheck
/* front MOTION test helper: the motion code (engine/src/3m-motion.js) and the plain figure (engine/src/99999b7-plain-figure.js) taken
   from the engine's sources with three.js from node_modules, so a test can play motions on rigs it builds itself. */
import fs from "node:fs";
import * as THREE from "three";
export { THREE };
const NAMES = ["PK_MOTION", "PK_MO_STATE", "PK_MO_KIT", "PK_MO_CH", "pkMotionAt", "pkMotionPlayer", "pkJumpPhase", "pkMotionSpeed", "pkMotionContact", "pkMotionJoints", "pkMotionApplyBones", "pkMotionApplyPlain", "pkMotionRig", "pkMotionFrame", "pkMotionUndo", "pkMotionKit", "pkMotionHold", "pkMotionForKit", "pkMotionRoot"];
export function motionLib() { const src = fs.readFileSync("engine/src/3m-motion.js", "utf8"); return new Function("THREE", src + `; return { ${NAMES.join(", ")} };`)(THREE); }
export function plainFigureLib() { const src = fs.readFileSync("engine/src/3m-motion.js", "utf8") + "\n" + fs.readFileSync("engine/src/99999b7-plain-figure.js", "utf8"); return new Function("THREE", src + "; return pkPlainFigure;")(THREE); }
/* a skeleton laid out by world positions (metres, figure facing +z, its left on +x), each bone with its own local axes turned by rot
   (as rigs made elsewhere have them), so a pose that only works in one rig's local axes would bend the wrong way here */
export function buildRig(names, rot = 0) {
  const P = { hips: [0, 1.0, 0], spine: [0, 1.15, 0], chest: [0, 1.35, 0], neck: [0, 1.55, 0], head: [0, 1.65, 0],
    uaL: [0.2, 1.5, 0], faL: [0.22, 1.22, 0], hdL: [0.23, 0.96, 0], uaR: [-0.2, 1.5, 0], faR: [-0.22, 1.22, 0], hdR: [-0.23, 0.96, 0],
    thL: [0.1, 0.95, 0], shL: [0.1, 0.52, 0], ftL: [0.1, 0.08, 0], thR: [-0.1, 0.95, 0], shR: [-0.1, 0.52, 0], ftR: [-0.1, 0.08, 0] };
  const PAR = { hips: null, spine: "hips", chest: "spine", neck: "chest", head: "neck", uaL: "chest", faL: "uaL", hdL: "faL", uaR: "chest", faR: "uaR", hdR: "faR", thL: "hips", shL: "thL", ftL: "shL", thR: "hips", shR: "thR", ftR: "shR" };
  const root = new THREE.Group(), B = {}, W = {}; let k = 0;
  for (const role of Object.keys(P)) { const b = new THREE.Bone(); b.name = names[role]; B[role] = b; k++;
    const q = rot ? new THREE.Quaternion().setFromEuler(new THREE.Euler(rot * 0.7 * k, rot * 1.3 * k, rot * 0.4 * k)) : new THREE.Quaternion(); /* this bone's world orientation at rest */
    W[role] = q; const par = PAR[role], pw = par ? new THREE.Vector3(...P[par]) : new THREE.Vector3(), pq = par ? W[par] : new THREE.Quaternion();
    const off = new THREE.Vector3(...P[role]).sub(pw).applyQuaternion(pq.clone().invert()); b.position.copy(off); b.quaternion.copy(pq.clone().invert().multiply(q));
    (par ? B[par] : root).add(b); }
  root.updateWorldMatrix(true, true); return { root, B };
}
export const NAMESETS = {
  mixamo: { hips: "mixamorig:Hips", spine: "mixamorig:Spine", chest: "mixamorig:Spine2", neck: "mixamorig:Neck", head: "mixamorig:Head", uaL: "mixamorig:LeftArm", faL: "mixamorig:LeftForeArm", hdL: "mixamorig:LeftHand", uaR: "mixamorig:RightArm", faR: "mixamorig:RightForeArm", hdR: "mixamorig:RightHand", thL: "mixamorig:LeftUpLeg", shL: "mixamorig:LeftLeg", ftL: "mixamorig:LeftFoot", thR: "mixamorig:RightUpLeg", shR: "mixamorig:RightLeg", ftR: "mixamorig:RightFoot" },
  tripo: { hips: "Pelvis", spine: "Spine01", chest: "Spine02", neck: "Neck", head: "Head", uaL: "L_Upperarm", faL: "L_Forearm", hdL: "L_Hand", uaR: "R_Upperarm", faR: "R_Forearm", hdR: "R_Hand", thL: "L_Thigh", shL: "L_Calf", ftL: "L_Foot", thR: "R_Thigh", shR: "R_Calf", ftR: "R_Foot" },
  promis: { hips: "hips", spine: "spine", chest: "chest", neck: "neck", head: "head", uaL: "arm_l", faL: "forearm_l", hdL: "hand_l", uaR: "arm_r", faR: "forearm_r", hdR: "hand_r", thL: "thigh_l", shL: "shin_l", ftL: "foot_l", thR: "thigh_r", shR: "shin_r", ftR: "foot_r" },
};
