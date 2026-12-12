/* ---------- things break, in a kit world ----------
   kit.breakable(object, { hp, loot, onBreak }) makes a crate, a barrel, a fence, a lamp, a stall or a wall section breakable. kit.hit(point,
   damage, { push }) at every place a shot, a blade or a fist lands damages what is there; kit.blast(point, radius, damage) for explosions;
   a car from kit.car smashes through breakables on its own. A broken thing bursts into pieces that tumble, bounce and settle, with a crack and
   dust, and stops blocking: it is taken out of every kit.physics world. Something hit but not yet broken shudders. */
const PK_BREAK = [], PK_DEBRIS = [], PK_PHYS = [], PK_BRK_GEO = new THREE.BoxGeometry(1, 1, 1);
/* Scenery the kit places (scatter, anime trees, rock spires) is solid by itself: each piece leaves a box where it stands, sized to its
   base (a tree's trunk, a rock's or a bush's foot), and every physics world, made before or after, blocks bodies with it. A game never
   has to remember to add its rocks and bushes, so no world lets anyone walk through them. Low things (grass, flowers, pebbles) stay open. */
const PK_AUTO = [];
/* what the camera must not enter though the hero walks under it: the crowns of trees, as spheres [x, y, z, r, owner]. The follow camera stops
   short of one in the way, so the screen never fills with the inside of a crown. */
const PK_SOFT = [];
/* a creation camera (fly, explorer, god) that has moved into a crown is set just outside it: the picture never fills with the inside of a tree */
function pkSoftPush(p, pad = 0.4) { let moved = false; for (let i = PK_SOFT.length - 1; i >= 0; i--) { const s = PK_SOFT[i]; if (s[4] && !s[4].parent) { PK_SOFT.splice(i, 1); continue; } const dx = p.x - s[0], dy = p.y - s[1], dz = p.z - s[2], r = s[3] + pad, d2 = dx * dx + dy * dy + dz * dz; if (d2 >= r * r) continue; const d = Math.sqrt(d2); if (d < 1e-4) { p.y = s[1] + r; } else { const k = r / d; p.x = s[0] + dx * k; p.y = s[1] + dy * k; p.z = s[2] + dz * k; } moved = true; } return moved; }
function pkSoftHit(T, D, maxD) { let best = maxD; for (let i = PK_SOFT.length - 1; i >= 0; i--) { const s = PK_SOFT[i]; if (s[4] && !s[4].parent) { PK_SOFT.splice(i, 1); continue; } const ox = T.x - s[0], oy = T.y - s[1], oz = T.z - s[2], c = ox * ox + oy * oy + oz * oz - s[3] * s[3]; if (c <= 0) continue; /* the player stands inside it: under a crown, not behind one */
    const b = ox * D.x + oy * D.y + oz * D.z; if (b > 0) continue; const disc = b * b - c; if (disc < 0) continue; const t = -b - Math.sqrt(disc); if (t > 0 && t < best) best = t; } return best; }
function pkAutoSolid(x, y, z, w, h, d, owner, opt) { if (!(w > 0.05 && d > 0.05 && h > 0.05)) return; const s = [x, y, z, w, h, d, owner, opt]; /* owner: the group the solid belongs to; once it leaves the scene the solid no longer blocks */ PK_AUTO.push(s); for (const p of PK_PHYS) if (p.auto !== false) p.add(...s); }
/** The width of a shape near its foot (its lowest quarter, or `share` of its height): a tree's trunk, a rock's base. */
function pkBaseWidth(geos, share = 0.22) { let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, y0 = Infinity, y1 = -Infinity; const V = new THREE.Vector3();
  for (const [g, mw] of geos) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { V.fromBufferAttribute(p, i); if (mw) V.applyMatrix4(mw); y0 = Math.min(y0, V.y); y1 = Math.max(y1, V.y); } }
  const cut = y0 + (y1 - y0) * share; for (const [g, mw] of geos) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { V.fromBufferAttribute(p, i); if (mw) V.applyMatrix4(mw); if (V.y > cut) continue; x0 = Math.min(x0, V.x); x1 = Math.max(x1, V.x); z0 = Math.min(z0, V.z); z1 = Math.max(z1, V.z); } }
  return { w: x1 - x0, d: z1 - z0, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, h: y1 - y0, y0 }; }
/* every copy of an instanced plant or rock blocks where it stands: its foot (the lowest part of the model, so a tree is its trunk and a bush
   its clump) at each copy's place and size. Grass, flowers and what is too small or too low to be in the way never block. Returns how many. */
function pkSolidInstances(im, o = {}) { if (!im || !im.isInstancedMesh || !im.geometry || typeof pkAutoSolid !== "function") return 0; im.updateMatrixWorld(true);
  const B = pkBaseWidth([[im.geometry, null]], o.share ?? 0.25), M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), W2 = new THREE.Matrix4(); let n = 0;
  for (let i = 0; i < im.count; i++) { im.getMatrixAt(i, M); W2.multiplyMatrices(im.matrixWorld, M); W2.decompose(P, Q, S); if (S.x === 0 && S.y === 0) continue; const h = B.h * S.y, w = Math.max(B.w * S.x, B.d * S.z) * (o.f ?? 0.75);
    if (h < (o.minH ?? 0.6) || w < (o.minW ?? 0.25)) continue; const cx = P.x + B.cx * S.x, cz = P.z + B.cz * S.z, y = P.y + B.y0 * S.y;
    pkAutoSolid(cx, y - 0.2, cz, w, Math.min(h, o.maxH ?? 4) + 0.2, w, im, h > 3 ? { noTop: true } : undefined); n++; }
  return n; }
function pkSolidGroup(g, o = {}) { let n = 0; if (!g) return 0; g.traverse((q) => { if (q.isInstancedMesh && !/grass|flower|petal|foam|ice|edges|scrub|clover/i.test((q.name || "") + " " + ((q.parent && q.parent.name) || ""))) n += pkSolidInstances(q, o); }); return n; }
function pkBreakable(obj, o = {}) { if (!obj || !obj.isObject3D) return null; obj.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(obj); if (b.isEmpty()) return null; const sx = b.max.x - b.min.x, sy = b.max.y - b.min.y, sz = b.max.z - b.min.z;
  let tone = o.color ? new THREE.Color(o.color) : null; if (!tone) obj.traverse((m) => { if (!tone && m.isMesh && m.material && m.material.color) tone = m.material.color.clone(); }); if (!tone || tone.getHSL({}).l > 0.92) tone = new THREE.Color("#8a6a4a");
  const e = { obj, box: b, hp: o.hp || 10 + sx * sy * sz * 7, x: (b.min.x + b.max.x) / 2, z: (b.min.z + b.max.z) / 2, r: Math.max(sx, sz) / 2, y0: b.min.y, top: b.max.y, tone, loot: o.loot, onBreak: o.onBreak, sfx: o.sfx, shake: 0, rot: obj.rotation.clone(), get broken() { return !!e.dead; }, hit: (d, push) => pkDamage(e, d, push) };
  PK_BREAK.push(e); return e; }
function pkDamage(e, d, push) { if (e.dead) return false; e.hp -= d; e.shake = 0.3; if (e.hp <= 0) { pkSmash(e, push); return true; } return false; }
function pkHit(p, dmg = 10, o = {}) { let hit = null; const x = p.x, y = p.y, z = p.z, rad = o.radius ?? 0.35; for (const e of PK_BREAK) { if (e.dead || Math.abs(x - e.x) > e.r + rad || Math.abs(z - e.z) > e.r + rad || y < e.y0 - 0.4 || y > e.top + 0.4) continue; hit = e; pkDamage(e, dmg, o.push); } return hit; }
function pkBlast(p, r = 4, dmg = 40) { let n = 0; for (const e of PK_BREAK) if (!e.dead && Math.hypot(e.x - p.x, e.z - p.z) < r + e.r && p.y > e.y0 - r && p.y < e.top + r) { if (pkDamage(e, dmg * 1.5, [e.x - p.x, e.z - p.z])) n++; } return n; }
function pkCarSmash(c, gnd) { const sp = Math.hypot(c.vx, c.vz); if (sp < 3.5) return; for (const e of PK_BREAK) { if (e.dead || Math.hypot(e.x - c.x, e.z - c.z) > e.r + 2.1 || c.y + 1.5 < e.y0 || c.y > e.top) continue; pkSmash(e, [c.vx * 1.2, c.vz * 1.2]); c.vx *= 0.9; c.vz *= 0.9; } }
function pkSmash(e, push) { if (e.dead) return; e.dead = true; const scene = (() => { let s = e.obj; while (s.parent) s = s.parent; return s; })(); if (e.obj.parent) e.obj.parent.remove(e.obj); for (const ph of PK_PHYS) ph.remove(e.obj);
  const n = Math.min(18, 8 + Math.round(e.r * 6)), sz = Math.max(0.08, Math.min(0.45, e.r * 0.32)), mat = new THREE.MeshStandardMaterial({ color: e.tone, roughness: 0.85 }), mat2 = new THREE.MeshStandardMaterial({ color: e.tone.clone().multiplyScalar(0.7), roughness: 0.9 }), px = push ? push[0] : 0, pz = push ? push[1] : 0, pl = Math.hypot(px, pz) || 1, h = e.top - e.y0, R = Math.random;
  for (let i = 0; i < n; i++) { const m = new THREE.Mesh(PK_BRK_GEO, i % 3 ? mat : mat2), s = sz * (0.5 + R() * 0.9); m.scale.set(s * (0.6 + R()), s * (0.4 + R() * 0.6), s * (0.6 + R())); m.position.set(e.x + (R() - 0.5) * e.r * 1.4, e.y0 + R() * h, e.z + (R() - 0.5) * e.r * 1.4); m.rotation.set(R() * 6, R() * 6, R() * 6); m.castShadow = true; scene.add(m);
    const a = R() * 6.283, out = 1.5 + R() * 3.5; PK_DEBRIS.push({ m, vx: Math.cos(a) * out + (px / pl) * Math.min(9, pl) * 0.6, vy: 2.5 + R() * 4.5, vz: Math.sin(a) * out + (pz / pl) * Math.min(9, pl) * 0.6, sx: (R() - 0.5) * 12, sz: (R() - 0.5) * 12, life: 3 + R() * 1.5, s0: m.scale.clone(), floor: e.y0, mats: [mat, mat2] }); }
  if (e.sfx) e.sfx("break", { vol: 0.8 }); if (e.onBreak) try { e.onBreak(e); } catch (er) { console.error(er); } }
function pkBreakTick(dt) {
  for (const e of PK_BREAK) if (e.shake > 0 && !e.dead) { e.shake = Math.max(0, e.shake - dt); const k = e.shake / 0.3; e.obj.rotation.z = e.rot.z + Math.sin(e.shake * 60) * 0.06 * k; e.obj.rotation.x = e.rot.x + Math.cos(e.shake * 50) * 0.04 * k; }
  for (let i = PK_DEBRIS.length - 1; i >= 0; i--) { const d = PK_DEBRIS[i], m = d.m; d.life -= dt; d.vy -= 22 * dt; m.position.x += d.vx * dt; m.position.y += d.vy * dt; m.position.z += d.vz * dt; m.rotation.x += d.sx * dt; m.rotation.z += d.sz * dt;
    let g = d.floor; for (const L of PK_LANDS) { try { const h = L(m.position.x, m.position.z); if (h > g - 3 && h < m.position.y + 0.5) g = Math.max(g, h); } catch (er) { /* a land that cannot answer here */ } }
    if (m.position.y < g + 0.04) { m.position.y = g + 0.04; if (d.vy < -1.5) { d.vy *= -0.32; d.vx *= 0.6; d.vz *= 0.6; d.sx *= 0.5; d.sz *= 0.5; } else { d.vy = 0; d.vx *= 0.85; d.vz *= 0.85; d.sx *= 0.8; d.sz *= 0.8; } }
    if (d.life < 0.7) m.scale.copy(d.s0).multiplyScalar(Math.max(0.001, d.life / 0.7));
    if (d.life <= 0) { if (m.parent) m.parent.remove(m); for (const q of d.mats) if (!PK_DEBRIS.some((o, j) => j !== i && o.mats.includes(q))) q.dispose(); PK_DEBRIS.splice(i, 1); } } }
