// Ridgeline: hold a sunlit ridge with your squadmate. Soldiers take cover and flank, a sniper lines up, a brute advances under fire and raiders charge with blades.
// Written with the Promis Kit: the cinematic look, kit.actors for every brain, kit.drive for every figure, kit.controller for the player.
import { kit } from "./promis-game.js";
const { THREE } = kit;
const stage = kit.stage({ mount: "#game", art: "cinematic", time: "day", sunDir: [0.72, 0.6, 0.34], shadowSize: 46, fov: 60, bloom: 0.45 });
const { scene, camera } = stage, ui = kit.hud(stage.el, { font: "'Barlow Condensed', 'Trebuchet MS', sans-serif", accent: "#ffb347", panel: "rgba(12,10,8,.62)" });
const input = kit.input({ el: stage.el, lock: true, buttons: ["Space", "Mouse0"], labels: ["Jump", "Fire"] }), phys = kit.physics({ gravity: 26 });
let seed = 29; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

/* ---------- the land: a broad ridge of grass and stone falling away to forests ---------- */
const land = kit.ground({ size: 320, segments: 180, relief: 5.5, seed: 11, color: "#3f8a26", color2: "#5c9c2c", flat: 26, flatShading: false, grain: true }); scene.add(land); phys.add(land);
const H = (x, z) => land.heightAt(x, z), GRASS = new THREE.Color(), GRASS0 = new THREE.Color("#4f9a2c");
const ROCKS = [[-7, 12, 1.7], [6, 14, 1.9], [0, 22, 2.2], [-13, 20, 1.6], [12, 24, 1.7], [-4, 33, 1.8], [8, 36, 2.0], [-15, 34, 1.6], [16, 40, 2.1], [0, 46, 2.4], [-3, 5, 1.2], [5, 4, 1.1], [-20, 8, 1.6], [20, 10, 1.5]];
const obstacles = ROCKS.map(([x, z, r]) => ({ x, z, r }));
for (const [x, z, r] of ROCKS) { const m = await kit.model(`lib:nature/Rock_Medium_${1 + Math.floor(rnd() * 3)}`, { height: r * 1.5 }); m.rotation.y = rnd() * 6.28; kit.surface(m, { moss: 0.8, scale: 1.3 }); /* each rock is sized to the circle the brains and the physics know, so what blocks a shot is what is seen */
  const sz = new THREE.Box3().setFromObject(m).getSize(new THREE.Vector3()); m.scale.multiplyScalar((r * 2.1) / Math.max(sz.x, sz.z)); m.position.set(x, H(x, z) - 0.2, z); scene.add(m); const top = new THREE.Box3().setFromObject(m).max.y; phys.add(x, H(x, z) - 1, z, r * 1.5, top - H(x, z) + 1, r * 1.5); }
for (let i = 0; i < 70; i++) { const a = rnd() * 6.28, d = 42 + rnd() * 70, x = Math.cos(a) * d, z = Math.sin(a) * d + 18; if (Math.abs(x) < 26 && z > -10 && z < 52) continue;
  const t = await kit.model(`lib:nature/${rnd() < 0.6 ? "Pine_" + (1 + Math.floor(rnd() * 5)) : "CommonTree_" + (1 + Math.floor(rnd() * 5))}`, { height: 7 + rnd() * 6 }); t.position.set(x, H(x, z) - 0.2, z); t.rotation.y = rnd() * 6.28; scene.add(t); }
const meadow = stage.grass({ heightAt: H, allow: (x, z) => ROCKS.every(([rx, rz, r]) => (x - rx) ** 2 + (z - rz) ** 2 > (r + 0.6) ** 2), radius: 26 });

/* ---------- the people ---------- */
const brains = kit.actors({ obstacles, seed: 5, bounds: { minX: -40, maxX: 40, minZ: -20, maxZ: 70 } });
const player = await kit.character({ model: "lib:outfits/Male_Ranger", height: 1.8, color: "#3d4a3a", accent: "#c9a25a" }); player.setWeapon({ cls: "gun", kind: "rifle", color: new THREE.Color("#2b2d31") }); scene.add(player.group);
const ctl = kit.controller({ camera, physics: phys, input, character: player, x: 0, y: H(0, -4) + 1, z: -4, yaw: 0, view: "first", aim: true, shoulder: 0.75, dist: 3.4, pitch: 0, speed: 5.0, sprint: 1.55 });
/* the rifle in his hands, seen through his own eyes (V steps back to the shoulder) */
const vm = await kit.viewmodel({ stage, model: "lib:scifi/Gun_Rifle", kind: "rifle", sleeve: "#3d4a3a", glove: "#1c1d1f", accent: "#c9a25a", plate: "#6b7a5c", sight: -0.022 }); const MAG = 30; let mag = MAG, reserve = 120, heat = 0, climb = 0;
const figures = new Map(), SPAWN = [["ally", -2.5, -6, "lib:outfits/Female_Ranger", "#2f4f6f", "rifle", "Vale"], ["grunt", -8, 40, "lib:outfits/Male_Peasant", "#6a2a22", "rifle"], ["grunt", 4, 44, "lib:outfits/Male_Peasant", "#6a2a22", "rifle"], ["grunt", 12, 42, "lib:outfits/Male_Peasant", "#6a2a22", "rifle"],
  ["sniper", 0, 52, "lib:outfits/Female_Ranger", "#3a2a2a", "sniper"], ["heavy", -10, 50, "lib:outfits/Male_Ranger", "#4a3020", "smg"], ["melee", 18, 46, "lib:outfits/Male_Peasant", "#5a1a1a", "sword"], ["melee", -18, 44, "lib:outfits/Male_Peasant", "#5a1a1a", "axe"]];
for (const [role, x, z, model, color, weapon, name] of SPAWN) { const a = brains.add({ role, x, z, yaw: role === "ally" ? 0 : Math.PI, id: name || role + figures.size });
  const ch = await kit.character({ model, race: role === "heavy" || role === "melee" ? "Orc" : "Elf", height: role === "heavy" ? 2.15 : 1.8, color, accent: "#222", tint: role === "heavy" ? "#7a5a40" : undefined }); ch.setWeapon({ cls: ["sword", "axe"].includes(weapon) ? "melee" : "gun", kind: weapon, color: new THREE.Color("#2b2d31") }); scene.add(ch.group); figures.set(a, ch); }

/* ---------- shots you can see: tracers that fade, sparks where they land ---------- */
const tracers = [], trMat = new THREE.LineBasicMaterial({ color: "#ffd38a", transparent: true, toneMapped: false });
const tracer = (ax, ay, az, bx, by, bz, col) => { const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(ax, ay, az), new THREE.Vector3(bx, by, bz)]), m = trMat.clone(); if (col) m.color.set(col); const l = new THREE.Line(g, m); scene.add(l); tracers.push({ l, t: 0.09 }); };

/* ---------- the player's rifle: fires along the camera, blocked by rock ---------- */
let hp = 100, fireCd = 0, kills = 0, over = false; const ray = new THREE.Raycaster(), dir = new THREE.Vector3(), eye = new THREE.Vector3(), tmp = new THREE.Vector3();
const NAME = { sniper: "Sniper", heavy: "Brute", melee: "Raider" }, first = () => ctl.view === "first";
const fire = () => { if (vm.busy) return; if (mag <= 0) { fireCd = 0.3; kit.sfx("ui", { vol: 0.3 }); return; } mag--; heat = Math.min(1, heat + 0.22); fireCd = 0.11; vm.fire(1); camera.getWorldDirection(dir); if (heat > 0.3) { dir.x += (rnd() - 0.5) * 0.02 * heat * (1 - vm.state.ads * 0.7); dir.y += (rnd() - 0.5) * 0.02 * heat * (1 - vm.state.ads * 0.7); dir.normalize(); } { const k = 0.0042 * (1 - vm.state.ads * 0.45); climb += k; ctl.pitch += (first() ? 1 : -1) * k; } /* the muzzle climbs with every round, and settles when the trigger is let go */ eye.copy(camera.position); let best = null, bd = 80;
  for (const a of brains.actors) { if (a.dead || a.team === "player") continue; tmp.set(a.x, H(a.x, a.z) + (a.crouch ? 0.8 : 1.25), a.z).sub(eye); const t = tmp.dot(dir); if (t < 0 || t > bd) continue; const off = tmp.addScaledVector(dir, -t).length(); if (off < 0.5 && brains.los(ctl.body.x, ctl.body.z, a.x, a.z)) { best = a; bd = t; } }
  const p = player.group.position, end = eye.clone().addScaledVector(dir, bd), mz = first() ? vm.muzzleWorld(new THREE.Vector3()) : player.tip ? player.tip.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3(p.x, p.y + 1.45, p.z); tracer(mz.x, mz.y, mz.z, end.x, end.y, end.z, "#fff2c8"); /* from the muzzle to where the crosshair points */ brains.noise(p.x, p.z, 30, { team: "player" }); kit.sfx("gun_light", { vol: 0.35 });
  if (best) { if (brains.hurt(best, 22, { x: p.x, z: p.z, id: "player" })) { kills++; ui.hit(true); ui.feed(`<b>${NAME[best.role] || "Soldier"}</b> down`); kit.sfx("hit_heavy", { vol: 0.5 }); } else { ui.hit(); kit.sfx("hit", { vol: 0.35 }); } } };

/* ---------- the loop ---------- */
const TOTAL = brains.actors.filter((a) => a.team === "enemy").length, KEYS = [["W A S D", "Move"], ["Mouse", "Look"], ["Click", "Fire"], ["Right click", "Aim"], ["R", "Reload"], ["Shift", "Sprint"], ["V", "First or third person"], ["Esc", "Pause"]];
let started = false, paused = false; const begin = () => { if (started) return; started = true; vm.draw(); ui.place("Ridgeline", "Hold the high meadow"); ui.subtitle("Vale", "They are in the treeline. Keep to the rocks and make them come to us.", 6); };
ui.menu({ title: "Ridgeline", sub: "A stand on the high meadow", text: "Hold the ridge with Vale. They will take cover, flank you and wait for you to show yourself.", items: [{ id: "play", label: "Hold the ridge" }], controls: KEYS, options: true, stage, controller: ctl }).then(begin);
const pause = () => { if (paused || !started || over) return; paused = true; ui.menu({ title: "Ridgeline", sub: "Paused", items: [{ id: "resume", label: "Resume" }, { id: "again", label: "Start again" }], controls: KEYS, options: true, stage, controller: ctl, escape: "resume" }).then((id) => { if (id === "again") location.reload(); paused = false; }); };
stage.loop((dt) => {
  for (let i = tracers.length - 1; i >= 0; i--) { const t = tracers[i]; t.t -= dt; t.l.material.opacity = Math.max(0, t.t / 0.09); if (t.t <= 0) { scene.remove(t.l); t.l.geometry.dispose(); tracers.splice(i, 1); } }
  if (!started || over || paused) { ctl.update(dt, { frozen: true }); vm.update(dt, { grounded: true }); for (const [a, ch] of figures) kit.drive(a, ch, dt, { heightAt: H }); return; }
  if (input.hit("Escape") || input.hit("KeyP")) pause(); if (input.hit("KeyV")) { ctl.view = first() ? "third" : "first"; vm.show(first()); if (first()) vm.draw(0.3); }
  ctl.update(dt); stage.focus(player.group.position); fireCd -= dt; heat = Math.max(0, heat - dt * 1.6); if (fireCd < -0.06 && climb > 0) { const k = Math.min(climb, dt * 0.22 + climb * dt * 5); climb -= k; ctl.pitch -= (first() ? 1 : -1) * k; }
  const wasBusy = vm.busy; vm.update(dt, { pace: ctl.pace, sprint: ctl.sprinting, grounded: ctl.grounded, lookX: ctl.lookX, lookY: ctl.lookY, aim: input.down("Mouse2") }); ctl.zoom = first() ? vm.zoom : 1;
  if ((input.hit("KeyR") || (mag === 0 && input.hit("Mouse0"))) && mag < MAG && reserve > 0 && vm.reload(1.7)) kit.sfx("cloth", { vol: 0.5 }); if (wasBusy && !vm.busy && mag < MAG && vm.state.draw === 0) { const n = Math.min(MAG - mag, reserve); mag += n; reserve -= n; kit.sfx("ui", { vol: 0.4 }); }
  if (input.down("Mouse0") && fireCd <= 0 && !ctl.sprinting) fire();
  const b = ctl.body, ev = brains.step(dt, { player: { x: b.x, z: b.z, yaw: ctl.yaw, hp, moving: Math.hypot(b.vx || 0, b.vz || 0) } });
  for (const e of ev) { if (e.t === "shot" || e.t === "strike") { const a = brains.actors.find((x) => x.id === e.id); if (e.t === "shot") { const fg = a && figures.get(a), mz = fg && fg.tip ? fg.tip.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3(e.x, H(e.x, e.z) + 1.45, e.z), tg = e.at === "player" ? player.group.position : null; tracer(mz.x, mz.y, mz.z, e.tx + (e.hit ? 0 : (rnd() - 0.5) * 2), (tg ? tg.y : H(e.tx, e.tz)) + 1.2 + (e.hit ? 0 : rnd() * 0.8), e.tz, a && a.team === "player" ? "#9fd4ff" : "#ff9a6a"); kit.sfx(a && a.role === "sniper" ? "gun_heavy" : "gun_light", { vol: 0.18 }); }
      if (e.at === "player" && e.hit) { hp -= e.dmg; ui.hurt(camera, e.x, e.z, e.dmg / 14); kit.sfx("hit", { vol: 0.4 }); } }
    if (e.t === "spot" && e.id !== "Vale") ui.subtitle("Vale", "Contact. They have seen us.", 3); if (e.t === "flank") ui.subtitle("Vale", "One is going round. Watch the side.", 3.5); if (e.t === "aim") ui.subtitle("Vale", "Sniper lining up. Get behind something.", 3.5); if (e.t === "death" && e.id === "Vale") ui.subtitle("", "Vale is down.", 4); }
  for (const [a, ch] of figures) kit.drive(a, ch, dt, { heightAt: H });
  const left = brains.actors.filter((a) => a.team === "enemy" && !a.dead).length, vale = brains.actors.find((a) => a.id === "Vale");
  /* the interface: what to do, where they are, what is in the rifle, how he stands */
  ui.objective("Hold the ridge", left + (left === 1 ? " hostile remains" : " hostiles remain"), { progress: [kills, TOTAL] }); ui.stat("vale", "Vale", vale && !vale.dead ? Math.round((vale.hp / vale.maxHp) * 100) + "%" : "down");
  const foes = brains.actors.filter((a) => a.team === "enemy" && !a.dead); ui.compass(camera, vale && !vale.dead ? [{ x: vale.x, z: vale.z, color: "#7ab8ff", label: "Vale" }] : []);
  ui.radar(camera, [...foes.map((a) => ({ x: a.x, z: a.z, color: "#ff5a48", kind: a.role === "heavy" ? "tri" : "dot", big: a.role === "heavy" })), ...(vale && !vale.dead ? [{ x: vale.x, z: vale.z, color: "#7ab8ff", kind: "ring" }] : [])], { range: 55 });
  vm.count(mag, MAG, vm.state.reload > 0 ? "LOAD" : "RDS"); ui.vitals({ name: "Ranger", hp: [hp, 100] }); ui.ammo(mag, reserve, { name: vm.state.reload > 0 ? "Reloading" : "Service rifle", size: MAG }); ui.crosshair({ spread: Math.min(1, ctl.pace / 9 + heat * 0.6 + (ctl.grounded ? 0 : 0.5)) * (1 - vm.state.ads * 0.8), style: vm.aiming ? "dot" : "cross" });
  if (hp <= 0 || left === 0) { over = true; ui.screen({ title: left === 0 ? "Ridge held" : "Overrun", text: left === 0 ? `All ${kills} down. Vale ${vale && !vale.dead ? "made it" : "did not make it"}.` : "They took the ridge.", button: "Again" }).then(() => location.reload()); }
});
window.__ridge = { kit, brains, figures, ctl, fire, player, THREE, meadow, vm, ui, stage, get hp() { return hp; }, get mag() { return mag; }, start: () => { const m = document.querySelector(".pkw-menu"); if (m) m.remove(); begin(); } };
