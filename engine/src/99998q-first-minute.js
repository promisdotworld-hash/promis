/* Front Q, round 1 (29 Nov 2026). The first-minute checks on the DRAWN world, run by the engine itself when a world is built, before the
   loader lifts: what the creator would see in the first ten seconds and the first minute (docs/loop/concept.md part 2). The server has already
   held the blueprint to the checks it can judge (src/lib/quality/first-minute.ts); these are the ones only the scene can answer:
   sizes of what was really drawn (a made model is scaled to its thing's size as its height), flat facades and picture cards near the start,
   bridges under their water, water that would make the hero swim where none is seen; and over the first seconds, steady frames, the hero's
   body and things meant to live that do move. What can be fixed here is fixed at once (a thing out of its size is brought to it, uniformly;
   a facade card is set aside for a plain block in its colours; a picture card by the start is hidden); the rest is said.
   api.firstMinute() gives the report; the host page gets it as { type: "promis-first-minute", report }. */
const PKQ_BANDS = [[/\bdoor\b/, 2, 2.6], [/\b(stall|kiosk|booth|stand)\b/, 2, 3.5], [/\b(well|fountain)\b/, 1.2, 4], [/\b(cart|wagon|barrow)\b/, 1, 3],
  [/\b(crate|barrel|sack|basket|pot|jar|urn|chest)\b/, 0.3, 1.4], [/\b(bench|stool|table|chair)\b/, 0.4, 1.2], [/\b(lantern|lamp|torch|brazier)\b/, 0.4, 3.5],
  [/\b(rack|sign|signpost|post|fence|trough)\b/, 0.5, 3], [/\b(ladder)\b/, 1.5, 6], [/\b(goat|sheep|dog|cat|pig|chicken|hen|duck|fox)\b/, 0.3, 1.3],
  [/\b(camel|horse|donkey|mule|cow|ox|deer)\b/, 1.3, 2.6], [/\b(tent|yurt)\b/, 2, 5], [/\b(boat|canoe|raft)\b/, 0.6, 3]];
const PKQ_HOUSE = /\b(house|home|hut|cottage|chapel|church|inn|tavern|shop|smithy|bakery|hall|temple|shrine|barn|mill|granary|caravanserai|clay|tower|keep|manor|lodge|cabin|shack|store|workshop|guild|school|library|office|apartment|block)\b/;
const PKQ_NOT_HOUSE = /\b(bridge|wall|fence|gate|arch|pier|quay|dock|ramp|stair|road|path|sign|statue|pillar|column|banner|flag)\b/;
const pkqText = (t) => `${t.kind || ""} ${t.family || ""} ${t.note || ""} ${t.kit || ""} ${t.name || ""} ${t.role || ""} ${t.id || ""}`.toLowerCase().replace(/[-_]/g, " ");
const PKQ_BUILDING = /\b(house|home|hut|hall|shop|tower|post|pen|stable|barn|mill|workshop|store|inn|tavern|temple|shrine|lodge|cabin|keep|station|office|block|caravanserai|granary|church|chapel|manor|fort|castle)\b/;
const pkqBand = (t) => { const w = pkqText(t); if (t.kind === "house" || t.kind === "building" || PKQ_BUILDING.test(w.replace(/\b(well|stall|cart|boat|goat|sheep|camel|horse|crate|barrel|lantern|ladder)\b/g, "").replace(/\s+/g, " ")) && !/\b(stall|ladder)\b/.test(String(t.family || "") + " " + String(t.kit || ""))) return null; for (const [re, lo, hi] of PKQ_BANDS) if (re.test(w)) return [lo, hi]; return null; };

/** The checks that can be answered the moment the world stands; fixes what it can. */
function pkFirstMinuteNow(api, o = {}) {
  const { bp, scene, objects, phys } = api, rep = { at: "built", checks: {}, fixed: [], left: [] }, box = new THREE.Box3(), size = new THREE.Vector3();
  const sp = bp.spawn || { x: 0, z: 0 }, list = [...(bp.structures || []), ...(bp.props || [])], byId = new Map(list.map((t) => [t.id, t]));
  const fault = (id, f) => { (rep.checks[id] ||= { pass: true, faults: [] }); if (f) { rep.checks[id].pass = false; rep.checks[id].faults.push(f); } };
  for (const k of ["size", "facade", "cards", "water", "swim"]) fault(k);
  /* sizes and facades, on what was really drawn */
  for (const [id, m] of objects) { const t = byId.get(id); if (!t || !m) continue; m.updateMatrixWorld(true); box.setFromObject(m); if (box.isEmpty()) continue; box.getSize(size);
    const b = pkqBand(t); if (b && !(String(t.kind) === "landmark" && !/ladder|stall|well|fountain/.test(pkqText(t)))) { const h = size.y; if (h > b[1] * 1.15) { const k = b[1] / h; m.scale.multiplyScalar(k); m.updateMatrixWorld(true); try { phys.remove(m); phys.add(m); } catch (e) {} fault("size", `${id}: ${h.toFixed(1)} m for a ${b[0]} to ${b[1]} m thing`); rep.fixed.push(`${id} brought from ${h.toFixed(1)} m to ${b[1]} m`); } }
    const w = pkqText(t); if (PKQ_HOUSE.test(w) && !PKQ_NOT_HOUSE.test(w) && size.y > 2) { const sh = typeof bpwShapeOf === "function" ? bpwShapeOf(m) : null /* closer C2: one measure of a facade, fixer F4's bpwShapeOf (the same bpwFacade uses at placement) */, thin = sh ? sh.thin : Math.min(size.x, size.z) / Math.max(size.x, size.z, 0.01); if (thin < 0.35) { fault("facade", `${id}: ${Math.round(thin * 100)} percent as deep as it is wide, a facade card`); if (o.fix !== false) { const blk = pkqBlock(t, Math.max(size.x, size.z), size.y); blk.position.copy(m.position); blk.rotation.y = m.rotation.y; try { phys.remove(m); } catch (e) {} if (m.parent) m.parent.remove(m); scene.add(blk); objects.set(id, blk); try { phys.add(blk); } catch (e) {} rep.fixed.push(`${id} stands as a plain block until a model with depth is made`); } } } }
  /* picture cards a hero can walk up to: flat crossed pictures (a plant drawn on two planes) within 40 m of the start */
  const near = [], cam = new THREE.Vector3(sp.x, 0, sp.z); scene.traverse((q) => { if (!q.isMesh || !q.visible || !q.material || !q.geometry) return; const mat = Array.isArray(q.material) ? q.material[0] : q.material; if (!mat || !mat.map || !(mat.transparent || mat.alphaTest > 0)) return; const n = q.geometry.attributes && q.geometry.attributes.position ? q.geometry.attributes.position.count : 0; if (n === 0 || n > 16 || q.isInstancedMesh) return; q.updateMatrixWorld(true); box.setFromObject(q); box.getSize(size); if (size.y < 1.5) return; const c = box.getCenter(new THREE.Vector3()); if (Math.hypot(c.x - cam.x, c.z - cam.z) > 40) return; const flat = Math.min(size.x, size.z) < 0.05 * Math.max(size.x, size.z, 1) || n <= 8; if (!flat) return; near.push(q); });
  for (const q of near) { fault("cards", `${q.name || q.parent && q.parent.name || "a picture"}: a flat picture ${Math.round(Math.hypot(q.position.x - sp.x, q.position.z - sp.z))} m from the start`); if (o.fix !== false) { q.visible = false;
      /* closer C2: a hidden picture plant is stood again as the engine's own 3D plant (fixer F4's palm and cactus forms), never left as a gap */
      try { if (typeof animeTrees === "function") { const w = ((q.name || "") + " " + (q.parent && q.parent.name || "")).toLowerCase(), kind = /palm/.test(w) ? "palm" : /cact|saguaro|succulent/.test(w) ? "cactus" : /reed|grass|shrub|bush|fern/.test(w) ? "bush" : "round"; q.updateMatrixWorld(true); box.setFromObject(q); const c = box.getCenter(new THREE.Vector3()); const g = animeTrees([{ x: c.x, y: box.min.y, z: c.z, s: 1 }], { kind, variants: 1, seed: 7 }); g.name = "pkq-plant"; scene.add(g); rep.fixed.push(`a 3D ${kind} stands where a flat picture was`); } } catch (e) { /* the gap stays */ } } }
  if (near.length && o.fix !== false) rep.fixed.push(`hid ${near.length} flat picture${near.length > 1 ? "s" : ""} by the start`);
  /* bridges stand over their water */
  const W = bp.water; if (W && W.level != null) for (const t of list) { if (t.kind !== "bridge") continue; const m = objects.get(t.id); if (!m) continue; box.setFromObject(m); if (box.isEmpty()) continue; if (box.max.y < W.level + 0.5) fault("water", `${t.id}: the deck is ${(box.max.y - W.level).toFixed(1)} m against the water`); }
  /* water that would make the hero swim where no water is seen: sampled round the start */
  if (typeof pkWaterLevel === "function" && typeof PK_WATERS !== "undefined" && PK_WATERS.length) { const ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0), meshes = PK_WATERS.map((q) => q.mesh).filter(Boolean); let bad = 0, ex = null;
    for (let r = 4; r <= 64; r += 6) for (let a = 0; a < 6.283; a += 0.5) { const x = sp.x + Math.cos(a) * r, z = sp.z + Math.sin(a) * r, floor = phys.groundAt(x, z, 1e4); if (!isFinite(floor)) continue; const lv = pkWaterLevel(x, z, floor); if (lv == null || lv - floor < 1.05) continue; ray.set(new THREE.Vector3(x, lv + 30, z), down); ray.far = 40; const hit = ray.intersectObjects(meshes, true)[0]; if (!hit || Math.abs(hit.point.y - lv) > 1.2) { bad++; ex = ex || [x, z]; } }
    if (bad) fault("swim", `${bad} spots round the start would make the hero swim where no water is seen (near ${ex[0].toFixed(0)}, ${ex[1].toFixed(0)})`); }
  for (const [k, c] of Object.entries(rep.checks)) if (!c.pass && !rep.fixed.some((f) => c.faults.some((q) => f.startsWith(q.split(":")[0])))) rep.left.push(...c.faults.slice(0, 2));
  return rep;
}

/* a plain block in the thing's own colours, its footprint square, with a low roof: what stands while a model with depth is made */
function pkqBlock(t, w, h) { const g = new THREE.Group(), c = t.colors || {}, d = Math.max(2, w * 0.8), H = Math.max(2.4, h * 0.75);
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, H, d), new THREE.MeshStandardMaterial({ color: c.wall || "#c9b79a", roughness: 0.9 })); body.position.y = H / 2; body.castShadow = body.receiveShadow = true; g.add(body);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.hypot(w, d) * 0.55, Math.max(1, h * 0.25), 4), new THREE.MeshStandardMaterial({ color: c.roof || "#8a5a3a", roughness: 0.85 })); roof.rotation.y = Math.PI / 4; roof.position.y = H + Math.max(1, h * 0.25) / 2; roof.castShadow = true; g.add(roof);
  g.userData.bp = t.id; g.userData.massing = true; g.name = `${t.id}-block`; return g; }

/** Over the first seconds: frames steady (no single frame of another sky, fog or exposure), the hero's body whole (its height within 5 percent),
    the hero not hurt at the start, and things meant to live moving. Calls back with the report when done. */
function pkFirstMinuteWatch(api, o = {}, done) {
  const { scene, stage, hero } = api, rep = { at: "first seconds", checks: { steady: { pass: true, faults: [] }, body: { pass: true, faults: [] }, alive: { pass: true, faults: [] } } }, box = new THREE.Box3(), size = new THREE.Vector3();
  const frames = o.frames || 300, heightOf = () => { const g = (api.hero || hero) && (api.hero || hero).group; if (!g) return 0; g.updateMatrixWorld(true); box.setFromObject(g); box.getSize(size); return size.y; };
  const rest = heightOf(), look = () => { const f = scene.fog, bg = scene.background && scene.background.isColor ? scene.background.getHexString() : "", r = stage && stage.renderer; return `${bg}|${f ? (f.color ? f.color.getHexString() : "") + ":" + (f.density != null ? f.density.toFixed(4) : (f.near | 0) + "-" + (f.far | 0)) : ""}|${r ? (+r.toneMappingExposure || 0).toFixed(2) : ""}`; };
  const hp0 = api.ctl && api.ctl.hp != null ? api.ctl.hp : null, live = []; for (const [id, m] of api.objects || []) { const t = [...(api.bp.props || []), ...(api.bp.structures || [])].find((q) => q.id === id); let meshes = 0; m.traverse((q) => { if (q.isMesh) meshes++; }); /* fixer 9: a thing that is not drawn yet is not an animal standing still */ if (t && meshes && /\b(creature|animal|goat|sheep|camel|horse|cow|dog|cat|pig|chicken|duck|deer|donkey)\b/.test(pkqText(t))) live.push({ id, m, p: null, moved: false }); }
  const pose = (m) => { let s = `${m.position.x.toFixed(2)},${m.position.z.toFixed(2)},${m.rotation.y.toFixed(2)},${m.userData.lifeTick || 0}`; let n = 0; m.traverse((b) => { if (b.isBone && n < 6) { s += b.quaternion.toArray().map((v) => v.toFixed(2)).join(","); n++; } }); return s; };
  for (const L of live) L.p = pose(L.m);
  let i = 0, last = look(), flips = [], worst = 0; const step = () => { i++; const now = look(); if (now !== last) { flips.push(i); last = now; } const h = heightOf(); if (rest > 0.5) worst = Math.max(worst, Math.abs(h - rest) / rest); for (const L of live) if (!L.moved && pose(L.m) !== L.p) L.moved = true;
    if (i < frames) return requestAnimationFrame(step);
    /* a look that changes and changes back within two frames is a flash */ const flash = flips.filter((f, k) => flips[k + 1] != null && flips[k + 1] - f <= 2).length; if (flash) { rep.checks.steady.pass = false; rep.checks.steady.faults.push(`${flash} single-frame changes of sky, fog or exposure`); }
    if (worst > 0.05) { rep.checks.body.pass = false; rep.checks.body.faults.push(`the hero's height changed by ${Math.round(worst * 100)} percent`); }
    if (hp0 != null && api.ctl.hp < hp0) { rep.checks.alive.pass = false; rep.checks.alive.faults.push(`the hero lost ${hp0 - api.ctl.hp} at the start`); }
    const still = live.filter((L) => !L.moved); if (still.length) { rep.checks.alive.pass = false; rep.checks.alive.faults.push(`${still.length} of ${live.length} animals stand still (${still.slice(0, 3).map((L) => L.id).join(", ")})`); }
    /* fixer 9: what the watch sees over the first seconds is the engine's own fault (a flash, a stretched hero, an animal that does not live), to be logged and fixed in the engine, never a notice with ids put in front of the creator */
    rep.engine = Object.values(rep.checks).flatMap((c) => c.faults); rep.left = []; if (rep.engine.length) { try { console.warn("[promis first minute] " + rep.engine.join("; ")); } catch (e) {} } if (done) done(rep); };
  requestAnimationFrame(step); }

/* the place's own sound under the day's: a river, wind in a canyon, the sea, a crowd, a hum, birds; made in the page from noise, so it needs no file.
   It starts with the first click or key, as browsers ask. */
function pkqAmbience(kind) { if (!kind || kind === "day" || kind === "cave" || typeof AudioContext === "undefined") return null; /* front SOUND: the sound engine plays the ambience when it is there */ if (typeof pkSndWorld === "function") return { kind, by: "sound", start() {}, stop() {} }; /* closer 9: the gate's choice stays readable; the sound engine plays it */ let ctx = null, started = false;
  const start = () => { if (started) return; started = true; try { ctx = new AudioContext(); const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0); let b = 0; for (let k = 0; k < len; k++) { b = (b + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[k] = kind === "river" || kind === "crowd" ? Math.random() * 2 - 1 : b * 3.5; }
      const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true; const f = ctx.createBiquadFilter(), g = ctx.createGain(); f.type = kind === "river" ? "bandpass" : kind === "hum" ? "lowpass" : "lowpass"; f.frequency.value = { river: 900, wind: 420, sea: 520, crowd: 700, hum: 120, birds: 2600 }[kind] || 600; f.Q.value = kind === "river" ? 0.6 : 0.4; g.gain.value = { river: 0.05, wind: 0.07, sea: 0.08, crowd: 0.025, hum: 0.05, birds: 0.012 }[kind] || 0.04;
      const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = kind === "sea" ? 0.09 : kind === "wind" ? 0.13 : 0.3; lg.gain.value = g.gain.value * 0.6; lfo.connect(lg); lg.connect(g.gain); lfo.start(); src.connect(f); f.connect(g); g.connect(ctx.destination); src.start(); } catch (e) { /* no sound here */ } };
  addEventListener("pointerdown", start, { once: true }); addEventListener("keydown", start, { once: true }); return { kind, stop() { try { ctx && ctx.close(); } catch (e) {} } }; }

/** wired by the blueprint world: the checks now, the watch over the first seconds, the report to the host page */
function pkFirstMinute(api, o = {}) { let rep = null; try { if (typeof pkqCriticOnBuild === "function") pkqCriticOnBuild(api); /* front Q2: blocks the critic set stay blocks; the page may ask for views and fixes */ } catch (e) {} try { rep = pkFirstMinuteNow(api, o); } catch (e) { rep = { at: "built", checks: {}, fixed: [], left: [`the first-minute check could not run: ${String(e && e.message || e).slice(0, 80)}`] }; }
  api.firstMinute = () => rep; api.firstMinuteCheck = (o2) => pkFirstMinuteNow(api, o2 || {}); api.firstMinuteWatch = (o2, cb) => pkFirstMinuteWatch(api, o2 || {}, cb); try { api.ambience = pkqAmbience(api.bp.ambience); } catch (e) {}
  const send = (r) => { try { (typeof parent !== "undefined" && parent !== globalThis ? parent : globalThis).postMessage({ type: "promis-first-minute", report: r }, "*"); } catch (e) {} };
  send(rep); if (o.watch !== false) pkFirstMinuteWatch(api, o, (w) => { rep.watch = w; rep.engine = w.engine || []; if (w.left && w.left.length) { rep.left = [...rep.left, ...w.left]; send(rep); } if (o.onWatch) o.onWatch(rep); });
  return rep; }
