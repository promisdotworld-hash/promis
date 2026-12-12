/* ---------- fixer 9: an animal whose own model is not made yet stands in as a small living creature ----------
   Before, it waited as an empty group: nothing to see and nothing that moved, so the first-minute watch said "8 of 8 animals stand still".
   This is the engine's own form (body, head, four legs, tail) in the world's own drawing, never a block; the creature life gives it breath,
   head turns, tail and legs. When the made model arrives it takes over as any made model does. */
function bpwCritter(size, art, o = {}) {
  const g = new THREE.Group(), s = Math.max(0.3, size || 1), col = o.color || 0x8c7a62, belly = o.belly || 0xb8a58a, mat = bpwMat(col, art, { flatShading: true }), mat2 = bpwMat(belly, art, { flatShading: true });
  const L = s, Hb = s * 0.42, legH = s * 0.32, add = (geo, m, x, y, z, sx = 1, sy = 1, sz = 1) => { const q = new THREE.Mesh(geo, m); q.position.set(x, y, z); q.scale.set(sx, sy, sz); q.castShadow = true; g.add(q); return q; };
  add(new THREE.SphereGeometry(0.5, 10, 8), mat, 0, legH + Hb * 0.5, 0, L * 0.95, Hb, s * 0.48); /* body, long along x */
  add(new THREE.SphereGeometry(0.5, 10, 8), mat2, 0, legH + Hb * 0.32, 0, L * 0.7, Hb * 0.55, s * 0.4); /* belly */
  add(new THREE.SphereGeometry(0.5, 10, 8), mat, L * 0.5, legH + Hb * 1.05, 0, s * 0.34, s * 0.3, s * 0.3); /* head, raised at the front */
  add(new THREE.ConeGeometry(0.5, 1, 6), mat, -L * 0.56, legH + Hb * 0.75, 0, s * 0.08, s * 0.32, s * 0.08).rotation.z = Math.PI / 2.6; /* tail */
  for (const [x, z] of [[0.3, 0.16], [0.3, -0.16], [-0.3, 0.16], [-0.3, -0.16]]) add(new THREE.CylinderGeometry(0.5, 0.4, 1, 6), mat, L * x, legH / 2, s * z, s * 0.1, legH, s * 0.1); /* legs */
  g.userData.critter = true; return g;
}
