/* ---------- five new kinds of game (12 Dec 2026, the owner: "vi måste kunna göra alla typer utav spel som är intressant") ----------
   Each is a kit like the farm or the horde: the server names it (bp.kit) with a small plan (bp.stealth, bp.soccer, bp.builder, bp.flight,
   bp.survival) and the world lays everything out here at run time, on level ground it measures itself, away from the start, so a world of
   any look becomes that game. Every action has a key and, on a phone, a button (the kit's tap keys). Original content only.
     stealth   sneak past patrolling guards with lanterns, take the intel, reach the way out; seen too long and you start again at the last cache
     soccer    a pitch laid on the flattest ground near the start, a ball with real bounce, two teams of three, first to three or the clock
     builder   a town from nothing: place houses, farms, mills, quarries and markets; they make wood, stone, food and gold; grow to a city
     flight    a sky course of rings and stars, flown against the clock (the play mode flies the hero)
     survival  gather wood, stone and berries, build a fire and walls, keep fed and warm, and live through the nights when the creatures come */

function pkNkRng(seed) { let s = (seed >>> 0) || 1; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
/** how uneven the land is in a ring of radius r round (x, z) */
function pkNkRough(H, x, z, r) { let hi = -1e9, lo = 1e9; for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2; for (const f of [0.5, 1]) { const v = H(x + Math.cos(a) * r * f, z + Math.sin(a) * r * f); if (v > hi) hi = v; if (v < lo) lo = v; } } const c = H(x, z); return Math.max(hi, c) - Math.min(lo, c); }
/** a level spot dmin..dmax from (fx, fz), inside the world, clear of the spots in avoid ([{x, z, r}]); the most level one tried wins */
function pkNkSpot(H, bp, fx, fz, dmin, dmax, r, rnd, avoid = [], tries = 60) {
  const half = (+bp.size || 240) / 2 - r - 6, lvl = bp.water && Number.isFinite(+bp.water.level) ? +bp.water.level : -1e9; let best = null, bs = 1e9;
  for (let t = 0; t < tries; t++) { const a = rnd() * Math.PI * 2, d = dmin + rnd() * (dmax - dmin), x = fx + Math.cos(a) * d, z = fz + Math.sin(a) * d;
    if (Math.abs(x) > half || Math.abs(z) > half) continue; if (H(x, z) < lvl + 0.5) continue; if (avoid.some((q) => Math.hypot(q.x - x, q.z - z) < (q.r || 0) + r)) continue;
    const s = pkNkRough(H, x, z, r); if (s < bs) { bs = s; best = { x, z, rough: s }; } if (s < 0.4) break; }
  return best || { x: fx + dmin, z: fz, rough: 9 };
}
const pkNkMat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: o.r ?? 0.7, metalness: o.m ?? 0, emissive: o.e || "#000000", emissiveIntensity: o.ei ?? 0, transparent: !!o.t, opacity: o.t ?? 1, depthWrite: o.t ? false : true });
/** a small stylized person (for guards, players, townsfolk) in two colours, about 1.8 m tall */
function pkNkPerson(c1, c2, o = {}) { const g = new THREE.Group(), skin = pkNkMat(o.skin || "#e8b48f"), m1 = pkNkMat(c1), m2 = pkNkMat(c2);
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.34, 0.62, 4, 10), m1); body.position.y = 1.05; g.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.27, 14, 12), skin); head.position.y = 1.72; g.add(head);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.29, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), m2); cap.position.y = 1.76; g.add(cap);
  for (const s of [-1, 1]) { const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.42, 3, 8), m2); leg.position.set(s * 0.15, 0.36, 0); g.add(leg); g.userData["leg" + s] = leg; const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.42, 3, 8), m1); arm.position.set(s * 0.44, 1.1, 0); g.add(arm); g.userData["arm" + s] = arm; }
  g.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; m.userData.prim = true; } });
  /* a real rigged figure from the CC0 library takes over once it has loaded (the shapes stand in until then); a ring at the feet keeps the team colour */
  if (o.ring) { const r = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.6, 24), pkNkMat(o.ring, { e: o.ring, ei: 0.8 })); r.rotation.x = -Math.PI / 2; r.position.y = 0.04; g.add(r); }
  if (o.kit && o.model && typeof o.kit.character === "function") Promise.resolve(o.kit.character({ model: o.model, height: o.height || 1.8 })).then((ch) => { if (!ch || !ch.group) return; g.traverse((m) => { if (m.userData && m.userData.prim) m.visible = false; }); g.add(ch.group); g.userData.ch = ch; }).catch(() => {});
  return g; }
/** a static CC0 model in place of a shape once it loads */
function pkNkSwap(kit, g, model, height) { if (!kit || typeof kit.model !== "function" || !model) return; Promise.resolve(kit.model(model, { height })).then((m) => { if (!m || !m.children || !m.children.length) return; g.traverse((q) => { if (q.isMesh) q.visible = false; }); m.traverse((q) => { if (q.isMesh) { q.castShadow = true; q.receiveShadow = true; } }); g.add(m); }).catch(() => {}); }
/** walks a person: swings legs and arms by speed */
function pkNkStride(g, t, sp) { const ch = g.userData.ch; if (ch && ch.animate) { const dt = Math.max(0, Math.min(0.1, t - (g.userData.lt ?? t))); g.userData.lt = t; try { ch.animate(dt || 1 / 60, sp > 0.3 ? Math.min(1, sp / 7) : 0, 0, 0, {}); } catch (e) {} return; } const a = Math.sin(t * 9) * Math.min(1, sp / 4) * 0.7; for (const s of [-1, 1]) { const l = g.userData["leg" + s], r = g.userData["arm" + s]; if (l) l.rotation.x = a * s; if (r) r.rotation.x = -a * s * 0.8; } }
/** listens to the kit's keys (a phone's buttons send the same keys); never while typing */
function pkNkKeys(map) { const on = (e) => { if (e.repeat) return; const tg = e.target; if (tg && (tg.tagName === "INPUT" || tg.tagName === "TEXTAREA" || tg.isContentEditable)) return; const f = map[e.code]; if (f) { try { f(e); } catch (x) { console.warn("[promis-game] kit key", x); } } };
  if (typeof addEventListener === "function") addEventListener("keydown", on); return () => { try { removeEventListener("keydown", on); } catch (e) {} }; }
function pkNkHud(kit, stage, accent) { try { return kit && kit.hud ? kit.hud(stage, { accent: accent || "#ffd24a" }) : null; } catch (e) { return null; } }
const pkNkText = (hud, id, html, pos) => { if (hud && hud.text) hud.text(id, html, pos || "tr"); };
const pkNkToast = (hud, msg, ms) => { if (hud && hud.toast) hud.toast(msg, ms || 2200, "c"); };
const pkNkBar = (hud, id, v, label, pos, color) => { if (hud && hud.bar) hud.bar(id, v, pos || "tl", label, color); };
const pkNkEsc = (s) => String(s).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
function pkNkPlace(ctl, H, x, z, yaw) { const b = ctl && ctl.body; if (!b) return; if (yaw != null && typeof ctl.place === "function") { try { ctl.place(x, H(x, z) + 0.6, z, yaw); b.vx = b.vy = b.vz = 0; return; } catch (e) {} } b.x = x; b.z = z; b.y = H(x, z) + 0.6; b.vx = b.vy = b.vz = 0; }
function pkNkWin(hud, title, text) { try { if (hud && hud.screen) return hud.screen({ title, text, button: "Keep playing" }); } catch (e) {} return Promise.resolve(); }
function pkNkLoop(stage, f) { if (stage && stage.loop) stage.loop((dt) => { if (globalThis.__pkPlayHud) return; try { f(Math.min(0.1, dt || 0.016)); } catch (e) { console.warn("[promis-game] kit", e); } }); }

/* =============================== stealth =============================== */
function pkStealthWorld(o = {}) {
  const { kit, ctl, H, bp, scene, stage } = o, P = bp.stealth; if (!P || !ctl || !scene) return null;
  const rnd = pkNkRng(P.seed || 7), sp = bp.spawn || { x: 0, z: 0 }, body = ctl.body, nIntel = Math.max(2, Math.min(5, P.intel || 3)), nGuards = Math.max(3, Math.min(9, P.guards || 5));
  const used = [{ x: sp.x, z: sp.z, r: 14 }], intel = [], guards = [], hud = pkNkHud(kit, stage, "#7fd6ff");
  const W = { kind: "stealth", intel, guards, got: 0, crouch: false, alert: 0, caught: 0, won: false, exit: null, check: { x: sp.x, z: sp.z } };
  for (let i = 0; i < nIntel; i++) { const s = pkNkSpot(H, bp, sp.x, sp.z, 28 + i * 14, 50 + i * 16, 4, rnd, used); used.push({ ...s, r: 16 });
    const g = new THREE.Group(), crate = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.8, 0.8), pkNkMat("#5b4632")), doc = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.06, 0.42), pkNkMat("#e9f6ff", { e: "#7fd6ff", ei: 1.4 }));
    crate.position.y = 0.4; doc.position.y = 0.86; g.add(crate, doc); const glow = new THREE.PointLight("#7fd6ff", 6, 9); glow.position.y = 1.4; g.add(glow); g.position.set(s.x, H(s.x, s.z), s.z); scene.add(g); intel.push({ x: s.x, z: s.z, g, doc, taken: false }); }
  /* guards walk loops between points near the intel, each with a lantern cone that shows where it looks */
  for (let i = 0; i < nGuards; i++) { const base = intel[i % intel.length], pts = []; for (let k = 0; k < 3; k++) { const a = rnd() * Math.PI * 2, d = 8 + rnd() * 14; pts.push({ x: base.x + Math.cos(a) * d, z: base.z + Math.sin(a) * d }); }
    const g = pkNkPerson("#3d4656", "#1f242d", { kit, model: "cc0:soldier-male" }), cone = new THREE.Mesh(new THREE.ConeGeometry(Math.tan(0.62) * 15, 15, 24, 1, true), pkNkMat("#ffe9a6", { t: 0.12, e: "#ffe9a6", ei: 0.6 }));
    cone.rotation.x = -Math.PI / 2; cone.position.set(0, 1.1, 7.5); g.add(cone); const lamp = new THREE.PointLight("#ffd27a", 4, 8); lamp.position.set(0.4, 1.3, 0.4); g.add(lamp);
    g.position.set(pts[0].x, H(pts[0].x, pts[0].z), pts[0].z); scene.add(g); guards.push({ g, cone, pts, at: 0, x: pts[0].x, z: pts[0].z, yaw: 0, wait: rnd() * 2, sees: 0, t: rnd() * 10 }); }
  const ex = pkNkSpot(H, bp, sp.x, sp.z, 75, 105, 5, rnd, used), exit = new THREE.Group(), ring = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.18, 10, 40), pkNkMat("#9dffb0", { e: "#4dff8a", ei: 1.6 })), beam = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 40, 20, 1, true), pkNkMat("#4dff8a", { t: 0.1, e: "#4dff8a", ei: 0.8 }));
  ring.rotation.x = Math.PI / 2; ring.position.y = 0.2; beam.position.y = 20; exit.add(ring, beam); exit.position.set(ex.x, H(ex.x, ex.z), ex.z); exit.visible = false; scene.add(exit); W.exit = { x: ex.x, z: ex.z, g: exit };
  const hero = () => ctl.character && ctl.character.group;
  const draw = () => { pkNkText(hud, "st-goal", W.won ? "<b>Escaped.</b>" : W.got < intel.length ? `<b>Intel</b> ${W.got} / ${intel.length}<br>Stay out of the lantern light` : "<b>All intel taken.</b> Reach the green light", "tr"); pkNkBar(hud, "st-alert", W.alert, W.crouch ? "Seen (crouching)" : "Seen", "tl", W.alert > 0.6 ? "#ff5a4a" : "#ffd27a"); };
  const caught = () => { W.caught++; W.alert = 0; pkNkToast(hud, "Caught. Back to the last cache.", 2400); pkNkPlace(ctl, H, W.check.x, W.check.z); for (const q of guards) { q.at = 0; q.x = q.pts[0].x; q.z = q.pts[0].z; q.sees = 0; } };
  const take = () => { for (const it of intel) { if (it.taken || Math.hypot(it.x - body.x, it.z - body.z) > 2.6) continue; it.taken = true; it.doc.visible = false; W.got++; W.check = { x: it.x, z: it.z }; pkNkToast(hud, W.got < intel.length ? `Intel ${W.got} of ${intel.length}` : "All intel. Get out!", 2000); if (W.got >= intel.length) W.exit.g.visible = true; draw(); return; } };
  const off = pkNkKeys({ KeyC: () => { W.crouch = !W.crouch; const h = hero(); if (h) h.scale.y = W.crouch ? 0.72 : 1; draw(); }, KeyE: take });
  draw(); pkNkToast(hud, `Take the ${intel.length} intel without being seen`, 3200);
  pkNkLoop(stage, (dt) => {
    let seen = 0;
    for (const q of guards) { q.t += dt; q.at %= q.pts.length; const p = q.pts[q.at], dx = p.x - q.x, dz = p.z - q.z, d = Math.hypot(dx, dz);
      if (q.sees > 0.4) { const ax = body.x - q.x, az = body.z - q.z, ad = Math.hypot(ax, az) || 1; q.yaw = Math.atan2(ax, az); if (ad > 3) { q.x += (ax / ad) * 3.2 * dt; q.z += (az / ad) * 3.2 * dt; } }
      else if (q.wait > 0) { q.wait -= dt; q.yaw += Math.sin(q.t * 0.8) * dt * 0.8; }
      else if (d < 0.5) { q.at = (q.at + 1) % q.pts.length; q.wait = 1.5 + Math.random() * 2; }
      else { q.x += (dx / d) * 1.9 * dt; q.z += (dz / d) * 1.9 * dt; const want = Math.atan2(dx, dz); let dy = want - q.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); q.yaw += dy * Math.min(1, dt * 4); }
      q.g.position.set(q.x, H(q.x, q.z), q.z); q.g.rotation.y = q.yaw; pkNkStride(q.g, q.t, q.wait > 0 ? 0 : 2);
      /* sight: in range, inside the cone, eye to eye over the land */
      const vx = body.x - q.x, vz = body.z - q.z, vd = Math.hypot(vx, vz), range = W.crouch ? 9 : 15, ang = Math.abs(Math.atan2(Math.sin(Math.atan2(vx, vz) - q.yaw), Math.cos(Math.atan2(vx, vz) - q.yaw)));
      let see = vd < range && ang < 0.62; if (see) { for (let k = 1; k < 6; k++) { const f = k / 6, x = q.x + vx * f, z = q.z + vz * f; if (H(x, z) > Math.max(H(q.x, q.z), H(body.x, body.z)) + 1.4) { see = false; break; } } }
      if (vd < 1.6) see = true; q.sees = see ? Math.min(1, q.sees + dt * (1.6 - vd / range)) : Math.max(0, q.sees - dt * 0.4); seen = Math.max(seen, q.sees);
      q.cone.material.color.set(q.sees > 0.4 ? "#ff6a5a" : "#ffe9a6"); }
    W.alert = seen; if (seen >= 1) caught();
    for (const it of intel) if (!it.taken) it.doc.rotation.y += dt;
    if (W.exit.g.visible && !W.won) { W.exit.g.children[0].rotation.z += dt; if (Math.hypot(W.exit.x - body.x, W.exit.z - body.z) < 2.6) { W.won = true; draw(); pkNkWin(hud, "Escaped", `All intel taken, caught ${W.caught} time${W.caught === 1 ? "" : "s"}.`); } }
    draw(); });
  W.dispose = off; return W;
}

/* =============================== soccer =============================== */
function pkSoccerWorld(o = {}) {
  const { kit, ctl, H, bp, scene, stage, phys } = o, P = bp.soccer; if (!P || !ctl || !scene) return null;
  const rnd = pkNkRng(P.seed || 11), sp = bp.spawn || { x: 0, z: 0 }, body = ctl.body, L = 64, Wd = 40, hud = pkNkHud(kit, stage, "#9dff6a");
  const at = pkNkSpot(H, bp, sp.x, sp.z, 22, 60, 36, rnd, [], 90); let top = -1e9; for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) top = Math.max(top, H(at.x + (i / 4) * L * 0.55, at.z + (j / 4) * Wd * 0.55));
  const cx = at.x, cz = at.z, y0 = top + 0.12, pitch = new THREE.Group(); pitch.position.set(cx, 0, cz); scene.add(pitch);
  /* the pitch: a striped turf deck standing level over the land, lines, two goals with nets */
  const deck = new THREE.Mesh(new THREE.BoxGeometry(L + 8, 1, Wd + 8), pkNkMat("#3f8f3a")); deck.position.y = y0 - 0.5; deck.receiveShadow = true; pitch.add(deck);
  for (let i = 0; i < 8; i++) { const s = new THREE.Mesh(new THREE.PlaneGeometry(L / 8, Wd), pkNkMat(i % 2 ? "#4aa043" : "#3f9339")); s.rotation.x = -Math.PI / 2; s.position.set(-L / 2 + L / 16 + (i * L) / 8, y0 + 0.01, 0); s.receiveShadow = true; pitch.add(s); }
  const line = (w, d, x, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), pkNkMat("#ffffff")); m.rotation.x = -Math.PI / 2; m.position.set(x, y0 + 0.02, z); pitch.add(m); };
  line(L, 0.2, 0, -Wd / 2); line(L, 0.2, 0, Wd / 2); line(0.2, Wd, -L / 2, 0); line(0.2, Wd, L / 2, 0); line(0.2, Wd, 0, 0);
  { const c = new THREE.Mesh(new THREE.RingGeometry(5.8, 6, 48), pkNkMat("#ffffff")); c.rotation.x = -Math.PI / 2; c.position.y = y0 + 0.02; pitch.add(c); }
  const GW = 7.4, GH = 2.6, goals = [];
  for (const s of [-1, 1]) { const g = new THREE.Group(), post = pkNkMat("#f4f4f4", { r: 0.3 }); for (const z of [-GW / 2, GW / 2]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, GH, 10), post); p.position.set(0, GH / 2, z); g.add(p); }
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, GW, 10), post); bar.rotation.x = Math.PI / 2; bar.position.y = GH; g.add(bar);
    const net = new THREE.Mesh(new THREE.BoxGeometry(2, GH, GW), pkNkMat("#ffffff", { t: 0.25 })); net.position.set(s * 1, GH / 2, 0); g.add(net); g.position.set(s * L / 2, y0, 0); pitch.add(g); goals.push({ s, g }); }
  if (phys && phys.add) try { phys.add(deck); } catch (e) {}
  const ballM = new THREE.Mesh(new THREE.IcosahedronGeometry(0.36, 2), pkNkMat("#ffffff", { r: 0.4 })); { const patch = new THREE.Mesh(new THREE.IcosahedronGeometry(0.365, 0), pkNkMat("#1b1b1b", { r: 0.5 })); patch.material.wireframe = true; ballM.add(patch); } ballM.castShadow = true; scene.add(ballM);
  const ball = { x: 0, y: 0.36, z: 0, vx: 0, vy: 0, vz: 0 }, team = (c1, c2, side, n) => Array.from({ length: n }, (_, i) => { const g = pkNkPerson(c1, c2, { kit, model: i % 2 ? "cc0:casual-female" : "cc0:casual-male", ring: c1 }); scene.add(g); return { g, side, role: i === 0 ? "keeper" : "field", x: 0, z: 0, t: rnd() * 5, kickT: 0 }; });
  const mates = team("#2f7de1", "#16336a", -1, 2), foes = team("#e23b3b", "#5a1414", 1, 3), all = [...mates, ...foes];
  const W = { kind: "soccer", score: [0, 0], clock: 180, over: false, ball, kick: 0, pause: 0 };
  const toW = (x, z) => ({ x: cx + x, z: cz + z });
  const kickoff = (toward) => { Object.assign(ball, { x: 0, y: 0.36, z: 0, vx: 0, vy: 0, vz: 0 }); all.forEach((p, i) => { p.x = p.side * (p.role === "keeper" ? L / 2 - 2 : 8 + (i % 3) * 6); p.z = ((i % 3) - 1) * 8; }); const w = toW(-10, 0); pkNkPlace(ctl, () => y0, w.x, w.z, Math.PI / 2 /* facing the ball and the red goal */); W.pause = 1.2; void toward; };
  kickoff(1);
  const draw = () => { const m = Math.max(0, Math.ceil(W.clock)); pkNkText(hud, "sc", `<b style="color:#6fb2ff">Blue ${W.score[0]}</b> : <b style="color:#ff7a6a">${W.score[1]} Red</b><br>${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`, "tc"); };
  const kickFrom = (x, z, dirx, dirz, power, lift) => { const l = Math.hypot(dirx, dirz) || 1; ball.vx = (dirx / l) * power; ball.vz = (dirz / l) * power; ball.vy = lift; };
  const playerKick = () => { const px = body.x - cx, pz = body.z - cz; if (Math.hypot(ball.x - px, ball.z - pz) > 2.4) return; const h = ctl.character && ctl.character.group, yaw = h ? h.rotation.y : 0; let dx = Math.sin(yaw), dz = Math.cos(yaw); const gx = L / 2 - px, gz = -pz; const toGoal = Math.atan2(gx, gz), my = Math.atan2(dx, dz); if (Math.abs(Math.atan2(Math.sin(toGoal - my), Math.cos(toGoal - my))) < 0.5) { dx = gx; dz = gz + (Math.random() - 0.5) * 4; } kickFrom(px, pz, dx, dz, 19, 3.2); if (typeof kit.sfx === "function") try { kit.sfx("hit"); } catch (e) {} };
  const off = pkNkKeys({ KeyF: playerKick });
  draw(); pkNkToast(hud, "First to three. F kicks toward the red goal", 3000);
  pkNkLoop(stage, (dt) => {
    if (W.over) return; if (W.pause > 0) { W.pause -= dt; } else W.clock -= dt; draw();
    if (W.clock <= 0) { W.over = true; const [a, b] = W.score; pkNkWin(hud, a > b ? "You win" : a < b ? "Red wins" : "A draw", `Blue ${a} : ${b} Red`); return; }
    /* the ball: gravity, bounce, rolling friction, the side lines bounce it back in */
    ball.vy -= 18 * dt; ball.x += ball.vx * dt; ball.y += ball.vy * dt; ball.z += ball.vz * dt; if (ball.y < 0.36) { ball.y = 0.36; ball.vy = Math.abs(ball.vy) > 1.5 ? -ball.vy * 0.45 : 0; const f = Math.max(0, 1 - dt * 0.9); ball.vx *= f; ball.vz *= f; }
    if (Math.abs(ball.z) > Wd / 2) { ball.z = Math.sign(ball.z) * Wd / 2; ball.vz *= -0.6; }
    if (Math.abs(ball.x) > L / 2) { if (Math.abs(ball.z) < GW / 2 && ball.y < GH) { const blue = ball.x > 0; W.score[blue ? 0 : 1]++; pkNkToast(hud, blue ? "GOAL! Blue scores" : "Red scores", 2200); if (typeof kit.sfx === "function") try { kit.sfx("coin"); } catch (e) {} if (W.score[0] >= 3 || W.score[1] >= 3) { W.clock = 0; } kickoff(blue ? -1 : 1); return; } ball.x = Math.sign(ball.x) * L / 2; ball.vx *= -0.6; }
    /* the player pushes the ball by running into it (dribbling) */
    const px = body.x - cx, pz = body.z - cz, pd = Math.hypot(ball.x - px, ball.z - pz); if (pd < 0.9 && ball.y < 1) { const ux = (ball.x - px) / (pd || 1), uz = (ball.z - pz) / (pd || 1), v = Math.max(3, Math.hypot(body.vx || 0, body.vz || 0) * 1.15); ball.vx = ux * v; ball.vz = uz * v; }
    if (Math.abs(px) > L / 2 + 3 || Math.abs(pz) > Wd / 2 + 3) { /* off the pitch: nothing to hold the player, they just walk */ }
    /* the others: the keeper keeps the line, the field players go for the ball and shoot at the other goal */
    for (const p of all) { p.t += dt; p.kickT -= dt; let tx, tz, spd = 5.2;
      if (p.role === "keeper") { tx = p.side * (L / 2 - 1.5); tz = Math.max(-GW / 2 + 0.5, Math.min(GW / 2 - 0.5, ball.z)); spd = 4.5; }
      else { const near = all.filter((q) => q.side === p.side && q.role !== "keeper").sort((a, b) => Math.hypot(a.x - ball.x, a.z - ball.z) - Math.hypot(b.x - ball.x, b.z - ball.z))[0]; if (near === p) { tx = ball.x + p.side * 0.6; tz = ball.z; } else { tx = ball.x + p.side * 9; tz = Math.max(-Wd / 2 + 3, Math.min(Wd / 2 - 3, ball.z + (p.t % 2 > 1 ? 7 : -7))); spd = 4; } }
      const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz); if (d > 0.3 && W.pause <= 0) { const v = Math.min(spd, d * 3); p.x += (dx / d) * v * dt; p.z += (dz / d) * v * dt; p.g.rotation.y = Math.atan2(dx, dz); }
      if (W.pause <= 0 && p.kickT <= 0 && Math.hypot(ball.x - p.x, ball.z - p.z) < 1.1 && ball.y < 1.2) { p.kickT = 0.7; const gx = -p.side * L / 2 - p.x, gz = (Math.random() - 0.5) * GW * 0.9 - p.z; kickFrom(p.x, p.z, gx, gz, p.role === "keeper" ? 17 : 11 + Math.random() * 6, 2 + Math.random() * 3); }
      const w = toW(p.x, p.z); p.g.position.set(w.x, y0, w.z); pkNkStride(p.g, p.t, d > 0.3 && W.pause <= 0 ? spd : 0); }
    const bw = toW(ball.x, ball.z); ballM.position.set(bw.x, y0 + ball.y, bw.z); ballM.rotation.x += ball.vz * dt * 2.6; ballM.rotation.z -= ball.vx * dt * 2.6;
  });
  W.dispose = off; return W;
}

/* =============================== builder =============================== */
const PK_BUILD = [
  { id: "house", name: "House", cost: { wood: 10 }, pop: 3, make: {}, c1: "#e9dcc0", c2: "#b5523b", s: [4, 3, 4] },
  { id: "farm", name: "Farm", cost: { wood: 8 }, pop: 0, make: { food: 3 }, c1: "#d9b56a", c2: "#7a5a2f", s: [6, 1.4, 6] },
  { id: "mill", name: "Lumber mill", cost: { wood: 6, stone: 2 }, pop: 0, make: { wood: 3 }, c1: "#8a6a45", c2: "#5a3c22", s: [4.5, 3, 4.5] },
  { id: "quarry", name: "Quarry", cost: { wood: 12 }, pop: 0, make: { stone: 2 }, c1: "#9a9aa2", c2: "#5e5e66", s: [5, 2, 5] },
  { id: "market", name: "Market", cost: { wood: 20, stone: 10 }, pop: 0, make: { gold: 2 }, c1: "#f2e6c8", c2: "#2f7de1", s: [5, 3.4, 5] },
];
function pkBuilderWorld(o = {}) {
  const { kit, ctl, H, bp, scene, stage } = o, P = bp.builder; if (!P || !ctl || !scene) return null;
  const body = ctl.body, hud = pkNkHud(kit, stage, "#ffd24a"), GRID = 6;
  const W = { kind: "builder", res: { wood: 40, stone: 10, food: 20, gold: 0 }, pop: 0, cap: 0, pick: 0, built: [], goal: 0, t: 0, won: false };
  const GOALS = [{ pop: 9, text: "Grow to 9 people" }, { pop: 18, markets: 1, text: "18 people and a market" }, { pop: 30, markets: 3, text: "A city: 30 people and 3 markets" }];
  const shape = (B) => { const g = new THREE.Group(), [w, h, d] = B.s, base = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), pkNkMat(B.c1)); base.position.y = h / 2; g.add(base);
    if (B.id === "farm") { for (let i = 0; i < 3; i++) { const row = new THREE.Mesh(new THREE.BoxGeometry(w * 0.9, 0.4, 0.8), pkNkMat("#6fae3f")); row.position.set(0, h + 0.2, -d / 3 + (i * d) / 3); g.add(row); } }
    else if (B.id === "quarry") { for (let i = 0; i < 4; i++) { const r = new THREE.Mesh(new THREE.DodecahedronGeometry(0.8 + (i % 2) * 0.4, 0), pkNkMat(B.c2)); r.position.set(-1.5 + i, h + 0.5, (i % 2) - 0.5); g.add(r); } }
    else { const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.78, h * 0.9, 4), pkNkMat(B.c2)); roof.position.y = h + h * 0.45; roof.rotation.y = Math.PI / 4; g.add(roof); if (B.id === "mill") { const wheel = new THREE.Mesh(new THREE.TorusGeometry(1.2, 0.14, 6, 16), pkNkMat("#5a3c22")); wheel.position.set(w / 2 + 0.2, 1.3, 0); wheel.rotation.y = Math.PI / 2; g.add(wheel); g.userData.wheel = wheel; } }
    g.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); return g; };
  const MODEL = { house: ["cc0:house-lowpoly", "cc0:house-lowpoly-2"], market: ["cc0:shop-a", "cc0:shop-b", "cc0:shop-c"] };
  const ghost = new THREE.Group(); scene.add(ghost); let ghostOf = -1;
  const spotAhead = () => { const h = ctl.character && ctl.character.group, yaw = h ? h.rotation.y : 0, x = Math.round((body.x + Math.sin(yaw) * 8) / GRID) * GRID, z = Math.round((body.z + Math.cos(yaw) * 8) / GRID) * GRID; return { x, z }; };
  const canPay = (B) => Object.entries(B.cost).every(([k, v]) => W.res[k] >= v);
  const free = (x, z, B) => !W.built.some((q) => Math.hypot(q.x - x, q.z - z) < GRID * 0.9) && pkNkRough(H, x, z, Math.max(B.s[0], B.s[2]) / 2) < 2.4 && Math.hypot(body.x - x, body.z - z) > 3;
  const draw = () => { const B = PK_BUILD[W.pick], R = W.res, G = GOALS[Math.min(W.goal, GOALS.length - 1)];
    pkNkText(hud, "bd-res", `Wood <b>${Math.floor(R.wood)}</b> · Stone <b>${Math.floor(R.stone)}</b> · Food <b>${Math.floor(R.food)}</b> · Gold <b>${Math.floor(R.gold)}</b><br>People <b>${W.pop}</b> / ${W.cap}`, "tl");
    pkNkText(hud, "bd-pick", `Build: <b>${B.name}</b> (${Object.entries(B.cost).map(([k, v]) => `${v} ${k}`).join(", ")})`, "bc");
    pkNkText(hud, "bd-goal", W.won ? "<b>Your city stands.</b>" : `<b>Goal</b> ${G.text}`, "tr"); };
  const place = () => { const B = PK_BUILD[W.pick], at = spotAhead(); if (!canPay(B)) { pkNkToast(hud, `Not enough for a ${B.name.toLowerCase()}`, 1600); return; } if (!free(at.x, at.z, B)) { pkNkToast(hud, "Not here: find level, open ground", 1600); return; }
    for (const [k, v] of Object.entries(B.cost)) W.res[k] -= v; const g = shape(B); { const list = MODEL[B.id]; if (list) pkNkSwap(kit, g, list[W.built.length % list.length], B.s[1] * 1.7); } g.position.set(at.x, H(at.x, at.z), at.z); g.scale.setScalar(0.01); scene.add(g); W.built.push({ ...at, B, g, grow: 0 }); if (B.pop) W.cap += B.pop; if (typeof kit.sfx === "function") try { kit.sfx("chest"); } catch (e) {} draw(); };
  const off = pkNkKeys({ KeyF: place, KeyQ: () => { W.pick = (W.pick + 1) % PK_BUILD.length; ghostOf = -1; draw(); }, Digit1: () => { W.pick = 0; ghostOf = -1; draw(); }, Digit2: () => { W.pick = 1; ghostOf = -1; draw(); }, Digit3: () => { W.pick = 2; ghostOf = -1; draw(); }, Digit4: () => { W.pick = 3; ghostOf = -1; draw(); }, Digit5: () => { W.pick = 4; ghostOf = -1; draw(); } });
  draw(); pkNkToast(hud, "Found a town. Q picks a building, F builds it ahead of you", 3400);
  pkNkLoop(stage, (dt) => {
    W.t += dt; const B = PK_BUILD[W.pick];
    if (ghostOf !== W.pick) { ghost.clear(); const g = shape(B); g.traverse((m) => { if (m.isMesh) { m.material = pkNkMat("#9dff9d", { t: 0.4, e: "#3dff6a", ei: 0.4 }); m.castShadow = false; } }); ghost.add(g); ghostOf = W.pick; }
    const at = spotAhead(), ok = canPay(B) && free(at.x, at.z, B); ghost.position.set(at.x, H(at.x, at.z) + 0.05, at.z); ghost.traverse((m) => { if (m.isMesh) m.material.color.set(ok ? "#9dff9d" : "#ff8a7a"); });
    for (const q of W.built) { if (q.grow < 1) { q.grow = Math.min(1, q.grow + dt * 1.6); const k = 1 - Math.pow(1 - q.grow, 3); q.g.scale.setScalar(Math.max(0.01, k)); } if (q.g.userData.wheel) q.g.userData.wheel.rotation.z += dt; }
    /* the town works: every building makes its goods, people come while there are homes and food, and eat */
    if (W.t >= 4) { W.t = 0; for (const q of W.built) for (const [k, v] of Object.entries(q.B.make)) W.res[k] += v * (q.B.id === "market" ? Math.max(1, W.pop / 6) : 1);
      W.res.food -= W.pop * 0.25; if (W.res.food < 0) { W.res.food = 0; if (W.pop > 0) { W.pop--; pkNkToast(hud, "Not enough food: someone left", 1600); } } else if (W.pop < W.cap) W.pop = Math.min(W.cap, W.pop + 1);
      const G = GOALS[W.goal], markets = W.built.filter((q) => q.B.id === "market").length; if (G && W.pop >= G.pop && markets >= (G.markets || 0)) { W.goal++; if (W.goal >= GOALS.length) { W.won = true; pkNkWin(hud, "A city", `${W.pop} people, ${W.built.length} buildings.`); } else pkNkToast(hud, `Goal reached. Next: ${GOALS[W.goal].text}`, 2600); } draw(); }
  });
  W.dispose = off; return W;
}

/* =============================== flight =============================== */
function pkFlightWorld(o = {}) {
  const { kit, ctl, H, bp, scene, stage } = o, P = bp.flight; if (!P || !ctl || !scene) return null;
  const rnd = pkNkRng(P.seed || 5), sp = bp.spawn || { x: 0, z: 0 }, body = ctl.body, n = Math.max(8, Math.min(24, P.rings || 14)), hud = pkNkHud(kit, stage, "#ffcf5a"), half = (+bp.size || 240) / 2 - 20;
  const rings = []; let x = sp.x, z = sp.z, yaw = (bp.spawn && bp.spawn.yaw) || 0;
  for (let i = 0; i < n; i++) { yaw += (rnd() - 0.5) * 1.1; x += Math.sin(yaw) * 34; z += Math.cos(yaw) * 34; if (Math.abs(x) > half || Math.abs(z) > half) { yaw += Math.PI * 0.75; x = Math.max(-half, Math.min(half, x)); z = Math.max(-half, Math.min(half, z)); }
    const y = H(x, z) + 14 + rnd() * 22, g = new THREE.Mesh(new THREE.TorusGeometry(4.2, 0.35, 10, 40), pkNkMat("#ffcf5a", { e: "#ffb020", ei: 1.1, r: 0.3 })); g.position.set(x, y, z); g.rotation.y = yaw; scene.add(g); rings.push({ x, y, z, yaw, g, done: false }); }
  const stars = []; for (let i = 0; i < n; i++) { const r = rings[i], s = new THREE.Mesh(new THREE.OctahedronGeometry(0.7, 0), pkNkMat("#bff3ff", { e: "#6fe3ff", ei: 1.4 })); const a = rnd() * Math.PI * 2; s.position.set(r.x + Math.cos(a) * 12, r.y + (rnd() - 0.5) * 8, r.z + Math.sin(a) * 12); scene.add(s); stars.push({ s, got: false }); }
  const W = { kind: "flight", rings, next: 0, time: 0, stars: 0, done: false };
  const draw = () => pkNkText(hud, "fl", W.done ? `<b>Course flown</b> in ${W.time.toFixed(1)} s` : `<b>Ring</b> ${W.next + 1} / ${rings.length} · <b>Stars</b> ${W.stars}<br>${W.time.toFixed(1)} s`, "tc");
  draw(); pkNkToast(hud, "Fly through the golden rings in order", 3000);
  pkNkLoop(stage, (dt) => {
    if (!W.done) W.time += dt; const py = body.y;
    rings.forEach((r, i) => { r.g.material.emissiveIntensity = i === W.next ? 1.6 + Math.sin(W.time * 6) * 0.5 : r.done ? 0.2 : 0.8; r.g.rotation.z += dt * 0.3; });
    const r = rings[W.next]; if (r && Math.hypot(body.x - r.x, body.z - r.z, py - r.y) < 5) { r.done = true; r.g.material.color.set("#7dff9a"); W.next++; if (typeof kit.sfx === "function") try { kit.sfx("coin"); } catch (e) {} if (W.next >= rings.length) { W.done = true; pkNkWin(hud, "Course flown", `${W.time.toFixed(1)} seconds, ${W.stars} stars.`); } }
    for (const s of stars) { if (s.got) continue; s.s.rotation.y += dt * 2; if (Math.hypot(body.x - s.s.position.x, body.z - s.s.position.z, py - s.s.position.y) < 2.4) { s.got = true; s.s.visible = false; W.stars++; } }
    draw(); });
  return W;
}

/* =============================== survival =============================== */
function pkSurvivalWorld(o = {}) {
  const { kit, ctl, H, bp, scene, stage } = o, P = bp.survival; if (!P || !ctl || !scene) return null;
  const rnd = pkNkRng(P.seed || 3), sp = bp.spawn || { x: 0, z: 0 }, body = ctl.body, hud = pkNkHud(kit, stage, "#ffb35a");
  const nodes = [], used = [{ x: sp.x, z: sp.z, r: 6 }];
  const tree = () => { const g = new THREE.Group(), t = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.38, 3, 8), pkNkMat("#6b4a2b")); t.position.y = 1.5; g.add(t); for (let k = 0; k < 3; k++) { const c = new THREE.Mesh(new THREE.ConeGeometry(1.9 - k * 0.45, 2, 8), pkNkMat("#2f7a3a")); c.position.y = 3 + k * 1.1; g.add(c); } return g; };
  const rock = () => new THREE.Mesh(new THREE.DodecahedronGeometry(1.1, 0), pkNkMat("#8a8a90"));
  const bush = () => { const g = new THREE.Group(), b = new THREE.Mesh(new THREE.SphereGeometry(0.9, 10, 8), pkNkMat("#3e8a3a")); b.position.y = 0.7; g.add(b); for (let k = 0; k < 6; k++) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.13, 6, 5), pkNkMat("#d23a5a", { e: "#a0102a", ei: 0.3 })); e.position.set(Math.cos(k) * 0.7, 0.8 + (k % 3) * 0.2, Math.sin(k) * 0.7); g.add(e); } return g; };
  const lay = (kind, count, make) => { for (let i = 0; i < count; i++) { const s = pkNkSpot(H, bp, sp.x, sp.z, 8, 70, 1.5, rnd, used, 20); used.push({ ...s, r: 3 }); const m = make(); m.position.set(s.x, H(s.x, s.z), s.z); m.traverse((q) => { if (q.isMesh) { q.castShadow = true; q.receiveShadow = true; } }); scene.add(m); if (kind === "tree") pkNkSwap(kit, m, i % 3 ? "cc0:tree-pine" : "cc0:tree-common", 6.5); else if (kind === "rock") pkNkSwap(kit, m, "cc0:rock-medium", 1.7); nodes.push({ kind, x: s.x, z: s.z, m, left: kind === "tree" ? 4 : kind === "rock" ? 3 : 3, back: 0 }); } };
  lay("tree", 26, tree); lay("rock", 14, rock); lay("bush", 10, bush);
  const W = { kind: "survival", inv: { wood: 0, stone: 0, berries: 0 }, hunger: 1, warmth: 1, hp: 1, day: 1, t: 0, night: false, fires: [], walls: [], foes: [], DAY: 150, NIGHT: 70, dead: 0 };
  const near = (kind, r = 2.8) => nodes.filter((q) => q.kind === kind && q.left > 0 && Math.hypot(q.x - body.x, q.z - body.z) < r).sort((a, b) => Math.hypot(a.x - body.x, a.z - body.z) - Math.hypot(b.x - body.x, b.z - body.z))[0];
  const ahead = (d) => { const h = ctl.character && ctl.character.group, yaw = h ? h.rotation.y : 0; return { x: body.x + Math.sin(yaw) * d, z: body.z + Math.cos(yaw) * d, yaw }; };
  const draw = () => { pkNkBar(hud, "sv-hp", W.hp, "Health", "tl", "#ff5a5a"); pkNkBar(hud, "sv-food", W.hunger, "Food", "tl", "#ffb35a"); pkNkBar(hud, "sv-warm", W.warmth, "Warmth", "tl", "#ff8a3a");
    pkNkText(hud, "sv-inv", `Wood <b>${W.inv.wood}</b> · Stone <b>${W.inv.stone}</b> · Berries <b>${W.inv.berries}</b><br>Day ${W.day} · ${W.night ? "<b style='color:#9db4ff'>Night</b>" : `night in ${Math.ceil(W.DAY - W.t)} s`}`, "tr"); };
  const hit = () => { /* fight first: a creature in reach is struck */ const f = W.foes.filter((q) => q.hp > 0 && Math.hypot(q.x - body.x, q.z - body.z) < 2.6)[0]; if (f) { f.hp -= 1; f.kx = (f.x - body.x) * 2; f.kz = (f.z - body.z) * 2; if (f.hp <= 0) { f.g.visible = false; pkNkToast(hud, "Driven off", 900); } return; }
    const n = near("tree") || near("rock"); if (!n) { pkNkToast(hud, "Nothing to gather here", 900); return; } n.left--; W.inv[n.kind === "tree" ? "wood" : "stone"] += n.kind === "tree" ? 2 : 1; n.m.rotation.z = (Math.random() - 0.5) * 0.2; if (n.left <= 0) { n.m.visible = false; n.back = 90; } draw(); };
  const eat = () => { const b = near("bush"); if (b) { b.left--; W.inv.berries += 2; if (b.left <= 0) { b.m.visible = false; b.back = 60; } } if (W.inv.berries > 0) { W.inv.berries--; W.hunger = Math.min(1, W.hunger + 0.25); } draw(); };
  const fire = () => { if (W.inv.wood < 5 || W.inv.stone < 2) { pkNkToast(hud, "A fire needs 5 wood and 2 stone", 1600); return; } W.inv.wood -= 5; W.inv.stone -= 2; const a = ahead(2.5), g = new THREE.Group(); for (let k = 0; k < 6; k++) { const s = new THREE.Mesh(new THREE.DodecahedronGeometry(0.25, 0), pkNkMat("#777")); s.position.set(Math.cos(k) * 0.7, 0.15, Math.sin(k) * 0.7); g.add(s); } const flame = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.2, 8), pkNkMat("#ffb020", { e: "#ff6a00", ei: 2 })); flame.position.y = 0.6; g.add(flame); const light = new THREE.PointLight("#ff9a3a", 12, 14); light.position.y = 1.4; g.add(light); g.position.set(a.x, H(a.x, a.z), a.z); scene.add(g); W.fires.push({ x: a.x, z: a.z, g, flame, light, fuel: 240 }); draw(); };
  const wall = () => { if (W.inv.wood < 6) { pkNkToast(hud, "A wall needs 6 wood", 1400); return; } W.inv.wood -= 6; const a = ahead(2.2), m = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.8, 0.4), pkNkMat("#8a6a45")); m.position.set(a.x, H(a.x, a.z) + 0.9, a.z); m.rotation.y = a.yaw; m.castShadow = true; scene.add(m); W.walls.push({ x: a.x, z: a.z, m }); draw(); };
  const off = pkNkKeys({ KeyF: hit, KeyE: eat, KeyC: fire, KeyB: wall });
  const spawnFoes = () => { const n = 3 + W.day * 2; for (let i = 0; i < n; i++) { const a = rnd() * Math.PI * 2, d = 30 + rnd() * 20, x = body.x + Math.cos(a) * d, z = body.z + Math.sin(a) * d, g = new THREE.Group(), b = new THREE.Mesh(new THREE.SphereGeometry(0.6, 10, 8), pkNkMat("#1a1424", { e: "#2a1060", ei: 0.4 })); b.scale.set(1, 0.8, 1.5); b.position.y = 0.7; g.add(b); for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 5), pkNkMat("#ff3a3a", { e: "#ff2020", ei: 3 })); e.position.set(s * 0.2, 0.95, 0.75); g.add(e); } scene.add(g); pkNkSwap(kit, g, "cc0:wolf-lowpoly", 1.1); W.foes.push({ g, x, z, hp: 2, kx: 0, kz: 0, cd: 0 }); } };
  draw(); pkNkToast(hud, "Gather, build a fire before night, stay fed", 3200);
  pkNkLoop(stage, (dt) => {
    W.t += dt; if (!W.night && W.t >= W.DAY) { W.night = true; W.t = 0; spawnFoes(); pkNkToast(hud, "Night falls. Stay by the fire", 2400); } else if (W.night && W.t >= W.NIGHT) { W.night = false; W.t = 0; W.day++; for (const f of W.foes) scene.remove(f.g); W.foes = []; pkNkToast(hud, `Day ${W.day}`, 1800); }
    const byFire = W.fires.some((f) => f.fuel > 0 && Math.hypot(f.x - body.x, f.z - body.z) < 7);
    W.hunger = Math.max(0, W.hunger - dt / 220); W.warmth = byFire ? Math.min(1, W.warmth + dt / 8) : Math.max(0, W.warmth - dt / (W.night ? 60 : 200));
    if (W.hunger <= 0 || W.warmth <= 0) W.hp = Math.max(0, W.hp - dt / 30); else if (W.hunger > 0.5 && W.warmth > 0.5) W.hp = Math.min(1, W.hp + dt / 60);
    for (const f of W.fires) { f.fuel -= dt; const on = f.fuel > 0; f.flame.visible = on; f.light.intensity = on ? 10 + Math.sin(W.t * 13) * 2 : 0; f.flame.scale.y = 0.9 + Math.sin(W.t * 11) * 0.12; }
    for (const q of nodes) if (q.back > 0) { q.back -= dt; if (q.back <= 0) { q.left = q.kind === "tree" ? 4 : 3; q.m.visible = true; } }
    for (const f of W.foes) { if (f.hp <= 0) continue; f.cd -= dt; const dx = body.x - f.x, dz = body.z - f.z, d = Math.hypot(dx, dz) || 1, fear = W.fires.some((q) => q.fuel > 0 && Math.hypot(q.x - f.x, q.z - f.z) < 6);
      const v = fear ? -3 : 4.2; f.x += (dx / d) * v * dt + f.kx * dt; f.z += (dz / d) * v * dt + f.kz * dt; f.kx *= 0.9; f.kz *= 0.9; for (const w of W.walls) { const wd = Math.hypot(w.x - f.x, w.z - f.z); if (wd < 1.8) { f.x += ((f.x - w.x) / (wd || 1)) * (1.8 - wd); f.z += ((f.z - w.z) / (wd || 1)) * (1.8 - wd); } }
      f.g.position.set(f.x, H(f.x, f.z), f.z); f.g.rotation.y = Math.atan2(dx, dz); if (d < 1.4 && f.cd <= 0) { f.cd = 1; W.hp = Math.max(0, W.hp - 0.12); } }
    if (W.hp <= 0) { W.dead++; W.hp = 0.6; W.hunger = Math.max(W.hunger, 0.5); W.warmth = Math.max(W.warmth, 0.5); W.inv.wood = Math.floor(W.inv.wood / 2); W.inv.stone = Math.floor(W.inv.stone / 2); const f = W.fires[W.fires.length - 1]; pkNkPlace(ctl, H, f ? f.x + 2 : sp.x, f ? f.z : sp.z); pkNkToast(hud, "You fell. Half your things are lost", 2400); }
    draw(); });
  W.dispose = off; return W;
}
try { Object.assign(globalThis.__pkTest ||= {}, { newKits: { pkStealthWorld, pkSoccerWorld, pkBuilderWorld, pkFlightWorld, pkSurvivalWorld, pkNkSpot, pkNkRough } }); } catch (e) {}
