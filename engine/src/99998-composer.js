
/* ---------- World Composer: things a creator places into any kit game without touching its code ----------
   A project may carry promis-scene.js, which sets globalThis.PROMIS_SCENE = { version: 1, items: [...] }. Each item is
   { id, name, ref, x, z, y?, yaw, height, scale, tint?, solid } with ref a game's own model ("assets/3d/<id>.glb") or a library one.
   Once the game has a stage, a ground and physics, every item is loaded, stood on the ground, made solid and kept by its id, so
   it stays editable. The Lab talks to it through postMessage ({ type: "promis-compose", id, op, ... }, answered with
   "promis-composed"): list, add, update, remove, pick (the next click in the world names what is under it), qa (checks every
   placed thing in the running game) and shot (a picture framed on one thing). */
const PK_STAGES = [];
function pkStageSeen(s) { PK_STAGES.push(s); pkcBoot(); return s; }
const PKC = { items: new Map(), booted: false, ready: false, version: 0 };
function pkcEnv() {
  const st = PK_STAGES[PK_STAGES.length - 1], ph = PK_PHYS[0] || null, land = PK_LANDS[PK_LANDS.length - 1] || null;
  if (!st) return null;
  return { st, ph, H: (x, z) => (land ? land(x, z) : ph ? ph.groundAt(x, z, 1e4) : 0), player: globalThis.__pkPlayer || null };
}
const pkcNum = (v, d, lo, hi) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
function pkcClean(it) {
  const id = String(it && it.id || "").replace(/[^a-z0-9-]/gi, "").slice(0, 48); if (!id || typeof it.ref !== "string") return null;
  return { id, name: String(it.name || id).slice(0, 80), ref: it.ref.slice(0, 300), x: pkcNum(it.x, 0, -5000, 5000), z: pkcNum(it.z, 0, -5000, 5000), y: typeof it.y === "number" ? pkcNum(it.y, 0, -500, 2000) : null,
    yaw: pkcNum(it.yaw, 0, -100, 100), height: pkcNum(it.height, 1.8, 0.05, 400), scale: pkcNum(it.scale, 1, 0.05, 50), tint: typeof it.tint === "string" && /^#[0-9a-f]{6}$/i.test(it.tint) ? it.tint : null, solid: it.solid !== false, behaviors: Array.isArray(it.behaviors) ? it.behaviors.filter((b) => b && PKC_BEHAVIORS[b.kind]).slice(0, 4).map((b) => ({ kind: b.kind, count: pkcNum(b.count, 4, 1, 12) })) : [] };
}
function pkcPose(rec, E) {
  const s = rec.spec, o = rec.obj; o.scale.setScalar(s.scale); o.rotation.set(0, s.yaw, 0);
  o.position.set(s.x, s.y != null ? s.y : E.H(s.x, s.z), s.z); o.updateMatrixWorld(true);
  if (E.ph) { E.ph.remove(o); if (s.solid) E.ph.add(o); }
}
function pkcTint(o, hex) {
  const c = new THREE.Color(hex);
  o.traverse((m) => { if (!m.isMesh || !m.material) return; const mats = Array.isArray(m.material) ? m.material : [m.material];
    const out = mats.map((x) => { const y = x.userData.pkcBase ? x : x.clone(); if (!y.userData.pkcBase) y.userData.pkcBase = y.color ? y.color.clone() : null; if (y.color && y.userData.pkcBase) y.color.copy(y.userData.pkcBase).lerp(c, 0.55); return y; });
    m.material = Array.isArray(m.material) ? out : out[0]; });
}
async function pkcPlace(spec) {
  const E = pkcEnv(); if (!E) throw new Error("the game has no world yet");
  const old = PKC.items.get(spec.id); if (old) pkcDrop(spec.id);
  const obj = await kit.model(spec.ref, { height: spec.height }); let meshes = 0; obj.traverse((m) => { if (m.isMesh) meshes++; });
  obj.name = spec.name; obj.userData.pkc = spec.id; if (spec.tint) pkcTint(obj, spec.tint);
  const rec = { spec, obj, meshes }; PKC.items.set(spec.id, rec); E.st.scene.add(obj); pkcPose(rec, E); PKC.version++;
  const B = PKC.build; if (B) { B.event("IMPORT_MODEL", spec.id, { ref: spec.ref, meshes }); B.event("PLACE_STRUCTURE", spec.id, { name: spec.name, at: [spec.x, obj.position.y, spec.z] }); if (!PKC.quiet) await B.reveal(obj, 1.1); }
  pkcBehave(rec, E); return rec;
}
function pkcDrop(id) { const rec = PKC.items.get(id), E = pkcEnv(); if (!rec) return false; if (rec.behave) rec.behave.stop(); if (E && E.ph) E.ph.remove(rec.obj); rec.obj.parent && rec.obj.parent.remove(rec.obj); PKC.items.delete(id); PKC.version++; return true; }
async function pkcUpdate(id, patch) {
  const rec = PKC.items.get(id); if (!rec) throw new Error(`nothing placed is called ${id}`);
  const next = pkcClean({ ...rec.spec, ...patch, id }); if (!next) throw new Error("that change is not valid");
  if (next.ref !== rec.spec.ref || next.height !== rec.spec.height) return pkcPlace(next);
  if (next.tint !== rec.spec.tint && next.tint) pkcTint(rec.obj, next.tint);
  const was = JSON.stringify(rec.spec.behaviors || []); rec.spec = next; pkcPose(rec, pkcEnv()); PKC.version++; if (rec.behave) rec.behave.follow(); if (JSON.stringify(next.behaviors || []) !== was) { if (rec.behave) rec.behave.stop(); rec.behave = null; pkcBehave(rec, pkcEnv()); } return rec;
}
const pkcView = (rec) => { const b = new THREE.Box3().setFromObject(rec.obj), sz = b.getSize(new THREE.Vector3()); return { ...rec.spec, loaded: rec.meshes > 0, size: [sz.x, sz.y, sz.z].map((v) => +v.toFixed(2)), base: +b.min.y.toFixed(2), play: rec.behave ? { kind: rec.behave.kind, ...rec.behave.state, dummies: rec.behave.dummies.length } : null }; };

/* What is under a point of the screen: a placed thing (its id), a thing the world's plan placed (its plan id and kind), or a point on the land. */
function pkcHitAt(cx, cy) { const E = pkcEnv(); if (!E) return null; const el = E.st.renderer.domElement, ray = new THREE.Raycaster(), v = new THREE.Vector2(), r = el.getBoundingClientRect();
  v.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1); ray.setFromCamera(v, E.st.camera);
  const hits = ray.intersectObjects(E.st.scene.children, true).filter((h) => h.object.isMesh && h.object.visible && !(h.object.material && h.object.material.transparent && h.object.material.opacity < 0.2));
  for (const h of hits) { let o = h.object; while (o && !(o.userData && o.userData.pkc)) o = o.parent; if (o) return { kind: "object", id: o.userData.pkc, point: h.point.toArray().map((q) => +q.toFixed(2)) }; }
  for (const h of hits) { let o = h.object; while (o && !(o.userData && o.userData.bp)) o = o.parent; if (o) { const bp = globalThis.__bp && globalThis.__bp.bp, t = bp && [...bp.structures, ...bp.props].find((q) => q.id === o.userData.bp); return { kind: "point", name: t ? `${t.kind} ${t.id}` : String(o.userData.bp), plan: o.userData.bp, point: [o.position.x, o.position.y, o.position.z].map((q) => +q.toFixed(2)) }; } }
  const h = hits[0]; return h ? { kind: "point", name: h.object.name || (h.object.parent && h.object.parent.name) || "", point: h.point.toArray().map((q) => +q.toFixed(2)) } : null; }
/* The selected thing wears a thin outline box, so the creator sees what a change will touch. */
let PKSEL = null;
function pkcMark(hit) { const E = pkcEnv(); if (PKSEL) { PKSEL.removeFromParent(); PKSEL.geometry.dispose(); PKSEL = null; } if (!E || !hit) return; let o = null;
  if (hit.kind === "object") o = PKC.items.get(hit.id) && PKC.items.get(hit.id).obj; else if (hit.plan) E.st.scene.traverse((q) => { if (!o && q.userData && q.userData.bp === hit.plan) o = q; }); if (!o) return;
  PKSEL = new THREE.BoxHelper(o, 0xf2efe6); PKSEL.material.transparent = true; PKSEL.material.opacity = 0.85; PKSEL.material.depthTest = false; PKSEL.renderOrder = 999; E.st.scene.add(PKSEL); }

/* What a creator points at: the next click in the world. A placed thing answers with its id; anything else with the point and its name. */
function pkcPick(timeoutMs = 60000) {
  const E = pkcEnv(); if (!E) return Promise.reject(new Error("the game has no world yet"));
  const el = E.st.renderer.domElement, ray = new THREE.Raycaster(), v = new THREE.Vector2();
  return new Promise((res, rej) => {
    const t = setTimeout(() => { el.removeEventListener("pointerdown", on, true); rej(new Error("nothing was picked")); }, timeoutMs);
    const on = (e) => { e.preventDefault(); e.stopPropagation(); el.removeEventListener("pointerdown", on, true); clearTimeout(t); el.style.cursor = "";
      const hit = pkcHitAt(e.clientX, e.clientY); if (hit) return res(hit); rej(new Error("the click hit nothing")); };
    el.style.cursor = "crosshair"; el.addEventListener("pointerdown", on, true);
  });
}

/* Checks every placed thing in the running game: it loaded, it has the size it was asked for, it stands on the ground, it does not
   bury the player's start, a body walking straight at it is stopped by it (the physics the controller uses), and, when the player can
   be driven, the real player walks into it and stops. Nothing here is guessed from data: it is measured in the world. */
async function pkcQa(ids) {
  const E = pkcEnv(); if (!E) throw new Error("the game has no world yet");
  const out = [], P = E.player, frames = (n) => new Promise((r) => { let k = 0; const t0 = performance.now(), f = () => (++k >= Math.min(n, 8) && performance.now() - t0 >= n * 16 ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }); /* n frames at 60 fps, measured by the clock, at least 8 real frames */
  for (const [id, rec] of PKC.items) {
    if (ids && ids.length && !ids.includes(id)) continue;
    const s = rec.spec, b = new THREE.Box3().setFromObject(rec.obj), sz = b.getSize(new THREE.Vector3()), g = E.H(s.x, s.z), checks = [];
    const add = (name, ok, detail) => checks.push({ name, ok, detail });
    add("loaded", rec.meshes > 0, rec.meshes > 0 ? `${rec.meshes} meshes` : "the model did not load (a stand-in is shown)");
    const want = s.height * s.scale, got = Math.max(sz.x, sz.y, sz.z), ratio = got / want; add("size", ratio > 0.45 && ratio < 2.2, `asked ${want.toFixed(2)} m, stands ${sz.y.toFixed(2)} m tall, ${got.toFixed(2)} m on its longest side`);
    if (s.y == null) add("grounded", Math.abs(b.min.y - g) < 0.6, `base ${b.min.y.toFixed(2)} m, ground ${g.toFixed(2)} m`);
    if (P && P.body) { const d = Math.hypot(P.body.x - s.x, P.body.z - s.z) - Math.max(sz.x, sz.z) / 2; add("clear of the player", d > 0.3, `${d.toFixed(2)} m from the player`); }
    if (s.solid && E.ph && rec.meshes > 0) {
      /* walkers on the physics the player moves by (physics.move), coming straight at it from four sides. A walker that cannot even set
         off (something else is in the way) proves nothing and is not counted; of those that came close, most must be held off (a building may have a door) */
      const half = Math.min(sz.x, sz.z) / 2, reach = Math.max(sz.x, sz.z) / 2 + 3; let came = 0, held = 0; const near = [], open = [];
      for (const [ux, uz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const wb = E.ph.body(s.x + ux * reach, E.H(s.x + ux * reach, s.z + uz * reach) + 0.1, s.z + uz * reach, 0.35, 1.8); let closest = Infinity;
        for (let i = 0; i < 150; i++) { const dx = s.x - wb.x, dz = s.z - wb.z, L = Math.hypot(dx, dz) || 1; E.ph.move(wb, 1 / 30, (dx / L) * 5, (dz / L) * 5); closest = Math.min(closest, Math.hypot(wb.x - s.x, wb.z - s.z)); }
        near.push(+closest.toFixed(2)); if (reach - closest < 1.5) continue; came++; open.push([ux, uz]); if (closest > half * 0.6) held++; }
      add("blocks a walker", came > 0 && held >= Math.max(1, came - 1), came ? `walkers from four sides got to ${near.join(", ")} m from its centre (half width ${half.toFixed(2)} m): ${came} came close, ${held} were held off` : `no walker could reach it from any side (${near.join(", ")} m): it stands in a closed spot`);
      if (P && P.body && typeof P.place === "function") {
        const [ux, uz] = open[0] || [0, 1], keep = { x: P.body.x, y: P.body.y, z: P.body.z, yaw: P.yaw }, mode = PKCAM.mode, sx = s.x + ux * (Math.max(sz.x, sz.z) / 2 + 3.5), sz2 = s.z + uz * (Math.max(sz.x, sz.z) / 2 + 3.5); PKCAM.mode = "play"; /* the player moves only in play, and sets off from a side a walker could come from */
        P.place(sx, E.H(sx, sz2) + 0.3, sz2, Math.atan2(s.x - sx, s.z - sz2)); await frames(20);
        dispatchEvent(new KeyboardEvent("keydown", { code: "KeyW", key: "w" })); await frames(100); dispatchEvent(new KeyboardEvent("keyup", { code: "KeyW", key: "w" })); await frames(5);
        const moved = Math.hypot(P.body.x - sx, P.body.z - sz2), left = Math.hypot(P.body.x - s.x, P.body.z - s.z);
        add("player walks into it", moved > 0.8 && left > half * 0.5, moved > 0.8 ? `the player walked ${moved.toFixed(2)} m and stopped ${left.toFixed(2)} m from its centre` : "the player could not be driven here (a menu or a cutscene may hold it)");
        P.place(keep.x, keep.y, keep.z, keep.yaw); PKCAM.mode = mode;
      }
    }
    if (rec.behave && rec.behave.kind === "training" && P && P.body && typeof P.place === "function") {
      await rec.behave.ready; const tb = rec.behave, d = tb.dummies[tb.state.lit] || tb.dummies[0];
      if (!d) add("training responds to strikes", false, "no dummies stood up"); else {
        const keep = { x: P.body.x, y: P.body.y, z: P.body.z, yaw: P.yaw }, mode = PKCAM.mode, dx = d.pivot.position.x, dz = d.pivot.position.z, a = Math.atan2(s.x - dx, s.z - dz), px = dx + Math.sin(a) * 1.3, pz = dz + Math.cos(a) * 1.3, before = { ...tb.state };
        PKCAM.mode = "play"; P.place(px, E.H(px, pz) + 0.2, pz, a + Math.PI); await frames(10); dispatchEvent(new KeyboardEvent("keydown", { code: "KeyF", key: "f" })); dispatchEvent(new KeyboardEvent("keyup", { code: "KeyF", key: "f" })); await frames(20);
        add("training responds to strikes", tb.state.hits > before.hits && tb.state.score > before.score, `a strike from 1.3 m: hits ${before.hits} to ${tb.state.hits}, score ${before.score} to ${tb.state.score}, ${tb.dummies.length} dummies, target moved ${before.lit === tb.state.lit ? "no" : "yes"}`);
        P.place(keep.x, keep.y, keep.z, keep.yaw); PKCAM.mode = mode; }
    }
    out.push({ id, name: s.name, ok: checks.every((c) => c.ok), checks });
  }
  return { ok: out.every((r) => r.ok), items: out, at: new Date().toISOString() };
}

/* A picture of the world for the page (a thumbnail, a before and an after) is drawn OFF the screen and read back from there. It used to be drawn
   straight onto the player's canvas without the stage's own picture (no grade, no bloom, another camera for a shot): every picture the page asked
   for showed on the screen for one frame, a flash of plain sky in the middle of play each time a model was finished. The screen is never touched now. */
const PKC_GAMMA = (() => { const t = new Uint8ClampedArray(256); for (let i = 0; i < 256; i++) t[i] = Math.round(255 * Math.pow(i / 255, 1 / 2.2)); return t; })();
function pkcGrab(E, cam, width = 360) { const R = E.st.renderer, src = R.domElement, w = Math.max(16, Math.round(width)), hh = Math.max(9, Math.round((w * src.height) / Math.max(1, src.width))), cv = document.createElement("canvas"); cv.width = w; cv.height = hh;
  const was = R.getRenderTarget ? R.getRenderTarget() : null, rt = new THREE.WebGLRenderTarget(w, hh, { depthBuffer: true }); PKC.grabs = (PKC.grabs || 0) + 1;
  try { R.setRenderTarget(rt); R.render(E.st.scene, cam); const px = new Uint8Array(w * hh * 4); R.readRenderTargetPixels(rt, 0, 0, w, hh, px); const x = cv.getContext("2d"), im = x && x.createImageData ? x.createImageData(w, hh) : null;
    if (im) { const o = im.data; for (let y = 0; y < hh; y++) { const a = (hh - 1 - y) * w * 4, b = y * w * 4; for (let i = 0; i < w * 4; i += 4) { o[b + i] = PKC_GAMMA[px[a + i]]; o[b + i + 1] = PKC_GAMMA[px[a + i + 1]]; o[b + i + 2] = PKC_GAMMA[px[a + i + 2]]; o[b + i + 3] = 255; } } x.putImageData(im, 0, 0); } }
  catch (e) { /* a picture that cannot be read is an empty one, never a frame on the player's screen */ } finally { R.setRenderTarget(was); rt.dispose(); }
  return cv; }

/* A picture framed on one placed thing, rendered now and read at once (no preserved buffer needed). */
function pkcShot(id, width = 640) {
  const E = pkcEnv(), rec = PKC.items.get(id); if (!E || !rec) throw new Error("nothing to photograph");
  const cam = E.st.camera, keep = { p: cam.position.clone(), q: cam.quaternion.clone() }, b = new THREE.Box3().setFromObject(rec.obj), c = b.getCenter(new THREE.Vector3()), r = Math.max(2, b.getSize(new THREE.Vector3()).length());
  cam.position.set(c.x + r * 0.9, c.y + r * 0.5, c.z + r * 0.9); cam.lookAt(c); cam.updateMatrixWorld(true);
  const cv = pkcGrab(E, cam, width);
  cam.position.copy(keep.p); cam.quaternion.copy(keep.q); cam.updateMatrixWorld(true); return cv.toDataURL("image/jpeg", 0.82);
}

async function pkcLoadScene(sc) {
  const items = (sc && Array.isArray(sc.items) ? sc.items : []).map(pkcClean).filter(Boolean);
  for (const id of [...PKC.items.keys()]) if (!items.some((i) => i.id === id)) pkcDrop(id);
  for (const it of items) { const rec = PKC.items.get(it.id); try { if (rec && rec.spec.ref === it.ref && rec.spec.height === it.height) await pkcUpdate(it.id, it); else await pkcPlace(it); } catch (e) { console.warn("[composer]", it.id, e && e.message); } }
}
function pkcBoot() {
  if (PKC.booted) return; PKC.booted = true; const t0 = Date.now();
  const wait = () => { const E = pkcEnv(); if (E && (PK_LANDS.length || E.ph) && !PKC.hold) { PKC.ready = true; PKC.build = PKC.build || pkConstruction(E.st, { look: (globalThis.PROMIS_SCENE && globalThis.PROMIS_SCENE.look) || "default" }); PKC.loading = true; pkcLoadScene(globalThis.PROMIS_SCENE).then(() => { PKC.loading = false; try { parent.postMessage({ type: "promis-composer-ready", items: PKC.items.size }, "*"); } catch (e) {} }); return; } if (Date.now() - t0 < 300000) setTimeout(wait, 300); };
  setTimeout(wait, 300);
}
addEventListener("message", async (e) => {
  const d = e.data; if (!d || d.type !== "promis-compose") return;
  const reply = (ok, result, error) => { try { (e.source || parent).postMessage({ type: "promis-composed", id: d.id, ok, result, error }, "*"); } catch (x) {} };
  try {
    if (!PKC.ready && d.op !== "status") throw new Error("the world is still loading");
    if (d.op === "status") return reply(true, { ready: PKC.ready, items: PKC.items.size });
    if (d.op === "list") return reply(true, [...PKC.items.values()].map(pkcView));
    if (d.op === "select") { const rec = PKC.items.get(String(d.id)); if (!rec) throw new Error("nothing is called " + d.id); const h = { kind: "object", id: String(d.id) }; pkcMark(h); return reply(true, h); }
    if (d.op === "hit") { const h = pkcHitAt(d.x, d.y); pkcMark(h); return h ? reply(true, h) : reply(false, null, "nothing there"); } /* what is under a point of the screen (a drop from the Asset HUD) */
    if (d.op === "scene") { await pkcLoadScene(d.scene); return reply(true, [...PKC.items.values()].map(pkcView)); }
    if (d.op === "add") { const s = pkcClean(d.item); if (!s) throw new Error("that item is not valid"); return reply(true, pkcView(await pkcPlace(s))); }
    if (d.op === "update") return reply(true, pkcView(await pkcUpdate(String(d.item && d.item.id), d.item || {})));
    if (d.op === "remove") return reply(true, pkcDrop(String(d.item && d.item.id)));
    if (d.op === "pick") return reply(true, await pkcPick(d.timeoutMs));
    if (d.op === "qa") return reply(true, await pkcQa(d.ids));
    if (d.op === "shot") return reply(true, pkcShot(String(d.item && d.item.id), d.width));
    if (d.op === "snap") { const E = pkcEnv(); if (!E) throw new Error("no world"); const cv = pkcGrab(E, E.st.camera, d.width || 360); return reply(true, cv.toDataURL("image/jpeg", 0.78)); } /* the view as it is now: a before and an after for the history */
    throw new Error(`unknown op ${d.op}`);
  } catch (x) { reply(false, null, (x && x.message) || String(x)); }
});
globalThis.__promisComposer = { list: () => [...PKC.items.values()].map(pkcView), place: (it) => pkcPlace(pkcClean(it)), update: pkcUpdate, remove: pkcDrop, qa: pkcQa, pick: pkcPick, shot: pkcShot, scene: pkcLoadScene, get ready() { return PKC.ready; } };

/* ---------- Live construction: the world builds itself in front of the creator ----------
   Every visible step is a real change to the scene: land added, water filled, a batch of real tree instances revealed, a model
   loaded and placed. Each one is announced as a typed event ({ type: "promis-construct", seq, event, id, data, t }) to the host
   page and kept in order for replay and checks. The motion of a reveal depends on the look of the game (natural growth for anime
   and toon, a quiet rise for realistic, a drop and bounce for cartoon, a materialize for sci-fi), never one glowing effect for all. */
const PK_CONSTRUCT_STYLES = { anime: "grow", toon: "drop", cartoon: "drop", realistic: "rise", "stylized realistic": "rise", scifi: "materialize", futuristic: "materialize", lowpoly: "drop", default: "grow" };
const pkEase = (t) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3), pkBack = (t) => { t = Math.min(1, Math.max(0, t)); const c = 1.6; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
/* the building camera stays calm: it only turns to what is large (the land, the water, the mountains, a hall, a tower, the landmark), at most every few seconds, never to each lantern and bush */
function pkBigEvent(type, d) { if (/TERRAIN|WATER|LANDMARK|SKYLINE|SPAWN_PLAYER|CONSTRUCTION_DONE/.test(type)) return true; if (type === "PLACE_PROP" && d.kind === "signature") return true; if (type === "PLACE_STRUCTURE") return (+d.size || 0) >= 11 || /hall|tower|castle|temple|landmark|signature|lighthouse|keep/.test(String(d.kind || "")); return false; }
function pkConstruction(stage, o = {}) {
  const events = [], anims = [], dts = []; let seq = 0, live = true, focus = null, lastFocus = -1e9, t0 = performance.now(); const style = PK_CONSTRUCT_STYLES[o.look] || PK_CONSTRUCT_STYLES.default;
  let last = performance.now(); stage.loop((dt) => { const now = performance.now(), raw = (now - last) / 1000, real = Math.min(0.25, raw); last = now; if (live) { dts.push(raw); if (dts.length > 4000) dts.splice(0, 2000); } for (let i = anims.length - 1; i >= 0; i--) { const a = anims[i]; a.t += real; /* wall clock: a slow frame does not slow the building down */ const k = a.t / a.dur; a.step(Math.min(1, k)); if (k >= 1) { anims.splice(i, 1); a.done(); } } });
  const anim = (dur, step) => new Promise((done) => anims.push({ t: 0, dur, step, done }));
  const api = {
    style, events, get live() { return live; }, get focus() { return focus; },
    event(type, id, data = {}) { const ev = { type: "promis-construct", seq: ++seq, event: type, id: String(id), data, t: +((performance.now() - t0) / 1000).toFixed(2) }; events.push(ev); if (data && Array.isArray(data.at) && pkBigEvent(type, data) && performance.now() - lastFocus > 6000) { lastFocus = performance.now(); const a = data.at; const f3 = a.length >= 3 ? [+a[0], +a[1], +a[2]] : a.length === 2 ? [+a[0], 0, +a[1]] : null; if (f3 && f3.every(Number.isFinite)) focus = f3; } /* a place given as [x, z] is on the ground; a bad one never moves the camera */ try { parent.postMessage(ev, "*"); } catch (e) {} return ev; },
    /** reveals one object (a building, a prop, a rock) by the game's construction style, from its base */
    reveal(obj, dur = 0.9, how = style) {
      if (how === "instant" || !live) return Promise.resolve(); const s0 = obj.scale.clone(), y0 = obj.position.y;
      if (how === "materialize") { const mats = []; obj.traverse((m) => { if (m.isMesh && m.material) for (const x of [].concat(m.material)) { mats.push([x, x.transparent, x.opacity]); x.transparent = true; x.opacity = 0; } }); obj.scale.set(s0.x, s0.y * 0.92, s0.z);
        return anim(dur * 1.3, (k) => { for (const [x, , op] of mats) x.opacity = op * pkEase(k); obj.scale.y = s0.y * (0.92 + 0.08 * pkEase(k)); }).then(() => { for (const [x, tr, op] of mats) { x.transparent = tr; x.opacity = op; } obj.scale.copy(s0); }); }
      if (how === "drop") { obj.position.y = y0 + 7; return anim(dur, (k) => { const e = pkEase(k); obj.position.y = y0 + 7 * (1 - e); const sq = k > 0.85 ? 1 - Math.sin((k - 0.85) / 0.15 * Math.PI) * 0.12 : 1; obj.scale.set(s0.x / Math.sqrt(sq), s0.y * sq, s0.z / Math.sqrt(sq)); }).then(() => { obj.position.y = y0; obj.scale.copy(s0); }); }
      if (how === "rise") { obj.scale.set(s0.x, s0.y * 0.001, s0.z); return anim(dur * 1.2, (k) => { obj.scale.y = s0.y * Math.max(0.001, pkEase(k)); }).then(() => obj.scale.copy(s0)); }
      obj.scale.set(s0.x * 0.001, s0.y * 0.001, s0.z * 0.001); return anim(dur, (k) => { const e = Math.max(0.001, pkBack(k)); obj.scale.set(s0.x * e, s0.y * e, s0.z * e); }).then(() => obj.scale.copy(s0));
    },
    /** raises a thing from below its place (land, mountains, water) */
    rise(obj, drop, dur = 1.6) { if (!live) return Promise.resolve(); const y0 = obj.position.y; obj.position.y = y0 - drop; return anim(dur, (k) => { obj.position.y = y0 - drop * (1 - pkEase(k)); }).then(() => { obj.position.y = y0; }); },
    /** the land swelling up from flat: the real terrain mesh, its heights scaled from almost nothing to full */
    swell(obj, dur = 1.8) { if (!live) return Promise.resolve(); const s = obj.scale.y; obj.scale.y = 0.02; return anim(dur, (k) => { obj.scale.y = s * Math.max(0.02, pkEase(k)); }).then(() => { obj.scale.y = s; }); },
    /** reveals the real instances of every InstancedMesh in a group in batches, each growing from nothing; resolves when all are shown */
    async instances(group, id, o2 = {}) {
      const ims = []; group.traverse((m) => { if (m.isInstancedMesh) ims.push(m); }); if (!ims.length) return api.reveal(group);
      const total = ims.reduce((n, m) => n + m.count, 0), batch = o2.batch || Math.max(6, Math.ceil(total / 8)), M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3();
      if (!live) { api.event("PLACE_VEGETATION_BATCH", id, { shown: total, total }); return; }
      const keep = ims.map((m) => { const mats = Float32Array.from(m.instanceMatrix.array); for (let i = 0; i < m.count; i++) { M.fromArray(mats, i * 16); M.decompose(P, Q, S); S.multiplyScalar(0.0001); M.compose(P, Q, S); m.setMatrixAt(i, M); } m.instanceMatrix.needsUpdate = true; return { m, mats }; });
      const order = []; keep.forEach((k, j) => { for (let i = 0; i < k.m.count; i++) order.push([j, i]); });
      for (let i = order.length - 1; i > 0; i--) { const r = Math.floor((((i * 9301 + 49297) % 233280) / 233280) * (i + 1)); [order[i], order[r]] = [order[r], order[i]]; }
      const put = (j, i, e) => { const k = keep[j]; M.fromArray(k.mats, i * 16); M.decompose(P, Q, S); S.multiplyScalar(e); M.compose(P, Q, S); k.m.setMatrixAt(i, M); k.m.instanceMatrix.needsUpdate = true; };
      for (let shown = 0; shown < order.length;) {
        const part = order.slice(shown, shown + batch); shown += part.length; const [fj, fi] = part[0]; M.fromArray(keep[fj].mats, fi * 16); M.decompose(P, Q, S);
        api.event("PLACE_VEGETATION_BATCH", id, { shown, total, at: [+P.x.toFixed(1), +P.y.toFixed(1), +P.z.toFixed(1)] });
        const grow = anim(o2.dur || 0.7, (t) => { const e = Math.max(0.0001, pkBack(t)); for (const [j, i] of part) put(j, i, e); }).then(() => { for (const [j, i] of part) put(j, i, 1); });
        await (shown >= order.length ? grow : anim(0.28, () => {})); /* the next batch starts while this one is still growing */
      }
      for (const k of keep) { k.m.instanceMatrix.array.set(k.mats); k.m.instanceMatrix.needsUpdate = true; }
    },
    /** light coming up to the world's own: the sun and sky from a quarter to full */
    async light(dur = 2.2) { if (!live) return; const s = stage.sun.intensity, h = stage.hemi.intensity; stage.sun.intensity = s * 0.25; stage.hemi.intensity = h * 0.35; await anim(dur, (k) => { const e = pkEase(k); stage.sun.intensity = s * (0.25 + 0.75 * e); stage.hemi.intensity = h * (0.35 + 0.65 * e); }); },
    wait: (s) => (live ? anim(s, () => {}) : Promise.resolve()),
    /** frame times while the world was being built, measured, not estimated */
    stats() { const a = dts.slice(5).map((d) => d * 1000).sort((x, y) => x - y); if (!a.length) return { frames: 0 }; const avg = a.reduce((n, x) => n + x, 0) / a.length; return { frames: a.length, avgMs: +avg.toFixed(1), p95Ms: +a[Math.floor(a.length * 0.95)].toFixed(1), maxMs: +a[a.length - 1].toFixed(1), seconds: +((performance.now() - t0) / 1000).toFixed(1) }; },
    finish(data = {}) { const ev = api.event("CONSTRUCTION_DONE", "world", { ...data, stats: api.stats() }); live = false; return ev; },
  };
  if (o.live === false) live = false; else if (o.live) PKCAM.keysOn = true;
  PKCAM.attach(stage, api); return api;
}

/* ---------- Creation cameras: play (the game's own), god (free: drag to turn, wheel to zoom, right drag or WASD to pan), cinematic
   (follows where the world is being built). The creator can take over at any moment: a drag or a wheel turn leaves cinematic for god. */
const PKCAM = { keysOn: false, mode: "play", stage: null, build: null, t: { x: 0, y: 0, z: 0 }, yaw: 0.8, pitch: 0.75, dist: 120, keys: new Set(), drag: null, hooked: false,
  attach(stage, build) { this.stage = stage; this.build = build; if (!this.hooked) this.hook(); },
  /* Three heights over the same world: ground (the game's own camera, in it), explorer (pulled back over the hero) and god (high above,
     free). "play" is ground. The shown camera eases toward where it is asked to be, so every change of view is a glide, not a cut. */
  view: "ground", v: null, outAcc: 0, inAcc: 0,
  set(mode) { if (mode === "ground") mode = "play"; globalThis.__pkLabView = mode === "explorer" ? "god" : mode; /* FIX-PLAY: the play code pauses while the creator looks around from above */ const preset = mode === "explorer" ? { dist: 16, pitch: 0.42 } : mode === "god" ? { dist: 140, pitch: 0.95 } : null; if (mode === "explorer") mode = "god";
    if (!["play", "god", "cinematic", "spectator"].includes(mode) || !this.stage) return; const c = this.stage.camera, from = this.mode;
    /* spectator: free flight from wherever the camera is now (WASD, mouse to look once the view is clicked, Space up, Shift down, wheel for speed) */
    if (mode === "spectator") { const d = new THREE.Vector3(); c.getWorldDirection(d); this.fly = { x: c.position.x, y: c.position.y, z: c.position.z, yaw: Math.atan2(-d.x, -d.z), pitch: Math.asin(Math.max(-1, Math.min(1, d.y))), speed: this.fly ? this.fly.speed : 14 }; this.mode = mode; this.view = "spectator"; try { parent.postMessage({ type: "promis-camera-mode", mode, view: "spectator" }, "*"); } catch (e) {} return; }
    if (from === "spectator" && mode !== "play") { const d = new THREE.Vector3(); c.getWorldDirection(d); const k = 20; this.t = { x: c.position.x + d.x * k, y: Math.max(0, c.position.y + d.y * k), z: c.position.z + d.z * k }; this.dist = k; this.yaw = Math.atan2(c.position.x - this.t.x, c.position.z - this.t.z); this.v = null; }
    if (mode !== "play" && from === "play") { const d = new THREE.Vector3(); c.getWorldDirection(d); const k = 9; this.t = { x: c.position.x + d.x * k, y: Math.max(0, c.position.y + d.y * k), z: c.position.z + d.z * k }; this.dist = k; this.yaw = Math.atan2(c.position.x - this.t.x, c.position.z - this.t.z); this.pitch = Math.min(1.45, Math.max(0.08, Math.asin(Math.max(-1, Math.min(1, (c.position.y - this.t.y) / k))))); this.v = { x: this.t.x, y: this.t.y, z: this.t.z, yaw: this.yaw, pitch: this.pitch, dist: this.dist }; }
    if (preset) { this.dist = preset.dist; this.pitch = preset.pitch; } this.view = mode === "play" ? "ground" : preset === null ? this.view : preset.dist > 40 ? "god" : "explorer";
    this.mode = mode; if (mode !== "play" && document.pointerLockElement) document.exitPointerLock(); try { parent.postMessage({ type: "promis-camera-mode", mode, view: this.view }, "*"); } catch (e) {} },
  hook() {
    this.hooked = true; const el = this.stage.renderer.domElement;
    const block = (e) => { if (this.mode !== "play") { e.stopPropagation(); } };
    for (const t of ["click", "mousedown"]) el.addEventListener(t, block, true);
    el.addEventListener("pointerdown", (e) => { if (this.mode === "play") return; if (this.mode === "spectator") { if (e.pointerType === "mouse" && e.button === 0 && document.pointerLockElement !== el) { try { el.requestPointerLock(); } catch (x) {} } this.drag = e.pointerType === "mouse" ? null : { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, b: 0, look: true }; return; }
      this.drag = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, b: e.button }; if (this.mode === "cinematic") this.set("god"); });
    addEventListener("mousemove", (e) => { if (this.mode !== "spectator" || document.pointerLockElement !== el) return; const F = this.fly; F.yaw -= e.movementX * 0.0022; F.pitch = Math.max(-1.5, Math.min(1.5, F.pitch - e.movementY * 0.0022)); });
    addEventListener("pointerup", (e) => { const d = this.drag; this.drag = null; if (!d || this.mode === "play" || !this.keysOn || d.b !== 0 || Math.hypot(e.clientX - d.x0, e.clientY - d.y0) > 5) return;
      /* a click (not a drag) in a creation camera selects what is under it; the host page gets it for its context bar */ const hit = pkcHitAt(e.clientX, e.clientY); pkcMark(hit); try { parent.postMessage({ type: "promis-selected", selection: hit }, "*"); } catch (x) {} });
    addEventListener("message", (e) => { const d = e.data; if (d && d.type === "promis-select-clear") pkcMark(null); });
    addEventListener("pointermove", (e) => { if (this.drag && this.drag.look && this.mode === "spectator") { const F = this.fly; F.yaw -= (e.clientX - this.drag.x) * 0.005; F.pitch = Math.max(-1.5, Math.min(1.5, F.pitch - (e.clientY - this.drag.y) * 0.005)); this.drag.x = e.clientX; this.drag.y = e.clientY; return; }
      if (!this.drag || this.mode === "play") return; const dx = e.clientX - this.drag.x, dy = e.clientY - this.drag.y; this.drag.x = e.clientX; this.drag.y = e.clientY;
      if (this.drag.b === 2 || e.shiftKey) { const s = this.dist * 0.0025, cx = Math.cos(this.yaw), sx = Math.sin(this.yaw); this.t.x -= (dx * cx - dy * sx) * s; this.t.z -= (-dx * sx - dy * cx) * s; } else { this.yaw -= dx * 0.005; this.pitch = Math.min(1.45, Math.max(0.08, this.pitch + dy * 0.004)); } });
    el.addEventListener("contextmenu", (e) => { if (this.mode !== "play") e.preventDefault(); });
    /* two fingers: pinch to rise or come down (a phone has no wheel), the middle of the two fingers pans */
    const touch = new Map(); let pinch = null;
    el.addEventListener("pointerdown", (e) => { if (e.pointerType !== "touch") return; touch.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (touch.size === 2) { const [a, b] = [...touch.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), dist: this.dist, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 }; this.drag = null; } });
    addEventListener("pointermove", (e) => { if (!touch.has(e.pointerId)) return; touch.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (!pinch || touch.size < 2 || this.mode === "play") return; const [a, b] = [...touch.values()], d = Math.hypot(a.x - b.x, a.y - b.y) || 1, mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      this.dist = Math.min(900, Math.max(4, pinch.dist * (pinch.d / d))); const s = this.dist * 0.0025, cx = Math.cos(this.yaw), sx = Math.sin(this.yaw), dx = mx - pinch.mx, dy = my - pinch.my; this.t.x -= (dx * cx - dy * sx) * s; this.t.z -= (-dx * sx - dy * cx) * s; pinch.mx = mx; pinch.my = my; this.view = this.dist > 40 ? "god" : "explorer"; });
    for (const t of ["pointerup", "pointercancel"]) addEventListener(t, (e) => { touch.delete(e.pointerId); if (touch.size < 2) pinch = null; });
    el.style.touchAction = "none";
    /* the wheel is the height: scrolling out of the game rises into explorer and on into god; scrolling back down to the ground gives the
       game its camera again. Only once a host page asked for creation cameras (keysOn): a game's own wheel stays its own. */
    el.addEventListener("wheel", (e) => { if (this.mode === "spectator") { e.preventDefault(); this.fly.speed = Math.min(240, Math.max(2, this.fly.speed * Math.exp(-e.deltaY * 0.0015))); try { parent.postMessage({ type: "promis-camera-speed", speed: +this.fly.speed.toFixed(1) }, "*"); } catch (x) {} return; }
      if (this.mode === "play") { if (!this.keysOn) return; this.outAcc = Math.max(0, this.outAcc + e.deltaY); clearTimeout(this.outT); this.outT = setTimeout(() => (this.outAcc = 0), 600); if (this.outAcc > 700) { this.outAcc = 0; this.set("explorer"); } return; }
      e.preventDefault(); if (this.mode === "cinematic") this.set("god"); this.dist = Math.min(900, Math.max(4, this.dist * Math.exp(e.deltaY * 0.001))); const was = this.view; this.view = this.dist > 40 ? "god" : "explorer"; if (was !== this.view) try { parent.postMessage({ type: "promis-camera-mode", mode: this.mode, view: this.view }, "*"); } catch (x) {}
      if (this.keysOn && e.deltaY < 0 && this.dist <= 4.5) { this.inAcc += -e.deltaY; if (this.inAcc > 500) { this.inAcc = 0; this.set("play"); } } else this.inAcc = 0; }, { passive: false });
    addEventListener("keydown", (e) => { if (!this.keysOn || (e.target && /input|textarea/i.test(e.target.tagName))) return; if (e.code === "KeyG") this.set("god"); else if (e.code === "KeyC") this.set("cinematic"); else if (e.code === "KeyP") this.set("play"); else if (e.code === "KeyF" && this.mode !== "play") this.set("spectator");
      /* watching the world build and pressing a movement key takes the camera: the creator flies from where the view was */
      if (this.mode === "cinematic" && /^(KeyW|KeyA|KeyS|KeyD|Space|ArrowUp|ArrowDown|ArrowLeft|ArrowRight)$/.test(e.code)) this.set("spectator");
      if (this.mode !== "play") { this.keys.add(e.code); if (this.mode === "spectator" && /^(Space|ArrowUp|ArrowDown)$/.test(e.code)) e.preventDefault(); } });
    addEventListener("keyup", (e) => this.keys.delete(e.code));
    addEventListener("message", (e) => { const d = e.data; if (d && d.type === "promis-camera") { this.keysOn = true; if (d.mode) this.set(d.mode); } }); /* the creation keys (G, C, P) only work once a host page or a live build turned them on: games keep their own keys */
    this.stage.loop(() => { if (this.mode === "play" || typeof pkSoftPush !== "function") return; const c = this.stage.camera; if (pkSoftPush(c.position) && this.mode === "spectator" && this.fly) { this.fly.x = c.position.x; this.fly.y = c.position.y; this.fly.z = c.position.z; } }); /* registered first, it runs on last frame's camera: a fly-through never shows a crown from inside for more than a frame */
    let a = 0; this.stage.loop((dt) => { if (this.mode === "play") return; const c = this.stage.camera; /* a camera never goes NaN: one bad number would black out the whole picture through the bloom */ if (!Number.isFinite(this.t.x + this.t.y + this.t.z)) this.t = { x: 0, y: 0, z: 0 }; if (!Number.isFinite(this.yaw + this.pitch + this.dist)) { this.yaw = 0; this.pitch = 0.6; this.dist = 60; }
      if (this.mode === "spectator") { const F = this.fly, K = this.keys, s = F.speed * dt * (K.has("ShiftRight") ? 3 : 1), fx = -Math.sin(F.yaw), fz = -Math.cos(F.yaw);
        if (K.has("KeyW") || K.has("ArrowUp")) { F.x += fx * s; F.z += fz * s; } if (K.has("KeyS") || K.has("ArrowDown")) { F.x -= fx * s; F.z -= fz * s; } if (K.has("KeyA") || K.has("ArrowLeft")) { F.x += fz * s; F.z -= fx * s; } if (K.has("KeyD") || K.has("ArrowRight")) { F.x -= fz * s; F.z += fx * s; }
        if (K.has("Space") || K.has("KeyE")) F.y += s; if (K.has("ShiftLeft") || K.has("KeyQ")) F.y -= s; F.y = Math.max(0.6, Math.min(1200, F.y));
        c.position.set(F.x, F.y, F.z); c.rotation.set(F.pitch, F.yaw, 0, "YXZ"); return; }
      if (this.mode === "cinematic") { const f = this.build && this.build.focus; if (!Number.isFinite(this.t.x + this.t.y + this.t.z)) this.t = { x: 0, y: 0, z: 0 }; if (f) { this.t.x += (f[0] - this.t.x) * Math.min(1, dt * 0.22); this.t.y += (f[1] - this.t.y) * Math.min(1, dt * 0.22); this.t.z += (f[2] - this.t.z) * Math.min(1, dt * 0.22); } a += dt; this.yaw += dt * 0.035; /* a slow drift, not a spin */ this.dist += (70 - this.dist) * Math.min(1, dt * 0.3); this.pitch += (0.55 - this.pitch) * Math.min(1, dt * 0.3); }
      else { const s = this.dist * dt * 0.8, cx = Math.cos(this.yaw), sx = Math.sin(this.yaw); if (this.keys.has("KeyW")) { this.t.x -= sx * s; this.t.z -= cx * s; } if (this.keys.has("KeyS")) { this.t.x += sx * s; this.t.z += cx * s; } if (this.keys.has("KeyA")) { this.t.x -= cx * s; this.t.z += sx * s; } if (this.keys.has("KeyD")) { this.t.x += cx * s; this.t.z -= sx * s; } }
      const V = this.v || (this.v = { x: this.t.x, y: this.t.y, z: this.t.z, yaw: this.yaw, pitch: this.pitch, dist: this.dist }), k = Math.min(1, dt * 4.5); /* the shown camera glides to the asked one */
      V.x += (this.t.x - V.x) * k; V.y += (this.t.y - V.y) * k; V.z += (this.t.z - V.z) * k; V.yaw += (this.yaw - V.yaw) * k; V.pitch += (this.pitch - V.pitch) * k; V.dist *= Math.exp((Math.log(this.dist) - Math.log(V.dist)) * k);
      c.position.set(V.x + Math.sin(V.yaw) * Math.cos(V.pitch) * V.dist, V.y + Math.sin(V.pitch) * V.dist, V.z + Math.cos(V.yaw) * Math.cos(V.pitch) * V.dist); c.lookAt(V.x, V.y, V.z); });
  },
};

/* ---------- Behaviours: gameplay a creator attaches to a placed thing ----------
   training: practice dummies stand in an arc in front of it. They are solid, the player strikes with F (or a click while playing),
   a struck dummy rocks back, one dummy at a time is marked as the target and is worth more, quick hits make a combo, and the score
   shows while the player is on the training ground. This is real play: the hits are measured on the player's own position. */
const PKC_BEHAVIORS = {
  training(rec, E) {
    const s = rec.spec, b = new THREE.Box3().setFromObject(rec.obj), sz = b.getSize(new THREE.Vector3()), R = Math.max(sz.x, sz.z) / 2 + 4, n = s.behaviors.find((q) => q.kind === "training").count || 4;
    const st = { hits: 0, score: 0, combo: 0, best: 0, lit: 0, last: 0 }, dummies = [], group = new THREE.Group(); group.name = `${s.id}-training`; E.st.scene.add(group);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.07, 8, 32), new THREE.MeshBasicMaterial({ color: "#ffcf4a" })); ring.rotation.x = -Math.PI / 2; group.add(ring);
    const spot = (i) => { const a = s.yaw + (n === 1 ? 0 : (i / (n - 1) - 0.5) * 1.6), x = s.x + Math.sin(a) * R, z = s.z + Math.cos(a) * R; return { x, z, y: E.H(x, z) }; };
    const make = async (i) => { let m = await kit.model("https://promis.world/games/kaizen/dummy.glb", { height: 1.9 }).catch(() => null); let meshes = 0; if (m) m.traverse((q) => { if (q.isMesh) meshes++; });
      if (!m || !meshes) { m = new THREE.Group(); const wood = new THREE.MeshStandardMaterial({ color: "#9a6a3c", roughness: 0.8 }), post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 1.9, 10), wood); post.position.y = 0.95; const arm = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.12, 0.12), wood); arm.position.y = 1.35; const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), new THREE.MeshStandardMaterial({ color: "#d8c49a", roughness: 0.9 })); head.position.y = 1.95; m.add(post, arm, head); m.traverse((q) => { if (q.isMesh) q.castShadow = true; }); }
      const p = spot(i), pivot = new THREE.Group(); pivot.position.set(p.x, p.y, p.z); pivot.rotation.y = Math.atan2(s.x - p.x, s.z - p.z) + Math.PI; pivot.add(m); group.add(pivot); pivot.updateMatrixWorld(true); if (E.ph) E.ph.add(pivot);
      const d = { pivot, m, tilt: 0, v: 0 }; dummies.push(d); return d; };
    const light = () => { const d = dummies[st.lit]; if (d) ring.position.set(d.pivot.position.x, d.pivot.position.y + 0.06, d.pivot.position.z); };
    const hud = document.createElement("div"); hud.style.cssText = "position:fixed;left:50%;top:14px;transform:translateX(-50%);z-index:9;padding:8px 16px;border-radius:999px;background:#000a;color:#fff;font:600 14px/1.2 system-ui,sans-serif;letter-spacing:.02em;pointer-events:none;display:none"; document.body.appendChild(hud);
    const show = () => { hud.textContent = `Training ground  ·  score ${st.score}  ·  combo ${st.combo}  ·  best ${st.best}  ·  strike with F`; };
    const strike = () => { const P = E.player; if (!P || !P.body) return false; if (typeof P.strike === "function") P.strike(); let best = null, bd = 2.7; dummies.forEach((d, i) => { const dd = Math.hypot(d.pivot.position.x - P.body.x, d.pivot.position.z - P.body.z); if (dd < bd) { bd = dd; best = i; } }); if (best == null) return false;
      const d = dummies[best], now = performance.now(); d.v += 5.5; st.hits++; st.combo = now - st.last < 1400 ? st.combo + 1 : 1; st.last = now; st.best = Math.max(st.best, st.combo); st.score += best === st.lit ? 3 * st.combo : 1; if (best === st.lit && dummies.length > 1) { let k = st.lit; while (k === st.lit) k = Math.floor(Math.random() * dummies.length); st.lit = k; light(); } show(); return true; };
    const onKey = (e) => { if (e.code === "KeyF" && PKCAM.mode === "play") strike(); }, onDown = (e) => { if (e.button === 0 && document.pointerLockElement && PKCAM.mode === "play") strike(); };
    addEventListener("keydown", onKey); addEventListener("mousedown", onDown);
    const stopLoop = E.st.loop((dt) => { for (const d of dummies) { d.v += (-d.tilt * 60 - d.v * 7) * dt; d.tilt += d.v * dt; d.m.rotation.x = -d.tilt * 0.35; } ring.rotation.z += dt * 1.5; const P = E.player; const near = P && P.body && Math.hypot(P.body.x - s.x, P.body.z - s.z) < R + 8; hud.style.display = near ? "block" : "none"; });
    const ready = (async () => { for (let i = 0; i < n; i++) { const d = await make(i); if (PKC.build) { PKC.build.event("ATTACH_GAMEPLAY_COMPONENT", `${s.id}-dummy-${i + 1}`, { kind: "training dummy", of: s.id, at: d.pivot.position.toArray().map((v) => +v.toFixed(1)) }); if (!PKC.quiet) await PKC.build.reveal(d.pivot, 0.6); } } light(); show(); if (PKC.build) PKC.build.event("ACTIVATE_INTERACTION", s.id, { kind: "training", dummies: n, keys: "F" }); })();
    return { kind: "training", state: st, ready, strike, dummies, R,
      follow() { dummies.forEach((d, i) => { const p = spot(i); if (E.ph) E.ph.remove(d.pivot); d.pivot.position.set(p.x, p.y, p.z); d.pivot.rotation.y = Math.atan2(s.x - p.x, s.z - p.z) + Math.PI; d.pivot.updateMatrixWorld(true); if (E.ph) E.ph.add(d.pivot); }); light(); },
      stop() { removeEventListener("keydown", onKey); removeEventListener("mousedown", onDown); if (typeof stopLoop === "function") stopLoop(); for (const d of dummies) if (E.ph) E.ph.remove(d.pivot); group.parent && group.parent.remove(group); hud.remove(); } };
  },
};
/* a vehicle the player drives: E beside it gets in (the hero rides hidden in it, the camera follows the car), E again gets out beside it */
PKC_BEHAVIORS.drive = (rec, E) => {
  const s = rec.spec, keys = new Set(), input = { down: (k) => keys.has(k) }, hint = document.createElement("div"); let car = null, veh = null;
  hint.style.cssText = "position:fixed;left:50%;bottom:120px;transform:translateX(-50%);z-index:9;padding:8px 16px;border-radius:999px;background:#000a;color:#fff;font:600 14px/1.2 system-ui,sans-serif;pointer-events:none;display:none"; document.body.appendChild(hint);
  const onDown = (e) => { keys.add(e.code); if (e.code === "KeyE" && PKCAM.mode === "play") toggle(); }, onUp = (e) => keys.delete(e.code); addEventListener("keydown", onDown); addEventListener("keyup", onUp);
  const make = () => { const root = rec.obj.clone(true); root.position.set(0, 0, 0); root.rotation.set(0, 0, 0); let v = null; try { v = carFromModel(root, {}); } catch (e) { v = null; } if (!v || !v.group) { const g = new THREE.Group(), b = new THREE.Group(); b.add(root); g.add(b); v = { group: g, body: b, wheels: [], size: {} }; } return v; }; /* a made vehicle is one piece: it drives as a whole, its wheels do not turn */
  const toggle = () => { const P = E.player; if (!P || !P.body) return;
    if (car) { const yaw = car.yaw, x = car.x - Math.cos(yaw) * 2.2, z = car.z + Math.sin(yaw) * 2.2; rec.obj.position.set(car.x, E.H(car.x, car.z), car.z); rec.obj.rotation.y = car.yaw; rec.obj.visible = true; veh.group.removeFromParent(); if (P.character && P.character.group) P.character.group.visible = true; if (typeof P.place === "function") P.place(x, E.H(x, z) + 0.6, z, yaw); if (car.dispose) car.dispose(); car = null; veh = null; P.pinned = false; P.camOwned = false; return; }
    const ox = rec.obj.position.x, oz = rec.obj.position.z; if (Math.hypot(P.body.x - ox, P.body.z - oz) > Math.max(4, (s.height || 3) * 1.4)) return;
    veh = make(); E.st.scene.add(veh.group); rec.obj.visible = false; if (P.character && P.character.group) P.character.group.visible = false;
    car = kit.car({ vehicle: veh, camera: E.st.camera, input, x: ox, z: oz, yaw: rec.obj.rotation.y, ground: E.H, scene: E.st.scene, topSpeed: 120, dist: Math.max(7, (s.height || 3) * 2.4), camHeight: Math.max(2.6, (s.height || 3) * 0.9) }); P.pinned = true; P.camOwned = true; /* the body rides in the seat and the car holds the camera: the walker's own gravity, stride and camera never fight the drive */ };
  const stop = E.st.loop((dt) => { const P = E.player; if (car) { car.update(dt); if (P && P.body) { P.body.x = car.x; P.body.z = car.z; P.body.y = E.H(car.x, car.z) + 0.2; } hint.textContent = "E to get out"; hint.style.display = "block"; return; }
    const near = P && P.body && PKCAM.mode === "play" && Math.hypot(P.body.x - rec.obj.position.x, P.body.z - rec.obj.position.z) < Math.max(4, (s.height || 3) * 1.4); hint.textContent = `E to drive ${s.name || "it"}`; hint.style.display = near ? "block" : "none"; });
  if (PKC.build) PKC.build.event("ACTIVATE_INTERACTION", s.id, { kind: "drive", keys: "E" });
  return { kind: "drive", follow() {}, stop() { removeEventListener("keydown", onDown); removeEventListener("keyup", onUp); if (typeof stop === "function") stop(); if (veh) veh.group.removeFromParent(); rec.obj.visible = true; hint.remove(); } }; };
function pkcBehave(rec, E) { const list = rec.spec.behaviors || []; if (!list.length || rec.behave || !E) return; const k = list[0].kind; if (PKC_BEHAVIORS[k]) rec.behave = PKC_BEHAVIORS[k](rec, E); }

/* ---------- Life: the world's people, birds and sound, added last, each announced as it enters ----------
   Villagers are Promis's own cast (made by the model maker, rigged by Promis), never library bodies. Each one walks between the places it was given
   on the same physics as the player, stops, looks about and walks on; the player can greet one with E. Birds are real instanced meshes
   circling above, flapping. The ambient sound starts with the creator's first click or key (browsers allow sound only after one). */
async function pkLife(stage, o) {
  const B = o.build, ph = o.physics, H = o.H, people = [], spots = (o.spots || []).filter(Boolean); let stopped = false;
  const cast = (o.cast || []).slice(0, Math.min(o.count || 0, spots.length > 1 ? 8 : 0));
  for (const [i, url] of cast.entries()) {
    const ch = await kit.character({ model: url, height: 1.75 }).catch(() => null); if (!ch) continue;
    const s0 = spots[i % spots.length], body = ph.body(s0[0], H(s0[0], s0[1]) + 0.2, s0[1], 0.35, 1.75); ch.group.position.set(body.x, body.y, body.z); stage.scene.add(ch.group);
    const p = { ch, body, goal: null, wait: 1 + Math.random() * 3, name: o.names ? o.names[i % o.names.length] : `Villager ${i + 1}`, line: (o.lines || ["Good day to you."])[i % (o.lines || ["x"]).length] };
    people.push(p); if (B) { B.event("SPAWN_NPC", `npc-${i + 1}`, { name: p.name, model: url.split("/").pop(), at: [+body.x.toFixed(1), +body.y.toFixed(1), +body.z.toFixed(1)] }); B.reveal(ch.group, 0.6); await B.wait(0.25); }
  }
  /* birds: one instanced mesh, each bird two triangles whose wings beat */
  let birds = null;
  if (o.birds) { const n = o.birds, g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0.25, -0.7, 0.05, -0.1, 0, 0, -0.2, 0, 0, 0.25, 0.7, 0.05, -0.1, 0, 0, -0.2], 3)); g.computeVertexNormals();
    const im = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: o.birdColor || "#2b2b33", side: THREE.DoubleSide }), n); im.frustumCulled = false; stage.scene.add(im);
    const fl = Array.from({ length: n }, (_, i) => ({ r: 20 + Math.random() * (o.span || 60), h: 22 + Math.random() * 18, a: Math.random() * 6.28, sp: (0.08 + Math.random() * 0.08) * (Math.random() < 0.5 ? -1 : 1), cx: (Math.random() - 0.5) * 40, cz: (Math.random() - 0.5) * 40, f: Math.random() * 6 }));
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3(), P = new THREE.Vector3();
    birds = { im, step(dt, t) { fl.forEach((b, i) => { b.a += b.sp * dt; const flap = 0.35 + 0.65 * Math.abs(Math.sin(t * 9 + b.f)); P.set(b.cx + Math.cos(b.a) * b.r, b.h + Math.sin(t * 0.7 + b.f) * 1.5, b.cz + Math.sin(b.a) * b.r); Q.setFromEuler(E.set(0, -b.a + (b.sp > 0 ? 0 : Math.PI), 0)); S.set(1.4, flap * 1.4, 1.4); M.compose(P, Q, S); im.setMatrixAt(i, M); }); im.instanceMatrix.needsUpdate = true; } };
    if (B) B.event("UPDATE_WORLD_STATE", "birds", { count: n }); }
  /* sound */
  let audio = null; if (o.ambient) { audio = new Audio(o.ambient); audio.loop = true; audio.volume = 0.32; const start = () => { audio.play().catch(() => {}); removeEventListener("pointerdown", start, true); removeEventListener("keydown", start, true); }; addEventListener("pointerdown", start, true); addEventListener("keydown", start, true); if (B) B.event("ACTIVATE_INTERACTION", "ambient-sound", { file: o.ambient.split("/").pop(), starts: "on the first click or key" }); }
  /* talking: E near a villager shows what they say */
  const bubble = document.createElement("div"); bubble.style.cssText = "position:fixed;left:50%;bottom:18%;transform:translateX(-50%);z-index:9;max-width:60%;padding:10px 16px;border-radius:14px;background:#000c;color:#fff;font:500 15px/1.35 system-ui,sans-serif;display:none;pointer-events:none"; document.body.appendChild(bubble); let bubbleT = 0;
  const onKey = (e) => { if (e.code !== "KeyE" || PKCAM.mode !== "play") return; const P = globalThis.__pkPlayer; if (!P || !P.body) return; let best = null, bd = 2.8; for (const p of people) { const d = Math.hypot(p.body.x - P.body.x, p.body.z - P.body.z); if (d < bd) { bd = d; best = p; } } if (!best) return; best.goal = null; best.wait = 4; best.face = Math.atan2(P.body.x - best.body.x, P.body.z - best.body.z); bubble.textContent = `${best.name}: ${best.line}`; bubble.style.display = "block"; bubbleT = 4; o.onTalk && o.onTalk(best); };
  addEventListener("keydown", onKey); if (people.length && B) B.event("ACTIVATE_INTERACTION", "talk", { people: people.length, key: "E" });
  let t = 0; const stopLoop = stage.loop((dt) => { if (stopped) return; t += dt; if (birds) birds.step(dt, t); if (bubbleT > 0 && (bubbleT -= dt) <= 0) bubble.style.display = "none";
    for (const p of people) { if (!p.goal) { p.wait -= dt; if (p.wait <= 0) { p.goal = spots[Math.floor(Math.random() * spots.length)]; } } let sp = 0;
      if (p.goal) { const dx = p.goal[0] - p.body.x, dz = p.goal[1] - p.body.z, L = Math.hypot(dx, dz); if (L < 1.2) { p.goal = null; p.wait = 2 + Math.random() * 4; } else { sp = 1.6; ph.move(p.body, dt, (dx / L) * sp, (dz / L) * sp); const want = Math.atan2(dx, dz); p.ch.group.rotation.y += Math.atan2(Math.sin(want - p.ch.group.rotation.y), Math.cos(want - p.ch.group.rotation.y)) * Math.min(1, dt * 6); if (p.stuck == null) p.stuck = 0; p.stuck = (p.last && Math.hypot(p.last[0] - p.body.x, p.last[1] - p.body.z) < 0.01) ? p.stuck + dt : 0; p.last = [p.body.x, p.body.z]; if (p.stuck > 1.5) { p.goal = null; p.wait = 1; } } }
      else { ph.move(p.body, dt, 0, 0); if (p.face != null) p.ch.group.rotation.y += Math.atan2(Math.sin(p.face - p.ch.group.rotation.y), Math.cos(p.face - p.ch.group.rotation.y)) * Math.min(1, dt * 6); }
      p.ch.group.position.set(p.body.x, p.body.y, p.body.z); p.ch.animate(dt, sp ? 0.6 : 0, 0, 0, {}); } });
  return { people, birds, audio, stop() { stopped = true; removeEventListener("keydown", onKey); bubble.remove(); if (audio) audio.pause(); if (typeof stopLoop === "function") stopLoop(); } };
}
