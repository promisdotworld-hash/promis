
/* ---------- first person shooter play (STAGE-B) ----------
   Runs bp.fps (src/lib/stage/level.ts): the camera in the eyes (the controller's own first person view: mouse look with pointer lock, the right
   side of a touch screen to look), the weapon held in the hands (the view model of 96-viewmodel.js: it kicks, flashes, bobs, aims down the sight
   and dips to reload), hitscan shots that stop at the first wall and leave a mark where they hit, a magazine and a reserve with reload, cover to
   fight from, and enemies that walk their patrols, hear shots, run to cover facing the player, peek and shoot back. The player has health,
   the screen flashes red when hit, a hit marker shows a hit, a kill feed lists the downs, and taking the objective room wins the level.
   The cores (pkFpsRay, pkFpsGun, pkFpsCoverFor) are plain functions with no three.js in them, so a test loads them alone. Original content only. */

/** The first foe a shot from (ox, oy, oz) along the unit (dx, dy, dz) meets before far (the wall): { i, t, head } or null. A foe is a body
    (a sphere at chest height) and a head (a smaller sphere above it). */
function pkFpsRay(ox, oy, oz, dx, dy, dz, foes, far) {
  let best = null; const hitS = (cx, cy, cz, r) => { const lx = cx - ox, ly = cy - oy, lz = cz - oz, t = lx * dx + ly * dy + lz * dz; if (t < 0) return -1; const qx = ox + dx * t - cx, qy = oy + dy * t - cy, qz = oz + dz * t - cz, d2 = qx * qx + qy * qy + qz * qz; if (d2 > r * r) return -1; return t - Math.sqrt(r * r - d2); };
  for (let i = 0; i < foes.length; i++) { const f = foes[i]; if (!f || f.dead) continue; const y = f.y || 0, s = f.scale || 1;
    const th = hitS(f.x, y + 1.62 * s, f.z, 0.2 * s), tb = Math.min(...[hitS(f.x, y + 1.15 * s, f.z, 0.36 * s), hitS(f.x, y + 0.6 * s, f.z, 0.3 * s)].filter((v) => v >= 0).concat([Infinity]));
    const t = th >= 0 && th <= tb ? th : tb, head = th >= 0 && th <= tb; if (t === Infinity || t < 0 || t > far) continue; if (!best || t < best.t) best = { i, t, head }; }
  return best;
}
/** A weapon's magazine and timing: fire() says whether a round leaves this frame; reload() starts a reload; step(dt) runs the clocks. */
function pkFpsGun(w = {}) {
  const G = { name: w.name || "rifle", mag: w.mag || 30, size: w.mag || 30, reserve: w.reserve != null ? w.reserve : 90, damage: w.damage || 24, gap: 60 / (w.rpm || 600), reloadLen: w.reload || 1.7, cool: 0, reloading: 0, shots: 0,
    fire() { if (G.reloading > 0 || G.cool > 0) return false; if (G.mag <= 0) { G.reload(); return false; } G.mag--; G.shots++; G.cool = G.gap; return true; },
    reload() { if (G.reloading > 0 || G.mag >= G.size || G.reserve <= 0) return false; G.reloading = G.reloadLen; return true; },
    step(dt) { if (G.cool > 0) G.cool = Math.max(0, G.cool - dt); if (G.reloading > 0) { G.reloading -= dt; if (G.reloading <= 0) { G.reloading = 0; const need = G.size - G.mag, take = Math.min(need, G.reserve); G.mag += take; G.reserve -= take; } } } };
  return G;
}
/** The cover spot for a foe at (fx, fz) hiding from a threat at (tx, tz): the side of the nearest cover piece within reach that faces away from the threat, or null. */
function pkFpsCoverFor(fx, fz, tx, tz, cover, reach = 10) {
  let best = null, bd = reach; for (const c of cover || []) { const d = Math.hypot(c.x - fx, c.z - fz); if (d > bd) continue; const ax = c.x - tx, az = c.z - tz, al = Math.hypot(ax, az) || 1, off = Math.max(c.w, c.d) / 2 + 0.9; bd = d; best = { x: c.x + (ax / al) * off, z: c.z + (az / al) * off, peek: { x: c.x + (ax / al) * off + (-az / al) * (Math.max(c.w, c.d) / 2 + 0.7), z: c.z + (az / al) * off + (ax / al) * (Math.max(c.w, c.d) / 2 + 0.7) }, low: c.h < 1.4 }; }
  return best;
}

/* STAGE-D: a foe finds its way. A grid over the level (half-metre cells), a cell blocked where something solid stands (walls, furniture, cover: asked
   of the physics, or of a plain blocked(x, z) test in a harness), and A* through it with corners that are never cut past a blocked cell.
   pkFpsNav(blocked, bounds, cell) => { path(x0, z0, x1, z1) => [[x, z], ...] | null, free(x, z), cols, rows }. Plain: no three.js. */
function pkFpsNav(blocked, b, cell = 1) {
  const x0 = b.minX, z0 = b.minZ, cols = Math.max(1, Math.ceil((b.maxX - b.minX) / cell)), rows = Math.max(1, Math.ceil((b.maxZ - b.minZ) / cell)), N = cols * rows;
  if (N > 40000) return null; const B = new Uint8Array(N); for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) B[j * cols + i] = blocked(x0 + (i + 0.5) * cell, z0 + (j + 0.5) * cell) ? 1 : 0;
  const idx = (x, z) => { const i = Math.floor((x - x0) / cell), j = Math.floor((z - z0) / cell); return i < 0 || j < 0 || i >= cols || j >= rows ? -1 : j * cols + i; };
  const near = (k) => { if (k < 0) return -1; if (!B[k]) return k; const ci = k % cols, cj = (k / cols) | 0; for (let r = 1; r < 4; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) { const i = ci + di, j = cj + dj; if (i < 0 || j < 0 || i >= cols || j >= rows) continue; if (!B[j * cols + i]) return j * cols + i; } return -1; };
  const path = (ax, az, bx, bz) => { const s0 = near(idx(ax, az)), t0 = near(idx(bx, bz)); if (s0 < 0 || t0 < 0) return null; if (s0 === t0) return [[bx, bz]];
    const g = new Float32Array(N).fill(Infinity), came = new Int32Array(N).fill(-1), shut = new Uint8Array(N), ti = t0 % cols, tj = (t0 / cols) | 0, hh = (k) => Math.hypot((k % cols) - ti, ((k / cols) | 0) - tj); g[s0] = 0; const f = new Float32Array(N).fill(Infinity); f[s0] = hh(s0);
    /* a binary heap of open cells by f (a level of thousands of cells is searched in a few milliseconds) */
    const heap = [s0], push = (k) => { heap.push(k); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (f[heap[p]] <= f[heap[i]]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } }, pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = i * 2 + 1, r = l + 1; let m = i; if (l < heap.length && f[heap[l]] < f[heap[m]]) m = l; if (r < heap.length && f[heap[r]] < f[heap[m]]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
    let guard = 0; while (heap.length && guard++ < N * 8) { const k = pop(); if (k === t0) break; if (shut[k]) continue; shut[k] = 1; const ci = k % cols, cj = (k / cols) | 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { if (!di && !dj) continue; const i = ci + di, j = cj + dj; if (i < 0 || j < 0 || i >= cols || j >= rows) continue; const n = j * cols + i; if (B[n] || shut[n]) continue; if (di && dj && (B[cj * cols + i] || B[j * cols + ci])) continue; /* never cut a corner past a blocked cell */
        const c = g[k] + (di && dj ? 1.4142 : 1); if (c < g[n]) { g[n] = c; f[n] = c + hh(n); came[n] = k; push(n); } } }
    if (came[t0] < 0) return null; const out = []; for (let k = t0; k !== s0 && k >= 0; k = came[k]) out.push([x0 + ((k % cols) + 0.5) * cell, z0 + (((k / cols) | 0) + 0.5) * cell]); out.reverse();
    /* straighten: drop a waypoint the line before it can skip without crossing a blocked cell */
    const clear = (ax2, az2, bx2, bz2) => { const L = Math.hypot(bx2 - ax2, bz2 - az2), n = Math.ceil(L / (cell * 0.5)); for (let q = 1; q < n; q++) { const t = q / n, k2 = idx(ax2 + (bx2 - ax2) * t, az2 + (bz2 - az2) * t); if (k2 < 0 || B[k2]) return false; } return true; };
    const sm = []; let px = ax, pz = az; for (let q = 0; q < out.length; q++) { const nx = q + 1 < out.length ? out[q + 1] : null; if (nx && clear(px, pz, nx[0], nx[1])) continue; sm.push(out[q]); [px, pz] = out[q]; }
    if (sm.length) sm[sm.length - 1] = [bx, bz]; else sm.push([bx, bz]); return sm; };
  return { path, free: (x, z) => { const k = idx(x, z); return k >= 0 && !B[k]; }, cols, rows, blocked: B.reduce((a, v) => a + v, 0) };
}
/** The level's bounds for the grid: its rooms (F.nav), else every point the fight knows (foes, patrols, cover, objective, start) with room round them. */
function pkFpsBounds(F, sp) { const xs = [], zs = []; const add = (x, z, r = 0) => { xs.push(x - r, x + r); zs.push(z - r, z + r); };
  for (const r of (F.nav && F.nav.rooms) || []) add(r.x, r.z, Math.max(r.w, r.d) / 2 + 1); if (!xs.length) { for (const e of F.enemies || []) { add(e.x, e.z, 6); for (const p of e.patrol || []) add(p[0], p[1], 6); } for (const c of F.cover || []) add(c.x, c.z, 4); if (F.objective) add(F.objective.x, F.objective.z, 8); if (sp) add(sp.x, sp.z, 8); }
  if (!xs.length) return null; return { minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) }; }

function pkFpsWorld(o = {}) {
  const { kit, ctl, bp, scene, stage, camera, phys } = o, F = o.fps || (bp && bp.fps); if (!F || !ctl) return null; /* o.fps: a game's own shooter (Promis.fps.enable), else the level stage's bp.fps */
  const T3 = typeof THREE !== "undefined" && !!scene, body = ctl.body, sp = bp.spawn || { x: 0, z: 0 }, Dc = typeof document !== "undefined" && document.body ? document : null;
  F.cover = F.cover || []; F.enemies = F.enemies || [];
  const guns = [pkFpsGun(F.weapon), ...(F.weapons || []).slice(0, 1).map((w) => pkFpsGun(w))]; let gun = guns[0]; const V = T3 ? new THREE.Vector3() : null, DIR = T3 ? new THREE.Vector3() : null;
  const W = { fps: F, gun, guns, slot: 0, pickups: [], picked: 0, foes: [], cover: [], marks: [], feed: [], hp: F.health || 100, kills: 0, deaths: 0, won: false, shots: 0, hits: 0, rig: null, t: 0, flash: 0, marker: 0, alert: 0, firing: false, aiming: false };
  try { ctl.view = "first"; } catch (e) { /* an older controller: the play mode sets it */ }
  /* cover: low walls and crates, solid, in the level's own colour */
  const coverMat = T3 ? new THREE.MeshStandardMaterial({ color: F.coverColor || "#6d7a88", roughness: 0.75, metalness: F.theme === "station" ? 0.35 : 0.05 }) : null, edgeMat = T3 ? new THREE.MeshStandardMaterial({ color: "#1d2226", roughness: 0.6, metalness: 0.4 }) : null;
  for (const c of F.cover || []) { let mesh = null; if (T3) { mesh = new THREE.Mesh(new THREE.BoxGeometry(c.w, c.h, c.d), coverMat); mesh.position.set(c.x, c.h / 2, c.z); mesh.castShadow = mesh.receiveShadow = true; mesh.name = "fps-cover"; const cap = new THREE.Mesh(new THREE.BoxGeometry(c.w + 0.06, 0.08, c.d + 0.06), edgeMat); cap.position.y = c.h / 2 + 0.04; mesh.add(cap); scene.add(mesh); }
    const box = phys && phys.add ? phys.add(c.x, 0, c.z, c.w, c.h, c.d) : null; W.cover.push({ ...c, mesh, box }); }
  /* the foes: a person of the place (the engine's own plain figure, dressed by the level's theme) with a rifle at the hip */
  /** One foe into the fight (the level's own, or one a game spawns later with Promis.enemy.spawn): returns its state. */
  const spawnFoe = (e) => { const heavy = e.kind === "heavy", f = { id: e.id || `foe-${W.foes.length + 1}`, x: e.x, z: e.z, y: e.y || 0, yaw: 0, hp: e.hp || (heavy ? 220 : 100), max: e.hp || (heavy ? 220 : 100), culture: e.culture, heavy, scale: heavy ? 1.12 : 1, patrol: e.patrol || [[e.x, e.z]], pi: 1 % Math.max(1, (e.patrol || []).length), state: "patrol", cd: 1 + Math.random(), seen: 0, dead: false, deadT: 0, group: null, fig: null, cov: null };
    if (T3) { let fig = null; try { fig = typeof pkPlainFigure === "function" ? pkPlainFigure({ culture: e.culture || F.foe || "city", id: f.id, height: heavy ? 1.95 : 1.78 }) : null; } catch (err) { fig = null; }
      const g = new THREE.Group(); if (fig) g.add(fig.group); else { const m = new THREE.Mesh(new THREE.CapsuleGeometry ? new THREE.CapsuleGeometry(0.34, 1.0, 4, 8) : new THREE.BoxGeometry(0.6, 1.7, 0.4), new THREE.MeshStandardMaterial({ color: "#4a5058" })); m.position.y = 0.9; g.add(m); }
      const rifle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 0.8), new THREE.MeshStandardMaterial({ color: "#22262b", roughness: 0.5, metalness: 0.6 })); rifle.position.set(0.22, 1.2 * f.scale, 0.3); g.add(rifle);
      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 0.05), new THREE.MeshBasicMaterial({ color: F.theme === "castle" ? "#d9a441" : "#ff4d4d" })); visor.position.set(0, 1.62 * f.scale, 0.16); g.add(visor);
      g.position.set(f.x, e.y || 0, f.z); g.name = "fps-foe-" + f.id; g.userData.noSolid = true; scene.add(g); f.group = g; f.fig = fig; }
    W.foes.push(f); return f; };
  for (const e of F.enemies) spawnFoe(e); W.spawn = (e) => spawnFoe({ id: `foe-${W.foes.length + 1}`, ...e });
  /* the weapon in the hands: the engine's view model (it replaces the plain hands the play mode gives a first person view) */
  if (globalThis.__PK_FIRST_PERSON === true && T3 && kit && typeof kit.viewmodel === "function" && stage && stage.overlay) Promise.resolve(kit.viewmodel({ stage, fov: 54 })).then((rig) => { W.rig = rig; if (rig && rig.count) rig.count(gun.mag, gun.size); for (const c of camera.children) if (c.name !== "fps-keep") c.visible = false; }).catch(() => {});
  /* the screen: ammo, health, kill feed, hit marker, damage flash, objective, the end */
  let hud = null, hpBar = null, ammo = null, feedEl = null, hit = null, red = null, goal = null, endEl = null;
  if (Dc) { const el = (css, cls) => { const d = Dc.createElement("div"); d.className = cls; d.style.cssText = css; Dc.body.appendChild(d); return d; };
    hud = el("position:fixed;left:16px;bottom:16px;z-index:30;pointer-events:none;font:600 13px system-ui;color:#fff;text-shadow:0 1px 2px #000", "pk-fps-hud"); hud.innerHTML = '<div style="opacity:.8;margin-bottom:4px">HEALTH</div><div style="width:200px;height:10px;border-radius:5px;background:rgba(0,0,0,.45);overflow:hidden"><div class="pk-fps-hp" style="height:100%;width:100%;background:linear-gradient(90deg,#3ddc84,#a6f26b)"></div></div>'; hpBar = hud.querySelector ? hud.querySelector(".pk-fps-hp") : null;
    ammo = el("position:fixed;right:18px;bottom:16px;z-index:30;pointer-events:none;font:700 28px system-ui;color:#fff;text-shadow:0 1px 3px #000;text-align:right", "pk-fps-ammo");
    feedEl = el("position:fixed;right:16px;top:60px;z-index:30;pointer-events:none;font:600 12px system-ui;color:#fff;text-align:right", "pk-fps-feed");
    hit = el("position:fixed;left:50%;top:50%;width:22px;height:22px;margin:-11px 0 0 -11px;z-index:31;pointer-events:none;opacity:0;background:linear-gradient(45deg,transparent 45%,#fff 45%,#fff 55%,transparent 55%),linear-gradient(-45deg,transparent 45%,#fff 45%,#fff 55%,transparent 55%)", "pk-fps-hit");
    red = el("position:fixed;inset:0;z-index:29;pointer-events:none;opacity:0;display:none;background:radial-gradient(ellipse at center,transparent 45%,rgba(200,0,0,.65))", "pk-fps-red");
    goal = el("position:fixed;left:50%;top:12px;transform:translateX(-50%);z-index:30;pointer-events:none;padding:6px 12px;border-radius:10px;background:rgba(10,12,20,.6);font:600 13px system-ui;color:#fff", "pk-fps-goal");
    endEl = el("position:fixed;left:50%;top:40%;transform:translate(-50%,-50%);z-index:32;display:none;padding:18px 24px;border-radius:14px;background:rgba(10,12,20,.85);font:600 16px system-ui;color:#fff;text-align:center", "pk-fps-end"); }
  const say = (t) => { W.feed.unshift({ t, at: W.t }); W.feed.length = Math.min(W.feed.length, 5); };
  const draw = () => { if (ammo) ammo.innerHTML = `<div style="font:600 12px system-ui;opacity:.8">${gun.name}${guns.length > 1 ? " · 1/2 or Q to swap" : ""}</div>${gun.reloading > 0 ? "RELOADING" : `${gun.mag} / ${gun.reserve}`}`; if (hpBar && hpBar.style) hpBar.style.width = Math.max(0, W.hp) + "%"; if (feedEl) feedEl.innerHTML = W.feed.filter((x) => W.t - x.at < 6).map((x) => `<div style="margin:2px 0;padding:3px 8px;border-radius:6px;background:rgba(0,0,0,.45)">${x.t}</div>`).join("");
    if (hit && hit.style) hit.style.opacity = String(Math.max(0, W.marker) * 4); if (red && red.style) { const o = Math.min(0.9, W.flash * 2); red.style.opacity = String(o); red.style.display = o > 0.01 ? "block" : "none"; } /* LF6: the full-screen damage flash exists on screen only while it shows (live: a whole-page layer over the game, the page read as covered) */ const left = W.foes.filter((f) => !f.dead).length; if (goal) goal.textContent = W.won ? "Level clear" : `Take ${F.objective ? F.objective.name : "the objective"}, ${left} left`; if (W.rig && W.rig.count) W.rig.count(gun.mag, gun.size); };
  /* STAGE-D: two weapons (1, 2 or Q swaps; a touch button too): the swap waits for nothing but a reload in progress is dropped */
  W.swap = (i) => { const to = i == null ? (W.slot + 1) % guns.length : Math.max(0, Math.min(guns.length - 1, i)); if (to === W.slot || guns.length < 2) return false; gun.reloading = 0; W.slot = to; gun = W.gun = guns[to]; if (W.rig && W.rig.count) W.rig.count(gun.mag, gun.size); if (W.rig && W.rig.reload) try { W.rig.reload(0.35); } catch (e) {} say(`${gun.name} ready`); W.swaps = (W.swaps || 0) + 1; return true; };
  /* STAGE-D: ammo pickups: a glowing box in a room; walking over it fills every weapon's reserve; it comes back after a while */
  const ammoMat = T3 ? new THREE.MeshStandardMaterial({ color: "#3b4a2a", roughness: 0.6, metalness: 0.2, emissive: "#f2c230", emissiveIntensity: 0.25 }) : null, stripM = T3 ? new THREE.MeshBasicMaterial({ color: "#f2c230" }) : null;
  for (const p of F.pickups || []) { let m = null; if (T3) { m = new THREE.Group(); const box = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.4, 0.45), ammoMat); box.position.y = 0.2; m.add(box); const band = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.08, 0.47), stripM); band.position.y = 0.26; m.add(band); m.position.set(p.x, (p.y || F.navY || 0), p.z); m.userData.noSolid = true; m.name = "fps-ammo"; scene.add(m); } W.pickups.push({ ...p, mesh: m, away: 0 }); }
  const pickStep = (dt) => { for (const p of W.pickups) { if (p.away > 0) { p.away -= dt; if (p.away <= 0 && p.mesh) p.mesh.visible = true; continue; } if (p.mesh) p.mesh.rotation.y += dt * 1.2; if (Math.hypot(body.x - p.x, body.z - p.z) < 1.3 && Math.abs((body.y || 0) - (p.y || F.navY || 0)) < 1.6) { for (const g of guns) g.reserve += Math.round(g.size * (p.mags || 1.5)); p.away = p.back || 25; if (p.mesh) p.mesh.visible = false; W.picked++; say("Ammo picked up"); } } };
  /* a mark where a round hits a wall: a dark scorch that fades */
  const markGeo = T3 ? new THREE.CircleGeometry(0.07, 8) : null, markMat = T3 ? new THREE.MeshBasicMaterial({ color: "#111", transparent: true, opacity: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }) : null;
  const mark = (x, y, z, nx, ny, nz) => { if (!T3) { W.marks.push({ x, y, z }); return; } const m = new THREE.Mesh(markGeo, markMat); m.position.set(x - nx * 0.02, y, z - nz * 0.02); m.lookAt(x - nx, y - ny, z - nz); m.userData.noSolid = true; m.name = "fps-mark"; scene.add(m); W.marks.push(m); if (W.marks.length > 40) { const old = W.marks.shift(); if (old && old.parent) old.parent.remove(old); } };
  const eye = () => { if (T3 && camera) { camera.getWorldPosition(V); camera.getWorldDirection(DIR); return { ox: V.x, oy: V.y, oz: V.z, dx: DIR.x, dy: DIR.y, dz: DIR.z }; } const yaw = ctl.yaw || 0; return { ox: body.x, oy: body.y + 1.6, oz: body.z, dx: Math.sin(yaw), dy: 0, dz: Math.cos(yaw) }; };
  /** One shot along the view: true if a round left the gun. */
  W.fire = () => { if (W.won || W.hp <= 0 || !gun.fire()) return false; W.shots++; if (W.rig && W.rig.fire) W.rig.fire(F.theme === "castle" ? 1.4 : 1);
    const e = eye(), spread = (W.aiming ? 0.004 : 0.016) * (1 + Math.min(1, Math.hypot(body.vx || 0, body.vz || 0) / 6)); let dx = e.dx + (Math.random() - 0.5) * spread, dy = e.dy + (Math.random() - 0.5) * spread, dz = e.dz + (Math.random() - 0.5) * spread; const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
    const range = (F.weapon && F.weapon.range) || 120; let wall = range; if (phys && phys.rayHit && T3) { try { wall = phys.rayHit(new THREE.Vector3(e.ox, e.oy, e.oz), new THREE.Vector3(dx, dy, dz), range); } catch (err) { wall = range; } }
    const h = pkFpsRay(e.ox, e.oy, e.oz, dx, dy, dz, W.foes, wall);
    if (h) { const f = W.foes[h.i]; f.hp -= gun.damage * (h.head ? 2.2 : 1); W.hits++; W.marker = 0.25; f.state = "fight"; f.seen = 3; if (f.fig && f.fig.act) f.fig.act("hurt"); if (f.hp <= 0) { f.dead = true; f.deadT = 0; W.kills++; say(`${h.head ? "Headshot" : "Down"}: ${f.heavy ? "heavy" : "guard"} (${W.kills})`); } }
    else if (wall < range) mark(e.ox + dx * wall, e.oy + dy * wall, e.oz + dz * wall, dx, dy, dz);
    for (const f of W.foes) if (!f.dead && Math.hypot(f.x - body.x, f.z - body.z) < 26) { f.state = "fight"; f.seen = Math.max(f.seen, 1.5); } /* a shot is heard */
    return true; };
  W.reload = () => { const ok = gun.reload(); if (ok && W.rig && W.rig.reload) W.rig.reload(gun.reloadLen); return ok; };
  /* a foe sees the player when nothing solid stands between their eyes */
  const sees = (f) => { const dx = body.x - f.x, dz = body.z - f.z, d = Math.hypot(dx, dz); if (d > 40) return false; if (!phys || !phys.rayHit || !T3) return true; try { const from = new THREE.Vector3(f.x, 1.55 * f.scale, f.z), to = new THREE.Vector3(dx / d, (body.y + 1.5 - 1.55 * f.scale) / d, dz / d); return phys.rayHit(from, to.normalize(), d) >= d - 0.6; } catch (err) { return true; } };
  /* STAGE-D: the way round walls and furniture. The grid is made once, the first time a foe needs it (everything solid stands by then) */
  let nav = null, navTried = false; const DIRS = T3 ? [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([x, z]) => new THREE.Vector3(x, 0, z)) : null, ORG = T3 ? new THREE.Vector3() : null;
  /* with the level's own rooms and doors the walls are known: off every room, or within a wall's reach and not in a door, is blocked; only
     small things (furniture, cover) are asked of the physics. Without them, short rays find the walls (slower, once) */
  const NR = F.nav && Array.isArray(F.nav.rooms) && F.nav.rooms.length ? F.nav.rooms : null, ND = (F.nav && F.nav.doors) || [];
  const byRooms = NR ? (x, z) => { for (const r of NR) { const dx = Math.abs(x - r.x), dz = Math.abs(z - r.z); if (dx > r.w / 2 + 0.01 || dz > r.d / 2 + 0.01) continue; const nearX = r.w / 2 - dx < 0.32, nearZ = r.d / 2 - dz < 0.32; if (!nearX && !nearZ) return 0; const door = ND.some((d) => (d.along === "z" ? Math.abs(x - d.x) < 0.4 && Math.abs(z - d.z) < d.w / 2 - 0.3 : Math.abs(z - d.z) < 0.4 && Math.abs(x - d.x) < d.w / 2 - 0.3)); if (door) return 0; } return 1; } : null;
  const blockedAt = F.blocked || (phys && (phys.pushOut || phys.rayHit) ? (x, z) => { if (byRooms) { if (byRooms(x, z)) return true; const q = phys.pushOut ? phys.pushOut(x, z, 0.36, (F.navY || 0) + 0.2, 1.5) : null; return !!q && Math.hypot(q.x - x, q.z - z) > 0.05; } const y = (F.navY || 0); if (phys.pushOut) { const q = phys.pushOut(x, z, 0.36, y + 0.2, 1.5); if (Math.hypot(q.x - x, q.z - z) > 0.05) return true; } if (phys.rayHit && T3) { ORG.set(x, y + 0.9, z); for (const d of DIRS) { let t = 9; try { t = phys.rayHit(ORG, d, 0.35); } catch (e) { t = 9; } if (t < 0.3) return true; } } return false; } : null);
  W.navOf = () => { if (navTried) return nav; navTried = true; const bd = pkFpsBounds(F, sp); if (!bd || !blockedAt) return null; try { nav = pkFpsNav(blockedAt, bd, 0.5); } catch (e) { nav = null; } W.nav = nav; return nav; };
  /** walks a foe toward (x, z) round what stands in the way: a path through the grid, made again when the goal moves or every 1.5 s */
  const goTo = (f, x, z, spd, dt) => { const N = W.navOf(); if (!N) return walkTo(f, x, z, spd, dt); if (Math.hypot(x - f.x, z - f.z) < 0.3) return true;
    if (!f.path || !f.goal || Math.hypot(f.goal[0] - x, f.goal[1] - z) > 1.5 || (f.repath -= dt) <= 0) { f.path = N.path(f.x, f.z, x, z) || [[x, z]]; f.goal = [x, z]; f.repath = 1.5; f.paths = (f.paths || 0) + 1; }
    while (f.path.length > 1 && Math.hypot(f.path[0][0] - f.x, f.path[0][1] - f.z) < 0.45) f.path.shift(); const q = f.path[0]; const done = walkTo(f, q[0], q[1], spd, dt); if (done && f.path.length <= 1) { f.path = null; return true; } return false; };
  const walkTo = (f, x, z, sp, dt) => { const dx = x - f.x, dz = z - f.z, d = Math.hypot(dx, dz); if (d < 0.3) return true; const st = Math.min(d, sp * dt); f.x += (dx / d) * st; f.z += (dz / d) * st; f.yaw = Math.atan2(dx, dz); f.moving = sp; return false; };
  const respawn = () => { W.hp = F.health || 100; W.deaths++; say("You were downed, back at the start"); try { ctl.place(sp.x, (sp.y || 0) + 0.3, sp.z, sp.yaw); } catch (e) {} gun.mag = gun.size; };
  W.step = (dt) => { if (dt <= 0) return; W.t += dt; for (const g of guns) g.step(dt); pickStep(dt); W.flash = Math.max(0, W.flash - dt); W.marker = Math.max(0, W.marker - dt);
    if (W.firing) W.fire();
    for (const f of W.foes) { f.moving = 0;
      if (f.dead) { f.deadT += dt; if (f.group) { f.group.rotation.x = -Math.min(1, f.deadT / 0.45) * 1.45; if (f.deadT > 8) f.group.visible = false; } continue; }
      const see = sees(f); if (see) f.seen = 3; else f.seen = Math.max(0, f.seen - dt);
      if (f.state === "patrol" && f.seen > 0 && Math.hypot(body.x - f.x, body.z - f.z) < 30) f.state = "fight";
      if (f.state === "patrol") { const p = f.patrol[f.pi % f.patrol.length]; if (goTo(f, p[0], p[1], 1.8, dt)) f.pi = (f.pi + 1) % f.patrol.length; }
      else { /* fight: to cover facing away from the player, peek out to shoot, back in to wait */
        if (!f.cov || f.covT <= 0) { f.cov = pkFpsCoverFor(f.x, f.z, body.x, body.z, F.cover, 10); f.covT = 4; } f.covT -= dt;
        f.cd -= dt; const peeking = f.cd < 0.6; const spot = f.cov ? (peeking ? f.cov.peek : f.cov) : null;
        if (spot) goTo(f, spot.x, spot.z, 3.6, dt); else if (!see && f.seen <= 0) { const dx = body.x - f.x, dz = body.z - f.z, d = Math.hypot(dx, dz); if (d > 6) goTo(f, body.x, body.z, 2.8, dt); }
        if (see || f.seen > 2) f.yaw = Math.atan2(body.x - f.x, body.z - f.z);
        if (f.cd <= 0) { f.cd = (f.heavy ? 0.7 : 1.0) + Math.random() * 0.6; if (see && W.hp > 0) { const d = Math.hypot(body.x - f.x, body.z - f.z), moving = Math.min(1, Math.hypot(body.vx || 0, body.vz || 0) / 6), p = Math.max(0.12, 0.78 - d / 55 - moving * 0.25); if (Math.random() < p) { W.hp -= f.heavy ? 14 : 8; W.flash = 0.45; if (W.hp <= 0) respawn(); } } } }
      if (f.group) { f.group.position.set(f.x, f.y || 0, f.z); f.group.rotation.y = f.yaw; if (f.fig && f.fig.animate) try { f.fig.animate(dt, f.moving > 0 ? f.moving / 5 : 0, {}); } catch (e) {} } }
    /* the objective: every foe in its room down and the player standing in it */
    if (!W.won && F.objective) { const left = W.foes.filter((f) => !f.dead).length, inGoal = Math.hypot(body.x - F.objective.x, body.z - F.objective.z) < 5; if ((inGoal && W.foes.filter((f) => !f.dead && Math.hypot(f.x - F.objective.x, f.z - F.objective.z) < 10).length === 0) || left === 0) { W.won = true; say(`${F.objective.name}: taken`); if (endEl && endEl.style) { endEl.style.display = "block"; endEl.innerHTML = `Level clear<br><span style="font-weight:500;font-size:13px;opacity:.85">${W.kills} downs, ${W.shots ? Math.round((W.hits / W.shots) * 100) : 0}% hits, ${Math.round(W.t)} s</span>`; } } }
    if (W.rig && W.rig.update) try { W.rig.update(dt, { pace: Math.hypot(body.vx || 0, body.vz || 0), sprint: !!ctl.sprinting, grounded: !!body.onGround, aim: W.aiming }); } catch (e) {}
    draw(); };
  /* the player's hands: left button fires (held: automatic), right button aims, R reloads; touch has its own Fire and Reload */
  const onDown = (e) => { if (e.button === 0) { W.firing = true; W.fire(); } else if (e.button === 2) W.aiming = true; }, onUp = (e) => { if (e.button === 0) W.firing = false; else if (e.button === 2) W.aiming = false; }, onKey = (e) => { if (e.code === "KeyR") W.reload(); else if (e.code === "Digit1") W.swap(0); else if (e.code === "Digit2") W.swap(1); else if (e.code === "KeyQ") W.swap(); }, noMenu = (e) => { if (e && e.preventDefault) e.preventDefault(); };
  if (typeof window !== "undefined" && window.addEventListener) { window.addEventListener("mousedown", onDown); window.addEventListener("mouseup", onUp); window.addEventListener("keydown", onKey); window.addEventListener("contextmenu", noMenu); }
  if (Dc && ctl.input && ctl.input.touch) { const btn = (label, css, down, up) => { const b = Dc.createElement("div"); b.textContent = label; b.className = "pk-fps-btn"; b.style.cssText = `position:fixed;z-index:31;display:grid;place-items:center;border-radius:50%;background:rgba(255,255,255,.16);border:2px solid rgba(255,255,255,.5);color:#fff;font:700 13px system-ui;touch-action:none;${css}`; b.addEventListener("pointerdown", (e) => { e.preventDefault(); down(); }); if (up) for (const ev of ["pointerup", "pointercancel", "pointerleave"]) b.addEventListener(ev, up); Dc.body.appendChild(b); return b; };
    btn("Fire", "right:28px;bottom:120px;width:84px;height:84px", () => { W.firing = true; W.fire(); }, () => { W.firing = false; }); btn("R", "right:126px;bottom:150px;width:52px;height:52px", () => W.reload()); if (guns.length > 1) btn("Swap", "right:40px;bottom:216px;width:60px;height:60px", () => W.swap()); }
  W.dispose = () => { if (typeof window !== "undefined" && window.removeEventListener) { window.removeEventListener("mousedown", onDown); window.removeEventListener("mouseup", onUp); window.removeEventListener("keydown", onKey); window.removeEventListener("contextmenu", noMenu); } for (const d of [hud, ammo, feedEl, hit, red, goal, endEl]) if (d && d.remove) d.remove(); if (W.rig && W.rig.dispose) W.rig.dispose(); };
  if (stage && stage.loop) stage.loop((dt) => W.step(dt));
  say(`${F.weapon ? F.weapon.name : "weapon"} ready, take ${F.objective ? F.objective.name : "the objective"}`); draw();
  return W;
}
