
/* ---------- world ---------- */
const UNIT = { box: new THREE.BoxGeometry(1, 1, 1).toNonIndexed(), cyl: new THREE.CylinderGeometry(1, 1, 1, 6).toNonIndexed(), cone: new THREE.ConeGeometry(1, 1, 6).toNonIndexed(), pyr: new THREE.ConeGeometry(1, 1, 4).toNonIndexed(), ico: new THREE.IcosahedronGeometry(1, 0), oct: new THREE.OctahedronGeometry(1, 0), disc: new THREE.CylinderGeometry(1, 1, 1, 14).toNonIndexed() };
function Batch(rand) {
  const pos = [], cl = [], v = new THREE.Vector3(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), p = new THREE.Vector3();
  const api = {
    add(geo, x, y, z, sx, sy, sz, color, rx = 0, ry = 0, rz = 0, vary = 0.08) {
      m.compose(p.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), s.set(sx, sy, sz));
      const a = geo.attributes.position, k = 1 + (rand() - 0.5) * vary;
      for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i).applyMatrix4(m); pos.push(v.x, v.y, v.z); cl.push(color.r * k, color.g * k, color.b * k); }
    },
    box(x, y, z, w, h, d, color) { api.add(UNIT.box, x + w / 2, y + h / 2, z + d / 2, w, h, d, color, 0, 0, 0, 0.05); },
    mesh(lit) { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(cl, 3)); g.computeVertexNormals(); const me = new THREE.Mesh(g, lit ? new THREE.MeshBasicMaterial({ vertexColors: true }) : new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true })); me.castShadow = me.receiveShadow = !lit; return me; },
  };
  return api;
}

function makeWorld(c) {
  /* Water always reads as water: a pale, grey or off-hue colour from a config (lavender, beige, white) is pulled to a clear sea tone in its
     own hue family, deep enough to stand apart from any ground. Green and teal swamps and blue seas keep their character. */
  const waterTone = (v) => { const w = col(v || "#2f7fae"), hsl = {}; w.getHSL(hsl); let h = hsl.h * 360, sat = hsl.s, l = hsl.l; if (h < 150 || h > 275 || sat < 0.12) h = sat < 0.12 ? 205 : h > 275 && h < 330 ? 228 : 198; if (sat < 0.3) sat = 0.55; if (l > 0.52) l = 0.42; w.setHSL(h / 360, Math.min(0.9, sat), Math.max(0.07, l)); return w; };
  if (!["volcano", "alien", "swamp", "candy"].includes((c.world.climate || {}).id)) c.world.water = waterTone(c.world.water); /* lava, toxic, candy and alien seas keep their own colour */
  const N = c.world.size, blocks = c.terrain === "blocks", topView = c.view === "top", rand = rngOf(c.seed), noise = noiseOf(c.seed), B = c.world.biomes, half = N / 2;
  const amp = (blocks ? 20 : 16) * c.world.relief, base = blocks ? 6 : 0, HT = blocks ? Math.ceil(amp + base + 24) : 0;
  const seaY = blocks ? Math.round(base + amp * c.world.sea) : base + amp * c.world.sea;
  const G = N + 1, hs = new Float32Array(G * G), bio = new Uint8Array(G * G), blocked = new Uint8Array(N * N), roofs = new Float32Array(N * N), group = new THREE.Group(), glows = [];
  const C = { path: c.world.path || col("#b9a37a"), wood: col("#7a5533"), plank: col("#a57a4a"), stone: col("#8d9199"), dark: col("#4a4d55"), sand: col("#dccb94"), dirt: col("#7a5a3c"), rock: col("#777c85"), wall: c.world.wall || col("#d8c9a8"), roof: c.world.roof || col("#a8483c"), cloth: col("#c9b28a"), fire: col("#ff9a3d"), magic: col(c.theme.accent) };
  // The shape of the land. Each game picks its own, so no two worlds have the same coastline; every shape is one piece of land you can walk across.
  const blob = (x, z, cx, cz, r) => clamp(1 - Math.pow(Math.hypot(x - cx, z - cz) / r, 3) * 1.1, 0, 1), neck = (x, z, ax, az, bx, bz, w) => { const dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1); return clamp(1 - Math.pow(Math.hypot(x - ax - dx * t, z - az - dz * t) / w, 2), 0, 1) * 0.55; };
  const layout0 = c.world.layout, MAP = c.world.map || { shape: "round", relief: "rolling", rivers: 0 }, shapeOf = MAP.shape, relief = MAP.relief || "rolling", mr = rngOf(((c.seed || 1) ^ 0x2c1b3c6d) >>> 0);
  const ISLES = [[-0.5, -0.45, 0.42], [0.45, -0.5, 0.36], [0.55, 0.35, 0.42], [-0.35, 0.5, 0.4], [0, 0, 0.3]];
  /* archipelago: a scatter of islands of the seed's own, each joined to the next by a sandbar so every one can be walked to */
  const ARCH = []; if (shapeOf === "archipelago") { ARCH.push([0, 0, 0.36]); for (let i = 0; i < 6 + ((mr() * 4) | 0); i++) { const a = mr() * TAU, d = 0.38 + mr() * 0.42; ARCH.push([Math.cos(a) * d, Math.sin(a) * d, 0.16 + mr() * 0.16]); } }
  const PEN = mr() * TAU; /* the side a peninsula reaches out to */
  /* Worlds that climb: each piece of land has a level of its own and the bridges between them ramp from one level to the next.
     spiral: islands wind inward and upward to a summit arena in the middle. stairway: islands step up in a line from one shore to the
     other. halo: a ring of islands round a raised central arena, joined to it by spokes. [x, z, radius, level 0..1] */
  const TIERS = []; let TLINKS = [];
  if (shapeOf === "spiral") { const n = 7; for (let i = 0; i < n; i++) { const t = i / (n - 1), a = PEN + i * 1.3, r = i === n - 1 ? 0 : 0.8 - t * 0.55; TIERS.push([Math.cos(a) * r, Math.sin(a) * r, i === n - 1 ? 0.22 : 0.15, t]); } TLINKS = TIERS.slice(1).map((_, i) => [i, i + 1]); }
  if (shapeOf === "stairway") { const n = 6, ax = Math.cos(PEN), az = Math.sin(PEN); for (let i = 0; i < n; i++) { const t = i / (n - 1), w = (mr() - 0.5) * 0.3; TIERS.push([ax * (-0.78 + t * 1.56) - az * w, az * (-0.78 + t * 1.56) + ax * w, i === n - 1 ? 0.24 : 0.18, t]); } TLINKS = TIERS.slice(1).map((_, i) => [i, i + 1]); }
  if (shapeOf === "halo") { TIERS.push([0, 0, 0.3, 1]); const n = 6; for (let i = 0; i < n; i++) { const a = PEN + (i / n) * TAU; TIERS.push([Math.cos(a) * 0.7, Math.sin(a) * 0.7, 0.17, 0.25 + (i % 2) * 0.12]); } for (let i = 1; i <= n; i++) TLINKS.push([i, i === n ? 1 : i + 1]); for (let i = 1; i <= n; i += 2) TLINKS.push([0, i]); }
  /* the land of a climbing world, and the level at a point: the piece that holds it most, a bridge ramping between its two ends */
  const tierAt = (x, z) => { let best = 0, lv = 0;
    for (const t of TIERS) { const b = blob(x, z, t[0], t[1], t[2]); if (b > best) { best = b; lv = t[3]; } }
    for (const [i, j] of TLINKS) { const a = TIERS[i], b = TIERS[j], dx = b[0] - a[0], dz = b[1] - a[1], u = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz), 0, 1), m = neck(x, z, a[0], a[1], b[0], b[1], 0.055);
      if (m > best) { best = m; const e = u * u * (3 - 2 * u); lv = a[3] + (b[3] - a[3]) * e; } }
    return [best, lv]; };
  const landMask = (x, z, d) => { const wob = (noise(x * 3 + 70, z * 3 + 70, 2) - 0.5) * 0.16; x += wob; z -= wob;
    if (shapeOf === "crescent") return clamp(blob(x, z, 0, 0, 0.95) - blob(x, z, 0.5, 0.05, 0.56) * 1.6, 0, 1);
    if (shapeOf === "ring") return clamp(blob(x, z, 0, 0, 0.95) - blob(x, z, 0, 0, 0.36) * 1.7, 0, 1);
    if (shapeOf === "twin") return Math.max(blob(x, z, -0.45, -0.12, 0.5), blob(x, z, 0.47, 0.14, 0.48), neck(x, z, -0.45, -0.12, 0.47, 0.14, 0.13));
    if (shapeOf === "ridge") return clamp(1 - Math.pow(Math.hypot(x / 0.95, z / 0.5), 3.2) * 1.15, 0, 1);
    if (shapeOf === "isles") { let m = 0; for (let i = 0; i < ISLES.length; i++) { const a = ISLES[i], b = ISLES[(i + 1) % ISLES.length]; m = Math.max(m, blob(x, z, a[0], a[1], a[2]), i < 4 ? neck(x, z, a[0], a[1], 0, 0, 0.09) : 0); } return m; }
    if (shapeOf === "lagoon") return clamp(blob(x, z, 0, 0, 0.95) - blob(x, z, 0.12, -0.08, 0.5) * 1.5 + neck(x, z, 0.12, -0.08, 0.95, 0.2, 0.06) * -2, 0, 1); /* an atoll: a ring of land round a shallow lagoon, open to the sea on one side */
    if (shapeOf === "peninsula") { const ax = Math.cos(PEN), az = Math.sin(PEN); return Math.max(blob(x, z, -ax * 0.25, -az * 0.25, 0.72), neck(x, z, -ax * 0.2, -az * 0.2, ax * 0.85, az * 0.85, 0.2) * 1.8, blob(x, z, ax * 0.78, az * 0.78, 0.22)); }
    if (TIERS.length) return tierAt(x, z)[0];
    if (shapeOf === "archipelago") { let m = 0; for (let i = 0; i < ARCH.length; i++) { const a = ARCH[i]; m = Math.max(m, blob(x, z, a[0], a[1], a[2])); if (i) { const b = ARCH[i === 1 ? 0 : i - 1]; m = Math.max(m, neck(x, z, a[0], a[1], b[0], b[1], 0.07)); } } return m; }
    return clamp(1 - Math.pow(d, 3.2) * 1.15, 0, 1); };
  /* The relief: how the land rises inside its coastline. Each one keeps the ground walkable somewhere between every two places. */
  const sstep = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const shapeRelief = (x, z, d, f) => {
    if (relief === "terraces") { const n = 5, q = f * n, i = Math.floor(q); return (i + sstep(0.72, 1, q - i)) / n; } /* wide flat shelves with short climbs between */
    if (relief === "mesas") return f < 0.48 ? f * 0.55 : 0.264 + sstep(0.48, 0.56, f) * 0.5 + (f - 0.48) * 0.2; /* low ground and flat-topped tables with cliffs */
    if (relief === "canyons") { const r = 1 - Math.abs(noise(x / 34 + 300, z / 34 + 300, 3) * 2 - 1); return clamp(f * 1.15 + 0.1 - Math.pow(r, 7) * 0.75, 0, 1); } /* plateaus cut by deep winding gorges */
    if (relief === "dunes") return f * 0.45 + 0.22 * (0.5 + 0.5 * Math.sin((x * 0.82 + z * 0.36) / 4.2 + noise(x / 18 + 50, z / 18 + 50, 2) * 7)); /* long rippled dunes */
    if (relief === "peaks") return clamp(Math.pow(f, 2.1) * 1.55 + Math.pow(Math.max(0, 1 - d / 0.7), 2) * 0.35, 0, 1.25); /* valleys under sharp mountains */
    if (relief === "volcano") { const cone = Math.pow(Math.max(0, 1 - d / 0.62), 1.6) * 1.25, crater = sstep(0.11, 0.05, d) * 0.85; return clamp(f * 0.45 + cone - crater, 0, 1.3); } /* one great cone with a crater lake */
    if (relief === "lowlands") { const pond = sstep(0.62, 0.72, noise(x / 20 + 120, z / 20 + 120, 2)); return clamp(0.14 + f * 0.4 - pond * 0.4, 0, 1); } /* flat wet country full of ponds */
    if (relief === "highlands") return clamp(0.32 + f * 0.75 + (noise(x / 7 + 77, z / 7 + 77, 2) - 0.5) * 0.12, 0, 1.15); /* high rough moor, broken rock */
    return f; };
  for (let z = 0; z < G; z++) for (let x = 0; x < G; x++) {
    const d = Math.hypot((x - half) / half, (z - half) / half), mask = landMask((x - half) / half, (z - half) / half, d);
    const f = shapeRelief(x, z, d, Math.pow(noise(x / 46, z / 46, 4) * 0.78 + noise(x / 11 + 9, z / 11 + 9, 2) * 0.22, 1.25));
    hs[z * G + x] = base + amp * (0.2 + 0.8 * f) * mask;
    if (TIERS.length && mask > 0) { const lv = tierAt((x - half) / half, (z - half) / half)[1]; hs[z * G + x] += amp * 1.35 * lv * Math.min(1, mask * 2.2) * (blocks ? 1 : 1); } /* each piece of a climbing world stands at its own level */
    bio[z * G + x] = clamp(Math.floor(Math.pow(clamp(d / 0.8 + (noise(x / 26 + 40, z / 26 + 40, 2) - 0.5) * 0.28, 0, 1), 1.25) * B.length), 0, B.length - 1);
  }
  /* Rivers: each starts inland and winds to the sea, cut down to a wadeable bed a little under the sea's surface, with soft banks. */
  if (!blocks && layout0 === "island" && c.world.look !== "isles") for (let rv = 0; rv < (MAP.rivers | 0); rv++) {
    let x = 0, z = 0, ok = false; for (let t = 0; t < 200 && !ok; t++) { const a = mr() * TAU, dd = mr() * 0.35 * half; x = half + Math.cos(a) * dd; z = half + Math.sin(a) * dd; ok = hs[(z | 0) * G + (x | 0)] > seaY + 1.2; } if (!ok) continue;
    let a = Math.atan2(z - half, x - half) + (mr() - 0.5) * 1.2; const w = 1.8 + mr() * 1.8, pts = [];
    for (let i = 0; i < 500; i++) { pts.push([x, z]); const out = Math.atan2(z - half, x - half); let da = out - a; while (da > Math.PI) da -= TAU; while (da < -Math.PI) da += TAU; a += da * 0.08 + (noise(x / 14 + rv * 50, z / 14 + 500, 2) - 0.5) * 0.5; x += Math.cos(a) * 1.4; z += Math.sin(a) * 1.4; if (x < 2 || z < 2 || x > N - 2 || z > N - 2) break; if (hs[(z | 0) * G + (x | 0)] < seaY - 1 && i > 20) { pts.push([x, z]); break; } }
    const bed = seaY - 0.8, R = w + 5; for (const [px, pz] of pts) for (let qz = Math.max(0, Math.floor(pz - R)); qz <= Math.min(N, Math.ceil(pz + R)); qz++) for (let qx = Math.max(0, Math.floor(px - R)); qx <= Math.min(N, Math.ceil(px + R)); qx++) { const dd = Math.hypot(qx - px, qz - pz); if (dd > R) continue; const k = qz * G + qx, t = sstep(w, R, dd); hs[k] = Math.min(hs[k], lerp(bed, Math.max(hs[k], seaY + 0.5), t)); }
  }
  // built layouts: a city or an arena stands on flat ground, with the sea only at the far edge
  const layout = c.world.layout, built = layout !== "island", road = new Uint8Array(N * N), GRID = 30, RW = 7, AM = Math.round(N * 0.14);
  if (built) for (let z = 0; z < G; z++) for (let x = 0; x < G; x++) { const d = Math.hypot((x - half) / half, (z - half) / half); hs[z * G + x] = d > 0.93 ? base : seaY + 1.6; }
  const onRoad = (x, z) => layout === "city" && (((x - (half | 0) + 9000 + (RW >> 1)) % GRID) < RW || ((z - (half | 0) + 9000 + (RW >> 1)) % GRID) < RW);
  if (layout === "city") for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) if (onRoad(x, z) && hs[z * G + x] > seaY) road[z * N + x] = 1;
  // landmarks: the village sits in the middle, the rest are spread over the regions they belong to
  if (!built && !blocks) for (const f of c.world.features || []) { const fx = half + f.at[0] * half, fz = half + f.at[1] * half; for (let z = Math.max(0, Math.floor(fz - f.r)); z <= Math.min(N, fz + f.r); z++) for (let x = Math.max(0, Math.floor(fx - f.r)); x <= Math.min(N, fx + f.r); x++) { const t = Math.hypot(x - fx, z - fz) / f.r; if (t >= 1) continue; const k = z * G + x, s = 1 - t * t * (3 - 2 * t); if (f.type === "hill") hs[k] += f.h * s; else if (f.type === "pit") hs[k] = Math.max(seaY + 0.4, hs[k] - f.h * s); else if (f.type === "lake") hs[k] = lerp(hs[k], seaY - 1.2, Math.min(1, s * 1.6)); else hs[k] = lerp(hs[k], Math.max(hs[k], seaY + 1.6) + f.h, Math.min(1, s * 2.2)); } } /* hills, pits, lakes and flat-topped plateaus the game asks for */
  const RADIUS = { village: 16, arena: 11, ruins: 8, camp: 7, tower: 6, shrine: 6, portal: 5, castle: 15, market: 10, station: 14 }, landmarks = [];
  c.world.landmarks.forEach((l, i) => {
    let x = half, z = half; const r = RADIUS[l.type], want = B.findIndex((b) => b.id === l.biome), bi = want >= 0 ? want : i % B.length;
    if (l.at) { x = Math.round(half + l.at[0] * half); z = Math.round(half + l.at[1] * half); } else if (l.type !== "village" || landmarks.length) { // never on top of another place: a spot on land, in its region if one can be found, else anywhere free, else left out
      let best = -1;
      for (let t = 0; t < 900; t++) {
        const a = rand() * TAU, d = (0.2 + rand() * 0.56) * half, px = Math.round(half + Math.cos(a) * d), pz = Math.round(half + Math.sin(a) * d), k = pz * G + px, pad = t < 600 ? 10 : 3;
        if (hs[k] < seaY + 0.3 || landmarks.some((o) => Math.hypot(o.x - px, o.z - pz) < o.r + r + pad)) continue;
        const score = (bio[k] === bi ? 2 : 0) + rand(); if (score > best) { best = score; x = px; z = pz; if (bio[k] === bi && t > 40) break; }
      }
      if (best < 0) return;
    }
    let y = Math.max(hs[z * G + x], seaY + 1.6) + (l.rise || 0); if (blocks) y = Math.round(y);
    for (let dz = -r - 6; dz <= r + 6; dz++) for (let dx = -r - 6; dx <= r + 6; dx++) {
      const px = x + dx, pz = z + dz; if (px < 0 || pz < 0 || px >= G || pz >= G) continue;
      const t = clamp((Math.hypot(dx, dz) - r) / 6, 0, 1), s = t * t * (3 - 2 * t); hs[pz * G + px] = lerp(y, hs[pz * G + px], s);
    }
    landmarks.push({ ...l, x, z, y, r });
  });
  /* A sky world (the isles look) has no sea: what would be under water falls away into the clouds, so the islands float with sheer edges
     and nobody walks or swims across a sea floor that is not there. Roads across the gap become bridges. */
  const sky = c.world.look === "isles" && !blocks && !built; if (sky) for (let i = 0; i < hs.length; i++) if (hs[i] < seaY - 0.15) hs[i] = seaY - 140;
  const spawn = landmarks.find((l) => l.type === "village");
  const inLandmark = (x, z, pad = 0) => landmarks.some((l) => Math.hypot(l.x - x, l.z - z) < l.r + pad);

  // block storage (block worlds only)
  const palette = [null], ids = new Map(), cid = (color) => { const k = color.getHex(); if (!ids.has(k)) { ids.set(k, palette.length); palette.push(color.clone()); } return ids.get(k); };
  const data = blocks ? new Uint8Array(N * N * HT) : null, tops = blocks ? new Int16Array(N * N) : null;
  const inb = (x, y, z) => x >= 0 && z >= 0 && x < N && z < N && y >= 0 && y < HT;
  const getB = (x, y, z) => (inb(x, y, z) ? data[(y * N + z) * N + x] : 0);
  const dirty = new Set();
  const setB = (x, y, z, id, quiet) => {
    if (!inb(x, y, z)) return; data[(y * N + z) * N + x] = id; const k = z * N + x;
    if (id && y + 1 > tops[k]) tops[k] = y + 1; else if (!id && y + 1 === tops[k]) { let t = y; while (t > 0 && !data[((t - 1) * N + z) * N + x]) t--; tops[k] = t; }
    if (!quiet) for (const [ax, az] of [[x, z], [x - 1, z], [x + 1, z], [x, z - 1], [x, z + 1]]) dirty.add((ax >> 4) + "," + (az >> 4));
  };
  if (blocks) {
    const stone = cid(C.rock), dirt = cid(C.dirt), sand = cid(C.sand);
    for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
      const h = Math.max(1, Math.round(hs[z * G + x])), b = B[bio[z * G + x]], steep = Math.abs(hs[z * G + x] - hs[z * G + x + 1]) + Math.abs(hs[z * G + x] - hs[(z + 1) * G + x]) > 2.6;
      const topId = h <= seaY ? sand : steep ? cid(b.cliff) : cid(b.ground);
      for (let y = 0; y < h; y++) data[(y * N + z) * N + x] = y === h - 1 ? topId : y > h - 4 ? dirt : stone;
      tops[z * N + x] = h;
    }
  }
  const cellH = (x, z) => (blocks ? tops[clamp(z | 0, 0, N - 1) * N + clamp(x | 0, 0, N - 1)] : 0);
  const H = (x, z) => {
    if (blocks) return cellH(x, z);
    const fx = clamp(x, 0, N - 0.001), fz = clamp(z, 0, N - 0.001), xi = fx | 0, zi = fz | 0, u = fx - xi, v = fz - zi, k = zi * G + xi;
    return lerp(lerp(hs[k], hs[k + 1], u), lerp(hs[k + G], hs[k + G + 1], u), v);
  };
  // Paved ground lies a little above the land, and the game's own models have real outlines: both are part of what you stand on and bump into.
  const pads = [], FG = 4, FN = N * FG, shLo = blocks ? null : new Float32Array(FN * FN).fill(Infinity), shHi = blocks ? null : new Float32Array(FN * FN).fill(-Infinity), shI = (x, z) => Math.min(FN - 1, Math.max(0, (z * FG) | 0)) * FN + Math.min(FN - 1, Math.max(0, (x * FG) | 0));
  const padTop = (x, z, h) => { for (const p of pads) if (p.top > h && (p.sq ? Math.abs(x - p.x) <= p.r && Math.abs(z - p.z) <= p.r : (x - p.x) * (x - p.x) + (z - p.z) * (z - p.z) <= p.r * p.r)) h = p.top; return h; };
  /* Two layers: what stands in the world, and what is built high above it (the rooms of houses and the halls of dungeons, from 200 m up).
     Each grid cell keeps the lowest and highest point of its own layer, so a house under a room is not a solid column up to the room. */
  let hiLo = null, hiHi = null; const HIGH = 200;
  const shape = (tri) => { if (blocks) return; let high = true; for (let t = 1; t < tri.length; t += 3) if (tri[t] < HIGH) { high = false; break; }
    if (high && !hiLo) { hiLo = new Float32Array(FN * FN).fill(Infinity); hiHi = new Float32Array(FN * FN).fill(-Infinity); } const LO = high ? hiLo : shLo, HI = high ? hiHi : shHi;
    let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (let t = 0; t + 8 < tri.length; t += 9) { const ax = tri[t], ay = tri[t + 1], az = tri[t + 2], bx = tri[t + 3], by = tri[t + 4], bz = tri[t + 5], cx = tri[t + 6], cy = tri[t + 7], cz = tri[t + 8], e = Math.max(Math.hypot(bx - ax, bz - az), Math.hypot(cx - ax, cz - az), Math.hypot(cx - bx, cz - bz)), n = Math.max(1, Math.min(160, Math.ceil(e * FG * 1.6)));
      for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) { const u = i / n, v = j / n, w = 1 - u - v, x = ax * u + bx * v + cx * w, z = az * u + bz * v + cz * w; if (x < 0 || z < 0 || x >= N || z >= N) continue; const y = ay * u + by * v + cy * w, k = shI(x, z); if (y < LO[k]) LO[k] = y; if (y > HI[k]) HI[k] = y; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; } }
    if (!high) for (let z = Math.floor(z0 * FG); z <= z1 * FG; z++) for (let x = Math.floor(x0 * FG); x <= x1 * FG; x++) { const k = z * FN + x; if (shHi[k] > -1e9 && shLo[k] < H((x + 0.5) / FG, (z + 0.5) / FG) + 0.7) shLo[k] = -Infinity; } }; // whatever reaches the ground is solid all the way down; a crown or an arch leaves room to walk under
  /* takes a thing back out of what is stood on and bumped into: the cells inside its box whose top is its own (something broken, carried off or moved) */
  const unshape = (b) => { if (blocks || !b) return; for (let z = Math.max(0, Math.floor(b.min.z * FG)); z <= Math.min(FN - 1, Math.floor(b.max.z * FG)); z++) for (let x = Math.max(0, Math.floor(b.min.x * FG)); x <= Math.min(FN - 1, Math.floor(b.max.x * FG)); x++) { const k = z * FN + x; if (shHi[k] > -1e9 && shHi[k] <= b.max.y + 0.08 && shHi[k] >= b.min.y - 0.08) { shLo[k] = Infinity; shHi[k] = -Infinity; } } };
  const shaped = (x, y, z) => { if (blocks) return false; const k = shI(x, z); if (y >= HIGH - 10) { if (hiLo && y >= hiLo[k] && y < hiHi[k]) return true; if (y >= HIGH) return false; } return y >= shLo[k] && y < shHi[k]; };
  const ground = (x, z, y) => { if (!blocks) { let h = pads.length ? padTop(x, z, H(x, z)) : H(x, z); if (MOVERS.length && y < 200) { const m = moverAt(x, z, y); if (m && m.y > h) h = m.y; } if (y < 190) { const t = shHi[shI(x, z)]; if (t > h && t <= y + 1.25) h = t; } else if (y > 230) { const k = shI(x, z), t = hiHi ? hiHi[k] : -Infinity, t0 = shHi[k]; if (t > h && t <= y + 1.25) h = t; else if (t0 > h && t0 <= y + 1.25) h = t0; } /* a query from the sky (y 200) sees the land, not the rooms high above at 260 */ return h; } const xi = x | 0, zi = z | 0; let t = Math.min(HT - 1, Math.floor(y + 1.3)); while (t >= 0 && !getB(xi, t, zi)) t--; return t + 1; };
  const blockedAt = (x, z) => x < 1 || z < 1 || x >= N - 1 || z >= N - 1 || blocked[(z | 0) * N + (x | 0)] === 1;
  const solid = (x, y, z) => { if (x < 0.5 || z < 0.5 || x > N - 0.5 || z > N - 0.5) return true; if (blocks) return getB(x | 0, Math.floor(y), z | 0) > 0; if (shaped(x, y, z)) return true; const i = (z | 0) * N + (x | 0), r = roofs[i]; return y < H(x, z) || (blocked[i] === 1 ? y < (r || H(x, z) + 3) : r > 0 && y < r && y > H(x, z) + 2.2); }; // a building is solid up to its roof, so the camera never ends up inside one
  // what the camera yields to: ground, buildings and walls. A lone tree, post or rock is not worth zooming for, the camera just passes it.
  const camSolid = (x, y, z) => { if (blocks || x < 1.5 || z < 1.5 || x > N - 1.5 || z > N - 1.5) return solid(x, y, z); if (!solid(x, y, z)) return false; if (y < H(x, z) || shaped(x, y, z)) return true; const i = (z | 0) * N + (x | 0); if (roofs[i] > 0) return true; return blocked[i - 1] + blocked[i + 1] + blocked[i - N] + blocked[i + N] >= 2; };

  // structures are described once and built either from blocks or from solid shapes
  const batch = Batch(rand), litBatch = Batch(rand);
  // dressing: with the model library on, trees and city buildings are drawn here first and replaced by real models once those have loaded
  const dress = !blocks && c.world.dress, dressBatch = Batch(rand), dressLit = Batch(rand), dressSpots = { trees: [], lots: [], props: [], walls: [], houses: [], clad: [], tops: [], items: [], mods: [] }, mod = (ref, x, y, z, ry = 0) => dressSpots.mods.push({ ref, x, y, z, ry }), item = (ref, x, y, z, h, ry = 0) => { if (dress) dressSpots.items.push({ ref, x, y, z, h, ry }); return dress; }, clad = (x, y, z, w, h, d) => { if (dress) dressSpots.clad.push({ x, y, z, w, h, d }); }, dressMeshes = []; // lights: surfaces that shine by themselves (lit windows)
  /* The building kit: what the world's own made things are built from. Bridges, cover and walls take it, so a pirate world crosses water on
     plank bridges with rope rails, a frozen one on ice, a sci-fi one on grating with light strips, a dream world on glass that glows at the edges. */
  const KIT_NAMES = ["planks", "stone", "sandstone", "metal", "crystal", "ice", "bamboo", "glass"], look0 = c.world.look, treeKinds = B.map((b) => b.trees).join(" ");
  const kit = KIT_NAMES.includes(c.world.kit) ? c.world.kit : look0 === "neon" || look0 === "space" ? "metal" : look0 === "aurora" ? "ice" : look0 === "sakura" ? "bamboo" : look0 === "isles" ? "glass" : /crystal|mushroom/.test(treeKinds) ? "crystal" : /palm|cactus/.test(treeKinds) ? ["planks", "sandstone"][(mr() * 2) | 0] : /pine|dead/.test(treeKinds) ? ["stone", "planks"][(mr() * 2) | 0] : ["planks", "stone", "sandstone", "bamboo"][(mr() * 4) | 0];
  const accentK = col(c.theme.accent || "#7fd8ff"), K = {
    planks: { a: col("#8a5a32"), b: col("#b07a46"), c: col("#5a3a20"), d: col("#d8c08a") }, stone: { a: col("#9a9590"), b: col("#76716c"), c: col("#5c5854"), d: col("#b8b3ac") },
    sandstone: { a: col("#d8b27a"), b: col("#c09160"), c: col("#9a6f48"), d: col("#ecd2a2") }, metal: { a: col("#4a525c"), b: col("#2b3038"), c: col("#1d2128"), d: accentK },
    crystal: { a: col("#3a3550"), b: col("#2a2640"), c: col("#4a4466"), d: accentK }, ice: { a: col("#cfeaff"), b: col("#a6d6f2"), c: col("#e8f6ff"), d: col("#9fe6ff") },
    bamboo: { a: col("#a8b85a"), b: col("#7f8f3a"), c: col("#5f6a2a"), d: col("#d8c08a") }, glass: { a: col("#e8f4ff"), b: col("#9fe8ff"), c: col("#c9d8e8"), d: accentK } }[kit];
  const glassBatch = Batch(rand), glowBatch = Batch(rand), sink = Batch(rand);
  /** One step of a bridge over water, one metre long, centred on (x, y, z) and turned to the road. i counts the steps for posts and patterns. */
  const bridgeStep = (x, y, z, w, ang, i) => { const ca = Math.cos(ang), sa = Math.sin(ang), side = (o) => [x + ca * o, z - sa * o], hw = w / 2, B2 = batch;
    if (kit === "planks") { B2.add(UNIT.box, x, y, z, w, 0.14, 0.82, i % 3 ? K.b : K.a, 0, ang, 0, 0.22); for (const sg of [-1, 1]) { const [px, pz] = side(sg * (hw + 0.05)); B2.add(UNIT.box, px, y + 0.85, pz, 0.06, 0.06, 1.02, K.d, 0, ang, 0, 0.05); if (i % 3 === 0) B2.add(UNIT.cyl, px, y - 0.4, pz, 0.12, 2.6, 0.12, K.c, 0, 0, 0, 0.1); } }
    else if (kit === "stone" || kit === "sandstone") { B2.add(UNIT.box, x, y - 0.1, z, w + 0.4, 0.42, 1.02, i % 2 ? K.a : K.d, 0, ang, 0, 0.12); for (const sg of [-1, 1]) { const [px, pz] = side(sg * (hw + 0.1)); B2.add(UNIT.box, px, y + 0.38, pz, 0.32, 0.55, 1.02, K.b, 0, ang, 0, 0.1); } if (i % 5 === 0) B2.add(UNIT.box, x, y - 1.6, z, w * 0.55, 2.8, 0.9, K.c, 0, ang, 0, 0.08); }
    else if (kit === "metal") { B2.add(UNIT.box, x, y, z, w, 0.1, 0.94, K.a, 0, ang, 0, 0.04); for (let g = -hw + 0.3; g < hw; g += 0.42) { const [px, pz] = side(g); B2.add(UNIT.box, px, y + 0.06, pz, 0.05, 0.04, 0.94, K.c, 0, ang, 0, 0.02); } for (const sg of [-1, 1]) { const [px, pz] = side(sg * (hw + 0.04)); B2.add(UNIT.box, px, y + 0.5, pz, 0.06, 0.9, 0.06, K.b, 0, ang, 0, 0.02); glowBatch.add(UNIT.box, px, y + 0.98, pz, 0.07, 0.06, 1.0, K.d, 0, ang, 0, 0); } if (i % 6 === 0) B2.add(UNIT.box, x, y - 1.5, z, 0.4, 3, 0.4, K.b, 0, ang, 0, 0.02); }
    else if (kit === "crystal") { B2.add(UNIT.cyl, x, y - 0.02, z, hw * 0.98, 0.18, hw * 0.98, i % 2 ? K.a : K.c, 0, ang + i * 0.5, 0, 0.1); glowBatch.add(UNIT.cyl, x, y + 0.08, z, hw * 0.5, 0.02, hw * 0.5, K.d, 0, ang + i * 0.5, 0, 0); if (i % 4 === 0) for (const sg of [-1, 1]) { const [px, pz] = side(sg * (hw + 0.2)); glowBatch.add(UNIT.oct, px, y + 0.7, pz, 0.22, 0.6, 0.22, K.d, 0, i, 0, 0); } }
    else if (kit === "ice") { glassBatch.add(UNIT.box, x, y - 0.05, z, w + 0.2, 0.36, 1.0, i % 2 ? K.a : K.b, 0, ang, 0, 0.05); for (const sg of [-1, 1]) { const [px, pz] = side(sg * hw); if (i % 2 === 0) B2.add(UNIT.cone, px, y - 0.55, pz, 0.12, 0.7, 0.12, K.c, Math.PI, 0, 0, 0.05); } }
    else if (kit === "bamboo") { for (let g = -hw + 0.12; g < hw; g += 0.24) { const [px, pz] = side(g); B2.add(UNIT.cyl, px, y, pz, 0.11, 1.0, 0.11, (Math.round(g * 9) + i) % 3 ? K.a : K.b, Math.PI / 2, ang, 0, 0.12); } for (const sg of [-1, 1]) { const [px, pz] = side(sg * (hw + 0.06)); B2.add(UNIT.cyl, px, y + 0.8, pz, 0.06, 1.02, 0.06, K.a, Math.PI / 2, ang, 0, 0.1); if (i % 2 === 0) B2.add(UNIT.cyl, px, y + 0.35, pz, 0.07, 1.3, 0.07, K.c, 0, 0, 0, 0.1); } }
    else { glassBatch.add(UNIT.box, x, y, z, w, 0.1, 0.96, K.b, 0, ang, 0, 0.02); for (const sg of [-1, 1]) { const [px, pz] = side(sg * (hw + 0.02)); glowBatch.add(UNIT.box, px, y + 0.06, pz, 0.06, 0.05, 1.0, K.d, 0, ang, 0, 0); } if (i % 3 === 0) glowBatch.add(UNIT.oct, x, y - 0.9, z, 0.25, 0.5, 0.25, K.d, 0, i, 0, 0); } };
  /** A block of cover or wall in the kit: its outline stays a plain solid box to walk into, its look is built from parts. */
  const kitBlock = (x, y, z, w, h, d) => { st.box(x, y, z, w, h, d, K.a, false, sink); const B2 = batch, r2 = (a, b) => a + rand() * (b - a);
    if (kit === "planks" || kit === "bamboo") { B2.box(x + 0.08, y, z + 0.08, w - 0.16, h, d - 0.16, K.c); if (kit === "planks") { for (let yy = 0; yy < h - 0.05; yy += 0.42) for (const [fx, fz, fw, fd] of [[x, z, w, 0.08], [x, z + d - 0.08, w, 0.08], [x, z, 0.08, d], [x + w - 0.08, z, 0.08, d]]) B2.add(UNIT.box, fx + fw / 2, y + yy + 0.2, fz + fd / 2, fw, 0.38, fd, (yy * 7) % 2 > 1 ? K.a : K.b, 0, 0, 0, 0.2); for (const [cx2, cz2] of [[x, z], [x + w, z], [x, z + d], [x + w, z + d]]) B2.add(UNIT.box, cx2, y + h / 2 + 0.1, cz2, 0.22, h + 0.2, 0.22, K.c, 0, 0, 0, 0.08); }
      else { for (let t = 0.11; t < w; t += 0.24) for (const pz of [z, z + d]) B2.add(UNIT.cyl, x + t, y + h / 2, pz, 0.11, h * r2(0.92, 1.06), 0.11, rand() < 0.3 ? K.b : K.a, 0, 0, 0, 0.12); for (let t = 0.11; t < d; t += 0.24) for (const px of [x, x + w]) B2.add(UNIT.cyl, px, y + h / 2, z + t, 0.11, h * r2(0.92, 1.06), 0.11, rand() < 0.3 ? K.b : K.a, 0, 0, 0, 0.12); for (const yy of [0.3, 0.7]) B2.add(UNIT.box, x + w / 2, y + h * yy, z + d / 2, w + 0.3, 0.08, d + 0.3, K.d, 0, 0, 0, 0.05); } }
    else if (kit === "stone" || kit === "sandstone") { for (let yy = 0, row = 0; yy < h - 0.01; yy += 0.5, row++) { const hh = Math.min(0.5, h - yy); for (const [ax, az, len, alongX] of [[x, z, w, true], [x, z + d, w, true], [x, z, d, false], [x + w, z, d, false]]) { let u = row % 2 ? -0.35 : 0; while (u < len) { const L = Math.min(r2(0.6, 1.2), len - u), cu = Math.max(0, u) + (Math.min(len, u + L) - Math.max(0, u)) / 2, lw = Math.min(len, u + L) - Math.max(0, u); if (lw > 0.05) B2.add(UNIT.box, alongX ? ax + cu : ax, y + yy + hh / 2, alongX ? az : az + cu, alongX ? lw - 0.04 : 0.26, hh - 0.04, alongX ? 0.26 : lw - 0.04, rand() < 0.5 ? K.a : K.d, 0, 0, 0, 0.14); u += L; } } } B2.box(x + 0.1, y, z + 0.1, w - 0.2, h, d - 0.2, K.b); B2.add(UNIT.box, x + w / 2, y + h + 0.08, z + d / 2, w + 0.2, 0.16, d + 0.2, K.c, 0, 0, 0, 0.06); }
    else if (kit === "metal") { B2.box(x, y, z, w, h, d, K.a); for (let t = 0.2; t < w; t += 0.36) for (const zz of [z - 0.03, z + d + 0.03]) B2.add(UNIT.box, x + t, y + h / 2, zz, 0.08, h * 0.96, 0.06, K.b, 0, 0, 0, 0.03); for (let t = 0.2; t < d; t += 0.36) for (const xx of [x - 0.03, x + w + 0.03]) B2.add(UNIT.box, xx, y + h / 2, z + t, 0.06, h * 0.96, 0.08, K.b, 0, 0, 0, 0.03); glowBatch.box(x - 0.05, y + h - 0.12, z - 0.05, w + 0.1, 0.06, d + 0.1, K.d); }
    else if (kit === "crystal") { B2.box(x + 0.1, y, z + 0.1, w - 0.2, h * 0.7, d - 0.2, K.a); for (let n = 0; n < Math.max(3, w * d * 0.4); n++) { const px = x + r2(0.2, w - 0.2), pz = z + r2(0.2, d - 0.2), hh = r2(0.6, h * 0.55); glowBatch.add(UNIT.oct, px, y + h * 0.7 + hh * 0.4, pz, r2(0.18, 0.4), hh, r2(0.18, 0.4), rand() < 0.5 ? K.d : K.c, r2(-0.3, 0.3), rand() * 3, r2(-0.3, 0.3), 0.2); } }
    else if (kit === "ice") { glassBatch.box(x, y, z, w, h, d, K.b); B2.add(UNIT.box, x + w / 2, y + h + 0.1, z + d / 2, w + 0.1, 0.22, d + 0.1, K.c, 0, 0, 0, 0.04); for (let t = 0.3; t < w; t += 0.5) B2.add(UNIT.cone, x + t, y + h - 0.35, z - 0.05, 0.1, r2(0.4, 0.9), 0.1, K.c, Math.PI, 0, 0, 0.05); }
    else { B2.box(x, y, z, 0.16, h, 0.16, K.a); B2.box(x + w - 0.16, y, z, 0.16, h, 0.16, K.a); B2.box(x, y, z + d - 0.16, 0.16, h, 0.16, K.a); B2.box(x + w - 0.16, y, z + d - 0.16, 0.16, h, 0.16, K.a); glassBatch.box(x + 0.08, y + 0.02, z + 0.08, w - 0.16, h - 0.04, d - 0.16, K.b); glowBatch.box(x, y + h - 0.06, z, w, 0.06, d, K.d); glowBatch.box(x, y, z, w, 0.04, d, K.d); } };
  const st = {
    box(x, y, z, w, h, d, color, floor, into) {
      if (blocks) { const id = cid(color); for (let a = 0; a < w; a++) for (let b = 0; b < h; b++) for (let e = 0; e < d; e++) setB(x + a, y + b, z + e, id, true); }
      else { (into || batch).box(x, y, z, w, h, d, color); if (!floor) for (let a = 0; a < w; a++) for (let e = 0; e < d; e++) if (x + a >= 0 && z + e >= 0 && x + a < N && z + e < N) { const i = (z + e) * N + x + a; blocked[i] = 1; roofs[i] = Math.max(roofs[i], y + h); } }
    },
    clear(x, y, z, w, h, d) { if (blocks) for (let a = 0; a < w; a++) for (let b = 0; b < h; b++) for (let e = 0; e < d; e++) setB(x + a, y + b, z + e, 0, true); },
    glow(x, y, z, color, size = 0.5) { glows.push({ x, y, z, color, size }); },
    house(x, y, z, w, d, h, face) { // face: 0 +x, 1 -x, 2 +z, 3 -z (the side with the door)
      if (blocks) {
        st.box(x, y, z, w, h, d, C.wall); st.clear(x + 1, y, z + 1, w - 2, h, d - 2); st.box(x, y - 1, z, w, 1, d, C.plank);
        const mx = x + (w >> 1), mz = z + (d >> 1), door = face === 0 ? [x + w - 1, mz] : face === 1 ? [x, mz] : face === 2 ? [mx, z + d - 1] : [mx, z];
        st.clear(door[0], y, door[1], 1, 2, 1);
        if (face > 1) { st.clear(x, y + 1, mz, 1, 1, 1); st.clear(x + w - 1, y + 1, mz, 1, 1, 1); } else { st.clear(mx, y + 1, z, 1, 1, 1); st.clear(mx, y + 1, z + d - 1, 1, 1, 1); }
        if (!topView) for (let i = 0; i * 2 < Math.min(w, d) + 2; i++) st.box(x - 1 + i, y + h + i, z - 1 + i, w + 2 - i * 2, 1, d + 2 - i * 2, C.roof);
      } else {
        const hb = dress ? dressBatch : batch; if (dress) dressSpots.houses.push({ x, y, z, w, d, h, face });
        st.box(x, y - 1, z, w, h + 1, d, C.wall, false, dress ? dressBatch : undefined);
        hb.add(UNIT.pyr, x + w / 2, y + h + 1.1, z + d / 2, w * 0.82, 2.2, d * 0.82, C.roof, 0, Math.PI / 4, 0, 0.05);
        for (let a = -1; a <= w; a++) for (let e = -1; e <= d; e++) if (x + a >= 0 && z + e >= 0 && x + a < N && z + e < N) roofs[(z + e) * N + x + a] = Math.max(roofs[(z + e) * N + x + a], y + h + 2.2); // the eaves too
        const mx = x + w / 2, mz = z + d / 2, o = 0.06, door = face === 0 ? [x + w + o - 0.1, mz - 0.5, 0.1, 1] : face === 1 ? [x - o, mz - 0.5, 0.1, 1] : face === 2 ? [mx - 0.5, z + d + o - 0.1, 1, 0.1] : [mx - 0.5, z - o, 1, 0.1];
        hb.box(door[0], y, door[1], door[2], 2, door[3], C.wood);
        const wy = y + 1.4; if (face > 1) { st.glow(x - 0.02, wy, mz, C.fire, 0.45); st.glow(x + w + 0.02, wy, mz, C.fire, 0.45); } else { st.glow(mx, wy, z - 0.02, C.fire, 0.45); st.glow(mx, wy, z + d + 0.02, C.fire, 0.45); }
      }
    },
    disc(x, y, z, r, color) {
      if (blocks) { const id = cid(color); for (let a = -r; a <= r; a++) for (let e = -r; e <= r; e++) if (a * a + e * e <= r * r + 1) setB(x + a, y - 1, z + e, id, true); }
      else batch.add(UNIT.disc, x, y + 0.03, z, r, 0.12, r, color, 0, 0, 0, 0.03);
    },
    tent(x, y, z, color) { if (blocks) { st.box(x - 1, y, z - 1, 3, 1, 3, color); st.clear(x, y, z, 1, 1, 1); st.clear(x, y, z + 1, 1, 1, 1); st.box(x, y + 1, z, 1, 1, 1, color); } else { batch.add(UNIT.pyr, x + 0.5, y + 1.2, z + 0.5, 2, 2.4, 2, color, 0, Math.PI / 4, 0, 0.05); blocked[z * N + x] = 1; } },
  };
  const lane = new Uint8Array(N * N);
  // Roads between places: a ribbon of paving that follows the land, and carries on over water as a causeway you can walk.
  if (!blocks) for (const pth of c.world.paths || []) { const A = landmarks.find((q) => q.id === pth.from), Bq = landmarks.find((q) => q.id === pth.to); if (!A || !Bq) continue; const dx = Bq.x - A.x, dz = Bq.z - A.z, len = Math.hypot(dx, dz) || 1, n = Math.ceil(len);
    for (let i = 0; i <= n; i++) { const t = i / n, off = Math.sin(t * Math.PI) * pth.bend * len, x = A.x + 0.5 + dx * t - (dz / len) * off, z = A.z + 0.5 + dz * t + (dx / len) * off, ct = Math.cos(t * Math.PI) * pth.bend * Math.PI, ang = Math.atan2(dx - dz * ct, dz + dx * ct), g = H(x, z), wet = g < seaY + 0.25, y = wet ? seaY + 0.3 : g; if (landmarks.some((q) => q.empty && Math.hypot(q.x + 0.5 - x, q.z + 0.5 - z) < (q.size || (q.type === "village" ? 9 : 5)) - 0.5)) continue; if (wet) { bridgeStep(x, y + 0.1, z, pth.width, ang, i); pads.push({ x, z, r: pth.width / 2 + 0.2, top: y + 0.17 }); } else { const hw = pth.width / 2; for (let qz = Math.floor(z - hw); qz <= z + hw; qz++) for (let qx = Math.floor(x - hw); qx <= x + hw; qx++) if (qx > 0 && qz > 0 && qx < N && qz < N && Math.hypot(qx + 0.5 - x, qz + 0.5 - z) <= hw + 0.3) lane[qz * N + qx] = 1; } } } /* on land the road is painted onto the ground itself, so it lies flat on every slope; only over water is it a built causeway */
  for (const l of landmarks) {
    const { x, z } = l, y = Math.round(l.y); l.spots = [];
    if (l.empty) { // the game brings its own models for this place: only the ground and the places people stand
      const r = l.size || (l.type === "village" ? 9 : 5); if (l.plaza === "square" && !blocks) { batch.box(x - r, y - 0.03, z - r, r * 2, 0.12, r * 2, C.path); pads.push({ x, z, r, sq: true, top: y + 0.09 }); } else if (l.plaza !== "none") { st.disc(x, y, z, r, C.path); if (!blocks) pads.push({ x, z, r, top: y + 0.09 }); } for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU + 0.2; l.spots.push([x + 0.5 + Math.cos(a) * (r * 0.58), z + 0.5 + Math.sin(a) * (r * 0.58)]); }
    } else if (l.type === "village" && built) { // in a city or an arena the start is an open square, not a hamlet
      st.disc(x, y, z, layout === "city" ? 6 : 4, C.path);
      for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.8, px = Math.round(x + Math.cos(a) * 5), pz = Math.round(z + Math.sin(a) * 5), neon = c.world.look === "neon" || c.world.look === "space", lamp = neon ? col(["#ff3df2", "#27e8ff", "#ffe14a", "#7dff6b"][i]) : C.fire; if (dress) { blocked[pz * N + px] = 1; batch.box(px + 0.4, y, pz + 0.4, 0.2, 3.6, 0.2, C.dark); batch.box(px + 0.2, y + 3.55, pz + 0.2, 0.6, 0.1, 0.6, C.dark); if (neon) batch.box(px + 0.44, y + 0.5, pz + 0.38, 0.12, 2.6, 0.03, lamp); } else st.box(px, y, pz, 1, 3, 1, C.dark); st.glow(px + 0.5, y + (dress ? 3.9 : 3.4), pz + 0.5, lamp, neon ? 0.6 : 0.4); }
      for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU + 0.2; l.spots.push([x + 0.5 + Math.cos(a) * 3.4, z + 0.5 + Math.sin(a) * 3.4]); }
    } else if (l.type === "village") {
      st.disc(x, y, z, 8, C.path);
      st.box(x - 1, y, z - 1, 3, 1, 3, C.stone, false, dress ? dressBatch : undefined); st.clear(x, y, z, 1, 1, 1); if (!blocks) batch.box(x - 0.6, y + (dress ? 0.85 : 1), z - 0.6, 2.2, 0.15, 2.2, c.world.water);
      item("props/Stall_Empty", x + 5.5, y, z - 4.5, 3, -0.8); item("props/Barrel_Apples", x + 7.2, y, z - 3.4, 1); item("props/FarmCrate_Carrot", x + 4, y, z - 5.6, 0.7, 0.5); item("props/Bench", x - 4.5, y, z + 3.5, 0.9, 0.9); item("props/Barrel", x - 5.6, y, z - 4.4, 1.1); item("props/Crate_Wooden", x - 4.5, y, z - 5.2, 0.9, 0.3); item("props/Bucket_Wooden_1", x + 2.3, y, z + 2.2, 0.45);
      if (dress) for (const [ax, az, bx, bz] of [[x - 1, z - 0.85, x + 2, z - 0.85], [x + 2, z + 1.85, x - 1, z + 1.85], [x - 0.85, z + 2, x - 0.85, z - 1], [x + 1.85, z - 1, x + 1.85, z + 2]]) dressSpots.walls.push({ ax, az, bx, bz, y, h: 1.05, t: 0.3 }); // the well: a ring of real stone
      for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU + 0.5, hx = Math.round(x + Math.cos(a) * 12), hz = Math.round(z + Math.sin(a) * 12), w = 5 + (i % 2) * 2, face = Math.abs(Math.cos(a)) > Math.abs(Math.sin(a)) ? (Math.cos(a) > 0 ? 1 : 0) : Math.sin(a) > 0 ? 3 : 2; st.house(hx - (w >> 1), y, hz - 2, w, 5, 3, face); }
      for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 1.3, px = Math.round(x + Math.cos(a) * 7), pz = Math.round(z + Math.sin(a) * 7); st.box(px, y, pz, 1, 3, 1, C.wood, false, dress ? dressBatch : undefined); if (dress) { batch.box(px + 0.39, y, pz + 0.39, 0.22, 3.1, 0.22, C.wood); batch.box(px + 0.3, y + 3.05, pz + 0.3, 0.4, 0.12, 0.4, C.dark); } st.glow(px + 0.5, y + 3.4, pz + 0.5, C.fire, 0.4); }
      for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU + 0.2; l.spots.push([x + 0.5 + Math.cos(a) * 4.6, z + 0.5 + Math.sin(a) * 4.6]); }
    } else if (l.type === "ruins") {
      st.disc(x, y, z, 5, C.stone);
      for (let i = 0; i < 9; i++) { const a = rand() * TAU, d = 2 + rand() * 5, bx = Math.round(x + Math.cos(a) * d), bz = Math.round(z + Math.sin(a) * d), bh = 1 + ((rand() * 4) | 0); st.box(bx, y, bz, 1, bh, 1, C.stone); clad(bx, y, bz, 1, bh, 1); }
      for (const [bx, bz, bw, bh, bd] of [[x - 6, z - 6, 5, 2, 1], [x + 3, z + 5, 4, 3, 1], [x + 6, z - 3, 1, 2, 5]]) { st.box(bx, y, bz, bw, bh, bd, C.stone); clad(bx, y, bz, bw, bh, bd); }
    } else if (l.type === "camp") {
      st.disc(x, y, z, 3, C.dirt); st.box(x, y, z, 1, 1, 1, C.dark); st.glow(x + 0.5, y + 1.4, z + 0.5, C.fire, 0.6);
      for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + 0.4; st.tent(Math.round(x + Math.cos(a) * 5), y, Math.round(z + Math.sin(a) * 5), C.cloth); }
    } else if (l.type === "castle") { // a curtain wall with a gate, four roofed corner towers and a keep
      const R = 11, wall = (bx, bz, bw, bd, bh) => { st.box(bx, y, bz, bw, bh, bd, C.stone); clad(bx, y, bz, bw, bh, bd); };
      st.disc(x, y, z, 13, C.stone);
      wall(x - R, z - R, 2 * R + 1, 1, 6); wall(x - R, z - R, 1, 2 * R + 1, 6); wall(x + R, z - R, 1, 2 * R + 1, 6); wall(x - R, z + R, R - 2, 1, 6); wall(x + 3, z + R, R - 2, 1, 6); wall(x - 2, z + R, 5, 1, 2); st.clear(x - 2, y, z + R, 5, 4, 1);
      clad(x - 2, y + 4, z + R, 5, 2, 1); if (!blocks) batch.box(x - 2, y + 4, z + R, 5, 2, 1, C.stone); else st.box(x - 2, y + 4, z + R, 5, 2, 1, C.stone);
      for (const [a, e] of [[-R - 1, -R - 1], [R - 2, -R - 1], [-R - 1, R - 2], [R - 2, R - 2]]) { wall(x + a, z + e, 4, 4, 10); if (dress) dressSpots.tops.push({ x: x + a + 2, y: y + 10, z: z + e + 2, w: 6 }); else batch.add(UNIT.pyr, x + a + 2, y + 11.5, z + e + 2, 3.4, 3, 3.4, C.roof, 0, Math.PI / 4, 0, 0.05); st.glow(x + a + 2, y + 8, z + e + (e < 0 ? 4.2 : -0.2), C.fire, 0.35); }
      wall(x - 4, z - 7, 9, 8, 9); if (dress) dressSpots.tops.push({ x: x + 0.5, y: y + 9, z: z - 3, w: 13 }); else batch.add(UNIT.pyr, x + 0.5, y + 11, z - 3, 7.5, 4, 7.5, C.roof, 0, Math.PI / 4, 0, 0.05);
      for (const sx of [-3, 4]) { item("props/Banner_" + (sx < 0 ? 1 : 2), x + sx + 0.5, y + 4.6, z + R + 1.1, 2.6, sx < 0 ? 0 : 0); st.glow(x + sx + 0.5, y + 2.4, z + R + 1.4, C.fire, 0.4); }
      item("props/WeaponStand", x + 6, y, z + 4, 1.7, 1); item("props/Dummy", x - 6, y, z + 4, 1.9, 0); item("props/Barrel", x + 7.5, y, z - 6, 1.1); item("props/Crate_Wooden", x + 8.4, y, z - 4.6, 1); item("props/Anvil_Log", x - 7, y, z - 2, 1, 2);
    } else if (l.type === "market") { // a ring of stalls around a square, with barrels, crates and benches
      st.disc(x, y, z, 9, C.sand);
      for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.3, px = x + Math.cos(a) * 6.5, pz = z + Math.sin(a) * 6.5, ry = Math.atan2(x - px, z - pz);
        if (item("props/" + (i % 3 === 2 ? "Stall_Cart_Empty" : "Stall_Empty"), px, y, pz, 3, ry)) { blocked[Math.round(pz) * N + Math.round(px)] = 1; item("props/" + ["FarmCrate_Apple", "FarmCrate_Carrot", "Barrel_Apples", "Pot_1", "Vase_4", "Bag"][i], px + Math.cos(a + 1.1) * 1.6, y, pz + Math.sin(a + 1.1) * 1.6, 0.8, a); }
        else st.tent(Math.round(px), y, Math.round(pz), i % 2 ? C.cloth : C.roof); }
      item("props/Bench", x + 1.6, y, z, 0.9, 0.4); item("props/Bench", x - 1.6, y, z + 0.4, 0.9, 2.2); item("props/Barrel", x, y, z - 1.8, 1.1); item("props/Chest_Wood", x - 0.4, y, z + 2, 0.8, 1); st.glow(x, y + 3, z, C.fire, 0.5);
    } else if (l.type === "station") { // a sci-fi outpost: a deck of floor plates, walls with windows, columns, a door and equipment
      const steel = col("#5b6470"), glowC = col("#39d8ff"), T = 4, R = 10;
      if (!dress) { st.disc(x, y, z, 12, steel); for (const [bx, bz, bw, bd] of [[x - R, z - R, 2 * R, 1], [x - R, z - R, 1, 2 * R], [x + R - 1, z - R, 1, 2 * R], [x - R, z + R - 1, R - 2, 1], [x + 2, z + R - 1, R - 2, 1]]) st.box(bx, y, bz, bw, 4, bd, steel); }
      else { st.disc(x, y, z, 12, C.dark);
        for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { const tx = x + i * T, tz = z + j * T, edge = Math.abs(i) === 2 || Math.abs(j) === 2; mod("station/" + (edge ? "Platform_DarkPlates" : (i + j) % 2 ? "Platform_Metal" : "Platform_Simple"), tx, y + 0.06, tz);
          const wall = (ry, k) => { const door = ry === Math.PI / 2 && i === 0; if (door) { mod("station/Door_Frame_Square", tx, y + 0.06, tz + 2, 0); return; } mod("station/" + (k % 2 ? "WallAstra_Straight_Window" : "WallBand_Straight"), tx, y + 0.06, tz, ry); mod("station/TopAstra_Straight", tx, y + 0.06, tz, ry); };
          if (i === -2) wall(0, j + 2); if (i === 2) wall(Math.PI, j + 3); if (j === -2) wall(-Math.PI / 2, i + 2); if (j === 2) wall(Math.PI / 2, i + 3); }
        for (let k = -R; k < R; k++) { for (const [bx, bz] of [[x + k, z - R], [x + k, z + R - 1], [x - R, z + k], [x + R - 1, z + k]]) if (!(bz === z + R - 1 && Math.abs(bx - x + 0.5) < 2.4)) { const cx = Math.round(bx), cz = Math.round(bz); if (cx > 0 && cz > 0 && cx < N && cz < N) blocked[cz * N + cx] = 1; } }
        for (const [a, e] of [[-6, -6], [6, -6], [-6, 6], [6, 6]]) { mod("station/Column_Round", x + a, y + 0.06, z + e); blocked[Math.round(z + e) * N + Math.round(x + a)] = 1; }
        item("station/Prop_Computer", x - 3, y + 0.06, z - 8.6, 1, 0); item("station/Prop_Computer", x, y + 0.06, z - 8.6, 1, 0); item("station/Prop_Computer", x + 3, y + 0.06, z - 8.6, 1, 0);
        item("station/Prop_Crate3", x + 7.5, y + 0.06, z + 6, 1, 0.3); item("station/Prop_Crate4", x + 7.4, y + 0.06, z + 4.4, 1, 1.1); item("station/Prop_Barrel_Large", x - 7.6, y + 0.06, z + 6.5, 1); item("station/Prop_Barrel_Large", x - 6.8, y + 0.06, z + 7.2, 1); item("station/Prop_Chest", x - 7.5, y + 0.06, z - 3, 1, Math.PI / 2);
        item("scifi/Prop_Locker", x + 8.4, y + 0.06, z - 5, 1, -Math.PI / 2); item("scifi/Prop_Desk_Medium", x + 5, y + 0.06, z - 2, 1, 0); item("scifi/Prop_Chair", x + 5, y + 0.06, z - 0.8, 1, Math.PI); item("scifi/Prop_SatelliteDish", x + 12.5, y, z - 9, 1, 0.6); }
      for (const [a, e] of [[-6, -6], [6, -6], [-6, 6], [6, 6], [0, 0]]) st.glow(x + a, y + (a ? 5.3 : 0.6), z + e, glowC, a ? 0.45 : 0.7);
    } else if (l.type === "tower") {
      clad(x - 2, y, z - 2, 5, 12, 5); if (dress) dressSpots.tops.push({ x: x + 0.5, y: y + 12, z: z + 0.5, w: 7 });
      st.box(x - 2, y, z - 2, 5, 12, 5, C.stone); st.clear(x - 1, y, z - 1, 3, 11, 3); st.clear(x, y, z + 2, 1, 2, 1);
      for (const [a, e] of [[-2, -2], [2, -2], [-2, 2], [2, 2], [0, -2], [0, 2], [-2, 0], [2, 0]]) st.box(x + a, y + 12, z + e, 1, 1, 1, C.dark);
      st.glow(x + 0.5, y + 13.6, z + 0.5, C.magic, 0.7);
    } else if (l.type === "shrine") {
      st.box(x - 3, y, z - 3, 7, 1, 7, C.stone, true); st.box(x - 2, y + 1, z - 2, 5, 1, 5, C.stone, true);
      for (const [a, e] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) { st.box(x + a, y + 1, z + e, 1, 4, 1, C.wall); clad(x + a, y + 1, z + e, 1, 4, 1); }
      st.glow(x + 0.5, y + 3.6, z + 0.5, C.magic, 0.8);
    } else if (l.type === "portal") {
      st.disc(x, y, z, 3, C.dark); st.box(x - 2, y, z, 1, 5, 1, C.dark); st.box(x + 2, y, z, 1, 5, 1, C.dark); st.box(x - 2, y + 5, z, 5, 1, 1, C.dark);
      glows.push({ x: x + 0.5, y: y + 2.5, z: z + 0.5, color: C.magic, size: 1, plane: [3, 5] });
    } else if (l.type === "arena") {
      st.disc(x, y, z, 9, C.dark);
      for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, px = Math.round(x + Math.cos(a) * 9), pz = Math.round(z + Math.sin(a) * 9); st.box(px, y, pz, 1, 4, 1, C.stone); clad(px, y, pz, 1, 4, 1); st.glow(px + 0.5, y + 4.5, pz + 0.5, C.magic, 0.45); }
    }
  }
  // trees and rocks
  const treeAt = (x, z, b) => {
    const y = blocks ? cellH(x, z) : H(x + 0.5, z + 0.5), s = 0.8 + rand() * 0.6, t0 = b.trees, t = t0 === "twisted" || t0 === "sakura" ? "oak" : t0, leaf = t0 === "sakura" ? col("#ffb7d5") : b.accent, cx = x + 0.5, cz = z + 0.5, ry = rand() * TAU;
    if (t === "none") return;
    if (blocks) {
      const L = cid(leaf), W = cid(t === "mushroom" ? col("#e9e2d0") : t === "crystal" ? leaf : t === "cactus" ? leaf : C.wood), put = (a, b2, e, id) => { if (!getB(x + a, y + b2, z + e)) setB(x + a, y + b2, z + e, id, true); };
      const hgt = t === "pine" ? 5 + ((rand() * 3) | 0) : t === "crystal" || t === "cactus" ? 2 + ((rand() * 3) | 0) : t === "mushroom" ? 3 : 4 + ((rand() * 2) | 0);
      for (let i = 0; i < hgt; i++) put(0, i, 0, W);
      if (t === "oak") for (let a = -2; a <= 2; a++) for (let e = -2; e <= 2; e++) for (let b2 = 0; b2 < 3; b2++) { if (Math.abs(a) + Math.abs(e) + b2 * 1.4 < 4.2 - rand() * 0.8) put(a, hgt - 1 + b2, e, L); }
      else if (t === "pine") for (let b2 = 2; b2 <= hgt + 1; b2++) { const r = b2 > hgt - 1 ? (b2 > hgt ? 0 : 1) : 2 - ((b2 + hgt) % 2); for (let a = -r; a <= r; a++) for (let e = -r; e <= r; e++) if (Math.abs(a) + Math.abs(e) <= r + (r > 1 ? 1 : 0)) put(a, b2, e, L); }
      else if (t === "palm") { for (const [a, e] of [[1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0], [0, 2], [0, -2]]) put(a, hgt - (Math.abs(a) + Math.abs(e) > 1 ? 1 : 0), e, L); put(0, hgt, 0, L); }
      else if (t === "dead") { put(1, hgt - 2, 0, W); put(-1, hgt - 1, 0, W); put(0, hgt - 1, 1, W); }
      else if (t === "mushroom") { for (let a = -2; a <= 2; a++) for (let e = -2; e <= 2; e++) if (Math.abs(a) + Math.abs(e) < 4) put(a, hgt, e, L); for (let a = -1; a <= 1; a++) for (let e = -1; e <= 1; e++) put(a, hgt + 1, e, L); }
      else if (t === "cactus" && hgt > 2) { put(1, 1, 0, W); put(1, 2, 0, W); }
    } else {
      const tb = dress && LIB_TREES.includes(t0) ? dressBatch : batch; if (tb === dressBatch) dressSpots.trees.push({ x: cx, y, z: cz, t: t0, s, ry, leaf: leaf.getHex() });
      blocked[z * N + x] = 1;
      if (t === "oak") { tb.add(UNIT.cyl, cx, y + 0.9 * s, cz, 0.22 * s, 1.8 * s, 0.22 * s, C.wood); tb.add(UNIT.ico, cx, y + 2.5 * s, cz, 1.35 * s, 1.2 * s, 1.35 * s, leaf, 0, ry, 0, 0.16); tb.add(UNIT.ico, cx + 0.6 * s, y + 3.2 * s, cz + 0.3 * s, 0.9 * s, 0.8 * s, 0.9 * s, leaf, 0, ry + 1, 0, 0.16); }
      else if (t === "pine") { tb.add(UNIT.cyl, cx, y + 0.6 * s, cz, 0.2 * s, 1.2 * s, 0.2 * s, C.wood); for (let i = 0; i < 3; i++) tb.add(UNIT.cone, cx, y + (1.9 + i * 1.05) * s, cz, (1.35 - i * 0.36) * s, 1.8 * s, (1.35 - i * 0.36) * s, leaf, 0, ry, 0, 0.14); }
      else if (t === "palm") { for (let i = 0; i < 4; i++) tb.add(UNIT.cyl, cx + i * 0.12 * s, y + (0.5 + i) * s, cz, 0.17 * s, 1.05 * s, 0.17 * s, C.wood); for (let i = 0; i < 5; i++) { const a = ry + (i / 5) * TAU; tb.add(UNIT.cone, cx + 0.45 * s + Math.cos(a) * 0.9 * s, y + 4.1 * s, cz + Math.sin(a) * 0.9 * s, 0.35 * s, 2 * s, 0.35 * s, leaf, Math.sin(a) * 1.25, 0, -Math.cos(a) * 1.25, 0.12); } }
      else if (t === "dead") { tb.add(UNIT.cyl, cx, y + 1.2 * s, cz, 0.18 * s, 2.4 * s, 0.18 * s, C.wood); tb.add(UNIT.cyl, cx + 0.4 * s, y + 2 * s, cz, 0.09 * s, 1.2 * s, 0.09 * s, C.wood, 0, ry, -0.9); tb.add(UNIT.cyl, cx - 0.3 * s, y + 1.6 * s, cz + 0.2 * s, 0.08 * s, 1 * s, 0.08 * s, C.wood, 0.5, ry, 0.8); }
      else if (t === "mushroom") { tb.add(UNIT.cyl, cx, y + 0.7 * s, cz, 0.28 * s, 1.4 * s, 0.28 * s, col("#e9e2d0")); tb.add(UNIT.cone, cx, y + 1.75 * s, cz, 1.3 * s, 0.9 * s, 1.3 * s, leaf, 0, ry, 0, 0.1); }
      else if (t === "crystal") for (let i = 0; i < 3; i++) tb.add(UNIT.oct, cx + (rand() - 0.5) * 0.9, y + 0.9 * s, cz + (rand() - 0.5) * 0.9, 0.35 * s, (1.2 + rand()) * s, 0.35 * s, leaf, (rand() - 0.5) * 0.6, ry, (rand() - 0.5) * 0.6, 0.2);
      else if (t === "cactus") { tb.add(UNIT.cyl, cx, y + 1 * s, cz, 0.28 * s, 2 * s, 0.28 * s, leaf); tb.add(UNIT.cyl, cx + 0.5 * s, y + 1.3 * s, cz, 0.16 * s, 0.9 * s, 0.16 * s, leaf); }
    }
  };
  const cars = []; // where a vehicle may stand
  if (layout === "city") {
    const gy = Math.round(seaY + 1.6), shades = [C.wall, col("#8f949c"), col("#6f7783"), col("#a9a39a"), col("#59606b"), col("#b8b2a6")], glass = col("#1d2530"), lit = col("#ffe9a8");
    for (let bz = (half | 0) % GRID - GRID; bz < N; bz += GRID) for (let bx = (half | 0) % GRID - GRID; bx < N; bx += GRID) {
      const x0 = bx + (RW >> 1) + 2, z0 = bz + (RW >> 1) + 2, span = GRID - RW - 3, cx = x0 + span / 2, cz = z0 + span / 2; // the block between four streets
      if (x0 < 4 || z0 < 4 || x0 + span > N - 4 || z0 + span > N - 4 || Math.hypot((cx - half) / half, (cz - half) / half) > 0.86 || inLandmark(cx, cz, span * 0.75)) continue;
      const r = rand(), bm = B[bio[(cz | 0) * G + (cx | 0)]];
      if (r < 0.16) { for (let i = 0; i < 9; i++) treeAt(Math.round(x0 + 2 + rand() * (span - 4)), Math.round(z0 + 2 + rand() * (span - 4)), bm.trees === "none" ? { ...bm, trees: "oak" } : bm); continue; } // a park
      if (r < 0.26) { cars.push([cx, cz, rand() * TAU]); continue; } // an open lot
      const two = rand() < 0.45, parts = two ? [[x0 + 1, z0 + 1, (span >> 1) - 2, span - 2], [x0 + (span >> 1) + 1, z0 + 1, (span >> 1) - 2, span - 2]] : [[x0 + 1, z0 + 1, span - 2, span - 2]];
      for (const [px, pz, w, d] of parts) { const hgt = 6 + Math.round(rand() * rand() * 30 * (1.25 - Math.hypot((cx - half) / half, (cz - half) / half))), shade = shades[(rand() * shades.length) | 0];
        const DB = dress ? dressBatch : batch, DL = dress ? dressLit : litBatch; if (dress) dressSpots.lots.push({ x: px, z: pz, w, d, h: hgt, y: gy, bx: cx, bz: cz });
        st.box(px, gy, pz, w, hgt, d, shade, false, DB);
        for (let f = 2; f < hgt - 1; f += 3) if (rand() < 0.34) DL.add(UNIT.box, px + w / 2, gy + f + 0.6, pz + d / 2, w + 0.12, 1.2, d + 0.12, lit, 0, 0, 0, 0.5); else DB.add(UNIT.box, px + w / 2, gy + f + 0.6, pz + d / 2, w + 0.12, 1.2, d + 0.12, glass, 0, 0, 0, 0.25); // a band of windows per floor
        DB.box(px - 0.2, gy + hgt, pz - 0.2, w + 0.4, 0.5, d + 0.4, C.dark); if (hgt > 18 && rand() < 0.5 && !dress) st.glow(px + w / 2, gy + hgt + 2.2, pz + d / 2, col("#ff4b4b"), 0.3); }
    }
    for (let z = 6; z < N - 6; z++) for (let x = 6; x < N - 6; x++) if (road[z * N + x] && !inLandmark(x, z, 3)) { const mx = (x - (half | 0) + 9000 + (RW >> 1)) % GRID, mz = (z - (half | 0) + 9000 + (RW >> 1)) % GRID;
      if (mx === 1 && mz === RW + 9 && rand() < 0.5) cars.push([x + 0.5, z + 0.5, 0]); else if (mz === 1 && mx === RW + 9 && rand() < 0.5) cars.push([x + 0.5, z + 0.5, Math.PI / 2]);
      if (mx === RW && mz === RW) { st.box(x, gy, z, 1, 5, 1, C.dark); st.glow(x + 0.5, gy + 5.3, z + 0.5, lit, 0.35); } }
  } else if (layout === "arena") {
    const gy = Math.round(seaY + 1.6), a0 = AM, a1 = N - AM, crate = col("#9a7447"), steel = col("#59606b"), put = (x, z, w, h, d, color) => { for (const [px, pz] of [[x, z], [N - x - w, N - z - d]]) if (!inLandmark(px + w / 2, pz + d / 2, 3)) { const wall = dress && color === steel && (w >= 4 || d >= 4), real = wall || (dress && (color === crate || color === C.wall)); if (wall) dressSpots.walls.push(w > d ? { ax: px, az: pz + d / 2, bx: px + w, bz: pz + d / 2, y: gy, h, t: d } : { ax: px + w / 2, az: pz, bx: px + w / 2, bz: pz + d, y: gy, h, t: w }); else if (real && color === crate) dressSpots.props.push({ x: px + w / 2, y: gy, z: pz + d / 2, w, h, d }); else if (real) dressSpots.lots.push({ x: px, z: pz, w, d, h, y: gy, bx: N / 2, bz: N / 2 }); st.box(px, gy, pz, w, h, d, color, false, real ? dressBatch : undefined); } }; // everything is mirrored, so both sides are fair
    const rim = dress ? dressBatch : undefined; st.box(a0, gy, a0, a1 - a0, 5, 1, C.stone, false, rim); st.box(a0, gy, a1 - 1, a1 - a0, 5, 1, C.stone, false, rim); st.box(a0, gy, a0, 1, 5, a1 - a0, C.stone, false, rim); st.box(a1 - 1, gy, a0, 1, 5, a1 - a0, C.stone, false, rim);
    if (dress) for (const [ax, az, bx, bz] of [[a0, a0 + 0.5, a1, a0 + 0.5], [a0, a1 - 0.5, a1, a1 - 0.5], [a0 + 0.5, a0, a0 + 0.5, a1], [a1 - 0.5, a0, a1 - 0.5, a1]]) dressSpots.walls.push({ ax, az, bx, bz, y: gy, h: 5, t: 1, rim: true });
    for (let i = 0; i < 26; i++) { const x = Math.round(a0 + 3 + rand() * (a1 - a0 - 9)), z = Math.round(a0 + 3 + rand() * ((a1 - a0) / 2 - 4)), k = rand();
      if (k < 0.45) { put(x, z, 2, 2, 2, crate); if (rand() < 0.4) put(x, z + 2, 2, 1, 1, crate); } else if (k < 0.75) put(x, z, rand() < 0.5 ? 6 : 1, 3, rand() < 0.5 ? 1 : 6, steel); else { const w2 = 5 + ((rand() * 3) | 0), h2 = 4 + ((rand() * 3) | 0), d2 = 5 + ((rand() * 3) | 0); for (const [px, pz] of [[x, z], [N - x - w2, N - z - d2]]) if (!inLandmark(px + w2 / 2, pz + d2 / 2, 3)) kitBlock(px, gy, pz, w2, h2, d2); } }
    for (const [x, z] of [[a0 + 2, a0 + 2], [a1 - 3, a0 + 2], [a0 + 2, a1 - 3], [a1 - 3, a1 - 3]]) { st.box(x, gy, z, 1, 7, 1, C.dark); st.glow(x + 0.5, gy + 7.4, z + 0.5, col("#ffffff"), 0.6); }
  }
  for (let z = 3; z < N - 3; z++) for (let x = 3; x < N - 3; x++) {
    if (built) break;
    const k = z * G + x, b = B[bio[k]]; if (hs[k] < seaY + 0.8 || inLandmark(x, z, 2)) continue;
    const r = rand(), n = noise(x / 9 + 70, z / 9 + 70, 2);
    if (r < 0.035 * b.density * (0.3 + n * 1.6)) treeAt(x, z, b);
    else if (r > 1 - 0.006 * b.rocks) { const y = blocks ? cellH(x, z) : H(x + 0.5, z + 0.5), s = 0.4 + rand() * 0.7; if (blocks) setB(x, y, z, cid(C.rock), true); else { batch.add(UNIT.ico, x + 0.5, y + s * 0.3, z + 0.5, s, s * 0.7, s, b.cliff, rand(), rand() * TAU, 0, 0.14); if (s > 0.7) blocked[z * N + x] = 1; } }
  }

  // terrain meshes
  const CINE_T = c.art === "cinematic" && !blocks; /* cinematic land is smooth: soft normals and blended colours instead of facets and tiles */
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: !CINE_T });
  /* The ground's own grain, drawn in the shader so it costs no texture: ripples in sand, sparkle in snow, glowing cracks in lava rock,
     wet patches in a swamp, sugar in a candy land, a faint hex grid on an alien world, fine variation in grass. Steep ground reads as rock. */
  const pgT = { value: 0 }, DETAIL = { grass: 0, sand: 1, snow: 2, lava: 3, mud: 4, sugar: 5, hex: 6 }[(c.world.climate || {}).detail] ?? 0;
  mat.onBeforeCompile = (sh) => { sh.uniforms.pgT = pgT; sh.vertexShader = "varying vec3 vPgW;\n" + sh.vertexShader.replace("#include <project_vertex>", "#include <project_vertex>\nvPgW = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    sh.fragmentShader = "varying vec3 vPgW; uniform float pgT;\nfloat pgH(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }\nfloat pgN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(pgH(i), pgH(i + vec2(1.0, 0.0)), f.x), mix(pgH(i + vec2(0.0, 1.0)), pgH(i + vec2(1.0, 1.0)), f.x), f.y); }\n" + sh.fragmentShader
      .replace("#include <color_fragment>", `#include <color_fragment>
      vec3 pgGlow = vec3(0.0); { vec2 p = vPgW.xz; vec3 nW = normalize(cross(dFdx(vPgW), dFdy(vPgW))); float slope = 1.0 - abs(nW.y), n = pgN(p * 0.35), n2 = pgN(p * 1.7 + 13.0), g = pgH(floor(p * 7.0)); vec3 col = diffuseColor.rgb;
        int K = ${DETAIL};
        if (K == 1) { col *= 0.92 + 0.08 * sin(p.x * 1.5 + p.y * 0.55 + n * 5.0) + (g - 0.5) * 0.05; }
        else if (K == 2) { col *= 0.95 + 0.06 * n; if (pgH(floor(p * 15.0)) > 0.992) col += vec3(0.35); }
        else if (K == 3) { col *= 0.8 + 0.25 * n2; float e = 1.0 - smoothstep(0.0, 0.045, abs(pgN(p * 0.22 + 4.0) - 0.5)); e *= 1.0 - smoothstep(0.35, 0.7, slope); pgGlow = vec3(1.0, 0.32, 0.04) * e * (0.75 + 0.25 * sin(pgT * 2.2 + p.x * 0.3)); }
        else if (K == 4) { float wet = smoothstep(0.55, 0.72, n); col = mix(col * (0.92 + 0.12 * n2), col * 0.55, wet); }
        else if (K == 5) { col *= 0.95 + 0.07 * sin((p.x + p.y) * 0.8); if (pgH(floor(p * 12.0)) > 0.985) col += vec3(0.25, 0.2, 0.25); }
        else if (K == 6) { vec2 q = p * 0.25; q.x *= 1.1547; q.y += mod(floor(q.x), 2.0) * 0.5; vec2 f = abs(fract(q) - 0.5); float edge = 1.0 - smoothstep(0.0, 0.04, abs(max(f.x * 1.5 + f.y, f.y * 2.0) - 1.0)); col *= 0.9 + 0.15 * n; pgGlow = diffuseColor.rgb * 0.0 + vec3(0.2, 1.0, 0.85) * edge * 0.18 * (1.0 - slope); }
        else { col *= 0.9 + 0.14 * n + (n2 - 0.5) * 0.06; if (g > 0.975) col *= 1.1; }
        col = mix(col, col * vec3(0.82, 0.8, 0.78), smoothstep(0.45, 0.75, slope) * 0.6); diffuseColor.rgb = col; }`)
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += pgGlow;"); };
  mat.customProgramCacheKey = () => "pgground" + DETAIL;
  if (dress || CINE_T) { // ground grain: two scales of tiling noise in world space, so flat ground reads as soil, grass and stone instead of paint
    const S = 128, px = new Uint8Array(S * S * 4), lat = (gx, gy, f) => { const h = Math.imul((gx % f) * 374761393 + (gy % f) * 668265263, 1274126177); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };
    const vn = (x, y, f) => { const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy), a = lat(ix, iy, f), b = lat(ix + 1, iy, f), c2 = lat(ix, iy + 1, f), d = lat(ix + 1, iy + 1, f); return a + (b - a) * sx + (c2 - a) * sy + (a - b - c2 + d) * sx * sy; };
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let v = 0, amp = 0.5, tot = 0; for (let o = 0; o < 4; o++) { const f = 8 << o; v += vn((x / S) * f, (y / S) * f, f) * amp; tot += amp; amp *= 0.5; } v /= tot; const i = (y * S + x) * 4; px[i] = px[i + 1] = px[i + 2] = Math.round(v * 255); px[i + 3] = 255; }
    const tex = new THREE.DataTexture(px, S, S); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.needsUpdate = true;
    mat.onBeforeCompile = (sh) => { sh.uniforms.tGrain = { value: tex };
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vGW;").replace("#include <project_vertex>", "#include <project_vertex>\nvGW = (modelMatrix * vec4(transformed, 1.0)).xyz;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vGW; uniform sampler2D tGrain;").replace("#include <color_fragment>", "#include <color_fragment>\nfloat gA = texture2D(tGrain, vGW.xz * 0.21).r, gB = texture2D(tGrain, vGW.xz * 0.031).r; diffuseColor.rgb *= 0.74 + gA * 0.32 + gB * 0.22; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.06, 1.0, 0.9), smoothstep(0.55, 0.75, gB));"); };
    mat.customProgramCacheKey = () => "grain"; }
  /* the festive season lays a dusting of snow on flat ground, in drifts, thinner on paths that are walked; slopes stay bare */
  if (c.festive && c.festive.cover > 0) { const prev = mat.onBeforeCompile, key = mat.customProgramCacheKey, K = c.festive.cover.toFixed(3);
    mat.onBeforeCompile = (sh, r) => { prev.call(mat, sh, r); sh.vertexShader = "varying vec3 vFsW;\n" + sh.vertexShader.replace("#include <project_vertex>", "#include <project_vertex>\nvFsW = (modelMatrix * vec4(transformed, 1.0)).xyz;");
      sh.fragmentShader = "varying vec3 vFsW;\nfloat fsH(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }\nfloat fsN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(fsH(i), fsH(i + vec2(1.0, 0.0)), f.x), mix(fsH(i + vec2(0.0, 1.0)), fsH(i + vec2(1.0, 1.0)), f.x), f.y); }\n" + sh.fragmentShader.replace("#include <emissivemap_fragment>", `{ vec3 nW = normalize(cross(dFdx(vFsW), dFdy(vFsW))); float flat0 = smoothstep(0.55, 0.85, abs(nW.y)), dr = fsN(vFsW.xz * 0.11) * 0.65 + fsN(vFsW.xz * 0.5) * 0.35, lum = dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15)), walked = smoothstep(0.42, 0.62, lum) * 0.45;
        float k = clamp(${K} * 1.55 * flat0 * smoothstep(0.08, 0.5, dr) - walked * 0.55, 0.0, 0.9); vec3 sn = vec3(0.9, 0.94, 1.0) * (0.93 + 0.1 * fsN(vFsW.xz * 2.3)); if (fsH(floor(vFsW.xz * 14.0)) > 0.993) sn += vec3(0.25); diffuseColor.rgb = mix(diffuseColor.rgb, sn, k); }
      #include <emissivemap_fragment>`); };
    mat.customProgramCacheKey = () => (key ? key() : "") + "fest" + K; }
  const cellCol = new Uint8Array(N * N * 3);
  const chunks = new Map(), FACES = [[1, 0, 0, 0.82, [1, 0, 0, 1, 1, 0, 1, 1, 1, 1, 0, 1]], [-1, 0, 0, 0.82, [0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 0, 0]], [0, 1, 0, 1, [0, 1, 0, 0, 1, 1, 1, 1, 1, 1, 1, 0]], [0, -1, 0, 0.5, [0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 0, 1]], [0, 0, 1, 0.68, [1, 0, 1, 1, 1, 1, 0, 1, 1, 0, 0, 1]], [0, 0, -1, 0.68, [0, 0, 0, 0, 1, 0, 1, 1, 0, 1, 0, 0]]];
  const meshChunk = (cx, cz) => {
    const key = cx + "," + cz, pos = [], cl = [], nor = []; const old = chunks.get(key); if (old) { group.remove(old); old.geometry.dispose(); }
    for (let z = cz * 16; z < cz * 16 + 16; z++) for (let x = cx * 16; x < cx * 16 + 16; x++) { const t = tops[z * N + x]; for (let y = 0; y < t; y++) {
      const id = data[(y * N + z) * N + x]; if (!id) continue; const pc = palette[id], tint = 0.93 + ((Math.imul(x, 7349) ^ Math.imul(z, 9151) ^ Math.imul(y, 3571)) & 15) / 110;
      for (const [dx, dy, dz, sh, q] of FACES) { if (getB(x + dx, y + dy, z + dz) || (dy < 0 && y === 0)) continue; const ao = dy === 1 || !getB(x + dx, y + 1, z + dz) ? 1 : 0.8, k = sh * tint * ao;
        for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(x + q[i * 3], y + q[i * 3 + 1], z + q[i * 3 + 2]); cl.push(pc.r * k, pc.g * k, pc.b * k); nor.push(dx, dy, dz); } }
    } }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(cl, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    const m = new THREE.Mesh(g, mat); m.receiveShadow = m.castShadow = true; m.userData.terrain = true; chunks.set(key, m); group.add(m);
  };
  const flush = () => { for (const k of dirty) { const [a, b] = k.split(",").map(Number); if (a >= 0 && b >= 0 && a < N / 16 && b < N / 16) meshChunk(a, b); } dirty.clear(); };
  if (blocks) {
    for (let cz = 0; cz < N / 16; cz++) for (let cx = 0; cx < N / 16; cx++) meshChunk(cx, cz);
    for (let i = 0; i < N * N; i++) { const x = i % N, z = (i / N) | 0, t = tops[i], pc = t <= seaY ? c.world.water : palette[data[((t - 1) * N + z) * N + x]] || C.rock; cellCol[i * 3] = pc.r * 255; cellCol[i * 3 + 1] = pc.g * 255; cellCol[i * 3 + 2] = pc.b * 255; }
  } else {
    /* A floating island is drawn as one: its top, a short lip at the edge and a rock underside that hangs below it, thick in the middle
       and broken into spikes, instead of cliffs falling all the way down into the clouds. Only the picture changes: the edge is still an
       edge and walking off it is still a fall. */
    const VOID = seaY - 100, rh = sky ? Float32Array.from(hs) : hs, under = sky ? new Float32Array(G * G) : null;
    if (sky) { const dist = new Float32Array(G * G); for (let i = 0; i < G * G; i++) dist[i] = hs[i] < VOID ? 0 : 1e6;
      for (let z = 0; z < G; z++) for (let x = 0; x < G; x++) { const i = z * G + x; if (x) dist[i] = Math.min(dist[i], dist[i - 1] + 1); if (z) dist[i] = Math.min(dist[i], dist[i - G] + 1); if (x && z) dist[i] = Math.min(dist[i], dist[i - G - 1] + 1.414); if (z && x < G - 1) dist[i] = Math.min(dist[i], dist[i - G + 1] + 1.414); }
      for (let z = G - 1; z >= 0; z--) for (let x = G - 1; x >= 0; x--) { const i = z * G + x; if (x < G - 1) dist[i] = Math.min(dist[i], dist[i + 1] + 1); if (z < G - 1) dist[i] = Math.min(dist[i], dist[i + G] + 1); if (x < G - 1 && z < G - 1) dist[i] = Math.min(dist[i], dist[i + G + 1] + 1.414); if (z < G - 1 && x) dist[i] = Math.min(dist[i], dist[i + G - 1] + 1.414); }
      for (let z = 0; z < G; z++) for (let x = 0; x < G; x++) { const i = z * G + x; if (hs[i] >= VOID) continue; let lo = Infinity; for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, zz = z + dz; if (xx < 0 || zz < 0 || xx >= G || zz >= G) continue; const h = hs[zz * G + xx]; if (h >= VOID && h < lo) lo = h; } rh[i] = lo < Infinity ? lo - 1.4 : NaN; }
      for (let i = 0; i < G * G; i++) { const x = i % G, z = (i / G) | 0, dd = dist[i]; if (hs[i] < VOID) { under[i] = rh[i]; continue; }
        const spike = Math.pow(Math.max(0, noise(x / 6 + 900, z / 6 + 900, 2) - 0.35) / 0.65, 2.2) * Math.min(dd, 22) * 1.8, belly = 1.4 + Math.pow(dd, 0.82) * 1.55 + (noise(x / 13 + 400, z / 13 + 400, 2) - 0.5) * 3;
        under[i] = hs[i] - Math.max(1.6, belly + spike); } }
    const skyCell = (k) => !sky || (rh[k] === rh[k] && rh[k + 1] === rh[k + 1] && rh[k + G] === rh[k + G] && rh[k + G + 1] === rh[k + G + 1]); /* a cell with all four corners drawn (NaN marks open sky) */
    const pos = new Float32Array(N * N * 18 * (sky ? 2 : 1)), cl = new Float32Array(N * N * 18 * (sky ? 2 : 1)); let o = 0; const tmp = new THREE.Color();
    for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
      if (sky && !skyCell(z * G + x)) { cellCol[(z * N + x) * 3] = cellCol[(z * N + x) * 3 + 1] = cellCol[(z * N + x) * 3 + 2] = 0; continue; }
      const k = z * G + x, a = rh[k], b = rh[k + 1], d = rh[k + G], e = rh[k + G + 1], avg = (a + b + d + e) / 4, slope = Math.max(a, b, d, e) - Math.min(a, b, d, e), bm = B[bio[k]];
      if (lane[z * N + x] && avg > seaY + 0.2) tmp.copy(C.path).multiplyScalar(0.92 + noise(x / 2, z / 2, 1) * 0.12); else if (road[z * N + x]) tmp.copy(C.dark).multiplyScalar(0.62 + noise(x / 2, z / 2, 1) * 0.12); else if (layout === "city" && avg > seaY + 0.5 && (road[z * N + x + 1] || road[z * N + x - 1] || road[(z + 1) * N + x] || road[(z - 1) * N + x])) tmp.copy(C.stone); else tmp.copy(avg < seaY + 0.5 ? C.sand : slope > 1.25 ? bm.cliff : bm.ground).multiplyScalar(0.9 + noise(x / 3, z / 3, 2) * (built ? 0.1 : 0.22)); if (avg < seaY - 1) tmp.multiplyScalar(0.7);
      const v = [x, a, z, x, d, z + 1, x + 1, b, z, x + 1, b, z, x, d, z + 1, x + 1, e, z + 1];
      for (let i = 0; i < 18; i++) { pos[o + i] = v[i]; cl[o + i] = i % 3 === 0 ? tmp.r : i % 3 === 1 ? tmp.g : tmp.b; } o += 18;
      const mc = avg < seaY ? c.world.water : tmp; cellCol[(z * N + x) * 3] = mc.r * 255; cellCol[(z * N + x) * 3 + 1] = mc.g * 255; cellCol[(z * N + x) * 3 + 2] = mc.b * 255;
      if (sky) { /* the underside of this cell, facing down: earth just under the grass, darkening to rock toward the tips */
        const ua = under[k], ub = under[k + 1], ud = under[k + G], ue = under[k + G + 1], top = (a + b + d + e) / 4, deep = clamp((top - (ua + ub + ud + ue) / 4) / 18, 0, 1);
        tmp.copy(bm.cliff).lerp(C.dark, 0.25 + deep * 0.45).multiplyScalar(0.85 + noise(x / 2 + 7, z / 2 + 7, 1) * 0.2);
        const u = [x, ua, z, x + 1, ub, z, x, ud, z + 1, x + 1, ub, z, x + 1, ue, z + 1, x, ud, z + 1];
        for (let i = 0; i < 18; i++) { pos[o + i] = u[i]; cl[o + i] = i % 3 === 0 ? tmp.r : i % 3 === 1 ? tmp.g : tmp.b; } o += 18; }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(sky ? pos.subarray(0, o) : pos, 3)); g.setAttribute("color", new THREE.BufferAttribute(sky ? cl.subarray(0, o) : cl, 3)); g.computeVertexNormals();
    if (CINE_T) { /* the top surface: each corner takes the average colour of the cells around it and a normal from the slope of the land */
      const P2 = g.attributes.position.array, C2 = g.attributes.color.array, NN = g.attributes.normal.array, GG = N + 1, sum = new Float32Array(GG * GG * 3), cnt = new Uint16Array(GG * GG), isTop = new Uint8Array(P2.length / 3);
      const hAt = (vx, vz) => { const v = rh[clamp(vz, 0, N) * G + clamp(vx, 0, N)]; return v === v ? v : NaN; };
      for (let i = 0, t = 0; i < P2.length; i += 18, t++) { const under = sky && t % 2 === 1; if (under) continue; for (let j = 0; j < 6; j++) { const q = i + j * 3, vx = Math.round(P2[q]), vz = Math.round(P2[q + 2]), kk = vz * GG + vx; isTop[q / 3] = 1; sum[kk * 3] += C2[q]; sum[kk * 3 + 1] += C2[q + 1]; sum[kk * 3 + 2] += C2[q + 2]; cnt[kk]++; } }
      for (let v = 0; v < isTop.length; v++) { if (!isTop[v]) continue; const q = v * 3, vx = Math.round(P2[q]), vz = Math.round(P2[q + 2]), kk = vz * GG + vx, n = cnt[kk] || 1; C2[q] = sum[kk * 3] / n; C2[q + 1] = sum[kk * 3 + 1] / n; C2[q + 2] = sum[kk * 3 + 2] / n;
        const h0 = P2[q + 1], l = hAt(vx - 1, vz), r = hAt(vx + 1, vz), dn = hAt(vx, vz - 1), up = hAt(vx, vz + 1), dx = (r === r ? r : h0) - (l === l ? l : h0), dz = (up === up ? up : h0) - (dn === dn ? dn : h0), len = Math.hypot(dx * 0.5, 1, dz * 0.5); NN[q] = -dx * 0.5 / len; NN[q + 1] = 1 / len; NN[q + 2] = -dz * 0.5 / len; }
      g.attributes.color.needsUpdate = true; g.attributes.normal.needsUpdate = true; }
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.userData.terrain = true; group.add(m); group.add(batch.mesh()); group.add(glowBatch.mesh(true)); { const gm = glassBatch.mesh(); gm.material = new THREE.MeshPhongMaterial({ vertexColors: true, transparent: true, opacity: kit === "ice" ? 0.78 : 0.42, shininess: 140, specular: new THREE.Color(0xffffff), depthWrite: kit === "ice" }); gm.renderOrder = 1; group.add(gm); } if (layout === "city") group.add(litBatch.mesh(true)); if (dress) for (const dm of [dressBatch.mesh(), dressLit.mesh(true)]) { dm.userData.dress = true; dressMeshes.push(dm); group.add(dm); }
  }
  const water = new THREE.Mesh(new THREE.PlaneGeometry(N * 3, N * 3), new THREE.MeshLambertMaterial({ color: c.world.water, transparent: true, opacity: 0.72 }));
  water.rotation.x = -Math.PI / 2; water.position.set(half, seaY - (blocks ? 0.15 : 0.1), half); group.add(water);
  let lights = 0;
  for (const g of glows) {
    const m = new THREE.Mesh(g.plane ? new THREE.BoxGeometry(g.plane[0], g.plane[1], 0.15) : UNIT.oct, new THREE.MeshBasicMaterial({ color: g.color, transparent: !!g.plane, opacity: g.plane ? 0.75 : 1 }));
    m.position.set(g.x, g.y, g.z); if (!g.plane) m.scale.setScalar(g.size * 0.5); g.mesh = m; group.add(m);
    if (g.size >= 0.6 && lights++ < 6) { const pl = new THREE.PointLight(g.color, 14, 16, 1.6); pl.position.set(g.x, g.y, g.z); group.add(pl); }
  }
  const mapCanvas = document.createElement("canvas"); mapCanvas.width = mapCanvas.height = N;
  const paintMap = () => { const ctx = mapCanvas.getContext("2d"), im = ctx.createImageData(N, N); for (let i = 0; i < N * N; i++) { im.data[i * 4] = cellCol[i * 3]; im.data[i * 4 + 1] = cellCol[i * 3 + 1]; im.data[i * 4 + 2] = cellCol[i * 3 + 2]; im.data[i * 4 + 3] = 255; } ctx.putImageData(im, 0, 0); };
  paintMap();
  /** Whether a walking creature may stand at x,z coming from height y. */
  const walkable = (x, z, y, flying) => { if (x < 2 || z < 2 || x > N - 2 || z > N - 2) return false; if (flying) return true; if (blockedAt(x, z)) return false; if (shaped(x, y + 0.7, z)) return false; const g = ground(x, z, y); return g >= seaY - 0.2 && g - y < 1.15; };
  const natural = (x, z) => !blocks || tops[(z | 0) * N + (x | 0)] === Math.max(1, Math.round(hs[(z | 0) * G + (x | 0)]));
  /** Mark ground as taken by something placed later (a model from the library): solid up to its top. */
  const block = (x0, z0, x1, z1, top) => { for (let z = Math.max(0, Math.floor(z0)); z <= Math.min(N - 1, Math.floor(z1)); z++) for (let x = Math.max(0, Math.floor(x0)); x <= Math.min(N - 1, Math.floor(x1)); x++) { const i = z * N + x; blocked[i] = 1; roofs[i] = Math.max(roofs[i], top); } };
  /* Platforms in the air: small floating islands to fight on, some of them gliding back and forth between two points. Each is a turf
     top on a rock underside. You stand on them like ground and a moving one carries you with it. [world.platforms] */
  const MOVERS = [];
  if (!blocks) for (const pd of c.world.platforms || []) { const base0 = (x, z) => { const h = H(x, z); return h < seaY - 50 ? seaY : Math.max(h, seaY); };
    const r = pd.size, gnd = B[0] ? B[0].ground : C.dirt, rockC = B[0] ? B[0].cliff : C.rock, grp = new THREE.Group();
    const top = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.94, 0.9, 18), new THREE.MeshLambertMaterial({ color: gnd })); top.position.y = -0.45;
    const und = new THREE.Mesh(new THREE.ConeGeometry(r * 0.92, r * 1.9 + 1.5, 9, 2), new THREE.MeshLambertMaterial({ color: rockC.clone().multiplyScalar(0.8), flatShading: true })); und.rotation.x = Math.PI; und.position.y = -0.9 - (r * 1.9 + 1.5) / 2;
    for (let k = 0; k < 3; k++) { const sp = new THREE.Mesh(new THREE.ConeGeometry(r * 0.22, r * 0.9, 6), und.material); const a = (k / 3) * TAU + 0.4; sp.rotation.x = Math.PI; sp.position.set(Math.cos(a) * r * 0.5, -1.2 - r * 0.45, Math.sin(a) * r * 0.5); grp.add(sp); }
    grp.add(top, und); for (const m of grp.children) { m.castShadow = true; m.receiveShadow = true; } group.add(grp);
    const ay = base0(pd.x, pd.z) + pd.height, b = pd.to ? { x: pd.to.x, z: pd.to.z, y: base0(pd.to.x, pd.to.z) + pd.to.height } : null;
    const mv = { x: pd.x, y: ay, z: pd.z, r, a: { x: pd.x, y: ay, z: pd.z }, b, period: pd.period, ph: pd.phase || 0, dx: 0, dy: 0, dz: 0, grp }; grp.position.set(mv.x, mv.y, mv.z); MOVERS.push(mv); }
  const moverAt = (x, z, y) => { let best = null; for (const m of MOVERS) if ((x - m.x) ** 2 + (z - m.z) ** 2 < m.r * m.r && m.y <= y + 1.25 && m.y > y - 3 && (!best || m.y > best.y)) best = m; return best; };
  const tickMovers = (t) => { for (const m of MOVERS) { if (!m.b) { m.dx = m.dy = m.dz = 0; continue; } const k = 0.5 - 0.5 * Math.cos((t / m.period + m.ph) * TAU), nx = m.a.x + (m.b.x - m.a.x) * k, ny = m.a.y + (m.b.y - m.a.y) * k, nz = m.a.z + (m.b.z - m.a.z) * k; m.dx = nx - m.x; m.dy = ny - m.y; m.dz = nz - m.z; m.x = nx; m.y = ny; m.z = nz; m.grp.position.set(nx, ny, nz); } };
  return { movers: MOVERS, moverAt, tickMovers, pgT, sky, shape, unshape, camSolid, dress: dress ? dressSpots : null, dressMeshes, block, N, HT, seaY, blocks, natural, inLandmark, layout, cars, arena: layout === "arena" ? [AM + 2, N - AM - 2] : null, isRoad: (x, z) => road[(z | 0) * N + (x | 0)] === 1, isLane: (x, z) => lane[(z | 0) * N + (x | 0)] === 1, group, glows, landmarks, spawn, palette, cid, getB, setB, flush, H, ground, solid, blockedAt, walkable, mapCanvas, biomeAt: (x, z) => B[bio[clamp(z | 0, 0, N) * G + clamp(x | 0, 0, N)]], water, C, rand };
}
