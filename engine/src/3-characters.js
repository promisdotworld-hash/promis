/* C29: a converted CC0 body can arrive split into many skinned pieces that share one skeleton and a few materials (cc0:casual-male came as 96
   pieces with 6 materials, 96 draws for one stand-in). Pieces with the same parent, the same bones and bind pose, bind matrix, local transform and material are
   joined into one skinned mesh, so a body draws once per material. Pieces that differ in any of these are left alone. */
const pkMatSig = (m) => [m.type, m.name, m.color ? m.color.getHexString() : "", m.map ? m.map.uuid : "", m.normalMap ? m.normalMap.uuid : "", m.emissive ? m.emissive.getHexString() : "", m.opacity, !!m.transparent, m.side, !!m.vertexColors, m.roughness, m.metalness, m.onBeforeCompile ? String(m.onBeforeCompile).length : 0].join("~"); /* C29: the converted body cloned one material per piece, so pieces are matched by what the material draws, not by its object */
function pkMergeSkinned(root) { if (!root || typeof THREE === "undefined") return 0; const groups = new Map(); let joined = 0;
  root.updateMatrixWorld(true);
  root.traverse((o) => { if (!o.isSkinnedMesh || Array.isArray(o.material) || !o.skeleton || !o.geometry || o.morphTargetInfluences) return; const g = o.geometry; if (Object.keys(g.morphAttributes || {}).length) return;
    const key = [o.parent && o.parent.uuid, o.skeleton.bones.map((b) => b.uuid).join(","), o.skeleton.boneInverses.map((m) => m.elements.map((v) => v.toFixed(4)).join(",")).join(";"), pkMatSig(o.material), o.bindMatrix.elements.map((v) => v.toFixed(5)).join(","), o.matrix.elements.map((v) => v.toFixed(5)).join(","), Object.keys(g.attributes).sort().join("|"), !!g.index].join("#");
    (groups.get(key) || groups.set(key, []).get(key)).push(o); });
  for (const list of groups.values()) { if (list.length < 2) continue; const names = Object.keys(list[0].geometry.attributes), out = new THREE.BufferGeometry(); let ok = true;
    for (const n of names) { const a0 = list[0].geometry.attributes[n], sz = a0.itemSize; let len = 0, plain = true;
      for (const m of list) { const a = m.geometry.attributes[n]; if (!a || a.itemSize !== sz) { ok = false; break; } if (a.isInterleavedBufferAttribute || a.array.constructor !== a0.array.constructor || a.normalized !== a0.normalized) plain = false; len += a.count * sz; } if (!ok) break;
      /* packed bodies keep position and normal interleaved and quantized: those are read out as floats (getComponent undoes the normalising), the rest copied as they are */
      const arr = plain ? new a0.array.constructor(len) : new Float32Array(len); let off = 0;
      for (const m of list) { const a = m.geometry.attributes[n]; if (plain) { arr.set(a.array.subarray(0, a.count * sz), off); off += a.count * sz; } else for (let i = 0; i < a.count; i++) for (let c = 0; c < sz; c++) arr[off++] = a.getComponent(i, c); }
      out.setAttribute(n, new THREE.BufferAttribute(arr, sz, plain ? a0.normalized : false)); }
    if (!ok) continue;
    if (list[0].geometry.index) { let len = 0; for (const m of list) len += m.geometry.index.count; const idx = new Uint32Array(len); let off = 0, base = 0; for (const m of list) { const ia = m.geometry.index.array; for (let i = 0; i < ia.length; i++) idx[off + i] = ia[i] + base; off += ia.length; base += m.geometry.attributes.position.count; } out.setIndex(new THREE.BufferAttribute(idx, 1)); }
    out.computeBoundingBox(); out.computeBoundingSphere();
    const keep = list[0]; keep.geometry = out; for (let i = 1; i < list.length; i++) { const m = list[i]; if (m.parent) m.parent.remove(m); } joined += list.length - 1; }
  /* then a body whose pieces are plain colours (no textures, opaque, one material type) is drawn once: each piece's colour goes into its
     vertices and one material draws them all (casual-male: 6 pieces, 6 draws, became 1). */
  const bodies = new Map(); root.traverse((o) => { if (!o.isSkinnedMesh || Array.isArray(o.material) || !o.skeleton) return; const k = [o.parent && o.parent.uuid, o.skeleton.bones.map((b) => b.uuid).join(","), o.bindMatrix.elements.map((v) => v.toFixed(5)).join(","), o.matrix.elements.map((v) => v.toFixed(5)).join(",")].join("#"); (bodies.get(k) || bodies.set(k, []).get(k)).push(o); });
  for (const list of bodies.values()) { if (list.length < 2) continue; const m0 = list[0].material;
    const plainMat = (m) => m && m.type === m0.type && !m.map && !m.normalMap && !m.emissiveMap && !m.alphaMap && !m.transparent && !m.vertexColors && !Object.prototype.hasOwnProperty.call(m, "onBeforeCompile") && m.color; /* three gives every material a no-op onBeforeCompile; only one set on the material itself counts */
        if (!list.every((o) => plainMat(o.material) && !o.geometry.attributes.color && !!o.geometry.index === !!list[0].geometry.index && Object.keys(o.geometry.attributes).sort().join() === Object.keys(list[0].geometry.attributes).sort().join())) continue;
    const names = Object.keys(list[0].geometry.attributes), out = new THREE.BufferGeometry(); let ok = true, total = 0; for (const o of list) total += o.geometry.attributes.position.count;
    for (const n of names) { const sz = list[0].geometry.attributes[n].itemSize, A = list[0].geometry.attributes[n]; const plain = list.every((o) => !o.geometry.attributes[n].isInterleavedBufferAttribute && o.geometry.attributes[n].itemSize === sz && o.geometry.attributes[n].array.constructor === A.array.constructor && o.geometry.attributes[n].normalized === A.normalized);
      if (!list.every((o) => o.geometry.attributes[n].itemSize === sz)) { ok = false; break; }
      const arr = plain ? new A.array.constructor(total * sz) : new Float32Array(total * sz); let off = 0;
      for (const o of list) { const a = o.geometry.attributes[n]; if (plain) { arr.set(a.array.subarray(0, a.count * sz), off); off += a.count * sz; } else for (let i = 0; i < a.count; i++) for (let c = 0; c < sz; c++) arr[off++] = a.getComponent(i, c); }
      out.setAttribute(n, new THREE.BufferAttribute(arr, sz, plain ? A.normalized : false)); }
    if (!ok) continue;
    const col = new Float32Array(total * 3); let v = 0; for (const o of list) { const c = o.material.color, k = o.geometry.attributes.position.count; for (let i = 0; i < k; i++) { col[v++] = c.r; col[v++] = c.g; col[v++] = c.b; } } out.setAttribute("color", new THREE.BufferAttribute(col, 3));
    if (list[0].geometry.index) { let len = 0; for (const o of list) len += o.geometry.index.count; const idx = new Uint32Array(len); let off = 0, base = 0; for (const o of list) { const ia = o.geometry.index.array; for (let i = 0; i < o.geometry.index.count; i++) idx[off + i] = ia[i] + base; off += o.geometry.index.count; base += o.geometry.attributes.position.count; } out.setIndex(new THREE.BufferAttribute(idx, 1)); }
    out.computeBoundingBox(); out.computeBoundingSphere();
    const keep = list[0], mat = m0.clone(); mat.vertexColors = true; mat.color = new THREE.Color(1, 1, 1); mat.name = "body"; keep.geometry = out; keep.material = mat;
    for (let i = 1; i < list.length; i++) { const o = list[i]; if (o.parent) o.parent.remove(o); } joined += list.length - 1; }
  return joined; }
globalThis.pkMergeSkinned = pkMergeSkinned;

/* ---------- characters ----------
   Every character is one skinned mesh with a skeleton: smooth parts (spheres, capsules, cones) are bound to bones, so a creature
   is two draw calls (the body and its outline) however detailed it is. Shading is toon with an ink outline.
   Poses are blended smoothly toward targets every frame, so nothing snaps. */
const BOX = new THREE.BoxGeometry(1, 1, 1);
/* NO FIGURE EVER SLIDES. How fast a figure really crosses the ground is read from where it stood the frame before, whoever moves it
   (the hero, a monster, a villager, a rival online, a game's own code), and its legs are paced by that and nothing else. A figure that
   does not move does not walk; one that is carried across the ground walks at the pace it is carried. A jump of more than 4 m in one
   frame is a teleport, not a stride. */
const groundSpeed = (c, grp, dt, x) => { const p = grp.position; let v = 0; if (c._gx !== undefined && dt > 0) { const d = Math.hypot(p.x - c._gx, p.z - c._gz); v = d > 4 ? 0 : d / dt; } c._gx = p.x; c._gz = p.z; c._gs = (c._gs || 0) + (Math.min(v, 14) - (c._gs || 0)) * Math.min(1, dt * 12); return x && x.speed != null ? x.speed : c._gs; };
/** Radians of the stride cycle per metre for a figure h tall: a step grows from 0.4 of the height walking to 0.9 at a full sprint. */
const LEG_BIPED = 0.36, LEG_QUAD = 0.4; // leg length as a share of the figure's height, when the rig cannot be measured
/** The real length of a figure's leg, hip to foot, measured once on its own rig: a golem's long legs stride further than a goblin's. */
const legOf = (c, P, kind) => { if (c._leg) return c._leg; const hip = kind === "quad" ? P.qFL : P.legL, foot = kind === "quad" ? (P.qFL2 || P.qFL) : (P.footL || P.shinL); let L = 0;
  if (hip && foot && foot !== hip) { const a = new THREE.Vector3(), b = new THREE.Vector3(); hip.updateWorldMatrix(true, false); foot.updateWorldMatrix(true, false); hip.getWorldPosition(a); foot.getWorldPosition(b); const sc = c.group.scale.y || 1; L = (a.y - b.y) / sc; }
  return (c._leg = L > 0.05 * c.height && L < c.height ? L * (kind === "quad" ? 1.15 : 1) : c.height * (kind === "quad" ? LEG_QUAD : LEG_BIPED)); };
/* The ground speed each library gait covers at its own tempo (m/s, for a figure 1.8 m tall), and where one gait hands over to the next. */
const GAIT = { walk: 1.0, jog: 5.7, sprint: 8.5, toJog: 2.4, toSprint: 7.4 };
const strideRad = (h, v) => Math.PI / (Math.max(0.3, h) * Math.min(0.9, 0.4 + 0.07 * v));
const TOON = (() => { const t = new THREE.DataTexture(new Uint8Array([70, 150, 215, 255]), 4, 1, THREE.RedFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; })();
const glowPatch = (sh) => {
  sh.vertexShader = "attribute float glow;\nvarying float vGlow;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvGlow = glow;");
  sh.fragmentShader = "varying float vGlow;\n" + sh.fragmentShader.replace("#include <opaque_fragment>", "#include <opaque_fragment>\nfloat rim = pow(1.0 - max(dot(normalize(normal), normalize(vViewPosition)), 0.0), 3.0); gl_FragColor.rgb += vColor * rim * 0.5 + vec3(0.03); gl_FragColor.rgb = mix(gl_FragColor.rgb, vColor * 1.6, vGlow);");
};
const toonMat = () => { const m = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: TOON }); m.onBeforeCompile = glowPatch; m.customProgramCacheKey = () => "pg-toon"; return m; };
const outlineMat = (skinned) => { const m = new THREE.MeshBasicMaterial({ color: 0x0c0c12, side: THREE.BackSide }); m.onBeforeCompile = (sh) => { sh.vertexShader = skinned ? sh.vertexShader.replace("#include <skinning_vertex>", "#include <skinning_vertex>\ntransformed += normalize(objectNormal) * 0.013;") : sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\ntransformed += normalize(normal) * 0.012;"); }; m.customProgramCacheKey = () => (skinned ? "pg-ol-s" : "pg-ol"); return m; };
const OUTLINE_SKIN = outlineMat(true), OUTLINE_STATIC = outlineMat(false); let LOW_QUALITY = false; // phones skip the ink outline
const GEO = { sph: new THREE.SphereGeometry(1, 12, 8), lo: new THREE.SphereGeometry(1, 8, 6), cone: new THREE.ConeGeometry(1, 1, 10), box: new THREE.BoxGeometry(1, 1, 1), cyl: new THREE.CylinderGeometry(1, 1, 1, 14), oct: new THREE.OctahedronGeometry(1, 0) }, CAPS = new Map();
const capsule = (r, len) => { const k = r.toFixed(3) + ":" + len.toFixed(3); if (!CAPS.has(k)) CAPS.set(k, new THREE.CapsuleGeometry(r, Math.max(0.001, len), 3, 10)); return CAPS.get(k); };
const shade = (c, k) => c.clone().multiplyScalar(k);
const bright = (c) => c.r * 0.3 + c.g * 0.59 + c.b * 0.11 > 0.45;

/** Collects joints and parts, then merges them into one mesh: skinned (a character) or static (a weapon, a car). */
function Kit() {
  const J = [], P = [], names = {};
  const k = {
    j(parent, x, y, z, name) { J.push({ parent, p: [x, y, z] }); const i = J.length - 1; if (name) names[name] = i; return i; },
    part(j, geo, color, p, s, r, glow) { P.push({ j, geo, color, p, s: s || [1, 1, 1], r: r || [0, 0, 0], glow: glow ? 1 : 0 }); },
    sph(j, r, x, y, z, color, sx = 1, sy = 1, sz = 1, glow, rot) { k.part(j, r < 0.06 ? GEO.lo : GEO.sph, color, [x, y, z], [r * sx, r * sy, r * sz], rot, glow); },
    cap(j, r, len, x, y, z, color, rot, sz = 1) { k.part(j, capsule(r, len), color, [x, y, z], [1, 1, sz], rot); },
    box(j, w, h, d, x, y, z, color, rot, glow) { k.part(j, GEO.box, color, [x, y, z], [w, h, d], rot, glow); },
    cone(j, r, h, x, y, z, color, rot, glow) { k.part(j, GEO.cone, color, [x, y, z], [r, h, r], rot, glow); },
    cyl(j, r, h, x, y, z, color, rot, sz = 1) { k.part(j, GEO.cyl, color, [x, y, z], [r, h, r * sz], rot); },
    at(n) { return names[n]; },
    gem(j, r, x, y, z, color, rot) { k.part(j, GEO.oct, color, [x, y, z], [r, r * 1.4, r], rot, true); },
    merge(skinned) {
      const bones = J.map((q) => { const b = skinned ? new THREE.Bone() : new THREE.Object3D(); b.position.fromArray(q.p); return b; });
      J.forEach((q, i) => { if (q.parent >= 0) bones[q.parent].add(bones[i]); }); bones[0].updateMatrixWorld(true);
      let nv = 0, ni = 0; for (const p of P) { nv += p.geo.attributes.position.count; ni += p.geo.index ? p.geo.index.count : p.geo.attributes.position.count; }
      const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), cl = new Float32Array(nv * 3), gl = new Float32Array(nv), idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni), si = skinned ? new Uint16Array(nv * 4) : null, sw = skinned ? new Float32Array(nv * 4) : null;
      const m = new THREE.Matrix4(), nm = new THREE.Matrix3(), v = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), t = new THREE.Vector3(); let vo = 0, io = 0;
      for (const p of P) {
        m.compose(t.fromArray(p.p), q.setFromEuler(e.set(p.r[0], p.r[1], p.r[2])), s.fromArray(p.s)).premultiply(bones[p.j].matrixWorld); nm.getNormalMatrix(m);
        const A = p.geo.attributes.position, Nr = p.geo.attributes.normal, n = A.count;
        for (let i = 0; i < n; i++) { const o = (vo + i) * 3; v.fromBufferAttribute(A, i).applyMatrix4(m); pos[o] = v.x; pos[o + 1] = v.y; pos[o + 2] = v.z; v.fromBufferAttribute(Nr, i).applyMatrix3(nm).normalize(); nor[o] = v.x; nor[o + 1] = v.y; nor[o + 2] = v.z; cl[o] = p.color.r; cl[o + 1] = p.color.g; cl[o + 2] = p.color.b; gl[vo + i] = p.glow; if (si) { si[(vo + i) * 4] = p.j; sw[(vo + i) * 4] = 1; } }
        if (p.geo.index) { const ix = p.geo.index.array; for (let i = 0; i < ix.length; i++) idx[io++] = ix[i] + vo; } else for (let i = 0; i < n; i++) idx[io++] = vo + i;
        vo += n;
      }
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); g.setAttribute("color", new THREE.BufferAttribute(cl, 3)); g.setAttribute("glow", new THREE.BufferAttribute(gl, 1));
      if (si) { g.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute("skinWeight", new THREE.BufferAttribute(sw, 4)); }
      g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingSphere(); return { g, bones, names };
    },
    /** A static mesh with its outline, in one group. */
    solid() { const { g } = k.merge(false), grp = new THREE.Group(), body = new THREE.Mesh(g, toonMat()), ol = new THREE.Mesh(g, OUTLINE_STATIC); body.castShadow = true; grp.add(body, ol); grp.userData.mat = body.material; return grp; },
  };
  return k;
}

/** Is this bone the right hand itself? Read from the names rigs really use (Promis's own hand_r, the model maker's R_Hand, Mixamo's RightHand, hand.R):
    never a finger, and never the left hand's ring finger ("LeftHandRing1" holds the letters "HandR"), which once took the weapon. */
function chrIsRightHand(name) { const n = String(name || "").replace(/^mixamorig:?/i, ""); if (/thumb|index|middle|ring|pinky|little|finger|twist|roll|ik|pole|prop|weapon/i.test(n)) return false; if (/left|(^|[_.\-\s])l([_.\-\s]|$)|^l[A-Z]/.test(n) && !/right/i.test(n)) return false; return /^(right[_.\-\s]?hand|r[_.\-\s]?hand|hand[_.\-\s]?r(ight)?)(\d+)?$/i.test(n) || /(^|[_.\-\s])(right|r)[_.\-\s]?hand$/i.test(n) || /^(fist[_.\-\s]?r(ight)?|(right|r)[_.\-\s]?fist)$/i.test(n); } /* C29: CC0 library bodies name the hand a fist (FistR), so the stand-in held no weapon */
/** A weapon in the hand, pointing along +z from the grip. userData.tip marks the end, for swing trails and muzzle flashes. */
/** A model file as a prop: centred, scaled so its longest side along z is the given length, facing +z. */
function propModel(entry, length, yaw = 0, aim, aimKind) {
  const inner = entry.a.clone(entry.gltf.scene), wrap = new THREE.Group(); inner.rotation.y = yaw; wrap.add(inner);
  if (aim) { // a weapon: turn its longest side, the end farthest from the grip, to point along +z
    inner.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(inner), ext = [b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z], ax = ext.indexOf(Math.max(...ext)), lo = [b.min.x, b.min.y, b.min.z][ax], hi = [b.max.x, b.max.y, b.max.z][ax], neg = Math.abs(lo) > Math.abs(hi);
    if (ax === 0) inner.rotation.y += neg ? Math.PI / 2 : -Math.PI / 2; else if (ax === 1) inner.rotation.x += neg ? -Math.PI / 2 : Math.PI / 2; else if (neg) inner.rotation.y += Math.PI; }
  inner.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  inner.updateMatrixWorld(true); const box = new THREE.Box3().setFromObject(inner), size = new THREE.Vector3(), mid = new THREE.Vector3(); box.getSize(size); box.getCenter(mid);
  const k = length / Math.max(0.01, size.z); inner.scale.multiplyScalar(k); inner.position.set(-mid.x * k, -box.min.y * k, -mid.z * k);
  if (aim === "grip") { /* a blade or a club: find where it is held, turn that end back to the hand and put the hand on it */
    wrap.updateMatrixWorld(true); const g = gripOf(inner, aimKind), pv = new THREE.Group(); wrap.remove(inner); pv.add(inner); wrap.add(pv); inner.position.x -= g.x; inner.position.y -= g.y; inner.position.z -= g.z; pv.rotation.set(0, g.flip ? Math.PI : 0, g.wideX ? Math.PI / 2 : 0); return { group: wrap, inner, size: size.multiplyScalar(k), reach: g.reach }; }
  return { group: wrap, inner, size: size.multiplyScalar(k) };
}
/**
 * Where a hand-held thing is held, from its shape along its length (z): its width is measured in slices. A sword or a knife has a
 * guard, the widest slice away from the ends: it is held on the shorter side of it, halfway between guard and pommel. An axe, a
 * hammer, a mace or a staff with a head is held at the far end from the head. Returns the grip (x, y, z), whether the thing must
 * be turned round so that the held end is at -z, and how far it reaches past the hand.
 */
function gripOf(obj, kind) {
  const N = 28, wid = new Float32Array(N), cx = new Float32Array(N), cy = new Float32Array(N), cnt = new Float32Array(N), x0 = new Float32Array(N).fill(1e9), x1 = new Float32Array(N).fill(-1e9), y0 = new Float32Array(N).fill(1e9), y1 = new Float32Array(N).fill(-1e9), v = new THREE.Vector3(), pts = []; let z0 = 1e9, z1 = -1e9;
  obj.traverse((o) => { if (!o.isMesh) return; const p = o.geometry.attributes.position, step = Math.max(1, Math.floor(p.count / 6000)); for (let i = 0; i < p.count; i += step) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); pts.push(v.x, v.y, v.z); z0 = Math.min(z0, v.z); z1 = Math.max(z1, v.z); } });
  const L = Math.max(1e-4, z1 - z0); for (let i = 0; i < pts.length; i += 3) { const b = Math.min(N - 1, Math.floor(((pts[i + 2] - z0) / L) * N)); x0[b] = Math.min(x0[b], pts[i]); x1[b] = Math.max(x1[b], pts[i]); y0[b] = Math.min(y0[b], pts[i + 1]); y1[b] = Math.max(y1[b], pts[i + 1]); cx[b] += pts[i]; cy[b] += pts[i + 1]; cnt[b]++; }
  for (let b = 0; b < N; b++) wid[b] = cnt[b] ? Math.max(x1[b] - x0[b], y1[b] - y0[b]) : 0;
  let g = 1; for (let b = 1; b < N - 1; b++) if (wid[b] > wid[g]) g = b;
  const mean = (a, b) => { let s = 0, n = 0; for (let i = a; i < b; i++) if (cnt[i]) { s += wid[i]; n++; } return n ? s / n : 0; }, q = Math.floor(N * 0.25); let gb, flip;
  const bladed = !kind || kind === "sword" || kind === "dagger"; /* only a blade has a guard; an axe, a hammer, a mace, a spear or a staff has its weight at one end and is held at the other */
  /* fixer 5: a guard is the widest slice standing well out from the rest, wherever it is (a made sword's guard often sits within the last tenth, where the old 8 to 92 percent window missed it and the sword was then held by its blade, pointing back). With no guard, a blade is flat and a grip is round: the rounder end is held. */
  const nz = []; for (let b = 0; b < N; b++) if (cnt[b]) nz.push(wid[b]); nz.sort((p, q) => p - q); const med = nz.length ? nz[Math.floor(nz.length / 2)] : 0, guarded = bladed && med > 0 && wid[g] > med * 1.35;
  const rnd = (a, b) => { let s = 0, n = 0; for (let i = a; i < b; i++) if (cnt[i]) { const w0 = x1[i] - x0[i], h0 = y1[i] - y0[i], mx = Math.max(w0, h0); if (mx > 0) { s += Math.min(w0, h0) / mx; n++; } } return n ? s / n : 0; }, rLo = rnd(0, q), rHi = rnd(N - q, N);
  if (guarded && !(Math.abs(rLo - rHi) > 0.2 && (rHi > rLo) !== (g >= N / 2))) { flip = g >= N / 2; gb = flip ? Math.min(N - 1, Math.floor((g + N) / 2)) : Math.floor(g / 2); } /* the handle is the short part beyond the guard */
  else if (bladed && Math.abs(rLo - rHi) > 0.12) { flip = rHi > rLo; gb = flip ? N - 1 - Math.floor(N * 0.1) : Math.floor(N * 0.1); }
  else if (!bladed) { const hi = mean(Math.floor(N * 0.6), N), lo = mean(0, Math.floor(N * 0.4)); flip = lo > hi; gb = flip ? N - 1 - Math.floor(N * 0.1) : Math.floor(N * 0.1); }
  else { flip = mean(0, q) > mean(N - q, N); gb = flip ? N - 1 - Math.floor(N * 0.12) : Math.floor(N * 0.12); } /* a head at one end: it is held at the other */
  let hb = 0; for (let b = 0; b < N; b++) if (wid[b] > wid[hb]) hb = b; const wideX = !bladed && cnt[hb] && x1[hb] - x0[hb] > (y1[hb] - y0[hb]) * 1.3; /* a head lying flat would be seen edge-on from the side: it is stood upright */
  const z = z0 + ((gb + 0.5) / N) * L; return { x: cnt[gb] ? cx[gb] / cnt[gb] : 0, y: cnt[gb] ? cy[gb] / cnt[gb] : 0, z, flip, wideX, reach: flip ? z - z0 : z1 - z };
}
const GUN_LEN = { pistol: 0.32, smg: 0.5, rifle: 0.85, shotgun: 0.85, sniper: 1.05 };
/* A game's own generated figure already carries what it was made holding: it is never handed one of the engine's drawn weapons on top.
   It holds a weapon only when that weapon is a generated model of its own as well, so a figure is never half generated, half drawn. */
const OWN_FIG = /(^|\/)assets\/3d\/|\/api\/models\//;
function weaponModel(def) {
  const ready = def.model && MODELS.get(def.model.url);
  if (ready && ready.gltf) { try { const len = def.model.height || GUN_LEN[def.kind] || (def.kind === "sword" ? 1 : def.kind === "dagger" ? 0.45 : def.kind === "spear" || def.kind === "staff" ? 1.7 : 0.9), held = WEAPON_KINDS[def.kind] !== "gun" && def.kind !== "bow", p = propModel(ready, len, def.model.yaw || 0, held ? "grip" : true, def.kind), g = new THREE.Group(), t = new THREE.Object3D(); if (held) { const h = new THREE.Group(); h.rotation.set(0.32, -0.38, 0); /* a blade is carried pointing ahead, a little down and out from the body, so it swings clear of the legs */ p.group.position.set(0, -0.02, 0.06); t.position.set(0, 0, 0.06 + p.reach); h.add(p.group, t); g.add(h); g.userData.tip = t; g.userData.held = h; return g; } else { p.group.position.set(0, -p.size.y * 0.35, len * 0.35); t.position.set(0, p.size.y * 0.25, len * 0.85); } g.add(p.group); g.add(t); g.userData.tip = t; return g; } catch (e) { console.warn("[promis-game] weapon model", e); } }
  const K = Kit(), j = K.j(-1, 0, 0, 0), wood = col("#6b4a2b"), steel = col("#c9d0da"), dark = col("#2a2d33"), c = def.color, k = def.kind; let tip = 0.5;
  if (k === "sword" || k === "dagger") { const L = k === "sword" ? 0.82 : 0.36; K.cap(j, 0.028, 0.16, 0, 0, 0.0, wood, [Math.PI / 2, 0, 0]); K.sph(j, 0.04, 0, 0, -0.11, shade(c, 0.6)); K.box(j, 0.26, 0.05, 0.05, 0, 0, 0.11, shade(c, 0.65)); K.box(j, 0.075, 0.018, L, 0, 0, 0.14 + L / 2, c); K.part(j, GEO.cone, c, [0, 0, 0.14 + L + 0.05], [0.038, 0.1, 0.009], [Math.PI / 2, 0, 0]); tip = 0.14 + L + 0.08; }
  else if (k === "axe") { /* a haft with a broad steel head at the far end: it has to read as an axe from any side, never as a bare stick */
    K.cap(j, 0.03, 0.78, 0, 0, 0.27, wood, [Math.PI / 2, 0, 0]); K.cyl(j, 0.037, 0.13, 0, 0, 0.0, shade(c, 0.75), [Math.PI / 2, 0, 0]); K.sph(j, 0.042, 0, 0, -0.13, shade(c, 0.6));
    K.box(j, 0.075, 0.11, 0.13, 0, 0, 0.6, dark); K.box(j, 0.05, 0.3, 0.17, 0, 0.15, 0.6, steel); K.box(j, 0.035, 0.36, 0.06, 0, 0.16, 0.69, shade(steel, 1.12)); K.box(j, 0.06, 0.08, 0.08, 0, -0.08, 0.6, dark); tip = 0.72; }
  else if (k === "hammer") { K.cap(j, 0.028, 0.9, 0, 0, 0.3, wood, [Math.PI / 2, 0, 0]); K.cyl(j, 0.12, 0.34, 0, 0, 0.82, c, [0, 0, Math.PI / 2]); tip = 0.85; }
  else if (k === "spear") { K.cap(j, 0.024, 1.7, 0, 0, 0.5, wood, [Math.PI / 2, 0, 0]); K.part(j, GEO.cone, c, [0, 0, 1.5], [0.05, 0.3, 0.02], [Math.PI / 2, 0, 0]); tip = 1.62; }
  else if (k === "bow") { for (let i = -2; i <= 2; i++) K.cap(j, 0.022, 0.2, 0, i * 0.2, 0.12 - Math.abs(i) * Math.abs(i) * 0.03, wood, [-i * 0.22, 0, 0]); K.box(j, 0.008, 0.98, 0.008, 0, 0, -0.02, col("#eeeeee")); tip = 0.2; }
  else if (k === "staff") { K.cap(j, 0.028, 1.5, 0, 0.35, 0.02, wood, [0, 0, 0]); K.cone(j, 0.03, 0.18, 0.05, 1.15, 0.02, wood, [0, 0, -0.5]); K.cone(j, 0.03, 0.18, -0.05, 1.15, 0.02, wood, [0, 0, 0.5]); K.gem(j, 0.09, 0, 1.24, 0.02, c); tip = 1.25; }
  else if (k === "wand") { K.cap(j, 0.02, 0.38, 0, 0, 0.2, wood, [Math.PI / 2, 0, 0]); K.gem(j, 0.045, 0, 0, 0.44, c, [Math.PI / 2, 0, 0]); tip = 0.46; }
  else if (WEAPON_KINDS[k] === "gun") { const L = { pistol: 0.24, smg: 0.4, rifle: 0.7, shotgun: 0.66, sniper: 0.92 }[k];
    K.box(j, 0.06, 0.09, L, 0, 0.04, 0.06 + L / 2, c); K.cyl(j, 0.022, L * 0.55, 0, 0.055, 0.06 + L + L * 0.22, dark, [Math.PI / 2, 0, 0]); K.box(j, 0.05, 0.15, 0.07, 0, -0.06, 0.05, dark, [0.25, 0, 0]);
    if (k !== "pistol") { K.box(j, 0.045, 0.17, 0.07, 0, -0.07, 0.1 + L * 0.42, dark, [0.15, 0, 0]); K.box(j, 0.05, 0.09, 0.26, 0, 0.02, -0.12, k === "shotgun" || k === "sniper" ? wood : dark); }
    if (k === "sniper" || k === "rifle") K.cyl(j, 0.03, 0.22, 0, 0.13, 0.3, dark, [Math.PI / 2, 0, 0]); if (k === "shotgun") K.cyl(j, 0.03, 0.3, 0, 0.0, 0.5, wood, [Math.PI / 2, 0, 0]); tip = 0.06 + L * 1.55; }
  else { K.sph(j, 0.05, 0, 0, 0, col("#888888")); tip = 0.05; }
  const g = K.solid(), t = new THREE.Object3D(); t.position.set(0, WEAPON_KINDS[k] === "gun" ? 0.055 : k === "staff" ? 1.24 : 0, k === "staff" ? 0.02 : tip); g.add(t); g.userData.tip = t;
  if (WEAPON_KINDS[k] !== "gun" && k !== "bow" && k !== "fists") { /* a held weapon sits in a grip group, as a model weapon does: a figure with its own rig lines it up with the forearm, so it never points back past the elbow */
    const o = new THREE.Group(), h = new THREE.Group(); h.add(g); o.add(h); o.userData.tip = t; o.userData.held = h; if (k === "staff") o.userData.upright = g; return o; }
  return g;
}
/** The weapon as the player sees it in first person, held in two real hands: rounded palms, every finger curled around the grip, a
    thumb along the frame, wrists in cuffs and sleeves in the hero's colours running back out of view. Where the hands go is read
    from the weapon itself (its grip is the low part at the back, a long gun is steadied under the barrel), so a game's own gun
    model is held where it is meant to be held. */
const VM_GEO = { palm: new THREE.SphereGeometry(1, 24, 16), seg: new THREE.CapsuleGeometry(1, 1, 6, 14), tube: new THREE.CylinderGeometry(1, 1, 1, 20, 1, true), cap: new THREE.SphereGeometry(1, 20, 12) };
function viewModel(def, colors) {
  const outer = new THREE.Group(), g = new THREE.Group(), w = weaponModel(def), kind = def.kind, cls = WEAPON_KINDS[kind], gun = cls === "gun"; outer.add(g);
  const tone = (v, d) => (v && v.isColor ? v.clone() : col(v, d)), skin = new THREE.MeshStandardMaterial({ color: tone(colors.skin, "#e8b48f"), roughness: 0.58, metalness: 0 }), sleeveC = tone(colors.body, "#3d5fa8"), sleeve = new THREE.MeshStandardMaterial({ color: sleeveC, roughness: 0.88, metalness: 0 }), cuff = new THREE.MeshStandardMaterial({ color: shade(sleeveC, 0.62), roughness: 0.8, metalness: 0 });
  const R = -1; /* the holder is turned to face the lens, so the hero's right is the weapon's -x */
  const add = (geo, mat, p, s, r) => { const m = new THREE.Mesh(geo, mat); m.position.set(p[0], p[1], p[2]); m.scale.set(s[0], s[1], s[2]); if (r) m.rotation.set(r[0], r[1], r[2]); g.add(m); return m; };
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  /* a rounded limb from a to b, r0 thick at a and r1 at b, ending in rounded caps */
  const limb = (a, b, r0, r1, mat) => { const d = b.clone().sub(a), L = d.length(), m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, L, 20, 1, false), mat); m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(V3(0, 1, 0), d.normalize()); g.add(m); add(VM_GEO.cap, mat, [a.x, a.y, a.z], [r0, r0, r0]); return m; };
  /* a finger: three joints bending round an axis (y for an upright grip, z for a barrel), from the knuckle on the palm's side round
     the front, thick at the knuckle and thinner to a rounded tip, so the hand reads as fingers and never as rings */
  const curl = (c, axis, rad, th, from, arc, mirror) => { const pts = []; for (let i = 0; i <= 3; i++) { const t = from + (arc * i) / 3, cx = Math.cos(t) * rad * (mirror ? -1 : 1), cy = Math.sin(t) * rad; pts.push(axis === "y" ? V3(c.x + cx, c.y - i * 0.002, c.z + cy) : V3(c.x + cx, c.y + cy, c.z)); }
    for (let i = 0; i < 3; i++) limb(pts[i], pts[i + 1], th * (1 - i * 0.08), th * (1 - (i + 1) * 0.08), skin); add(VM_GEO.cap, skin, [pts[3].x, pts[3].y, pts[3].z], [th * 0.78, th * 0.78, th * 0.78]); };
  const arm = (wrist, elbow, r) => { limb(wrist, elbow, r * 1.02, r * 1.55, sleeve); const d = elbow.clone().sub(wrist).normalize(), c = new THREE.Mesh(new THREE.TorusGeometry(r * 1.08, r * 0.28, 8, 24), cuff); c.position.copy(wrist).addScaledVector(d, r * 0.6); c.quaternion.setFromUnitVectors(V3(0, 0, 1), d); g.add(c); };
  /* where the weapon is held, read from its own shape: the grip is the lowest part behind the middle, the barrel the top front */
  w.updateMatrixWorld(true); const box = new THREE.Box3().setFromObject(w), lo = [], P = new THREE.Vector3(); let n = 0;
  w.traverse((o) => { if (!o.isMesh || !o.geometry.attributes.position) return; const pa = o.geometry.attributes.position, step = Math.max(1, Math.floor(pa.count / 1500)); for (let i = 0; i < pa.count; i += step) { P.fromBufferAttribute(pa, i).applyMatrix4(o.matrixWorld); n++; if (P.y < box.min.y + (box.max.y - box.min.y) * 0.4) lo.push(P.clone()); } });
  const Lz = box.max.z - box.min.z, H = box.max.y - box.min.y, at = (f) => box.min.z + Lz * f, near = (z, d) => lo.filter((q) => Math.abs(q.z - z) < d);
  /* the grip: the part hanging lowest in the rear half (a third of the way along a long gun, under the slide of a handgun) */
  let gz = at(kind === "pistol" ? 0.3 : 0.32), best = Infinity; for (const f of [0.18, 0.24, 0.3, 0.36, 0.42, 0.48]) { const q = near(at(f), Lz * 0.05); if (q.length) { const m = Math.min(...q.map((v) => v.y)); if (m < best - H * 0.04) { best = m; gz = at(f); } } }
  const gx = (box.min.x + box.max.x) / 2, gy = box.min.y + H * (gun ? 0.42 : 0.5);
  if (gun) {
    const G = V3(gx, gy, gz), gr = 0.026; /* the grip, and the hand around it */
    add(VM_GEO.palm, skin, [G.x + R * 0.03, G.y - 0.012, G.z - 0.02], [0.022, 0.05, 0.044], [0.25, 0, 0]);
    for (let i = 0; i < 4; i++) curl(V3(G.x, G.y + 0.016 - i * 0.02, G.z + 0.004 * i), "y", gr + 0.01, 0.0105 - i * 0.0007, 0, Math.PI * 0.72, R < 0);
    limb(V3(G.x - R * 0.024, G.y + 0.03, G.z - 0.03), V3(G.x - R * 0.026, G.y + 0.04, G.z + 0.05), 0.0115, 0.0095, skin); /* the thumb along the far side of the frame */
    const wristR = V3(G.x + R * 0.03, G.y - 0.035, G.z - 0.075); arm(wristR, wristR.clone().add(V3(R * 0.12, -0.3, -0.42)), 0.038);
    if (kind === "pistol") { /* the other hand cups the first from below and in front */
      add(VM_GEO.palm, skin, [G.x - R * 0.03, G.y - 0.045, G.z + 0.005], [0.022, 0.044, 0.05], [0.4, 0, -0.5 * R]);
      for (let i = 0; i < 4; i++) curl(V3(G.x - R * 0.004, G.y - 0.012 - i * 0.02, G.z + 0.01), "y", gr + 0.03, 0.0098, Math.PI * 0.2, Math.PI * 0.55, R > 0);
      const wristL = V3(G.x - R * 0.045, G.y - 0.07, G.z - 0.05); arm(wristL, wristL.clone().add(V3(-R * 0.22, -0.3, -0.36)), 0.037); }
    else { /* a long gun is steadied with the other hand under the barrel, well forward */
      const fz = Math.max(gz + 0.18, Math.min(at(0.68), gz + 0.5)), F = V3(gx, box.min.y + H * 0.55, fz); let under = box.min.y + H * 0.45; for (const q of lo) if (Math.abs(q.z - fz) < 0.05) under = Math.min(under, q.y);
      const B = V3(gx, under + 0.005, fz); add(VM_GEO.palm, skin, [B.x - R * 0.01, B.y - 0.018, B.z], [0.03, 0.02, 0.05], [0, 0, 0.2 * R]);
      for (let i = 0; i < 4; i++) curl(V3(B.x, B.y + 0.028, B.z - 0.03 + i * 0.021), "z", 0.034, 0.0098, -Math.PI * 0.5, Math.PI * 0.62, R > 0);
      limb(V3(B.x + R * 0.02, B.y + 0.01, B.z - 0.03), V3(B.x + R * 0.03, B.y + 0.03, B.z + 0.05), 0.011, 0.0095, skin);
      const wristL = V3(B.x - R * 0.035, B.y - 0.03, B.z - 0.06); arm(wristL, wristL.clone().add(V3(-R * 0.16, -0.34, -0.36)), 0.037); }
  } else if (kind === "fists" || !kind) { /* two fists up, ready */
    for (const side of [1, -1]) { const F = V3(side * R * 0.11, -0.02, 0.12); add(VM_GEO.palm, skin, [F.x, F.y, F.z], [0.035, 0.03, 0.045]); for (let i = 0; i < 4; i++) add(VM_GEO.seg, skin, [F.x - side * R * (0.024 - i * 0.016), F.y + 0.012, F.z + 0.04], [0.011, 0.012, 0.011], [Math.PI / 2, 0, 0]); const wr = V3(F.x + side * R * 0.01, F.y - 0.02, F.z - 0.05); arm(wr, wr.clone().add(V3(side * R * 0.08, -0.26, -0.32)), 0.031); }
  } else { /* a blade, a haft, a staff, a wand or a bow: the hand closes round the handle at the grip */
    const vertical = kind === "staff" || kind === "bow", G = V3(gx, vertical ? 0.05 : 0, vertical ? 0.02 : 0.0);
    add(VM_GEO.palm, skin, [G.x + R * 0.03, G.y - 0.012, G.z], [0.022, 0.045, 0.048], vertical ? [0.2, 0, 0] : [0, 0, 0]);
    for (let i = 0; i < 4; i++) curl(vertical ? V3(G.x, G.y + 0.03 - i * 0.021, G.z) : V3(G.x, G.y, G.z - 0.03 + i * 0.021), vertical ? "y" : "z", 0.036, 0.0105, vertical ? 0 : -Math.PI * 0.5, Math.PI * 0.72, R < 0);
    const wr = V3(G.x + R * 0.03, G.y - 0.04, G.z - 0.06); arm(wr, wr.clone().add(V3(R * 0.1, -0.25, -0.34)), 0.031); }
  g.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
  g.add(w); if (kind === "pistol") { g.rotation.x = -0.14; g.position.y = -0.015; } /* a handgun is held level, not tipped up */ outer.userData.tip = w.userData.tip; return outer;
}
/* A vehicle model made in one piece has its wheels fused into the body, so they could never turn. They are found from the shape
   itself (the outermost discs low on each side, touching the ground, front and back) and cut out into wheels of their own, each
   turning about its own axle and the front ones steering. A model whose wheels cannot be told apart is left as it is. */
function cutWheels(wrap) {
  wrap.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(wrap.matrixWorld).invert(), meshes = []; wrap.traverse((o) => { if (o.isMesh && !o.isSkinnedMesh && o.geometry && o.geometry.attributes.position) meshes.push(o); });
  if (!meshes.length) return []; const V = new THREE.Vector3(), all = [];
  for (const m of meshes) { const M = new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld), pos = m.geometry.attributes.position, w = new Float32Array(pos.count * 3); for (let i = 0; i < pos.count; i++) { V.fromBufferAttribute(pos, i).applyMatrix4(M); w[i * 3] = V.x; w[i * 3 + 1] = V.y; w[i * 3 + 2] = V.z; } all.push({ m, M, w }); }
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const a of all) for (let i = 0; i < a.w.length; i += 3) { const x = a.w[i], y = a.w[i + 1], z = a.w[i + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; }
  const H = y1 - y0, mx = (x0 + x1) / 2, half = (x1 - x0) / 2, L = z1 - z0; if (H <= 0 || half <= 0 || L <= 0) return [];
  const found = [];
  for (const side of [1, -1]) { let xo = 0; for (const a of all) for (let i = 0; i < a.w.length; i += 3) if (a.w[i + 1] < y0 + 0.6 * H) xo = Math.max(xo, (a.w[i] - mx) * side);
    if (xo < half * 0.5) continue; const band = []; for (const a of all) for (let i = 0; i < a.w.length; i += 3) if (a.w[i + 1] < y0 + 0.6 * H && (a.w[i] - mx) * side > xo - half * 0.08) band.push([a.w[i + 1], a.w[i + 2]]);
    if (band.length < 24) continue; band.sort((p, q) => p[1] - q[1]); let gap = 0, at = 0; for (let i = 1; i < band.length; i++) if (band[i][1] - band[i - 1][1] > gap) { gap = band[i][1] - band[i - 1][1]; at = i; }
    const groups = gap > L * 0.08 ? [band.slice(0, at), band.slice(at)] : [band];
    for (const g of groups) { if (g.length < 12) continue; let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity; for (const [y, z] of g) { if (y < a0) a0 = y; if (y > a1) a1 = y; if (z < b0) b0 = z; if (z > b1) b1 = z; }
      const ye = a1 - a0, ze = b1 - b0, r = Math.max(ye, ze) / 2; if (r < H * 0.06 || ye / ze < 0.6 || ye / ze > 1.6 || a0 > y0 + 0.12 * H || ze > L * 0.45) continue;
      found.push({ side, xo, r, cy: a0 + r, cz: (b0 + b1) / 2 }); } }
  if (found.length < 2) return [];
  const wheels = [];
  for (const f of found) { const inner = f.xo - Math.min(f.r * 0.75, half * 0.45), take = (x, y, z) => (x - mx) * f.side > inner && Math.hypot(y - f.cy, z - f.cz) < f.r * 1.04;
    const hub = new THREE.Group(); hub.position.set(mx + f.side * f.xo - f.side * f.r * 0.3, f.cy, f.cz); hub.rotation.order = "YXZ"; hub.userData.r = f.r; hub.name = "wheel";
    for (const a of all) { const geo = a.m.geometry, idx = geo.index, n = idx ? idx.count : geo.attributes.position.count, keep = [], cut = [];
      for (let t = 0; t < n; t += 3) { const i0 = idx ? idx.getX(t) : t, i1 = idx ? idx.getX(t + 1) : t + 1, i2 = idx ? idx.getX(t + 2) : t + 2, w = a.w;
        const inW = take(w[i0 * 3], w[i0 * 3 + 1], w[i0 * 3 + 2]) && take(w[i1 * 3], w[i1 * 3 + 1], w[i1 * 3 + 2]) && take(w[i2 * 3], w[i2 * 3 + 1], w[i2 * 3 + 2]); (inW ? cut : keep).push(i0, i1, i2); }
      if (!cut.length) continue;
      const body = geo.clone(); body.setIndex(keep); a.m.geometry = body; /* the body keeps everything but this wheel */
      const wg = geo.clone(); wg.setIndex(cut); const part = wg.toNonIndexed(); const T = new THREE.Matrix4().makeTranslation(-hub.position.x, -hub.position.y, -hub.position.z).multiply(a.M); part.applyMatrix4(T);
      const wm = new THREE.Mesh(part, a.m.material); wm.castShadow = true; hub.add(wm); }
    if (hub.children.length) { wrap.add(hub); wheels.push(hub); } }
  wheels.sort((a, b) => b.position.z - a.position.z); return wheels;
}
/** A car: a body with a cabin and lights, and four wheels that turn, facing +z. */
function makeCar(color, model, kind) {
  const ready = model && MODELS.get(model.url);
  if (kind && VEHICLE_KINDS.includes(kind) && !(ready && ready.gltf)) return vehicleKind(kind, color); /* a kind asked for and no model of the game's own: built here */
  if (ready && ready.gltf) { try { let yaw = model.yaw || 0; if (!model.yawSet) { const b = new THREE.Box3().setFromObject(ready.gltf.scene); if (b.max.x - b.min.x > (b.max.z - b.min.z) * 1.12) yaw = Math.PI / 2; } /* a vehicle drives along its length: one drawn side-on is turned to face the road */ const p = propModel(ready, model.height || 4.3, yaw), wheels = []; p.inner.traverse((o) => { if (/wheel/i.test(o.name) && !wheels.some((w) => w === o.parent)) wheels.push(o); }); wheels.sort((a, b) => b.position.z - a.position.z); if (!wheels.length) { try { wheels.push(...cutWheels(p.group)); } catch (e) { /* the model stays whole */ } } for (const w of wheels) w.rotation.order = "YXZ"; return { group: p.group, wheels, model: true }; } catch (e) { console.warn("[promis-game] vehicle model", e); } }
  const K = Kit(), j = K.j(-1, 0, 0, 0), dark = col("#16181c"), glass = col("#27323f");
  K.box(j, 1.9, 0.5, 4.2, 0, 0.62, 0, color); K.cap(j, 0.25, 1.4, 0, 0.62, 2.0, color, [0, 0, Math.PI / 2], 0.55); K.cap(j, 0.25, 1.4, 0, 0.62, -2.0, color, [0, 0, Math.PI / 2], 0.55);
  K.box(j, 1.66, 0.48, 2.1, 0, 1.1, -0.25, glass); K.box(j, 1.7, 0.07, 2.16, 0, 1.36, -0.25, color); K.box(j, 1.94, 0.15, 4.3, 0, 0.36, 0, dark);
  K.box(j, 0.4, 0.13, 0.05, 0.6, 0.68, 2.2, col("#fff3c4"), null, true); K.box(j, 0.4, 0.13, 0.05, -0.6, 0.68, 2.2, col("#fff3c4"), null, true); K.box(j, 0.4, 0.11, 0.05, 0.6, 0.68, -2.2, col("#ff3b3b"), null, true); K.box(j, 0.4, 0.11, 0.05, -0.6, 0.68, -2.2, col("#ff3b3b"), null, true);
  const g = K.solid(), wheels = [], wg = new THREE.CylinderGeometry(0.34, 0.34, 0.26, 16), wm = new THREE.MeshToonMaterial({ color: dark, gradientMap: TOON });
  for (const [x, z] of [[0.92, 1.4], [-0.92, 1.4], [0.92, -1.4], [-0.92, -1.4]]) { const w = new THREE.Mesh(wg, wm); w.rotation.z = Math.PI / 2; const hub = new THREE.Group(); hub.position.set(x, 0.34, z); hub.add(w); g.add(hub); wheels.push(hub); }
  return { group: g, wheels };
}

/** A creature: one skinned mesh facing +z with named bones, and one animate() for walking, running, jumping, attacking, aiming, casting, being hit and dying. */
/* Where the library lives (set by the game), and the stand-in a person with a model of its own wears while that model cannot be had:
   a finished library outfit in the person's own colours, never the engine's drawn figure. */
let LIB_BASE = "https://promis.world/library/";
const PERSON = new Set(["humanoid", "brute"]);
function standIn(def) {
  if (!def.model || !PERSON.has(def.shape || "humanoid") || /\/games\/nextlevel\//.test(def.model.url)) return null;
  /* while a person's own model cannot be had, they wear a plain CC0 person (FIX-STUCK; Kaito read as a known anime hero):
     never an elf, never a library outfit */
  if (!def.model.standIn) def.model.standIn = { url: LIB_BASE.replace(/\/library\/$/, "/games/nextlevel/") + "kaito.glb", /* a figure whose own model is not here yet is one of Promis's own heroes, never a plain grey person */ /* FIX-STUCK, FIX-STANDIN: a plain CC0 person (CC0), not Kaito */ anims: [], height: def.model.height || 1.8, yaw: 0, yawSet: false, weapons: true, tint: null, skin: null, hide: [], clips: {}, hair: null };
  return def.model.standIn;
}
/** A creature can be drawn now: its own model is in, or it failed and its stand-in is in. */
function modelReady(def) { if (!def || !def.model) return true; const e = MODELS.get(def.model.url); if (e && e.gltf) return true; if (!e || !e.failed) return false; const f = standIn(def); if (!f) return true; const fe = MODELS.get(f.url); return !!(fe && (fe.gltf || fe.failed)); }
/* Every creature made is listed here for effects that follow all bodies (the soft contact shadow under each one). */
const BODIES = new Set();
function makeCreature(def) { const c = makeCreature0(def); BODIES.add(c); return c; }
function makeCreature0(def) {
  if (def.model) { const ready = MODELS.get(def.model.url); if (ready && ready.gltf) { try { return modelCreature(def, ready); } catch (e) { console.warn("[promis-game] model", e); } }
    const f = ready && ready.failed && standIn(def); if (f) { const fe = MODELS.get(f.url), heads = [f.head, ...f.anims].filter(Boolean).map((u) => MODELS.get(u)); if (fe && fe.gltf && heads.every((h) => h && (h.gltf || h.failed))) { try { const cr = modelCreature({ ...def, model: f }, fe); cr.standIn = true; return cr; } catch (e) { console.warn("[promis-game] stand-in", e); } } else { for (const u of [f.url, f.head, ...f.anims].filter(Boolean)) loadModel(u); } } }
  const cr = drawnCreature(def), entry = def.model && MODELS.get(def.model.url);
  /* A character with its own model never walks around as the engine's drawn stand-in: until the model is in, the body is there for
     the game (position, hits, shadow-free) but not drawn. Only if the file cannot be had at all does the drawn figure show. */
  if (def.model && (!(entry && entry.failed) || standIn(def)) && cr.parts && cr.parts.root) { cr.parts.root.visible = false; cr.waiting = true; }
  return cr;
}
function drawnCreature(def) {
  const K = Kit(), C = def.colors, s = def.shape, F = new Set(def.features || []), root = K.j(-1, 0, 0, 0, "root");
  const ink = col("#15151b"), white = col("#ffffff"), glowEyes = bright(C.eyes), metal = col("#aeb6c2"), gold = col("#f2c84b");
  let kind = "biped", height = 1.85, radius = 0.4, hover = 0;
  const eyePair = (j, x, y, z, r, sx = 0.85, sy = 1.25) => { for (const sd of [1, -1]) { K.sph(j, r, sd * x, y, z, glowEyes ? C.eyes : ink, sx, sy, 0.45, glowEyes); if (!glowEyes) K.sph(j, r * 0.32, sd * x + r * 0.25, y + r * 0.35, z + r * 0.3, white, 1, 1, 1, true); } };
  if (s === "humanoid" || s === "brute" || s === "imp") {
    const b = s === "brute" ? 1.4 : s === "imp" ? 0.92 : 1, hd = s === "imp" ? 1.35 : s === "brute" ? 0.9 : 1, lg = s === "imp" ? 0.72 : 1, H = 0.92 * lg, robe = F.has("robe"), shoe = shade(C.accent, 0.45);
    const hips = K.j(root, 0, H, 0, "body"), torso = K.j(hips, 0, 0.06, 0, "torso"), head = K.j(torso, 0, 0.55, 0, "head"), eyes = K.j(head, 0, 0.14 * hd, 0.118 * hd, "eyes");
    K.sph(hips, 0.15 * b, 0, 0.02, 0, C.accent, 1.08, 0.72, 0.82);
    K.cap(torso, 0.13 * b, 0.1, 0, 0.13, 0, C.body, null, 0.76); K.sph(torso, 0.2 * b, 0, 0.33, 0.005, C.body, 1, 1.02, 0.68); K.cyl(torso, 0.142 * b, 0.045, 0, 0.04, 0, shade(C.accent, 0.6), null, 0.78);
    K.sph(torso, 0.072 * b, 0.19 * b, 0.44, 0, C.body); K.sph(torso, 0.072 * b, -0.19 * b, 0.44, 0, C.body); K.cap(torso, 0.045, 0.06, 0, 0.52, 0.0, C.skin);
    K.sph(head, 0.135 * hd, 0, 0.14 * hd, 0.01, C.skin, 1, 1.08, 1.02); K.sph(head, 0.1 * hd, 0, 0.07 * hd, 0.035 * hd, C.skin, 1, 0.92, 1);
    K.sph(head, 0.03 * hd, 0.132 * hd, 0.12 * hd, 0, C.skin, 0.6, 1, 0.9); K.sph(head, 0.03 * hd, -0.132 * hd, 0.12 * hd, 0, C.skin, 0.6, 1, 0.9);
    eyePair(eyes, 0.05 * hd, 0, 0.012, 0.027 * hd); K.box(head, 0.03 * hd, 0.008, 0.01, 0, 0.055 * hd, 0.132 * hd, shade(C.skin, 0.5));
    if (!F.has("bald") && !F.has("hood") && !F.has("helmet")) {
      K.box(eyes, 0.045 * hd, 0.012, 0.01, 0.05 * hd, 0.045 * hd, 0.015, C.hair, [0, 0, -0.12]); K.box(eyes, 0.045 * hd, 0.012, 0.01, -0.05 * hd, 0.045 * hd, 0.015, C.hair, [0, 0, 0.12]);
      K.sph(head, 0.148 * hd, 0, 0.175 * hd, -0.014, C.hair, 1.02, 0.9, 1.05);
      for (let i = -2; i <= 2; i++) K.cone(head, 0.045 * hd, 0.13 * hd, i * 0.045 * hd, 0.21 * hd, 0.105 * hd, C.hair, [2.55 - Math.abs(i) * 0.06, 0, i * 0.18]);
      for (let i = 0; i < 5; i++) { const a = (i / 4 - 0.5) * 2.2; K.cone(head, 0.05 * hd, 0.16 * hd, Math.sin(a) * 0.11 * hd, 0.18 * hd, -0.08 * hd + Math.cos(a) * -0.05 * hd, C.hair, [-2.3, a * 0.6, 0]); }
      if (F.has("longhair")) { K.cap(head, 0.1 * hd, 0.28, 0, -0.06, -0.085 * hd, C.hair, null, 0.55); K.cap(head, 0.04 * hd, 0.2, 0.12 * hd, 0.02, 0.02, C.hair); K.cap(head, 0.04 * hd, 0.2, -0.12 * hd, 0.02, 0.02, C.hair); }
    } else if (!F.has("hood") && !F.has("helmet")) K.box(eyes, 0.05 * hd, 0.014, 0.01, 0, 0.045 * hd, 0.015, shade(C.skin, 0.55), [0, 0, 0]);
    if (F.has("hood")) { K.sph(head, 0.172 * hd, 0, 0.15 * hd, -0.05 * hd, C.body, 1, 1.06, 1.05); K.cone(torso, 0.26 * b, 0.22, 0, 0.47, -0.02, C.body); }
    if (F.has("helmet")) { K.sph(head, 0.155 * hd, 0, 0.17 * hd, -0.005, metal, 1.02, 0.86, 1.04); K.box(head, 0.03, 0.12 * hd, 0.03, 0, 0.13 * hd, 0.15 * hd, metal); K.cyl(head, 0.157 * hd, 0.025, 0, 0.13 * hd, 0, shade(metal, 0.7)); }
    if (F.has("hat")) { K.cyl(head, 0.26 * hd, 0.02, 0, 0.25 * hd, 0, C.body); K.cone(head, 0.14 * hd, 0.42 * hd, 0, 0.46 * hd, -0.02, C.body, [-0.15, 0, 0]); }
    if (F.has("crown")) { K.cyl(head, 0.14 * hd, 0.05, 0, 0.27 * hd, 0, gold); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; K.cone(head, 0.022, 0.07, Math.sin(a) * 0.13 * hd, 0.32 * hd, Math.cos(a) * 0.13 * hd, gold); } }
    if (F.has("horns")) for (const sd of [1, -1]) { K.cone(head, 0.035, 0.12, sd * 0.11 * hd, 0.28 * hd, 0, col("#e8e0cf"), [0, 0, -sd * 0.5]); K.cone(head, 0.025, 0.1, sd * 0.16 * hd, 0.36 * hd, 0, col("#e8e0cf"), [0, 0, -sd * 1.1]); }
    if (F.has("beard")) { K.sph(head, 0.1 * hd, 0, 0.02 * hd, 0.06 * hd, C.hair, 1, 0.95, 0.75); K.cone(head, 0.06 * hd, 0.12 * hd, 0, -0.07 * hd, 0.08 * hd, C.hair, [Math.PI, 0, 0]); }
    if (F.has("cape")) { const cape = K.j(torso, 0, 0.48, -0.13 * b, "cape"); K.box(cape, 0.42 * b, 0.95, 0.025, 0, -0.47, 0, shade(C.body, 0.72)); K.cyl(cape, 0.03, 0.4 * b, 0, 0, 0.02, gold, [0, 0, Math.PI / 2]); }
    if (robe) K.part(hips, new THREE.CylinderGeometry(0.17 * b, 0.32 * b, 0.82 * lg, 16), C.body, [0, -0.38 * lg, 0], [1, 1, 0.85]);
    if (F.has("tail")) { const tail = K.j(hips, 0, 0.02, -0.12, "tail"); K.cap(tail, 0.035, 0.45, 0, -0.1, -0.2, C.skin, [1.1, 0, 0]); K.cone(tail, 0.05, 0.1, 0, -0.2, -0.43, C.skin, [1.9, 0, 0]); }
    for (const sd of [1, -1]) {
      const n = sd > 0 ? "L" : "R", arm = K.j(torso, sd * (0.2 * b + 0.04), 0.44, 0, "arm" + n), fore = K.j(arm, 0, -0.27, 0, "fore" + n), hand = K.j(fore, 0, -0.25, 0.01, "hand" + n);
      K.cap(arm, 0.056 * b, 0.16, 0, -0.12, 0, C.body); K.sph(fore, 0.05 * b, 0, 0, 0, robe ? C.body : C.skin); K.cap(fore, 0.047 * b, 0.15, 0, -0.12, 0, robe ? C.body : C.skin); K.sph(hand, 0.052 * b, 0, -0.02, 0.005, C.skin, 0.85, 1.1, 0.95);
      if (F.has("pauldrons")) K.sph(arm, 0.1 * b, sd * 0.015, 0.0, 0, metal, 1.1, 0.75, 1.1);
      const leg = K.j(hips, sd * 0.095 * b, -0.03, 0, "leg" + n), shin = K.j(leg, 0, -0.43 * lg, 0, "shin" + n), foot = K.j(shin, 0, -0.41 * lg, 0, "foot" + n);
      K.cap(leg, 0.075 * b, 0.26 * lg, 0, -0.2 * lg, 0, C.accent); K.sph(shin, 0.066 * b, 0, 0, 0, C.accent); K.cap(shin, 0.06 * b, 0.25 * lg, 0, -0.2 * lg, 0, C.accent);
      K.cap(shin, 0.067 * b, 0.1, 0, -0.33 * lg, 0, shoe); K.sph(foot, 0.07 * b, 0, -0.02, 0.06, shoe, 0.85, 0.6, 1.5);
    }
    if (F.has("shield")) { const fl = K.at("foreL"); K.cyl(fl, 0.24, 0.04, 0.09, -0.16, 0.04, col("#8a6a3c"), [0, 0, Math.PI / 2]); K.cyl(fl, 0.07, 0.06, 0.11, -0.16, 0.04, metal, [0, 0, Math.PI / 2]); }
    const sc = s === "brute" ? 1.18 : s === "imp" ? 0.8 : 1; height = (H + 0.06 + 0.55 + 0.3 * hd) * sc; radius = 0.34 * b * sc; K.scale = sc;
  } else if (s === "quadruped" || s === "dragon") {
    kind = "quad"; const D = s === "dragon", body = K.j(root, 0, D ? 0.86 : 0.74, 0, "body"), head = K.j(body, 0, D ? 0.62 : 0.18, D ? 0.95 : 0.6, "head"), belly = shade(C.body, 1.25);
    K.cap(body, 0.27, 0.62, 0, 0, -0.04, C.body, [Math.PI / 2, 0, 0], 0.95); K.sph(body, 0.27, 0, 0.03, 0.34, C.body, 0.95, 1.02, 0.9); K.sph(body, 0.22, 0, -0.08, 0, belly, 0.9, 0.7, 1.6);
    if (D) { K.cap(body, 0.15, 0.6, 0, 0.32, 0.62, C.body, [-0.85, 0, 0]); for (let i = 0; i < 6; i++) K.cone(body, 0.05, 0.16, 0, 0.27, 0.42 - i * 0.18, C.accent, [-0.2, 0, 0]); }
    else K.cap(body, 0.13, 0.16, 0, 0.12, 0.47, C.body, [-0.9, 0, 0]);
    K.sph(head, 0.17, 0, 0, 0, C.body, 1, 0.95, 1.05); K.cap(head, 0.1, 0.16, 0, -0.05, 0.17, C.accent, [Math.PI / 2, 0, 0], 0.85); K.sph(head, 0.04, 0, -0.03, 0.31, ink);
    eyePair(head, 0.085, 0.06, 0.13, 0.03, 0.9, 0.9);
    for (const sd of [1, -1]) D ? K.cone(head, 0.035, 0.22, sd * 0.08, 0.17, -0.1, col("#e8e0cf"), [-0.7, 0, -sd * 0.2]) : K.cone(head, 0.05, 0.13, sd * 0.09, 0.16, -0.06, C.accent, [-0.25, 0, -sd * 0.3]);
    const tail = K.j(body, 0, 0.07, -0.42, "tail"), tail2 = K.j(tail, 0, 0, -0.32, "tail2"); K.cap(tail, 0.07, 0.25, 0, 0, -0.16, C.body, [Math.PI / 2 + 0.25, 0, 0]); K.cap(tail2, 0.05, D ? 0.5 : 0.2, 0, -0.03, -0.18, C.accent, [Math.PI / 2 + 0.2, 0, 0]); if (D) K.cone(tail2, 0.07, 0.16, 0, -0.08, -0.5, C.accent, [-Math.PI / 2, 0, 0]);
    for (const [n, x, z] of [["FL", 0.17, 0.33], ["FR", -0.17, 0.33], ["BL", 0.17, -0.36], ["BR", -0.17, -0.36]]) { const l = K.j(body, x, -0.1, z, "q" + n), l2 = K.j(l, 0, -0.3, 0, "q" + n + "2"); K.cap(l, 0.075, 0.2, 0, -0.14, 0, C.body); K.cap(l2, 0.055, 0.2, 0, -0.14, 0, C.accent); K.sph(l2, 0.06, 0, -0.3, 0.03, shade(C.accent, 0.6), 1, 0.6, 1.3); }
    if (D) for (const sd of [1, -1]) { const w = K.j(body, sd * 0.2, 0.22, 0.12, sd > 0 ? "wingL" : "wingR"), w2 = K.j(w, sd * 0.75, 0, 0, sd > 0 ? "wingL2" : "wingR2"); K.cap(w, 0.04, 0.7, sd * 0.38, 0, 0, C.accent, [0, 0, Math.PI / 2]); K.sph(w, 0.42, sd * 0.38, -0.01, -0.22, shade(C.accent, 0.8), 1, 0.05, 0.75); K.cap(w2, 0.03, 0.6, sd * 0.3, 0, 0, C.accent, [0, 0, Math.PI / 2]); K.sph(w2, 0.38, sd * 0.32, -0.01, -0.25, shade(C.accent, 0.7), 1, 0.05, 0.85); }
    height = D ? 1.9 : 1.15; radius = D ? 0.75 : 0.6;
  } else if (s === "spider") {
    kind = "spider"; const body = K.j(root, 0, 0.52, 0, "body");
    K.sph(body, 0.32, 0, 0.08, -0.36, C.body, 1, 0.85, 1.15); K.sph(body, 0.2, 0, 0, 0.12, C.accent, 1, 0.8, 1); K.sph(body, 0.12, 0, 0.12, -0.36, shade(C.body, 1.4), 0.8, 0.3, 0.9);
    eyePair(body, 0.06, 0.08, 0.29, 0.034, 1, 1); eyePair(body, 0.12, 0.04, 0.26, 0.022, 1, 1); for (const sd of [1, -1]) K.cone(body, 0.025, 0.12, sd * 0.05, -0.1, 0.3, col("#e8e0cf"), [Math.PI - 0.3, 0, 0]);
    for (let i = 0; i < 8; i++) { const sd = i < 4 ? 1 : -1, l = K.j(body, sd * 0.16, 0, 0.22 - (i % 4) * 0.13, "s" + i), l2 = K.j(l, sd * 0.36, 0.18, 0, "s" + i + "b"); K.cap(l, 0.035, 0.36, sd * 0.18, 0.09, 0, C.accent, [0, 0, sd * (Math.PI / 2 - 0.45)]); K.cap(l2, 0.028, 0.48, sd * 0.1, -0.24, 0, C.accent, [0, 0, -sd * 0.38]); }
    height = 0.9; radius = 0.6;
  } else if (s === "slime") {
    kind = "slime"; const body = K.j(root, 0, 0, 0, "body"), face = K.j(body, 0, 0.42, 0.4, "eyes");
    K.sph(body, 0.48, 0, 0.36, 0, C.body, 1, 0.78, 1); K.sph(body, 0.32, 0, 0.6, 0, C.body, 1, 0.65, 1); K.sph(body, 0.1, 0.15, 0.7, 0.12, shade(C.body, 1.6), 1.2, 0.6, 0.8, true);
    eyePair(face, 0.15, 0, 0.02, 0.06, 0.8, 1.2); K.sph(face, 0.05, 0, -0.12, 0.02, ink, 1.4, 0.5, 0.4); height = 0.95; radius = 0.5;
  } else if (s === "bat") {
    kind = "fly"; hover = 1.7; const body = K.j(root, 0, 0, 0, "body"); K.sph(body, 0.17, 0, 0, 0, C.body, 0.95, 1, 1.05); K.sph(body, 0.12, 0, 0.12, 0.12, C.body); eyePair(body, 0.045, 0.15, 0.22, 0.026, 1, 1);
    for (const sd of [1, -1]) { K.cone(body, 0.045, 0.14, sd * 0.07, 0.27, 0.1, C.accent, [0, 0, -sd * 0.25]); const w = K.j(body, sd * 0.14, 0.04, 0, sd > 0 ? "wingL" : "wingR"); K.cap(w, 0.02, 0.6, sd * 0.32, 0.02, 0, C.accent, [0, 0, Math.PI / 2]); K.sph(w, 0.36, sd * 0.36, 0, -0.1, shade(C.accent, 0.8), 1, 0.05, 0.62); }
    height = 0.6; radius = 0.4;
  } else if (s === "wisp") {
    kind = "wisp"; hover = 1.3; const body = K.j(root, 0, 0, 0, "body"), ring = K.j(body, 0, 0, 0, "ring"); K.gem(body, 0.2, 0, 0, 0, C.body); K.sph(body, 0.12, 0, 0, 0, shade(C.body, 1.5), 1, 1, 1, true);
    for (let i = 0; i < 5; i++) K.sph(ring, 0.055, Math.cos((i / 5) * TAU) * 0.42, Math.sin(i * 2) * 0.1, Math.sin((i / 5) * TAU) * 0.42, C.accent, 1, 1, 1, true); height = 0.7; radius = 0.4;
  } else {
    kind = "serpent"; let prev = K.j(root, 0, 0.22, 0.75, "body");
    for (let i = 0; i < 8; i++) { const sg = i ? K.j(prev, 0, 0, -0.3, "seg" + i) : prev, r = i === 0 ? 0.2 : 0.18 - i * 0.014; K.sph(sg, r, 0, 0, 0, i % 2 ? C.accent : C.body, 1, 0.85, 1.3);
      if (i === 0) { eyePair(sg, 0.09, 0.08, 0.13, 0.03, 1, 1); K.box(sg, 0.02, 0.01, 0.16, 0, -0.05, 0.27, col("#d83a4a")); } prev = sg; }
    height = 0.55; radius = 0.5;
  }
  return finishCreature(K, def, { kind, height, radius, hover });
}

const damp = (b, x, y, z, k) => { const r = b.rotation; r.x += (x - r.x) * k; r.y += (y - r.y) * k; r.z += (z - r.z) * k; };
/** Turns the collected parts into the skinned creature and gives it its animation. */
function finishCreature(K, def, o) {
  const { g: geo, bones, names } = K.merge(true), mat = toonMat(), mesh = new THREE.SkinnedMesh(geo, mat), ol = new THREE.SkinnedMesh(geo, OUTLINE_SKIN), grp = new THREE.Group();
  mesh.add(bones[0]); mesh.bind(new THREE.Skeleton(bones)); ol.bind(mesh.skeleton, mesh.bindMatrix); mesh.castShadow = true; ol.visible = !LOW_QUALITY; grp.add(mesh, ol);
  mesh.computeBoundingSphere(); mesh.boundingSphere.radius *= 1.5; ol.boundingSphere = mesh.boundingSphere;
  const parts = { root: bones[0] }; for (const n of Object.keys(names)) parts[n] = bones[names[n]];
  const inner = K.scale || 1; if (inner !== 1) bones[0].scale.setScalar(inner);
  const base = new Map(bones.map((b) => [b, b.position.clone()])), P = parts, kind = o.kind, scale = def.scale || 1;
  grp.scale.setScalar(scale);
  let weapon = null, lastSwing = 0, clock = Math.random() * 10, blink = 2 + Math.random() * 3;
  const c = { group: grp, parts, kind, height: o.height * scale, radius: o.radius * scale, hover: o.hover, t: Math.random() * 10, flash: 0, dead: 0, combo: 0, weaponKind: "", weaponType: "", tip: null, mat,
    /** front MOTION: plays a named motion (engine/src/3m-motion.js) on the engine's own figure; o.hitAt (seconds) lays its blow on the hit window */
    motion(name, o = {}) { if (c.dead) return false; return c._moR().p.play(name, o); },
    _moR() { return c._mo || (c._mo = pkMotionRig(P.armL && P.legL ? { chest: P.torso, head: P.head, uaL: P.armL, uaR: P.armR, faL: P.foreL, faR: P.foreR, thL: P.legL, thR: P.legR, shL: P.shinL, shR: P.shinR } : {}, P.root || null, c.height)); },
    setWeapon(w) { if (weapon) weapon.parent.remove(weapon); weapon = null; c.tip = null; c.weaponKind = w ? w.cls : ""; c.weaponType = w ? w.kind : ""; if (w && P.handR && w.kind !== "fists") { weapon = weaponModel(w); weapon.position.set(0, -0.03, 0.02); P.handR.add(weapon); c.tip = weapon.userData.tip; } },
    /** moving 0 to 1.3, swing 1 at the start of an attack down to 0, cast the same for spells; x: { air } */
    animate(dt, moving, swing, cast, x) {
      if (c._mo) pkMotionUndo(c._mo); /* front MOTION */
      clock += dt; const gs = groundSpeed(c, grp, dt, x), walks = gs > 0.2 && !(x && x.drive) && !(x && x.air);
      /* the stride is set by the speed, and the legs swing exactly as fast as the ground passes under the planted foot: a leg of length L
         swinging A radians each way moves its foot at L*A*w, so w = speed / (L*A), lifted a little for the smoothing on the joints */
      if (walks) { moving = clamp(gs / 3.2, 0.55, 1.3); const m0 = moving, A = kind === "quad" ? 0.75 * m0 : (0.62 + Math.max(0, m0 - 0.95) * 0.75) * m0, L = legOf(c, P, kind); let w = gs / Math.max(0.05, L * A); w *= Math.sqrt(1 + (w / 34) * (w / 34)) * (1 + 1.6 * Math.max(0, 1 - gs / 3)); c.t += dt * Math.min(24, w); }
      else { c.t += dt * 2; if (!(x && (x.air || x.swim))) moving = 0; }
      const t = c.t, sw = Math.sin(t), cw = Math.cos(t), mv = Math.min(1.3, moving), k = 1 - Math.exp(-dt * 16), kf = 1 - Math.exp(-dt * 34), air = x && x.air;
      if (swing > lastSwing + 0.3) c.combo++; lastSwing = swing;
      if (c.flash > 0) { c.flash -= dt; mat.emissive.setScalar(c.flash > 0 ? 0.55 : 0); }
      const hit = c.flash > 0 ? c.flash / 0.12 : 0;
      if (c.dead > 0) { c.dead += dt; const d = Math.min(1, c.dead * 2.4); if (kind === "biped" || kind === "quad") { P.root.rotation.z += (1.5 - P.root.rotation.z) * Math.min(1, dt * 7); for (const b of bones) if (b !== P.root) damp(b, b.rotation.x * 0.9, b.rotation.y * 0.9, b.rotation.z * 0.9, k); } else P.root.scale.y = Math.max(0.15, 1 - d * 0.85);
        if (c.dead > 2.2) grp.scale.setScalar(Math.max(0.001, scale * (1 - (c.dead - 2.2) * 2))); return; }
      if (P.root.scale.y !== 1 && kind !== "biped" && kind !== "quad") P.root.scale.y = 1;
      if (P.eyes && kind !== "slime") { blink -= dt; P.eyes.scale.y = blink < 0.12 && blink > 0 ? 0.12 : 1; if (blink <= 0) blink = 2 + Math.random() * 4; }
      const u = 1 - swing, wind = swing > 0 ? (u < 0.22 ? u / 0.22 : u < 0.4 ? 1 - (u - 0.22) / 0.18 : 0) : 0, hitA = swing > 0 ? (u < 0.22 ? 0 : u < 0.4 ? (u - 0.22) / 0.18 : Math.max(0, 1 - (u - 0.4) / 0.6)) : 0, ks = swing > 0 ? kf : k;
      if (kind === "biped") {
        const run = Math.max(0, mv - 0.95) * 3, gun = c.weaponKind === "gun", melee = c.weaponKind === "melee" || c.weaponKind === "", magic = c.weaponKind === "magic", breath = Math.sin(clock * 1.7) * 0.025;
        const lift = cast > 0 ? Math.sin(Math.min(1, (1 - cast) / 0.35) * Math.PI / 2) : 0, push = cast > 0 && 1 - cast > 0.35 ? Math.sin(((1 - cast) - 0.35) / 0.65 * Math.PI) : 0;
        // legs
        if (air) { damp(P.legL, -0.7, 0, 0.05, k); damp(P.shinL, 1.1, 0, 0, k); damp(P.legR, 0.25, 0, -0.05, k); damp(P.shinR, 0.5, 0, 0, k); }
        else { const kl = walks ? kf : k; /* walking legs follow the stride closely: a lagging leg is a sliding foot */ damp(P.legL, sw * (0.62 + run * 0.25) * mv - hitA * 0.15, 0, 0.03, kl); damp(P.legR, -sw * (0.62 + run * 0.25) * mv + hitA * 0.25, 0, -0.03, kl); damp(P.shinL, Math.max(0, -cw) * (1 + run * 0.5) * mv + 0.05 + hitA * 0.2, 0, 0, kl); damp(P.shinR, Math.max(0, cw) * (1 + run * 0.5) * mv + 0.05, 0, 0, kl); }
        damp(P.footL, -P.legL.rotation.x * 0.3, 0, 0, k); damp(P.footR, -P.legR.rotation.x * 0.3, 0, 0, k);
        const bob = air ? 0 : Math.abs(cw) * 0.045 * mv - 0.025 * mv - hitA * 0.05; P.body.position.y += (base.get(P.body).y + bob - P.body.position.y) * k;
        damp(P.body, 0, sw * 0.1 * mv, 0, k);
        // torso and head
        let tx = 0.05 * mv + run * 0.12 + breath - hit * 0.3 - lift * 0.08 + push * 0.12, ty = -sw * 0.16 * mv, hx = -0.04 * mv - hit * 0.2 - lift * 0.12, hy = mv < 0.1 ? Math.sin(clock * 0.35) * 0.25 : 0;
        // arms: walking swing, then the action on top
        let aL = [-sw * 0.5 * mv + breath, 0, 0.1 + breath], aR = [sw * 0.5 * mv + breath, 0, -0.1 - breath], fL = [-0.2 - 0.45 * mv, 0, 0], fR = [-0.2 - 0.45 * mv, 0, 0], hR = [0, 0, 0];
        if (air) { aL = [-0.4, 0, 0.7]; aR = [-0.4, 0, -0.7]; }
        if (gun) { aR = [-1.42 - swing * 0.18, 0.05, -0.04]; fR = [-0.12, 0, 0]; hR = [1.5, 0, 0]; aL = [-1.3, 0, -0.5]; fL = [-0.55, 0, 0]; ty = 0.2; tx -= swing * 0.05; }
        else if (swing > 0 && melee) {
          const v = c.weaponType === "" || c.weaponType === "fists" ? 3 + (c.combo % 2) : c.weaponType === "spear" || c.weaponType === "dagger" ? 2 : c.combo % 3;
          if (v === 0) { aR = [-1.3 * wind - 1.5 * hitA, 0, -1.25 * wind + 0.65 * hitA]; fR = [-0.4 * wind - 0.15 * hitA, 0, 0]; hR = [0.5 * hitA, 0, 0]; ty += -0.6 * wind + 0.6 * hitA; }
          else if (v === 1) { aR = [-2.8 * wind - 0.6 * hitA, 0, -0.15]; fR = [-0.6 * wind - 0.1 * hitA, 0, 0]; hR = [0.9 * hitA, 0, 0]; tx += -0.15 * wind + 0.3 * hitA; }
          else if (v === 2) { aR = [-0.9 * wind - 1.55 * hitA, 0, -0.1]; fR = [-1.6 * wind, 0, 0]; hR = [1.0 * hitA + 0.4 * wind, 0, 0]; ty += -0.4 * wind + 0.3 * hitA; tx += 0.2 * hitA; }
          else { const L = v === 4, a = [-0.6 * wind - 1.5 * hitA, 0, 0], f = [-1.4 * wind, 0, 0]; if (L) { aL = a; fL = f; } else { aR = a; fR = f; } ty += (L ? 0.4 : -0.4) * hitA; }
        } else if (swing > 0) { aR = [-1.0 * wind - 1.45 * hitA, 0, -0.1]; fR = [-0.5 * wind, 0, 0]; hR = [1.2, 0, 0]; if (c.weaponType === "bow") { aL = [-1.45, 0, 0.2]; fL = [0, 0, 0]; } }
        if (lift > 0) { aL = [-1.0 * lift - 0.6 * push, 0, 0.5 * lift - 0.35 * push]; aR = [-1.0 * lift - 0.6 * push, 0, -0.5 * lift + 0.35 * push]; fL = [-0.8 * lift + 0.7 * push, 0, 0]; fR = [-0.8 * lift + 0.7 * push, 0, 0]; if (magic) hR = [1.2, 0, 0]; }
        else if (magic && swing <= 0 && !gun) hR = [0.3, 0, 0];
        damp(P.torso, tx, ty, 0, ks); damp(P.head, hx, hy - ty * 0.6, 0, k); damp(P.armL, aL[0], aL[1], aL[2], ks); damp(P.armR, aR[0], aR[1], aR[2], ks); damp(P.foreL, fL[0], fL[1], fL[2], ks); damp(P.foreR, fR[0], fR[1], fR[2], ks); damp(P.handR, hR[0], hR[1], hR[2], ks);
        if (P.cape) damp(P.cape, 0.12 + mv * 0.55 + Math.sin(clock * 2.2) * 0.05 + (air ? 0.6 : 0), 0, Math.sin(clock * 1.3) * 0.04, k);
        if (P.tail) damp(P.tail, 0, Math.sin(clock * 2.5) * 0.4, 0, k);
      } else if (kind === "quad") {
        const gal = mv * 0.75; damp(P.qFL, sw * gal, 0, 0, k); damp(P.qBR, sw * gal, 0, 0, k); damp(P.qFR, -sw * gal, 0, 0, k); damp(P.qBL, -sw * gal, 0, 0, k);
        for (const [n, ph] of [["qFL2", 0], ["qBR2", 0], ["qFR2", Math.PI], ["qBL2", Math.PI]]) damp(P[n], Math.max(0, Math.sin(t + ph + 1.4)) * -0.7 * mv + (n.startsWith("qB") ? 0.25 : -0.1), 0, 0, k);
        P.body.position.y += (base.get(P.body).y + Math.abs(cw) * 0.05 * mv - hitA * 0.08 - P.body.position.y) * k;
        damp(P.body, -hitA * 0.18 + wind * 0.12 - hit * 0.15, 0, Math.sin(clock * 1.5) * 0.02, ks); damp(P.head, wind * -0.45 + hitA * 0.45 + Math.sin(clock * 1.1) * 0.06, mv < 0.1 ? Math.sin(clock * 0.4) * 0.35 : 0, 0, ks);
        damp(P.tail, 0.2, Math.sin(clock * 3) * 0.45, 0, k); damp(P.tail2, 0.1, Math.sin(clock * 3 - 1) * 0.5, 0, k);
        if (P.wingL) { const f = Math.sin(clock * 1.6) * 0.18 + wind * 0.8 + mv * 0.2; damp(P.wingL, 0, 0, 0.25 + f, k); damp(P.wingR, 0, 0, -0.25 - f, k); damp(P.wingL2, 0, 0, -0.2 + f * 0.6, k); damp(P.wingR2, 0, 0, 0.2 - f * 0.6, k); }
      } else if (kind === "spider") {
        for (let i = 0; i < 8; i++) { const ph = (i % 2 === (i < 4 ? 0 : 1) ? 0 : Math.PI), front = i % 4 === 0; damp(P["s" + i], 0, Math.sin(t * 1.3 + ph) * 0.3 * (0.2 + mv), 0, k); damp(P["s" + i + "b"], 0, 0, Math.max(0, Math.cos(t * 1.3 + ph)) * 0.35 * mv * (i < 4 ? 1 : -1) + (front ? (i < 4 ? 1 : -1) * wind * 0.9 : 0), ks); }
        P.body.position.y += (base.get(P.body).y + Math.sin(clock * 3) * 0.02 - hitA * 0.1 - P.body.position.y) * k; damp(P.body, -wind * 0.25 + hitA * 0.2, 0, 0, ks);
      } else if (kind === "slime") {
        const hop = Math.max(0, Math.sin(t * 0.9)), sq = 1 + Math.sin(clock * 2.4) * 0.05 + hop * 0.18 * mv - wind * 0.3 + hitA * 0.35 - hit * 0.2;
        P.body.scale.set(1 + (1 - sq) * 0.6, sq, 1 + (1 - sq) * 0.6); P.body.position.y = hop * 0.28 * mv; P.body.position.z = hitA * 0.3;
      } else if (kind === "fly") {
        const f = Math.sin(clock * 16) * 0.85; damp(P.wingL, 0, 0, f, kf); damp(P.wingR, 0, 0, -f, kf); P.body.position.y = Math.sin(clock * 3) * 0.15; damp(P.body, wind * -0.4 + hitA * 0.7, 0, 0, ks);
      } else if (kind === "wisp") {
        P.ring.rotation.y += dt * 1.8; P.body.rotation.y += dt * 0.8; P.body.position.y = Math.sin(clock * 2.2) * 0.15; P.body.scale.setScalar(1 + Math.sin(clock * 5) * 0.06 + hitA * 0.5);
      } else {
        for (let i = 0; i < 8; i++) { const b = i ? P["seg" + i] : P.body; damp(b, i === 0 ? -wind * 0.6 + hitA * 0.5 : 0, Math.sin(t * 0.9 - i * 0.75) * (i ? 0.32 : 0.18) * (0.35 + mv), 0, i === 0 ? ks : k); }
        P.body.position.y += (base.get(P.body).y + wind * 0.35 - P.body.position.y) * k;
      }
      if (!(c.dead > 0)) { const M = c._moR(); let ms = (x && x.motionState) || null; if (!ms && x && x.drive) ms = "drive"; c.motionCh = pkMotionFrame(M, dt, { state: ms, gait: x && x.gait, steer: x && x.steer, air: !!air && !(x && (x.swim || x.climb || x.drive)), vy: (x && x.vy) || 0 }, grp); c.motionNow = M.p.cur; c.motionState = M.p.state; } /* front MOTION */
    } };
  return c;
}

/* ---------- models from files (glTF) ----------
   A game may give a character a .glb or .gltf file with animations. The loader is fetched only when a game uses a model.
   Clips are matched by name: idle, walk, run, attack, cast, hit, die. Until a model has loaded, or if it fails, the built in body is used. */
const ADDONS = "https://esm.sh/three@0.170.0";
const MODELS = new Map();
let addons = null;
const loadAddons = () => (addons = addons || Promise.all([import(ADDONS + "/examples/jsm/loaders/GLTFLoader.js"), import(ADDONS + "/examples/jsm/utils/SkeletonUtils.js"), import(ADDONS), import(ADDONS + "/examples/jsm/libs/meshopt_decoder.module.js")]).then(([L, S, T, D]) => ({ GLTFLoader: L.GLTFLoader, clone: S.clone, T, meshopt: D.MeshoptDecoder }))); // the library is meshopt compressed
/* The free model library that came with the first engine (outfits, elf and orc bodies, monsters, props, nature, city, sci-fi) is retired:
   none of it loads in any game. Only its animation clips stay, since every game's own rigged figures move with them. A retired
   model fails at once, so the game falls back to its own models, Promis's own characters or the engine's drawing. */
const PK_RETIRED = /\/library\/(?!anim\/)[^?#]+\.(glb|gltf)(\?|#|$)/i;
function loadModel(url) {
  if (MODELS.has(url)) return MODELS.get(url).promise;
  if (PK_RETIRED.test(String(url))) { const entry = { gltf: null, failed: true, retired: true }; entry.promise = Promise.resolve(entry); MODELS.set(url, entry); return entry.promise; }
  const entry = { gltf: null, failed: false }; MODELS.set(url, entry); PROMIS_LOAD.want++;
  /* a model that fails to come in is asked for again, twice, before the game gives up on it: a slow or dropped request is not a missing file */
  const fetchOnce = (a, n) => new Promise((res, rej) => { const l = new a.GLTFLoader(); if (a.meshopt) l.setMeshoptDecoder(a.meshopt); l.load(url, res, undefined, rej); }).catch((e) => n > 0 && !/unsupported|not supported/i.test(String(e && e.message || e)) ? /* a file this browser cannot read is not read on a second asking */ new Promise((r) => setTimeout(r, n === 2 ? 1500 : 4000)).then(() => fetchOnce(a, n - 1)) : Promise.reject(e));
  entry.promise = loadAddons().then((a) => fetchOnce(a, 2).then((gltf) => { try { if (typeof pkShrinkTextures === "function") pkShrinkTextures(gltf.scene); } catch (e) {} try { if (typeof pkSolidSkin === "function") pkSolidSkin(gltf.scene); } catch (e) {} /* a made model that is blended at full opacity is drawn solid, never see-through */ /* a phone keeps small textures */ /* FIX-STANDIN: some packed CC0 models (40 of 205 in public/assetlib, FBX converted) carry a base colour alpha of 0 with blending on, so they drew invisible; a whole-material alpha near 0 is never meant, and is drawn opaque */ gltf.scene.traverse((o) => { if (!o.isMesh) return; for (const m of [].concat(o.material)) if (m && m.opacity < 0.05 && m.transparent) { m.opacity = 1; m.transparent = false; m.depthWrite = true; if (m.color && !m.map && Math.max(m.color.r, m.color.g, m.color.b) < 0.08) m.color.convertLinearToSRGB(); m.needsUpdate = true; } }); /* a made model is often a thin skin with gaps (a cloak, hair, a tunic: one layer of faces, some turned inward), and some arrive set to blend although nothing in them is glass. Drawn one sided and blended, the figure looked hollow: one saw through its chest to the ground behind. Every loaded model is drawn from both sides, and a fully opaque material that only blends by its texture's alpha is cut out instead, so it writes depth like any solid thing. Real glass (an opacity under 1) is left as it is. */ gltf.scene.traverse((o) => { if (!o.isMesh) return; for (const m of [].concat(o.material)) { if (!m) continue; let ch = false; if (m.side !== THREE.DoubleSide) { m.side = THREE.DoubleSide; m.shadowSide = THREE.DoubleSide; ch = true; } if (m.transparent && m.opacity >= 0.95 && !m.transmission) { m.transparent = false; m.depthWrite = true; if (m.map && !(m.alphaTest > 0)) m.alphaTest = 0.4; ch = true; } if (ch) m.needsUpdate = true; } }); /* the same packing stored their flat colours twice made linear, near black: they are turned back once */ /* a generated model often comes marked as bare metal: with no reflections to show, metal draws almost black. It is drawn as painted instead. */ gltf.scene.traverse((o) => { if (!o.isMesh) return; for (const m of [].concat(o.material)) if (m && m.isMeshStandardMaterial && !m.envMap && m.metalness > 0.3) { m.metalness = 0.08; m.metalnessMap = null; m.roughness = Math.max(0.55, m.roughness); m.needsUpdate = true; } }); try { pkMergeSkinned(gltf.scene); } catch (e) { /* C29: after the alpha and metal repairs above, a split body is joined; one that can not be joined draws as it came */ } entry.gltf = gltf; entry.a = a; return pkaWantsPack(gltf) ? pkAnimEnsure().then(() => entry) : entry; })).catch((e) => { entry.failed = true; console.warn("[promis-game] could not load model " + url, e); return entry; });
  entry.promise.then(() => { PROMIS_LOAD.done++; }, () => { PROMIS_LOAD.done++; });
  return entry.promise;
}
const PREF = { idle: ["Idle_Loop", "Idle"], walk: ["Walk_Loop", "Walk"], run: ["Jog_Fwd_Loop", "Sprint_Loop", "Run"], attack: ["Attack", "Sword_Regular_A"], attack2: ["Attack2", "Sword_Regular_B"], attack3: ["Attack3", "Sword_Regular_C"], heavy: ["Heavy", "Sword_Heavy_Combo"], punch: ["Punch", "Punch_Jab"], punch2: ["Kick", "Punch_Cross"], cast: ["Cast", "Spell_Simple_Shoot"], hurt: ["Hurt", "Hit_Chest"], die: ["Death", "Death01"], jump: ["Jump_Loop"], sprint: ["Sprint_Loop"], gunIdle: ["Pistol_Idle_Loop"], shoot: ["Pistol_Shoot"], reload: ["Pistol_Reload"], drive: ["Driving", "Driving_Loop"], climb: ["Climb", "ClimbUp_1m"], sit: ["Sitting", "Sitting_Idle_Loop"], swim: ["Swim", "Swim_Fwd_Loop"], block: ["Block", "Sword_Block"], roll: ["Roll"], land: ["Jump_Land", "NinjaJump_Land"], throw: ["Throw", "OverhandThrow"], consume: ["Consume"], open: ["Chest_Open"], knock: ["Hit_Knockback"], hurt2: ["Hit_Head"], channel: ["Channel", "Spell_Simple_Idle_Loop"], dance: ["Dance", "Dance_Loop"], talk: ["Talk", "Greet", "Idle_Talking_Loop"], dash: ["Sword_Dash"], hook: ["Melee_Hook"], zwalk: ["Zombie_Walk_Fwd_Loop"], zidle: ["Zombie_Idle_Loop"], zattack: ["Zombie_Scratch"], crouch: ["Crouch", "Crouch_Idle_Loop"], crouchWalk: ["Crouch_Walk", "Crouch_Fwd_Loop"], slide: ["Slide_Loop"] };
const CLIPS = { idle: /idle|stand|breath/i, walk: /walk/i, run: /run|sprint|jog/i, attack: /attack|slash|punch|swing|hit_?1|shoot|fire|strike/i, cast: /cast|spell|magic/i, hurt: /hurt|damage|hit(?!_?1)|react/i, die: /death|die|dead/i, jump: /jump/i };
/** A head for a modular outfit: the face, hair and eyes of a base body, put on the outfit's skeleton. The body below the neck is cut away so nothing clips through the clothes. */
function attachHead(inner, head, m) {
  const bones = new Map(); inner.traverse((o) => { if (o.isBone) bones.set(o.name, o); });
  let host = null; inner.traverse((o) => { if (!host && o.isSkinnedMesh) host = o; }); if (!host) return;
  head.updateMatrixWorld(true); let neck = null; head.traverse((o) => { if (!neck && o.isBone && /^neck/i.test(o.name)) neck = o; }); if (!neck) return;
  const meshes = []; head.traverse((o) => { if (o.isSkinnedMesh && !/horn/i.test(o.name)) meshes.push(o); });
  for (const me of meshes) {
    const nb = me.skeleton.bones.map((b) => bones.get(b.name)); if (nb.some((b) => !b)) continue;
    if (/body/i.test(me.name)) { // keep only the triangles that belong to the neck and head: decided by which bones move them, so it holds whatever units or axes the model was made in. Cached on the source geometry.
      const g0 = me.geometry; if (!g0.userData.headOnly && g0.index && g0.attributes.skinIndex) { const up = new Set(); neck.traverse((o) => { if (o.isBone) up.add(o.name); }); const isUp = me.skeleton.bones.map((b) => up.has(b.name)), si = g0.attributes.skinIndex, sw = g0.attributes.skinWeight, n = si.count, ok = new Uint8Array(n);
        for (let k = 0; k < n; k++) { let w = 0, tot = 0; for (let c2 = 0; c2 < 4; c2++) { const wt = sw.getComponent(k, c2); tot += wt; if (isUp[si.getComponent(k, c2)]) w += wt; } ok[k] = tot > 0 && w / tot >= 0.5 ? 1 : 0; }
        const src = g0.index.array, keep = []; for (let k = 0; k < src.length; k += 3) if (ok[src[k]] && ok[src[k + 1]] && ok[src[k + 2]]) keep.push(src[k], src[k + 1], src[k + 2]);
        const g = g0.clone(); g.setIndex(keep); g0.userData.headOnly = keep.length ? g : g0; }
      if (g0.userData.headOnly) me.geometry = g0.userData.headOnly; me.userData.isHead = true; }
    const to = host.parent || inner; inner.updateMatrixWorld(true); const rel = new THREE.Matrix4().copy(inner.matrixWorld).invert().multiply(to.matrixWorld), local = rel.invert().multiply(me.matrixWorld);
    me.removeFromParent(); to.add(me); local.decompose(me.position, me.quaternion, me.scale);
    me.bind(new THREE.Skeleton(nb, me.skeleton.boneInverses), me.bindMatrix);
  }
}
/* FIX-LOOK: the box of a body as it is drawn. A clone's world matrices are stale until updated, and a skinned body's geometry box is in its bind
   space: a model exported in centimetres under a 0.01 armature (the CC0 cat) measured 156 tall, was scaled by 1.8 / 156 and stood 5 cm high, a dot.
   The world matrices are brought up to date and skinned meshes are measured by their posed vertices. */
function pkPoseBox(root) { root.updateMatrixWorld(true); const box = new THREE.Box3(); let skinned = false; root.traverse((o) => { if (o.isSkinnedMesh) skinned = true; });
  if (!skinned) return box.setFromObject(root);
  const V = new THREE.Vector3(); root.traverse((o) => { if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return; if (!o.isSkinnedMesh) { const b = new THREE.Box3().setFromObject(o); if (!b.isEmpty()) box.union(b); return; } try { if (o.skeleton) o.skeleton.update(); const pos = o.geometry.attributes.position, step = Math.max(1, Math.floor(pos.count / 4000)); for (let i = 0; i < pos.count; i += step) { o.getVertexPosition(i, V); V.applyMatrix4(o.matrixWorld); box.expandByPoint(V); } } catch (e) { const b = new THREE.Box3().setFromObject(o); if (!b.isEmpty()) box.union(b); } });
  return box.isEmpty() ? new THREE.Box3().setFromObject(root) : box; }
function modelCreature(def, entry) {
  const a = entry.a, m = def.model, wrap = new THREE.Group(), inner = a.clone(entry.gltf.scene); inner.rotation.y = m.yaw || 0; wrap.add(inner);
  const headOf = m.head && MODELS.get(m.head); if (headOf && headOf.gltf) try { attachHead(inner, a.clone(headOf.gltf.scene), m); } catch (e) { console.warn("[promis-game] head", e); }
  inner.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.material = Array.isArray(o.material) ? o.material.map((x) => x.clone()) : o.material.clone(); o.frustumCulled = false;
    const tint = /hair/i.test(o.name) ? m.hair : /eye/i.test(o.name) || o.userData.isHead ? null : /regular|skin|body_?mat/i.test(o.material.name || "") ? m.skin : m.tint; if (tint && o.material.color) o.material.color.multiply(new THREE.Color(tint)); } });
  let box = pkPoseBox(inner); { const sz = box.getSize(new THREE.Vector3()); if (!m.yawSet && /\/assetlib\//.test(String(m.url || "")) && sz.x > sz.z * 1.3) { inner.rotation.y -= Math.PI / 2; box = pkPoseBox(inner); } } /* FIX-LOOK: the CC0 library's animals were drawn facing +x (the cat walked sideways down the street); the body is turned to face the way it walks */
  const size = new THREE.Vector3(), want = (m.height || (def.shape === "brute" ? 2.2 : def.shape === "imp" ? 1.3 : def.shape === "dragon" ? 1.9 : def.shape === "quadruped" ? 1.15 : 1.85)) * (def.scale || 1); box.getSize(size);
  const sc = want / Math.max(0.01, size.y), figH = want; inner.scale.multiplyScalar(sc); inner.position.y = -box.min.y * sc;
  /* the body is culled with the view again, by a sphere twice the size of its pose (a stride, a swing and a leap stay inside it): a crowd of foes and villagers behind the camera is not drawn */
  wrap.updateMatrixWorld(true); inner.traverse((o) => { if (!o.isSkinnedMesh) return; try { o.computeBoundingSphere(); if (o.boundingSphere && Number.isFinite(o.boundingSphere.radius) && o.boundingSphere.radius > 0) { o.boundingSphere.radius *= 2; o.frustumCulled = true; } } catch (e) { o.frustumCulled = false; } });
  const extra = (m.anims || []).map((u) => MODELS.get(u)).filter((e) => e && e.gltf).flatMap((e) => e.gltf.animations || []); // shared animation libraries for the same skeleton
  /* ANIM: the clips of the animation pack (public/anim/ual1.json), retargeted onto this skeleton, fill every move the model lacks (sprint, land, roll, punches, a jump start). */
  const own0 = [...(entry.gltf.animations || []), ...extra], ownNames = new Set(own0.map((x) => x.name)); let pkClips = []; try { pkClips = m.pack === false ? [] : pkAnimClipsFor(entry, inner).filter((x) => !ownNames.has(x.name)); } catch (e) { pkClips = []; }
  const mixer = new a.T.AnimationMixer(inner), clips = {}, all = [...own0, ...pkClips], named = (n) => all.find((x) => x.name === n);
  for (const [k, re] of Object.entries(CLIPS)) clips[k] = (PREF[k] || []).map(named).find(Boolean) || all.find((x) => re.test(x.name) && !(k !== "attack" && /pistol|rifle|gun|bow_/i.test(x.name))) || all.find((x) => re.test(x.name)) || null; /* a figure with a blade never stands in its pistol pose: a gun clip is only the last resort */ for (const k of Object.keys(PREF)) if (!clips[k]) clips[k] = PREF[k].map(named).find(Boolean) || null; if (!clips.idle && all.length) clips.idle = all.find((x) => !CLIPS.die.test(x.name) && !CLIPS.hurt.test(x.name) && !CLIPS.attack.test(x.name)) || all[0]; /* a figure with no idle of its own stands in a calm clip, never in its death */ for (const k of ["attack2", "attack3"]) if (!clips[k]) clips[k] = all.find((x) => new RegExp("attack_?" + k.slice(-1) + "$", "i").test(x.name)) || null;
  /* Jumps: the standard set (start, air, land) and the agile set (a light spring, a tucked hang, a crouched landing), so a character's jump can match its body */
  clips.jumpStart = named("Jump_Start"); clips.jumpN = named("NinjaJump_Idle_Loop"); clips.jumpStartN = named("NinjaJump_Start"); clips.landN = named("NinjaJump_Land");
  for (const [k, v] of Object.entries(m.clips || {})) { const cl = named(v); if (cl) clips[k] = cl; } // this character's own way of standing, walking and striking
  if (m.hide && m.hide.length) { const re = new RegExp(m.hide.join("|"), "i"); inner.traverse((o) => { if (o.isMesh && re.test(o.name)) o.visible = false; }); }
  const zombie = def.features && def.features.includes && def.features.includes("zombie"); if (zombie) { if (clips.zwalk) clips.walk = clips.run = clips.zwalk; if (clips.zidle) clips.idle = clips.zidle; if (clips.zattack) clips.attack = clips.zattack; }
  /* Two layers. The legs walk, run or stand on the base layer while an action (a strike, a cast, a throw, being hit) plays on
     the body above the hips, so a hero can swing a sword while running and the legs keep running. An action that needs the
     whole body (a roll, a fall, a strike from standing) takes the legs too. Changes of either layer blend over a moment. */
  const LOWER = /^(root|boneroot|hips?$|pelvis|thigh|calf|foot|ball|toe|leg|shin|[lr]_(thigh|calf|foot|toe|knee)|.*(upleg|leftleg|rightleg|foot|toe|hips))/i, WHOLE = /^(roll|die|knock|land|dance|open|dash|slide|kick|heavy|victory)$/;
  const split = (clip) => clip._sp || (clip._sp = { lo: new a.T.AnimationClip(clip.name + "#lo", clip.duration, clip.tracks.filter((t) => LOWER.test(t.name.split(".")[0]))), up: new a.T.AnimationClip(clip.name + "#up", clip.duration, clip.tracks.filter((t) => !LOWER.test(t.name.split(".")[0]))) });
  const clipOf = (name) => clips[name] || named(name) || (name === "run" ? clips.walk : name === "cast" || name === "shoot" || /^punch|^attack|^heavy|^hook/.test(name) ? clips.attack : name === "gunIdle" ? clips.idle : name === "hurt2" ? clips.hurt : name === "dash" ? clips.roll : null);
  const start = (clip, once, speed = 1) => { const x = mixer.clipAction(clip); x.reset(); x.setLoop(once ? a.T.LoopOnce : a.T.LoopRepeat, once ? 1 : Infinity); x.clampWhenFinished = !!once; x.enabled = true; x.timeScale = speed; x.setEffectiveWeight(0); x.play(); return x; };
  let c0 = null; const LY = { base: null, old: [], over: null, w: 0 }; let cur = null, curName = "", lastSwing = 0, lastFlash = 0, wasAir = false;
  /** The legs' state: idle, walk, run, jump, swim, gunIdle. */
  const base = (name) => { const clip = clipOf(name); if (!clip) return false; if (LY.base && LY.base.clip === clip) return true; if (LY.base) LY.old.push(LY.base);
    /* A gait that comes back while it is still fading out carries on from where it is. One clip is one action in the mixer, so starting it
       again and then letting the fading copy stop it froze the legs in place while the body moved: every slide after a quick stop and go. */
    const i = LY.old.findIndex((q) => q.clip === clip); if (i >= 0) { LY.base = LY.old.splice(i, 1)[0]; LY.base.name = name; return true; }
    const sp = split(clip); LY.base = { clip, name, lo: start(sp.lo), up: start(sp.up), w: LY.base ? 0 : 1 }; return true; };
  /** An action played once on top. whole takes the legs as well; cut ends it early, as a share of its length. */
  const over = (name, whole, speed = 1, cut = 1) => { const clip = clipOf(name); if (!clip) return false; if (LY.over) { LY.over.up.stop(); if (LY.over.lo) LY.over.lo.stop(); } const sp = split(clip); LY.over = { clip, name, whole: !!whole, up: start(sp.up, true, speed), lo: whole ? start(sp.lo, true, speed) : null, end: clip.duration * cut, hold: name === "die" }; LY.w = Math.max(LY.w, 0.15); cur = LY.over.up; curName = name; return true; };
  const busyOver = () => !!(LY.over && (LY.over.hold || LY.over.up.time < LY.over.end - 0.02));
  const layers = (dt) => { if (LY.base) { LY.base.w = Math.min(1, LY.base.w + dt / 0.2); if (!LY.base.lo.isRunning() || !LY.base.up.isRunning()) { LY.base.lo.paused = LY.base.up.paused = false; LY.base.lo.enabled = LY.base.up.enabled = true; LY.base.lo.play(); LY.base.up.play(); } } /* whatever stopped it, the gait under the body is always playing */ for (let i = LY.old.length - 1; i >= 0; i--) { const o = LY.old[i]; o.w -= dt / 0.2; if (o.w <= 0) { o.lo.stop(); o.up.stop(); LY.old.splice(i, 1); } }
    const on = busyOver(); LY.w = on ? Math.min(1, LY.w + dt / 0.08) : Math.max(0, LY.w - dt / 0.22); if (!on && LY.w <= 0 && LY.over) { LY.over.up.stop(); if (LY.over.lo) LY.over.lo.stop(); LY.over = null; }
    if (LY.over && LY.over.lo && LY.over.name !== "die") LY.legs = Math.max(0, Math.min(1, (LY.legs ?? 1) + (c0 && c0._gsNow > 0.5 ? -dt / 0.12 : dt / 0.2))); else LY.legs = 1; /* an action that takes the whole body gives the legs back the moment the body moves: feet never hold a pose while the ground passes under them */
    const ow = LY.over ? LY.w : 0, lw = LY.over && LY.over.lo ? ow * LY.legs : 0, sumOld = LY.old.reduce((t, o) => t + o.w, 0), bw = LY.base ? LY.base.w : 0, norm = 1 / Math.max(1e-3, bw + sumOld);
    if (LY.base) { LY.base.up.setEffectiveWeight(bw * norm * (1 - ow)); LY.base.lo.setEffectiveWeight(bw * norm * (1 - lw)); } for (const o of LY.old) { o.up.setEffectiveWeight(o.w * norm * (1 - ow)); o.lo.setEffectiveWeight(o.w * norm * (1 - lw)); }
    if (LY.over) { LY.over.up.setEffectiveWeight(ow); if (LY.over.lo) LY.over.lo.setEffectiveWeight(lw); } if (!LY.over) { cur = LY.base && LY.base.up; curName = LY.base ? LY.base.name : ""; } };
  const play = (name, once) => (once ? over(name, WHOLE.test(name)) : base(name));
  // A model with no skeleton and no clips (a generated figure) moves as a figurine: it hops, leans and waddles, and its legs and arms swing by bending the mesh itself. Winged shapes flap. Nothing here needs a rig.
  let fig = null; if (!all.length) { const limb = ["humanoid", "brute", "imp"].includes(def.shape || "humanoid") ? 1 : def.shape === "bat" || def.shape === "dragon" ? 2 : 0, u = { uPh: { value: 0 }, uAmt: { value: 0 }, uBox: { value: new THREE.Vector4(box.min.y, Math.max(0.001, size.y), (box.min.x + box.max.x) / 2, Math.max(0.001, size.x)) } }; fig = { u, atk: 0, baseY: inner.position.y, limb };
    const LEGS = "float fy = (transformed.y - uBox.x) / uBox.y; float sx = transformed.x - uBox.z; float side = sx < 0.0 ? -1.0 : 1.0; float leg = 1.0 - smoothstep(0.06, 0.40, fy); transformed.z += sin(uPh) * side * leg * uAmt * uBox.y * 0.15; float arm = smoothstep(0.17, 0.30, abs(sx) / uBox.w) * smoothstep(0.30, 0.44, fy) * (1.0 - smoothstep(0.62, 0.80, fy)); transformed.z -= sin(uPh) * side * arm * uAmt * uBox.y * 0.13;";
    const WINGS = "float sx = transformed.x - uBox.z; transformed.y += sin(uPh * 2.2) * (abs(sx) / uBox.w) * uBox.y * 0.45;";
    if (limb) inner.traverse((o) => { if (!o.isMesh) return; for (const mat of Array.isArray(o.material) ? o.material : [o.material]) { mat.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, u); sh.vertexShader = "uniform float uPh; uniform float uAmt; uniform vec4 uBox;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n" + (limb === 1 ? LEGS : WINGS)); }; mat.customProgramCacheKey = () => "fig" + limb; } }); }
  base("idle"); layers(1); mixer.update(0.02); let hand = null; inner.traverse((o) => { if (!hand && (o.isBone || o.type === "Bone") && chrIsRightHand(o.name)) hand = o; }); /* fixer 2: how the hand and the forearm lie at rest (idle, as posed just above), in the figure's own space. A weapon is laid by this whenever it is handed over; laid by the pose of the moment it arrived in (mid stride, mid blow), it hung down the arm at rest and read as a growth of the hand */ let restGrip = null; try { if (hand && hand.parent && (hand.parent.isBone || hand.parent.type === "Bone")) { wrap.updateWorldMatrix(true, true); const wq0 = wrap.getWorldQuaternion(new THREE.Quaternion()).invert(), hp0 = hand.getWorldPosition(new THREE.Vector3()); let fo0 = hand.parent; while (fo0.parent && (fo0.parent.isBone || fo0.parent.type === "Bone") && fo0.getWorldPosition(new THREE.Vector3()).distanceTo(hp0) < want * 0.04) fo0 = fo0.parent; const d0 = hp0.clone().sub(fo0.getWorldPosition(new THREE.Vector3())); if (d0.lengthSq() > 1e-10) restGrip = { d: d0.normalize().applyQuaternion(wq0), q: wq0.clone().multiply(hand.getWorldQuaternion(new THREE.Quaternion())), fo: fo0 }; } } catch (e) { restGrip = null; }
  /* A generated figure whose arms are fused to its body has hand bones that move no skin: a gun hung on such a bone floats in the air
     beside a still arm. Such a figure carries its weapon at the hip, held to the body, and its arms are never posed. */
  let stiffArms = false;
  if (hand) { const idx = new Set(); inner.traverse((o) => { if (o.isSkinnedMesh && o.skeleton) o.skeleton.bones.forEach((b, i) => { if (b === hand || b === hand.parent || (hand.parent && b === hand.parent.parent)) idx.add(i + ":" + o.uuid); }); });
    let w = 0, n = 0; inner.traverse((o) => { if (!o.isSkinnedMesh || !o.geometry.attributes.skinWeight) return; const si = o.geometry.attributes.skinIndex, sw = o.geometry.attributes.skinWeight; for (let i = 0; i < si.count; i += 3) { n++; for (let k = 0; k < 4; k++) if (idx.has(si.getComponent(i, k) + ":" + o.uuid)) w += sw.getComponent(i, k); } });
    if (n > 200 && w / n < 0.002) { stiffArms = true; const a = new THREE.Object3D(); a.position.set(-0.2, want * 0.52, 0.22); wrap.add(a); hand = a; } }
  const parts = { root: wrap }; if (hand) parts.handR = hand; let weapon = null; const ownRig = /rig-figure/.test((entry.gltf.asset && entry.gltf.asset.generator) || ""), QA = new THREE.Quaternion(), QB = new THREE.Quaternion(), EA = new THREE.Euler(); let AIM = null; if (ownRig) { const bones = {}; inner.traverse((o) => { if (o.isBone) bones[o.name] = o; }); if (bones.arm_r && bones.forearm_r && bones.hand_r && bones.arm_l && bones.forearm_l && bones.hand_l) AIM = { bones, ready: 1, d: null, look: 0, lt: null, feet: 0, fo: [0, 0], saved: [], legs: null, keep: [bones.arm_r, bones.forearm_r, bones.hand_r, bones.arm_l, bones.forearm_l, bones.hand_l].map((b) => [b, new THREE.Quaternion(), new THREE.Quaternion()]) }; }
  /* a figure rigged by the model maker (or an older library skeleton) aims a gun the same way: its arm bones go by other names */
  let libAim = false; if (!AIM && !stiffArms) { const lb = {}; inner.traverse((o) => { if (o.isBone) lb[o.name] = o; }); if (lb.R_Upperarm && lb.R_Forearm && lb.R_Hand && lb.L_Upperarm && lb.L_Forearm && lb.L_Hand) Object.assign(lb, { upperarm_r: lb.R_Upperarm, lowerarm_r: lb.R_Forearm, hand_r: lb.R_Hand, upperarm_l: lb.L_Upperarm, lowerarm_l: lb.L_Forearm, hand_l: lb.L_Hand, spine_01: lb.Spine01, spine_02: lb.Spine02 }); if (lb.upperarm_r && lb.lowerarm_r && lb.hand_r && lb.upperarm_l && lb.lowerarm_l && lb.hand_l) { const bones = { ...lb, arm_r: lb.upperarm_r, forearm_r: lb.lowerarm_r, arm_l: lb.upperarm_l, forearm_l: lb.lowerarm_l }; libAim = true;
    AIM = { bones, ready: 1, d: null, look: 0, lt: null, feet: 0, fo: [0, 0], saved: [], legs: null, keep: [bones.arm_r, bones.forearm_r, bones.hand_r, bones.arm_l, bones.forearm_l, bones.hand_l].map((b) => [b, new THREE.Quaternion(), new THREE.Quaternion()]) };
      AIM.spine = ["spine_01", "spine_02", "spine_03"].map((n) => lb[n]).filter(Boolean);
      const gc = clips.gunIdle; if (gc) { AIM.grip = []; for (const t of gc.tracks) { const mt = /^(.+)\.quaternion$/.exec(t.name), b = mt && lb[mt[1]]; if (b && /^(index|middle|ring|pinky|thumb)_0[123]_[lr]$/.test(mt[1])) AIM.grip.push([b, new THREE.Quaternion(t.values[0], t.values[1], t.values[2], t.values[3])]); } } } }
  /* Arms rigged here are placed by reach, in the world: two-bone reach for the shoulder, elbow and hand (the elbow bends toward a pole), so a
     hand lands exactly where it should and a barrel points exactly where the shot goes. Bones keep their length; nothing is guessed in angles. */
  const IKV = Array.from({ length: 9 }, () => new THREE.Vector3()), IKQ = new THREE.Quaternion(), IKM = new THREE.Matrix4(), ORIGIN = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  const pointDir = (bone, local, dir) => { bone.parent.updateWorldMatrix(true, false); bone.parent.getWorldQuaternion(IKQ).invert(); IKV[7].copy(dir).applyQuaternion(IKQ).normalize(); IKV[8].copy(local).normalize(); bone.quaternion.setFromUnitVectors(IKV[8], IKV[7]); bone.updateWorldMatrix(false, true); }, pointBone = (bone, child, dir) => pointDir(bone, child.position, dir);
  const reach = (up, lo, end, T, pole, vb) => { const S = up.getWorldPosition(IKV[0]), Lw = lo.getWorldPosition(IKV[1]), a = S.distanceTo(Lw), b = vb ? vb.len * a : Lw.distanceTo(end.getWorldPosition(IKV[2])), d = IKV[3].copy(T).sub(S); let L = d.length(); if (L < 1e-5 || a < 1e-5 || b < 1e-5) return; d.divideScalar(L); L = Math.min(Math.max(L, Math.abs(a - b) + 1e-3), (a + b) * 0.999);
    const ca = (a * a + L * L - b * b) / (2 * a * L), sa = Math.sqrt(Math.max(0, 1 - ca * ca)), pn = IKV[4].copy(pole).addScaledVector(d, -pole.dot(d)); if (pn.lengthSq() < 1e-6) pn.set(0, -1, 0); pn.normalize();
    const E = IKV[5].copy(d).multiplyScalar(a * ca).addScaledVector(pn, a * sa); pointBone(up, lo, E); const Tc = IKV[6].copy(S).addScaledVector(d, L); Tc.sub(lo.getWorldPosition(IKV[1])); if (vb) pointDir(lo, vb.dir, Tc); else pointBone(lo, end, Tc); };
  const AV = { fw: new THREE.Vector3(), side: new THREE.Vector3(), dir: new THREE.Vector3(), T: new THREE.Vector3(), H: new THREE.Vector3(), g: new THREE.Vector3(), pole: new THREE.Vector3(), tip: new THREE.Vector3(), hp: new THREE.Vector3(), s: new THREE.Vector3(), e: new THREE.Vector3(), q: new THREE.Quaternion(), low: new THREE.Quaternion() };
  const handLook = (dir, out) => { IKM.lookAt(dir, ORIGIN, UP); out.setFromRotationMatrix(IKM); hand.parent.updateWorldMatrix(true, false); return out.premultiply(hand.parent.getWorldQuaternion(IKQ).invert()); };
  const gunPose = (dt, swing) => { const B = AIM.bones, whole = !!(LY.over && LY.over.whole && LY.w > 0.05);
    inner.updateWorldMatrix(true, true); const fw = AV.fw.set(0, 0, 1).applyQuaternion(inner.getWorldQuaternion(QB)); fw.y = 0; if (fw.lengthSq() < 1e-6) fw.set(0, 0, 1); fw.normalize(); if (c.twistNow) fw.applyAxisAngle(UP, c.twistNow); /* the chest, not the hips, says where forward is */
    /* a target behind the chest is never aimed at through the body: the gun rides low until the body has turned */
    let behind = false; if (c.aimAt) { const wp = wrap.getWorldPosition(AV.hp), bx = c.aimAt.x - wp.x, bz = c.aimAt.z - wp.z, bl = Math.hypot(bx, bz); behind = bl > 0.5 && (bx * fw.x + bz * fw.z) / bl < -0.15; }
    const want = c.dead || whole || c.aimAt === false || behind ? 0 : 1; AIM.ready += (want - AIM.ready) * Math.min(1, dt * (want ? 14 : 8)); const r = AIM.ready;
    /* resting: the barrel rides low and forward, the arms keep the stride */
    AV.g.copy(fw).addScaledVector(UP, -0.95).normalize(); handLook(AV.g, AV.low); if (r < 0.01) { hand.quaternion.copy(AV.low); return; }
    for (const k of AIM.keep) k[1].copy(k[0].quaternion);
    const S = B.arm_r.getWorldPosition(AV.s), side = AV.side.copy(S).sub(B.arm_l.getWorldPosition(AV.e)); side.y = 0; if (side.lengthSq() < 1e-8) side.set(-fw.z, 0, fw.x); side.normalize();
    const T = c.aimAt ? AV.T.copy(c.aimAt) : AV.T.copy(S).addScaledVector(fw, 20); const dir = AV.dir.copy(T).sub(S); if (dir.lengthSq() < 0.25) dir.copy(fw); dir.normalize();
    /* the shoulder turns no further than the body allows: past it the aim is held at the edge */ const hd = Math.hypot(dir.x, dir.z) || 1e-6, cosY = (dir.x * fw.x + dir.z * fw.z) / hd; if (cosY < 0.5) { const sx = fw.x * 0.5 + (dir.x / hd - fw.x * cosY), sz = fw.z * 0.5 + (dir.z / hd - fw.z * cosY), l = Math.hypot(sx, sz) || 1; dir.x = (sx / l) * hd; dir.z = (sz / l) * hd; }
    dir.y = Math.max(-0.82, Math.min(0.82, dir.y)); dir.normalize(); if (!AIM.d) AIM.d = dir.clone(); else AIM.d.lerp(dir, Math.min(1, dt * 22)).normalize();
    const kick = Math.max(0, swing || 0) * 0.22, D = AV.g.copy(AIM.d).addScaledVector(UP, kick).normalize();
    const el = B.forearm_r.getWorldPosition(AV.e), a = S.distanceTo(el) + el.distanceTo(B.hand_r.getWorldPosition(AV.H));
    const longGun = libAim && /rifle|sniper|shotgun|smg/.test(c.weaponType || ""), out = longGun ? 0.6 : 0.86; /* a long gun is shouldered: the grip hand sits near the chest so the other hand can reach the barrel */
    const Ht = AV.H.copy(S).addScaledVector(D, a * (out - kick * 0.4)).addScaledVector(side, -a * (longGun ? 0.02 : 0.12)).addScaledVector(UP, -a * (longGun ? 0.1 : 0.04)); reach(B.arm_r, B.forearm_r, B.hand_r, Ht, AV.pole.copy(side).multiplyScalar(0.7).addScaledVector(UP, -1));
    const hp = B.hand_r.getWorldPosition(AV.hp), aimLine = T.distanceTo(hp) > 2.5 ? AV.tip.copy(T).sub(hp).normalize() : AV.tip.copy(D); aimLine.addScaledVector(UP, kick).normalize(); handLook(aimLine, AV.q); hand.quaternion.copy(AV.q); hand.updateWorldMatrix(false, true);
    /* the other hand holds the barrel under the front */ if (c.tip) { const tip = c.tip.getWorldPosition(AV.tip); B.hand_r.getWorldPosition(AV.hp);
      if (libAim) { /* as far along the barrel as the arm really reaches, so the hand lands on the gun instead of stopping short beside it */ const g = tip.sub(AV.hp), L = g.length() || 1; g.divideScalar(L); const Sl = B.arm_l.getWorldPosition(AV.e), w = AV.s.copy(AV.hp).sub(Sl), R = a * 0.9, wg = w.dot(g), disc = wg * wg - w.lengthSq() + R * R, far = disc > 0 ? -wg + Math.sqrt(disc) : -wg; const sup = AV.hp.addScaledVector(g, Math.max(0.1, Math.min(0.42 * L, far))).addScaledVector(UP, -0.02); reach(B.arm_l, B.forearm_l, B.hand_l, sup, AV.pole.copy(side).multiplyScalar(-0.8).addScaledVector(UP, -1)); }
      else { const sup = AV.hp.lerp(tip, 0.42).addScaledVector(UP, -0.03 * a); reach(B.arm_l, B.forearm_l, B.hand_l, sup, AV.pole.copy(side).multiplyScalar(-0.8).addScaledVector(UP, -1)); } }
    if (r < 0.999) for (const k of AIM.keep) k[0].quaternion.slerpQuaternions(k[0] === hand ? AV.low : k[1], k[0].quaternion, r);
  };
  /* The chest turned on the hips: the legs go where the body moves while the chest, the head and the gun stay on the aim. */
  const TQ = new THREE.Quaternion(), TQ2 = new THREE.Quaternion();
  const twistPose = (ang) => { c.twistNow = 0; if (!AIM || !AIM.spine || !AIM.spine.length || Math.abs(ang) < 0.01) return; ang = Math.max(-1.75, Math.min(1.75, ang)); c.twistNow = ang; const q = TQ.setFromAxisAngle(UP, ang / AIM.spine.length);
    for (const b of AIM.spine) { keepB(b); b.parent.updateWorldMatrix(true, false); const pw = b.parent.getWorldQuaternion(QB); b.quaternion.premultiply(pw).premultiply(q).premultiply(TQ2.copy(pw).invert()); b.updateWorldMatrix(false, true); } };
  /* Fingers closed round the grip, taken from the library's own gun stance. */
  const gripPose = () => { if (!AIM || !AIM.grip) return; for (const [b, q] of AIM.grip) { keepB(b); b.quaternion.copy(q); } };
  /* The slide watch (on only while a test asks for it with globalThis.__PROMIS_SLIP = { d: 0, t: 0, m: 0, s: 0 }): for every figure on the move
     it adds up m, the time moving; s, the part of it the feet did not move at all; t, the time a foot was planted; d, how far planted feet
     travelled over the ground. Frozen legs show as s / m near 1, legs at the wrong pace as d / t well above 0. */
  let FEET = null; { const fb = {}; inner.traverse((o) => { if (o.isBone && /^(ball|foot)_[lr]$/.test(o.name)) fb[o.name] = o; }); const L = fb.ball_l || fb.foot_l, R = fb.ball_r || fb.foot_r; if (L && R) FEET = [{ b: L, p: new THREE.Vector3(), q: new THREE.Vector3(), lo: 9, hi: -9, was: false }, { b: R, p: new THREE.Vector3(), q: new THREE.Vector3(), lo: 9, hi: -9, was: false }]; }
  const SW = new THREE.Vector3(), slipWatch = (dt, gs, air, x) => { const S = globalThis.__PROMIS_SLIP, on = gs > 1 && !air && !(x && (x.drive || x.swim || x.climb)) && !(c.dead > 0), gp = wrap.getWorldPosition(SW); let rel = 0;
    for (const f of FEET) { f.b.getWorldPosition(f.p); const y = f.p.y - gp.y; f.lo = Math.min(f.lo + dt * 0.05, y); f.hi = Math.max(f.hi - dt * 0.05, y); const low = y < f.lo + Math.max(0.02, (f.hi - f.lo) * 0.14);
      if (on && f.seen) { rel += Math.hypot(f.p.x - gp.x - f.rx, f.p.z - gp.z - f.rz) + Math.abs(y - f.ry); const step = Math.hypot(f.p.x - f.q.x, f.p.z - f.q.z); if (low && f.was && f.hi - f.lo > 0.05 && step < 0.6 /* not a teleport */ && gs > 2.6 /* at a steady gait, not while starting or stopping */) { S.d += step; S.t += dt; } }
      f.was = low; f.q.copy(f.p); f.rx = f.p.x - gp.x; f.rz = f.p.z - gp.z; f.ry = y; f.seen = true; }
    if (on) { S.m += dt; if (rel / Math.max(1e-4, dt) < 0.3) S.s += dt; } };
  /* What the hand-placed bones were before this frame's touch: put back before the clips play, so a bone no clip moves never drifts. */
  const keepB = (b, pos) => { AIM.saved.push([b, pos ? b.position.clone() : b.quaternion.clone(), !!pos]); }, restoreB = () => { for (const [b, v, pos] of AIM.saved) (pos ? b.position : b.quaternion).copy(v); AIM.saved.length = 0; };
  /* The legs: a figure rigged here has no foot bone, so the sole is found once from the bind pose (the line from hip through knee, carried
     down to the bottom of the mesh) and each frame each sole is set onto the ground under it, the hips sinking as far as the lower foot needs. */
  if (AIM && AIM.bones.leg_l && AIM.bones.shin_l && AIM.bones.leg_r && AIM.bones.shin_r) { let sk = null; inner.traverse((o) => { if (!sk && o.isSkinnedMesh) sk = o; });
    if (sk) { const S = sk.skeleton, at = (b) => { const i = S.bones.indexOf(b); return i < 0 ? null : new THREE.Matrix4().copy(S.boneInverses[i]).invert(); }; sk.geometry.computeBoundingBox(); const sole = sk.geometry.boundingBox.min.y;
      const side = (leg, shin) => { const mh = at(leg), mk = at(shin); if (!mh || !mk) return null; const h = new THREE.Vector3().setFromMatrixPosition(mh), k = new THREE.Vector3().setFromMatrixPosition(mk), dir = k.clone().sub(h); const up = h.distanceTo(k); if (dir.y > -1e-3 || up < 1e-5) return null; dir.normalize(); const t = (k.y - sole) / -dir.y; return { leg, shin, dir, len: t / up }; };
      const l = side(AIM.bones.leg_l, AIM.bones.shin_l), r = side(AIM.bones.leg_r, AIM.bones.shin_r); if (l && r) AIM.legs = [l, r]; } }
  const FV = Array.from({ length: 6 }, () => new THREE.Vector3()), FQ = new THREE.Quaternion();
  const soleOf = (L, out) => { const k = L.shin.getWorldPosition(out), a = L.leg.getWorldPosition(FV[5]).distanceTo(k); return out.add(FV[4].copy(L.dir).applyQuaternion(L.shin.getWorldQuaternion(FQ)).multiplyScalar(L.len * a)); };
  /* The hips never drop far below where they stand in an ordinary walk: a clip or a pose meant for another body cannot sink the figure into
     the ground. Lying down (dying), rolling, sitting, swimming and whole-body actions are their own poses and are left alone. */
  const hipsFloor = (st, air, x) => { const hips = AIM.bones.hips; if (!hips || c.dead || (x && (x.swim || x.drive || x.climb)) || (LY.over && LY.over.whole && LY.w > 0.05)) return; hips.updateWorldMatrix(true, false); const s = wrap.getWorldScale(FV[3]).y || 1, hy = (hips.getWorldPosition(FV[0]).y - wrap.getWorldPosition(FV[1]).y) / s;
    if (!air && /^(idle|gunIdle|walk|run|sprint)$/.test(st) && !(LY.over && LY.w > 0.05)) AIM.hipsRest = Math.max(AIM.hipsRest || 0, hy); const lo = (AIM.hipsRest || 0) * 0.62; if (!lo || hy >= lo) return;
    keepB(hips, true); const ps = hips.parent.getWorldScale(FV[3]).y || 1; FV[3].set(0, ((lo - hy) * s) / ps, 0).applyQuaternion(hips.parent.getWorldQuaternion(FQ).invert()); hips.position.add(FV[3]); hips.updateWorldMatrix(false, true); };
  /* flinch: the spine (and a little the head) turned about the line across the blow, so the chest goes back from a blow in front, forward
     from one behind, sideways from the sides; it snaps in and settles in about a third of a second. Any rig with a spine. */
  const flinchPose = (dt) => { c.flinchT = Math.max(0, c.flinchT - dt / 0.34); const t = 1 - c.flinchT, env = t < 0.18 ? t / 0.18 : Math.pow(c.flinchT / 0.82, 1.6), ang = env * 0.5 * (c.flinchP || 1); if (ang < 0.004) return;
    const chain = (AIM.spine && AIM.spine.length ? AIM.spine : [AIM.bones.spine]).filter(Boolean), head = AIM.bones.head; if (!chain.length) return; FV[6] = FV[6] || new THREE.Vector3(); const ax = FV[6].set(c.flinchZ, 0, -c.flinchX); if (ax.lengthSq() < 1e-6) return; ax.normalize();
    const each = (b, a) => { keepB(b); b.parent.updateWorldMatrix(true, false); const pw = b.parent.getWorldQuaternion(QA), q = QB.setFromAxisAngle(ax, a); const loc = pw.clone().invert().multiply(q).multiply(pw); b.quaternion.premultiply(loc); b.updateWorldMatrix(false, true); };
    chain.forEach((b) => each(b, ang / chain.length)); if (head) each(head, -ang * 0.35); };
  const feetPose = (dt, air, x) => { const legs = AIM.legs, g = c.groundAt, whole = !!(LY.over && LY.over.whole && LY.w > 0.05), on = g && !air && !(x && (x.swim || x.drive || x.climb)) && !whole && !c.dead ? 1 : 0; AIM.feet += (on - AIM.feet) * Math.min(1, dt * 10); if (AIM.feet < 0.01 || !legs || !g) return;
    inner.updateWorldMatrix(true, true); const rootY = wrap.getWorldPosition(FV[0]).y, fw = FV[1].set(0, 0, 1).applyQuaternion(inner.getWorldQuaternion(QB)); fw.y = 0; fw.normalize();
    let drop = 0; legs.forEach((L, i) => { const f = soleOf(L, FV[2]), gy = g(f.x, f.z, rootY + 0.7), off = Math.abs(gy - rootY) > 0.6 ? 0 : Math.max(-0.45, Math.min(0.45, gy - rootY)); AIM.fo[i] += (off - AIM.fo[i]) * Math.min(1, dt * 16); drop = Math.min(drop, AIM.fo[i]); });
    const w = AIM.feet, hips = AIM.bones.hips; if (hips && drop < -1e-3) { keepB(hips, true); hips.parent.updateWorldMatrix(true, false); const s = hips.parent.getWorldScale(FV[3]).y || 1; FV[3].set(0, (drop * w) / s, 0).applyQuaternion(hips.parent.getWorldQuaternion(FQ).invert()); hips.position.add(FV[3]); hips.updateWorldMatrix(false, true); }
    legs.forEach((L, i) => { const want = (AIM.fo[i] - drop) * w; if (Math.abs(want) < 0.004) return; keepB(L.leg); keepB(L.shin); const f = soleOf(L, FV[2]); f.y += want; reach(L.leg, L.shin, null, f, FV[3].copy(fw).addScaledVector(UP, 0.1), L); }); };
  /* The head, and a little of the chest, turn toward what the figure looks at, within what a neck allows. */
  const lookPose = (dt) => { const B = AIM.bones, whole = !!(LY.over && LY.over.whole && LY.w > 0.05), want = c.lookAt && !whole && !c.dead ? 1 : 0; if (c.lookAt) AIM.lt = (AIM.lt || new THREE.Vector3()).copy(c.lookAt); AIM.look += (want - AIM.look) * Math.min(1, dt * 7); if (AIM.look < 0.01 || !AIM.lt || !B.head || !B.spine) return;
    inner.updateWorldMatrix(true, true); const fw = FV[1].set(0, 0, 1).applyQuaternion(inner.getWorldQuaternion(QB)); fw.y = 0; fw.normalize(); const hp = B.head.getWorldPosition(FV[0]), d = FV[2].copy(AIM.lt).sub(hp); if (d.lengthSq() < 0.04) return; d.normalize();
    const yaw = Math.max(-1.2, Math.min(1.2, Math.atan2(fw.z * d.x - fw.x * d.z, fw.x * d.x + fw.z * d.z))), pitch = Math.max(-0.2, Math.min(0.45, Math.asin(Math.max(-1, Math.min(1, d.y))))) /* a look down at the ground ahead stays a glance: the head never bows over */, cy = Math.cos(yaw), sy = Math.sin(yaw);
    const hx = fw.x * cy + fw.z * sy, hz = fw.z * cy - fw.x * sy; d.set(hx * Math.cos(pitch), Math.sin(pitch), hz * Math.cos(pitch));
    for (const [b, k] of [[B.spine, 0.3], [B.head, 0.75]]) { keepB(b); const q = b.getWorldQuaternion(FQ), f = FV[3].set(0, 0, 1).applyQuaternion(q); f.y *= 0.0001; if (f.lengthSq() < 1e-6) continue; f.normalize(); const dd = FV[4].copy(d); const dq = new THREE.Quaternion().setFromUnitVectors(f, dd); dq.slerp(IDQ, 1 - k * AIM.look); q.premultiply(dq); b.parent.updateWorldMatrix(true, false); b.quaternion.copy(q.premultiply(b.parent.getWorldQuaternion(new THREE.Quaternion()).invert())); b.updateWorldMatrix(false, true); } };
  const IDQ = new THREE.Quaternion();
  /* Upright: a clip made for one body can bend another one over. However the clip leans, the line from hips to head stays within a
     few degrees of upright for the pace (more in a sprint, more in a swing), and the spine takes back the rest. */
  const UV = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], UQ = new THREE.Quaternion(), UPQ = new THREE.Quaternion();
  /* The line from the hips to the head is held near a target: upright when standing, leaning into the run as the body goes faster
     (an anime sprint leans hard), never back. maxDeg is how far the clip may stray from that target; leanDeg is the forward lean. */
  /* climbing a wall: the hands reach up it in turn, each to above the shoulder and a little into the wall, faster as the body climbs faster */
  const CLV = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const climbArms = (dt, v) => { const B = AIM.bones; AIM.ct = (AIM.ct || 0) + dt * (0.6 + Math.abs(v) * 2.4); inner.updateWorldMatrix(true, true); const fw = CLV[0].set(0, 0, 1).applyQuaternion(wrap.getWorldQuaternion(UPQ)); fw.y = 0; fw.normalize();
    for (const [s, ph] of [["l", 0], ["r", Math.PI]]) { const a = B["arm_" + s], f = B["forearm_" + s], h = B["hand_" + s]; if (!a || !f || !h) continue; const S = a.getWorldPosition(CLV[1]), E = f.getWorldPosition(CLV[2]), Hn = h.getWorldPosition(CLV[3]), L = S.distanceTo(E) + E.distanceTo(Hn), p = Math.sin(AIM.ct * Math.PI + ph);
      const T = CLV[4].copy(S).addScaledVector(UP, L * (0.5 + 0.32 * p)).addScaledVector(fw, L * 0.42); reach(a, f, h, T, CLV[2].copy(fw).multiplyScalar(-1).addScaledVector(UP, -0.6)); } };
  const uprightPose = (maxDeg, leanDeg = 0) => { const B = AIM.bones; if (!B.hips || !B.spine || !B.head || c.dead > 0 || (LY.over && LY.over.whole && LY.w > 0.05)) return; for (let pass = 0; pass < 3; pass++) { inner.updateWorldMatrix(true, true);
    const h = B.hips.getWorldPosition(UV[0]), v = B.head.getWorldPosition(UV[1]).sub(h), L = v.length(); if (L < 1e-4) return; v.divideScalar(L);
    const fw = UV[3].set(0, 0, 1).applyQuaternion(wrap.getWorldQuaternion(UPQ)); fw.y = 0; if (fw.lengthSq() < 1e-8) fw.set(0, 0, 1); fw.normalize(); const la = (leanDeg * Math.PI) / 180, T = UV[4].set(fw.x * Math.sin(la), Math.cos(la), fw.z * Math.sin(la));
    const ang = Math.acos(Math.max(-1, Math.min(1, v.dot(T)))), max = (maxDeg * Math.PI) / 180; if (ang <= max) return;
    const axis = UV[2].crossVectors(v, T); /* turning about v x T brings v toward the target */ if (axis.lengthSq() < 1e-8) return; axis.normalize(); UQ.setFromAxisAngle(axis, ang - max); keepB(B.spine); const q = B.spine.getWorldQuaternion(FQ).premultiply(UQ); B.spine.parent.updateWorldMatrix(true, false); B.spine.quaternion.copy(q.premultiply(B.spine.parent.getWorldQuaternion(UPQ).invert())); B.spine.updateWorldMatrix(false, true); } }; /* the spine bends above the hips, so a few short passes settle the whole line */
  const CQ = [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion()], CV = new THREE.Vector3(), CU = new THREE.Vector3();
  const carryPose = (dt) => { const acting = !!(LY.over && LY.w > 0.05) || c.dead > 0, a0 = AIM.carry == null ? 1 : AIM.carry; AIM.carry = a0 + ((acting ? 0 : 1) - a0) * Math.min(1, dt * (acting ? 18 : 6)); if (AIM.carry < 0.01) return;
    inner.updateWorldMatrix(true, true); const fw = FV[1].set(0, 0, 1).applyQuaternion(inner.getWorldQuaternion(QB)); fw.y = 0; fw.normalize(); const side = AIM.bones.arm_r.getWorldPosition(FV[2]).sub(AIM.bones.arm_l.getWorldPosition(FV[3])); side.y = 0; if (side.lengthSq() < 1e-8) side.set(-fw.z, 0, fw.x); side.normalize();
    const staff = c.weaponType === "staff" || c.weaponKind === "magic", D = staff ? CV.copy(UP).addScaledVector(fw, 0.28).normalize() : CV.copy(fw).multiplyScalar(0.72).addScaledVector(UP, 0.68).addScaledVector(side, 0.12).normalize(); /* a blade rides in a ready guard: forward and up, the tip clear of the ground and of the body */
    IKM.lookAt(D, ORIGIN, staff ? CU.copy(fw).negate() : UP); const target = CQ[0].setFromRotationMatrix(IKM);
    weapon.updateWorldMatrix(true, false); const rel = CQ[1].copy(hand.getWorldQuaternion(CQ[2])).invert().multiply(weapon.getWorldQuaternion(QA)); /* the weapon's turn inside the hand */
    hand.parent.updateWorldMatrix(true, false); const want = target.multiply(rel.invert()).premultiply(hand.parent.getWorldQuaternion(CQ[2]).invert()); hand.quaternion.slerp(want, AIM.carry); hand.updateWorldMatrix(false, true); };
  /* FIX-GRIP: a weapon or tool is held, not hung. Whatever the rig (made here, retargeted, a library body with short legs), when the hand that
     holds it hangs below about six tenths of the shoulder's height, the upper arm and the forearm are bent by a two-bone reach in the world so
     the hand comes up to the hip or waist of this very body and a little forward, the elbow toward the back. It eases out for a drive, a climb or a swim
     and stays mostly on through a blow, and it only ever lifts: a hand already held higher is left alone. */
  const HLV = Array.from({ length: 10 }, () => new THREE.Vector3()), HLQ = [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion()]; let holdW = 1, holdUp, holdOn = false;
  const turnTo = (bone, from, to) => { if (from.lengthSq() < 1e-10 || to.lengthSq() < 1e-10) return; const q = HLQ[0].setFromUnitVectors(from.normalize(), to.normalize()); bone.parent.updateWorldMatrix(true, false); const pw = bone.parent.getWorldQuaternion(HLQ[1]), bw = HLQ[2].copy(pw).multiply(bone.quaternion).premultiply(q); bone.quaternion.copy(pw.invert().multiply(bw)); bone.updateWorldMatrix(false, true); };
  const holdLift = (dt, x) => { holdOn = false; const fo = restGrip && restGrip.fo; if (!fo || !hand) return;
    if (holdUp === undefined) { holdUp = null; let u = fo.parent; const fp = fo.getWorldPosition(HLV[0]); while (u && u.parent && (u.parent.isBone || u.parent.type === "Bone") && u.getWorldPosition(HLV[1]).distanceTo(fp) < want * 0.04) u = u.parent; if (u && (u.isBone || u.type === "Bone")) holdUp = u; }
    const up = holdUp; if (!up) return; const off = c.dead > 0 || !!(x && (x.drive || x.climb || x.swim)), blow = !!(LY.over && LY.w > 0.05), tw = off ? 0 : blow ? 0.85 : 1; holdW += (tw - holdW) * Math.min(1, dt * (off ? 18 : 12)); if (holdW < 0.01) return; /* a blow keeps most of the lift: the clip swings the arm higher anyway, and a hand never drops to the feet between blows */
    wrap.updateWorldMatrix(true, true); const base = wrap.getWorldPosition(HLV[2]).y, S = up.getWorldPosition(HLV[3]), E = fo.getWorldPosition(HLV[4]), H = hand.getWorldPosition(HLV[5]), goal = base + (S.y - base) * 0.62; if (S.y <= base || H.y >= goal) return;
    const a = S.distanceTo(E), b = E.distanceTo(H); if (a < 1e-5 || b < 1e-5) return; if (AIM) { keepB(up); keepB(fo); }
    const fw = HLV[6].set(0, 0, 1).applyQuaternion(wrap.getWorldQuaternion(HLQ[0])); fw.y = 0; if (fw.lengthSq() < 1e-8) fw.set(0, 0, 1); fw.normalize();
    const T = HLV[7].copy(H); T.y += (goal - H.y) * holdW; T.addScaledVector(fw, (a + b) * 0.05 * holdW); const d = HLV[8].copy(T).sub(S); let L = d.length(); if (L < 1e-5) return; d.divideScalar(L); L = Math.min(Math.max(L, Math.abs(a - b) + 1e-3), (a + b) * 0.999);
    const ca = (a * a + L * L - b * b) / (2 * a * L), sa = Math.sqrt(Math.max(0, 1 - ca * ca)), pn = HLV[9].copy(fw).negate().addScaledVector(UP, -0.5); pn.addScaledVector(d, -pn.dot(d)); if (pn.lengthSq() < 1e-6) pn.set(0, -1, 0); pn.normalize();
    const Ew = HLV[0].copy(S).addScaledVector(d, a * ca).addScaledVector(pn, a * sa); turnTo(up, HLV[1].copy(E).sub(S), Ew.sub(S));
    const E2 = fo.getWorldPosition(HLV[4]), H2 = hand.getWorldPosition(HLV[5]), Tc = HLV[1].copy(S).addScaledVector(d, L); turnTo(fo, H2.sub(E2), Tc.sub(E2)); holdOn = holdW > 0.3; };
  /* ANIM: the speed at which each gait's planted foot passes under the body, measured on this very skeleton once per model (model units a second). The
     clip then plays at ground speed / that speed, so the foot stays where it was put whatever the body's size or the clip's own pace. */
  const mps = (entry._pkMps ||= new Map()); let mRig = null; const strideOf = (clip) => { if (!clip) return 0; if (!mps.has(clip.name)) { let v = 0; try { if (!mRig) mRig = pkAnimRig(entry.gltf.scene); if (mRig && mRig.ok) v = pkAnimMeasureSpeed(entry.gltf.scene, clip, mRig); } catch (e) { v = 0; } mps.set(clip.name, v); } return mps.get(clip.name) * inner.scale.y; };
  for (const k of ["walk", "run", "sprint"]) strideOf(clips[k]);
  /* ANIM: feet on uneven ground for every figure on a humanoid skeleton not rigged here (the rig made here has its own feetPose): the rest of the
     skeleton as measured on the model, laid on this figure's own bones */
  let pkLive = null; const PKF = { st: {}, undo: null, w: 0 }; const liveRig = () => { if (pkLive !== null) return pkLive; pkLive = false; try { if (!mRig) mRig = pkAnimRig(entry.gltf.scene); if (mRig && mRig.ok) { const bs = []; inner.traverse((o) => { if (o.isBone) bs.push(o); }); if (bs.length === mRig.bones.length) pkLive = { ...mRig, root: inner, bones: bs }; } } catch (e) { pkLive = false; } return pkLive; };
  const pkFeet = (dt, air, x) => { const g = c.groundAt, whole = !!(LY.over && LY.over.whole && LY.w > 0.05), on = g && !air && !(x && (x.swim || x.drive || x.climb || x.fly)) && !whole && !(c.dead > 0) ? 1 : 0; PKF.w += (on - PKF.w) * Math.min(1, dt * 10); if (PKF.w < 0.01 || !g) return; const r = liveRig(); if (!r) return;
    inner.updateWorldMatrix(true, true); const y0 = wrap.getWorldPosition(FV[0]).y, res = pkAnimFootIK(r, (fx, fz) => g(fx, fz, y0 + 0.7), { baseY: y0, weight: PKF.w, state: PKF.st, dt }); PKF.undo = res.undo; PKF.last = res; };
  const strideTs = (clip, gs, fb) => { const v = strideOf(clip); return v > 0.05 ? gs / v : fb; };
  /* ANIM: moves by name or written as data (pkAnimAuthor), played on the figure's own layers */
  const anim = { list: () => all.map((x) => x.name), play(name, o = {}) { if (typeof name !== "string") return false; const cl = named(name) || clips[name]; if (!cl) return false; clips["@" + cl.name] = cl; return o.loop ? base("@" + cl.name) : over("@" + cl.name, o.layer !== "upper" && !(cl.userData && cl.userData.layer === "upper"), o.speed || 1); },
    define(spec) { const r = pkAnimAuthor(spec); if (!r.ok) return r; const rig = pkAnimRig(entry.gltf.scene); if (!rig || !rig.ok) return { ok: false, errors: ["this body has no humanoid skeleton"] }; const cl = pkAnimRetarget(rig, r.clip); if (!cl) return { ok: false, errors: ["the move could not be laid on this body"] }; cl.userData.layer = r.clip.layer; const i = all.findIndex((x) => x.name === cl.name); if (i >= 0) all.splice(i, 1); all.push(cl); return { ok: true, errors: [], name: cl.name, dur: cl.duration }; } };
  const c = { anim, /** A blow from (fromX, fromZ) bends the body away from it; p is how hard (0.5 light, 1 a cut, 1.5 a heavy blow). */ flinch(fromX, fromZ, p = 1) { const g = c.group.position; let dx = g.x - fromX, dz = g.z - fromZ; const l = Math.hypot(dx, dz); if (l < 1e-4) { dx = -Math.sin(c.group.rotation.y); dz = -Math.cos(c.group.rotation.y); } else { dx /= l; dz /= l; } c.flinchX = dx; c.flinchZ = dz; c.flinchT = 1; c.flinchP = Math.min(2, p); }, flinchT: 0, clips, debug: () => ({ clips: Object.fromEntries(Object.entries(clips).map(([k, v]) => [k, v && v.name])), cur: curName, time: cur && +cur.time.toFixed(2), w: cur && cur.getEffectiveWeight(), tracks: (clips.walk || {}).tracks?.map((t) => t.name) }), group: wrap, parts, kind: "model", height: want, radius: Math.max(0.3, Math.min(1.2, Math.max(size.x, size.z) * sc * 0.4)), body: Math.max(0.3, Math.max(size.x, size.z) * sc * 0.42), hover: 0, t: 0, flash: 0, dead: 0, combo: 0, weaponKind: "", weaponType: "", tip: null, aimAt: null, lookAt: null, groundAt: null, get aimReady() { return AIM && c.weaponKind === "gun" ? AIM.ready : 1; },
    setWeapon(w) { if (weapon && weapon.parent) weapon.parent.remove(weapon); weapon = null; c.tip = null; c.weaponKind = w ? w.cls : ""; c.weaponType = w ? w.kind : ""; if (w && hand && w.kind !== "fists" && m.weapons !== false && !(OWN_FIG.test(m.url || "") && !(w.model && w.model.url))) { weapon = weaponModel(w); hand.updateWorldMatrix(true, false); const ws = hand.getWorldScale(new THREE.Vector3()).x / Math.max(1e-6, wrap.getWorldScale(new THREE.Vector3()).x); weapon.scale.setScalar(1 / Math.max(1e-4, ws)); hand.add(weapon);
        /* fixer 2: a weapon is never longer than the one who holds it can carry in one hand. On a made hero (the model maker's own skeleton, bones of any scale) the engine's hammer
           came out as long as the hero is tall and read as a growth on the arm: whatever the rig, the weapon as it is in the world is measured and brought to at most 0.6 of the holder's height. */
        try { weapon.updateWorldMatrix(true, true); const wl = new THREE.Box3().setFromObject(weapon).getSize(new THREE.Vector3()).length(), hh = (m.height || 1.8) * (wrap.parent ? wrap.parent.getWorldScale(new THREE.Vector3()).y : 1), cap = hh * (/spear|staff|halberd|lance/.test(String(w.kind)) ? 0.95 : 0.6); c.weaponLen = wl; if (isFinite(wl) && wl > cap * 1.08 && hh > 0.2) { weapon.scale.multiplyScalar(cap / wl); c.weaponLen = cap; c.weaponFitted = wl; } } catch (e) {}
        /* a figure rigged here carries a blade low, as an extension of the forearm tipped well forward: it swings with the arm, the tip
           stays ahead of the feet and it never crosses the body. The forearm's direction is where the hand sits from the elbow at rest. */
        if (ownRig && weapon.userData.held && hand.position.lengthSq() > 1e-8) { const d = hand.position.clone().normalize(), b = d.multiplyScalar(Math.cos(1.05)).add(new THREE.Vector3(0, 0, Math.sin(1.05))).normalize(); weapon.userData.held.rotation.set(0, 0, 0); if (weapon.userData.upright) weapon.userData.upright.rotation.x = Math.PI / 2; /* a drawn staff stands along y: it is laid along the grip like the rest */ weapon.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), b); }
        /* a figure rigged elsewhere (the model maker's own skeleton) has hand bones turned any way: the weapon is laid in the world instead, at
           rest, the same way: along the forearm tipped well forward, head or tip ahead of the feet, never up behind the shoulder */
        else if (!ownRig && weapon.userData.held && hand.isBone && hand.parent && hand.parent.isBone) { weapon.userData.held.rotation.set(0, 0, 0); if (weapon.userData.upright) weapon.userData.upright.rotation.x = Math.PI / 2;
          if (restGrip) { /* fixer 2: by the rest pose, in the figure's own space: the grip stands 70 degrees off the forearm toward the front, so at rest the tip is ahead of the hand and a little down, clear of the leg; a forearm that already points ahead at rest carries it ahead and a little up */ const dl = restGrip.d.clone(); if (Math.abs(dl.z) > 0.75) dl.set(0, 0.35, 0); else { dl.z = 0; dl.normalize(); } const bl = dl.multiplyScalar(Math.cos(1.22)).add(new THREE.Vector3(0, 0, Math.sin(1.22))).normalize(); weapon.quaternion.copy(restGrip.q.clone().invert().multiply(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), bl))); c.tip = weapon.userData.tip; return; }
          const hp = hand.getWorldPosition(new THREE.Vector3()), ep = hand.parent.getWorldPosition(new THREE.Vector3()), d = hp.sub(ep); if (d.lengthSq() < 1e-10) d.set(0, -1, 0); d.normalize(); const fw = new THREE.Vector3(0, 0, 1).applyQuaternion(wrap.getWorldQuaternion(new THREE.Quaternion())).normalize();
          const b = d.multiplyScalar(Math.cos(1.05)).add(fw.multiplyScalar(Math.sin(1.05))).normalize(), qw = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), b); weapon.quaternion.copy(hand.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(qw)); }
        c.tip = weapon.userData.tip; } },
    /** A one-off action the game asks for: "roll", "throw", "consume", "open", "knock", "dash", "dance". Says whether the figure has it. */
    act(name, speed = 1, whole) { if (fig || c.dead) return false; return !!clipOf(name) && over(name, whole ?? WHOLE.test(name), speed); },
    /** front MOTION: plays a named motion (engine/src/3m-motion.js), with the figure's own clip for it where it has one; o.hitAt (seconds) lays its blow on the game's hit window */
    motion(name, o = {}) { if (c.dead) return false; return c._moR().p.play(name, o, fig ? null : (names, sp, whole, dur) => { for (const n of names) { const cl = clipOf(n); if (cl && over(n, whole, sp * cl.duration / dur)) return true; } return false; }); },
    _moR() { return c._mo || (c._mo = pkMotionRig(fig ? {} : pkMotionJoints(inner), inner, want)); }, /* whole: true gives the clip the legs too (a heavy blow, a climb) */
    animate(dt, moving, swing, cast, x) {
      if (c._mo) pkMotionUndo(c._mo); /* front MOTION: last frame's motion pose comes off before this frame's clips */
      if (c.flash > 0) { c.flash -= dt; const f = Math.max(0, c.flash) / 0.12, t = c.flashTint; inner.traverse((o) => { if (o.isMesh && o.material.emissive) { if (t) o.material.emissive.setRGB(t[0] * f, t[1] * f, t[2] * f); else o.material.emissive.setScalar(0.14 * f); } }); } /* a hit lights the body for a moment and fades; the hero's own hurt reads warm, not as a pale wash */
      const gs = groundSpeed(c, c.group, dt, x);
      if (fig && !(c.dead > 0)) { const walks = gs > 0.2, mv = walks ? Math.max(Math.min(1.4, moving), Math.min(1.4, gs / 4.5)) : 0, go = mv > 0.1 ? Math.min(1, mv) : 0; c.t += walks ? dt * gs * strideRad(figH, gs) : dt * 3.2; fig.u.uPh.value = c.t; fig.u.uAmt.value += (go - fig.u.uAmt.value) * Math.min(1, dt * 9); const k = fig.u.uAmt.value;
        if (swing > lastSwing + 0.3 || (cast > 0.95 && fig.atk <= 0)) fig.atk = 1; fig.atk = Math.max(0, fig.atk - dt * 3.4); const hit = Math.sin(fig.atk * Math.PI), br = Math.sin(c.t * 0.3) * 0.014 * (1 - k), soft = def.shape === "slime" ? Math.sin(c.t * 0.9) * 0.1 : 0;
        inner.position.y = fig.baseY + Math.abs(Math.sin(c.t)) * 0.055 * want * k + hit * 0.12 * want; inner.rotation.x = 0.09 * k + hit * 0.42; inner.rotation.z = Math.sin(c.t) * 0.045 * k; inner.scale.set(sc * (1 - br + soft + hit * 0.06), sc * (1 + br - soft - hit * 0.05), sc * (1 - br + soft + hit * 0.06)); }
      if (c.dead > 0) { c.dead += dt; if (AIM) restoreB(); if (!(LY.over && LY.over.name === "die") && !over("die", true)) curName = "die"; if (!clips.die) wrap.rotation.z += (1.5 - wrap.rotation.z) * Math.min(1, dt * 7); if (c.dead > 2.2) wrap.scale.setScalar(Math.max(0.001, 1 - (c.dead - 2.2) * 2)); layers(dt); mixer.update(dt); return; }
      if (LY.over && LY.over.name === "die") { wrap.rotation.z = 0; LY.over.hold = false; LY.over.end = 0; LY.w = 0; }
      /* in the air only after a moment off the ground: one frame off a bump or a slope never breaks the stride */ c._airT = x && x.air ? (c._airT || 0) + dt : 0;
      const still = moving < 0.15 && gs < 0.4, air = c._airT > 0.09, k = c.weaponKind; c._gsNow = gs; c0 = c;
      if (swing > lastSwing + 0.3) { const n = c.combo = (c.combo + 1) % 3, pick = k === "gun" ? "shoot" : k === "magic" ? "cast" : c.weaponType === "fists" || !k ? (n % 2 ? "punch2" : "punch") : ["attack", "attack2", "attack3"][n]; if (!over(pick, still && !air && k !== "gun", k === "gun" ? 1.6 : 1.25, pick === "attack3" ? 0.5 : 0.85)) over("attack", false, 1.25); } lastSwing = swing;
      if (cast > 0.95 && curName !== "cast" && curName !== "throw") over("cast", false, 1.2, 0.9);
      if (c.flash > lastFlash + 0.05 && !busyOver() && !c.dead) over(Math.random() < 0.5 ? "hurt" : "hurt2", false, 1.2); lastFlash = c.flash;
      const agile = (c.jumpStyle === "nimble" || c.jumpStyle === "acrobat") && clips.jumpN, js = c.jumpStyle;
      if (!wasAir && air && !busyOver() && !(x && x.swim)) { const s0 = agile && clips.jumpStartN ? "jumpStartN" : clips.jumpStart ? "jumpStart" : null; if (s0) over(s0, false, js === "heavy" ? 1.5 : agile ? 2.4 : 2, 0.55); }
      if (wasAir && !air && clips.land && !busyOver()) over(agile && clips.landN ? "landN" : "land", false, js === "heavy" ? 1.6 : js === "floaty" ? 2.6 : 2.2, js === "heavy" ? 0.6 : 0.45); wasAir = air;
      let st = x && x.climb && clips.climb ? "climb" : x && x.climb ? (clips.jump ? "jump" : "idle") : x && x.drive && (clips.drive || clips.sit) ? (clips.drive ? "drive" : "sit") : air && clips.jump ? (agile ? "jumpN" : "jump") : x && x.swim && clips.swim ? "swim" : moving > 1.02 ? "run" : moving > 0.15 ? "walk" : "idle", ts = 1;
      /* With the real speed known, the feet keep pace with the ground: the gait is chosen by speed for the figure's size and played as
         fast as the body actually moves, so a foot on the ground stays where it was put instead of sliding. Speeds of the library's
         mannequin, 1.8 m tall, measured from the planted foot in a browser (tests/gait.test.ts): walk 1.0 m/s, jog 5.7, sprint 8.5. */
      if (x && x.drive) { /* seated: no stride, no foot placement */ }
      else if ((st === "walk" || st === "run" || st === "idle") && !air && !(x && x.swim)) { const v = gs * (1.8 / figH); if (v < 0.25) st = "idle"; else if (v < GAIT.toJog || !clips.run) { st = "walk"; ts = strideTs(clips.walk, gs, v / GAIT.walk); } else if (v < GAIT.toSprint || !clips.sprint) { st = "run"; ts = strideTs(clips.run, gs, v / GAIT.jog); } /* the jog carries every running pace; the sprint is kept for real bursts of speed */ else { st = "sprint"; ts = strideTs(clips.sprint, gs, v / GAIT.sprint); } ts = Math.min(2.4, Math.max(0.45, ts)); }
      if (st === "idle" && k === "gun" && clips.gunIdle) st = "gunIdle";
      /* behind cover: crouched still or crouch-walking at the body's pace; moving away from what is aimed at: the same gait played backwards */
      if (x && x.crouch && !air && clips.crouch) { if (gs > 0.25 && clips.crouchWalk) { st = "crouchWalk"; ts = Math.min(1.8, Math.max(0.6, gs * (1.8 / figH) / 1.4)); } else { st = "crouch"; ts = 1; } }
      base(st);
      if (LY.base) LY.base.lo.timeScale = LY.base.up.timeScale = x && x.back && st !== "idle" && st !== "gunIdle" && st !== "crouch" ? -ts : ts;
      if (PKF.undo && pkLive) { pkLive.bones[pkLive.canon.hips].position.copy(PKF.undo); PKF.undo = null; } /* the drop of the hips for uneven ground is undone before the clips pose the body again */
      if (AIM) restoreB(); layers(dt); mixer.update(dt);
      if (libAim) twistPose(x && x.twist && !(c.dead > 0) ? x.twist : 0);
      if (ownRig && AIM && !(x && x.drive)) uprightPose(LY.over && LY.w > 0.05 ? 22 : st === "sprint" ? 5 : st === "run" ? 5 : st === "walk" ? 6 : 7, LY.over && LY.w > 0.05 ? 6 : air ? 8 : st === "sprint" ? 20 : st === "run" ? 13 : st === "walk" ? 4 : 0);
      if (ownRig && AIM) { feetPose(dt, air, x); hipsFloor(st, air, x); lookPose(dt); }
      else if (c.groundAt && !(x && x.drive)) pkFeet(dt, air, x);
      if (x && x.climb && ownRig && AIM && !clips.climb) climbArms(dt, x.climbV || 0); /* hands over hands up the wall */
      if (AIM && c.flinchT > 0) flinchPose(dt); /* a blow bends the body away from where it came from, on top of any clip */
      if (weapon && weapon.parent === hand && c.weaponKind && c.weaponKind !== "gun" && !stiffArms) { try { holdLift(dt, x); } catch (e) {} } /* FIX-GRIP: the held weapon comes up to the waist of this body */
      /* fixer 5: on a figure rigged elsewhere the blade is laid again every frame from where the forearm points now, not only when it is handed over: such a hand bone turns and twists with each clip (the made hero's idle turned the palm in, and the blade laid once at rest then hung down along the leg or pointed back). The rule is the rest rule: along the forearm, tipped 70 degrees toward the front, so it swings with the arm and the tip stays ahead. */
      if (!ownRig && weapon && restGrip && restGrip.fo && hand && weapon.parent === hand && c.weaponKind !== "gun" && !(x && (x.drive || x.climb))) { try { wrap.updateWorldMatrix(true, true); const wq = wrap.getWorldQuaternion(new THREE.Quaternion()), d1 = hand.getWorldPosition(new THREE.Vector3()).sub(restGrip.fo.getWorldPosition(new THREE.Vector3())); if (d1.lengthSq() > 1e-10) { const dl = d1.normalize().applyQuaternion(wq.clone().invert()); if (Math.abs(dl.z) > 0.75) dl.set(0, 0.35, 0); else { dl.z = 0; dl.normalize(); } const bl = holdOn ? new THREE.Vector3(0, 0.68, 0.72).normalize() /* FIX-GRIP: a lifted hand holds the blade in a ready guard, forward and up, as a figure rigged here does */ : dl.multiplyScalar(Math.cos(1.22)).add(new THREE.Vector3(0, 0, Math.sin(1.22))).normalize(), qw = wq.multiply(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), bl)); weapon.quaternion.copy(hand.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(qw)); } } catch (e) {} }
      if (stiffArms) { if (weapon) weapon.visible = !(x && (x.drive || x.climb)); } else if ((ownRig || libAim) && AIM && hand && c.weaponKind === "gun" && !(x && x.drive)) { if (libAim) gripPose(); gunPose(dt, swing); }
      else if (ownRig && AIM && hand && weapon && c.weaponKind && !(x && x.drive)) carryPose(dt);
      if (globalThis.__PROMIS_SLIP && FEET) slipWatch(dt, gs, air, x);
      if (weapon) weapon.visible = !(x && (x.drive || x.climb)); /* hands on the wheel: the weapon is put away while driving */ /* a blade, a club or a staff is carried, never dragged: a blade held up in a ready guard, a staff upright like a walking stick */ /* a gun is held on the aim: the shoulder points the arm at what is aimed at and the barrel lines up with the shot; sprinting or rolling it rides low */
      /* front MOTION: the action of the moment and the state of the body (glide, ride, drive, carry, hide, the phases of a jump), laid last, on whatever rig this is */
      if (!globalThis.__pkNoMotion) { const M = c._moR(); let ms = (x && x.motionState) || null; if (ms === "ride") ms = clips.sit || clips.drive ? "rideLean" : "ride"; else if (x && x.drive) ms = clips.drive || clips.sit ? "steer" : "drive"; else if (ms === "climbSide" && clips.climb) ms = null;
        c.motionCh = pkMotionFrame(M, dt, { state: ms, gait: x && x.gait, steer: x && x.steer, air: air && !(x && (x.swim || x.climb || x.drive)), vy: (x && x.vy) || 0, stateW: clips.jump && air && !ms ? 0.5 : 1, jumpClips: !!(clips.land || clips.jumpStart), rateK: !ms && !air && !(LY.over && LY.w > 0.05) && (st === "run" || st === "sprint" || st === "walk") ? 4 : 1 }, wrap); c.motionNow = M.p.cur; c.motionState = M.p.state; }
    } };
  return c;
}
