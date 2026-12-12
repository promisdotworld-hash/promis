
/* ---------- LF8: the outside of a home seen from the Lab's overview ----------
   Live: a Victorian house mystery was, from outside, a flat dark box of slabs floating in a dark void. An inside world of a kind people live or
   visit in (a house, a castle, a shop, a school, a museum, an office) now stands on a lawn with a path to its front door, and has walls with
   windows, a roof in its kind's shape, a porch at the door and a few trees and a fence round its garden. The shell faces outward only, so from
   inside the rooms nothing of it is seen (its inner faces are culled). Its materials carry a little of their own light, because an inside world
   keeps the sun off. Stations, labs, bunkers, ships and spaceships keep no outside. One merged mesh per material. Never throws. */
const BPW_SHELL_KINDS = { house: { wall: "#8c6a52", roof: "#4a3b36", trim: "#efe6d4", roofKind: "gable" }, castle: { wall: "#8a857c", roof: "#4b5564", trim: "#b8b0a2", roofKind: "battlement" }, shop: { wall: "#a8744e", roof: "#5a3a2a", trim: "#f0e6d0", roofKind: "gable" }, school: { wall: "#a65a48", roof: "#4a4f58", trim: "#e8e4da", roofKind: "flat" }, museum: { wall: "#d8d0c0", roof: "#7a7468", trim: "#f4f0e6", roofKind: "flat" }, office: { wall: "#8a939c", roof: "#5a6068", trim: "#dfe4ea", roofKind: "flat" } };
function bpwHouseShell(scene, bp) {
  const out = { shell: false, windows: 0, trees: 0 };
  try {
    const I = bp && bp.interior; if (!I || !Array.isArray(I.rooms) || !I.rooms.length || typeof THREE === "undefined" || !scene) return out;
    const K = BPW_SHELL_KINDS[String(I.kind || "")]; if (!K) return out;
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, decks = 1; for (const r of I.rooms) { x0 = Math.min(x0, r.x - r.w / 2); x1 = Math.max(x1, r.x + r.w / 2); z0 = Math.min(z0, r.z - r.d / 2); z1 = Math.max(z1, r.z + r.d / 2); decks = Math.max(decks, (r.deck || 0) + 1); }
    const h = +I.height || 3.2, H = h * decks + 0.3, pad = 0.35, W = x1 - x0 + pad * 2, D = z1 - z0 + pad * 2, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    const g = new THREE.Group(); g.name = "house-shell"; g.userData.noSolid = true;
    const mats = new Map(), mat = (c, glow) => { const k = c + (glow || 0); if (!mats.has(k)) { const m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.85, emissive: new THREE.Color(c), emissiveIntensity: glow == null ? 0.45 : glow }); mats.set(k, m); } return mats.get(k); };
    const parts = new Map(), put = (geo, c, glow) => { const k = c + "|" + (glow == null ? "" : glow); if (!parts.has(k)) parts.set(k, { c, glow, geos: [] }); parts.get(k).geos.push(geo); };
    const box = (w, hh, d, x, y, z, c, glow) => put(new THREE.BoxGeometry(w, hh, d).translate(x, y, z), c, glow);
    /* the ground: a lawn round the house, a path to the door, a darker bed along the walls */
    box(W + 26, 0.1, D + 26, cx, -0.12, cz, "#5f8a45", 0.4); box(420, 0.1, 420, cx, -0.2, cz, "#6f8f52", 0.32); /* the land beyond the garden, out to the haze */ box(6, 0.04, 1.6, x0 - pad - 3.2, -0.04, cz, "#b9ab90", 0.4); box(W + 1.2, 0.05, D + 1.2, cx, -0.06, cz, "#4a3a2a", 0.35);
    /* the walls: four slabs a little outside the rooms, outward faces only (BoxGeometry faces point out; the inner side is culled) */
    const wt = 0.25; box(W, H, wt, cx, H / 2 - 0.05, z0 - pad, K.wall); box(W, H, wt, cx, H / 2 - 0.05, z1 + pad, K.wall); box(wt, H, D, x0 - pad, H / 2 - 0.05, cz, K.wall); box(wt, H, D, x1 + pad, H / 2 - 0.05, cz, K.wall);
    /* a band and corners in the trim colour, one band per floor */
    for (let k = 1; k <= decks; k++) { const y = k * h; box(W + 0.12, 0.18, wt + 0.12, cx, y, z0 - pad, K.trim); box(W + 0.12, 0.18, wt + 0.12, cx, y, z1 + pad, K.trim); box(wt + 0.12, 0.18, D + 0.12, x0 - pad, y, cz, K.trim); box(wt + 0.12, 0.18, D + 0.12, x1 + pad, y, cz, K.trim); }
    for (const [x, z] of [[x0 - pad, z0 - pad], [x1 + pad, z0 - pad], [x0 - pad, z1 + pad], [x1 + pad, z1 + pad]]) box(0.4, H, 0.4, x, H / 2 - 0.05, z, K.trim);
    /* windows on the long sides: a warm lit pane in a trim frame, every 2.4 m, on every floor */
    for (let k = 0; k < decks; k++) { const wy = k * h + h * 0.55; for (let x = x0 + 1.2; x < x1 - 0.8; x += 2.4) for (const s of [-1, 1]) { const z = s < 0 ? z0 - pad - wt / 2 - 0.02 : z1 + pad + wt / 2 + 0.02; box(1.2, 1.5, 0.06, x, wy, z, K.trim); box(0.95, 1.25, 0.08, x, wy, z, "#ffd08a", 0.9); box(0.08, 1.25, 0.1, x, wy, z, K.trim); out.windows++; } }
    /* the roof */
    if (K.roofKind === "gable") { const rh = Math.min(5, D * 0.45), sl = Math.hypot(D / 2 + 0.6, rh); for (const s of [-1, 1]) { const geo = new THREE.BoxGeometry(W + 1.0, 0.25, sl).rotateX(s * Math.atan2(rh, D / 2 + 0.6)).translate(cx, H + rh / 2, cz + s * (D / 4 + 0.15)); put(geo, K.roof, 0.35); }
      const tri = new THREE.Shape(); tri.moveTo(-D / 2, 0); tri.lineTo(D / 2, 0); tri.lineTo(0, rh); tri.lineTo(-D / 2, 0); for (const s of [-1, 1]) { const geo = new THREE.ShapeGeometry(tri).rotateY(s < 0 ? -Math.PI / 2 : Math.PI / 2).translate(s < 0 ? x0 - pad : x1 + pad, H, cz); put(geo, K.wall); }
      box(0.7, 2.2, 0.7, cx + W * 0.25, H + rh * 0.6, cz + D * 0.12, "#6a4a3a"); }
    else if (K.roofKind === "battlement") { box(W, 0.3, D, cx, H, cz, K.roof, 0.35); for (let x = x0; x <= x1; x += 1.6) for (const z of [z0 - pad, z1 + pad]) box(0.8, 0.9, 0.5, x, H + 0.6, z, K.wall); }
    else { box(W + 0.4, 0.4, D + 0.4, cx, H + 0.1, cz, K.roof, 0.35); box(W + 0.6, 0.5, 0.3, cx, H + 0.45, z0 - pad, K.trim); box(W + 0.6, 0.5, 0.3, cx, H + 0.45, z1 + pad, K.trim); }
    /* the porch at the front door (the near end of the hall, where the hero comes in): steps, two posts and a little roof */
    { const px = x0 - pad - 1.1; box(2.0, 0.3, 3.0, px, 0.1, cz, K.trim); box(1.0, 0.18, 2.6, px - 1.2, 0.02, cz, K.trim); for (const s of [-1, 1]) box(0.22, 2.8, 0.22, px - 0.8, 1.5, cz + s * 1.3, K.trim); box(2.4, 0.2, 3.4, px - 0.1, 2.95, cz, K.roof, 0.35); box(0.1, 2.2, 1.2, x0 - pad - wt / 2 - 0.05, 1.1, cz, "#3e2616"); }
    /* a fence round the garden and trees in it */
    { const fx0 = x0 - 9, fx1 = x1 + 9, fz0 = z0 - 9, fz1 = z1 + 9; for (const z of [fz0, fz1]) box(fx1 - fx0, 0.08, 0.08, (fx0 + fx1) / 2, 0.75, z, "#e8e2d4"); for (const x of [fx0, fx1]) box(0.08, 0.08, fz1 - fz0, x, 0.75, (fz0 + fz1) / 2, "#e8e2d4");
      for (let x = fx0; x <= fx1; x += 1.2) for (const z of [fz0, fz1]) box(0.1, 1.0, 0.1, x, 0.5, z, "#e8e2d4"); for (let z = fz0; z <= fz1; z += 1.2) for (const x of [fx0, fx1]) if (Math.abs(z - cz) > 1.2 || x === fx1) box(0.1, 1.0, 0.1, x, 0.5, z, "#e8e2d4");
      let seed = ((bp.seed || 3) * 9301 + 49297) % 233280; const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
      for (let i = 0; i < 9; i++) { const side = i % 4, t = rnd(), x = side < 2 ? fx0 + 2 + t * (fx1 - fx0 - 4) : side === 2 ? fx0 + 2.5 : fx1 - 2.5, z = side === 0 ? fz0 + 2.5 : side === 1 ? fz1 - 2.5 : fz0 + 2 + t * (fz1 - fz0 - 4); if (Math.abs(z - cz) < 2.5 && x < x0) continue; const th = 2.2 + rnd() * 1.6; put(new THREE.CylinderGeometry(0.18, 0.26, th, 7).translate(x, th / 2, z), "#5a3d26"); put(new THREE.IcosahedronGeometry(1.4 + rnd() * 0.8, 1).translate(x, th + 1.0, z), rnd() < 0.5 ? "#3f6f3a" : "#4f7f3f", 0.4); out.trees++; } }
    /* merge per material */
    for (const { c, glow, geos } of parts.values()) { const pos = [], nor = []; for (const g0 of geos) { const q = g0.index ? g0.toNonIndexed() : g0; pos.push(...q.attributes.position.array); nor.push(...q.attributes.normal.array); if (q !== g0) q.dispose(); g0.dispose(); }
      const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); geo.computeBoundingSphere();
      const m = new THREE.Mesh(geo, mat(c, glow)); m.receiveShadow = true; m.userData.noSolid = true; m.userData.craft = "none"; g.add(m); }
    scene.add(g); out.shell = true; out.draws = g.children.length; g.userData.stats = out; return out;
  } catch (e) { return out; }
}
try { globalThis.bpwHouseShell = bpwHouseShell; } catch (e) {}
