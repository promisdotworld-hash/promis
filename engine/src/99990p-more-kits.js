/* ---------- four more kinds of game (12 Dec 2026): puzzle, rhythm, foot race, fishing ----------
   Same rules as engine/src/99990n-new-kits.js: the server names the kit and a small plan, everything is laid out here on level ground the
   world measures itself, every action has a key and a phone button. Original content only. */

/* =============================== puzzle: push the stones onto the glowing plates =============================== */
const PK_PUZ = [
  ["#######", "#     #", "# $ . #", "#     #", "# $ . #", "#  S  #", "#######"],
  ["#######", "#. $  #", "#     #", "#  $ .#", "#     #", "#. $ S#", "#######"],
  ["#######", "#  .  #", "#     #", "#  $  #", "#.$ $.#", "#  S  #", "#######"],
];
function pkPuzzleWorld(o = {}) {
  const { kit, ctl, H, bp, scene, stage, phys } = o, P = bp.puzzle; if (!P || !ctl || !scene) return null;
  const rnd = pkNkRng(P.seed || 9), sp = bp.spawn || { x: 0, z: 0 }, body = ctl.body, C = 2.6, hud = pkNkHud(kit, stage, "#c9a6ff");
  const at = pkNkSpot(H, bp, sp.x, sp.z, 14, 40, 12, rnd, [], 70); let top = -1e9; for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) top = Math.max(top, H(at.x + i * 3, at.z + j * 3)); const y0 = top + 0.15;
  const root = new THREE.Group(); scene.add(root); let solids = [];
  const W = { kind: "puzzle", level: 0, map: null, crates: [], plates: [], moves: 0, done: false, solved: 0, lock: 0 };
  const cell = (c, r) => ({ x: at.x + (c - 3) * C, z: at.z + (r - 3) * C });
  const wallAt = (c, r) => !W.map || r < 0 || r >= W.map.length || c < 0 || c >= W.map[r].length || W.map[r][c] === "#";
  const crateAt = (c, r) => W.crates.find((q) => q.c === c && q.r === r);
  const build = () => { for (const s of solids) try { phys && phys.remove && phys.remove(s); } catch (e) {} solids = []; root.clear(); W.crates = []; W.plates = []; W.moves = 0;
    const L = PK_PUZ[W.level % PK_PUZ.length], flip = rnd() < 0.5; W.map = L.map((row) => (flip ? row.split("").reverse().join("") : row));
    const deck = new THREE.Mesh(new THREE.BoxGeometry(7 * C + 2, 1, 7 * C + 2), pkNkMat("#7c7488")); deck.position.set(at.x, y0 - 0.5, at.z); deck.receiveShadow = true; root.add(deck); if (phys && phys.add) try { phys.add(deck); solids.push(deck); } catch (e) {}
    let start = null; W.map.forEach((row, r) => row.split("").forEach((ch, c) => { const p = cell(c, r);
      if (ch === "#") { const m = new THREE.Mesh(new THREE.BoxGeometry(C, 1.8, C), pkNkMat("#5d5470")); m.position.set(p.x, y0 + 0.9, p.z); m.castShadow = m.receiveShadow = true; root.add(m); if (phys && phys.add) try { phys.add(m); solids.push(m); } catch (e) {} }
      else { const t = new THREE.Mesh(new THREE.BoxGeometry(C * 0.96, 0.06, C * 0.96), pkNkMat((r + c) % 2 ? "#9c93ad" : "#8f86a2")); t.position.set(p.x, y0 + 0.03, p.z); t.receiveShadow = true; root.add(t); }
      if (ch === ".") { const m = new THREE.Mesh(new THREE.CylinderGeometry(C * 0.36, C * 0.36, 0.08, 24), pkNkMat("#bfa2ff", { e: "#8a5cff", ei: 1.2 })); m.position.set(p.x, y0 + 0.08, p.z); root.add(m); W.plates.push({ c, r, m }); }
      if (ch === "$") { const m = new THREE.Mesh(new THREE.BoxGeometry(C * 0.8, C * 0.8, C * 0.8), pkNkMat("#c8a26a")); m.position.set(p.x, y0 + C * 0.4, p.z); m.castShadow = true; root.add(m); W.crates.push({ c, r, m, x: p.x, z: p.z }); }
      if (ch === "S") start = p; }));
    if (start) pkNkPlace(ctl, () => y0, start.x, start.z); draw(); };
  const draw = () => pkNkText(hud, "pz", W.done ? "<b>All puzzles solved</b>" : `<b>Puzzle</b> ${W.level + 1} / ${PK_PUZ.length}<br>Push every stone onto a glowing plate`, "tr");
  const solved = () => W.plates.every((p) => crateAt(p.c, p.r));
  const off = pkNkKeys({ KeyR: () => { build(); pkNkToast(hud, "Puzzle reset", 1000); } });
  build(); pkNkToast(hud, "Walk into a stone to push it", 2600);
  pkNkLoop(stage, (dt) => {
    if (W.done) return; W.lock -= dt;
    for (const q of W.crates) { const p = cell(q.c, q.r); q.x += (p.x - q.x) * Math.min(1, dt * 12); q.z += (p.z - q.z) * Math.min(1, dt * 12); q.m.position.set(q.x, y0 + C * 0.4, q.z); const on = W.plates.some((pl) => pl.c === q.c && pl.r === q.r); q.m.material.emissive.set(on ? "#7a4cff" : "#000000"); q.m.material.emissiveIntensity = on ? 0.6 : 0; }
    if (W.lock > 0) return; const vx = body.vx || 0, vz = body.vz || 0; if (Math.hypot(vx, vz) < 1) return;
    const hc = Math.round((body.x - at.x) / C) + 3, hr = Math.round((body.z - at.z) / C) + 3, dc = Math.abs(vx) > Math.abs(vz) ? Math.sign(vx) : 0, dr = dc ? 0 : Math.sign(vz);
    const q = crateAt(hc + dc, hr + dr); if (!q) return; const pc = cell(q.c, q.r); if (Math.hypot(body.x - pc.x, body.z - pc.z) > C * 0.95) return;
    const nc = q.c + dc, nr = q.r + dr; if (wallAt(nc, nr) || crateAt(nc, nr)) return; q.c = nc; q.r = nr; W.moves++; W.lock = 0.28;
    if (solved()) { W.solved++; if (typeof kit.sfx === "function") try { kit.sfx("chest"); } catch (e) {} if (W.level + 1 >= PK_PUZ.length) { W.done = true; draw(); pkNkWin(hud, "Solved", `All ${PK_PUZ.length} puzzles.`); } else { pkNkToast(hud, "Solved! The next one rises", 1800); setTimeout(() => { W.level++; build(); }, 1400); } }
  });
  W.dispose = off; return W;
}

/* =============================== rhythm: hit the notes as they land on the four pads =============================== */
function pkRhythmWorld(o = {}) {
  const { kit, ctl, H, bp, scene, stage } = o, P = bp.rhythm; if (!P || !ctl || !scene) return null;
  const rnd = pkNkRng(P.seed || 21), sp = bp.spawn || { x: 0, z: 0 }, body = ctl.body, bpm = Math.max(80, Math.min(150, P.bpm || 112)), beat = 60 / bpm, hud = pkNkHud(kit, stage, "#ff6ad5");
  const yaw = (sp.yaw || 0), fx = Math.sin(yaw), fz = Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw), base = { x: sp.x + fx * 6, z: sp.z + fz * 6 }, y0 = H(base.x, base.z) + 0.05;
  const COL = ["#ff5a8a", "#ffd24a", "#5affc8", "#6ab4ff"], pads = [], notes = [], root = new THREE.Group(); scene.add(root);
  for (let i = 0; i < 4; i++) { const u = (1.5 - i) * 1.6 /* lane 1 on the left of the screen, as the buttons */, x = base.x + rx * u, z = base.z + rz * u, m = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.7, 0.18, 28), pkNkMat(COL[i], { e: COL[i], ei: 0.35 })); m.position.set(x, y0 + 0.09, z); root.add(m); pads.push({ x, z, m, flash: 0 }); }
  /* the song: a pattern of notes on the beat and half beat, denser as it goes, 64 bars at most 96 s */
  const song = []; const len = Math.min(96, 64 * beat * 4); for (let t = 4 * beat; t < len - 2; t += beat / 2) { const dense = 0.35 + 0.4 * (t / len); if (rnd() < dense && (Math.round(t / beat * 2) % 2 === 0 || rnd() < 0.5)) song.push({ t, lane: Math.floor(rnd() * 4) }); }
  const W = { kind: "rhythm", score: 0, combo: 0, best: 0, hits: 0, miss: 0, t: -2, song, next: 0, done: false, judge: "" };
  let ac = null; const audio = () => { if (ac) return ac; try { const A = globalThis.AudioContext || globalThis.webkitAudioContext; ac = A ? new A() : null; } catch (e) { ac = null; } return ac; };
  const blip = (f, d, type, vol) => { const a = audio(); if (!a) return; try { const o2 = a.createOscillator(), g = a.createGain(); o2.type = type || "square"; o2.frequency.value = f; g.gain.value = vol || 0.08; g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + d); o2.connect(g).connect(a.destination); o2.start(); o2.stop(a.currentTime + d); } catch (e) {} };
  const SCALE = [220, 261.6, 293.7, 329.6, 392, 440]; let lastBeat = -1;
  const hit = (lane) => { if (W.done || W.t < 0) return; pads[lane].flash = 1; let best = null, bd = 1e9; for (const n of song) { if (n.done || n.lane !== lane) continue; const d = Math.abs(n.t - W.t); if (d < bd) { bd = d; best = n; } if (n.t > W.t + 0.5) break; }
    if (best && bd < 0.16) { best.done = true; const perfect = bd < 0.06; W.score += (perfect ? 300 : 120) * (1 + Math.floor(W.combo / 10) * 0.5); W.combo++; W.best = Math.max(W.best, W.combo); W.hits++; W.judge = perfect ? "Perfect" : "Good"; blip(SCALE[(lane * 2 + W.combo) % SCALE.length] * 2, 0.18, "triangle", 0.1); if (best.m) best.m.visible = false; }
    else { W.combo = 0; W.judge = "Miss"; } };
  const off = pkNkKeys({ Digit1: () => hit(0), Digit2: () => hit(1), Digit3: () => hit(2), Digit4: () => hit(3), KeyJ: () => hit(0), KeyK: () => hit(1), KeyL: () => hit(2), Semicolon: () => hit(3) });
  const draw = () => pkNkText(hud, "rh", W.done ? `<b>Song over</b><br>${Math.round(W.score)} points · best combo ${W.best}` : `<b>${Math.round(W.score)}</b> points · combo ${W.combo}${W.judge ? `<br><b>${W.judge}</b>` : ""}`, "tc");
  pkNkToast(hud, "Hit each note as it lands on its pad", 2600);
  pkNkLoop(stage, (dt) => {
    if (W.done) return; W.t += dt; const fall = 2.2;
    /* the beat: a kick on every beat, a hat on the half, a bass line, so the song plays itself in time */
    const b = Math.floor(W.t / (beat / 2)); if (W.t >= 0 && b !== lastBeat) { lastBeat = b; if (b % 2 === 0) blip(60, 0.16, "sine", 0.22); else blip(5200, 0.03, "square", 0.02); if (b % 8 === 0) blip(SCALE[(b / 8) % SCALE.length] / 2, 0.35, "sawtooth", 0.05); }
    for (const n of song) { if (n.done) continue; const k = (n.t - W.t) / fall; if (k > 1.05) break; if (!n.m) { n.m = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 10), pkNkMat(COL[n.lane], { e: COL[n.lane], ei: 1.4 })); root.add(n.m); }
      const p = pads[n.lane]; n.m.position.set(p.x, y0 + 0.4 + Math.max(0, k) * 7, p.z); if (W.t - n.t > 0.18) { n.done = true; n.m.visible = false; W.combo = 0; W.miss++; W.judge = "Miss"; } }
    for (const p of pads) { p.flash = Math.max(0, p.flash - dt * 5); p.m.material.emissiveIntensity = 0.35 + p.flash * 1.6; p.m.scale.y = 1 + p.flash * 0.8; }
    const hero = ctl.character && ctl.character.group; if (hero) hero.position.y += Math.abs(Math.sin((W.t / beat) * Math.PI)) * 0.06;
    if (W.t > len + 1) { W.done = true; const acc = W.hits / Math.max(1, W.hits + W.miss); pkNkWin(hud, acc > 0.9 ? "Stage legend" : acc > 0.7 ? "Great show" : "Song over", `${Math.round(W.score)} points, ${Math.round(acc * 100)}% hit, best combo ${W.best}.`); }
    draw(); void body; });
  W.dispose = off; W.hit = hit; return W;
}

/* =============================== foot race: gates round the land, three rivals, two laps =============================== */
function pkFootraceWorld(o = {}) {
  const { kit, ctl, H, bp, scene, stage } = o, P = bp.footrace; if (!P || !ctl || !scene) return null;
  const rnd = pkNkRng(P.seed || 13), sp = bp.spawn || { x: 0, z: 0 }, body = ctl.body, laps = Math.max(1, Math.min(4, P.laps || 2)), hud = pkNkHud(kit, stage, "#ffb84a"), half = (+bp.size || 240) / 2 - 14;
  const n = 9, R = Math.min(half - 4, 38 + rnd() * 18), gates = [], cx = Math.max(-half + R, Math.min(half - R, sp.x + R * 0.9)), cz = sp.z;
  for (let i = 0; i < n; i++) { const a = Math.PI + (i / n) * Math.PI * 2, rr = R * (0.8 + rnd() * 0.35), x = cx + Math.cos(a) * rr, z = cz + Math.sin(a) * rr, y = H(x, z), g = new THREE.Group();
    for (const s of [-1, 1]) { const post = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 3.6, 8), pkNkMat("#ffffff")); post.position.set(s * 2.6, 1.8, 0); g.add(post); }
    const flag = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.7, 0.08), pkNkMat(i === 0 ? "#ffffff" : "#ffb84a", { e: i === 0 ? "#ffffff" : "#ff8a00", ei: 0.5 })); flag.position.y = 3.4; g.add(flag); g.position.set(x, y, z); scene.add(g); gates.push({ x, z, g, flag }); }
  for (let i = 0; i < n; i++) { const a = gates[i], b = gates[(i + 1) % n]; a.g.rotation.y = Math.atan2(b.x - a.x, b.z - a.z) + Math.PI / 2; }
  const rivals = [["#4a8bff", "#1a2f5a", 6.6], ["#ff5a5a", "#5a1a1a", 6.9], ["#5aff8a", "#1a5a2a", 6.3]].map(([c1, c2, v], i) => { const g = pkNkPerson(c1, c2, { kit, model: ["cc0:ninja-male", "cc0:casual-female", "cc0:worker-male"][i], ring: c1 }); scene.add(g); return { g, v, at: 1, lap: 0, x: gates[0].x + (i - 1) * 2, z: gates[0].z - 2, t: rnd() * 5, done: false }; });
  const W = { kind: "footrace", gates, rivals, at: 1, lap: 0, t: -3, done: false, place: 1 };
  pkNkPlace(ctl, H, gates[0].x, gates[0].z + 2, Math.atan2(gates[1].x - gates[0].x, gates[1].z - gates[0].z));
  const prog = (lap, at, x, z) => lap * n + at - Math.hypot(gates[at % n].x - x, gates[at % n].z - z) / 200;
  const draw = () => pkNkText(hud, "fr", W.t < 0 ? `<b>${Math.ceil(-W.t)}</b>` : W.done ? `<b>Finished ${W.place}${["st", "nd", "rd", "th"][Math.min(3, W.place - 1)]}</b>` : `<b>Lap</b> ${Math.min(laps, W.lap + 1)} / ${laps} · <b>Place</b> ${W.place} / 4<br>Gate ${W.at} / ${n}`, "tc");
  pkNkToast(hud, "Run through the orange gates in order", 2400);
  pkNkLoop(stage, (dt) => {
    W.t += dt; if (W.t < 0) { const b0 = ctl.body; if (b0 && Math.hypot(b0.x - gates[0].x, b0.z - gates[0].z - 2) > 1.5) pkNkPlace(ctl, H, gates[0].x, gates[0].z + 2, Math.atan2(gates[1].x - gates[0].x, gates[1].z - gates[0].z)); draw(); return; }
    gates.forEach((g, i) => { g.flag.material.emissiveIntensity = i === W.at % n && !W.done ? 1.4 + Math.sin(W.t * 6) * 0.5 : 0.3; });
    if (!W.done) { const g = gates[W.at % n]; if (Math.hypot(body.x - g.x, body.z - g.z) < 4) { if (W.at % n === 0) { W.lap++; if (W.lap >= laps) { W.done = true; W.place = 1 + rivals.filter((r) => r.done).length; pkNkWin(hud, W.place === 1 ? "You win the race" : `Finished ${W.place}`, `${laps} laps.`); } } W.at++; } }
    for (const r of rivals) { r.t += dt; if (r.done) continue; const g = gates[r.at % n], dx = g.x - r.x, dz = g.z - r.z, d = Math.hypot(dx, dz) || 1, v = r.v * (0.92 + Math.sin(r.t * 0.7) * 0.08); r.x += (dx / d) * v * dt; r.z += (dz / d) * v * dt; r.g.rotation.y = Math.atan2(dx, dz); r.g.position.set(r.x, H(r.x, r.z), r.z); pkNkStride(r.g, r.t, v);
      if (d < 2.5) { if (r.at % n === 0 && r.at > 0) { r.lap++; if (r.lap >= laps) r.done = true; } r.at++; } }
    if (!W.done) { const me = prog(W.lap, W.at, body.x, body.z); W.place = 1 + rivals.filter((r) => r.done || prog(r.lap, r.at, r.x, r.z) > me).length; }
    draw(); });
  return W;
}

/* =============================== fishing: cast, wait for the bite, hook, reel against the tension =============================== */
const PK_FISH = [["Sun perch", 0.5, "#e8b84a"], ["Reed minnow", 0.45, "#9ac8a0"], ["Silver dace", 0.35, "#d0d8e0"], ["Speckled trout", 0.25, "#c98a6a"], ["Moon carp", 0.15, "#e0d0ff"], ["Ember koi", 0.1, "#ff7a3a"], ["Old whiskers", 0.06, "#6a5a4a"], ["Glass eel", 0.05, "#bfffff"], ["Crown pike", 0.04, "#7a9a5a"], ["Starfin", 0.02, "#ffe85a"]];
function pkFishingWorld(o = {}) {
  const { kit, ctl, H, bp, scene, stage } = o, P = bp.fishing; if (!P || !ctl || !scene) return null;
  const rnd = pkNkRng(P.seed || 17), sp = bp.spawn || { x: 0, z: 0 }, body = ctl.body, hud = pkNkHud(kit, stage, "#5ad1ff");
  /* a pond of its own on level ground near the start, with a small jetty */
  const at = pkNkSpot(H, bp, sp.x, sp.z, 16, 40, 12, rnd, [], 60), R = 11, wy = Math.min(...Array.from({ length: 16 }, (_, k) => H(at.x + Math.cos(k) * R, at.z + Math.sin(k) * R))) + 0.25;
  const pond = new THREE.Mesh(new THREE.CircleGeometry(R, 48), pkNkMat("#2f7fa8", { r: 0.15, m: 0.1, t: 0.88 })); pond.rotation.x = -Math.PI / 2; pond.position.set(at.x, wy, at.z); scene.add(pond);
  const rim = new THREE.Mesh(new THREE.RingGeometry(R, R + 1.2, 48), pkNkMat("#8a7a5a")); rim.rotation.x = -Math.PI / 2; rim.position.set(at.x, wy + 0.02, at.z); scene.add(rim);
  const dir = Math.atan2(sp.x - at.x, sp.z - at.z), jx = at.x + Math.sin(dir) * (R - 2.5), jz = at.z + Math.cos(dir) * (R - 2.5), jetty = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.3, 7), pkNkMat("#8a6a45")); jetty.position.set(jx, wy + 0.3, jz); jetty.rotation.y = dir; scene.add(jetty);
  const bob = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), pkNkMat("#ff3a3a", { e: "#ff2020", ei: 0.4 })); bob.visible = false; scene.add(bob);
  const W = { kind: "fishing", state: "idle", t: 0, wait: 0, tension: 0, reel: 0, fish: null, caught: {}, total: 0, at: { x: at.x, z: at.z, r: R } };
  const nearWater = () => Math.hypot(body.x - at.x, body.z - at.z) < R + 4;
  const pick = () => { let r = rnd() * PK_FISH.reduce((s, f) => s + f[1], 0); for (const f of PK_FISH) { r -= f[1]; if (r <= 0) return f; } return PK_FISH[0]; };
  const draw = () => { const kinds = Object.keys(W.caught).length; pkNkText(hud, "fs", `<b>Fish</b> ${W.total} · <b>Kinds</b> ${kinds} / ${PK_FISH.length}${W.state === "reel" ? "<br>Keep the line from snapping" : W.state === "wait" ? "<br>Wait for the bite..." : W.state === "bite" ? "<br><b>Bite! Hook it!</b>" : nearWater() ? "<br>Cast your line" : "<br>Go to the pond"}`, "tr"); if (W.state === "reel") { pkNkBar(hud, "fs-t", W.tension, "Line tension", "tl", W.tension > 0.75 ? "#ff4a3a" : "#5ad1ff"); pkNkBar(hud, "fs-r", W.reel, "Reeled in", "tl", "#5aff8a"); } else if (hud && hud.clear) { hud.clear("fs-t"); hud.clear("fs-r"); } };
  const act = () => {
    if (W.state === "idle") { if (!nearWater()) { pkNkToast(hud, "Go to the pond first", 1200); return; } const ang = Math.atan2(at.x - body.x, at.z - body.z) + (rnd() - 0.5) * 0.6, d = Math.min(R - 1.5, Math.hypot(at.x - body.x, at.z - body.z) * 0.6); bob.position.set(body.x + Math.sin(ang) * d, wy + 0.05, body.z + Math.cos(ang) * d); if (Math.hypot(bob.position.x - at.x, bob.position.z - at.z) > R - 1) bob.position.set(at.x + (rnd() - 0.5) * 6, wy + 0.05, at.z + (rnd() - 0.5) * 6); bob.visible = true; W.state = "wait"; W.wait = 2 + rnd() * 6; W.t = 0; }
    else if (W.state === "wait") { W.state = "idle"; bob.visible = false; pkNkToast(hud, "Too soon", 900); }
    else if (W.state === "bite") { W.fish = pick(); W.state = "reel"; W.tension = 0.3; W.reel = 0; }
    else if (W.state === "reel") { W.reel = Math.min(1, W.reel + 0.07); W.tension = Math.min(1.2, W.tension + 0.11); } draw(); };
  const off = pkNkKeys({ KeyF: act, Space: () => { if (W.state !== "idle") act(); } });
  draw(); pkNkToast(hud, "Fish the pond: cast, hook on the bite, reel without snapping the line", 3200);
  pkNkLoop(stage, (dt) => {
    W.t += dt;
    if (W.state === "wait") { bob.position.y = wy + 0.05 + Math.sin(W.t * 3) * 0.03; if (W.t >= W.wait) { W.state = "bite"; W.t = 0; } }
    else if (W.state === "bite") { bob.position.y = wy - 0.12 + Math.sin(W.t * 20) * 0.06; if (W.t > 1.3) { W.state = "idle"; bob.visible = false; pkNkToast(hud, "It got away", 1000); } }
    else if (W.state === "reel") { const pull = (1 - W.fish[1]) * 0.55 + 0.15; W.tension = Math.max(0, W.tension - dt * 0.42 + Math.sin(W.t * 4) * dt * pull); W.reel = Math.max(0, W.reel - dt * pull * 0.05);
      bob.position.x += (body.x - bob.position.x) * dt * W.reel * 0.4; bob.position.z += (body.z - bob.position.z) * dt * W.reel * 0.4;
      if (W.tension >= 1) { W.state = "idle"; bob.visible = false; pkNkToast(hud, "Snap! The line broke", 1400); }
      else if (W.reel >= 0.98) { /* checked after the fish pulls back a little: a full reel is a catch */ const [name, , col] = W.fish; W.caught[name] = (W.caught[name] || 0) + 1; W.total++; W.state = "idle"; bob.visible = false; pkNkToast(hud, `Caught a ${name}!`, 1800); if (typeof kit.burst === "function") try { kit.burst(scene, body.x, body.y + 1.5, body.z, col, 24, 4); } catch (e) {} if (Object.keys(W.caught).length >= PK_FISH.length) pkNkWin(hud, "Master angler", "Every kind of fish in the pond."); } }
    draw(); });
  W.dispose = off; W.act = act; return W;
}
try { Object.assign(globalThis.__pkTest ||= {}, { moreKits: { pkPuzzleWorld, pkRhythmWorld, pkFootraceWorld, pkFishingWorld, PK_PUZ } }); } catch (e) {}
