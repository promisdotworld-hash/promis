/* ---------- front LOOK: readable shapes for the kits' engine stand-ins ----------
   Every kit drew its people and foes as capsules, spheres and boxes until a made model arrives. pksDressGeo builds a small readable
   figure or creature instead (head, torso, arms, legs, gear; four legs and a head; a blob with eyes; a boxy bot with a visor; a bat-like
   flyer), merged into one geometry with vertex colours in light greys and a few dark details. The kit's own material colour tints it, so
   a team colour or a foe colour stays the kit's choice, and an InstancedMesh stays one draw call. The geometry is centred on the origin
   like the capsule it replaces and scaled to the same height, so a kit's placement code does not change. Made models are never touched.
   pksDressify turns vertex colours on in a kit's material and moves its colour toward the world's render style (pastel for candy, muted
   for gothic, saturated neon for cyberpunk, warm for alien), never for a made model's material. */
const PKS_DRESS_CACHE = new Map();
function pksDressParts(kind, r) {
  const P = [], L = "#f4f4f4", M = "#cfcfcf", D = "#2b2b2b", S = "#e6e6e6", cyl = (r0, r1, h, x, y, z, seg = 7) => { const g = new THREE.CylinderGeometry(r1, r0, h, seg); g.translate(x, y + h / 2, z); return g; },
    box = (w, h, d, x, y, z) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); return g; }, ball = (rr, x, y, z, sx = 1, sy = 1, sz = 1, det = 1) => { const g = new THREE.IcosahedronGeometry(rr, det); g.scale(sx, sy, sz); g.translate(x, y, z); return g; };
  const eyes = (y, z, gap, rr) => { P.push([ball(rr, -gap, y, z, 1, 1, 0.6, 0), D, 0.05]); P.push([ball(rr, gap, y, z, 1, 1, 0.6, 0), D, 0.05]); };
  const figure = (o = {}) => { /* a person 1.8 tall, feet at 0, facing +z */
    const bulk = o.bulk || 1; P.push([cyl(0.09 * bulk, 0.11 * bulk, 0.82, -0.12 * bulk, 0, 0), M, 0.2]); P.push([cyl(0.09 * bulk, 0.11 * bulk, 0.82, 0.12 * bulk, 0, 0), M, 0.2]);
    P.push([box(0.16 * bulk, 0.08, 0.26, -0.12 * bulk, 0.04, 0.05), D, 0.1]); P.push([box(0.16 * bulk, 0.08, 0.26, 0.12 * bulk, 0.04, 0.05), D, 0.1]);
    P.push([cyl(0.2 * bulk, 0.25 * bulk, 0.62, 0, 0.8, 0, 8), L, 0.25]); P.push([box(0.46 * bulk, 0.07, 0.3 * bulk, 0, 0.84, 0), D, 0.1]);
    for (const s of [-1, 1]) { P.push([cyl(0.06 * bulk, 0.075 * bulk, 0.6, s * 0.31 * bulk, 0.82, 0, 6), M, 0.2]); P.push([ball(0.07 * bulk, s * 0.31 * bulk, 0.8, 0.02, 1, 1, 1, 0), S, 0.1]); }
    P.push([cyl(0.06, 0.06, 0.08, 0, 1.42, 0, 6), S, 0.1]); P.push([ball(0.17, 0, 1.6, 0, 1, 1.08, 1, 1), S, 0.3]); eyes(1.62, 0.15, 0.06, 0.028);
    if (o.helm) P.push([ball(0.19, 0, 1.66, -0.01, 1.05, 0.75, 1.05, 1), M, 0.3]);
    if (o.hood) { const h = new THREE.ConeGeometry(0.22, 0.42, 8); h.translate(0, 1.82, -0.02); P.push([h, L, 0.2]); }
    if (o.hat) { const b = new THREE.CylinderGeometry(0.3, 0.3, 0.03, 12); b.translate(0, 1.74, 0); P.push([b, D, 0.1]); const c = new THREE.ConeGeometry(0.16, 0.4, 10); c.translate(0, 1.94, 0); P.push([c, D, 0.1]); }
    if (o.shield) P.push([box(0.06, 0.6, 0.5, -0.42 * bulk, 1.0, 0.1), L, 0.3]);
    if (o.staff) { P.push([cyl(0.025, 0.025, 1.7, 0.42, 0.15, 0.12, 5), D, 0.1]); P.push([ball(0.09, 0.42, 1.9, 0.12, 1, 1, 1, 0), L, 0.05]); }
    if (o.blade) P.push([box(0.05, 0.75, 0.12, 0.42, 1.05, 0.25), L, 0.05]);
    if (o.pack) P.push([box(0.32, 0.4, 0.16, 0, 1.08, -0.24), M, 0.2]); };
  if (/^figure|^minion|^villager|^hero$/.test(kind)) { const role = kind.split("-")[1] || ""; figure({ bulk: role === "tank" ? 1.25 : kind === "minion" ? 0.9 : 1, helm: role === "tank" || kind === "minion", shield: role === "tank", hood: role === "rogue", hat: role === "mage", staff: role === "mage" || role === "healer", blade: role === "rogue" || role === "fighter" || kind === "hero", pack: role === "scout" }); return P; }
  if (kind === "skeleton") { figure({ bulk: 0.75 }); P.push([box(0.3, 0.3, 0.04, 0, 1.05, 0.13), D, 0.05]); return P; }
  if (kind === "brute") { figure({ bulk: 1.55, helm: false }); P.push([new THREE.ConeGeometry(0.06, 0.2, 5).translate(-0.12, 1.82, 0), D, 0.1]); P.push([new THREE.ConeGeometry(0.06, 0.2, 5).translate(0.12, 1.82, 0), D, 0.1]); return P; }
  if (kind === "caster") { figure({ hood: true, staff: true }); const robe = new THREE.ConeGeometry(0.42, 1.1, 10); robe.translate(0, 0.55, 0); P.push([robe, L, 0.25]); return P; }
  if (kind === "blob") { P.push([ball(0.5, 0, 0.42, 0, 1, 0.82, 1, 2), L, 0.35]); P.push([ball(0.18, 0, 0.62, 0.32, 1.3, 0.6, 0.6, 1), S, 0.1]); eyes(0.62, 0.42, 0.14, 0.07); return P; }
  if (kind === "bot") { P.push([box(0.62, 0.7, 0.46, 0, 0.75, 0), L, 0.25]); P.push([box(0.42, 0.34, 0.38, 0, 1.3, 0), M, 0.25]); P.push([box(0.32, 0.08, 0.04, 0, 1.32, 0.2), D, 0.05]);
    for (const s of [-1, 1]) { P.push([box(0.14, 0.5, 0.14, s * 0.4, 0.75, 0), M, 0.2]); P.push([box(0.16, 0.42, 0.18, s * 0.16, 0.2, 0), M, 0.2]); } P.push([cyl(0.015, 0.015, 0.22, 0.12, 1.47, 0, 4), D, 0.05]); return P; }
  if (kind === "flyer") { P.push([ball(0.26, 0, 0, 0, 1, 0.85, 1.2, 1), L, 0.3]); eyes(0.06, 0.26, 0.09, 0.045);
    for (const s of [-1, 1]) { const w = new THREE.BufferGeometry(), v = new Float32Array([0, 0, 0, s * 0.95, 0.2, -0.1, s * 0.75, -0.12, 0.2, 0, 0, 0, s * 0.75, -0.12, 0.2, s * 0.25, -0.05, 0.25]); w.setAttribute("position", new THREE.BufferAttribute(v, 3)); P.push([w, M, 0.1]); const w2 = w.clone(); const p = w2.attributes.position; for (let i = 0; i < p.count; i += 3) { const ax = p.getX(i + 1), ay = p.getY(i + 1), az = p.getZ(i + 1); p.setXYZ(i + 1, p.getX(i + 2), p.getY(i + 2), p.getZ(i + 2)); p.setXYZ(i + 2, ax, ay, az); } P.push([w2, M, 0.1]); } return P; }
  if (/^quad|^deer|^boar|^rabbit|^wolf/.test(kind)) { const k = kind, long = k === "deer" ? 1.1 : k === "rabbit" ? 0.5 : 0.9, tall = k === "deer" ? 0.75 : k === "rabbit" ? 0.18 : 0.42, girth = k === "boar" ? 0.3 : k === "rabbit" ? 0.18 : 0.22;
    P.push([ball(girth, 0, tall + girth, 0, 1, 0.95, long / girth / 2, 1), L, 0.3]);
    for (const [sx, sz] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) P.push([cyl(0.04 + girth * 0.08, 0.05 + girth * 0.1, tall + girth * 0.4, sx * girth * 0.55, 0, sz * long * 0.35, 5), M, 0.2]);
    const hy = tall + girth * (k === "deer" ? 2.3 : 1.3), hz = long * 0.55; P.push([ball(girth * 0.62, 0, hy, hz, 0.9, 0.9, 1.25, 1), S, 0.3]); eyes(hy + girth * 0.18, hz + girth * 0.55, girth * 0.3, girth * 0.09);
    if (k === "deer") { for (const s of [-1, 1]) P.push([cyl(0.015, 0.025, 0.42, s * 0.1, hy + 0.12, hz - 0.05, 4), D, 0.05]); P.push([cyl(girth * 0.4, girth * 0.5, girth * 1.6, 0, tall + girth * 1.2, long * 0.42, 6), L, 0.3]); }
    if (k === "rabbit") for (const s of [-1, 1]) P.push([ball(0.05, s * 0.06, hy + 0.22, hz - 0.03, 0.7, 2.6, 0.6, 0), S, 0.1]);
    if (k === "boar") for (const s of [-1, 1]) P.push([new THREE.ConeGeometry(0.03, 0.14, 4).rotateX(-1.2).translate(s * 0.09, hy - 0.06, hz + girth * 0.65), "#fff8e8", 0.05]);
    if (k === "wolf" || k === "quad") for (const s of [-1, 1]) P.push([new THREE.ConeGeometry(0.06, 0.16, 4).translate(s * 0.1, hy + girth * 0.62, hz - 0.04), M, 0.1]);
    return P; }
  return null; }
/* the geometry of a kind at a height, centred on the origin like a capsule, facing +z; cached per kind and rounded height */
function pksDressGeo(kind, h = 1.8, o = {}) { const key = kind + "|" + Math.round(h * 100) + (o.feet ? "|f" : ""); if (PKS_DRESS_CACHE.has(key)) return PKS_DRESS_CACHE.get(key);
  const parts = pksDressParts(kind); if (!parts || typeof anMerge !== "function") return null; const g = anMerge(parts); g.computeBoundingBox(); const b = g.boundingBox, s = h / Math.max(1e-3, b.max.y - b.min.y), cy = o.feet ? b.min.y : (b.min.y + b.max.y) / 2;
  g.translate(0, -cy, 0); g.scale(s, s, s); g.computeBoundingBox(); g.computeBoundingSphere(); g.userData.dressed = kind; PKS_DRESS_CACHE.set(key, g); return g; }
/* the style's tint for a kit colour (never applied to a made model's material) */
function pksStyleTint(color, style) { const c = new THREE.Color(color), hsl = {}; c.getHSL(hsl);
  if (style === "candy") c.setHSL(hsl.h, Math.min(1, hsl.s * 0.85 + 0.15), Math.min(0.85, hsl.l * 0.6 + 0.38));
  else if (style === "gothic") c.setHSL(hsl.h, hsl.s * 0.35, hsl.l * 0.7);
  else if (style === "cyberpunk") c.setHSL(hsl.h, Math.min(1, hsl.s * 1.3 + 0.1), Math.min(0.6, hsl.l * 0.9 + 0.08));
  else if (style === "alien") c.setHSL((hsl.h + 0.97) % 1, Math.min(1, hsl.s * 1.05), hsl.l);
  else if (style === "realistic") c.setHSL(hsl.h, hsl.s * 0.7, hsl.l * 0.92);
  else if (style === "clay" || style === "watercolor") c.setHSL(hsl.h, hsl.s * 0.7, Math.min(0.82, hsl.l * 0.8 + 0.18));
  return c; }
/* dress a kit mesh's material: vertex colours on, its colour moved toward the style; flat for low-poly, voxel and pixel */
function pksDressify(mesh, style, o = {}) { if (!mesh) return mesh; const ms = Array.isArray(mesh.material) ? mesh.material : [mesh.material], hasCol = !!(mesh.geometry && mesh.geometry.attributes && mesh.geometry.attributes.color);
  for (const m of ms) { if (!m || m.userData?.made || m.userData?.dressed) continue; if (hasCol) m.vertexColors = true; if (o.tint && m.color && style) m.color.copy(pksStyleTint(m.color, style)); /* the kits tint their own colours through pksKitColor in their material maker; western's animals ask for the tint here */ if (/^(lowpoly|voxel|pixel)$/.test(style || "") && "flatShading" in m) m.flatShading = true; m.userData = { ...(m.userData || {}), dressed: true }; m.needsUpdate = true; }
  return mesh; }
/* a kit material's colour in the world's style: every kit's material maker passes its colours through this (made models never do) */
function pksKitColor(c, bp) { const st = pksStyleOf(bp); if (!st || c == null) return c; try { return pksStyleTint(c, st); } catch (_) { return c; } }
/* the world's render style id, read from the blueprint the kit was given */
function pksStyleOf(bp) { return (bp && bp.render && bp.render.style) || ""; }
try { Object.assign((globalThis.__pkTest ||= {}), { dressGeo: (k, h, o) => pksDressGeo(k, h, o), dressify: (m, s) => pksDressify(m, s), styleTint: (c, s) => pksStyleTint(c, s), kitColor: (c, bp) => pksKitColor(c, bp) }); } catch (_) {}
