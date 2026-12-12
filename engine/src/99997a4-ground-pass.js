
/* ---------- LOOK-E: nothing floats, nothing is hidden, nothing stands in the way ----------
   Live and in the renders, placed things hung in the air over a slope, a deck or a dip (a crate a hand's width up, a lamp over a gallery), sank
   into the ground until only their top showed, or stood in the middle of a path with no reason to be there. After a world is built this pass
   looks at every placed thing once:
   - it rests on what is under it (the land, a deck, a floor, a crate): a gap over 0.25 m is closed, a thing sunk to under a third of its height
     is lifted until it shows;
   - a thing that flies or hangs by its nature (birds, clouds, lanterns on a line, lamps, signs on a wall, drones, balloons, orbs, the made
     models placed in the air on purpose with their own y) is left where it is;
   - small dressing with no role (a crate, a barrel, a bench, a pot, a sack, a rock, a bush) standing on a path is taken off the path.
   Its physics follows the thing (removed and added again). Never throws. Returns what it did. */
const PKG_FLY = /\b(bird|birds|gull|crow|bat|butterfl|cloud|balloon|kite|drone|airship|zeppelin|blimp|orb|wisp|firefl|lantern string|bunting|chandelier|hanging|banner|flag|sign|lamp|light|halo|star|moon|planet|satellite|portal|crystal float|floating|sky)\w*/i;
const PKG_SPAN = /(bridge|pier|dock|deck|platform|walkway|boardwalk|jetty|quay|stair|steps|ramp|ladder|gate|arch|tower|lift|elevator|zipline|rope|swing|scaffold|wall|roof|canopy|awning)s?\b/i;
const PKG_DRESS = /\b(crate|barrel|bench|pot|sack|bag|rock|stone|boulder|bush|shrub|log|stump|basket|box|cart|bucket|pile|debris|rubble|bin|cone)s?\b/i;
function pkGroundPass(o = {}) { const out = { looked: 0, dropped: 0, lifted: 0, offPath: 0, kept: 0 };
  try { const { objects, phys, H, bp } = o; if (!objects || typeof THREE === "undefined") return out;
    const ground = (x, z, y) => { let g = -Infinity; try { if (typeof H === "function") { const h = H(x, z); if (Number.isFinite(h)) g = h; } } catch (e) {} try { if (phys && phys.groundAt) { const p = phys.groundAt(x, z, y); if (Number.isFinite(p) && p > -1e3) g = Math.max(g, p); } } catch (e) {} return g; };
    const paths = ((bp && bp.paths) || []).filter((p) => Array.isArray(p.points) && p.points.length > 1);
    const onPath = (x, z) => paths.some((p) => (typeof bpwNearPath === "function" ? bpwNearPath(p.points, x, z) : Infinity) < (p.width || 3) * 0.45);
    const items = new Map([...((bp && bp.structures) || []), ...((bp && bp.props) || [])].map((t) => [String(t.id), t]));
    const B = new THREE.Box3(), C = new THREE.Vector3(), S = new THREE.Vector3();
    for (const [id, m] of objects) { if (!m || !m.isObject3D || !m.userData || !m.userData.kind || !m.parent) continue; const u = m.userData, kind = [u.kind, u.name, u.placeholder, u.family].filter(Boolean).join(" ");
      if (u.carried /* LF11: the creature carrying the land */ || u.deck || u.span || u.actor || u.hero || u.npc || u.foe || u.kart || u.vehicle || u.water || u.placedY || u.air || u.ground === false) { out.kept++; continue; }
      if (/^(veg|lake|sea|far|life|land|path|road)/.test(String(id))) continue; out.looked++;
      const item = items.get(String(id)); if ((item && item.y != null) || PKG_FLY.test(kind) || PKG_SPAN.test(kind) || u.place === "wall" || u.place === "ceiling" || u.hang) { out.kept++; continue; } /* set at a height on purpose, flying, hanging, or spanning a gap */
      m.updateMatrixWorld(true); B.setFromObject(m); if (B.isEmpty()) continue; B.getCenter(C); B.getSize(S); if (S.y < 0.05 || S.x > 8 || S.z > 8) { out.kept++; continue; } /* a big built thing stands on its own footing (a house on a slope, a hall on a terrace): moving it whole would do more harm */
      if (paths.length && PKG_DRESS.test(kind) && !u.role && Math.max(S.x, S.z) < 3 && onPath(C.x, C.z)) { m.visible = false; try { phys && phys.remove && phys.remove(m); } catch (e) {} u.offPath = true; out.offPath++; continue; }
      const g = ground(C.x, C.z, B.min.y + 0.05); if (!Number.isFinite(g)) continue;
      let dy = 0; const gap = B.min.y - g; if (gap > 0.25 && gap < 40) dy = -(gap - 0.02); else if (B.max.y < g + S.y * 0.33 && S.y < 12) dy = g + S.y * 0.02 - B.min.y; /* hanging over its support, or sunk until barely seen */
      if (!dy) continue; try { phys && phys.remove && phys.remove(m); } catch (e) {} m.position.y += dy; m.updateMatrixWorld(true); if (!u.noSolid) try { phys && phys.add && phys.add(m); } catch (e) {} u.grounded = +dy.toFixed(2); if (dy < 0) out.dropped++; else out.lifted++; }
  } catch (e) { /* the world stands as it was placed */ }
  return out; }
try { Object.assign(globalThis, { pkGroundPass }); } catch (e) {}
