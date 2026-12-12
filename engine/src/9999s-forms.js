/* ---------- front S: plant forms for styles that must not grow storybook trees ----------
   A sci-fi or alien world grows crystal clusters and glowing stalks (or nothing), a candy land grows lollipops and candy stalks, a gothic
   world grows bare dead trees. anTreeGeo (9997-anime-nature.js) asks pkStyleTreeParts for a kind it does not draw itself; the parts are
   merged and instanced like every other engine tree, and they are solid like trunks (o.solid). PKS_TREE_H holds their usual heights. */
const PKS_TREE_H = { crystal: 4.5, stalk: 5.5, lolly: 3.4, gumdrop: 2.2, cane: 3.6, deadtree: 9 };
const PKS_TREE_LEAF = { crystal: "#8d6ad8", stalk: "#58d6c4", lolly: "#ff7fbf", gumdrop: "#7fd6a8", cane: "#e8364a", deadtree: "#3b3330" };
function pkStyleTreeParts(kind, r, parts, shade, trunk) {
  if (kind === "crystal") { /* a cluster of long six-sided crystals leaning out from one root */ const n = 4 + Math.floor(r() * 4);
    for (let i = 0; i < n; i++) { const h = (i === 0 ? 3.6 : 1.4 + r() * 2.2), w = h * (0.13 + r() * 0.05), g = new THREE.CylinderGeometry(0, w, h * 0.32, 6); g.translate(0, h * 0.84, 0); const b = new THREE.CylinderGeometry(w, w * 0.9, h * 0.68, 6); b.translate(0, h * 0.34, 0); const a = r() * 6.283, lean = i === 0 ? 0.05 : 0.25 + r() * 0.45;
      for (const q of [g, b]) { q.rotateZ(lean); q.rotateY(a); q.translate(Math.cos(a) * 0.25 * (i ? 1 : 0), 0, Math.sin(a) * 0.25 * (i ? 1 : 0)); parts.push([q, shade(0.4 + r() * 0.5), 0.5]); } }
    const base = new THREE.IcosahedronGeometry(0.8, 0); base.scale(1.2, 0.45, 1.2); parts.push([base, "#4a4458", 0.3]); return true; }
  if (kind === "stalk") { /* a tall alien stalk bending a little, a bulb that glows on top and two small pods */ const h = 3.8 + r() * 2.2, s = anTrunk(0.22, 0.1, h, (r() - 0.5) * 0.08); parts.push([s, trunk, 0.2]);
    const bulb = new THREE.SphereGeometry(0.55 + r() * 0.25, 12, 8); bulb.scale(1, 1.35, 1); bulb.translate(0, h + 0.4, 0); parts.push([bulb, shade(0.85), 0.1]);
    for (let i = 0; i < 2; i++) { const p = new THREE.SphereGeometry(0.22, 8, 6), a = r() * 6.283, y = h * (0.35 + r() * 0.3); p.translate(Math.cos(a) * 0.3, y, Math.sin(a) * 0.3); parts.push([p, shade(0.7), 0.1]); } return true; }
  if (kind === "lolly") { /* a lollipop: a white stick and a round swirled disc */ const h = 2.4 + r() * 1.2, st = new THREE.CylinderGeometry(0.08, 0.09, h, 8); st.translate(0, h / 2, 0); parts.push([st, "#fff4f8", 0.1]);
    const d = new THREE.CylinderGeometry(0.75, 0.75, 0.22, 24); d.rotateX(Math.PI / 2); d.translate(0, h + 0.5, 0); parts.push([d, shade(0.8), 0.15]); const sw = new THREE.TorusGeometry(0.42, 0.1, 6, 20); sw.translate(0, h + 0.5, 0.13); parts.push([sw, "#ffffff", 0.05]); return true; }
  if (kind === "gumdrop") { /* a cluster of sugared gumdrops: soft domes, each a different candy colour */ const n = 2 + Math.floor(r() * 3), cols = ["#7fd6a8", "#ffd166", "#ff8fb8", "#9fb8ff", "#c79bff"];
    for (let i = 0; i < n; i++) { const w = (i ? 0.6 + r() * 0.35 : 1.0), g = new THREE.SphereGeometry(w, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2); g.scale(1, 1.25, 1); const a = r() * 6.283, d = i ? 0.9 + r() * 0.5 : 0; g.translate(Math.cos(a) * d, 0, Math.sin(a) * d); parts.push([g, cols[Math.floor(r() * cols.length)], 0.1]); } return true; }
  if (kind === "cane") { /* a candy cane planted in the ground: red and white bands up the shaft and a hook at the top */ const h = 2.8 + r() * 1.2, n = 10, rad = 0.13;
    for (let i = 0; i < n; i++) { const g = new THREE.CylinderGeometry(rad, rad, h / n, 10); g.translate(0, h / n * (i + 0.5), 0); parts.push([g, i % 2 ? "#ffffff" : "#e8364a", 0.1]); }
    for (let i = 0; i < 6; i++) { const g = new THREE.TorusGeometry(0.45, rad, 8, 6, Math.PI / 6); g.rotateZ(i * Math.PI / 6); g.translate(-0.45, h, 0); parts.push([g, i % 2 ? "#ffffff" : "#e8364a", 0.1]); } return true; }
  if (kind === "deadtree") { /* a bare dead tree: a dark twisted trunk and leafless forked branches */ const h = 4.5 + r() * 2; parts.push([anTrunk(0.38, 0.2, h, (r() - 0.5) * 0.1), trunk, 0.15]);
    for (let i = 0; i < 5; i++) { const a = i * 1.26 + r() * 0.5, L = 1.6 + r() * 1.6, g = anTrunk(0.14, 0.04, L, 0.05); g.rotateZ(0.7 + r() * 0.5); g.rotateY(a); g.translate(0, h * (0.55 + r() * 0.4), 0); parts.push([g, trunk, 0.15]); } return true; }
  return false; }
try { Object.assign((globalThis.__pkTest ||= {}), { styleTreeParts: (k, r, parts, shade, trunk) => pkStyleTreeParts(k, r, parts, shade, trunk) }); } catch (_) {}
/* ---------- front S (S1c): buildings in the world's own style ----------
   Until a world's own model is made, the engine stood Promis's timber village house (kaizen/house.glb) and red torii-like gates in every
   world, an alien colony and a neon city included. A style with no storybook village (sci-fi, alien, cyberpunk, candy, gothic, voxel)
   now stands its own forms: domes and capsule modules with an airlock for sci-fi and alien, a tower block with lit window bands for
   cyberpunk, a gingerbread house with icing and gumdrops for candy, dark stone with a pointed spire for gothic, stacked cubes for voxel.
   Same footprint as the house it replaces, solid, and in the style's own colours (never a made model's). */
/* front W12: a small seeded random for the style buildings, and a gable roof (a prism, ridge along z) */
function pksRand(seed) { let a = (Math.floor(seed * 1000) ^ 0x9e3779b9) >>> 0 || 1; return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; }
function pksGable(w, d, h) { const x = w / 2, z = d / 2, v = [[-x, 0, -z], [x, 0, -z], [0, h, -z], [-x, 0, z], [x, 0, z], [0, h, z]], f = [[0, 2, 1], [3, 4, 5], [0, 3, 5], [0, 5, 2], [1, 2, 5], [1, 5, 4], [0, 1, 4], [0, 4, 3]], pos = []; for (const t of f) for (const k of t) pos.push(...v[k]); const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return g; }
function pksStyleBuilding(kind, size, style, P, art) { if (!/^(house|hall|tower|shrine|gate|warehouse)$/.test(kind)) return null;
  const g = new THREE.Group(), mat = (c, o) => (typeof bpwMat === "function" ? bpwMat(c, art, o) : new THREE.MeshStandardMaterial({ color: c, ...(o || {}) })), add = (geo, c, x = 0, y = 0, z = 0, o) => { const m = new THREE.Mesh(geo, mat(c, o)); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
  const tall = kind === "tower", s = size, wall = (P && P.wall) || "#c8ccd2";
  if (style === "scifi" || style === "alien") { const shell = style === "alien" ? "#d9d4cc" : "#e8edf2", trim = style === "alien" ? "#8c5a3c" : "#5d7a99", glow = style === "alien" ? "#ffb26b" : "#7fd6ff";
    if (tall) { const h = s * 0.95, r = s * 0.16; add(new THREE.CylinderGeometry(r, r * 1.15, h, 16), shell, 0, h / 2, 0); add(new THREE.SphereGeometry(r * 1.3, 16, 10), glow, 0, h + r * 0.6, 0, { emissive: glow, emissiveIntensity: 0.6 }); add(new THREE.TorusGeometry(r * 1.25, r * 0.14, 6, 24), trim, 0, h * 0.62, 0).rotation.x = Math.PI / 2; }
    else { const r = s * (kind === "hall" || kind === "warehouse" ? 0.42 : 0.32); add(new THREE.SphereGeometry(r, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), shell, 0, 0.15, 0); add(new THREE.CylinderGeometry(r * 1.04, r * 1.08, 0.3, 24), trim, 0, 0.15, 0);
      const lock = add(new THREE.CylinderGeometry(r * 0.28, r * 0.28, r * 0.7, 12), shell, 0, r * 0.28, r * 0.95); lock.rotation.x = Math.PI / 2; add(new THREE.BoxGeometry(r * 0.32, r * 0.42, 0.06), glow, 0, r * 0.3, r * 1.31, { emissive: glow, emissiveIntensity: 0.5 });
      add(new THREE.TorusGeometry(r * 0.72, r * 0.03, 6, 24), glow, 0, r * 0.55, 0, { emissive: glow, emissiveIntensity: 0.5 }).rotation.x = Math.PI / 2; } }
  /* front W12: the engine's own buildings per style read as buildings before the world's own models arrive: roof forms, trims, windows,
     doors, chimneys, awnings and signs, never bare boxes; deterministic by size so a world looks the same each time it opens */
  else if (style === "cyberpunk") { const R = pksRand(s * 97 + (tall ? 7 : 3)), w = s * (tall ? 0.36 : 0.52), h = s * (tall ? 1.7 : 0.95) * (0.8 + R() * 0.5), neon = ["#ff3fa4", "#3ff0ff", "#ffd23f", "#9b6bff"][Math.floor(R() * 4)], body = ["#2a2638", "#232c3a", "#33283a"][Math.floor(R() * 3)];
    const tiers = tall ? 3 : 2; let y0 = 0, ww = w; for (let t = 0; t < tiers; t++) { const th = h * (t === 0 ? 0.55 : 0.45 / (tiers - 1)), dd = ww * 0.85; add(new THREE.BoxGeometry(ww, th, dd), body, 0, y0 + th / 2, 0); add(new THREE.BoxGeometry(ww * 1.03, 0.14, dd * 1.03), "#15131c", 0, y0 + th, 0);
      for (const side of [1, -1]) for (let yy = y0 + 1.2; yy < y0 + th - 0.6; yy += 1.25) for (let xx = -ww / 2 + 0.6; xx < ww / 2 - 0.4; xx += 0.9) { const lit = R() < 0.45; add(new THREE.BoxGeometry(0.5, 0.62, 0.04), lit ? "#ffe9b0" : "#141822", xx, yy, side * (dd / 2 + 0.02), lit ? { emissive: "#ffd98a", emissiveIntensity: 0.55 } : undefined); }
      y0 += th; ww *= 0.78; }
    const sh = h * 0.42, sign = add(new THREE.BoxGeometry(0.22, sh, 1.1), "#111", w / 2 + 0.35, h * 0.45, 0); add(new THREE.BoxGeometry(0.06, sh * 0.92, 0.96), neon, w / 2 + 0.47, h * 0.45, 0, { emissive: neon, emissiveIntensity: 1.3 }); void sign;
    add(new THREE.BoxGeometry(w * 0.9, 0.12, 1.4), "#1b1a22", 0, 2.8, w * 0.43 + 0.7); add(new THREE.BoxGeometry(w * 0.88, 0.05, 1.36), neon, 0, 2.72, w * 0.43 + 0.7, { emissive: neon, emissiveIntensity: 0.9 });
    add(new THREE.BoxGeometry(1.1, 2.3, 0.06), "#0c0e14", 0, 1.15, w * 0.425 + 0.03); add(new THREE.BoxGeometry(1.25, 0.08, 0.08), neon, 0, 2.35, w * 0.425 + 0.05, { emissive: neon, emissiveIntensity: 1 });
    for (let k = 0; k < 2; k++) add(new THREE.BoxGeometry(1, 0.6, 0.8), "#4a4d58", (k - 0.5) * ww * 0.6, y0 + 0.3, 0); add(new THREE.CylinderGeometry(0.05, 0.05, 3.2, 6), "#7a7d88", ww * 0.3, y0 + 1.6, 0); add(new THREE.SphereGeometry(0.12, 8, 6), "#ff3030", ww * 0.3, y0 + 3.2, 0, { emissive: "#ff3030", emissiveIntensity: 1.5 }); }
  else if (style === "candy") { const R = pksRand(s * 53 + 11), w = s * 0.5, d = w * 0.8, h = s * 0.42, ice = "#fff6fa", body = ["#b8743f", "#c98a52", "#a8653a"][Math.floor(R() * 3)], drops = ["#ff8fb8", "#7fd6a8", "#ffd166", "#9fb8ff", "#c79bff"];
    add(new THREE.BoxGeometry(w, h, d), body, 0, h / 2, 0); add(new THREE.BoxGeometry(w * 1.04, 0.16, d * 1.04), ice, 0, 0.08, 0); add(new THREE.BoxGeometry(w * 1.04, 0.14, d * 1.04), ice, 0, h, 0);
    add(pksGable(w * 1.12, d * 1.1, h * 0.85), "#f7d9e6", 0, h, 0); for (let i = 0; i < 9; i++) for (const side of [1, -1]) add(new THREE.SphereGeometry(0.16, 8, 6), ice, -w * 0.56 + (i + 0.5) * (w * 1.12 / 9), h - 0.06, side * d * 0.55);
    for (let i = 0; i < 4; i++) add(new THREE.SphereGeometry(0.3, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), drops[(i + Math.floor(R() * 5)) % 5], -w * 0.35 + i * (w * 0.7 / 3), h + h * 0.85 - 0.08, 0);
    for (const x of [-w * 0.3, w * 0.3]) { add(new THREE.BoxGeometry(w * 0.2, h * 0.3, 0.06), "#5b3a2a", x, h * 0.6, d / 2 + 0.03); add(new THREE.BoxGeometry(w * 0.25, 0.08, 0.1), ice, x, h * 0.6 + h * 0.17, d / 2 + 0.05); add(new THREE.BoxGeometry(w * 0.25, 0.08, 0.1), ice, x, h * 0.6 - h * 0.17, d / 2 + 0.05); add(new THREE.BoxGeometry(0.05, h * 0.3, 0.08), ice, x, h * 0.6, d / 2 + 0.05); }
    add(new THREE.BoxGeometry(w * 0.2, h * 0.5, 0.06), "#e8364a", 0, h * 0.25, d / 2 + 0.03); add(new THREE.CylinderGeometry(w * 0.1, w * 0.1, 0.06, 16, 1, false, 0, Math.PI), ice, 0, h * 0.5, d / 2 + 0.05).rotation.x = Math.PI / 2;
    for (let k = 0; k < 4; k++) add(new THREE.CylinderGeometry(0.22, 0.22, 0.32, 10), k % 2 ? "#ffffff" : "#e8364a", w * 0.3, h + 0.4 + k * 0.32, -d * 0.15);
    const lol = add(new THREE.CylinderGeometry(0.05, 0.05, 1.6, 6), "#ffffff", w * 0.62, 0.8, d * 0.55); void lol; add(new THREE.CylinderGeometry(0.42, 0.42, 0.12, 16), drops[Math.floor(R() * 5)], w * 0.62, 1.7, d * 0.55).rotation.x = Math.PI / 2; }
  else if (style === "gothic") { const R = pksRand(s * 31 + 5), w = s * 0.42, d = w * 0.9, h = s * (tall ? 1.2 : 0.62), stone = ["#4a4652", "#3f3c46", "#55505c"][Math.floor(R() * 3)], warm = "#ffb24a";
    add(new THREE.BoxGeometry(w, h, d), stone, 0, h / 2, 0); add(new THREE.BoxGeometry(w * 1.06, 0.3, d * 1.06), "#2e2c34", 0, 0.15, 0); add(pksGable(w * 1.1, d * 1.08, h * 0.9), "#24222a", 0, h, 0);
    for (const x of [-w / 2, w / 2]) for (const z of [-d / 2, d / 2]) add(new THREE.BoxGeometry(0.4, h * 0.8, 0.4), "#38353f", x, h * 0.4, z);
    for (const x of [-w * 0.26, w * 0.26]) { add(new THREE.BoxGeometry(w * 0.13, h * 0.32, 0.06), warm, x, h * 0.55, d / 2 + 0.03, { emissive: warm, emissiveIntensity: 0.45 }); add(new THREE.ConeGeometry(w * 0.075, h * 0.12, 4), warm, x, h * 0.55 + h * 0.22, d / 2 + 0.03, { emissive: warm, emissiveIntensity: 0.45 }); }
    add(new THREE.BoxGeometry(w * 0.22, h * 0.4, 0.06), "#1c1a20", 0, h * 0.2, d / 2 + 0.03); add(new THREE.ConeGeometry(w * 0.12, h * 0.14, 4), "#1c1a20", 0, h * 0.47, d / 2 + 0.03);
    if (tall || kind === "hall") { const tw = w * 0.32, th = h * 0.9; add(new THREE.BoxGeometry(tw, th, tw), stone, w * 0.3, h + th / 2 - h * 0.2, -d * 0.2); add(new THREE.ConeGeometry(tw * 0.75, th * 0.9, 4), "#24222a", w * 0.3, h + th - h * 0.2 + th * 0.45, -d * 0.2); }
    else add(new THREE.BoxGeometry(0.5, h * 0.5, 0.5), "#38353f", -w * 0.3, h + h * 0.45, -d * 0.2); }
  else if (style === "voxel") { const u = s * 0.14; for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) for (let y = 0; y < (tall ? 5 : 2); y++) add(new THREE.BoxGeometry(u, u, u), y % 2 ? wall : "#9a7a52", x * u, y * u + u / 2, z * u); for (let x = -1; x <= 1; x++) add(new THREE.BoxGeometry(u * 3.2, u, u), "#b5482e", 0, (tall ? 5 : 2) * u + u / 2, x * u); }
  else return null;
  pksDecorNotSolid(g); g.userData.styleBuilding = style; return g; }
/* closer C5: a style building blocks with its body, not its dress. The solid box is the union of every solid part (9-kit.js), so an awning
   1.4 m out over the door, a neon blade sign, a lollipop on the lawn or a buttress made an invisible wall a step in front of the house and
   held a runner in mid stride (free-p3-torture, the neon city). Every part that reaches out past the first (body) part's footprint by more
   than a small margin is dress: it is drawn but not solid. The roof's eaves stay inside the margin and stay solid. */
function pksDecorNotSolid(g) { const body = g.children[0]; if (!body || !body.geometry) return; body.geometry.computeBoundingBox(); const fb = body.geometry.boundingBox.clone().translate(body.position);
  const span = Math.max(fb.max.x - fb.min.x, fb.max.z - fb.min.z), m = Math.max(0.2, span * 0.08), bb = new THREE.Box3();
  for (const q of g.children) { if (q === body || !q.geometry) continue; q.geometry.computeBoundingBox(); bb.copy(q.geometry.boundingBox).translate(q.position);
    if (bb.min.x < fb.min.x - m || bb.max.x > fb.max.x + m || bb.min.z < fb.min.z - m || bb.max.z > fb.max.z + m) q.userData.noSolid = true; } }
try { Object.assign((globalThis.__pkTest ||= {}), { styleBuilding: (k, s, st) => pksStyleBuilding(k, s, st, {}, "clean") }); } catch (_) {}
