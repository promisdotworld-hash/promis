/* ---------- a road race in nature: the woods, stone and verges of Vesper Pass ----------
   A created car race used to stand in the track stage's drawn cones over bare painted ground. pkRoadNature dresses it as Vesper Pass is
   dressed, with Promis's own library models: pines and leafy trees in groves on the slopes, mossy rocks, and grass, ferns and flowers along
   the verges, all kept off the tarmac and out of the water. The stage's drawn trees are taken away where these stand. Returns a promise of
   how many were set. A themed world (candy, neon city, space, lava) keeps its own scenery. */
async function pkRoadNature(kit, scene, race, H, o = {}) {
  if (!kit || !kit.scatter || !scene || !race || !race.road) return 0;
  const theme = String(o.theme || "meadow"); if (!/meadow|mountain|jungle|beach|snow|desert/.test(theme)) return 0;
  const road = race.road, W = race.width || 12, seed = (o.seed || 7) >>> 0; let s = seed || 1; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const water = o.water || (() => null), half = (o.size || 440) / 2, path = road.path ? road.path(6) : [];
  if (!path.length) return 0; let cx = 0, cz = 0; for (const [x, z] of path) { cx += x; cz += z; } cx /= path.length; cz /= path.length;
  const off = (x, z, d) => { const q = road.near(x, z, d + 2); return !!(q && !q.far && Math.abs(q.d) < d); }, wet = (x, z, y) => { const lv = water(x, z); return lv != null && y < lv + 0.4; }, steep = (x, z, y) => Math.hypot(H(x + 2, z) - y, H(x, z + 2) - y) > 2.4;
  const snow = theme === "snow", dry = theme === "desert", tropic = theme === "beach" || theme === "jungle";
  const pine = [[], [], []], leaf = [[], []], rock = [[], []];
  for (let i = 0; i < 2600; i++) { const a = rnd() * Math.PI * 2, r = 18 + Math.sqrt(rnd()) * (half * 0.95), x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r; if (Math.abs(x) > half - 6 || Math.abs(z) > half - 6) continue;
    const y = H(x, z); if (!Number.isFinite(y) || wet(x, z, y) || steep(x, z, y) || off(x, z, W * 0.5 + 9)) continue; const grove = Math.sin(x / 37 + seed) * Math.cos(z / 41 - seed * 0.3); if (grove < -0.15 && rnd() < 0.7) continue;
    if (rnd() < 0.07) rock[(rnd() * 2) | 0].push({ x, y: y - 0.4, z, ry: rnd() * 6.28, s: 0.6 + rnd() * 1.2 });
    else if (dry) { if (rnd() < 0.25) rock[(rnd() * 2) | 0].push({ x, y: y - 0.4, z, ry: rnd() * 6.28, s: 0.8 + rnd() * 1.4 }); }
    else if (!snow && (tropic || y < 14) && rnd() < 0.35) leaf[(rnd() * 2) | 0].push({ x, y: y - 0.3, z, ry: rnd() * 6.28, s: 0.8 + rnd() * 0.6 });
    else pine[(rnd() * 3) | 0].push({ x, y: y - 0.3, z, ry: rnd() * 6.28, s: 0.75 + rnd() * 0.75 }); }
  /* Promis's own modelled nature (the asset library; the old drawn library is retired and drew cones): grass clumps, ferns, flowers, bushes */
  const kinds = dry ? ["cc0:grass-tall", "cc0:bush-flowers"] : snow ? ["cc0:grass-tall"] : ["cc0:grass-real", "cc0:grass-tall", "cc0:grass-real", "cc0:flowers", "cc0:fern", "cc0:bush-flowers"], hs = dry ? [0.5, 1.1] : snow ? [0.5] : [0.7, 0.9, 0.55, 0.6, 0.8, 1.3], spots = kinds.map(() => []);
  const samples = road.samples || path.map(([x, z]) => { const q = road.near(x, z, 4); return q; }).filter(Boolean);
  for (const q of samples) for (let k = 0; k < 6; k++) { const side = rnd() < 0.5 ? -1 : 1, d = W * 0.5 + 3.2 + rnd() * rnd() * 22, rx = q.rx ?? 0, rz = q.rz ?? 0; if (!rx && !rz) continue; const x = q.x + rx * side * d + (rnd() - 0.5) * 2, z = q.z + rz * side * d + (rnd() - 0.5) * 2, y = H(x, z); if (!Number.isFinite(y) || wet(x, z, y) || off(x, z, W * 0.5 + 2.6)) continue;
    const r = rnd(), t = Math.min(kinds.length - 1, Math.floor(r * r * kinds.length)); spots[t].push({ x, y: y - 0.05, z, ry: rnd() * 6.28, s: 0.8 + rnd() * 0.5 }); }
  const PINE = [["cc0:tree-pine", 14], ["cc0:tree-pine", 17], ["cc0:tree-pine", 11]], LEAF = [["cc0:tree-common", 11], [tropic ? "cc0:island-tree-real" : "cc0:tree-common", tropic ? 12 : 13]], ROCK = [["cc0:rocks-real", 2.6], [dry ? "cc0:rock-medium" : "cc0:boulder-real", 3.4]];
  const jobs = [...pine.map((p, i) => (p.length ? kit.scatter(PINE[i][0], p, { height: PINE[i][1], chunk: 110 }) : null)), ...leaf.map((p, i) => (p.length ? kit.scatter(LEAF[i][0], p, { height: LEAF[i][1], chunk: 110 }) : null)), ...rock.map((p, i) => (p.length ? kit.scatter(ROCK[i][0], p, { height: ROCK[i][1], chunk: 110 }) : null)), ...kinds.map((k, i) => (spots[i].length ? kit.scatter(k, spots[i], { height: hs[i], chunk: 110, shadows: false }) : null))];
  if (!snow && !dry && o.paint !== false) { try { pkRoadGround(scene, road, W, theme, seed); } catch (e) {} } /* at once, before any model comes in */
  const made = await Promise.all(jobs.map((j) => (j ? j.catch(() => null) : null))); let n = 0;
  made.forEach((m, i) => { if (!m) return; let meshes = 0; m.traverse((q) => { if (q.isMesh) { meshes++; if (i >= pine.length + leaf.length + rock.length) q.castShadow = false; } }); if (!meshes) return; m.name = "road-nature"; scene.add(m); n++; if (i >= pine.length + leaf.length && i < pine.length + leaf.length + rock.length && kit.surface) { try { kit.surface(m, { moss: 0.7 }); } catch (e) {} } });
  /* the ground round the road is grass: a mountain world's snow line or bare rock never reaches the verges of a summer road (live: a mountain
     lake race stood in white). The land's own colours are blended toward the theme's greens within ~90 m of the road, fading out beyond. */
  /* the stage's drawn trees step aside for the made woods (only once the woods are really there) */
  if (n >= 3) scene.traverse((q) => { if (q.isInstancedMesh && /^track-(pine|tree|jungletree|palm|cactus)$/.test(q.name || "")) q.visible = false; });
  return n; }

function pkRoadGround(scene, road, W, theme, seed) {
  const G = theme === "jungle" ? ["#3c6f2a", "#4d8436", "#2f5f24"] : theme === "beach" ? ["#6f9a45", "#86ad55", "#5c8a3a"] : ["#557f35", "#68943f", "#4a7330"], C = G.map((h) => new THREE.Color(h)), tmp = new THREE.Color(), V = new THREE.Vector3(), near = 40, far = 95;
  const hash = (x, z) => { const h = Math.sin(x * 12.9898 + z * 78.233 + seed) * 43758.5453; return h - Math.floor(h); }, nz = (x, z) => 0.5 + 0.25 * Math.sin(x / 9 + seed) * Math.cos(z / 11) + 0.25 * Math.sin((x + z) / 23);
  scene.traverse((q) => { if (!q.isMesh || !q.geometry || !q.geometry.attributes.color || !q.material || q.material.type === "MeshBasicMaterial" || q.userData.pkRoadPainted) return; if (!q.geometry.boundingBox) q.geometry.computeBoundingBox(); const bb = q.geometry.boundingBox, sc = q.getWorldScale(V); if ((bb.max.x - bb.min.x) * sc.x < 120 || (bb.max.z - bb.min.z) * sc.z < 120 || (bb.max.y - bb.min.y) * sc.y > 400) return; /* the land: wide, vertex-coloured, lit */
    const P = q.geometry.attributes.position, Cl = q.geometry.attributes.color; if (!P || P.count > 400000) return; q.updateMatrixWorld(true); let hit = 0;
    for (let i = 0; i < P.count; i++) { V.fromBufferAttribute(P, i).applyMatrix4(q.matrixWorld); const r = road.near(V.x, V.z, far + 4); if (!r || r.far) continue; const d = Math.abs(r.d); if (d > far) continue; const w = d < near ? 1 : 1 - (d - near) / (far - near), k = w * w * (3 - 2 * w);
      const n = nz(V.x, V.z), j = hash(V.x, V.z); tmp.copy(C[0]).lerp(n > 0.5 ? C[1] : C[2], Math.abs(n - 0.5) * 1.6).multiplyScalar(0.92 + j * 0.16); const r0 = Cl.getX(i), g0 = Cl.getY(i), b0 = Cl.getZ(i); Cl.setXYZ(i, r0 + (tmp.r - r0) * k, g0 + (tmp.g - g0) * k, b0 + (tmp.b - b0) * k); hit++; }
    if (hit) { Cl.needsUpdate = true; q.userData.pkRoadPainted = true; } }); }
