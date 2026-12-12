
/* ---------- LOOK-G: a city skyline that reads as a city ----------
   Live and in the renders, a neon circuit's city was ninety plain boxes with three glowing bands each: no windows, no tops, no signs, one
   flat ring under a grey haze. This draws a believable skyline round any loop: towers of several silhouettes (slabs, setbacks, spires, twins)
   turned to face the road, lit window grids that vary floor by floor (one shared picture, each tower reading a different part of it), rooftop
   units, water tanks and antennas with blinking aircraft lights, neon signs and billboards with original words only (no brands), a far layer
   of towers behind the near one so the city has depth in the haze, and wet street reflections along the road. Everything is merged: the near
   towers are one draw, the far towers one, the roof clutter one, the signs one, the aircraft lights one, the wet street one.
   Original content only. Never throws: a failure leaves the scene as it was. */
const PKS_SIGN_WORDS = ["NOODLES", "HOTEL", "OPEN 24", "ARCADE", "SYNTH", "RAMEN", "CAFE", "NIGHT", "KARAOKE", "TECH", "DINER", "PARKING"];
const PKS_NEON = ["#ff2bd6", "#22e5ff", "#ffe600", "#7c4dff", "#ff5a36", "#3dff9a"];
let pksSkyTex = null;
/** The facade pictures, shared by every skyline: albedo (dark glass and frames) and emission (the lit windows), 8 bays by 16 floors. */
function pksSkyTextures() {
  if (pksSkyTex) return pksSkyTex; if (typeof document === "undefined") return null;
  try {
    const W = 256, Hh = 512, cols = 8, rows = 16, cw = W / cols, ch = Hh / rows;
    const a = document.createElement("canvas"); a.width = W; a.height = Hh; const x = a.getContext("2d");
    const e = document.createElement("canvas"); e.width = W; e.height = Hh; const y = e.getContext("2d"); if (!x || !y) return null;
    let s = 77; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    x.fillStyle = "#151a26"; x.fillRect(0, 0, W, Hh); y.fillStyle = "#000"; y.fillRect(0, 0, W, Hh);
    const warm = ["#ffd9a0", "#ffe7c2", "#fff1d8"], cool = ["#bfe3ff", "#d6f0ff", "#9fd2ff"];
    for (let r = 0; r < rows; r++) { const dark = rnd() < 0.12; /* a whole dark floor now and then */ const tone = rnd() < 0.6 ? warm : cool;
      for (let c = 0; c < cols; c++) { const px = c * cw, py = r * ch;
        /* the window: dark blue glass with a thin mullion, set flush in the facade */ x.fillStyle = "#26324a"; x.fillRect(px + 2, py + 3, cw - 4, ch - 7); x.fillStyle = "#33415e"; x.fillRect(px + 2, py + 3, cw - 4, 3);
        const lit = !dark && rnd() < 0.5; if (lit) { const col = rnd() < 0.08 ? PKS_NEON[Math.floor(rnd() * PKS_NEON.length)] : tone[Math.floor(rnd() * tone.length)], k = 0.55 + rnd() * 0.45;
          y.globalAlpha = k; y.fillStyle = col; y.fillRect(px + 2, py + 3, cw - 4, ch - 7); /* no mullion in the glow: at a distance it shimmered as stripes */
          if (rnd() < 0.35) { y.globalAlpha = k * 0.5; y.fillStyle = "#000"; y.fillRect(px + 2 + (cw - 4) * rnd() * 0.6, py + 3, (cw - 4) * 0.35, ch - 7); } /* a blind half down */
          y.globalAlpha = 1; } }
      /* the floor slab between storeys */ x.fillStyle = "#11141b"; x.fillRect(0, r * ch + ch - 4, W, 4); }
    /* the corner pixel is a dark frame: roofs and floors of the towers read it */ x.fillStyle = "#14171f"; x.fillRect(0, 0, 3, 3); y.fillStyle = "#000"; y.fillRect(0, 0, 3, 3);
    const mk = (c) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
    pksSkyTex = { map: mk(a), emissive: mk(e), bayM: 2.2, floorM: 3.4, cols, rows };
  } catch (err) { pksSkyTex = null; }
  return pksSkyTex;
}
let pksSignTex = null;
/** One picture of glowing signs: a row per word, neon letters on a dark board (transparent round the board). */
function pksSignTextures() {
  if (pksSignTex) return pksSignTex; if (typeof document === "undefined") return null;
  try { const rows = PKS_SIGN_WORDS.length, W = 512, rh = 64, c = document.createElement("canvas"); c.width = W; c.height = rows * rh; const x = c.getContext("2d"); if (!x) return null;
    x.clearRect(0, 0, W, rows * rh);
    PKS_SIGN_WORDS.forEach((w, i) => { const col = PKS_NEON[i % PKS_NEON.length], y0 = i * rh; x.fillStyle = "rgba(8,6,16,0.92)"; x.fillRect(6, y0 + 6, W - 12, rh - 12); x.strokeStyle = col; x.lineWidth = 3; x.strokeRect(9, y0 + 9, W - 18, rh - 18);
      x.font = "bold 38px system-ui, sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.shadowColor = col; x.shadowBlur = 14; x.fillStyle = col; x.fillText(w, W / 2, y0 + rh / 2 + 1); x.shadowBlur = 0; x.fillStyle = "#ffffff"; x.globalAlpha = 0.55; x.fillText(w, W / 2, y0 + rh / 2 + 1); x.globalAlpha = 1; });
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; pksSignTex = { map: t, rows }; } catch (e) { pksSignTex = null; }
  return pksSignTex;
}
/** A box's six faces into flat arrays, in the tower's own frame, with uvs in metres (bays across, floors up) so every tower reads the window
    grid at true scale. Roofs and floors read the dark frame pixel. */
function pksBox(out, x, y, z, w, h, d, uo, vo, bay, fl) {
  const x0 = x - w / 2, x1 = x + w / 2, y0 = y, y1 = y + h, z0 = z - d / 2, z1 = z + d / 2, u = (m) => uo + m / bay, v = (m) => vo + m / fl;
  const quad = (a, b, c, dd, n, uv) => { for (const [p, t] of [[a, uv[0]], [b, uv[1]], [c, uv[2]], [a, uv[0]], [c, uv[2]], [dd, uv[3]]]) { out.pos.push(p[0], p[1], p[2]); out.nor.push(n[0], n[1], n[2]); out.uv.push(t[0], t[1]); } };
  const side = (a, b, c, dd, n, len) => quad(a, b, c, dd, n, [[u(0), v(0)], [u(len), v(0)], [u(len), v(h)], [u(0), v(h)]]);
  side([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], w);
  side([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], w);
  side([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], d);
  side([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], d);
  const dk = [[0.002, 0.002], [0.002, 0.002], [0.002, 0.002], [0.002, 0.002]];
  quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], dk);
}
/** The near and the far city round a loop. o: { scene group g, list [[x, z]], ground(x, z), rnd, cx, cz, Rm, pts, clear, far (count) }.
    Returns { group, stats } or null. */
function pktSkyline(o) {
  try {
    const T = THREE, tex = pksSkyTextures(); if (!tex) return null;
    const { list, ground, rnd, cx, cz, Rm } = o, g = new T.Group(); g.name = "track-skyline"; g.userData.noSolid = true; g.userData.craft = "none"; /* the facades carry their own picture: no crafted pattern over it */
    const stats = { towers: 0, far: 0, signs: 0, billboards: 0, beacons: 0, tanks: 0, antennas: 0, shapes: {} };
    const near = { pos: [], nor: [], uv: [] }, farB = { pos: [], nor: [], uv: [] }, roofG = [], roofC = [], signs = { pos: [], nor: [], uv: [] }, beacons = [];
    const neonG = [], neonC = []; /* SURFACE: the neon strips up the corners, one glowing draw */
    const M = new T.Matrix4(), V = new T.Vector3(), Qt = new T.Quaternion(), One = new T.Vector3(1, 1, 1), Y = new T.Vector3(0, 1, 0);
    /* place a local array chunk into the world: turn by yaw, move to (x, y, z) */
    const place = (buf, from, x, y, z, yaw) => { Qt.setFromAxisAngle(Y, yaw); M.compose(V.set(x, y, z), Qt, One); const nm = new T.Matrix3().getNormalMatrix(M), p = new T.Vector3(), n = new T.Vector3();
      for (let i = from; i < buf.pos.length; i += 3) { p.set(buf.pos[i], buf.pos[i + 1], buf.pos[i + 2]).applyMatrix4(M); buf.pos[i] = p.x; buf.pos[i + 1] = p.y; buf.pos[i + 2] = p.z; n.set(buf.nor[i], buf.nor[i + 1], buf.nor[i + 2]).applyMatrix3(nm).normalize(); buf.nor[i] = n.x; buf.nor[i + 1] = n.y; buf.nor[i + 2] = n.z; } };
    const roofPart = (geo, col, x, y, z, yaw) => { Qt.setFromAxisAngle(Y, yaw); M.compose(V.set(x, y, z), Qt, One); geo.applyMatrix4(M); roofG.push(geo); roofC.push(col); };
    const tower = (buf, x, z, h0, w0, d0, kind, full) => { const yaw = Math.atan2(cx - x, cz - z), gy = ground(x, z) - 0.2, uo = Math.floor(rnd() * 64) / 8, vo = Math.floor(rnd() * 64) / 16, from = buf.pos.length;
      const tops = []; /* the roof spots (local x, y, z, w, d) for clutter */
      if (kind === "slab") { pksBox(buf, 0, 0, 0, w0, h0, d0, uo, vo, tex.bayM * 8, tex.floorM * 16); tops.push([0, h0, 0, w0, d0]); }
      else if (kind === "setback") { const h1 = h0 * (0.5 + rnd() * 0.15), h2 = h0 * 0.3, w1 = w0 * 0.72, d1 = d0 * 0.72; pksBox(buf, 0, 0, 0, w0, h1, d0, uo, vo, tex.bayM * 8, tex.floorM * 16); pksBox(buf, 0, h1, 0, w1, h2, d1, uo + 0.3, vo, tex.bayM * 8, tex.floorM * 16); const h3 = h0 - h1 - h2; pksBox(buf, 0, h1 + h2, 0, w1 * 0.66, h3, d1 * 0.66, uo + 0.6, vo, tex.bayM * 8, tex.floorM * 16); tops.push([0, h0, 0, w1 * 0.66, d1 * 0.66], [w1 * 0.42, h1 + h2, d1 * 0.1, w1 * 0.2, d1 * 0.3]); }
      else if (kind === "twin") { const w1 = w0 * 0.46, h1 = h0 * (0.75 + rnd() * 0.2); pksBox(buf, -w0 * 0.27, 0, 0, w1, h0, d0, uo, vo, tex.bayM * 8, tex.floorM * 16); pksBox(buf, w0 * 0.27, 0, 0, w1, h1, d0, uo + 0.5, vo, tex.bayM * 8, tex.floorM * 16); pksBox(buf, 0, h1 * 0.55, 0, w0 * 0.12, 3.2, d0 * 0.5, uo, vo, tex.bayM * 8, tex.floorM * 16); tops.push([-w0 * 0.27, h0, 0, w1, d0], [w0 * 0.27, h1, 0, w1, d0]); }
      else { /* spire: a setback tower with a crown and a needle */ const h1 = h0 * 0.62; pksBox(buf, 0, 0, 0, w0, h1, d0, uo, vo, tex.bayM * 8, tex.floorM * 16); pksBox(buf, 0, h1, 0, w0 * 0.6, h0 * 0.3, d0 * 0.6, uo + 0.25, vo, tex.bayM * 8, tex.floorM * 16); tops.push([0, h1 + h0 * 0.3, 0, w0 * 0.6, d0 * 0.6]);
        if (full) { const crownY = gy + h1 + h0 * 0.3; roofPart(new T.ConeGeometry(Math.min(w0, d0) * 0.42, h0 * 0.12, 4).rotateY(Math.PI / 4).translate(0, h0 * 0.06, 0), "#2a2f3c", x, crownY, z, yaw); roofPart(new T.CylinderGeometry(0.18, 0.32, h0 * 0.22, 6).translate(0, h0 * 0.12 + h0 * 0.11, 0), "#9aa3b5", x, crownY, z, yaw); beacons.push([x, crownY + h0 * 0.12 + h0 * 0.22 + 0.4, z]); stats.antennas++; } }
      place(buf, from, x, gy, z, yaw);
      if (full) for (const [lx, ly, lz, tw, td] of tops) { /* the roof: a parapet lip, plant units, now and then a water tank, an antenna on the tallest */
        roofPart(new T.BoxGeometry(tw + 0.3, 0.6, td + 0.3).translate(lx, ly + 0.3 - 0.2, lz), "#20242e", x, gy, z, yaw);
        const nu = 1 + Math.floor(rnd() * 3); for (let k = 0; k < nu; k++) roofPart(new T.BoxGeometry(1.6 + rnd() * 1.6, 1.0 + rnd() * 1.2, 1.4 + rnd() * 1.4).translate(lx + (rnd() - 0.5) * tw * 0.6, ly + 0.9, lz + (rnd() - 0.5) * td * 0.6), rnd() < 0.5 ? "#4a505c" : "#5c6270", x, gy, z, yaw);
        if (rnd() < 0.3 && tw > 5) { roofPart(new T.CylinderGeometry(1.3, 1.3, 2.4, 12).translate(lx - tw * 0.22, ly + 2.6, lz), "#6b5a46", x, gy, z, yaw); roofPart(new T.ConeGeometry(1.45, 0.9, 12).translate(lx - tw * 0.22, ly + 4.25, lz), "#4a3f33", x, gy, z, yaw); for (const q of [[-0.9, -0.9], [0.9, -0.9], [-0.9, 0.9], [0.9, 0.9]]) roofPart(new T.CylinderGeometry(0.08, 0.08, 1.4, 4).translate(lx - tw * 0.22 + q[0], ly + 0.7, lz + q[1]), "#2a2a2a", x, gy, z, yaw); stats.tanks++; }
        if (kind !== "spire" && rnd() < 0.45 && ly === Math.max(...tops.map((t) => t[1]))) { const ah = 4 + rnd() * 10; roofPart(new T.CylinderGeometry(0.1, 0.16, ah, 5).translate(lx + tw * 0.25, ly + ah / 2, lz - td * 0.2), "#a6adbb", x, gy, z, yaw); const wl = new T.Vector3(lx + tw * 0.25, ly + ah + 0.3, lz - td * 0.2).applyAxisAngle(Y, yaw); beacons.push([x + wl.x, gy + wl.y, z + wl.z]); stats.antennas++; } }
      /* SURFACE: a facade with structure, not a box with windows: a ledge every few floors, a neon strip up a corner or two, and on a
         side face now and then a fire escape (landings and rails, storey by storey, up to a few floors) */
      if (full && (kind === "slab" || kind === "setback" || kind === "twin")) { const lh = tex.floorM * (3 + Math.floor(rnd() * 3)), top0 = kind === "slab" ? h0 : kind === "twin" ? h0 : h0 * 0.5, lw = kind === "twin" ? w0 : w0;
        for (let ly = lh; ly < top0 - 2; ly += lh) roofPart(new T.BoxGeometry(lw + 0.5, 0.32, d0 + 0.5).translate(0, ly, 0), "#262a33", x, gy, z, yaw);
        if (o.neon !== false && rnd() < 0.7) { const col = PKS_NEON[Math.floor(rnd() * PKS_NEON.length)], n = rnd() < 0.4 ? 2 : 1; for (let k = 0; k < n; k++) { const sx = (k === 0 ? 1 : -1) * (lw / 2 + 0.06), hh = top0 * (0.5 + rnd() * 0.45); const sg = new T.BoxGeometry(0.16, hh, 0.16).translate(sx, hh / 2 + 0.4, d0 / 2 + 0.06); Qt.setFromAxisAngle(Y, yaw); M.compose(V.set(x, gy, z), Qt, One); sg.applyMatrix4(M); neonG.push(sg); neonC.push(col); } stats.strips = (stats.strips || 0) + n; }
        if (rnd() < 0.45) { const fl = Math.min(8, Math.floor(Math.min(top0, 30) / tex.floorM)), fx = lw / 2 + 0.75; for (let k = 1; k <= fl; k++) { const yy = k * tex.floorM; roofPart(new T.BoxGeometry(1.3, 0.1, Math.min(4, d0 * 0.5)).translate(fx, yy, 0), "#3a3f48", x, gy, z, yaw); roofPart(new T.BoxGeometry(0.05, 0.9, Math.min(4, d0 * 0.5)).translate(fx + 0.62, yy + 0.45, 0), "#4a505c", x, gy, z, yaw); const st = new T.BoxGeometry(0.5, 0.06, Math.hypot(tex.floorM, Math.min(4, d0 * 0.5) * 0.8)); st.rotateX(Math.atan2(tex.floorM, Math.min(4, d0 * 0.5) * 0.8) * (k % 2 ? 1 : -1)); st.translate(fx, yy - tex.floorM / 2, 0); roofPart(st, "#33373f", x, gy, z, yaw); } stats.escapes = (stats.escapes || 0) + 1; } }
      /* signs: a glowing board on the face that looks at the road, now and then a billboard on the roof */
      if (full && rnd() < 0.62) { const row = Math.floor(rnd() * PKS_SIGN_WORDS.length), sw = Math.min(w0 * 0.8, 5 + rnd() * 5), sh = sw / 6.2, sy = 6 + rnd() * Math.min(h0 * 0.5, 30), from2 = signs.pos.length, v0 = 1 - (row + 1) / PKS_SIGN_WORDS.length, v1 = 1 - row / PKS_SIGN_WORDS.length, zf = d0 / 2 + 0.25;
        for (const [p, t] of [[[-sw / 2, 0, zf], [0, v0]], [[sw / 2, 0, zf], [1, v0]], [[sw / 2, sh, zf], [1, v1]], [[-sw / 2, 0, zf], [0, v0]], [[sw / 2, sh, zf], [1, v1]], [[-sw / 2, sh, zf], [0, v1]]]) { signs.pos.push(p[0], p[1], p[2]); signs.nor.push(0, 0, 1); signs.uv.push(t[0], t[1]); }
        place(signs, from2, x, gy + sy, z, yaw); stats.signs++; }
      if (full && rnd() < 0.22 && kind !== "spire") { const row = Math.floor(rnd() * PKS_SIGN_WORDS.length), bw = Math.min(w0 * 1.05, 14), bh = bw / 4, top = Math.max(...tops.map((t) => t[1])), from3 = signs.pos.length, v0 = 1 - (row + 1) / PKS_SIGN_WORDS.length, v1 = 1 - row / PKS_SIGN_WORDS.length, zf = 0;
        for (const [p, t] of [[[-bw / 2, 0, zf], [0, v0]], [[bw / 2, 0, zf], [1, v0]], [[bw / 2, bh, zf], [1, v1]], [[-bw / 2, 0, zf], [0, v0]], [[bw / 2, bh, zf], [1, v1]], [[-bw / 2, bh, zf], [0, v1]]]) { signs.pos.push(p[0], p[1], p[2]); signs.nor.push(0, 0, 1); signs.uv.push(t[0], t[1]); }
        place(signs, from3, x, gy + top + 1.6, z, yaw); roofPart(new T.BoxGeometry(bw * 0.9, 1.6, 0.3).translate(0, top + 0.8, 0), "#2a2f3c", x, gy, z, yaw); stats.billboards++; }
      stats.shapes[kind] = (stats.shapes[kind] || 0) + 1; };
    const KINDS = ["slab", "setback", "setback", "spire", "twin", "slab"];
    for (const [x, z] of list) { const kind = KINDS[Math.floor(rnd() * KINDS.length)], far = Math.hypot(x - cx, z - cz) / Rm, h = (18 + rnd() * 50) * (0.8 + far * 0.35) * (kind === "spire" ? 1.35 : 1), w = 9 + rnd() * 8, d = 8 + rnd() * 7; tower(near, x, z, h, w, d, kind, true); stats.towers++; }
    /* the far city: a ring of towers behind the near one, read through the haze, no clutter */
    const nf = Math.round(o.far != null ? o.far : 70); for (let i = 0; i < nf; i++) { const a = (i / nf) * Math.PI * 2 + rnd() * 0.08, d = Rm * (2.8 + rnd() * 1.4), x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d; tower(farB, x, z, 40 + rnd() * 110, 12 + rnd() * 14, 12 + rnd() * 12, rnd() < 0.3 ? "setback" : "slab", false); stats.far++; }
    const geoOf = (b) => { const q = new T.BufferGeometry(); q.setAttribute("position", new T.Float32BufferAttribute(b.pos, 3)); q.setAttribute("normal", new T.Float32BufferAttribute(b.nor, 3)); q.setAttribute("uv", new T.Float32BufferAttribute(b.uv, 2)); q.computeBoundingSphere(); return typeof pkSeqIndex === "function" ? pkSeqIndex(q) : q; };
    const facade = new T.MeshStandardMaterial({ map: tex.map, emissiveMap: tex.emissive, emissive: "#ffffff", emissiveIntensity: 1.6, roughness: 0.62, metalness: 0.12, envMapIntensity: 0.35 }); facade.userData.craftKind = "none";
    if (near.pos.length) { const m = new T.Mesh(geoOf(near), facade); m.name = "skyline-near"; m.castShadow = false; m.receiveShadow = true; m.userData.noSolid = true; g.add(m); }
    if (farB.pos.length) { const fm = facade.clone(); fm.emissiveIntensity = 0.9; fm.userData.craftKind = "none"; const m = new T.Mesh(geoOf(farB), fm); m.name = "skyline-far"; m.userData.noSolid = true; g.add(m); }
    if (roofG.length && typeof pktJoin === "function") { const rm = new T.Mesh(typeof pkSeqIndex === "function" ? pkSeqIndex(pktJoin(roofG, roofC)) : pktJoin(roofG, roofC), new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.4 })); rm.name = "skyline-roofs"; rm.userData.noSolid = true; rm.material.userData.craftKind = "metal"; g.add(rm); }
    if (neonG.length && typeof pktJoin === "function") try { const nm = new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false }); nm.userData.craftKind = "none"; const m = new T.Mesh(pktJoin(neonG, neonC), nm); m.name = "glow-skyline-neon"; m.userData.noSolid = true; m.userData.craft = "none"; g.add(m); } catch (e) {}
    const st = pksSignTextures(); if (st && signs.pos.length) { const sm = new T.MeshBasicMaterial({ map: st.map, transparent: true, side: T.DoubleSide, toneMapped: false, depthWrite: false }); const m = new T.Mesh(geoOf(signs), sm); m.name = "glow-skyline-signs"; m.renderOrder = 3; m.userData.noSolid = true; m.userData.craft = "none"; g.add(m); }
    if (beacons.length) { const bm = new T.MeshBasicMaterial({ color: "#ff3030", toneMapped: false }), b = new T.InstancedMesh(new T.SphereGeometry(0.45, 8, 6), bm, beacons.length); beacons.forEach(([x, y, z], i) => { M.makeTranslation(x, y, z); b.setMatrixAt(i, M); }); b.count = beacons.length; b.name = "glow-aircraft-lights"; b.userData.noSolid = true; b.userData.craft = "none";
      b.onBeforeRender = () => { const t = (typeof performance !== "undefined" ? performance.now() : Date.now()) / 1000, on = t % 1.6 < 0.3; bm.color.set(on ? "#ff3a3a" : "#3a0808"); }; g.add(b); stats.beacons = beacons.length; }
    /* wet street: a glossy dark band along both sides of the road, catching the signs and the sky */
    if (Array.isArray(o.pts) && o.pts.length > 2) { const pts = o.pts, inner = (o.road || 6) + 3.2, outer = Math.max(inner + 2, (o.clear || 20) - 3), pos = [], nor = [];
      for (const side of [-1, 1]) for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length], c0 = pts[(i + pts.length - 1) % pts.length], c1 = pts[(i + 2) % pts.length], n0 = [-(b.z - c0.z), b.x - c0.x], n1 = [-(c1.z - a.z), c1.x - a.x], l0 = Math.hypot(...n0) || 1, l1 = Math.hypot(...n1) || 1;
        const P = (q, n, l, r) => [q.x + (n[0] / l) * r * side, q.z + (n[1] / l) * r * side], A0 = P(a, n0, l0, inner), A1 = P(a, n0, l0, outer), B0 = P(b, n1, l1, inner), B1 = P(b, n1, l1, outer), y = (p) => ground(p[0], p[1]) + 0.06;
        for (const p of [A0, A1, B1, A0, B1, B0]) { pos.push(p[0], y(p), p[1]); nor.push(0, 1, 0); } }
      const wg = new T.BufferGeometry(); wg.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); wg.setAttribute("normal", new T.Float32BufferAttribute(nor, 3)); wg.computeBoundingSphere(); if (typeof pkSeqIndex === "function") pkSeqIndex(wg);
      const wm = new T.MeshStandardMaterial({ color: "#0c0f18", roughness: 0.06, metalness: 0.85, envMapIntensity: 1.6, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1 }); wm.userData.craftKind = "none";
      const wet = new T.Mesh(wg, wm); wet.name = "wet-street"; wet.receiveShadow = true; wet.userData.noSolid = true; g.add(wet); stats.wet = true; }
    g.userData.stats = stats; return { group: g, stats };
  } catch (e) { return null; }
}
try { Object.assign(globalThis, { pktSkyline, pksSkyTextures }); } catch (e) {}
