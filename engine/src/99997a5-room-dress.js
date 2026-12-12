
/* ---------- LOOK-G: rooms that are rooms, not closed boxes ----------
   In the renders a house, a hospital or a station was a set of sealed boxes: bare walls meeting a bare ceiling, doors as holes, no window,
   nothing on the walls. This dresses every room of an inside world the way such rooms are built:
   - windows on the outer walls with a view out (sky and hills by day, stars and a planet from a station or a ship), a frame, a sill and a
     cross bar, and in daylit places a soft shaft of light falling from the window onto the floor;
   - a frame round every doorway, skirting along the foot of the walls and a moulding under the ceiling;
   - ceiling detail by kind of place: beams in a house, a castle or a shop, a tile grid in a hospital, an office or a school, ribs in a station;
   - something on the walls by kind of place: framed pictures in a house, a castle, a shop or a museum, glowing screens in a station, a lab or
     a ship, notice boards in a school or a hospital.
   Underground places (a bunker, a data hall) get no windows. Everything is merged by material: the trim is one draw, the views one, the
   pictures one, the light shafts one. Original content only. Never throws. Returns what it added. */
/** a merged geometry gets a plain index (0, 1, 2, ...): other passes call toNonIndexed() on what they meet, which warns on an unindexed one */
function pkSeqIndex(q) { try { const n = q.attributes.position.count, a = new (n > 65535 ? Uint32Array : Uint16Array)(n); for (let i = 0; i < n; i++) a[i] = i; q.setIndex(new THREE.BufferAttribute(a, 1)); } catch (e) {} return q; }
const BPW_NO_WINDOWS = ["bunker", "datahall"];
const BPW_SPACE_VIEW = ["station", "spaceship", "ship", "base", "lab"];
const BPW_DAYLIT = ["house", "castle", "hospital", "shop", "school", "museum", "office", "hotel", "temple", "library", "cottage", "manor", "tavern", "industrial"];
const BPW_PICTURES = ["house", "castle", "shop", "museum", "hotel", "manor", "library", "cottage", "tavern", "temple", "gallery"];
const BPW_SCREENS = ["station", "spaceship", "ship", "lab", "base", "industrial", "datahall", "bunker", "office"];
const BPW_BEAMS = ["house", "castle", "shop", "cottage", "tavern", "manor", "temple", "library"];
let bpwViewTex = {}, bpwArtTex = null;
/** The view out of a window: a picture per kind of view ("day" sky and hills, "space" stars and a planet), shared by every window. */
function bpwViewTexture(kind) {
  if (bpwViewTex[kind]) return bpwViewTex[kind]; if (typeof document === "undefined") return null;
  try { const c = document.createElement("canvas"); c.width = 256; c.height = 256; const x = c.getContext("2d"); if (!x) return null; let s = kind === "space" ? 91 : 37; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    if (kind === "space") { const gr = x.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, "#02030a"); gr.addColorStop(1, "#0b1030"); x.fillStyle = gr; x.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 220; i++) { const b = 0.4 + rnd() * 0.6; x.fillStyle = `rgba(255,255,255,${b})`; const r = rnd() < 0.08 ? 1.6 : 0.8; x.beginPath(); x.arc(rnd() * 256, rnd() * 256, r, 0, 6.3); x.fill(); }
      const pg = x.createRadialGradient(170, 330, 40, 170, 330, 190); pg.addColorStop(0, "#5fa0ff"); pg.addColorStop(0.55, "#2f5fbf"); pg.addColorStop(0.9, "#0e1d4a"); pg.addColorStop(1, "rgba(14,29,74,0)"); x.fillStyle = pg; x.beginPath(); x.arc(170, 330, 190, 0, 6.3); x.fill();
      x.strokeStyle = "rgba(150,210,255,0.5)"; x.lineWidth = 3; x.beginPath(); x.arc(170, 330, 186, Math.PI * 1.05, Math.PI * 1.95); x.stroke(); }
    else { const gr = x.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, "#5f9ff0"); gr.addColorStop(0.6, "#bcdcff"); gr.addColorStop(1, "#e8f2ff"); x.fillStyle = gr; x.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 5; i++) { x.fillStyle = "rgba(255,255,255,0.75)"; const cx = rnd() * 256, cy = 30 + rnd() * 70; for (let k = 0; k < 4; k++) { x.beginPath(); x.arc(cx + k * 12, cy + (k % 2) * 4, 10 + rnd() * 8, 0, 6.3); x.fill(); } }
      for (const [y0, col, amp] of [[150, "#8fb59a", 24], [175, "#5d9a5a", 20], [205, "#3f7a3f", 16]]) { x.fillStyle = col; x.beginPath(); x.moveTo(0, 256); for (let px = 0; px <= 256; px += 8) x.lineTo(px, y0 - Math.sin(px * 0.03 + y0) * amp - rnd() * 4); x.lineTo(256, 256); x.fill(); }
      for (let i = 0; i < 26; i++) { const tx = rnd() * 256, ty = 200 + rnd() * 40; x.fillStyle = "#2f5f33"; x.beginPath(); x.arc(tx, ty, 5 + rnd() * 5, 0, 6.3); x.fill(); } }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; bpwViewTex[kind] = t; return t; } catch (e) { return null; }
}
/** Pictures and screens for the walls: one picture of 8 cells (4 painted landscapes and still lifes, 4 glowing screens), shared. */
function bpwWallArt() {
  if (bpwArtTex) return bpwArtTex; if (typeof document === "undefined") return null;
  try { const c = document.createElement("canvas"); c.width = 512; c.height = 256; const x = c.getContext("2d"); if (!x) return null; let s = 5; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    const pal = [["#e9c46a", "#f4a261", "#2a9d8f", "#264653"], ["#d8e2dc", "#ffcad4", "#9d8189", "#6d6875"], ["#90be6d", "#43aa8b", "#577590", "#f9c74f"], ["#e07a5f", "#3d405b", "#81b29a", "#f2cc8f"]];
    for (let i = 0; i < 4; i++) { const px = i * 128, P = pal[i]; const gr = x.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, P[0]); gr.addColorStop(1, P[1]); x.fillStyle = gr; x.fillRect(px, 0, 128, 128);
      if (i % 2 === 0) { for (let k = 0; k < 3; k++) { x.fillStyle = P[2 + (k % 2)]; x.beginPath(); x.moveTo(px, 128); for (let q = 0; q <= 128; q += 8) x.lineTo(px + q, 70 + k * 16 - Math.sin(q * 0.05 + k) * 14); x.lineTo(px + 128, 128); x.fill(); } x.fillStyle = "#fff3c4"; x.beginPath(); x.arc(px + 90, 34, 12, 0, 6.3); x.fill(); }
      else { x.fillStyle = P[3]; x.fillRect(px + 20, 80, 88, 30); x.fillStyle = P[2]; x.beginPath(); x.ellipse(px + 64, 62, 22, 26, 0, 0, 6.3); x.fill(); for (let k = 0; k < 3; k++) { x.fillStyle = P[(k + 1) % 4]; x.beginPath(); x.arc(px + 40 + k * 22, 50 - k * 6, 9, 0, 6.3); x.fill(); } }
      for (let k = 0; k < 400; k++) { x.fillStyle = `rgba(${rnd() < 0.5 ? "0,0,0" : "255,255,255"},0.05)`; x.fillRect(px + rnd() * 128, rnd() * 128, 2, 2); } }
    for (let i = 0; i < 4; i++) { const px = i * 128, y0 = 128; x.fillStyle = "#06121c"; x.fillRect(px, y0, 128, 128); const col = ["#5fe3ff", "#9ff0c8", "#ffb347", "#c49bff"][i]; x.strokeStyle = col; x.fillStyle = col; x.lineWidth = 2;
      if (i === 0) { x.beginPath(); for (let q = 0; q < 120; q += 4) x.lineTo(px + 4 + q, y0 + 70 - Math.sin(q * 0.12) * 20 - rnd() * 8); x.stroke(); }
      else if (i === 1) { for (let k = 0; k < 9; k++) x.fillRect(px + 10 + k * 12, y0 + 110 - (20 + rnd() * 70), 8, 20 + rnd() * 70); }
      else if (i === 2) { x.beginPath(); x.arc(px + 64, y0 + 64, 40, 0, 6.3); x.stroke(); x.beginPath(); x.arc(px + 64, y0 + 64, 24, 0, 6.3); x.stroke(); x.beginPath(); x.moveTo(px + 64, y0 + 64); x.lineTo(px + 96, y0 + 40); x.stroke(); }
      else { for (let k = 0; k < 8; k++) x.fillRect(px + 10, y0 + 12 + k * 13, 30 + rnd() * 80, 5); }
      x.strokeRect(px + 3, y0 + 3, 122, 122); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; bpwArtTex = t; return t; } catch (e) { return null; }
}
/** Dress the rooms of one inside world. g: the rooms' group; I: bp.interior; h: room height. */
/* LF8: kinds of place whose walls get wood panelling under a dado rail */
const BPW_WAINSCOT = ["house", "castle", "shop"];
function bpwRoomDress(g, I, h, bp) {
  const out = { windows: 0, frames: 0, pictures: 0, screens: 0, beams: 0, shafts: 0, skirting: 0 };
  try { if (!g || !I || !Array.isArray(I.rooms) || typeof THREE === "undefined") return out;
    const T = THREE, kind = String(I.kind || "house"), rooms = I.rooms.filter((r) => !r.deck && r.w > 1.5 && r.d > 1.5), doors = Array.isArray(I.doors) ? I.doors : [], W = 0.3;
    const trimCol = I.trim || "#6b4a2f", wainCol = "#5c3a24", wood = "#5a3d26", frameCol = BPW_SPACE_VIEW.includes(kind) ? "#9aa3b5" : kind === "hospital" || kind === "office" || kind === "school" ? "#e8e8e4" : trimCol;
    const parts = [], cols = [], box = (x, y, z, w, hh, d, col) => { parts.push(new T.BoxGeometry(w, hh, d).translate(x, y, z)); cols.push(col); };
    const inside = (x, z) => rooms.some((q) => Math.abs(x - q.x) < q.w / 2 - 0.05 && Math.abs(z - q.z) < q.d / 2 - 0.05);
    const nearDoor = (x, z, r) => doors.some((d) => Math.hypot(d.x - x, d.z - z) < r);
    const views = { pos: [], nor: [], uv: [] }, art = { pos: [], nor: [], uv: [] }, glow = { pos: [], nor: [], uv: [] }, shafts = { pos: [], col: [] };
    /* a flat quad on a wall: centre (x, y, z), width w, height hh, facing the room along (nx, nz); uv rectangle [u0, v0, u1, v1] */
    const quad = (buf, x, y, z, w, hh, nx, nz, uv) => { const tx = nz, tz = -nx, /* counter-clockwise seen from the room */ a = [x - tx * w / 2, y - hh / 2, z - tz * w / 2], b = [x + tx * w / 2, y - hh / 2, z + tz * w / 2], c = [x + tx * w / 2, y + hh / 2, z + tz * w / 2], d = [x - tx * w / 2, y + hh / 2, z - tz * w / 2];
      for (const [p, t] of [[a, [uv[0], uv[1]]], [b, [uv[2], uv[1]]], [c, [uv[2], uv[3]]], [a, [uv[0], uv[1]]], [c, [uv[2], uv[3]]], [d, [uv[0], uv[3]]]]) { buf.pos.push(p[0], p[1], p[2]); buf.nor.push(nx, 0, nz); buf.uv.push(t[0], t[1]); } };
    const viewKind = BPW_SPACE_VIEW.includes(kind) ? "space" : "day", windows = !BPW_NO_WINDOWS.includes(kind), daylit = BPW_DAYLIT.includes(kind);
    for (const r of rooms) {
      const x0 = r.x - r.w / 2, x1 = r.x + r.w / 2, z0 = r.z - r.d / 2, z1 = r.z + r.d / 2;
      /* the four sides: [start, end, inward normal] */
      const sides = [[[x0, z0], [x1, z0], [0, 1]], [[x0, z1], [x1, z1], [0, -1]], [[x0, z0], [x0, z1], [1, 0]], [[x1, z0], [x1, z1], [-1, 0]]];
      for (const [A, B, N] of sides) {
        const len = Math.hypot(B[0] - A[0], B[1] - A[1]), ux = (B[0] - A[0]) / (len || 1), uz = (B[1] - A[1]) / (len || 1), face = W / 2 + 0.02, at = (t, off) => [A[0] + ux * t + N[0] * off, A[1] + uz * t + N[1] * off];
        /* skirting and the moulding under the ceiling, broken at the doors */
        { let a0 = 0.15; const cuts = doors.map((d) => ux ? (Math.abs(d.z - A[1]) < 0.3 ? d.x - A[0] : null) : (Math.abs(d.x - A[0]) < 0.3 ? d.z - A[1] : null)).filter((t) => t != null && t > 0 && t < len).sort((p, q) => p - q);
          const run = (t0, t1) => { if (t1 - t0 < 0.2) return; const m = at((t0 + t1) / 2, face + 0.015), ll = t1 - t0; box(m[0], 0.08, m[1], ux ? ll : 0.04, 0.16, ux ? 0.04 : ll, trimCol); out.skirting++;
            if (BPW_WAINSCOT.includes(kind)) { /* LF8: a home's wall has panelling under a dado rail (live: a Victorian hall read as a drab beige box) */ const mw = at((t0 + t1) / 2, face + 0.006); box(mw[0], 0.5, mw[1], ux ? ll : 0.012, 0.84, ux ? 0.012 : ll, wainCol); const md = at((t0 + t1) / 2, face + 0.02); box(md[0], 0.95, md[1], ux ? ll : 0.05, 0.07, ux ? 0.05 : ll, trimCol); for (let t = t0 + 0.6; t < t1 - 0.3; t += 1.1) { const mp = at(t, face + 0.016); box(mp[0], 0.5, mp[1], ux ? 0.05 : 0.02, 0.62, ux ? 0.02 : 0.05, trimCol); } out.wainscot = (out.wainscot || 0) + 1; } };
          for (const c of cuts) { run(a0, c - 1.25); a0 = c + 1.25; } run(a0, len - 0.15);
          const m2 = at(len / 2, face + 0.04); box(m2[0], h - 0.08, m2[1], ux ? len - 0.1 : 0.1, 0.14, ux ? 0.1 : len - 0.1, trimCol); }
        /* outer wall: no room beyond it */
        const probe = (t) => { const p = at(t, -0.9); return !inside(p[0], p[1]); }, outer = probe(len * 0.25) && probe(len * 0.5) && probe(len * 0.75);
        if (outer && windows && len > 2.6) { const n = Math.max(1, Math.min(3, Math.floor(len / 4))), ww = viewKind === "space" ? 2.4 : 1.5, wh = viewKind === "space" ? 1.2 : 1.5, sill = viewKind === "space" ? 1.2 : 0.95, wy = sill + wh / 2;
          for (let k = 0; k < n; k++) { const t = (len / (n + 1)) * (k + 1), p = at(t, face + 0.01); if (nearDoor(p[0], p[1], 1.9) || t < 1.1 || t > len - 1.1) continue;
            const u0 = (k * 0.31 + (r.x * 0.013)) % 0.5; quad(views, p[0], wy, p[1], ww, wh, N[0], N[1], [u0, 0.25, u0 + 0.5, 0.95]);
            /* the frame, the cross bar and the sill */ const fw = 0.09, fx = (dx, dz) => [p[0] + N[0] * 0.03 + dx, p[1] + N[1] * 0.03 + dz], tx = -N[1], tz = N[0];
            for (const s of [-1, 1]) { const q = fx(tx * s * (ww / 2), tz * s * (ww / 2)); box(q[0], wy, q[1], ux ? fw : 0.08, wh + fw * 2, ux ? 0.08 : fw, frameCol); const q2 = fx(0, 0); box(q2[0], wy + s * (wh / 2), q2[1], ux ? ww + fw * 2 : 0.08, fw, ux ? 0.08 : ww + fw * 2, frameCol); }
            { const q = fx(0, 0); box(q[0], wy, q[1], ux ? 0.05 : 0.06, wh, ux ? 0.06 : 0.05, frameCol); box(q[0], wy, q[1], ux ? ww : 0.06, 0.05, ux ? 0.06 : ww, frameCol); const s2 = fx(N[0] * 0.1, N[1] * 0.1); box(s2[0], sill - 0.04, s2[1], ux ? ww + 0.3 : 0.26, 0.07, ux ? 0.26 : ww + 0.3, frameCol); }
            out.windows++;
            /* the light falling in: from the window's opening down to a patch on the floor, a little into the room */
            if (daylit) { const reach = 2.6, tx2 = -N[1] * ww / 2, tz2 = N[0] * ww / 2, top = [p[0] + N[0] * 0.05, wy + wh / 2, p[1] + N[1] * 0.05], bot = [p[0] + N[0] * (reach + 0.4), 0.02, p[1] + N[1] * (reach + 0.4)];
              const a = [top[0] - tx2, top[1], top[2] - tz2], b = [top[0] + tx2, top[1], top[2] + tz2], c2 = [bot[0] + tx2 * 1.3, bot[1], bot[2] + tz2 * 1.3], d2 = [bot[0] - tx2 * 1.3, bot[1], bot[2] - tz2 * 1.3], lo = [top[0] - tx2, wy - wh / 2, top[2] - tz2], lo2 = [top[0] + tx2, wy - wh / 2, top[2] + tz2];
              for (const [pp, al] of [[a, 0.5], [b, 0.5], [c2, 0.0], [a, 0.5], [c2, 0.0], [d2, 0.0], [lo, 0.35], [lo2, 0.35], [c2, 0.0], [lo, 0.35], [c2, 0.0], [d2, 0.0]]) { shafts.pos.push(pp[0], pp[1], pp[2]); shafts.col.push(al, al, al); } out.shafts++; } } }
        /* something on an inner wall that has no door near its middle */
        else if (!outer && len > 3.2) { const t = [0.5, 0.3, 0.7].map((f) => len * f).find((tt) => { const q = at(tt, face + 0.02); return !nearDoor(q[0], q[1], 1.9); }), p = t != null ? at(t, face + 0.02) : null; if (p) { /* the middle of the wall, or a third along it when a door stands at the middle */
          if (BPW_PICTURES.includes(kind)) { const cell = Math.floor(((r.x * 7 + r.z * 13 + t * 3) % 4 + 4) % 4), pw = Math.min(1.4, len * 0.3), ph = pw * 0.78; quad(art, p[0], 1.65, p[1], pw, ph, N[0], N[1], [cell * 0.25, 0.5, cell * 0.25 + 0.25, 1]);
            const tx = -N[1], tz = N[0]; for (const s of [-1, 1]) { box(p[0] + tx * s * (pw / 2 + 0.04), 1.65, p[1] + tz * s * (pw / 2 + 0.04), ux ? 0.08 : 0.05, ph + 0.16, ux ? 0.05 : 0.08, kind === "castle" || kind === "museum" ? "#b8923c" : wood); box(p[0], 1.65 + s * (ph / 2 + 0.04), p[1], ux ? pw + 0.16 : 0.05, 0.08, ux ? 0.05 : pw + 0.16, kind === "castle" || kind === "museum" ? "#b8923c" : wood); } out.pictures++; }
          else if (BPW_SCREENS.includes(kind)) { const cell = Math.floor(((r.x * 5 + r.z * 3) % 4 + 4) % 4), pw = Math.min(1.8, len * 0.35), ph = pw * 0.56; quad(glow, p[0], 1.7, p[1], pw, ph, N[0], N[1], [cell * 0.25, 0, cell * 0.25 + 0.25, 0.5]); const tx = -N[1], tz = N[0], b2 = [p[0] - N[0] * 0.01, p[1] - N[1] * 0.01]; box(b2[0], 1.7, b2[1], ux ? pw + 0.12 : 0.05, ph + 0.12, ux ? 0.05 : pw + 0.12, "#1b1f26"); void tx; void tz; out.screens++; }
          else { /* a notice board */ box(p[0], 1.6, p[1], ux ? 1.6 : 0.05, 1.0, ux ? 0.05 : 1.6, "#b58a5a"); for (let k = 0; k < 4; k++) { const q = at(t - 0.55 + k * 0.36, face + 0.06); box(q[0], 1.55 + (k % 2) * 0.22, q[1], ux ? 0.28 : 0.02, 0.36, ux ? 0.02 : 0.28, ["#fffbe6", "#ffe0e0", "#e0f0ff", "#f0ffe0"][k]); } out.pictures++; } } } }
      /* the ceiling */
      if (BPW_BEAMS.includes(kind)) { const across = r.w >= r.d ? "z" : "x", L = across === "z" ? r.d : r.w, span = across === "z" ? r.w : r.d; for (let s = -span / 2 + 1.2; s < span / 2 - 0.6; s += 2.4) { if (across === "z") box(r.x + s, h - 0.16, r.z, 0.22, 0.3, L - 0.1, wood); else box(r.x, h - 0.16, r.z + s, L - 0.1, 0.3, 0.22, wood); out.beams++; } }
      else if (["hospital", "office", "school", "lab"].includes(kind)) { for (let s = -r.w / 2 + 1.2; s < r.w / 2; s += 1.2) box(r.x + s, h - 0.03, r.z, 0.04, 0.04, r.d - 0.1, "#b9bdc2"); for (let s = -r.d / 2 + 1.2; s < r.d / 2; s += 1.2) box(r.x, h - 0.03, r.z + s, r.w - 0.1, 0.04, 0.04, "#b9bdc2"); out.beams++; }
      else if (BPW_SPACE_VIEW.includes(kind)) { for (let s = -r.w / 2 + 2; s < r.w / 2 - 1; s += 3) { box(r.x + s, h - 0.2, r.z, 0.3, 0.4, r.d - 0.1, "#3a4150"); out.beams++; } } }
    /* a frame round every doorway */
    for (const d of doors) { const alongX = rooms.some((q) => Math.abs(d.z - (q.z - q.d / 2)) < 0.3 || Math.abs(d.z - (q.z + q.d / 2)) < 0.3), dep = W + 0.14;
      for (const s of [-1, 1]) { if (alongX) box(d.x + s * 1.24, 1.3, d.z, 0.12, 2.6, dep, trimCol); else box(d.x, 1.3, d.z + s * 1.24, dep, 2.6, 0.12, trimCol); }
      if (alongX) box(d.x, 2.62, d.z, 2.6, 0.14, dep, trimCol); else box(d.x, 2.62, d.z, dep, 0.14, 2.6, trimCol); out.frames++; }
    const mk = (buf) => { const q = new T.BufferGeometry(); q.setAttribute("position", new T.Float32BufferAttribute(buf.pos, 3)); q.setAttribute("normal", new T.Float32BufferAttribute(buf.nor, 3)); q.setAttribute("uv", new T.Float32BufferAttribute(buf.uv, 2)); q.computeBoundingSphere(); return pkSeqIndex(q); };
    if (parts.length && typeof pktJoin === "function") { const m = new T.Mesh(pkSeqIndex(pktJoin(parts, cols)), new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.05 })); m.name = "room-trim"; m.castShadow = false; m.receiveShadow = true; m.userData.noSolid = true; m.userData.craft = "none"; m.userData.noMerge = true; g.add(m); }
    const vt = bpwViewTexture(viewKind); if (vt && views.pos.length) { const m = new T.Mesh(mk(views), new T.MeshBasicMaterial({ map: vt, fog: false, toneMapped: viewKind === "day" })); m.name = "glow-window-views"; m.userData.noSolid = true; m.userData.craft = "none"; m.userData.noMerge = true; g.add(m); }
    const at2 = bpwWallArt(); if (at2 && art.pos.length) { const m = new T.Mesh(mk(art), new T.MeshStandardMaterial({ map: at2, roughness: 0.75 })); m.name = "room-pictures"; m.userData.noSolid = true; m.userData.craft = "none"; m.userData.noMerge = true; g.add(m); }
    if (at2 && glow.pos.length) { const m = new T.Mesh(mk(glow), new T.MeshBasicMaterial({ map: at2, toneMapped: false })); m.name = "glow-room-screens"; m.userData.noSolid = true; m.userData.craft = "none"; m.userData.noMerge = true; g.add(m); }
    if (shafts.pos.length) { const q = new T.BufferGeometry(); q.setAttribute("position", new T.Float32BufferAttribute(shafts.pos, 3)); q.setAttribute("color", new T.Float32BufferAttribute(shafts.col, 3)); pkSeqIndex(q); const m = new T.Mesh(q, new T.MeshBasicMaterial({ color: "#fff1d0", vertexColors: true, transparent: true, opacity: 0.22, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, fog: false, toneMapped: false })); m.name = "light-window-shafts"; /* LF8: a shaft fades out close to the camera (live: the camera in a hall stood inside one and a grey band lay across the lower screen) */ m.material.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying float vLf8Depth;").replace("#include <project_vertex>", "#include <project_vertex>\nvLf8Depth = -mvPosition.z;"); sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vLf8Depth;").replace("#include <dithering_fragment>", "#include <dithering_fragment>\ngl_FragColor.rgb *= smoothstep(2.5, 6.0, vLf8Depth);"); }; m.material.customProgramCacheKey = () => "lf8-shaft"; m.renderOrder = 4; m.userData.noSolid = true; m.userData.craft = "none"; m.userData.noMerge = true; g.add(m); }
  } catch (e) { /* the rooms stand as they are */ }
  g.userData.dress = out; return out;
}
try { Object.assign(globalThis, { bpwRoomDress, pkSeqIndex }); } catch (e) {}
