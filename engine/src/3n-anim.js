
/* ---------- ANIM: Promis's own animation system (2026-12-02) ----------
   Clips from the library Universal Animation Library (CC0, packed by scripts/anim-pack.py into /anim/ual1.json) are retargeted onto
   any humanoid skeleton Promis meets: the library's own mannequin, the model maker rigs and Promis's stand-in heroes (Hip/Pelvis/L_Thigh...),
   Mixamo rigs (mixamorig:Hips...) and the in-house rig of generated figures (hips/spine/arm_l/leg_l...). Every bone is matched to a
   canonical role by its name and its place in the tree, the rest poses are matched limb by limb (an A-pose figure takes a T-pose clip),
   and each frame is baked as world-space rotation deltas, so a clip made for one body plays on another without bent wrists or crossed legs.
   On top: the planted-foot speed of every gait (stride matched to the body's real speed, so feet never slide), a gait blend by speed,
   two-bone IK for feet on slopes and hands on targets, a head look-at, an additive flinch in the direction of a hit, and the AI move
   author: a small keyframe format the game's own code writes for a move nobody animated (a ki charge, a noodle toss).
   With no pack loaded nothing here runs and the procedural motion of 3m-motion.js carries on as before. Original code; CC0 clips. */

let PK_ANIM_PACK = null, PK_ANIM_LOAD = null;
const PKA_FPS = 30;
/** Where the pack lives: next to the library on the same host. */
function pkAnimUrl() { try { return String(LIB_BASE || "https://promis.world/library/").replace(/\/library\/?$/, "/anim/ual1.json"); } catch (e) { return "https://promis.world/anim/ual1.json"; } }
/** Load the pack once (a quarter of a megabyte gzipped); every caller shares the same promise. Never throws: no pack, no clips. */
function pkAnimEnsure(url) {
  if (PK_ANIM_PACK) return Promise.resolve(PK_ANIM_PACK); if (PK_ANIM_LOAD) return PK_ANIM_LOAD;
  if (typeof fetch !== "function") return Promise.resolve(null);
  PK_ANIM_LOAD = fetch(url || pkAnimUrl()).then((r) => (r.ok ? r.json() : null)).then((j) => (j ? pkAnimSetPack(j) : null)).catch(() => null);
  return PK_ANIM_LOAD; }
const pkaB64 = (s) => { const bin = typeof atob === "function" ? atob(s) : Buffer.from(s, "base64").toString("binary"), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new Int16Array(u.buffer); };
/** Decode a pack (the JSON scripts/anim-pack.py writes) and keep it for every figure. */
function pkAnimSetPack(j) {
  if (!j || !j.bones || !j.clips) return null; const clips = {};
  for (const [name, c] of Object.entries(j.clips)) clips[name] = { name, dur: c.dur, frames: c.frames, loop: !!c.loop, speed: c.speed || 0, q: pkaB64(c.q), p: pkaB64(c.p), custom: false };
  PK_ANIM_PACK = { hip: j.hip, fps: j.fps || PKA_FPS, bones: j.bones, clips, source: j.source, src: null, rigs: new WeakMap() }; return PK_ANIM_PACK; }

/** Whether a loaded model is a humanoid on a skeleton, so its load waits for the pack (a tree or a car never fetches it). */
function pkaWantsPack(gltf) { try { if (globalThis.__pkNoAnimPack) return false; let sk = null; gltf.scene.traverse((o) => { if (!sk && o.isSkinnedMesh && o.skeleton && o.skeleton.bones.length >= 10) sk = o.skeleton; }); if (!sk) return false;
  const idx = new Map(sk.bones.map((b, i) => [b, i])), cn = pkAnimCanon(sk.bones.map((b) => ({ name: b.name, parent: idx.has(b.parent) ? idx.get(b.parent) : -1 }))); return ["hips", "upperLegL", "upperLegR", "upperArmL", "upperArmR", "head"].every((r) => cn[r] != null); } catch (e) { return false; } }

/* ---- canonical roles ---- */
const PKA_ROLES = ["hips", "spine1", "spine2", "chest", "neck", "head", "shoulderL", "upperArmL", "lowerArmL", "handL", "shoulderR", "upperArmR", "lowerArmR", "handR", "upperLegL", "lowerLegL", "footL", "toesL", "upperLegR", "lowerLegR", "footR", "toesR"];
const PKA_LIMB = { upperArmL: "lowerArmL", lowerArmL: "handL", upperArmR: "lowerArmR", lowerArmR: "handR", upperLegL: "lowerLegL", lowerLegL: "footL", upperLegR: "lowerLegR", lowerLegR: "footR", footL: "toesL", footR: "toesR", spine1: "neck", shoulderL: "upperArmL", shoulderR: "upperArmR" };
const pkaClean = (n) => String(n || "").replace(/^.*[:|]/, "").replace(/^(mixamorig|armature|bip0?1|def)[_\s.-]*/i, "");
/** The side a bone name says it is on: "L" / "R" / "". */
function pkaSide(n) { const s = pkaClean(n); if (/^left|left$|(^|[_.\s-])l($|[_.\s-])|^l_|_l$|\.l$/i.test(s) || /^L[A-Z_]/.test(s) || /[a-z]L$/.test(s)) return "L"; if (/^right|right$|(^|[_.\s-])r($|[_.\s-])|^r_|_r$|\.r$/i.test(s) || /^R[A-Z_]/.test(s) || /[a-z]R$/.test(s)) return "R"; return ""; }
const pkaBase = (n) => pkaClean(n).replace(/^(left|right)|(left|right)$/i, "").replace(/(^|[_.\s-])[lr](?=$|[_.\s-])/gi, "").replace(/^[LR](?=[A-Z_])/, "").replace(/([a-z])[LR]$/, "$1").replace(/[_.\s-]+/g, "").toLowerCase();
const PKA_JUNK = /twist|roll|share|leaf|end$|_end|nub|finger|thumb|index|middle|ring|pinky|little|eye|jaw|facial|tongue|ik|pole|target|prop|weapon|helper|ctrl/i;

/**
 * Map a skeleton's bones to the canonical roles. bones: [{ name, parent (index or -1) }]. Returns { role: index } with as many roles as
 * the rig has. Works by name first ("thigh_l", "LeftUpLeg", "L_Thigh", "leg_l") and by the tree for the rest: the hips are where the legs
 * and the spine meet, the spine is the chain from there to the neck, a rig with one spine bone gives it the chest's role.
 */
function pkAnimCanon(bones) {
  const N = bones.length, kids = Array.from({ length: N }, () => []); bones.forEach((b, i) => { if (b.parent >= 0) kids[b.parent].push(i); });
  const base = bones.map((b) => pkaBase(b.name)), side = bones.map((b) => pkaSide(b.name)), junk = bones.map((b) => PKA_JUNK.test(pkaClean(b.name)));
  const hasUpLeg = base.some((x) => /upleg|upperleg|thigh/.test(x)), out = {};
  const pick = (role, test, s) => { if (out[role] != null) return; for (let i = 0; i < N; i++) if (!junk[i] && side[i] === s && test(base[i])) { out[role] = i; return; } };
  for (const s of ["L", "R"]) {
    pick("upperLeg" + s, (x) => /^(thigh|upleg|upperleg)$/.test(x) || (!hasUpLeg && x === "leg"), s);
    pick("lowerLeg" + s, (x) => /^(calf|shin|lowerleg|knee)$/.test(x) || (hasUpLeg && x === "leg"), s);
    pick("foot" + s, (x) => /^(foot|ankle)$/.test(x), s);
    pick("toes" + s, (x) => /^(toe|toes|toebase|ball)$/.test(x), s);
    pick("shoulder" + s, (x) => /^(clavicle|shoulder)$/.test(x), s);
    pick("upperArm" + s, (x) => /^(upperarm|arm)$/.test(x), s);
    pick("lowerArm" + s, (x) => /^(forearm|lowerarm|elbow)$/.test(x), s);
    pick("hand" + s, (x) => /^(hand|wrist|fist)$/.test(x), s); } /* FIX-STUCK: library characters name their bones "UpperArmL", "LowerLegR", "FistL" (a side letter glued to the end) */
  pick("head", (x) => x === "head", "");
  const anc = (i) => { const a = []; for (let p = i; p >= 0; p = bones[p].parent) a.push(p); return a; };
  /* FIX-STUCK: a foot that does not hang under its shin is an IK control (library rigs park "FootL" under the root): it is not the foot, it is moved to where the shin ends */
  for (const s of ["L", "R"]) { const f = out["foot" + s], k = out["lowerLeg" + s]; if (f != null && k != null && !anc(f).includes(k)) { out["ikFoot" + s] = f; delete out["foot" + s]; if (out["toes" + s] != null && !anc(out["toes" + s]).includes(k)) delete out["toes" + s]; } }
  /* the hips: the deepest bone above both legs and the head */
  if (out.upperLegL != null && out.head != null) { const a = anc(out.upperLegL), b = new Set(anc(out.head)), r = out.upperLegR != null ? new Set(anc(out.upperLegR)) : null; for (const i of a) if (b.has(i) && (!r || r.has(i)) && i !== out.upperLegL) { out.hips = i; break; } }
  if (out.hips == null) for (let i = 0; i < N; i++) if (!junk[i] && /^(pelvis|hips?|hip|root)$/.test(base[i])) { out.hips = i; break; }
  /* the spine: the bones from the hips to the head, the neck named as such */
  if (out.hips != null && out.head != null) { const path = anc(out.head).reverse(), from = path.indexOf(out.hips), raw = path.slice(from + 1, -1);
    /* the neck is the first bone named so, even one a rig calls a twist (the model maker's NeckTwist01 is its whole neck) */
    const ni = raw.findIndex((i) => /neck/.test(base[i])); if (ni >= 0) out.neck = raw[ni]; const chain = (ni >= 0 ? raw.slice(0, ni) : raw).filter((i) => !junk[i]);
    const sp = chain.filter((i) => out.shoulderL == null || !anc(out.shoulderL).includes(i) || true);
    if (sp.length === 1) out.chest = sp[0]; else if (sp.length === 2) { out.spine1 = sp[0]; out.chest = sp[1]; } else if (sp.length >= 3) { out.spine1 = sp[0]; out.spine2 = sp[Math.floor(sp.length / 2)]; out.chest = sp[sp.length - 1]; } }
  return out; }

/* ---- small quaternion helpers on plain arrays (x, y, z, w) ---- */
const pkaQ = () => new THREE.Quaternion(), pkaV = () => new THREE.Vector3();

/** The source skeleton (the pack's mannequin) at rest and frame by frame, in its own model space. */
function pkaSource(P) {
  if (P.src) return P.src; const B = P.bones, N = B.length, restL = B.map((b) => new THREE.Quaternion(b.r[0], b.r[1], b.r[2], b.r[3])), restT = B.map((b) => new THREE.Vector3(b.t[0], b.t[1], b.t[2]));
  const fk = (L, T) => { const W = [], Pp = []; for (let i = 0; i < N; i++) { const p = B[i].parent; if (p < 0) { W.push(L[i].clone()); Pp.push(T[i].clone()); } else { W.push(W[p].clone().multiply(L[i])); Pp.push(T[i].clone().applyQuaternion(W[p]).add(Pp[p])); } } return { W, P: Pp }; };
  const rest = fk(restL, restT), canon = pkAnimCanon(B.map((b) => ({ name: b.name, parent: b.parent })));
  const fwd = pkaForward(rest.P[canon.upperLegL], rest.P[canon.upperLegR]);
  P.src = { N, restL, restT, rest, fk, canon, fwd }; return P.src; }
/** A body's forward direction from where its left and right hips are: its left crossed with up. */
function pkaForward(l, r) { if (!l || !r) return new THREE.Vector3(0, 0, 1); const left = l.clone().sub(r); left.y = 0; const f = new THREE.Vector3().crossVectors(left, new THREE.Vector3(0, 1, 0)); f.y = 0; return f.lengthSq() > 1e-8 ? f.normalize() : new THREE.Vector3(0, 0, 1); }
/** One frame of a pack clip as local rotations and the pelvis position. */
function pkaFrame(P, c, f) { const S = pkaSource(P), N = S.N, q = c.q, L = [], T = S.restT.map((v) => v.clone()), o = f * N * 4;
  for (let i = 0; i < N; i++) { const k = o + i * 4; L.push(new THREE.Quaternion(q[k] / 32767, q[k + 1] / 32767, q[k + 2] / 32767, q[k + 3] / 32767).normalize()); }
  const pi = S.canon.hips; if (pi != null && c.p && c.p.length >= (f + 1) * 3) T[pi].set(c.p[f * 3] / 1000, c.p[f * 3 + 1] / 1000, c.p[f * 3 + 2] / 1000); return { L, T }; }

/**
 * How a target skeleton takes the source's motion: its bones by role, its rest in model space (relative to `root`), the yaw that turns the
 * source's forward into the target's, and per limb the turn that lays the target's rest bone along the source's rest bone.
 */
function pkAnimRig(root, bonesIn) {
  const P = PK_ANIM_PACK; if (!P) return null; let bones = bonesIn; if (!bones) { bones = []; root.traverse((o) => { if (o.isBone) bones.push(o); }); }
  if (bones.length < 6) return null; const index = new Map(bones.map((b, i) => [b, i])), list = bones.map((b) => ({ name: b.name, parent: index.has(b.parent) ? index.get(b.parent) : -1 }));
  const canon = pkAnimCanon(list), need = ["hips", "upperLegL", "upperLegR", "lowerLegL", "lowerLegR", "upperArmL", "upperArmR", "head"]; const missing = need.filter((r) => canon[r] == null); if (missing.length) return { ok: false, missing, canon };
  root.updateWorldMatrix(true, true); const rootQinv = root.getWorldQuaternion(pkaQ()).invert(), rootM = root.matrixWorld.clone().invert();
  const restW = bones.map((b) => rootQinv.clone().multiply(b.getWorldQuaternion(pkaQ()))), restP = bones.map((b) => b.getWorldPosition(pkaV()).applyMatrix4(rootM)), restL = bones.map((b) => b.quaternion.clone());
  const top = bones.map((b) => (index.has(b.parent) ? null : (b.parent ? rootQinv.clone().multiply(b.parent.getWorldQuaternion(pkaQ())) : new THREE.Quaternion())));
  const S = pkaSource(P), tf = pkaForward(restP[canon.upperLegL], restP[canon.upperLegR]), yaw = new THREE.Quaternion().setFromUnitVectors(S.fwd, tf);
  /* the soles: the toes or the ankle where the rig has them; a rig without feet (the in-house rig of generated figures) gets a point as
     far below the knee as the knee is below the hip, carried by the shin */
  const sole = {}; for (const s of ["L", "R"]) { const f = canon["toes" + s] != null ? canon["toes" + s] : canon["foot" + s];
    if (f != null) sole[s] = { bi: f, local: new THREE.Vector3() };
    else { const k = canon["lowerLeg" + s], h = canon["upperLeg" + s], ik = canon["ikFoot" + s], dv = ik != null ? restP[ik].clone().sub(restP[k]) : restP[k].clone().sub(restP[h]); sole[s] = { bi: k, local: dv.applyQuaternion(restW[k].clone().invert()) }; } }
  const soleRest = (s) => restP[sole[s].bi].clone().add(sole[s].local.clone().applyQuaternion(restW[sole[s].bi]));
  /* the size: the hips above the soles, in model space */
  const low = Math.min(soleRest("L").y, soleRest("R").y), hipH = Math.max(1e-3, restP[canon.hips].y - low);
  const sHip = S.rest.P[S.canon.hips], sLow = Math.min(...["footL", "footR"].map((r) => S.rest.P[S.canon[r]].y)), sHipH = Math.max(1e-3, sHip.y - sLow);
  /* the role map from target bone to source bone, and the rest turn per limb */
  const map = [], align = [];
  for (const role of PKA_ROLES) { const ti = canon[role], si = S.canon[role]; if (ti == null || si == null) continue; let al = new THREE.Quaternion(); const child = PKA_LIMB[role];
    const footless = /^lowerLeg/.test(role) && canon[child] == null && S.canon[child] != null;
    if (child && (canon[child] != null || footless) && S.canon[child] != null) { const dt0 = (footless ? soleRest(role.slice(-1)) : restP[canon[child]]).clone().sub(restP[ti]), ds0 = S.rest.P[S.canon[child]].clone().sub(S.rest.P[si]).applyQuaternion(yaw); if (dt0.lengthSq() > 1e-10 && ds0.lengthSq() > 1e-10) al = new THREE.Quaternion().setFromUnitVectors(dt0.normalize(), ds0.normalize()); }
    map.push({ role, ti, si }); align[ti] = al; }
  /* a role the target has but the source does not (or a chest-only spine): the target's single spine bone takes the source chest */
  const order = []; const seen = new Set(); const visit = (i) => { if (seen.has(i)) return; const p = list[i].parent; if (p >= 0) visit(p); seen.add(i); order.push(i); }; for (let i = 0; i < bones.length; i++) visit(i);
  const hipsBone = bones[canon.hips], hipsParentM = new THREE.Matrix3(); { const pm = hipsBone.parent ? rootM.clone().multiply(hipsBone.parent.matrixWorld) : new THREE.Matrix4(); hipsParentM.setFromMatrix4(pm.clone().invert()); }
  const ikFeet = []; for (const s of ["L", "R"]) { const fi = canon["ikFoot" + s], k = canon["lowerLeg" + s]; if (fi == null || k == null) continue; const fb = bones[fi], par = fb.parent;
    const parM = par ? rootM.clone().multiply(par.matrixWorld) : new THREE.Matrix4(), parW = index.has(par) ? restW[index.get(par)] : top[fi] || new THREE.Quaternion();
    ikFeet.push({ fi, k, off: restP[fi].clone().sub(restP[k]), parInv: parM.clone().invert(), parWinv: parW.clone().invert() }); }
  return { ok: true, ikFeet, root, bones, list, canon, map, align, restW, restP, restL, top, order, yaw, hipH, sHipH, scale: hipH / sHipH, hipsParentM, sole, low, soleH: Math.max(0, Math.min(low, 0.15 * hipH)), clips: new Map() }; }
/** Where a sole is now, in world space (side "L" or "R"). */
function pkaSoleWorld(rig, s) { const so = rig.sole[s], b = rig.bones[so.bi], R = rig.root, inv = R.matrixWorld.clone().invert(), p = b.getWorldPosition(pkaV()).applyMatrix4(inv), q = R.getWorldQuaternion(pkaQ()).invert().multiply(b.getWorldQuaternion(pkaQ()));
  return p.add(so.local.clone().applyQuaternion(q)).applyMatrix4(R.matrixWorld); }

/* FIX-STANDIN: swing clearance. A body whose legs are short for its size (a retargeted CC0 figure) can swing its foot within a few
   centimetres of the ground at a sprint, so the swing foot drags. For a moving loop, each frame gets a swing weight from the source foot's
   own speed in the clip (0 while it is planted and moves back at the clip's speed, 1 while it swings forward), and the sole is held at
   least a clearance above the ground in swing: 0.12 of the hip height or 0.06 of the standing height, whichever is more, at a run and more, less at a walk. Only a sole lower than that is
   lifted (by bending hip and knee), so a body that already clears its stride is unchanged, and a planted foot is never moved. */
function pkaSwingLift(rig, c, S) {
  if (!c || !c.loop || !(c.speed > 0) || globalThis.__pkNoSwingLift) return null;
  const standH = rig.canon.head != null ? Math.max(rig.hipH, rig.restP[rig.canon.head].y - rig.low) : 2 * rig.hipH; /* legs short for the body (a squat CC0 figure) still clear the ground by a share of the whole height */
  return { clear: Math.max(rig.hipH * 0.12, standH * 0.06) * Math.min(1, c.speed / 3), sp: c.speed * rig.hipH, fwd: S.fwd.clone().applyQuaternion(rig.yaw).setY(0).normalize() }; }
/** Per frame and sole, the clearance it must keep: measured on the body itself (the sole's own speed in the clip against the body's speed). */
function pkaSwingWant(L, soles, F, dur) {
  const dt = dur / (F - 1), ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, fwd = L.fwd.clone(), out = [];
  const vel = []; for (let f = 0; f < F; f++) { const a = f > 0 ? f - 1 : F - 2, b = f < F - 1 ? f + 1 : 1; vel.push([0, 1].map((k) => soles[b][k].clone().sub(soles[a][k]).dot(fwd) / (2 * dt))); }
  /* the planted speed of this body in this clip: how fast its soles sweep back while they bear (short legs sweep less than the clip's own speed) */
  const back = vel.flatMap((v) => v).sort((x, y) => x - y), sp = Math.max(1e-6, -back[Math.floor(back.length * 0.2)]) || L.sp;
  for (let f = 0; f < F; f++) out.push([0, 1].map((k) => { const wv = (vel[f][k] + sp) / sp; return L.clear * ss(0.08, 0.3, wv); }));
  return out; }
/** Raise each sole to at least its swing clearance by turning thigh and shin (two bones, the knee kept in its own plane); the foot keeps its world turn. */
function pkaLiftLegs(rig, tgtW, dvM, want, ground, measure) {
  const c = rig.canon, W = [], Pm = []; for (const i of rig.order) { const p = rig.list[i].parent, pw = p >= 0 ? W[p] : rig.top[i]; W[i] = tgtW.has(i) ? tgtW.get(i) : pw.clone().multiply(rig.restL[i]); }
  for (const i of rig.order) { const p = rig.list[i].parent; if (p < 0) Pm[i] = rig.restP[i].clone(); else Pm[i] = Pm[p].clone().add(rig.restP[i].clone().sub(rig.restP[p]).applyQuaternion(W[p].clone().multiply(rig.restW[p].clone().invert()))); if (i === c.hips) Pm[i] = rig.restP[i].clone().add(dvM); }
  const soleOf = (s) => { const so = rig.sole[s], bi = so.bi; return Pm[bi].clone().add(so.local.clone().applyQuaternion(W[bi])); }; if (measure) return [soleOf("L"), soleOf("R")];
  ["L", "R"].forEach((s, k) => { const T = want[k], ui = c["upperLeg" + s], li = c["lowerLeg" + s]; if (!(T > 1e-4) || ui == null || li == null || !tgtW.has(ui) || !tgtW.has(li)) return;
    const sole = soleOf(s), h = sole.y - ground, dy = T - h; if (globalThis.__pkLiftDbg) globalThis.__pkLiftDbg.push([s, +T.toFixed(2), +h.toFixed(2)]); if (dy <= 1e-4) return;
    const f0 = c["foot" + s], fi = f0 != null && rig.list[f0].parent === li ? f0 : null, C = fi != null ? Pm[fi].clone() : sole.clone(), A = Pm[ui], B = Pm[li], Ct = C.clone(); Ct.y += dy;
    const a = B.distanceTo(A), b = C.distanceTo(B); if (a < 1e-6 || b < 1e-6) return; const toT = Ct.clone().sub(A), d = Math.max(Math.abs(a - b) + 1e-4, Math.min(a + b - 1e-4, toT.length())), dir = toT.normalize();
    const perp = B.clone().sub(A).projectOnPlane(dir); if (perp.lengthSq() < 1e-10) return; perp.normalize(); const ca = Math.max(-1, Math.min(1, (a * a + d * d - b * b) / (2 * a * d))), sa = Math.sqrt(1 - ca * ca);
    const Bn = A.clone().add(dir.clone().multiplyScalar(ca * a)).add(perp.multiplyScalar(sa * a)), Cn = A.clone().add(dir.clone().multiplyScalar(d));
    const q1 = new THREE.Quaternion().setFromUnitVectors(B.clone().sub(A).normalize(), Bn.clone().sub(A).normalize()), shin = C.clone().sub(B).applyQuaternion(q1).normalize(), q2 = new THREE.Quaternion().setFromUnitVectors(shin, Cn.clone().sub(Bn).normalize());
    tgtW.set(ui, q1.clone().multiply(tgtW.get(ui))); tgtW.set(li, q2.clone().multiply(q1).multiply(tgtW.get(li))); }); }

/** Bake one source clip (by name, or a custom clip object) onto a rig: a THREE.AnimationClip named as the source clip. */
function pkAnimRetarget(rig, clipOrName) {
  const P = PK_ANIM_PACK; if (!P || !rig || !rig.ok) return null; const c = typeof clipOrName === "string" ? P.clips[clipOrName] : clipOrName; if (!c) return null;
  if (rig.clips.has(c.name) && !c.custom) return rig.clips.get(c.name);
  const S = pkaSource(P), F = c.frames, times = new Float32Array(F), out = rig.bones.map(() => new Float32Array(F * 4)), hp = new Float32Array(F * 3), yawInv = rig.yaw.clone().invert();
  const srcRestInv = S.rest.W.map((q) => q.clone().invert()), hipsS = S.canon.hips, hipsRestP = S.rest.P[hipsS];
  const W = [], tw = pkaQ(), d = pkaQ(), tmp = pkaQ();
  const LS = F >= 4 ? pkaSwingLift(rig, c, S) : null; let lift = null, liftGround = rig.low;
  if (LS) { const soles = []; for (let f = 0; f < F; f++) { const fr = pkaFrame(P, c, f), cur = S.fk(fr.L, fr.T), tg = new Map(); for (const m of rig.map) { d.copy(cur.W[m.si]).multiply(srcRestInv[m.si]); d.premultiply(rig.yaw).multiply(yawInv); tg.set(m.ti, d.clone().multiply(rig.align[m.ti]).multiply(rig.restW[m.ti])); }
      soles.push(pkaLiftLegs(rig, tg, cur.P[hipsS].clone().sub(hipsRestP).applyQuaternion(rig.yaw).multiplyScalar(rig.scale), null, 0, true)); }
    liftGround = Math.min(...soles.flatMap((p) => [p[0].y, p[1].y])); if (!Number.isFinite(liftGround)) liftGround = rig.low; lift = pkaSwingWant(LS, soles, F, c.dur); } /* the clip's own ground: where its lowest sole goes */
  for (let f = 0; f < F; f++) { times[f] = c.dur * (F > 1 ? f / (F - 1) : 0); const fr = pkaFrame(P, c, f), cur = S.fk(fr.L, fr.T); const tgtW = new Map();
    for (const m of rig.map) { d.copy(cur.W[m.si]).multiply(srcRestInv[m.si]); d.premultiply(rig.yaw).multiply(yawInv); tw.copy(d).multiply(rig.align[m.ti]).multiply(rig.restW[m.ti]); tgtW.set(m.ti, tw.clone()); }
    if (lift) pkaLiftLegs(rig, tgtW, cur.P[hipsS].clone().sub(hipsRestP).applyQuaternion(rig.yaw).multiplyScalar(rig.scale), lift[f], liftGround);
    for (const i of rig.order) { const p = rig.list[i].parent, pw = p >= 0 ? W[p] : rig.top[i]; let wq; if (tgtW.has(i)) { wq = tgtW.get(i); tmp.copy(pw).invert().multiply(wq); } else { tmp.copy(rig.restL[i]); wq = pw.clone().multiply(tmp); } W[i] = wq; const o = out[i]; o[f * 4] = tmp.x; o[f * 4 + 1] = tmp.y; o[f * 4 + 2] = tmp.z; o[f * 4 + 3] = tmp.w; }
    const dvM = cur.P[hipsS].clone().sub(hipsRestP).applyQuaternion(rig.yaw).multiplyScalar(rig.scale), dv = dvM.clone().applyMatrix3(rig.hipsParentM), hb = rig.bones[rig.canon.hips];
    if (rig.ikFeet && rig.ikFeet.length) { /* FIX-STUCK: the model-space place of every bone this frame (rest offsets turned by the parent's turn), then each IK foot set where its shin ends */
      const Pm = []; for (const i of rig.order) { const p = rig.list[i].parent; if (p < 0) Pm[i] = rig.restP[i].clone(); else Pm[i] = Pm[p].clone().add(rig.restP[i].clone().sub(rig.restP[p]).applyQuaternion(W[p].clone().multiply(rig.restW[p].clone().invert()))); if (i === rig.canon.hips) Pm[i] = rig.restP[i].clone().add(dvM); }
      for (const ik of rig.ikFeet) { const turn = W[ik.k].clone().multiply(rig.restW[ik.k].clone().invert()), at = Pm[ik.k].clone().add(ik.off.clone().applyQuaternion(turn)).applyMatrix4(ik.parInv), q = ik.parWinv.clone().multiply(turn).multiply(rig.restW[ik.fi]);
        (ik.pos ||= {})[c.name] ||= new Float32Array(F * 3); (ik.rot ||= {})[c.name] ||= new Float32Array(F * 4); const P3 = ik.pos[c.name], Q4 = ik.rot[c.name]; P3[f * 3] = at.x; P3[f * 3 + 1] = at.y; P3[f * 3 + 2] = at.z; Q4[f * 4] = q.x; Q4[f * 4 + 1] = q.y; Q4[f * 4 + 2] = q.z; Q4[f * 4 + 3] = q.w; } } hp[f * 3] = hb.position.x + dv.x; hp[f * 3 + 1] = hb.position.y + dv.y; hp[f * 3 + 2] = hb.position.z + dv.z; }
  const tracks = []; const bind = (b) => (THREE.PropertyBinding && THREE.PropertyBinding.sanitizeNodeName ? THREE.PropertyBinding.sanitizeNodeName(b.name) : b.name);
  const mapped = new Set(rig.map.map((m) => m.ti)); for (const i of rig.order) { if (!mapped.has(i)) continue; tracks.push(new THREE.QuaternionKeyframeTrack(bind(rig.bones[i]) + ".quaternion", times, out[i])); }
  /* bones between mapped ones (a twist, a hip under the pelvis) keep their rest, but the chain above them moved: their own track keeps them right */
  for (const i of rig.order) { if (mapped.has(i)) continue; const p = rig.list[i].parent; if (p >= 0 && (mapped.has(p) || [...mapped].some((m) => rig.list[m].parent === i))) tracks.push(new THREE.QuaternionKeyframeTrack(bind(rig.bones[i]) + ".quaternion", times, out[i])); }
  tracks.push(new THREE.VectorKeyframeTrack(bind(rig.bones[rig.canon.hips]) + ".position", times, hp));
  for (const ik of rig.ikFeet || []) { if (!ik.pos || !ik.pos[c.name]) continue; tracks.push(new THREE.VectorKeyframeTrack(bind(rig.bones[ik.fi]) + ".position", times, ik.pos[c.name])); tracks.push(new THREE.QuaternionKeyframeTrack(bind(rig.bones[ik.fi]) + ".quaternion", times, ik.rot[c.name])); delete ik.pos[c.name]; delete ik.rot[c.name]; }
  const clip = new THREE.AnimationClip(c.name, c.dur, tracks); clip.userData = { pk: "ual", loop: c.loop, speedHip: c.speed || 0, mps: c.speed ? c.speed * rig.hipH : 0, custom: !!c.custom };
  if (!c.custom) rig.clips.set(c.name, clip); return clip; }

/** Every pack clip on a figure, cached per model so a crowd of the same figure bakes once. */
function pkAnimClipsFor(entry, inner) {
  const P = PK_ANIM_PACK; if (!P || !inner) return []; const key = entry && entry.gltf ? entry.gltf : inner; let cached = P.rigs.get(key); if (cached) return cached;
  let rig = null; try { rig = pkAnimRig(inner); } catch (e) { rig = null; } if (!rig || !rig.ok) { P.rigs.set(key, []); return []; }
  const clips = []; for (const name of Object.keys(P.clips)) { try { const c = pkAnimRetarget(rig, name); if (c) clips.push(c); } catch (e) { /* one clip that cannot bake is left out */ } }
  clips.rig = rig; P.rigs.set(key, clips); return clips; }

/**
 * The speed (in this figure's own model units per second) at which a planted foot moves back under the body when `clip` plays: the body's
 * ground speed at which the foot does not slide. Measured on the figure itself, so a rig's own run clip (the stand-in's "Run") is played
 * at the pace its stride really covers, not at the library mannequin's.
 */
function pkAnimMeasureSpeed(root, clip, rig) {
  try { const r = rig || pkAnimRig(root); if (!r || !r.ok || !clip) return 0; const feet = ["L", "R"];
    const keep = r.bones.map((b) => [b.position.clone(), b.quaternion.clone(), b.scale.clone()]);
    const mixer = new THREE.AnimationMixer(root), act = mixer.clipAction(clip); act.play(); const F = Math.max(16, Math.round(clip.duration * PKA_FPS * 2)), rootM = new THREE.Matrix4(), hips = r.bones[r.canon.hips], tr = [];
    for (let f = 0; f <= F; f++) { mixer.setTime((clip.duration * f) / F); root.updateWorldMatrix(true, true); rootM.copy(root.matrixWorld).invert(); const h = hips.getWorldPosition(pkaV()).applyMatrix4(rootM); tr.push(feet.map((s) => { const p = pkaSoleWorld(r, s).applyMatrix4(rootM); return { y: p.y, rel: p.sub(h) }; })); }
    act.stop(); mixer.uncacheRoot(root); r.bones.forEach((b, i) => { b.position.copy(keep[i][0]); b.quaternion.copy(keep[i][1]); b.scale.copy(keep[i][2]); }); root.updateWorldMatrix(true, true);
    const dt = clip.duration / F, vs = [];
    const fw = pkaForward(r.restP[r.canon.upperLegL], r.restP[r.canon.upperLegR]); /* a planted foot is low and moves back under the body */
    for (let k = 0; k < feet.length; k++) { const ys = tr.map((t) => t[k].y), lo = Math.min(...ys), hi = Math.max(...ys), cut = lo + Math.max(0.03 * r.hipH, Math.min(0.1 * r.hipH, (hi - lo) * 0.3)), sp = [];
      for (let f = 1; f <= F; f++) if (ys[f] < cut && ys[f - 1] < cut) { const a = tr[f][k].rel, b = tr[f - 1][k].rel, back = -((a.x - b.x) * fw.x + (a.z - b.z) * fw.z) / dt; if (back > 0) sp.push(back); }
      if (sp.length >= 2) { sp.sort((a, b) => a - b); vs.push(sp[Math.floor(sp.length * 0.5)]); } }
    return vs.length ? vs.reduce((a, b) => a + b, 0) / vs.length : 0; } catch (e) { return 0; } }

/**
 * Gait weights by speed, for a blend of idle, walk, jog and sprint. speeds: the natural (no slide) speed of each gait in the same units as v.
 * Returns { idle, walk, jog, sprint } summing to 1, each gait's play rate so its stride keeps pace, and the main gait.
 */
function pkAnimGait(v, speeds) {
  const s = Object.assign({ walk: 1.0, jog: 5.7, sprint: 8.5 }, speeds || {}), w = { idle: 0, walk: 0, jog: 0, sprint: 0 }, v0 = Math.max(0, v || 0);
  const k1 = Math.min(s.walk * 0.35, 0.35), k2 = Math.min(s.walk * 1.9, (s.walk + s.jog) / 2), k3 = (s.jog + s.sprint) / 2;
  if (v0 <= k1) { const t = v0 / k1; w.idle = 1 - t; w.walk = t; } else if (v0 <= s.walk) w.walk = 1;
  else if (v0 <= k2) w.walk = 1; else if (v0 <= k2 + 0.9) { const t = (v0 - k2) / 0.9; w.walk = 1 - t; w.jog = t; }
  else if (v0 <= k3) w.jog = 1; else if (v0 <= k3 + 1.2) { const t = (v0 - k3) / 1.2; w.jog = 1 - t; w.sprint = t; } else w.sprint = 1;
  const rate = { walk: Math.min(2.2, Math.max(0.5, v0 / s.walk)), jog: Math.min(2.0, Math.max(0.55, v0 / s.jog)), sprint: Math.min(1.8, Math.max(0.6, v0 / s.sprint)) };
  const main = Object.entries(w).sort((a, b) => b[1] - a[1])[0][0]; return { w, rate, main }; }

/* ---- IK ---- */
/**
 * Two-bone IK in world space: turns `up` and `mid` so `end` lands on `target`, bending toward `pole`. Bone lengths are kept. Returns the
 * distance left between the end and the target (0 when reached).
 */
function pkAnimTwoBone(up, mid, end, target, pole, weight = 1) {
  const at = (e) => (typeof e === "function" ? e() : e.getWorldPosition(pkaV())), A = up.getWorldPosition(pkaV()), B = mid.getWorldPosition(pkaV()), C = at(end), a = A.distanceTo(B), b = B.distanceTo(C); if (a < 1e-6 || b < 1e-6) return Infinity;
  const T = A.clone().lerp(target, 1).sub(A); let L = T.length(); L = Math.min(Math.max(L, Math.abs(a - b) + 1e-4), a + b - 1e-4); const dir = T.clone().normalize();
  const ca = (a * a + L * L - b * b) / (2 * a * L), sa = Math.sqrt(Math.max(0, 1 - ca * ca)); const pn = (pole ? pole.clone() : B.clone().sub(A)).projectOnPlane(dir); if (pn.lengthSq() < 1e-8) pn.set(0, 0, 1).projectOnPlane(dir); pn.normalize();
  const Bn = A.clone().addScaledVector(dir, a * ca).addScaledVector(pn, a * sa), Cn = A.clone().addScaledVector(dir, L);
  const turn = (bone, from, to) => { if (from.lengthSq() < 1e-12 || to.lengthSq() < 1e-12) return; const dq = new THREE.Quaternion().setFromUnitVectors(from.clone().normalize(), to.clone().normalize()); if (weight < 1) dq.slerp(new THREE.Quaternion(), 1 - weight); const wq = bone.getWorldQuaternion(pkaQ()); const pq = bone.parent ? bone.parent.getWorldQuaternion(pkaQ()) : new THREE.Quaternion(); bone.quaternion.copy(pq.invert().multiply(dq.multiply(wq))); bone.updateWorldMatrix(false, true); };
  turn(up, B.clone().sub(A), Bn.clone().sub(A)); const B2 = mid.getWorldPosition(pkaV()), C2 = at(end); turn(mid, C2.clone().sub(B2), Cn.clone().sub(B2));
  return at(end).distanceTo(target); }

/**
 * Feet on uneven ground. The clip is made for flat ground at the body's own level (o.baseY, world y; the root's by default): each sole is
 * moved up or down by how much the ground under it differs from that level, so a lifted foot stays lifted and a planted one meets the
 * slope; the hips drop by the lower foot's need so no leg overstretches; the legs bend by two-bone IK. ground(x, z) -> y, world.
 * o.state (an object kept per figure) eases the offsets over time with o.dt. Returns { drop, undo } where undo is the hips' position
 * before the drop (put it back before the next clip update when the clip does not move the hips itself).
 */
function pkAnimFootIK(rig, ground, o = {}) {
  if (!rig || !rig.ok || typeof ground !== "function") return { drop: 0, undo: null }; const c = rig.canon, B = rig.bones, w = o.weight == null ? 1 : o.weight, legs = [], st = o.state || null;
  const baseY = o.baseY == null ? rig.root.getWorldPosition(pkaV()).y : o.baseY, lim = o.maxStep == null ? 0.3 : o.maxStep;
  for (const s of ["L", "R"]) { const up = B[c["upperLeg" + s]], lo = B[c["lowerLeg" + s]]; if (!up || !lo) continue; const end = () => pkaSoleWorld(rig, s), p = end(), g = ground(p.x, p.z);
    let off = Number.isFinite(g) && Math.abs(g - baseY) <= lim ? g - baseY : 0; /* a step higher than a foot can take (a crate, a wall top) is not stood on by one foot */
    if (st) { const k = "o" + s; st[k] = st[k] == null ? off : st[k] + (off - st[k]) * Math.min(1, (o.dt || 1 / 60) * 16); off = st[k]; } legs.push({ up, lo, end, p, off }); }
  if (!legs.length) return { drop: 0, undo: null }; const hips = B[c.hips]; let drop = 0; for (const l of legs) drop = Math.min(drop, l.off); drop *= w; let undo = null;
  if (drop < -1e-4) { undo = hips.position.clone(); const hp = hips.getWorldPosition(pkaV()); hp.y += drop; const pm = hips.parent ? hips.parent.matrixWorld.clone().invert() : new THREE.Matrix4(); hips.position.copy(hp.applyMatrix4(pm)); hips.updateWorldMatrix(false, true); }
  const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(rig.root.getWorldQuaternion(pkaQ())); fwd.y = 0; fwd.normalize();
  for (const l of legs) { const want = l.off * w; if (Math.abs(want - drop) < 0.003) continue; const t = l.p.clone(); t.y += want; const knee = l.lo.getWorldPosition(pkaV()), hipP = l.up.getWorldPosition(pkaV());
    pkAnimTwoBone(l.up, l.lo, l.end, t, knee.sub(hipP).projectOnVector(fwd).add(fwd.clone().multiplyScalar(0.3)), 1); }
  return { drop, undo, offs: legs.map((l) => l.off) }; }
/** Turn the head toward a world point, at most `max` radians from where the body faces it, eased by weight. */
function pkAnimLookAt(rig, point, o = {}) {
  if (!rig || !rig.ok || rig.canon.head == null || !point) return false; const head = rig.bones[rig.canon.head], hp = head.getWorldPosition(pkaV()), want = point.clone().sub(hp); if (want.lengthSq() < 1e-6) return false; want.normalize();
  const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(rig.root.getWorldQuaternion(pkaQ())), max = o.max == null ? 1.0 : o.max, ang = fwd.angleTo(want); if (ang > max) want.copy(fwd.clone().lerp(want, max / ang).normalize());
  const dq = new THREE.Quaternion().setFromUnitVectors(fwd, want); dq.slerp(new THREE.Quaternion(), 1 - (o.weight == null ? 0.8 : o.weight)); const wq = head.getWorldQuaternion(pkaQ()), pq = head.parent.getWorldQuaternion(pkaQ()); head.quaternion.copy(pq.invert().multiply(dq.multiply(wq))); head.updateWorldMatrix(false, true); return true; }
/** A hand on a target (a held tool, a wall, a rail). */
function pkAnimHandIK(rig, side, target, weight = 1) { const c = rig && rig.canon; if (!c || c["upperArm" + side] == null || c["lowerArm" + side] == null || c["hand" + side] == null) return Infinity; const B = rig.bones, el = B[c["lowerArm" + side]].getWorldPosition(pkaV()); return pkAnimTwoBone(B[c["upperArm" + side]], B[c["lowerArm" + side]], B[c["hand" + side]], target, el.add(new THREE.Vector3(0, -0.4, -0.2)), weight); }

/**
 * An additive flinch in the direction of a hit: the chest and the head lean away from where the blow came from and spring back.
 * state: an object kept per figure; call hit() once per blow and step() every frame after the clips (and before IK).
 */
function pkAnimFlinch(rig) {
  const S = { amt: 0, vel: 0, axis: new THREE.Vector3(1, 0, 0), down: 0 };
  return { hit(dirWorld, strength = 1) { const d = dirWorld.clone(); d.y = 0; if (d.lengthSq() < 1e-8) d.set(0, 0, 1); d.normalize(); S.axis.crossVectors(new THREE.Vector3(0, 1, 0), d).normalize(); S.vel += 7 * Math.min(2, strength); if (strength >= 1.5) S.down = Math.min(1, S.down + 0.8); },
    knock(strength = 1) { S.down = Math.min(1, S.down + strength); },
    step(dt) { if (!rig || !rig.ok) return; const k = 160, damp = 18; S.vel += (-k * S.amt - damp * S.vel) * dt; S.amt += S.vel * dt; S.down = Math.max(0, S.down - dt * 0.6);
      const tilt = (bone, f) => { if (!bone) return; const dq = new THREE.Quaternion().setFromAxisAngle(S.axis, S.amt * f), wq = bone.getWorldQuaternion(pkaQ()), pq = bone.parent.getWorldQuaternion(pkaQ()); bone.quaternion.copy(pq.invert().multiply(dq.multiply(wq))); bone.updateWorldMatrix(false, true); };
      const c = rig.canon, B = rig.bones; tilt(B[c.chest] || B[c.spine1], 0.4); tilt(B[c.head], 0.25);
      if (S.down > 0.01) { const hips = B[c.hips], ax = S.axis.lengthSq() > 0 ? S.axis : new THREE.Vector3(1, 0, 0), dq = new THREE.Quaternion().setFromAxisAngle(ax, -1.2 * Math.min(1, S.down)), wq = hips.getWorldQuaternion(pkaQ()), pq = hips.parent.getWorldQuaternion(pkaQ()); hips.quaternion.copy(pq.invert().multiply(dq.multiply(wq))); hips.updateWorldMatrix(false, true); } },
    get state() { return { amt: S.amt, down: S.down }; } }; }

/* ---- the AI move author ---- */
/**
 * A move nobody animated, written as data: { name, dur (0.2 to 6 s), loop?, layer: "whole" | "upper", from?: a pack clip to start from
 * (default Idle_Loop), keys: [{ t: 0..1, pose: { role: [x, y, z] degrees, turned about the body's own axes (x to its left, y up, z forward: +x bows forward, +y turns left, +z lifts a hanging left arm outward) } }] }.
 * Returns { ok, errors, clip } where clip is a pack-format clip that retargets like every other.
 */
function pkAnimAuthor(spec) {
  const P = PK_ANIM_PACK, errs = []; if (!P) return { ok: false, errors: ["no animation pack loaded"] }; const sp = spec || {};
  const name = String(sp.name || "").trim(); if (!/^[A-Za-z][A-Za-z0-9 _-]{0,39}$/.test(name)) errs.push("name: 1 to 40 letters, digits, space, _ or -");
  const dur = +sp.dur; if (!(dur >= 0.2 && dur <= 6)) errs.push("dur: 0.2 to 6 seconds"); const keys = Array.isArray(sp.keys) ? sp.keys : []; if (keys.length < 1 || keys.length > 24) errs.push("keys: 1 to 24");
  let lastT = -1; for (const [i, k] of keys.entries()) { const t = +k.t; if (!(t >= 0 && t <= 1) || t < lastT) errs.push(`keys[${i}].t: 0 to 1, in order`); lastT = t; const pose = k.pose || {}; for (const [role, e] of Object.entries(pose)) { if (!PKA_ROLES.includes(role)) errs.push(`keys[${i}].pose.${role}: not a body part (${PKA_ROLES.join(", ")})`); else if (!Array.isArray(e) || e.length !== 3 || e.some((x) => !Number.isFinite(+x) || Math.abs(+x) > 180)) errs.push(`keys[${i}].pose.${role}: [x, y, z] degrees within 180`); } }
  const from = P.clips[sp.from || "Idle_Loop"]; if (!from) errs.push(`from: no clip ${sp.from}`); if (errs.length) return { ok: false, errors: errs.slice(0, 8) };
  const S = pkaSource(P), N = S.N, F = Math.max(2, Math.round(dur * PKA_FPS) + 1), q = new Int16Array(F * N * 4), p = new Int16Array(F * 3), roleOf = {}; for (const [r, i] of Object.entries(S.canon)) roleOf[i] = r;
  const fwdQ = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), S.fwd), ks = keys.map((k) => ({ t: +k.t, pose: k.pose || {} })); if (ks[0].t > 0) ks.unshift({ t: 0, pose: {} }); if (ks[ks.length - 1].t < 1) ks.push({ t: 1, pose: sp.loop ? ks[0].pose : {} });
  const at = (role, u) => { let a = ks[0], b = ks[ks.length - 1]; for (let i = 0; i < ks.length - 1; i++) if (u >= ks[i].t && u <= ks[i + 1].t) { a = ks[i]; b = ks[i + 1]; break; } const span = Math.max(1e-6, b.t - a.t), s0 = Math.min(1, Math.max(0, (u - a.t) / span)), s = s0 * s0 * (3 - 2 * s0), ea = a.pose[role] || [0, 0, 0], eb = b.pose[role] || [0, 0, 0]; return ea.map((x, j) => (x + (eb[j] - x) * s) * Math.PI / 180); };
  for (let f = 0; f < F; f++) { const u = F > 1 ? f / (F - 1) : 0, bf = Math.min(from.frames - 1, Math.round(((u * dur) % Math.max(from.dur, 1e-3)) / Math.max(from.dur, 1e-3) * (from.frames - 1))), fr = pkaFrame(P, from, bf), W = [];
    for (let i = 0; i < N; i++) { const par = P.bones[i].parent, pw = par >= 0 ? W[par] : new THREE.Quaternion(); let w = pw.clone().multiply(fr.L[i]); const role = roleOf[i]; if (role) { const e = at(role, u); if (e[0] || e[1] || e[2]) { const off = new THREE.Quaternion().setFromEuler(new THREE.Euler(e[0], e[1], e[2], "YXZ")); off.premultiply(fwdQ).multiply(fwdQ.clone().invert()); w = off.multiply(w); } } W.push(w); const loc = pw.clone().invert().multiply(w).normalize(), k = (f * N + i) * 4; q[k] = Math.round(loc.x * 32767); q[k + 1] = Math.round(loc.y * 32767); q[k + 2] = Math.round(loc.z * 32767); q[k + 3] = Math.round(loc.w * 32767); }
    const hi = S.canon.hips; p[f * 3] = Math.round(fr.T[hi].x * 1000); p[f * 3 + 1] = Math.round(fr.T[hi].y * 1000); p[f * 3 + 2] = Math.round(fr.T[hi].z * 1000); }
  return { ok: true, errors: [], clip: { name, dur, frames: F, loop: !!sp.loop, speed: 0, q, p, custom: true, layer: sp.layer === "upper" ? "upper" : "whole" } }; }

try { globalThis.pkAnim = { ensure: pkAnimEnsure, setPack: pkAnimSetPack, canon: pkAnimCanon, rig: pkAnimRig, retarget: pkAnimRetarget, clipsFor: pkAnimClipsFor, measureSpeed: pkAnimMeasureSpeed, gait: pkAnimGait, twoBone: pkAnimTwoBone, footIK: pkAnimFootIK, lookAt: pkAnimLookAt, handIK: pkAnimHandIK, flinch: pkAnimFlinch, author: pkAnimAuthor, get pack() { return PK_ANIM_PACK; }, ROLES: PKA_ROLES }; } catch (e) {}
