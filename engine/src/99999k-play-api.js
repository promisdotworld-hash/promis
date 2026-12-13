/* FIX-PLAY: the start grace. For PK_PLAY_GRACE seconds after the game starts, and for a moment after the hero model swaps in, the hero
   takes no damage and the game cannot be lost: a hazard at the spawn or a lose check that runs before the hero stands must not end the game. */
const PK_PLAY_GRACE = 3, PK_SWAP_GRACE = 2.5;
function pkPlayGrace(clock) { if ((+clock || 0) < PK_PLAY_GRACE) return true; const at = +globalThis.__pkHeroSwapAt || 0; return at > 0 && (performance.now() - at) / 1000 < PK_SWAP_GRACE; }
globalThis.pkPlayGrace = pkPlayGrace;

/* ---------- the play API: a game's own code (CODER) ----------
   Owner's order: never templates, quality and creativity. Every game gets its OWN game code, written by the model for that one game, run after
   the world is built. This file is the API that code is written against: one object G with plain, safe calls over what the engine already has
   (world, hero, camera, input, things, enemies, shots, HUD, sound, effects, timers, win and lose). The code is a string (an async function
   body taking G); it is compiled here, so a syntax error never breaks the world, and every callback it registers is guarded: an error is
   reported to the Lab (promis-play-error) and a callback that keeps failing is switched off, never the game.
   The names of G must equal src/lib/creation/play-api.ts (PLAY_API), which the server's dry run and the model's reference use. */

const PK_PLAY_API_VERSION = 1;

function pkPlayReport(kind, err, where) {
  const msg = String((err && (err.stack || err.message)) || err || "error").slice(0, 400);
  try { (globalThis.__pkPlayErrors ||= []).push({ kind, where: where || "", msg }); } catch (e) {}
  try { if (typeof parent !== "undefined" && parent !== globalThis) parent.postMessage({ type: "promis-play-error", kind, where: where || "", message: msg }, "*"); } catch (e) {}
  try { console.warn("[promis-play]", kind, where || "", msg); } catch (e) {}
}

/** Builds G for one world. kit: the engine kit; W: what kit.blueprintWorld returned. */
/* the hero's hand: a weapon model (the world's own, or one of Promis's own from Spellshot by name: "starneedle", "sparkpistol", "bramblebow",
   "emberlance", "boltcaster", "mallet", "potlobber", "hexrepeater") is loaded and put in his right hand. Resolves true when he holds it. */
const PK_OWN_WEAPONS = { starneedle: "wand", sparkpistol: "pistol", bramblebow: "bow", emberlance: "spear", boltcaster: "rifle", mallet: "hammer", potlobber: "staff", hexrepeater: "smg", frostfiddle: "staff", thunderdrum: "staff", coinflinger: "pistol", blunderbloom: "shotgun" };
async function pkPlayHold(kit, W, ref, kind) { try { const h = W && W.hero; if (!h || !h.setWeapon) return false; if (!ref) { h.setWeapon(null); return true; }
    const own = PK_OWN_WEAPONS[String(ref).toLowerCase()], url = own ? LIB_BASE.replace(/\/library\/$/, "/games/spellshot/weapons/") + String(ref).toLowerCase() + ".glb" : String(ref), k = kind || own || "sword", cls = (typeof WEAPON_KINDS !== "undefined" && WEAPON_KINDS[k]) || "melee";
    const hg = h.group; let len = 0.8; try { hg.updateMatrixWorld(true); const hb = new THREE.Box3().setFromObject(hg), hh = Math.max(0.3, hb.max.y - hb.min.y); len = Math.max(0.35, Math.min(cls === "melee" ? hh * 0.6 : hh * 0.42, 1.4)); } catch (e) {}
    await kit.model(url, { height: len }); const tail = "/" + url.split("/").pop(), key = typeof MODELS !== "undefined" ? [...MODELS.entries()].find(([q, v]) => q.endsWith(tail) && v && v.gltf) : null; if (!key || W.hero !== h) return false;
    h.setWeapon({ kind: k, cls, model: { url: key[0], height: len } }); return true; } catch (e) { return false; } }
function pkPlayApi(kit, W, o = {}) {
  try { globalThis.__pkDefaultPowers = null; pkPlayApi.gave = false; pkPlayApi.armed = null; } catch (e) {} /* each game starts without another game's powers */
  const T3 = typeof THREE !== "undefined", scene = W && W.scene, stage = W && W.stage, ctl = W && W.ctl, cam = W && W.camera, phys = W && W.phys;
  const body = () => (ctl && ctl.body) || { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, onGround: true };
  const ground = (x, z, y) => { try { const g = phys && phys.groundAt ? phys.groundAt(x, z, y == null ? 1e4 : y) : 0; return isFinite(g) ? g : 0; } catch (e) { return 0; } };
  const loops = [], timers = [], keys = new Set(), edge = new Set(), handlers = { key: [], click: [], win: [], lose: [] };
  const mouse = { x: 0, y: 0, dx: 0, dy: 0, down: false, right: false, locked: false };
  const state = {}; let clock = 0, over = null, hud = null, alive = true;
  const guard = (fn, where) => { let bad = 0; return (...a) => { if (!alive || bad > 12) return; try { return fn(...a); } catch (e) { bad++; pkPlayReport("runtime", e, where); if (bad > 12) pkPlayReport("disabled", "a callback failed 12 times and was switched off", where); } }; };
  const ui = () => { if (hud) return hud; try { hud = kit.hud(stage, { accent: o.accent }); try { if (hud && hud.root && hud.root.classList) hud.root.classList.add("pk-play-hud"); } catch (e2) {} } catch (e) { hud = { text() {}, bar() {}, toast() {}, clear() {}, screen: async () => {} }; } return hud; };
  const snd = () => (typeof globalThis !== "undefined" && globalThis.__pkSound) || null;
  const mat = (c, e) => (T3 ? new THREE.MeshStandardMaterial({ color: c || "#cccccc", roughness: 0.6, metalness: 0.05, ...(e ? { emissive: e, emissiveIntensity: 0.8 } : {}) }) : null);
  const things = new Set(), enemies = new Set(), shots = new Set();

  /* input: keys by code (KeyW, Space, ShiftLeft, ArrowUp, Digit1), the mouse and touch as one pointer */
  const kd = (e) => { const c = e.code || e.key; if (!keys.has(c)) edge.add(c); keys.add(c); for (const h of handlers.key) h(c, true); };
  const ku = (e) => { const c = e.code || e.key; keys.delete(c); for (const h of handlers.key) h(c, false); };
  try { addEventListener("keydown", kd); addEventListener("keyup", ku); } catch (e) {}
  const el = stage && stage.el; const pd = (e) => { mouse.down = e.button !== 2; mouse.right = e.button === 2; for (const h of handlers.click) h(mouse); }, pu = () => { mouse.down = false; mouse.right = false; }, pm = (e) => { mouse.dx += e.movementX || 0; mouse.dy += e.movementY || 0; mouse.x = e.clientX || 0; mouse.y = e.clientY || 0; };
  try { if (el && el.addEventListener) { el.addEventListener("pointerdown", pd); addEventListener("pointerup", pu); addEventListener("pointermove", pm); } } catch (e) {}

  const V = (x, y, z) => ({ x: +x || 0, y: +y || 0, z: +z || 0 });
  const dist = (a, b) => Math.hypot((a.x || 0) - (b.x || 0), (a.y || 0) - (b.y || 0), (a.z || 0) - (b.z || 0));
  const dist2 = (a, b) => Math.hypot((a.x || 0) - (b.x || 0), (a.z || 0) - (b.z || 0));
  let seed = (o.seed || 7) >>> 0 || 7; const rand = (a = 0, b = 1) => { seed = (seed * 1664525 + 1013904223) >>> 0; return a + (seed / 4294967296) * (b - a); };

  /* the hero */
  let cupAt = 0; /* NO-CANDY: the cup circuit raced */
  const H = { hp: 100, maxHp: 100, armor: 0, iframes: 0, speedMul: 1, jumpMul: 1,
    get x() { return body().x; }, get y() { return body().y; }, get z() { return body().z; }, get onGround() { return !!body().onGround; },
    get yaw() { return ctl ? ctl.yaw || 0 : 0; }, pos() { const b = body(); return V(b.x, b.y, b.z); },
    forward() { const y = ctl ? ctl.yaw || 0 : 0; return V(Math.sin(y), 0, Math.cos(y)); },
    place(x, y, z) { try { if (ctl && ctl.place) ctl.place(x, y == null ? ground(x, z) + 0.2 : y, z); } catch (e) { pkPlayReport("api", e, "hero.place"); } },
    push(vx, vy, vz) { const b = body(); b.vx = (b.vx || 0) + (+vx || 0); b.vy = (b.vy || 0) + (+vy || 0); b.vz = (b.vz || 0) + (+vz || 0); if (vy > 0) b.onGround = false; },
    launch(vy) { const b = body(); b.vy = +vy || 12; b.onGround = false; },
    hurt(n, from) { if (over || H.iframes > 0 || pkPlayGrace(clock)) return; /* FIX-PLAY: no damage in the start grace or while the hero model swaps in */ const d = Math.max(0, (+n || 0) - H.armor); H.hp = Math.max(0, H.hp - d); H.iframes = 0.4; try { snd() && snd().play("hurt"); } catch (e) {} fx.flash("#ff3030", 0.18); if (from) { const dx = H.x - from.x, dz = H.z - from.z, l = Math.hypot(dx, dz) || 1; H.push((dx / l) * 6, 4, (dz / l) * 6); } if (H.hp <= 0) G.lose("You were defeated"); },
    heal(n) { H.hp = Math.min(H.maxHp, H.hp + (+n || 0)); },
    hold(ref, kind) { return pkPlayHold(kit, W, ref, kind); },
    act(name) { try { if (W.hero && typeof pkKitAct === "function") pkKitAct(W.hero, null, String(name)); } catch (e) {} },
    get model() { return W.hero || null; } };

  /* the camera: the world's play mode drives it; a game can change its kind, its distance, shake it or look at a point */
  let shake = 0, camMine = false, camMode = (ctl && ctl.view === "first") ? "first" : "third"; const CAMS = ["first", "third", "chase", "top", "side"];
  /* CODER2: the camera's kind in any world. first and third are the controller's own (first is the fps block's eyes when it is there);
     chase is third pulled in behind; top and side are laid over the controller's camera after it moved, each frame (camFrame below). */
  const camApi = { mode(m) { if (m == null) return camMode; m = String(m); if (m === "first") m = "third"; /* 12 Dec 2026: no first person view */ if (!CAMS.includes(m)) { pkPlayReport("api", "unknown camera mode " + m + " (first, third, chase, top, side)", "cam.mode"); return camMode; }
      try { if (W.playMode && W.playMode.setCamera) W.playMode.setCamera(m); } catch (e) { /* the controller below still changes */ }
      try { const P = globalThis.Promis; if (m === "first" && P && P.camera && P.camera.firstPerson) P.camera.firstPerson(W, true); else if (ctl) ctl.view = m === "first" ? "first" : "third";
        if (m !== "first" && ctl && ctl.view === "first") ctl.view = "third"; if (ctl) { ctl.camMode = m; if (m === "top" || m === "side") { ctl.camOwned = true; camMine = true; } else if (camMine) { ctl.camOwned = false; camMine = false; } } if (m === "chase" && ctl) { ctl.camDist = 5.5; ctl.dist = 5.5; } } catch (e) { pkPlayReport("api", e, "cam.mode"); }
      camMode = m; return camMode; },
    distance(d) { try { if (ctl) { ctl.camDist = +d; ctl.dist = +d; } } catch (e) {} }, fov(f) { try { if (cam) { cam.fov = +f; cam.updateProjectionMatrix(); } } catch (e) {} },
    shake(a = 0.3) { shake = Math.max(shake, +a || 0.3); }, get yaw() { return ctl ? ctl.yaw || 0 : 0; }, set yaw(v) { if (ctl) ctl.yaw = +v; }, get object() { return cam || null; } };
  const camFrame = () => { if (!cam || (camMode !== "top" && camMode !== "side")) return; const b = body(), C = kit && kit.cam; try { if (C && C[camMode]) C[camMode](cam, { x: b.x, y: b.y, z: b.z }, { smooth: 0.2 }); else if (camMode === "top") { cam.position.set(b.x, b.y + 20, b.z + 11); cam.lookAt(b.x, b.y, b.z); } else { cam.position.set(b.x, b.y + 2, b.z + 12); cam.lookAt(b.x, b.y + 1, b.z); } } catch (e) {} };

  /* things: boxes, balls, cylinders and models, solid or not, that the game moves, spins, hides and removes */
  function wrap(m0, solid, tag) { const t = { mesh: m0, tag: tag || "", solid: !!solid, data: {}, alive: true,
      get x() { return t.mesh ? t.mesh.position.x : 0; }, get y() { return t.mesh ? t.mesh.position.y : 0; }, get z() { return t.mesh ? t.mesh.position.z : 0; },
      move(x, y, z) { if (!t.mesh) return t; if (t.solid && phys && phys.remove) phys.remove(t.mesh); t.mesh.position.set(+x, y == null ? t.mesh.position.y : +y, +z); t.mesh.updateMatrixWorld(true); if (t.solid && phys && phys.add) phys.add(t.mesh); return t; },
      spin(dy) { if (t.mesh) t.mesh.rotation.y += +dy || 0; return t; }, scale(s) { if (t.mesh) t.mesh.scale.setScalar(+s || 1); return t; },
      color(c) { try { t.mesh && t.mesh.traverse((q) => { if (q.isMesh && q.material && q.material.color) q.material.color.set(c); }); } catch (e) {} return t; },
      show(v) { if (t.mesh) t.mesh.visible = v !== false; return t; },
      remove() { if (!t.alive) return; t.alive = false; try { if (t.standIn && t.standIn.parent) t.standIn.parent.remove(t.standIn); if (t.solid && phys && phys.remove) phys.remove(t.mesh); if (t.mesh && t.mesh.parent) t.mesh.parent.remove(t.mesh); } catch (e) {} things.delete(t); } };
    things.add(t); return t; }
  const prim = (geo, p = {}) => { if (!T3 || !scene) return wrap(null, false, p.tag); const m = new THREE.Mesh(geo, mat(p.color, p.glow ? p.color : null)); m.castShadow = true; m.receiveShadow = true; const y = p.y == null ? ground(+p.x || 0, +p.z || 0) + (p.h || p.r || 1) / 2 : +p.y; m.position.set(+p.x || 0, y, +p.z || 0); if (p.yaw) m.rotation.y = +p.yaw; scene.add(m); m.updateMatrixWorld(true); if (p.solid && phys && phys.add) phys.add(m); return wrap(m, p.solid, p.tag); };
  /* FIX-HERO: a model this world is still making (or one that failed to load) stands in as a block of its height in the game's colour, and is
     tried again every few seconds; once it loads it takes the block's place, where the block is now, with the same thing handle */
  const pkPlayHasMesh = (m) => { let n = 0; try { m && m.traverse((q) => { if (q.isMesh) n++; }); } catch (e) {} return n > 0; };
  /* Promis's own made things, by what they are: while a world's own model is still being made, the one of ours that fits stands in its place
   (a chest for a chest, a stall for a stall), never nothing and never a grey block. Matched on the model's name and the code's tag for it. */
const PK_OWN_PROPS = [["shattermoon/chest", /chest|treasure|loot|coffer|crate|strongbox/], ["shattermoon/barrels", /barrel|keg|cask|supplies|cargo/], ["shattermoon/lantern", /lantern|lamp|torch|light ?post/], ["shattermoon/market-stall", /stall|stand|booth|market|vendor|shop ?front|cart/], ["shattermoon/fountain", /fountain|well\b/], ["shattermoon/signpost", /sign|post\b|marker|waypoint/], ["shattermoon/crystals", /crystal|gem|shard|ore|mineral|relic|orb/], ["shattermoon/moonshard", /artifact|idol|totem|key ?stone|power ?core/], ["shattermoon/mushrooms", /mushroom|fungus|toadstool/], ["shattermoon/stone-arch", /arch|portal|gateway|ruin/], ["shattermoon/clock-gate", /gate|door|entrance/], ["shattermoon/fence", /fence|barrier|rail/], ["shattermoon/rock", /rock|boulder|stone/], ["shattermoon/bush", /bush|shrub|hedge/], ["shattermoon/tree-round", /tree|oak|sapling/], ["shattermoon/cottage", /house|home|cottage|hut|cabin/], ["shattermoon/tavern", /tavern|inn|pub|saloon/], ["shattermoon/windmill", /windmill|mill/], ["shattermoon/lighthouse", /lighthouse|beacon|tower/], ["shattermoon/bell-frame", /bell|gong/], ["spellshot/maps/boat", /boat|ship|sloop|raft|canoe/], ["spellshot/maps/tent", /tent|camp/], ["spellshot/maps/obelisk", /obelisk|pillar|monolith|statue/], ["spellshot/maps/cactus", /cactus/], ["spellshot/maps/palm", /palm/], ["kaizen/shrine", /shrine|altar|temple/], ["kaizen/lantern", /paper lantern|japanese lantern/]];
function pkOwnProp(words) { const t = String(words || "").toLowerCase().replace(/[-_./]/g, " "); for (const [ref, re] of PK_OWN_PROPS) if (re.test(t)) return LIB_BASE.replace(/\/library\/$/, "/games/") + ref + ".glb"; return null; }
function pkPlayLater(ref, p) { const h = p.height || 2, t = spawn.box({ ...p, w: Math.max(0.6, h * 0.6), d: Math.max(0.6, h * 0.6), h, color: p.color || "#7c7f88" }); t.later = true; if (t.mesh) t.mesh.visible = false; /* a model still being made is not shown as a grey block: it holds its place unseen and appears when it is ready */ let tries = 0;
    { const own = pkOwnProp(`${ref} ${p.tag || ""} ${p.name || ""}`); if (own && kit.model) kit.model(own, { height: h }).then((m) => { if (!t.alive || !t.later || !pkPlayHasMesh(m) || !t.mesh) return; m.position.set(t.mesh.position.x, t.mesh.position.y - h / 2, t.mesh.position.z); m.rotation.y = t.mesh.rotation.y; scene.add(m); t.standIn = m; }).catch(() => {}); }
    const tail = String(ref).split(/[/:]/).pop(); const again = async () => { if (!t.alive || ++tries > 40) return; try { try { for (const [k, v] of MODELS.entries()) if (v && v.failed && !v.retired && k.endsWith(tail)) MODELS.delete(k); } catch (e) { /* a fresh try is still made */ } const m = await kit.model(ref, { height: h }); if (!t.alive) return; if (!pkPlayHasMesh(m)) { setTimeout(again, 6000); return; }
        const old = t.mesh; m.position.set(old.position.x, old.position.y - h / 2, old.position.z); m.rotation.y = old.rotation.y; if (t.solid && phys && phys.remove) phys.remove(old); try { old.parent && old.parent.remove(old); if (t.standIn && t.standIn.parent) t.standIn.parent.remove(t.standIn); t.standIn = null; } catch (e) {} scene.add(m); m.updateMatrixWorld(true); t.mesh = m; t.later = false; if (t.solid && phys && phys.add) phys.add(m); if (t.onSwap) { try { t.onSwap(m); } catch (e) {} } } catch (e) { setTimeout(again, 6000); } };
    setTimeout(again, 6000); return t; }
  /* FIX-PLAY: the start stays clear. Live, a big white dome stood beside the hero and filled a third of the first view. A big thing placed
     on the spawn, or in the strip behind it where the camera hangs, is moved just out of the way (small markers and pickups stay). */
  const clearStart = (p, size) => { try { if (!(size >= 1) || p.y != null && +p.y > 3) return p; const s = (W.bp && W.bp.spawn) || null; if (!s) return p; const yaw = +s.yaw || 0, fx = Math.sin(yaw), fz = Math.cos(yaw);
      let x = +p.x || 0, z = +p.z || 0; const half = size / 2, R = 2.2 + half; let dx = x - s.x, dz = z - s.z, d = Math.hypot(dx, dz);
      if (d < R) { if (d < 0.01) { dx = -fz; dz = fx; d = 1; } x = s.x + (dx / d) * R; z = s.z + (dz / d) * R; dx = x - s.x; dz = z - s.z; }
      const back = -(dx * fx + dz * fz), side = dx * fz - dz * fx, W2 = 1.3 + half; /* behind the hero, where the third person camera hangs */
      if (back > 0 && back < 5.5 && Math.abs(side) < W2) { const k = (side >= 0 ? 1 : -1) * W2; x = s.x - fx * back + fz * k; z = s.z - fz * back - fx * k; }
      if (x !== +p.x || z !== +p.z) return { ...p, x, z }; } catch (e) { /* keep the code's own place */ } return p; };
  const spawn = {
    box(p = {}) { p = clearStart(p, Math.max(+p.w || 1, +p.d || 1)); return prim(T3 ? new THREE.BoxGeometry(p.w || 1, p.h || 1, p.d || 1) : null, { ...p, h: p.h || 1 }); },
    ball(p = {}) { return prim(T3 ? new THREE.SphereGeometry(p.r || 0.5, 20, 14) : null, { ...p, h: (p.r || 0.5) * 2 }); },
    cylinder(p = {}) { p = clearStart(p, (+p.r || 0.5) * 2); return prim(T3 ? new THREE.CylinderGeometry(p.r || 0.5, p.r || 0.5, p.h || 1, 20) : null, p); },
    async model(ref, p = {}) { p = clearStart(p, (+p.height || 2) * 0.7); try { const m = await kit.model(ref, { height: p.height || 2 }); if (!pkPlayHasMesh(m)) return pkPlayLater(ref, p); m.position.set(+p.x || 0, p.y == null ? ground(+p.x || 0, +p.z || 0) : +p.y, +p.z || 0); if (p.yaw) m.rotation.y = +p.yaw; scene.add(m); m.updateMatrixWorld(true); if (p.solid && phys && phys.add) phys.add(m); return wrap(m, p.solid, p.tag); } catch (e) { pkPlayReport("api", e, "spawn.model"); return pkPlayLater(ref, p); } },
    light(p = {}) { if (!T3 || !scene) return wrap(null); const l = new THREE.PointLight(p.color || "#ffd9a0", p.power || 30, p.range || 18, 2); l.position.set(+p.x || 0, p.y == null ? ground(+p.x || 0, +p.z || 0) + 3 : +p.y, +p.z || 0); scene.add(l); return wrap(l, false, p.tag); } };

  /* enemies: a body with health and a brain (chase, patrol, turret, flee, still) that hurts the hero on touch or shoots at range */
  function enemy(p = {}) { const e = wrap(null, false, p.tag || "enemy"); things.delete(e); const h = p.h || 1.8;
    const base = spawn.cylinder({ x: p.x, z: p.z, r: p.r || 0.45, h, color: p.color || "#b03a3a", tag: e.tag }); things.delete(base); e.mesh = base.mesh;
    /* an enemy is never a bare red cylinder: until (or unless) the game gives it a model of its own it wears one of Promis's own foes
       (from Shattermoon), picked by its size and its place so the same enemy is the same foe on every load */
    const ownFoe = () => { try { const big = h >= 3 || (p.hp || 30) >= 150, small = h < 1.2, pool = big ? ["golem", "gnash", "tyrant"] : small ? ["slime", "beetle", "bat"] : ["goblin", "goblin", "beetle", "slime"], k = Math.abs(Math.round((+p.x || 0) * 7 + (+p.z || 0) * 13)) % pool.length; return LIB_BASE.replace(/\/library\/$/, "/games/shattermoon/chars/") + pool[k] + ".glb"; } catch (er) { return null; } };
    const wearOwn = () => { const ref = ownFoe(); if (!ref || !kit || !kit.model) return; if (e.mesh) e.mesh.visible = false; kit.model(ref, { height: h }).then((m) => { if (!e.alive || !pkPlayHasMesh(m) || e.own === false) { if (e.mesh && e.own !== false) e.mesh.visible = true; return; } const o2 = e.mesh; m.position.set(e.x, ground(e.x, e.z), e.z); scene.add(m); e.mesh = m; e.own = true; try { o2 && o2.parent && o2.parent.remove(o2); } catch (er) {} }).catch(() => { if (e.mesh) e.mesh.visible = true; }); };
    Object.assign(e, { hp: p.hp || 30, maxHp: p.hp || 30, speed: p.speed == null ? 3 : +p.speed, damage: p.damage == null ? 10 : +p.damage, brain: p.brain || "chase", range: p.range || 18, reach: p.reach || 1.4, fireEvery: p.fireEvery || 1.6, cool: rand(0, 1), home: V(p.x, 0, p.z), patrolR: p.patrolR || 8, ang: rand(0, 6.28), onDie: p.onDie ? guard(p.onDie, "enemy.onDie") : null, onHit: p.onHit ? guard(p.onHit, "enemy.onHit") : null, flash: 0 });
    e.hit = (n, from) => { if (!e.alive) return; e.hp -= +n || 0; e.flash = 0.12; try { snd() && snd().play("hit"); } catch (er) {} if (e.onHit) e.onHit(e, n); if (from) { const dx = e.x - from.x, dz = e.z - from.z, l = Math.hypot(dx, dz) || 1; e.move(e.x + (dx / l) * 0.6, null, e.z + (dz / l) * 0.6); } if (e.hp <= 0) { e.alive = false; fx.burst(e.x, e.y + 0.6, e.z, p.color || "#ff5040", 24); try { snd() && snd().play("explode"); } catch (er) {} if (e.onDie) e.onDie(e); try { e.mesh && e.mesh.parent && e.mesh.parent.remove(e.mesh); } catch (er) {} enemies.delete(e); } };
    e.remove = () => { e.alive = false; try { e.mesh && e.mesh.parent && e.mesh.parent.remove(e.mesh); } catch (er) {} enemies.delete(e); };
    if (!p.model) wearOwn();
    if (p.model) spawn.model(p.model, { x: p.x, z: p.z, height: h }).then((t) => { if (!e.alive) { t.remove(); return; } things.delete(t); if (t.later) { wearOwn(); /* FIX-HERO: its model is still being made: the enemy keeps its body, and wears the model when it comes in */ if (t.mesh) t.mesh.visible = false; t.onSwap = (m) => { if (!e.alive) { try { m.parent && m.parent.remove(m); } catch (er) {} return; } m.position.copy(e.mesh.position); if (!e.own) m.position.y -= h / 2; e.own = false; const o2 = e.mesh; e.mesh = m; try { o2 && o2.parent && o2.parent.remove(o2); } catch (er) {} }; return; } const old = e.mesh; e.mesh = t.mesh; try { old && old.parent && old.parent.remove(old); } catch (er) {} }).catch(() => {});
    enemies.add(e);
    /* a game with enemies and a hero with no powers of his own: he gets Promis's own spells (the bar on 1-4, real fireballs, a dash, a shield, a heal), never bare hands */
    /* and something in his hand: the game's own weapon when it has one, otherwise Promis's own wand (it is held again when his own model takes over) */
    try { if (!pkPlayApi.armed && !(W && W.bp && W.bp.play && W.bp.play.weapon)) { pkPlayApi.armed = W && W.hero; pkPlayHold(kit, W, "starneedle"); } } catch (er) {}
    try { const L = W && W.life, PW = [{ kind: "fireball" }, { kind: "dash" }, { kind: "shield" }, { kind: "heal" }]; globalThis.__pkDefaultPowers = PW; /* a life laid later takes them too */
      if (!pkPlayApi.gave && !(L && L.powers)) { if (L && typeof L.givePowers === "function") { pkPlayApi.gave = true; L.givePowers(PW); } else if (W && typeof W.applyLife === "function" && !(L && L.hero && Array.isArray(L.hero.powers) && L.hero.powers.length)) { pkPlayApi.gave = true; W.applyLife({ ...(L && typeof L === "object" && !L.givePowers ? L : {}), hero: { ...((L && L.hero) || {}), powers: PW } }); } } } catch (er) {}
    return e; }
  try { globalThis.__pkPlayTargets = () => [...enemies].filter((e) => e.alive && e.mesh).map((e) => ({ x: e.x, y: ground(e.x, e.z), z: e.z, r: 0.6, h: 1.8, alive: true, name: e.tag, group: e.mesh, isBoss: false, hurt: (n = 22, fx, fz) => e.hit(n, fx != null ? { x: fx, z: fz } : null) })); } catch (er) {}
  function stepEnemies(dt) { if (pkPlayApi.armed && W && W.hero && W.hero !== pkPlayApi.armed) { pkPlayApi.armed = W.hero; pkPlayHold(kit, W, "starneedle"); } for (const e of [...enemies]) { if (!e.alive || !e.mesh) continue; const hx = H.x, hz = H.z, d = Math.hypot(hx - e.x, hz - e.z); let tx = e.x, tz = e.z;
      if (e.brain === "chase" && d < e.range * 2) { tx = hx; tz = hz; } else if (e.brain === "flee" && d < e.range) { tx = e.x - (hx - e.x); tz = e.z - (hz - e.z); } else if (e.brain === "patrol" || (e.brain === "chase" && d >= e.range * 2)) { e.ang += dt * (e.speed / Math.max(2, e.patrolR)); tx = e.home.x + Math.cos(e.ang) * e.patrolR; tz = e.home.z + Math.sin(e.ang) * e.patrolR; if (e.brain === "patrol" && d < e.range * 0.5) { tx = hx; tz = hz; } }
      if (e.brain !== "turret" && e.brain !== "still") { const dx = tx - e.x, dz = tz - e.z, l = Math.hypot(dx, dz); if (l > e.reach * 0.8) { const s = Math.min(l, e.speed * dt), nx = e.x + (dx / l) * s, nz = e.z + (dz / l) * s; e.mesh.position.set(nx, ground(nx, nz, e.y + 2) + (e.mesh.geometry && e.mesh.geometry.parameters && e.mesh.geometry.parameters.height ? e.mesh.geometry.parameters.height / 2 : 0), nz); e.mesh.rotation.y = Math.atan2(dx, dz); } }
      e.cool -= dt; if (d < e.reach && Math.abs(H.y - e.y) < 2.5 && e.cool <= 0 && e.damage > 0) { e.cool = 0.9; H.hurt(e.damage, e); }
      if ((e.brain === "turret" || p_shoots(e)) && d < e.range && e.cool <= 0) { e.cool = e.fireEvery; const l = d || 1; G.shoot({ x: e.x, y: e.y + 1.2, z: e.z, dx: (hx - e.x) / l, dy: 0, dz: (hz - e.z) / l, speed: 18, damage: e.damage, from: "enemy", color: "#ff6040" }); }
      if (e.flash > 0) { e.flash -= dt; } } }
  const p_shoots = (e) => !!e.shoots;

  /* shots: a glowing ball that flies, hits the first enemy (or the hero for enemy shots) in its path and bursts */
  function shoot(p = {}) { const s = { x: +p.x || H.x, y: p.y == null ? H.y + 1.3 : +p.y, z: +p.z || H.z, dx: +p.dx || 0, dy: +p.dy || 0, dz: +p.dz || 0, speed: p.speed || 30, damage: p.damage == null ? 10 : +p.damage, from: p.from || "hero", life: p.life || 2.5, r: p.r || 0.35, color: p.color || "#7fe7ff", onHit: p.onHit ? guard(p.onHit, "shot.onHit") : null, mesh: null };
    if (!p.dx && !p.dz && !p.dy && s.from === "hero") { const f = H.forward(); s.dx = f.x; s.dz = f.z; }
    const l = Math.hypot(s.dx, s.dy, s.dz) || 1; s.dx /= l; s.dy /= l; s.dz /= l;
    if (T3 && scene) { s.mesh = new THREE.Mesh(new THREE.SphereGeometry(s.r, 12, 8), new THREE.MeshBasicMaterial({ color: s.color })); s.mesh.position.set(s.x, s.y, s.z); scene.add(s.mesh); }
    try { snd() && snd().play(s.from === "hero" ? "zap" : "whoosh"); } catch (e) {} shots.add(s); return s; }
  function stepShots(dt) { for (const s of [...shots]) { s.life -= dt; const st = s.speed * dt; s.x += s.dx * st; s.y += s.dy * st; s.z += s.dz * st; if (s.mesh) s.mesh.position.set(s.x, s.y, s.z); let done = s.life <= 0 || s.y < ground(s.x, s.z, s.y + 1) - 0.2;
      if (!done && s.from === "hero") for (const e of enemies) { if (e.alive && Math.hypot(e.x - s.x, e.z - s.z) < 0.6 + s.r && s.y > e.y - 1.4 && s.y < e.y + 1.6) { e.hit(s.damage, s); if (s.onHit) s.onHit(e); done = true; break; } }
      if (!done && s.from !== "hero" && Math.hypot(H.x - s.x, H.z - s.z) < 0.5 + s.r && s.y > H.y && s.y < H.y + 2) { H.hurt(s.damage, s); done = true; }
      if (done) { if (s.life > 0) fx.burst(s.x, s.y, s.z, s.color, 10); try { s.mesh && s.mesh.parent && s.mesh.parent.remove(s.mesh); } catch (e) {} shots.delete(s); } } }

  /* effects */
  let flashEl = null, pkGlowTex = null; const fx = { burst(x, y, z, color, n) { try { kit.burst(scene, x, y, z, color || "#ffd24a", n || 18); } catch (e) {} }, shake(a) { camApi.shake(a); },
    flash(color = "#ffffff", s = 0.15) { try { if (!el) return; if (!flashEl) { flashEl = document.createElement("div"); flashEl.style.cssText = "position:absolute;inset:0;pointer-events:none;z-index:4;opacity:0;transition:opacity .2s"; el.appendChild(flashEl); } flashEl.style.background = color; flashEl.style.opacity = "0.35"; setTimeout(() => { if (flashEl) flashEl.style.opacity = "0"; }, (s || 0.15) * 1000); } catch (e) {} },
    slowmo(scale = 0.3, s = 0.4) { timeScale = scale; G.after(s, () => { timeScale = 1; }); },
    /* SURFACE: a laser, a tractor ray, a zip line of light: a bright core in a soft glow, from a to b. Returns { move(a, b), color(c), show(on), remove() } */
    beam(a, b, o = {}) { const T = THREE, col = new T.Color(o.color || "#ff2a4a"), w = Math.max(0.01, +o.width || 0.06), core = new T.Mesh(new T.CylinderGeometry(w, w, 1, 8, 1, true), new T.MeshBasicMaterial({ color: col.clone().lerp(new T.Color("#ffffff"), 0.55), toneMapped: false })), halo = new T.Mesh(new T.CylinderGeometry(w * 4, w * 4, 1, 10, 1, true), new T.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.28, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false })), g = new T.Group(); g.add(core); g.add(halo); g.userData.craft = "none"; g.userData.noSolid = true; core.raycast = halo.raycast = () => {};
      const up = new T.Vector3(0, 1, 0), d = new T.Vector3(), P = (p) => new T.Vector3(+p.x || 0, p.y != null ? +p.y : 1.2, +p.z || 0);
      const set = (p, q) => { const A = P(p), B = P(q); d.subVectors(B, A); const L = Math.max(0.01, d.length()); g.position.copy(A).addScaledVector(d, 0.5); g.quaternion.setFromUnitVectors(up, d.normalize()); g.scale.set(1, L, 1); };
      set(a || {}, b || {}); scene.add(g); let t = 0; const pulse = o.pulse !== false; G.every((dt) => { if (!g.parent) return; t += dt; if (pulse) halo.material.opacity = 0.22 + 0.1 * Math.sin(t * 18); });
      if (o.life > 0) G.after(+o.life, () => { if (g.parent) g.parent.remove(g); });
      return { move(p, q) { set(p, q); }, color(c) { col.set(c); halo.material.color.copy(col); core.material.color.copy(col).lerp(new T.Color("#ffffff"), 0.55); }, show(on) { g.visible = on !== false; }, remove() { if (g.parent) g.parent.remove(g); }, get alive() { return !!g.parent; } }; },
    /* SURFACE: a soft glow round a thing or a point (a coin's shine, a lamp, a pickup): a light halo that faces the camera. Returns { move(p), remove() } */
    glow(at, o = {}) { const T = THREE; if (!pkGlowTex) { const c = document.createElement("canvas"); c.width = c.height = 64; const x = c.getContext("2d"), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.35, "rgba(255,255,255,0.45)"); gr.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); pkGlowTex = new T.CanvasTexture(c); }
      const sp = new T.Sprite(new T.SpriteMaterial({ map: pkGlowTex, color: new T.Color(o.color || "#ffd24a"), transparent: true, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false })), k = +o.size || 1.6; sp.scale.set(k, k, k); sp.userData.craft = "none";
      const host = at && at.mesh && at.mesh.isObject3D ? at.mesh : null; if (host) { sp.position.set(0, +o.y || 0, 0); host.add(sp); } else { sp.position.set(+(at && at.x) || 0, at && at.y != null ? +at.y : 1, +(at && at.z) || 0); scene.add(sp); }
      let t = Math.random() * 6; if (o.pulse !== false) G.every((dt) => { t += dt; const s2 = k * (0.9 + 0.12 * Math.sin(t * 4)); sp.scale.set(s2, s2, s2); });
      return { move(p) { if (!host) sp.position.set(+p.x || 0, p.y != null ? +p.y : 1, +p.z || 0); }, remove() { if (sp.parent) sp.parent.remove(sp); } }; },
    /* CODER2: the world holds its breath for a moment when a blow lands */
    hitStop(sec = 0.07, scale = 0.05) { try { if (stage && stage.hitStop) stage.hitStop(+sec || 0.07, +scale || 0.05); else { timeScale = +scale || 0.05; G.after(+sec || 0.07, () => { timeScale = 1; }); } } catch (e) {} } };
  let timeScale = 1;


  /* CODER2: the toolbox blocks (STAGE-A/B/C: globalThis.Promis.*) as plain calls on G. Each passes the running world, the scene, the ground and
     the hero for you, steps what it made every frame, and reports a missing block to the Lab instead of throwing. */
  const steppers = []; const P = () => (typeof globalThis !== "undefined" && globalThis.Promis) || {};
  const block = (path, fn, own) => (...a) => { const p = P(), parts = path.split("."); let o = p; for (const k of parts) o = o && o[k]; if (!o) { pkPlayReport("api", "the " + path + " block is not in this engine", path); return null; } try { const r = fn(p, ...a); if (r && typeof r.step === "function" && !own) steppers.push(r); return r; } catch (e) { pkPlayReport("api", e, path); return null; } };
  const blastTargets = () => [...enemies].filter((e) => e.alive).map((e) => ({ get x() { return e.x; }, get y() { return e.y + 0.8; }, get z() { return e.z; }, r: 0.9, hit(d) { e.hit(d, { x: H.x, z: H.z }); } }));
  let shooter = null; let blastStepping = false;
  const blocks = {
    track: block("track", (p, o = {}) => p.track(o)),
    fps: { enable: block("fps.enable", (p, o = {}) => { shooter = p.fps.enable({ ...o, world: W }); return shooter; }, true /* the shooter steps itself */), spawn: block("enemy.spawn", (p, e = {}) => p.enemy.spawn(shooter || (W && W.fps), e), true), get shooter() { return shooter || (W && W.fps) || null; } },
    level: { plan: block("level.plan", (p, o = {}) => p.level.plan(o)), build: block("level.plan", (p, o = {}) => { const plan = p.level.plan(o); if (p.interior && p.interior.draw) plan.drawn = p.interior.draw({ world: W, interior: plan.interior, at: o.at }); return plan; }) },
    interior: { plan: block("interior.plan", (p, o = {}) => p.interior.plan(o)), draw: block("interior.draw", (p, o = {}) => p.interior.draw({ ...o, world: W })) },
    tower: { build: block("tower.build", (p, o = {}) => p.tower.build({ scene, phys, heightAt: (x, z) => ground(x, z), ...o })), layout: block("tower.layout", (p, o = {}) => p.tower.layout(o)) },
    planet: { build: block("planet.build", (p, o = {}) => p.planet.build({ scene, phys, ...o })) },
    flight: { enable: block("flight.enable", (p, o = {}) => p.flight.enable({ ctl, ...o })) },
    blast: { fire: block("blast.fire", (p, o = {}) => { blastStepping = true; const f = H.forward(); return p.blast.fire({ scene, from: { x: H.x + f.x, y: H.y + 1.3, z: H.z + f.z }, dir: f, heightAt: (x, z) => ground(x, z), targets: blastTargets(), ...o }); }),
      beam: block("blast.beam", (p, o = {}) => { blastStepping = true; const f = H.forward(); return p.blast.beam({ scene, from: { x: H.x + f.x, y: H.y + 1.3, z: H.z + f.z }, dir: f, targets: blastTargets(), ...o }); }) },
    aura: { charge: block("aura.charge", (p, o = {}) => p.aura.charge({ target: W && W.hero ? (W.hero.group || W.hero) : null, ...o })) },
    kits() { const k = {}; for (const n of ["kart", "race", "arena", "fighter", "obby", "horde", "western", "farm", "towers", "royale", "moba", "dungeon", "horror", "fps", "tower", "planet"]) if (W && W[n]) k[n] = W[n]; if (W && W.bp && W.bp.kit) k.name = W.bp.kit; return k; } };
  /* LIVE-FIX 12: players in one world. A thin, safe face over the world's session (99999f-session.js): who is here, a shared map the
     host keeps, and messages. Alone (no session, nobody joined) it still answers: one player, the host, a local map. */
  const SS = () => (W && W.session) || null, localNet = {};
  const net = {
    online() { const s = SS(); return !!(s && s.on); },
    host() { const s = SS(); return !s || !s.on || !!s.host; },
    id() { const s = SS(); return (s && s.id) || "me"; },
    players() { const s = SS(); try { return s && s.on && s.players ? s.players().map((p) => ({ id: p.id, name: p.name || "Player", x: +p.x || 0, y: +p.y || 0, z: +p.z || 0, yaw: +p.yaw || 0 })) : []; } catch (e) { return []; } },
    shared(k, v) { const s = SS(), c = s && s.on && s.core; if (arguments.length < 2) return c ? c.shared(String(k)) : localNet[String(k)]; if (c) return c.shared(String(k), v); localNet[String(k)] = v; return v; },
    send(t, d) { const s = SS(); try { if (s && s.on && s.core) s.core.all("g:" + String(t).slice(0, 40), d && typeof d === "object" ? d : { v: d }); } catch (e) { pkPlayReport("runtime", e, "net.send"); } },
    listen(t, f) { const s = SS(); if (!s || !s.core || typeof f !== "function") return () => {}; return s.core.on("g:" + String(t).slice(0, 40), (d, p) => { try { f(d, p && p.id); } catch (e) { pkPlayReport("runtime", e, "net.listen"); } }); },
  };
  const stepBlocks = (dt) => { for (const r of [...steppers]) { try { r.step(dt); } catch (e) { steppers.splice(steppers.indexOf(r), 1); pkPlayReport("runtime", e, "block.step"); } } if (blastStepping) { try { const p = P(); if (p.blast && p.blast.step) p.blast.step(dt); } catch (e) {} } };

  /* the game itself */
  /* ANIM: the hero's moves by name, and new moves written as key poses (engine/src/3n-anim.js) */
  const heroAnim = () => (W && W.hero && W.hero.anim) || null;
  const anim = { play(name, o = {}) { const h = heroAnim(); if (!h) { pkPlayReport("api", "this hero has no skeleton to animate", "anim.play"); return false; } const ok = h.play(String(name), o || {}); if (!ok) pkPlayReport("api", "no move named " + name + " (see G.anim.list())", "anim.play"); return ok; },
    define(spec) { const h = heroAnim(); if (!h) return { ok: false, errors: ["this hero has no skeleton to animate"] }; const r = h.define(spec); if (!r.ok) pkPlayReport("api", "anim.define: " + r.errors.join("; "), "anim.define"); return r; },
    list() { const h = heroAnim(); return h ? h.list() : []; } };
  const G = { version: PK_PLAY_API_VERSION, kit, world: W, THREE: T3 ? THREE : null, state, hero: H, cam: camApi, spawn, enemy, shoot, fx, ...blocks, anim, net,
    get time() { return clock; }, get over() { return over; }, enemies: () => [...enemies].filter((e) => e.alive), things: (tag) => [...things].filter((t) => t.alive && (!tag || t.tag === tag)),
    ground, dist, dist2, rand, near(a, b, r) { return dist2(a, b) <= r; },
    /* FIXIN: the places of the built world by name: G.room("Vault") gives { name, x, z, y, x0, x1, z0, z1, floor } (an inside world's room with its
       bounds and floor height, a city's or a land's named place as a circle); G.space gives { rooms, bounds, inside(x, z) }. Live, a game placed its
       lanes, cannon and booths up to 38 m out of a 35 m building because it knew no room. */
    room(name) { return pkPlayRoom(W, name); }, get space() { return pkPlaySpace(W); },
    /* NO-CANDY: a cup of circuits, one per world of the design (bp.cup): G.cup.list gives [{ name, theme, spawn }], G.cup.current the one
       raced, G.cup.go(nameOrIndex, { laps }) moves the race there (its course, the hero and the karts to its grid). */
    /* FIXLIVE40: the built-in kart race (when the world has one): the code reads laps, place and items here and sets the laps to its own rules,
       so the race and the game's HUD never disagree (live: "Lap 1/3" beside the code's "Varv 1/2"). Null when the world has no kart race. */
    get race() { const r = W && W.playMode && W.playMode.race; if (!r) return null; const R = r.state || {}; return { get lap() { return R.lap; }, get laps() { return r.laps; }, get place() { return R.place; }, get field() { return r.field ? r.field() : null; }, get item() { return R.item; }, get time() { return Math.max(0, (R.t || 0) - 3.2); }, get done() { return !!R.done; }, get started() { return !(R.count > 0); }, setLaps(n) { try { return r.setLaps(n); } catch (e) { pkPlayReport("api", e, "race.setLaps"); return null; } } }; },
    cup: { get list() { return ((W && W.bp && W.bp.cup) || []).map((c, i) => ({ name: c.name, theme: c.theme, index: i, spawn: c.spawn })); }, get current() { return cupAt; },
      go(which, o = {}) { const L = (W && W.bp && W.bp.cup) || []; const i = typeof which === "number" ? which : L.findIndex((c) => String(c.name).toLowerCase() === String(which).toLowerCase()); const c = L[i]; if (!c) { pkPlayReport("api", "no cup track " + which, "cup.go"); return false; }
        try { cupAt = i; if (W.bp) W.bp.spawn = { ...(W.bp.spawn || {}), x: c.spawn.x, z: c.spawn.z, yaw: c.spawn.yaw };
          if (W.playMode && W.playMode.set) W.playMode.set({ course: { points: c.points, laps: o.laps || 3 } }); else if (W.playMode && W.playMode.setCourse) W.playMode.setCourse({ points: c.points, laps: o.laps || 3 });
          if (ctl && ctl.place) ctl.place(c.spawn.x, ground(c.spawn.x, c.spawn.z) + 0.3, c.spawn.z); return true; } catch (e) { pkPlayReport("api", e, "cup.go"); return false; } } },
    input: { down: (c) => keys.has(c), pressed: (c) => edge.has(c), axis() { const x = (keys.has("KeyD") || keys.has("ArrowRight") ? 1 : 0) - (keys.has("KeyA") || keys.has("ArrowLeft") ? 1 : 0), z = (keys.has("KeyW") || keys.has("ArrowUp") ? 1 : 0) - (keys.has("KeyS") || keys.has("ArrowDown") ? 1 : 0); return { x, z }; }, mouse, onKey(fn) { handlers.key.push(guard(fn, "input.onKey")); }, onClick(fn) { handlers.click.push(guard(fn, "input.onClick")); } },
    hud: { text(id, html, pos) { return ui().text(id, html, pos); }, bar(id, v, pos, label, color) { return ui().bar(id, Math.max(0, Math.min(1, +v || 0)), pos, label, color); }, toast(msg, ms, pos) { return ui().toast(String(msg), ms, pos); }, big(msg, ms = 1600) { return ui().toast(String(msg), ms, "c"); }, clear(id) { return ui().clear(id); }, screen(p) { return ui().screen ? ui().screen(p || {}) : Promise.resolve(); } },
    sound: { play(name) { try { const s = snd(); if (s && s.play) s.play(String(name)); } catch (e) {} }, music(name, vol) { try { kit.music(name, vol); } catch (e) {} } },
    every(fn) { const f = guard(fn, "every"); loops.push(f); return () => { const i = loops.indexOf(f); if (i >= 0) loops.splice(i, 1); }; },
    after(s, fn) { timers.push({ at: clock + (+s || 0), fn: guard(fn, "after") }); },
    repeat(s, fn) { const t = { every: Math.max(0.05, +s || 1), at: clock + Math.max(0.05, +s || 1), fn: guard(fn, "repeat") }; timers.push(t); return () => { t.dead = true; }; },
    win(msg) { if (over) return; over = "win"; try { snd() && snd().play("levelup"); } catch (e) {} ui().toast(String(msg || "You win!"), 4000, "c"); for (const h of handlers.win) h(msg); try { parent.postMessage({ type: "promis-play-over", result: "win" }, "*"); } catch (e) {} },
    lose(msg) { if (over) return; if (pkPlayGrace(clock)) { /* FIX-PLAY: the live factory said "You were defeated" the moment Play began; a lose in the first seconds or during the hero swap is the code misfiring, not the player failing */ if (H.hp <= 0) H.hp = H.maxHp || 1; pkPlayReport("early-lose", String(msg || "lose"), "G.lose"); return; } over = "lose"; ui().toast(String(msg || "Game over"), 4000, "c"); for (const h of handlers.lose) h(msg); try { parent.postMessage({ type: "promis-play-over", result: "lose" }, "*"); } catch (e) {} timers.push({ at: clock + 4, fn: () => { if (over === "lose") { G.restart(); ui().toast("Try again!", 1800, "c"); } } }); /* 12 Dec 2026 (the owner: "JAG ÄR JU FAN FAST"): a lost game the code never restarts brings the hero back after 4 s instead of leaving him frozen */ },
    onWin(fn) { handlers.win.push(guard(fn, "onWin")); }, onLose(fn) { handlers.lose.push(guard(fn, "onLose")); },
    restart() { over = null; H.hp = H.maxHp; const s = (W.bp && W.bp.spawn) || { x: 0, z: 0 }; H.place(s.x, null, s.z); },
    stop() { alive = false; if (camMine && ctl) { ctl.camOwned = false; camMine = false; } } };

  /* one frame: timers, the game's loops, enemies, shots, the camera shake; input edges cleared last */
  const frame = (dt) => { if (!alive) return; if (globalThis.__pkLabView && globalThis.__pkLabView !== "play") return; /* FIX-PLAY: the game ran on while the Lab showed the overview, and the hazards killed the unattended hero before anyone pressed Play */ dt = Math.min(0.1, Math.max(0, +dt || 0.016)) * timeScale; clock += dt; if (H.iframes > 0) H.iframes -= dt;
    for (const t of [...timers]) { if (t.dead || clock < t.at) continue; t.fn(G); if (t.every) t.at += t.every; else timers.splice(timers.indexOf(t), 1); }
    for (const f of [...loops]) f(dt, G); stepEnemies(dt); stepShots(dt); stepBlocks(dt); camFrame();
    if (shake > 0 && cam) { cam.position.x += (rand() - 0.5) * shake; cam.position.y += (rand() - 0.5) * shake; shake = Math.max(0, shake - dt * 2.5); }
    edge.clear(); mouse.dx = 0; mouse.dy = 0; };
  G.__frame = frame;
  if (stage && stage.loop && o.loop !== false) stage.loop((dt) => frame(dt));
  return G; }

/** Compiles a game's code (an async function body taking G) and runs it once; returns { ok, G, error }. Never throws. */
/* LF9: a game whose own code runs owns the screen. Every built-in panel steps aside (the kit key strip, a kit's status line, the world-life
   score and time, the first-play card, the tower floor line), by one class on the page, so a panel made later steps aside too. The code's
   own HUD (marked pk-play-hud) stays. Live: a cooking game's "Sunset" bar sat under a farm status line, a second score and the kit keys. */
const PK_PLAY_HIDES = ".pk-kit-keys,.pk-kit-help,.pk-kit-taps,.pk-kit-status,.pk-wl-hud,.pk-play,.pk-tower-floor,.pk-rules,.pkm-hud [data-k=\"hint\"]"; /* LF11: the world's own rules game card (a quest of gathering and feeding, live over a cooking game) and the walk hint step aside too */
function pkPlayOwnsScreen(on) { if (typeof document === "undefined" || !document.documentElement) return; const de = document.documentElement;
  try { if (on) { if (de.classList) de.classList.add("pk-code-owns"); if (!document.getElementById("pk-code-owns-css") && document.createElement && (document.head || document.body)) { const st = document.createElement("style"); st.id = "pk-code-owns-css"; st.textContent = PK_PLAY_HIDES.split(",").map((s) => "html.pk-code-owns " + s).join(",") + "{display:none!important}"; (document.head || document.body).appendChild(st); } } else if (de.classList) de.classList.remove("pk-code-owns"); } catch (e) {} }
async function pkRunPlay(kit, W, src, o = {}) {
  let fn = null; const code = String(src || "").replace(/^\s*export\s+default\s+async\s+function\s*\w*\s*\(\s*G\s*\)\s*\{([\s\S]*)\}\s*;?\s*$/, "$1");
  try { const AF = Object.getPrototypeOf(async function () {}).constructor; fn = new AF("G", code); } catch (e) { pkPlayReport("syntax", e, "compile"); return { ok: false, G: null, error: String(e && e.message) }; }
  const G = pkPlayApi(kit, W, o);
  try { pkPlayOwnsScreen(true); } catch (e) {}
  try { globalThis.__pkPlayHud = true; /* MAIN: the built-in panels (hearts, goal rows, the tower floor line) step aside for the HUD this code draws */ } catch (e) {}
  try { await fn(G); try { parent.postMessage({ type: "promis-play-ready" }, "*"); } catch (e) {} return { ok: true, G, error: null }; } catch (e) { try { globalThis.__pkPlayHud = false; pkPlayOwnsScreen(false); } catch (e2) {} pkPlayReport("start", e, "start"); return { ok: false, G, error: String(e && e.message) }; } }

try { globalThis.pkPlayOwnsScreen = pkPlayOwnsScreen; globalThis.PK_PLAY_HIDES = PK_PLAY_HIDES; globalThis.pkRunPlay = pkRunPlay; globalThis.pkPlayApi = pkPlayApi; } catch (e) {}

/* FIXIN: the rooms and places of a built world, from its blueprint (space-built rooms first, then its named places) */
function pkPlaySpace(W) {
  const bp = (W && W.bp) || {}, list = [];
  for (const r of bp.rooms || []) list.push({ name: String(r.name), x: +r.x, z: +r.z, y: +r.y || 0, floor: r.floor || 0, x0: +r.x0, x1: +r.x1, z0: +r.z0, z1: +r.z1 });
  if (!list.length) for (const n of bp.named || []) { const r = +n.r || 6; list.push({ name: String(n.name), x: +n.x, z: +n.z, y: 0, floor: 0, x0: +n.x - r * 0.7, x1: +n.x + r * 0.7, z0: +n.z - r * 0.7, z1: +n.z + r * 0.7 }); }
  const b = bp.bounds || null;
  return { rooms: list, bounds: b, inside(x, z) { return !b || (x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1); } };
}
function pkPlayRoom(W, name) {
  const S = pkPlaySpace(W), q = String(name || "").toLowerCase().trim(); if (!q) return null;
  return S.rooms.find((r) => r.name.toLowerCase() === q) || S.rooms.find((r) => r.name.toLowerCase().includes(q) || q.includes(r.name.toLowerCase())) || null;
}
