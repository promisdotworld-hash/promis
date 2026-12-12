
/* ---------- NO-CANDY: cloud islands (docs/loop/NOCANDY.md) ----------
   A design in the clouds (floating islands of cloud, a sky kingdom) reads as clouds from the first frame. Live, the islands of a cloud
   world were pink sand cylinders with sheer brown sides. The server marks such a world (bp.cloudIsles, src/lib/creation/space.ts); this
   draws it: soft cloud puffs round each island's rim and hanging under it (hiding the land's sides), a few puffs on its top edge, cloud
   banks drifting round the world at every height, and over each bridge an arch (a rainbow when the design says rainbow). One instanced
   mesh for all the puffs, one for the drifting banks, never solid (walking stays on the land and its bridges). Never throws. */
function pkciRand(seed) { let s = (seed >>> 0) || 7; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
function pkCloudIsles(o = {}) {
  const { scene, bp, H } = o, ci = bp && bp.cloudIsles; if (!ci || !scene || typeof THREE === "undefined" || !Array.isArray(ci.islands) || !ci.islands.length) return null;
  const T = THREE, rnd = pkciRand((bp.seed || 11) ^ 0xc10d), g = new T.Group(); g.name = "cloud-isles"; g.userData.noSolid = true;
  const tint = new T.Color(ci.tint || "#ffffff"), shade = new T.Color(ci.shade || "#c9d6ea"), top = (q) => { const y = typeof H === "function" ? H(q.x, q.z) : NaN; return Number.isFinite(y) ? y : (+q.y || 0); };
  const puff = new T.IcosahedronGeometry(1, 2); puff.computeVertexNormals();
  const mat = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, emissive: tint.clone().multiplyScalar(0.18), flatShading: false });
  const list = [], add = (x, y, z, s, k) => list.push([x, y, z, s, k]);
  for (const q of ci.islands) { const r = Math.max(6, +q.r || 20), y0 = top(q), n = Math.round(10 + r * 0.9);
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + rnd() * 0.3, rr = r * (0.92 + rnd() * 0.12), s = r * (0.12 + rnd() * 0.08) + 2; add(q.x + Math.cos(a) * rr, y0 - s * 0.35 - rnd() * 1.5, q.z + Math.sin(a) * rr, s, 0.85); } /* the rim: hides the land's edge */
    for (let i = 0; i < Math.round(n * 0.4); i++) { const a = rnd() * Math.PI * 2, rr = r * (0.75 + rnd() * 0.2), s = 1.4 + rnd() * 2.2; add(q.x + Math.cos(a) * rr, y0 + s * 0.15, q.z + Math.sin(a) * rr, s, 1); } /* tufts on the top edge */
    for (let k = 1; k <= 4; k++) { const m = Math.round(n * (0.8 - k * 0.15)), rk = r * (0.85 - k * 0.17); for (let i = 0; i < m; i++) { const a = rnd() * Math.PI * 2, rr = rk * Math.sqrt(rnd()), s = r * (0.16 + rnd() * 0.1) + 1.5; add(q.x + Math.cos(a) * rr, y0 - k * r * 0.12 - s * 0.4, q.z + Math.sin(a) * rr, s, 0.55 - k * 0.08); } } /* the belly: a cloud hanging under the island */
  }
  const im = new T.InstancedMesh(puff, mat, list.length), m4 = new T.Matrix4(), c = new T.Color();
  list.forEach(([x, y, z, s, k], i) => { m4.compose(new T.Vector3(x, y, z), new T.Quaternion(), new T.Vector3(s, s * (0.62 + (i % 5) * 0.05), s)); im.setMatrixAt(i, m4); c.copy(shade).lerp(tint, Math.max(0, Math.min(1, k))); im.setColorAt(i, c); });
  im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; im.castShadow = false; im.receiveShadow = true; im.userData.noSolid = true; im.name = "cloud-puffs"; g.add(im);
  /* drifting banks of cloud round the world at every height, so the place reads as high in the sky in every direction */
  const half = (bp.size || 300) / 2, banks = [], NB = 26; for (let i = 0; i < NB; i++) { const a = rnd() * Math.PI * 2, d = half * (0.55 + rnd() * 0.9), y = -40 + rnd() * 70, cx = Math.cos(a) * d, cz = Math.sin(a) * d, m = 4 + Math.floor(rnd() * 5); for (let j = 0; j < m; j++) banks.push([cx + (rnd() - 0.5) * 30, y + (rnd() - 0.5) * 6, cz + (rnd() - 0.5) * 30, 7 + rnd() * 9]); }
  const bm = new T.InstancedMesh(puff, new T.MeshStandardMaterial({ color: tint, roughness: 1, emissive: tint.clone().multiplyScalar(0.3), transparent: true, opacity: 0.92, depthWrite: true }), banks.length);
  banks.forEach(([x, y, z, s], i) => { m4.compose(new T.Vector3(x, y, z), new T.Quaternion(), new T.Vector3(s, s * 0.55, s)); bm.setMatrixAt(i, m4); }); bm.instanceMatrix.needsUpdate = true; bm.userData.noSolid = true; bm.name = "cloud-banks"; g.add(bm);
  /* over each bridge an arch: rainbow bands when the design says rainbow, else a soft white cloud arch */
  const bands = Array.isArray(ci.bands) && ci.bands.length ? ci.bands : ci.rainbow ? ["#ff4d4d", "#ff9a3d", "#ffe14d", "#5fd36a", "#4da3ff", "#8a6dff"] : [ci.tint || "#ffffff"]; /* DETEMPLATE-2: the design's own link colours when it gives them */
  for (const b of ci.bridges || []) { const A = b.a, B = b.b, d = Math.hypot(B.x - A.x, B.z - A.z) || 1, ux = (B.x - A.x) / d, uz = (B.z - A.z) / d;
    const p0 = new T.Vector3(A.x + ux * A.r * 0.8, top(A), A.z + uz * A.r * 0.8), p2 = new T.Vector3(B.x - ux * B.r * 0.8, top(B), B.z - uz * B.r * 0.8), p1 = p0.clone().add(p2).multiplyScalar(0.5); p1.y = Math.max(p0.y, p2.y) + Math.max(10, d * 0.22);
    const curve = new T.QuadraticBezierCurve3(p0, p1, p2); bands.forEach((col, k) => { const off = (k - (bands.length - 1) / 2) * 0.55, cv = new T.QuadraticBezierCurve3(p0.clone().add(new T.Vector3(0, off, 0)), p1.clone().add(new T.Vector3(0, off, 0)), p2.clone().add(new T.Vector3(0, off, 0)));
      const tube = new T.Mesh(new T.TubeGeometry(cv, 48, bands.length > 1 ? 0.32 : 0.9, 8, false), new T.MeshStandardMaterial({ color: col, roughness: 0.6, emissive: new T.Color(col).multiplyScalar(bands.length > 1 ? 0.45 : 0.2) })); tube.userData.noSolid = true; tube.castShadow = false; g.add(tube); });
    void curve; }
  scene.add(g);
  /* the land of the islands is cut just under their tops: what hangs below is cloud, never a sheer wall of land down into the void (live:
     cake-like cylinders). One clipping plane on the land's material and its chunks; the puffs and the sea of cloud fill the rest. */
  try { const cut = Math.min(...ci.islands.map((q) => top(q))) - 1.5, plane = new T.Plane(new T.Vector3(0, 1, 0), -cut), R0 = o.stage && o.stage.renderer;
    if (R0) R0.localClippingEnabled = true; const clip = (m) => { if (!m) return; for (const mm of Array.isArray(m) ? m : [m]) { mm.clippingPlanes = [plane]; mm.needsUpdate = true; } };
    if (o.land) { clip(o.land.material); } scene.traverse((x) => { if (x.isMesh && (x.userData.terrain || (x.parent && x.parent.name === "land-lod") || x === o.land)) clip(x.material); }); g.userData.cut = cut; } catch (e) { /* the islands stay whole */ }
  if (o.stage && o.stage.loop) { let t0 = 0; o.stage.loop((dt) => { t0 += +dt || 0.016; bm.rotation.y = t0 * 0.004; }); }
  return { puffs: list.length, banks: banks.length, arches: (ci.bridges || []).length, rainbow: !!ci.rainbow };
}
if (typeof globalThis !== "undefined") globalThis.pkCloudIsles = pkCloudIsles;
