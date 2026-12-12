
/* ---------- LOOK-F: the fight stage looks like one ----------
   Live and in renders the ki arena read cheap: rock spires were flat pale land cones, the ring a plain tan disc with a thin line, boulders
   beige blobs, the ground plain, the sky empty haze. This dresses the arena the fight already built, after it is built:
   - carved rock spires with strata bands, an eroded waist, ledges and flat mesa caps a flying fighter can land on (one draw for all);
   - the ring floor as cut stone: courses of blocks in rings, joints, cracks and scorch, with a carved stepped rim in place of the round tube;
   - rubble round the ring and at the spires' feet, scorch marks on the ground, and the fight's own craters drawn as scorch, not black discs;
   - dust drifting in the air, cloud banks on the horizon and soft shafts of sunlight (not on the light setting).
   Every part is one draw (instanced or merged). Never throws: the arena keeps its own look if anything here fails. */
const PKAL_STRATA = { plateau: ["#b07a4f", "#c99566", "#8f5b3a", "#d7aa79", "#a0683f", "#c08455"], temple: ["#9b958a", "#b2ab9e", "#857f74", "#c2bbae", "#8f897e", "#a8a194"], moon: ["#8d8f94", "#a1a3a8", "#76787d", "#b4b6ba", "#83858a", "#999ba0"], city: ["#6e7078", "#7d8088", "#5f6168", "#8c8f97", "#686a72", "#777a82"], sky: ["#a39886", "#b8ad9a", "#8d8372", "#c9bfab", "#968c7b", "#aea391"] };
function pkalRnd(seed) { let s = (seed >>> 0) || 7; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function pkalTint(hex, bp) { return typeof pksKitColor === "function" ? pksKitColor(hex, bp) : hex; }
function pkalCanvas(n) { try { if (typeof document === "undefined" || !document.createElement) return null; const c = document.createElement("canvas"); c.width = c.height = n; const x = c.getContext && c.getContext("2d"); return x && typeof x.fillRect === "function" ? { c, x } : null; } catch (e) { return null; } }
function pkalTex(cv) { if (!cv) return null; const t = new THREE.CanvasTexture(cv.c); if ("colorSpace" in t && THREE.SRGBColorSpace) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }

/** A carved rock column: bands of rock stacked with small offsets, each a little narrower or wider, an eroded waist, ledges between the
    bands, a flat (mesa) or broken top. Origin at its foot. Vertex colours by band. Returns a non-indexed BufferGeometry (flat faces). */
function pkStrataSpireGeo(h, r, seed, strata, mesa) {
  const R = pkalRnd(seed), seg = 11, bands = Math.max(4, Math.min(11, Math.round(h / (2.6 + R() * 2.4)))), rings = [], pos = [], col = [], C = new THREE.Color(), cols = strata && strata.length ? strata : PKAL_STRATA.plateau;
  const ringAt = (y, cx, cz, rad) => { const rr = [], ph = R() * 6.28, lobes = 2 + Math.floor(R() * 3); for (let i = 0; i < seg; i++) { const a = (i / seg) * Math.PI * 2; rr.push(rad * (0.78 + R() * 0.3 + Math.sin(a * lobes + ph) * 0.14)); } return { y, cx, cz, rr }; }; /* an irregular, lobed outline: weathered rock, not a drum */
  let y = 0, cx = 0, cz = 0, rad = r * (1.1 + R() * 0.2), prevTop = null, ledge = true;
  for (let b = 0; b < bands; b++) { const bh = (h / bands) * (0.75 + R() * 0.5), last = b === bands - 1, waist = b === Math.floor(bands * 0.55);
    const taper = 1 - 0.42 * ((y + bh) / h); let r1 = r * taper * (0.92 + R() * 0.3); if (waist) r1 *= 0.72; if (last && !mesa) r1 = rad * (0.22 + R() * 0.15); /* tapering up, eroded at the waist */
    const ox = cx + (R() - 0.5) * r * 0.22, oz = cz + (R() - 0.5) * r * 0.22; const bot = !ledge && prevTop ? prevTop : ringAt(y, cx, cz, rad), topR = ringAt(y + bh, ox, oz, r1); rings.push([bot, topR, cols[(b + (seed % cols.length)) % cols.length], ledge]); prevTop = topR; ledge = R() < 0.3; /* most bands run on from the one below; now and then a harder band juts out as a ledge */
    y += bh; cx = ox; cz = oz; rad = last ? r1 : r1 * (1.06 + R() * 0.16); } /* a small ledge where a harder band juts out */
  const pt = (g, i) => { const a = (i % seg) / seg * Math.PI * 2; return [g.cx + Math.cos(a) * g.rr[i % seg], g.y, g.cz + Math.sin(a) * g.rr[i % seg]]; };
  const tri = (a, b, c, hex, k) => { C.set(hex); if (k) C.offsetHSL(0, 0, k); for (const p of [a, b, c]) { pos.push(p[0], p[1], p[2]); col.push(C.r, C.g, C.b); } };
  for (let k = 0; k < rings.length; k++) { const [lo, hi, hex] = rings[k];
    for (let i = 0; i < seg; i++) { const a = pt(lo, i), b = pt(lo, i + 1), c = pt(hi, i + 1), d = pt(hi, i), dk = (i % 3 === 0 ? -0.04 : 0) + (k % 2 ? 0.02 : -0.02); tri(a, c, b, hex, dk); tri(a, d, c, hex, dk); }
    const next = rings[k + 1]; if (next && next[3]) { const lo2 = next[0]; for (let i = 0; i < seg; i++) { const a = pt(hi, i), b = pt(hi, i + 1), c = pt(lo2, i + 1), d = pt(lo2, i); tri(a, b, c, hex, 0.1); tri(a, c, d, hex, 0.1); } } /* a ledge, lit like a dusty step */
    else if (!next) { const top = [hi.cx, hi.y, hi.cz]; for (let i = 0; i < seg; i++) tri(top, pt(hi, i + 1), pt(hi, i), hex, 0.12); } }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); g.userData.top = y; return g;
}
/** Many spires merged into one geometry; list items { x, z, h, r, y? }. */
function pkalMergeSpires(list, strata, seed) {
  const pos = [], col = [], nor = [];
  list.forEach((s, i) => { const g = pkStrataSpireGeo(s.h, s.r, (seed + i * 131) >>> 0, strata, s.h < 34 || i % 3 !== 0); const P = g.attributes.position.array, Cc = g.attributes.color.array, N = g.attributes.normal.array, rot = ((seed + i * 77) % 628) / 100, c = Math.cos(rot), sn = Math.sin(rot), y0 = s.y || 0;
    for (let k = 0; k < P.length; k += 3) { const x = P[k], z = P[k + 2]; pos.push(s.x + x * c - z * sn, y0 + P[k + 1], s.z + x * sn + z * c); const nx = N[k], nz = N[k + 2]; nor.push(nx * c - nz * sn, N[k + 1], nx * sn + nz * c); col.push(Cc[k], Cc[k + 1], Cc[k + 2]); } g.dispose(); });
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.computeBoundingSphere(); return g;
}
/** The ring floor as cut stone, drawn once on a canvas laid on the floor's top: rings of blocks, joints, cracks, wear and scorch. */
function pkalRingFloorTex(kind, seed, base) {
  const cv = pkalCanvas(1024); if (!cv) return null; const { x } = cv, R = pkalRnd(seed ^ 0x51f), C = new THREE.Color(base), S = 1024, M = S / 2;
  const shade = (k) => { const c = C.clone(); c.offsetHSL(0, (R() - 0.5) * 0.04, k); return "#" + c.getHexString(); };
  x.fillStyle = shade(-0.04); x.fillRect(0, 0, S, S);
  const courses = 9; for (let ci = 0; ci < courses; ci++) { const r0 = (ci / courses) * M, r1 = ((ci + 1) / courses) * M, n = ci === 0 ? 1 : Math.max(6, Math.round((2 * Math.PI * r1) / 90)), off = R() * Math.PI;
    for (let j = 0; j < n; j++) { const a0 = off + (j / n) * Math.PI * 2, a1 = off + ((j + 1) / n) * Math.PI * 2; x.beginPath(); if (ci === 0) x.arc(M, M, r1 - 3, 0, Math.PI * 2); else { x.arc(M, M, r1 - 3, a0 + 0.006, a1 - 0.006); x.arc(M, M, r0 + 3, a1 - 0.006, a0 + 0.006, true); } x.closePath(); x.fillStyle = shade((R() - 0.5) * 0.1 + (ci === courses - 1 ? -0.06 : 0)); x.fill(); } }
  x.strokeStyle = "rgba(20,12,8,0.55)"; x.lineWidth = 2.2; for (let i = 0; i < 26; i++) { let a = R() * Math.PI * 2, rr = R() * M * 0.85; x.beginPath(); x.moveTo(M + Math.cos(a) * rr, M + Math.sin(a) * rr); for (let k = 0; k < 6; k++) { a += (R() - 0.5) * 0.5; rr += (R() - 0.3) * 60; x.lineTo(M + Math.cos(a) * rr, M + Math.sin(a) * rr); } x.stroke(); } /* cracks */
  for (let i = 0; i < 7; i++) { const a = R() * Math.PI * 2, rr = R() * M * 0.8, cx0 = M + Math.cos(a) * rr, cy0 = M + Math.sin(a) * rr, s = 30 + R() * 70, gr = x.createRadialGradient(cx0, cy0, 0, cx0, cy0, s); gr.addColorStop(0, "rgba(25,15,10,0.55)"); gr.addColorStop(0.6, "rgba(40,25,15,0.25)"); gr.addColorStop(1, "rgba(40,25,15,0)"); x.fillStyle = gr; x.fillRect(cx0 - s, cy0 - s, s * 2, s * 2); } /* scorch from old fights */
  for (let i = 0; i < 1800; i++) { x.fillStyle = R() < 0.5 ? "rgba(255,240,220,0.05)" : "rgba(30,20,10,0.06)"; x.fillRect(R() * S, R() * S, 2 + R() * 4, 2 + R() * 4); } /* grain */
  return pkalTex(cv);
}
/** A soft round scorch mark (also the fight's craters). */
let PKAL_SCORCH = null;
function pkArenaScorchMat() {
  if (PKAL_SCORCH) return PKAL_SCORCH; const cv = pkalCanvas(256); let tex = null;
  if (cv) { const { x } = cv, g = x.createRadialGradient(128, 128, 0, 128, 128, 128); g.addColorStop(0, "rgba(18,10,6,0.85)"); g.addColorStop(0.35, "rgba(30,18,10,0.6)"); g.addColorStop(0.7, "rgba(60,35,20,0.22)"); g.addColorStop(1, "rgba(60,35,20,0)"); x.fillStyle = g; x.fillRect(0, 0, 256, 256); const R = pkalRnd(91); x.strokeStyle = "rgba(15,8,4,0.5)"; x.lineWidth = 2; for (let i = 0; i < 9; i++) { const a = R() * Math.PI * 2; x.beginPath(); x.moveTo(128, 128); x.lineTo(128 + Math.cos(a) * (60 + R() * 60), 128 + Math.sin(a) * (60 + R() * 60)); x.stroke(); } tex = pkalTex(cv); }
  PKAL_SCORCH = new THREE.MeshBasicMaterial({ color: tex ? "#ffffff" : "#000000", map: tex, transparent: true, opacity: tex ? 1 : 0.35, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }); return PKAL_SCORCH;
}
/** Soft sky-coloured cloud banks and sunlight shafts: one canvas each. */
function pkalCloudTex(seed) { const cv = pkalCanvas(512); if (!cv) return null; const { x } = cv, R = pkalRnd(seed); x.clearRect(0, 0, 512, 256 * 2);
  for (let i = 0; i < 46; i++) { const cx = 40 + R() * 432, cy = 300 - R() * 130 - Math.abs(cx - 256) * 0.25, s = 30 + R() * 70, g = x.createRadialGradient(cx, cy, 0, cx, cy, s); g.addColorStop(0, "rgba(255,255,255,0.85)"); g.addColorStop(0.6, "rgba(250,246,240,0.45)"); g.addColorStop(1, "rgba(250,246,240,0)"); x.fillStyle = g; x.fillRect(cx - s, cy - s, s * 2, s * 2); }
  const fade = x.createLinearGradient(0, 300, 0, 380); fade.addColorStop(0, "rgba(0,0,0,0)"); fade.addColorStop(1, "rgba(0,0,0,1)"); x.globalCompositeOperation = "destination-out"; x.fillStyle = fade; x.fillRect(0, 300, 512, 212); x.globalCompositeOperation = "source-over"; return pkalTex(cv); }
function pkalShaftTex() { const cv = pkalCanvas(128); if (!cv) return null; const { x } = cv, g = x.createLinearGradient(0, 0, 128, 0); g.addColorStop(0, "rgba(255,240,210,0)"); g.addColorStop(0.5, "rgba(255,240,210,0.9)"); g.addColorStop(1, "rgba(255,240,210,0)"); x.fillStyle = g; x.fillRect(0, 0, 128, 128); const v = x.createLinearGradient(0, 0, 0, 128); v.addColorStop(0, "rgba(0,0,0,0)"); v.addColorStop(0.25, "rgba(0,0,0,1)"); v.addColorStop(1, "rgba(0,0,0,0)"); x.globalCompositeOperation = "destination-in"; x.fillStyle = v; x.fillRect(0, 0, 128, 128); x.globalCompositeOperation = "source-over"; return pkalTex(cv); }

/** Dresses a built arena. o: { W, A0, O, scene, bp, floor, rim }. Returns what it added (counts), and its parts on out.parts. */
function pkArenaLook(o = {}) {
  const out = { spires: 0, rubble: 0, scorch: 0, dust: 0, clouds: 0, shafts: 0, floor: false, rim: false, draws: 0, parts: {} };
  try {
    const { W, A0, O, scene, bp, floor, rim } = o; if (typeof THREE === "undefined" || !scene || !A0 || !O) return out;
    const light = globalThis.__pkQ === "light" || globalThis.__pkQ === "low", kind = A0.kind || "plateau", strata = (PKAL_STRATA[kind] || PKAL_STRATA.plateau).map((c) => pkalTint(c, bp)), seed = ((bp && bp.seed) || 7) >>> 0, R = pkalRnd(seed ^ 0xa11);
    const st = (bp && bp.stage) || {}, toon = /cel|toon|anime|cartoon/.test(String((bp && bp.render && bp.render.style) || (bp && bp.style && bp.style.art) || ""));
    const H = (x, z) => { try { const v = typeof o.groundAt === "function" ? o.groundAt(x, z) : 0; return isFinite(v) ? v : 0; } catch (e) { return 0; } };
    /* 1) spires: the stage's ring of them (words that ask for spires), and the wasteland set piece cones made into carved columns */
    const list = (Array.isArray(st.spireRing) ? st.spireRing : []).map((s) => ({ x: O.x + s.x, z: O.z + s.z, h: s.h, r: s.r, y: H(O.x + s.x, O.z + s.z) - 0.6 }));
    if (W && W.setPieces && W.setPieces.group) for (const m of [...W.setPieces.group.children]) if (m.isMesh && m.geometry && m.geometry.type === "ConeGeometry") { const p = m.geometry.parameters || {}; list.push({ x: m.position.x, z: m.position.z, h: p.height || 10, r: (p.radius || 2) * 0.9, y: m.position.y - (p.height || 10) / 2 }); m.visible = false; }
    if (list.length) { const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, flatShading: true }); mat.userData.craftKind = "rock"; const sp = new THREE.Mesh(pkalMergeSpires(list, strata, seed), mat); sp.name = "pk-arena-spires"; sp.castShadow = sp.receiveShadow = true; sp.userData.noSolid = true; scene.add(sp); out.spires = list.length; out.parts.spires = sp; out.draws++; }
    /* 2) the ring floor as cut stone, and a carved stepped rim instead of the round tube */
    if (floor && floor.material) { const base = floor.material.color ? "#" + floor.material.color.getHexString() : "#9a6a48", tex = pkalRingFloorTex(kind, seed, base); if (tex) { floor.material.map = tex; floor.material.bumpMap = tex; floor.material.bumpScale = toon ? 0 : 1.6; floor.material.color.set("#ffffff"); floor.material.roughness = 0.92; floor.material.userData.craftKind = "none"; floor.material.needsUpdate = true; out.floor = true; } }
    if (rim) { const r0 = A0.r + 4.4, prof = [[r0, -0.4], [r0, 0.35], [r0 + 0.5, 0.55], [r0 + 0.9, 1.05], [r0 + 1.6, 1.2], [r0 + 2.4, 1.2], [r0 + 2.9, 0.7], [r0 + 4.2, 0.45], [r0 + 7.5, -0.8]].map(([a, b]) => new THREE.Vector2(a, b));
      const lg = new THREE.LatheGeometry(prof, 72), lp = lg.attributes.position, cl = [], CC = new THREE.Color(), RR = pkalRnd(seed ^ 0x77); const blockOf = (x, z) => Math.floor(((Math.atan2(z, x) + Math.PI) / (Math.PI * 2)) * 36);
      const shades = Array.from({ length: 36 }, () => (RR() - 0.5) * 0.1); for (let i = 0; i < lp.count; i++) { const b = blockOf(lp.getX(i), lp.getZ(i)); CC.set(strata[2] || "#8f5b3a"); CC.offsetHSL(0, 0, shades[b] + (lp.getY(i) > 1.0 ? 0.08 : 0)); cl.push(CC.r, CC.g, CC.b); }
      lg.setAttribute("color", new THREE.Float32BufferAttribute(cl, 3)); const rm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true }); rm.userData.craftKind = "stone"; const lm = new THREE.Mesh(lg, rm); lm.position.set(O.x, O.y, O.z); lm.name = "pk-arena-rim"; lm.receiveShadow = lm.castShadow = true; lm.userData.noSolid = true; scene.add(lm); rim.visible = false; out.rim = true; out.parts.rim = lm; out.draws++; }
    /* 3) rubble round the ring and at the spires' feet (instanced lumpy rocks) */
    { const n = light ? 40 : 110, geo = typeof pkRockGeo === "function" ? pkRockGeo(1, seed % 97 + 3) : new THREE.DodecahedronGeometry(1, 0), mat = new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true, color: "#ffffff" }); mat.userData.craftKind = "rock";
      const im = new THREE.InstancedMesh(geo, mat, n), M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3(), CC = new THREE.Color(); let k = 0;
      for (let i = 0; i < n; i++) { let x, z; if (list.length && i % 3 === 0) { const s = list[Math.floor(R() * list.length)], a = R() * Math.PI * 2, d = s.r * (1.1 + R() * 1.4); x = s.x + Math.cos(a) * d; z = s.z + Math.sin(a) * d; } else { const a = R() * Math.PI * 2, d = A0.r + 9 + R() * 26; x = O.x + Math.cos(a) * d; z = O.z + Math.sin(a) * d; }
        const s0 = 0.25 + Math.pow(R(), 2.2) * 1.6; E.set(R() * 3, R() * 6, R() * 3); Q.setFromEuler(E); S.set(s0 * (0.8 + R() * 0.6), s0 * (0.45 + R() * 0.4), s0 * (0.8 + R() * 0.6)); M4.compose(V.set(x, H(x, z) + s0 * 0.15, z), Q, S); im.setMatrixAt(k, M4); CC.set(strata[Math.floor(R() * strata.length)]); CC.offsetHSL(0, 0, (R() - 0.5) * 0.12); im.setColorAt(k, CC); k++; }
      im.count = k; im.name = "pk-arena-rubble"; im.castShadow = im.receiveShadow = true; im.userData.noSolid = true; scene.add(im); out.rubble = k; out.parts.rubble = im; out.draws++; }
    /* 4) scorch marks on the ground round the ring (one instanced draw) */
    { const n = 14, im = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), pkArenaScorchMat(), n), M4 = new THREE.Matrix4(), Q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0)), V = new THREE.Vector3(), S = new THREE.Vector3();
      for (let i = 0; i < n; i++) { const a = R() * Math.PI * 2, d = i < 5 ? R() * A0.r * 0.8 : A0.r + 8 + R() * 30, x = O.x + Math.cos(a) * d, z = O.z + Math.sin(a) * d, s = 3 + R() * 6, y = i < 5 ? O.y + 0.04 : H(x, z) + 0.06; M4.compose(V.set(x, y, z), Q, S.set(s, s, 1)); im.setMatrixAt(i, M4); }
      im.name = "pk-arena-scorch"; im.renderOrder = 2; im.userData.noSolid = true; scene.add(im); out.scorch = n; out.parts.scorch = im; out.draws++; }
    if (!light) {
      /* 5) dust in the air: one points draw that turns slowly round the ring */
      { const n = 520, pos = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const a = R() * Math.PI * 2, d = Math.sqrt(R()) * (A0.r + 60); pos[i * 3] = Math.cos(a) * d; pos[i * 3 + 1] = 0.5 + Math.pow(R(), 1.6) * 26; pos[i * 3 + 2] = Math.sin(a) * d; }
        const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); const pm = new THREE.PointsMaterial({ color: kind === "moon" ? "#d8dce4" : "#f1d9b4", size: 0.32, sizeAttenuation: true, transparent: true, opacity: 0.55, depthWrite: false }); const dust = new THREE.Points(g, pm); dust.position.set(O.x, O.y, O.z); dust.name = "pk-arena-dust"; dust.userData.noSolid = true; let t0 = 0; dust.onBeforeRender = () => { const t = (typeof performance !== "undefined" ? performance.now() : Date.now()) / 1000; if (!t0) t0 = t; dust.rotation.y = (t - t0) * 0.012; dust.position.y = O.y + Math.sin((t - t0) * 0.3) * 0.4; }; scene.add(dust); out.dust = n; out.parts.dust = dust; out.draws++; }
      /* 6) cloud banks on the horizon and shafts of sun (not on the moon, not over the sea of clouds which has its own) */
      if (kind !== "moon" && kind !== "sky") { const tex = pkalCloudTex(seed ^ 0xc10d); if (tex) { const n = 9, mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, fog: false, color: "#ffffff", opacity: 0.9 }), im = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 0.5), mat, n), M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
          for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + R() * 0.4, d = 430 + R() * 60, w = 260 + R() * 220, x = O.x + Math.cos(a) * d, z = O.z + Math.sin(a) * d; Q.setFromAxisAngle(up, Math.atan2(O.x - x, O.z - z)); M4.compose(V.set(x, O.y + 34 + R() * 40, z), Q, S.set(w, w, 1)); im.setMatrixAt(i, M4); }
          im.name = "pk-arena-cloudbanks"; im.renderOrder = -1; im.frustumCulled = false; im.userData.noSolid = true; scene.add(im); out.clouds = n; out.parts.clouds = im; out.draws++; }
        const stex = pkalShaftTex(), sun = (bp && bp.style && bp.style.sun) || { az: 200, el: 35 }; if (stex) { const az = ((sun.az || 200) * Math.PI) / 180, el = Math.max(0.35, ((sun.el || 35) * Math.PI) / 180), dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).normalize();
          const n = 5, mat = new THREE.MeshBasicMaterial({ map: stex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.16, side: THREE.DoubleSide, fog: false }), im = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), mat, n), M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
          for (let i = 0; i < n; i++) { const off = (i - 2) * 9 + (R() - 0.5) * 5, side = new THREE.Vector3().crossVectors(dir, Y).normalize(), c = new THREE.Vector3(O.x, O.y + 18, O.z).addScaledVector(side, off).addScaledVector(dir, 40); Q.setFromUnitVectors(Y, dir); M4.compose(V.copy(c), Q, S.set(6 + R() * 6, 120, 1)); im.setMatrixAt(i, M4); }
          im.name = "pk-arena-sunshafts"; im.frustumCulled = false; im.userData.noSolid = true; scene.add(im); out.shafts = n; out.parts.shafts = im; out.draws++; } }
    }
  } catch (e) { out.error = String((e && e.message) || e); }
  return out;
}
try { Object.assign(globalThis, { pkArenaLook, pkStrataSpireGeo, pkArenaScorchMat, PKAL_STRATA }); } catch (e) {}
