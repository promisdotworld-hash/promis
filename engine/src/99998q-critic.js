/* Front Q2, round 1 (29 Nov 2026). The picture critic's half in the engine: four small views of the built world drawn OFF the screen (each
   with a camera of its own into a target of its own: the player's camera and canvas are never touched, the blue-flash lesson of fixer 2),
   and the critic's fixes made live (take out, bring to size uniformly, stand as a plain block, face the start camera). A blueprint that
   carries bp.quality.massing stands those buildings as blocks when it is built again, so a fix outlives a reload.
   The host page asks by message: { type: "promis-critic-views", id, width } gets { type: "promis-critic-shots", id, shots };
   { type: "promis-critic-fix", id, fixes } gets { type: "promis-critic-fixed", id, applied }. */
function pkqCriticCams(api) {
  const { bp, ctl } = api, ground = (x, z) => { try { const g = api.phys && api.phys.groundAt ? api.phys.groundAt(x, z, 1e4) : 0; return isFinite(g) ? g : 0; } catch (e) { return 0; } };
  const b = ctl && ctl.body ? ctl.body : { x: (bp.spawn || {}).x || 0, y: 0, z: (bp.spawn || {}).z || 0 }, yaw = ctl && ctl.yaw != null ? ctl.yaw : (bp.spawn && bp.spawn.yaw) || 0, fx = Math.sin(yaw), fz = Math.cos(yaw);
  const views = [{ name: "start", x: b.x - fx * 6.5, y: b.y + 2.7, z: b.z - fz * 6.5, tx: b.x + fx * 30, ty: b.y + 2, tz: b.z + fz * 30, fov: 60 }];
  if (bp.interior && Array.isArray(bp.interior.rooms) && bp.interior.rooms.length) { const r = bp.interior.rooms[0], h = bp.interior.height || 4; views.push({ name: "place", x: r.x - r.w * 0.42, y: h * 0.72, z: r.z - r.d * 0.42, tx: r.x + r.w * 0.2, ty: h * 0.25, tz: r.z + r.d * 0.2, fov: 70 }); }
  else { const P = (bp.named || []).find((n) => n.kind === "settlement" || n.kind === "landmark" || n.kind === "zone") || (bp.regions || [])[0] || { x: 0, z: 0, r: 20 }, r = Math.max(14, Math.min(60, P.r || 20)), gx = P.x + r * 1.1, gz = P.z + r * 1.1;
    views.push({ name: "place", x: gx, y: ground(gx, gz) + r * 0.7 + 4, z: gz, tx: P.x, ty: ground(P.x, P.z) + 2, tz: P.z, fov: 55 });
    const s = Math.max(60, Math.min(900, bp.size || 300)); views.push({ name: "top", x: 0.01, y: s * 0.9, z: 0, tx: 0, ty: 0, tz: 0, fov: 50 }); }
  views.push({ name: "hero", x: b.x + fx * 2.6, y: b.y + 1.5, z: b.z + fz * 2.6, tx: b.x, ty: b.y + 1.1, tz: b.z, fov: 50 });
  return views;
}
/** The four views as small jpegs, drawn off the screen. */
function pkqCriticShots(api, width = 512) {
  const out = [], cam = api.camera.clone(); for (const v of pkqCriticCams(api)) { cam.position.set(v.x, v.y, v.z); if (cam.isPerspectiveCamera) { cam.fov = v.fov; cam.near = 0.1; cam.far = Math.max(cam.far || 1000, 4000); cam.updateProjectionMatrix(); } cam.up.set(0, 1, 0); cam.lookAt(v.tx, v.ty, v.tz); cam.updateMatrixWorld(true);
    api.criticShots = (api.criticShots || 0) + 1; let data = ""; try { const c = pkcGrab({ st: api.stage }, cam, width); data = c.toDataURL("image/jpeg", 0.8); } catch (e) { data = ""; } out.push({ name: v.name, data }); }
  return out;
}
/** The critic's fixes, made live. Unknown ids are passed over; the blueprint is kept in step so a second look sees the change. */
function pkqCriticApply(api, fixes) {
  const { bp, objects } = api, applied = [], box = new THREE.Box3(), size = new THREE.Vector3(), all = () => [...(bp.structures || []), ...(bp.props || []), ...(bp.landmarks || [])];
  for (const f of Array.isArray(fixes) ? fixes : []) { try {
    if (f.kind === "remove" && f.target) { const ok = typeof api.remove === "function" ? api.remove(f.target) : false; if (ok !== false) { for (const k of ["props", "landmarks"]) if (Array.isArray(bp[k])) bp[k] = bp[k].filter((q) => q.id !== f.target); applied.push(f); } }
    else if (f.kind === "resize" && f.target && f.size > 0) { const m = objects.get(f.target); if (m) { m.updateMatrixWorld(true); box.setFromObject(m); if (!box.isEmpty()) { box.getSize(size); if (size.y > 0.01) { m.scale.multiplyScalar(f.size / size.y); m.updateMatrixWorld(true); try { api.phys.remove(m); api.phys.add(m); } catch (e) {} } } const t = all().find((q) => q.id === f.target); if (t) { if (t.size != null || t.h == null) t.size = f.size; else t.h = f.size; } applied.push(f); } }
    else if (f.kind === "massing" && f.target) { if (pkqMassing(api, f.target)) { bp.quality = Object.assign({}, bp.quality || {}, { massing: [...new Set([...((bp.quality || {}).massing || []), f.target])] }); applied.push(f); } }
    else if (f.kind === "face" && f.yaw != null && isFinite(f.yaw)) { if (api.ctl) api.ctl.yaw = f.yaw; bp.spawn = Object.assign({}, bp.spawn || {}, { yaw: f.yaw }); applied.push(f); }
  } catch (e) { /* one fix that cannot be made leaves the others */ } }
  return applied;
}
/** A building stands as a plain block in its own colours (front Q's pkqBlock), in place of what was drawn. */
function pkqMassing(api, id) {
  const { objects, scene, phys, bp } = api, m = objects.get(id); if (!m) return false; if (m.userData && m.userData.massing) return true;
  const t = [...(bp.structures || []), ...(bp.props || [])].find((q) => q.id === id) || { id }, box = new THREE.Box3().setFromObject(m), size = new THREE.Vector3(); box.getSize(size);
  const blk = pkqBlock(t, Math.max(2.5, Math.max(size.x, size.z)), Math.max(2.6, size.y)); blk.position.set(m.position.x, box.isEmpty() ? m.position.y : box.min.y, m.position.z); blk.rotation.y = m.rotation.y;
  try { phys.remove(m); } catch (e) {} (m.parent || scene).add(blk); (m.parent || scene).remove(m); objects.set(id, blk); blk.updateMatrixWorld(true); try { phys.add(blk); } catch (e) {} return true;
}
/** At build: what the critic set as a plain block stays a block; and the page may ask for views and fixes by message. */
function pkqCriticOnBuild(api) {
  const ids = ((api.bp && api.bp.quality) || {}).massing; if (Array.isArray(ids)) for (const id of ids) pkqMassing(api, id);
  api.criticViews = (w) => pkqCriticShots(api, w); api.criticFix = (f) => pkqCriticApply(api, f);
  if (typeof window !== "undefined" && typeof addEventListener === "function" && !api.criticWired) { api.criticWired = true; addEventListener("message", (e) => { const d = e.data; if (!d || typeof d.type !== "string") return; const to = e.source || (typeof parent !== "undefined" ? parent : null);
      if (d.type === "promis-critic-views") { let shots = []; try { shots = pkqCriticShots(api, Math.max(160, Math.min(768, +d.width || 512))); } catch (err) {} try { to && to.postMessage({ type: "promis-critic-shots", id: d.id, shots }, "*"); } catch (err) {} }
      else if (d.type === "promis-critic-fix") { let applied = []; try { applied = pkqCriticApply(api, d.fixes); } catch (err) {} try { to && to.postMessage({ type: "promis-critic-fixed", id: d.id, applied }, "*"); } catch (err) {} } }); }
}
