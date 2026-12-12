/* FEEL-A (30 Nov 2026): a kit's made figures move like the hero does. When a stand-in wears its made model (99990k-kit-models.js),
   the model gets a driver here: it reads how the actor moves (its world speed, up and down, the way it goes) and what the kit says it
   does (pkKitAct, or pkActorSync reading the sim: a blow begun, a spell cast, health lost, down, back up) and plays the MOTION layer on it.
   A rigged model plays its own clips (idle, walk, run, and the clip each motion names) under the motion's accents on its joints; a rigged
   model with no clips walks on its joints by the gait; a model with no rig bobs with its steps, leans into its speed, breathes when it
   stands, and leans, turns, sinks and lunges with each motion. Nothing here moves the actor itself: its place, rule and state are the kit's. */
const PK_AM_FAST = 30; /* m/s: faster than this between two frames is a jump of place (a respawn), not a run */
/* what a kit's plain words mean when its own map does not name them */
const PK_AM_WORD = { attack: "strike1", strike: "strike1", hit: "strike1", hurt: "hurtLight", knock: "knockback", shoot: "fireGun", shot: "fireGun", cast: "castPoint", win: "emote", cheer: "emote", jump: "takeoff", die: "down", dead: "down" };
const pkAmClip = (clips, names) => { if (!clips || !clips.length) return null; for (const n of [].concat(names)) { const re = n instanceof RegExp ? n : new RegExp("(^|[^a-z])" + String(n).toLowerCase() + "([^a-z]|$)", "i"); const c = clips.find((q) => re.test(String(q.name).toLowerCase().replace(/[_\-.|]+/g, " "))); if (c) return c; } return null; };
/** The driver of one worn actor. q: the stand-in (moved by the kit); m: the made model inside it; o: { kit, h (height), clips }. */
function pkActorMotion(q, m, o = {}) {
  if (!q || !m) return null; const h = o.h || 1.8, yawG = new THREE.Group(), mo = new THREE.Group(); yawG.name = "pk-am-face"; mo.name = "pk-am-body";
  const par = m.parent; if (par) par.remove(m); mo.add(m); yawG.add(mo); (par || q).add(yawG); yawG.userData.made = true;
  const J = pkMotionJoints(m), rigged = Object.keys(J).length >= 4, clips = o.clips || (m.userData && m.userData.clips) || [];
  const mixer = rigged && clips.length && THREE.AnimationMixer ? new THREE.AnimationMixer(m) : null;
  const loco = mixer ? { idle: pkAmClip(clips, ["idle", "stand", "breath", /idle/i]), walk: pkAmClip(clips, ["walk", /walk/i]), run: pkAmClip(clips, ["run", "sprint", "jog", /run/i]) } : {};
  const act = (c) => (c && mixer ? mixer.clipAction(c) : null), A = { idle: act(loco.idle), walk: act(loco.walk), run: act(loco.run) };
  for (const k in A) if (A[k]) { A[k].play(); A[k].setEffectiveWeight(k === "idle" ? 1 : 0); }
  const rest = new Map(); for (const b of Object.values(J)) if (b) rest.set(b, b.quaternion.clone());
  const M = pkMotionRig(rigged ? J : {}, mo, h); let one = null, oneT = 0, oneDur = 0;
  /* a motion's clip, once, over the walk; it fades back out by itself */
  const clipPlay = (names, sp, whole, dur) => { if (!mixer) return false; const c = pkAmClip(clips, names); if (!c) return false; if (one) one.fadeOut(0.1); one = mixer.clipAction(c); one.reset(); one.setLoop(THREE.LoopOnce, 1); one.clampWhenFinished = false; one.timeScale = sp || 1; one.setEffectiveWeight(1); one.fadeIn(0.08).play(); oneDur = Math.min(c.duration / (sp || 1), (dur || c.duration) * 1.5 / (sp || 1)); oneT = 0; return true; };
  const D = { q, m, yawG, mo, rigged, mixer, kit: o.kit || null, last: [], t: 0, ph: 0, speed: 0, gait: 0, vy: 0, airT: 0, prev: null, kitYaw: null, autoFace: true, face: 0, now: null, lean: 0,
    /** plays a kit action (as the kit names it) or a motion by name */
    act(action, x = {}) { const n = (typeof pkMotionForKit === "function" && pkMotionForKit(D.kit, String(action))) || (PK_MOTION[action] ? action : null) || PK_AM_WORD[action] || null; if (!n) return null; D.last = D.last.slice(-20).concat([n]);
      if (PK_MO_STATE[n] && !PK_MOTION[n]) { D.state = n; return n; } M.p.play(n, x, clipPlay); D.now = n; return n; },
    hold(state) { D.state = state || null; },
    tick(dt) { if (!(dt > 0)) return; dt = Math.min(0.1, dt); D.t += dt; const wp = q.getWorldPosition(new THREE.Vector3());
      /* how the actor moves, from where the kit put it */
      if (D.prev) { const dx = wp.x - D.prev.x, dz = wp.z - D.prev.z, dy = wp.y - D.prev.y, sp = Math.hypot(dx, dz) / dt; if (sp > PK_AM_FAST || Math.abs(dy) / dt > PK_AM_FAST) { D.speed = 0; D.vy = 0; } else { D.speed += (sp - D.speed) * Math.min(1, dt * 10); D.vy += (dy / dt - D.vy) * Math.min(1, dt * 12); if (sp > 0.4) D.dir = Math.atan2(dx, dz); } }
      D.prev = wp; D.gait = Math.max(0, Math.min(1, D.speed / 7)); D.airT = Math.abs(D.vy) > 1.6 ? D.airT + dt : 0; const air = D.airT > 0.08;
      /* facing: the kit's own turn wins; a kit that never turns its actors has them face the way they go */
      const qy = q.rotation.y; if (D.kitYaw != null && Math.abs(qy - D.kitYaw) > 1e-4) D.autoFace = false; D.kitYaw = qy;
      if (D.autoFace && D.dir != null && D.speed > 0.6) { const qw = new THREE.Quaternion(); (yawG.parent || q).getWorldQuaternion(qw); const e = new THREE.Euler().setFromQuaternion(qw, "YXZ"); let d = D.dir - e.y - D.face; d = Math.atan2(Math.sin(d), Math.cos(d)); D.face += d * Math.min(1, dt * 10); }
      yawG.rotation.y = D.face;
      /* back to the pose of this frame's start: nothing adds up */
      pkMotionUndo(M); mo.position.set(0, 0, 0); mo.rotation.set(0, 0, 0); mo.scale.set(1, 1, 1); for (const [b, r] of rest) b.quaternion.copy(r);
      if (mixer) { const g = D.gait, wI = A.idle ? Math.max(0, 1 - g * 4) : 0, wR = A.run ? Math.max(0, Math.min(1, (g - 0.45) / 0.3)) : 0, wW = A.walk ? Math.max(0, 1 - wI - wR) : 0; const tot = wI + wW + wR || 1;
        if (A.idle) A.idle.setEffectiveWeight(wI / tot); if (A.walk) { A.walk.setEffectiveWeight(wW / tot); A.walk.timeScale = 0.6 + g * 1.2; } if (A.run) { A.run.setEffectiveWeight(wR / tot); A.run.timeScale = 0.8 + g * 0.5; }
        if (one) { oneT += dt; if (oneT > oneDur) { one.fadeOut(0.12); one = null; } } mixer.update(dt); }
      /* the steps: a gait read in the body whether or not a clip walks it */
      D.ph += dt * (2.2 + D.gait * 9); const step = Math.sin(D.ph), moving = D.gait > 0.05 && !air;
      if (rigged && !A.walk && moving) pkMotionApplyBones(J, { hipFL: step * 0.55 * D.gait + 0.05, hipFR: -step * 0.55 * D.gait + 0.05, kneeL: Math.max(0, -step) * 0.7 * D.gait, kneeR: Math.max(0, step) * 0.7 * D.gait, armFL: -step * 0.45 * D.gait, armFR: step * 0.45 * D.gait, elbowL: 0.25 * D.gait, elbowR: 0.25 * D.gait, chestF: 0.12 * D.gait }, 1, yawG);
      const ch = pkMotionFrame(M, dt, { state: D.state || null, gait: D.gait, air: air, vy: D.vy, jumpClips: false }, yawG); D.now = M.p.cur; D.ch = ch;
      if (!rigged) { /* a model with no rig: the body itself tells the step and the blow */
        const lean = moving ? 0.1 * D.gait : 0; D.lean += (lean - D.lean) * Math.min(1, dt * 8);
        mo.rotation.x += D.lean; mo.rotation.z += moving ? step * 0.05 * D.gait : Math.sin(D.t * 1.3) * 0.006;
        mo.position.y += moving ? Math.abs(step) * 0.055 * h * D.gait : 0; if (!moving && !M.p.cur) mo.scale.y = 1 + Math.sin(D.t * 2.1) * 0.012;
        const reach = Math.max(ch.armFR || 0, ch.armFL || 0); if (M.p.cur && PK_MOTION[M.p.cur] && PK_MOTION[M.p.cur].contact != null) mo.position.z += Math.max(0, reach - 0.6) * 0.09 * h; /* a blow carries the body into it */
        if (ch.chestF < -0.2) mo.position.z += ch.chestF * 0.08 * h; /* a hurt rocks it back */ }
    },
    dispose() { if (mixer) mixer.stopAllAction(); } };
  return D;
}
/** The kit says what one of its actors does: plays it on the actor's made model, if it wears one. Returns the motion, or null. */
/** FEEL-A2: the driver of an actor: its own, or the one on a part inside it (a kit's group whose body mesh wears the model). */
function pkAmOf(obj) { if (!obj || !obj.userData) return null; if (obj.userData.actorMotion) return obj.userData.actorMotion; let D = null; if (obj.children && obj.children.length) { const look = (o, d) => { for (const c of o.children) { if (D) return; if (c.userData && c.userData.actorMotion) { D = c.userData.actorMotion; return; } if (d < 2 && c.children && c.children.length && !(c.userData && c.userData.made)) look(c, d + 1); } }; look(obj, 0); } return D; }
function pkKitAct(obj, kit, action, x) { const D = pkAmOf(obj); if (!D) return null; if (kit) D.kit = kit; return D.act(action, x); }
/** Reads one actor's sim state each frame and plays what changed: a blow begun (its attack timer reset), a spell (a slot's cooldown set),
    health lost (light or heavy), down, back up. o.attack, o.slot(k) name the kit actions; the rest are the kit's "hurt", "down", "revive". */
function pkActorSync(obj, kit, a, o = {}) {
  if (!obj || !a) return; const ud = obj.userData; const D = pkAmOf(obj); let S = ud.amSeen; if (!S) { S = {}; Object.defineProperty(ud, "amSeen", { value: S, enumerable: false, configurable: true }); } /* hidden: userData is copied as JSON by clone() */ const hp = +a.hp || 0, max = +(a.maxHp || a.hpMax || 100), alive = a.alive !== false;
  const cdA = o.cool ? +(a[o.cool] || 0) : +(a.atkCd || 0); const cds = Array.isArray(a.cd) ? a.cd.slice() : null;
  if (D && S.ok) { if (S.alive && !alive) D.act(o.down || "down", {}); else if (!S.alive && alive) D.act(o.revive || "revive", {});
    else if (alive) { let did = false; if (cds && S.cds) for (let k = 0; k < cds.length; k++) if (cds[k] > (S.cds[k] || 0) + 0.05) { const n = o.slot ? o.slot(k) : String(k); if (n) { D.act(n, {}); did = true; } break; }
      if (!did && cdA > S.cd + 0.05) { D.act(o.attack || "attack", {}); did = true; }
      if (!did && hp < S.hp - 0.5) { const n = (S.hp - hp) / max > 0.2 ? (o.heavy || "hurtHeavy") : (o.hurt || "hurtLight"); if (!D.act(n, {})) D.act(n === "hurtHeavy" ? "hurtHeavy" : "hurtLight", {}); } } }
  S.ok = true; S.alive = alive; S.hp = hp; S.cd = cdA; S.cds = cds; }
/* FEEL-A2: a crowd's members walk. A crowd is one instanced mesh, one matrix a member; the kit sets where each stands and which way it
   looks, and pkCrowdGait adds the step to that matrix before it is written: a bob with each stride, a sway side to side, a lean into its
   speed, a slow breath when it stands, a hover for one that flies. Its speed comes from where the kit put it last frame (rec keeps it), so
   nothing in the sims changes, and a jump of place (a respawn, a slot reused) starts it afresh. A few sums a member, no allocation. */
let PK_CG_E = null, PK_CG_Q = null;
function pkCrowdGait(rec, x, z, dt, size, V, Q, o) {
  if (!rec || !V || !Q) return rec; if (!PK_CG_E) { PK_CG_E = new THREE.Euler(); PK_CG_Q = new THREE.Quaternion(); } dt = Math.max(0, Math.min(0.1, +dt || 0)); const s = size > 0 ? size : 1, fly = !!(o && o.fly);
  if (rec.x == null || Math.hypot(x - rec.x, z - rec.z) > Math.max(3, 30 * dt)) { rec.x = x; rec.z = z; rec.sp = 0; if (rec.ph == null) rec.ph = (rec.seed || 0) * 1.7; }
  else if (dt > 0) { const sp = Math.hypot(x - rec.x, z - rec.z) / dt; rec.sp += (sp - rec.sp) * Math.min(1, dt * 8); rec.x = x; rec.z = z; }
  const g = Math.max(0, Math.min(1, rec.sp / (2.5 + 1.5 * s))); rec.g = g; rec.ph += dt * (2 + (rec.sp / Math.max(0.35, 0.55 * s)) * 1.6); const st = Math.sin(rec.ph);
  let pitch, roll; if (fly) { V.y += Math.sin(rec.ph * 0.45) * 0.16 * s; pitch = 0.18 * g; roll = Math.sin(rec.ph * 0.45 + 1) * 0.07; }
  else { V.y += Math.abs(st) * 0.1 * s * g + (g < 0.05 ? (Math.sin(rec.ph * 0.6) * 0.5 + 0.5) * 0.012 * s : 0); pitch = 0.11 * g; roll = st * 0.1 * g; }
  rec.dy = V.y; rec.pitch = pitch; rec.roll = roll; PK_CG_E.set(pitch, 0, roll); PK_CG_Q.setFromEuler(PK_CG_E); Q.multiply(PK_CG_Q); return rec; }
/* NEXT-A: a crowd member's legs step. The crowd stays one instanced mesh (no draw added): each member carries its stride phase and how
   fast it walks (aStep, written by pkCrowdLegs after the kit sets its matrix), and the material's vertex step swings the lower part of the
   body: the left half forward while the right half goes back, a foot lifting as it comes through. A standing member (gait 0) and a flyer do
   not step. A geometry shared by two crowds is copied first, and a made model's shared material is copied, so nothing else steps with it. */
const PK_CL = new WeakMap(), PK_CL_GEO = new WeakMap();
function pkCrowdLegsSetup(im) {
  let g = im.geometry, m = im.material; if (!g || !m || Array.isArray(m) || !g.attributes || !g.attributes.position) return null;
  const owner = PK_CL_GEO.get(g); if (owner && owner !== im) { g = g.clone(); im.geometry = g; } PK_CL_GEO.set(g, im);
  if (m.userData && m.userData.made && !m.userData.pkLegs) { m = m.clone(); im.material = m; }
  g.computeBoundingBox(); const bb = g.boundingBox, h = Math.max(1e-3, bb.max.y - bb.min.y), w = Math.max(1e-3, bb.max.x - bb.min.x);
  const cap = Math.max(1, im.instanceMatrix ? im.instanceMatrix.count : im.count || 1); let attr = g.getAttribute("aStep");
  if (!attr || attr.count < cap) { attr = new THREE.InstancedBufferAttribute(new Float32Array(cap * 2), 2); g.setAttribute("aStep", attr); }
  const u = { uLeg: { value: new THREE.Vector4(bb.min.y, bb.min.y + h * 0.42, h * 0.16, h * 0.07) }, uSideW: { value: w * 0.18 },
    uArm: { value: new THREE.Vector4(bb.min.y + h * 0.42, bb.min.y + h * 0.78, h * 0.1, w * 0.5) } }; /* NEXT-B: arms hang from the shoulder (78 percent) to the hip */
  if (!m.userData || !m.userData.pkLegs) { const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey ? m.customProgramCacheKey.bind(m) : () => "";
    m.onBeforeCompile = (sh, r) => { if (prev) prev.call(m, sh, r); Object.assign(sh.uniforms, m.userData.pkLegsU); sh.vertexShader = pkCrowdLegsVs(sh.vertexShader); };
    m.customProgramCacheKey = () => prevKey() + "|pkLegs"; m.userData = { ...(m.userData || {}), pkLegs: true }; m.needsUpdate = true; }
  Object.defineProperty(m.userData, "pkLegsU", { value: u, enumerable: false, configurable: true, writable: true });
  /* NEXT-B: the shadow steps too. The sun's shadow pass draws the crowd with a depth material; a copy carrying the same vertex step (and
     the same uniforms) makes the shadow's legs and arms move with the body. No draw is added: the shadow draw was already there. */
  let dm = im.customDepthMaterial; if (!dm || !dm.userData || dm.userData.pkLegsOf !== m) { dm = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    dm.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, m.userData.pkLegsU || u); sh.vertexShader = pkCrowdLegsVs(sh.vertexShader); }; dm.customProgramCacheKey = () => "pkLegsDepth";
    dm.userData = { pkLegsOf: m }; im.customDepthMaterial = dm; }
  const L = { g, m, attr, u, dm }; PK_CL.set(im, L); return L; }
function pkCrowdLegsVs(vs) {
  if (!vs || vs.indexOf("aStep") >= 0 || vs.indexOf("#include <begin_vertex>") < 0) return vs;
  return "attribute vec2 aStep;\nuniform vec4 uLeg;\nuniform float uSideW;\nuniform vec4 uArm;\n" + vs.replace("#include <begin_vertex>", "#include <begin_vertex>\n" +
    "{ float pkHf = clamp((uLeg.y - transformed.y) / max(1e-4, uLeg.y - uLeg.x), 0.0, 1.0); float pkSd = clamp(transformed.x / max(1e-4, uSideW), -1.0, 1.0);" +
    " float pkPh = aStep.x + (pkSd < 0.0 ? 3.14159265 : 0.0); float pkG = aStep.y * abs(pkSd) * pkHf;" +
    " float pkAy = transformed.y; float pkAx = abs(transformed.x) / max(1e-4, uArm.w);" +
    " float pkAw = aStep.y * smoothstep(0.55, 0.85, pkAx) * step(uArm.x, pkAy) * clamp((uArm.y - pkAy) / max(1e-4, uArm.y - uArm.x), 0.0, 1.0);" +
    " float pkAp = aStep.x + (transformed.x > 0.0 ? 3.14159265 : 0.0);" +
    " transformed.z += sin(pkPh) * uLeg.z * pkG; transformed.y += max(0.0, cos(pkPh)) * uLeg.w * pkG;" +
    " transformed.z += sin(pkAp) * uArm.z * pkAw; }"); }
function pkCrowdLegs(im, k, rec, o) {
  if (!im || !rec || typeof THREE === "undefined" || !THREE.InstancedBufferAttribute) return; let L = PK_CL.get(im);
  if (!L || L.g !== im.geometry || L.m !== im.material) { L = pkCrowdLegsSetup(im); if (!L) return; }
  if (k < 0 || k >= L.attr.count) return; const a = L.attr.array; a[k * 2] = rec.ph || 0; a[k * 2 + 1] = o && o.fly ? 0 : Math.max(0, Math.min(1, rec.g || 0)); L.attr.needsUpdate = true; }
try { Object.assign((globalThis.__pkTest ||= {}), { actorMotion: (q, m, o) => pkActorMotion(q, m, o), kitAct: pkKitAct, actorSync: pkActorSync, amOf: pkAmOf, crowdGait: pkCrowdGait, crowdLegs: pkCrowdLegs, crowdLegsVs: pkCrowdLegsVs }); } catch (e) {}
