
/* ---------- LF9: the world below a walking creature ----------
   A world on the back of a creature that walks ("a noodle cart on the back of a giant walking turtle ... through an endless forest") is
   carried high over the land below, and the land below goes by. The world script says so (script.walking: { dir, speed }); this draws
   the forest floor's trees and rocks round and under the creature as instanced meshes (one draw each) and moves them back along the
   heading every frame, wrapping them round so the forest never ends. Nothing moves on the back itself: the player's ground is still.
   Before: the turtle lay in a sea like an island, and nothing said it walked. Original content only. */

/** Where a thing of the world below is after t seconds: moved back along the heading, wrapped inside the square of half-size R. Pure. */
function pkWalkDrift(x, z, dir, speed, t, R) {
  const ux = Math.cos(dir), uz = Math.sin(dir), d = (speed || 1.4) * t;
  let px = x - ux * d, pz = z - uz * d; const span = 2 * R;
  px = ((((px + R) % span) + span) % span) - R; pz = ((((pz + R) % span) + span) % span) - R;
  return { x: px, z: pz };
}

/** The scenery below a walking creature. o: { script, scene, H (height at x,z), bp, count }. Returns { group, step(dt), stats } or null. */
function pkWalkingWorld(o = {}) {
  const s = o.script, wk = s && s.walking; if (!wk || typeof THREE === "undefined" || !o.scene) return null;
  const size = +s.size || 420, R = size * 0.5, keep = (s.masses || []).map((m) => ({ x: +m.x || 0, z: +m.z || 0, r: (+m.r || Math.max(+m.rx || 0, +m.rz || 0) || 20) + 6 }));
  const under = (x, z) => keep.some((k) => Math.hypot(x - k.x, z - k.z) < k.r);
  let seed = ((s.seed || 9) ^ 0x7a1c) >>> 0 || 9; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const P = (o.bp && o.bp.palette) || {}, leaf = new THREE.Color(P.foliage || P.grass || "#3f7a3a"), bark = new THREE.Color(P.wood || "#6b4a2f"), stone = new THREE.Color(P.rock || "#8a8580");
  const nT = Math.max(40, Math.min(420, o.count || 260)), nR = Math.round(nT * 0.35);
  const trunkG = new THREE.CylinderGeometry(0.35, 0.55, 1, 6).translate(0, 0.5, 0), crownG = new THREE.ConeGeometry(1, 1, 7).translate(0, 0.5, 0), rockG = new THREE.DodecahedronGeometry(1, 0);
  const trunk = new THREE.InstancedMesh(trunkG, new THREE.MeshStandardMaterial({ color: bark, roughness: 1 }), nT), crown = new THREE.InstancedMesh(crownG, new THREE.MeshStandardMaterial({ color: leaf, roughness: 0.9 }), nT), rock = new THREE.InstancedMesh(rockG, new THREE.MeshStandardMaterial({ color: stone, roughness: 1, flatShading: true }), nR);
  for (const m of [trunk, crown, rock]) { m.userData.noSolid = true; m.userData.walking = true; m.frustumCulled = false; m.castShadow = false; }
  const items = [], H = typeof o.H === "function" ? o.H : () => 0;
  const place = (kind) => { for (let tries = 0; tries < 40; tries++) { const x = (rnd() * 2 - 1) * R, z = (rnd() * 2 - 1) * R; if (!under(x, z)) return { kind, x, z, s: kind === "tree" ? 4 + rnd() * 7 : 0.8 + rnd() * 2.2, yaw: rnd() * 6.28, tint: 0.85 + rnd() * 0.3 }; } return null; };
  for (let i = 0; i < nT; i++) { const it = place("tree"); if (it) items.push(it); }
  for (let i = 0; i < nR; i++) { const it = place("rock"); if (it) items.push(it); }
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color();
  const g = new THREE.Group(); g.name = "walking-below"; g.userData.noSolid = true; g.add(trunk, crown, rock); o.scene.add(g);
  let t = 0; const W = { group: g, t: 0, items, dir: +wk.dir || 0, speed: +wk.speed || 1.4 };
  const draw = () => { let ti = 0, ri = 0;
    for (const it of items) { const p = pkWalkDrift(it.x, it.z, W.dir, W.speed, t, R);
      if (under(p.x, p.z)) { /* under the creature: hidden in its shadow, never through its body */ if (it.kind === "tree") { M.makeScale(0, 0, 0); trunk.setMatrixAt(ti, M); crown.setMatrixAt(ti++, M); } else { M.makeScale(0, 0, 0); rock.setMatrixAt(ri++, M); } continue; }
      const y = H(p.x, p.z) || 0; E.set(0, it.yaw, 0); Q.setFromEuler(E);
      if (it.kind === "tree") { const h = it.s; S.set(h * 0.12, h * 0.35, h * 0.12); M.compose(V.set(p.x, y - 0.2, p.z), Q, S); trunk.setMatrixAt(ti, M); S.set(h * 0.32, h * 0.8, h * 0.32); M.compose(V.set(p.x, y + h * 0.28, p.z), Q, S); crown.setMatrixAt(ti, M); C.copy(leaf).multiplyScalar(it.tint); crown.setColorAt(ti, C); ti++; }
      else { S.set(it.s, it.s * 0.6, it.s * 0.8); M.compose(V.set(p.x, y + it.s * 0.15, p.z), Q, S); rock.setMatrixAt(ri++, M); } }
    trunk.count = ti; crown.count = ti; rock.count = ri; trunk.instanceMatrix.needsUpdate = true; crown.instanceMatrix.needsUpdate = true; if (crown.instanceColor) crown.instanceColor.needsUpdate = true; rock.instanceMatrix.needsUpdate = true; };
  draw();
  let acc = 0; W.step = (dt) => { t += Math.max(0, dt || 0); W.t = t; acc += dt || 0; if (acc >= 1 / 30) { acc = 0; draw(); } };
  W.stats = { trees: items.filter((i) => i.kind === "tree").length, rocks: items.filter((i) => i.kind === "rock").length, draws: 3 };
  return W;
}
/* LF11: the creature itself carries the land. Live, the world's own made turtle (a whole turtle with a garden on its shell) stood as a small statue
   on the grass beside the player, so the player seemed to stand next to a turtle, not on one. Once that model is there it is made the body
   under the land: scaled so its length is the shell's length and a head beyond, turned to the way it walks, and lowered so its back sits just
   under the walkable ground. Its head, legs and the sides of its shell show past the edges of the land, and from above it reads as one animal
   carrying the grove. It is not solid (the land is the floor). Pure numbers in pkCarryFit, so a test reads them without three.js. */
const PK_CARRY_WORDS = /turtle|tortoise|whale|dragon|beast|crab|serpent|snail|beetle|manta|fish|bird|elephant|ox|giant\b/i;
function pkCarryFit(script, box, topY, floorY) { const m0 = (script && script.masses || [])[0]; if (!m0 || !box) return null;
  /* LF11b: the body is as long as the shell and a head beyond it, and as tall as the height of the back over the forest floor: its back sits just
     under the walkable ground and its feet stand on the floor below. A model as tall as it is long (a turtle is) is flattened to that height, so
     it never sinks through the floor (before, a turtle scaled only by length went some sixty metres through the forest). */
  const L = Math.max(+m0.rx || 0, +m0.rz || 0, +m0.r || 0) || 60, len = Math.max(1e-3, box.len), ext = Math.max(L, ...(script.masses || []).map((q) => Math.hypot(+q.x || 0, +q.z || 0) + Math.max(+q.r || 0, +q.rx || 0, +q.rz || 0))), wid = Math.max(1e-3, box.wid || len * 0.6), kxz = Math.max((L * 2.25) / len, (ext * 1.12) / (wid / 2)) /* the shell's rim stands out past the land's edge all round, so the body shows round the cliffs, head and tail beyond */, dir = script.walking ? +script.walking.dir || 0 : 0;
  const tall = Math.max(1e-3, (box.top || 0) - (box.bottom || 0)), gap = isFinite(floorY) && topY - floorY > 2 ? topY - floorY : 22, ky = Math.min(kxz, (gap + 0.6) / tall);
  const y = topY - 0.4 - (box.top || 0) * ky;
  return { x: +m0.x || 0, z: +m0.z || 0, scale: +kxz.toFixed(4), scaleY: +ky.toFixed(4), yaw: +(Math.PI / 2 - dir).toFixed(4), y: +y.toFixed(3), feet: +(y + (box.bottom || 0) * ky).toFixed(3), back: +(y + (box.top || 0) * ky).toFixed(3) }; }
/** Makes the made creature model the body under a walking world's land. o: { script, objects, phys, H, bp }. Returns true when it carried. */
function pkCarryCreature(o = {}) { const s = o.script, bp = o.bp || {}; if (!s || !(s.walking || s.name === "back") || !o.objects || typeof THREE === "undefined") return false;
  const m = o.objects.get("signature"); if (!m || !m.userData || !m.userData.made || m.userData.carried) return false;
  const sig = (bp.props || []).find((q) => q.id === "signature"), words = `${(sig && sig.asset && sig.asset.prompt) || ""} ${(sig && sig.asset && sig.asset.ref) || ""} ${(sig && sig.family) || ""}`; if (!PK_CARRY_WORDS.test(words)) return false;
  try { m.rotation.set(0, 0, 0); m.scale.setScalar(m.scale.x || 1); m.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(m), sz = new THREE.Vector3(); b.getSize(sz); const s0 = m.scale.x || 1;
    const box = { len: Math.max(sz.x, sz.z) / s0, wid: Math.min(sz.x, sz.z) / s0, top: (b.max.y - m.position.y) / s0, bottom: (b.min.y - m.position.y) / s0 }, m0 = s.masses[0], topY = (typeof o.H === "function" ? o.H(+m0.x || 0, +m0.z || 0) : 0) || 0, R0 = Math.max(+m0.rx || 0, +m0.rz || 0, +m0.r || 0) || 60, floorY = typeof o.H === "function" ? Math.min(...[0, 1.5708, 3.1416, 4.7124].map((a) => o.H((+m0.x || 0) + Math.cos(a) * (R0 * 1.6 + 30), (+m0.z || 0) + Math.sin(a) * (R0 * 1.6 + 30)))) : topY - 22, fit = pkCarryFit(s, box, topY, floorY); if (!fit) return false;
    if (o.phys && o.phys.remove) try { o.phys.remove(m); } catch (e) {} m.scale.set(fit.scale, fit.scaleY, fit.scale); m.rotation.y = sz.x >= sz.z ? fit.yaw - Math.PI / 2 : fit.yaw; m.position.set(fit.x, fit.y, fit.z); m.traverse((q) => { q.userData.noSolid = true; }); m.userData.carried = true; m.userData.noSolid = true; m.updateMatrixWorld(true); return true; } catch (e) { return false; } }
try { globalThis.pkWalkingWorld = pkWalkingWorld; globalThis.pkWalkDrift = pkWalkDrift; globalThis.pkCarryFit = pkCarryFit; globalThis.pkCarryCreature = pkCarryCreature; } catch (e) {}
