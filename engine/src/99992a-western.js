
/* ---------- the western open world (front K6, kit 6) ----------
   A frontier land in the spirit of the great western open worlds, with original content only: your own horse (whistle for it, a bond that
   grows with riding, brushing and feeding, gaits that follow the speed, stamina for the gallop), encounters along the roads every couple of
   minutes with a choice each, hunting (deer, rabbits and boars that graze, notice by sight and sound and flee, tracks to follow, a clean shot
   gives a better pelt to sell at the store), Steady Eye (an aim that slows time and marks up to six targets), honour that changes greetings,
   prices and some encounters, and a camp to rest and cook. Day by default.
   The cores (pkHorseGait, pkHorseBond, pkEncounters, pkGameAnimal, pkTracks, pkPelt, pkSteadyEye, pkHonour, pkCamp) are plain functions with no
   three.js in them, so a test loads this file alone. */

/** The gait for a speed in m/s: walk, trot, canter or gallop, with the leg cadence (strides a second) that keeps a planted hoof still: a
    stride covers `len` metres, so the cadence is speed over stride length. */
function pkHorseGait(speed) {
  const v = Math.abs(speed || 0), g = v < 0.3 ? "stand" : v < 2.4 ? "walk" : v < 5.5 ? "trot" : v < 10 ? "canter" : "gallop";
  const len = { stand: 1.6, walk: 1.6, trot: 2.4, canter: 3.4, gallop: 4.8 }[g];
  return { gait: g, len, cadence: v < 0.3 ? 0 : v / len, slip: 0 };
}
/** The bond between rider and horse, 0 to 1: grows with time ridden, brushing (once a minute counts) and feeding; a better bond gives a higher
    top speed, a calmer horse (it bolts less when shots ring out) and a longer reach for the whistle. */
function pkHorseBond(o = {}) {
  const B = { bond: Math.max(0, Math.min(1, o.bond ?? 0.15)), stamina: 1, lastBrush: -1e9, lastFeed: -1e9, t: 0,
    ride(dt, speed) { B.t += dt; B.bond = Math.min(1, B.bond + dt * 0.0012 * (speed > 0.5 ? 1 : 0.2)); const gal = speed > 10; B.stamina = Math.max(0, Math.min(1, B.stamina + dt * (gal ? -0.09 : speed > 5.5 ? 0.02 : 0.07))); return B; },
    brush(now = B.t) { if (now - B.lastBrush < 60) return false; B.lastBrush = now; B.bond = Math.min(1, B.bond + 0.06); return true; },
    feed(now = B.t) { if (now - B.lastFeed < 30) return false; B.lastFeed = now; B.bond = Math.min(1, B.bond + 0.04); B.stamina = Math.min(1, B.stamina + 0.5); return true; },
    get top() { return 12 + B.bond * 5; } /* m/s: about 43 km/h on a new horse, 61 km/h on a bonded one */,
    get calm() { return 0.35 + B.bond * 0.6; } /* the chance it holds steady when a shot rings out */,
    get whistle() { return 60 + B.bond * 140; } /* metres it hears the whistle from */,
    canGallop() { return B.stamina > 0.08; } };
  return B;
}
/** Encounters along the roads: one at most every `min` to `max` seconds of riding on a road (never off the road, never while one is going on);
    the kind follows a seeded order with honour shading it (a low honour draws an ambush more often, a high one a stranger asking for help). */
const PK_ENCOUNTER_KINDS = ["stranger", "ambush", "lost", "duel"];
function pkEncounters(o = {}) {
  const min = o.min ?? 120, max = o.max ?? 180, R = (() => { let s = (o.seed >>> 0) || 1; return () => ((s = (Math.imul(s ^ (s >>> 15), 2246822519) + 1) >>> 0) / 4294967296); })();
  const E = { roadTime: 0, next: min + R() * (max - min), active: null, log: [],
    step(dt, onRoad, honour = 0) {
      if (E.active || !onRoad) return null; E.roadTime += dt; if (E.roadTime < E.next) return null;
      const r = R(), bad = honour < -0.3 ? 0.45 : honour > 0.3 ? 0.1 : 0.25, kind = r < bad ? "ambush" : r < bad + 0.3 ? "stranger" : r < bad + 0.55 ? "lost" : "duel";
      E.active = { kind, at: E.roadTime, choices: pkEncounterChoices(kind) }; E.log.push(E.active); E.roadTime = 0; E.next = min + R() * (max - min); return E.active; },
    resolve(choice) { const a = E.active; if (!a) return null; const c = a.choices.find((q) => q.id === choice) || a.choices[0]; E.active = null; return { kind: a.kind, choice: c.id, honour: c.honour, coin: c.coin || 0 }; } };
  return E;
}
function pkEncounterChoices(kind) {
  return { stranger: [{ id: "help", says: "Help them on their way", honour: 0.12, coin: 2 }, { id: "rob", says: "Take what they carry", honour: -0.2, coin: 6 }, { id: "ride on", says: "Ride on", honour: 0 }],
    ambush: [{ id: "fight", says: "Draw and fight", honour: 0.04, coin: 4 }, { id: "flee", says: "Spur the horse and flee", honour: 0 }, { id: "pay", says: "Pay them off", honour: -0.02, coin: -5 }],
    lost: [{ id: "return", says: "Bring the animal home", honour: 0.1, coin: 3 }, { id: "keep", says: "Keep it", honour: -0.12, coin: 5 }],
    duel: [{ id: "accept", says: "Accept at noon", honour: 0.06, coin: 8 }, { id: "refuse", says: "Walk away", honour: 0.02 }, { id: "shoot first", says: "Shoot before the count", honour: -0.3, coin: 8 }] }[kind] || [{ id: "ride on", says: "Ride on", honour: 0 }];
}
/** A game animal: grazes and wanders a little; notices the hero by sight (in front, near) and by sound (a fast hero is loud), then flees away
    from the hero for a while; comes back to grazing when the hero is far and slow. */
const PK_GAME = { deer: { sight: 34, hear: 22, run: 9, size: 1.5, pelt: 6 }, rabbit: { sight: 14, hear: 10, run: 7, size: 0.35, pelt: 1 }, boar: { sight: 18, hear: 16, run: 6.5, size: 0.9, pelt: 4 } };
function pkGameAnimal(o = {}) {
  const K = PK_GAME[o.kind] || PK_GAME.deer, A = { kind: o.kind || "deer", x: o.x || 0, z: o.z || 0, yaw: o.yaw || 0, home: [o.x || 0, o.z || 0], state: "graze", t: 0, fear: 0, speed: 0, dead: false, tracks: o.tracks || null,
    step(dt, h) {
      if (A.dead) return A; A.t += dt; const dx = A.x - h.x, dz = A.z - h.z, d = Math.hypot(dx, dz) || 1e-3, hs = h.speed || 0, loud = hs > 6 ? 1 : hs > 3 ? 0.5 : 0.15;
      const ahead = Math.cos(Math.atan2(-dx, -dz) - A.yaw) > -0.2, sees = d < K.sight * (ahead ? 1 : 0.45) && hs > 1.2, hears = d < K.hear * loud * 2 || (h.shot && d < 70);
      if (sees || hears) A.fear = Math.min(1, A.fear + dt * (hears ? 3 : 1.6)); else A.fear = Math.max(0, A.fear - dt * 0.25);
      if (A.fear > 0.5) { A.state = "flee"; A.yaw = Math.atan2(dx, dz); A.speed += (K.run - A.speed) * Math.min(1, dt * 4); }
      else if (A.fear > 0.15) { A.state = "alert"; A.speed *= Math.max(0, 1 - dt * 5); A.yaw = Math.atan2(-dx, -dz); }
      else { A.state = "graze"; const hx = A.home[0] - A.x, hz = A.home[1] - A.z, far = Math.hypot(hx, hz); const want = far > 6 ? 0.9 : Math.sin(A.t * 0.37 + A.home[0]) > 0.75 ? 0.6 : 0; if (far > 6) A.yaw = Math.atan2(hx, hz); else A.yaw += Math.sin(A.t * 0.21) * dt * 0.4; A.speed += (want - A.speed) * Math.min(1, dt * 2); }
      A.x += Math.sin(A.yaw) * A.speed * dt; A.z += Math.cos(A.yaw) * A.speed * dt; if (A.tracks && A.speed > 0.4) A.tracks.leave(A, A.t); return A; } };
  return A;
}
/** Footprints: each animal leaves a print every couple of metres, fading after a few minutes; `follow` gives the freshest print near a point
    and the way the trail runs, so a hunter can read where it went. */
function pkTracks(o = {}) {
  const T = { prints: [], life: o.life ?? 240, gap: o.gap ?? 2,
    leave(a, t) { const last = a._lastPrint; if (last && Math.hypot(a.x - last.x, a.z - last.z) < T.gap) return; const p = { x: a.x, z: a.z, t, kind: a.kind, yaw: a.yaw }; a._lastPrint = p; T.prints.push(p); if (T.prints.length > 600) T.prints.shift(); },
    fresh(t) { return T.prints.filter((p) => t - p.t < T.life); },
    follow(x, z, t, r = 6) { const near = T.fresh(t).filter((p) => Math.hypot(p.x - x, p.z - z) < r).sort((a, b) => b.t - a.t)[0]; return near ? { x: near.x, z: near.z, dir: near.yaw, age: t - near.t, kind: near.kind } : null; } };
  return T;
}
/** A pelt's grade from how it was taken: one shot to the head or heart is perfect, one shot elsewhere good, more shots poor; worth more at
    the store the better it is. */
function pkPelt(kind, shots, part) { const base = (PK_GAME[kind] || PK_GAME.deer).pelt, grade = shots <= 1 && (part === "head" || part === "heart") ? 3 : shots <= 1 ? 2 : 1; return { kind, grade, stars: grade, worth: base * (grade === 3 ? 2 : grade === 2 ? 1.3 : 0.6) }; }
/** Steady Eye: a meter that fills slowly and with clean hits; while it runs time slows to a quarter, up to six targets can be marked, and fire
    takes them all in turn. */
function pkSteadyEye(o = {}) {
  const S = { meter: o.meter ?? 1, on: false, marks: [], max: 6, slow: 0.25,
    start() { if (S.on || S.meter < 0.25) return false; S.on = true; S.marks = []; return true; },
    mark(id) { if (!S.on || S.marks.length >= S.max || S.marks.includes(id)) return false; S.marks.push(id); return true; },
    step(dt) { if (S.on) { S.meter = Math.max(0, S.meter - dt * 0.12); if (S.meter <= 0) S.stop(); } else S.meter = Math.min(1, S.meter + dt * 0.01); return S.on ? S.slow : 1; },
    fire() { const hits = S.marks.slice(); S.stop(); S.meter = Math.min(1, S.meter + hits.length * 0.02); return hits; },
    stop() { S.on = false; S.marks = []; } };
  return S;
}
/** Honour, -1 to 1: what townsfolk say when they greet you, what the store charges, and how often the road turns against you. */
function pkHonour(o = {}) {
  const H = { v: o.v ?? 0, add(d) { H.v = Math.max(-1, Math.min(1, H.v + d)); return H.v; },
    get tier() { return H.v > 0.5 ? "admired" : H.v > 0.15 ? "respected" : H.v < -0.5 ? "feared" : H.v < -0.15 ? "distrusted" : "a stranger"; },
    get price() { return Math.round((1 - H.v * 0.25) * 100) / 100; } /* 0.75 to 1.25 of the list price */,
    greet(role) { const t = H.tier, r = role || "townsfolk";
      const lines = { admired: { sheriff: "Good to see you, friend. The town owes you.", keeper: "For you, the best price in the territory.", townsfolk: "There goes a good soul." },
        respected: { sheriff: "Keep it peaceful and we'll get along.", keeper: "Welcome back. What'll it be?", townsfolk: "Afternoon." },
        "a stranger": { sheriff: "Haven't seen you before. Mind the law.", keeper: "Cash on the counter, stranger.", townsfolk: "Who's that?" },
        distrusted: { sheriff: "I've got my eye on you.", keeper: "Pay first. Then we'll talk.", townsfolk: "Best keep walking." },
        feared: { sheriff: "One wrong move and you're in my cell.", keeper: "Take it and go. Please.", townsfolk: "Lock the door, it's them." } };
      return (lines[t] && (lines[t][r] || lines[t].townsfolk)) || "Howdy."; } };
  return H;
}
/** POLISH-B: the draw. Both stand still for a seeded 1.6 to 3.6 s (the stare), then the call; the player fires before the opponent's own
    draw (0.42 to 0.7 s after the call, quicker on a later duel) to win. Firing during the stare is a foul; too slow loses. */
function pkDuel(o = {}) {
  let s = (o.seed >>> 0) || 7; const R = () => ((s = (Math.imul(s ^ (s >>> 15), 2246822519) + 1) >>> 0) / 4294967296);
  const D = { phase: "stare", t: 0, drawAt: 1.6 + R() * 2, react: o.react ?? 0.42 + R() * 0.28, since: 0, result: null, time: null,
    step(dt) { if (D.phase === "stare") { D.t += dt; if (D.t >= D.drawAt) { D.phase = "draw"; D.since = 0; } } else if (D.phase === "draw") { D.since += dt; if (D.since >= D.react) { D.phase = "done"; D.result = "lost"; } } return D; },
    fire() { if (D.phase === "stare") { D.phase = "done"; D.result = "early"; return D.result; } if (D.phase === "draw") { D.phase = "done"; D.result = "won"; D.time = D.since; return D.result; } return null; } };
  return D;
}
/** POLISH-B: who an encounter puts in the world, placed ahead of the rider (hx, hz facing fx, fz) and to the side of the road: a stranger by a
    wagon with a broken wheel, three riders closing in, a lost calf, or a duelist who faces you. Positions only, no three.js. */
function pkEncounterCast(kind, hx, hz, fx, fz) {
  const L = Math.hypot(fx, fz) || 1, ax = fx / L, az = fz / L, sx = az, sz = -ax, at = (a, sd) => ({ x: hx + ax * a + sx * sd, z: hz + az * a + sz * sd }), face = (p) => Math.atan2(hx - p.x, hz - p.z);
  const put = (role, a, sd, more = {}) => { const p = at(a, sd); return { role, ...p, yaw: face(p), ...more }; };
  if (kind === "stranger") return [put("stranger", 11, 3), { ...put("wagon", 13, 5.5), yaw: Math.atan2(ax, az) }];
  if (kind === "ambush") return [put("rider", 24, -6, { mounted: true }), put("rider", 26, 0, { mounted: true }), put("rider", 24, 6, { mounted: true })];
  if (kind === "lost") return [put("lost", 10, 7, { animal: "calf" })];
  if (kind === "duel") return [put("duelist", 12, 0)];
  return [];
}
/** A camp: rest (heals, passes the time only if the world allows a clock), cook raw meat into food that heals more. */
function pkCamp(o = {}) { const C = { raw: o.raw ?? 0, food: 0, rest(hero, w = {}) { if (hero) hero.hp = hero.max ?? 5; return { healed: true, time: w.dayNight ? 6 : 0 }; }, cook() { if (C.raw <= 0) return false; C.raw--; C.food++; return true; } }; return C; }

/* ---------- in a world ---------- */
function pkWesternWorld(o = {}) {
  const { ctl, bp, scene, H, getApi } = o, P = bp.western; if (!P || !ctl) return null;
  const T3 = typeof THREE !== "undefined" && !!scene, body = ctl.body, seed = (P.seed >>> 0) || 1, input = o.input || null;
  const W = { plan: P, bond: pkHorseBond(), honour: pkHonour(), eye: pkSteadyEye(), camp: pkCamp(), enc: pkEncounters({ seed, min: P.encounter[0], max: P.encounter[1] }), tracks: pkTracks(), animals: [], pelts: [], coin: P.coin ?? 10, clock: 0, gait: pkHorseGait(0), paused: false, events: [], lastShot: -9, actors: [], duel: null, flashT: 0, voiced: 0, printsDrawn: 0 };
  const ev = (kind, d = {}) => { W.events.push({ kind, t: W.clock, ...d }); if (W.events.length > 200) W.events.shift(); if (typeof pkMotionKit === "function") pkMotionKit(ctl, "western", kind); }; /* front MOTION */
  const life = () => { try { const a = getApi && getApi(), L = a && a.life; return L ? (L.more || L) : null; } catch (e) { return null; } }; /* the world's life layer keeps its rides, riding, mount and dismount in its round-three part (more) */
  const horse = () => { const L = life(); return L && L.rides ? L.rides.find((k) => String(k.r.id) === String(P.horse.id)) : null; };
  /* game animals: simple engine bodies (a barrel, legs, a head) in natural colours; alive on their own (graze, wander, flee) */
  const tone = { deer: "#8a5a34", rabbit: "#b69a7a", boar: "#4a3a30" };
  for (const h of P.herds) for (let i = 0; i < h.n; i++) { const a = pkGameAnimal({ kind: h.kind, x: h.x + Math.cos(i * 2.4) * 3 * (1 + i * 0.3), z: h.z + Math.sin(i * 2.4) * 3 * (1 + i * 0.3), yaw: i, tracks: W.tracks }); a.id = `${h.kind}-${W.animals.length}`; a.hp = h.kind === "rabbit" ? 1 : h.kind === "deer" ? 2 : 3; a.shots = 0;
    if (T3) { const K = PK_GAME[a.kind], g = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: tone[a.kind], roughness: 0.9 }), s = K.size; const barrel = new THREE.Mesh(new THREE.CapsuleGeometry(s * 0.32, s * 0.7, 4, 8), m); barrel.rotation.x = Math.PI / 2; barrel.position.y = s * 0.75; g.add(barrel); const head = new THREE.Mesh(new THREE.SphereGeometry(s * 0.22, 8, 6), m); head.position.set(0, s * 1.0, s * 0.55); g.add(head); g.userData.head = head; for (const [lx, lz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const leg = new THREE.Mesh(new THREE.CylinderGeometry(s * 0.05, s * 0.05, s * 0.5, 5), m); leg.position.set(lx * s * 0.18, s * 0.25, lz * s * 0.35); g.add(leg); } const dg = typeof pksDressGeo === "function" ? pksDressGeo(a.kind, s * 1.3, { feet: true }) : null; if (dg) { /* front LOOK: a readable animal; the old head stays (hidden) for the look-around turn */ for (const c of g.children) c.visible = false; const body = new THREE.Mesh(dg, m); body.castShadow = true; g.add(body); if (typeof pksDressify === "function") pksDressify(body, pksStyleOf(bp), { tint: true }); } scene.add(g); a.mesh = g; }
    W.animals.push(a); }
  /* POLISH-B: the rifle in the hero's hands (the engine's own rifle model) unless the hero already carries a gun, and a muzzle flash */
  try { const ch = o.hero; if (ch && typeof ch.setWeapon === "function" && ch.weaponKind !== "gun") { ch.setWeapon({ kind: "rifle", cls: "gun", color: "#6b4a2b", name: "Rifle" }); W.rifle = "rifle"; } else if (ch && ch.weaponKind === "gun") W.rifle = ch.weaponType || "gun"; } catch (e) {}
  if (T3) { const fl = new THREE.Group(), fm = new THREE.MeshBasicMaterial({ color: "#ffd27a", transparent: true, opacity: 0.95, depthWrite: false }); const cone = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.42, 7).rotateX(Math.PI / 2).translate(0, 0, 0.21), fm); fl.add(cone); const star = new THREE.Mesh(new THREE.IcosahedronGeometry(0.09, 0), fm); fl.add(star); try { const lt = new THREE.PointLight("#ffcf70", 3, 7); fl.add(lt); } catch (e) {} fl.visible = false; scene.add(fl); W.flash = fl; }
  const flashAt = () => { W.flashT = 0.07; if (!W.flash) return; const ch = o.hero, V3 = new THREE.Vector3(), yaw = ctl.yaw || 0; if (ch && ch.tip && ch.tip.getWorldPosition) ch.tip.getWorldPosition(V3); else V3.set(body.x - Math.sin(yaw) * 0.8, body.y + 1.35, body.z - Math.cos(yaw) * 0.8); W.flash.position.copy(V3); W.flash.rotation.set(0, yaw + Math.PI, 0); W.flash.visible = true; };
  /* POLISH-B: prints on the ground: every fresh print of the trails (game animals and the ridden horse), drawn as small dark marks, one draw call */
  if (T3) { const pg = new THREE.CircleGeometry(1, 8).rotateX(-Math.PI / 2); W.printMesh = new THREE.InstancedMesh(pg, new THREE.MeshBasicMaterial({ color: "#3b2a1c", transparent: true, opacity: 0.55, depthWrite: false }), 600); W.printMesh.count = 0; W.printMesh.frustumCulled = false; W.printMesh.renderOrder = 1; scene.add(W.printMesh); }
  const PM = T3 ? new THREE.Matrix4() : null, PQ = T3 ? new THREE.Quaternion() : null, PV = T3 ? new THREE.Vector3() : null, PS = T3 ? new THREE.Vector3() : null, PU = T3 ? new THREE.Vector3(0, 1, 0) : null; let printT = 0;
  const drawPrints = () => { const fresh = W.tracks.fresh(W.clock); W.printsDrawn = Math.min(600, fresh.length); if (!W.printMesh) return; const from = fresh.length - W.printsDrawn;
    for (let k = 0; k < W.printsDrawn; k++) { const p = fresh[from + k], age = Math.max(0, 1 - (W.clock - p.t) / W.tracks.life), sz = p.kind === "rabbit" ? 0.06 : p.kind === "horse" ? 0.14 : p.kind === "boar" ? 0.09 : 0.1; PV.set(p.x, (H ? H(p.x, p.z) : 0) + 0.03, p.z); PQ.setFromAxisAngle(PU, p.yaw || 0); PS.set(sz * (0.6 + 0.4 * age), 1, sz * 1.5 * (0.6 + 0.4 * age)); PM.compose(PV, PQ, PS); W.printMesh.setMatrixAt(k, PM); }
    W.printMesh.count = W.printsDrawn; W.printMesh.instanceMatrix.needsUpdate = true; };
  /* POLISH-B: the people, wagons and animals an encounter puts in the world */
  const coat = { stranger: "#7a5a3a", rider: "#3a3a40", duelist: "#2a2422", lost: "#b08860" };
  const makeActor = (a) => { if (!T3) return null; const g = new THREE.Group(), m = (c) => new THREE.MeshStandardMaterial({ color: typeof pksKitColor === "function" ? pksKitColor(c, bp) : c, roughness: 0.85 });
    const person = (y) => { const dg = typeof pksDressGeo === "function" ? pksDressGeo("villager", 1.8, { feet: true }) : null, b = new THREE.Mesh(dg || new THREE.CapsuleGeometry(0.28, 1.1, 4, 8).translate(0, 0.83, 0), m(coat[a.role] || "#6a5040")); b.position.y = y; b.castShadow = true; g.add(b); const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.36, 0.05, 12), m("#4a3524")); hat.position.y = y + 1.86; g.add(hat); const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.17, 0.16, 10), m("#4a3524")); crown.position.y = y + 1.95; g.add(crown); };
    const quad = (h, c) => { const dg = typeof pksDressGeo === "function" ? pksDressGeo("quad", h, { feet: true }) : null, b = new THREE.Mesh(dg || new THREE.CapsuleGeometry(h * 0.25, h * 0.7, 4, 8).rotateX(Math.PI / 2).translate(0, h * 0.6, 0), m(c)); b.castShadow = true; g.add(b); };
    if (a.role === "wagon") { const bed = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.5, 3.4), m("#7a5532")); bed.position.y = 0.95; g.add(bed); const cover = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 3.0, 12, 1, true, -Math.PI / 2, Math.PI), new THREE.MeshStandardMaterial({ color: "#e8dcc0", roughness: 0.95, side: THREE.DoubleSide })); cover.rotation.x = Math.PI / 2; cover.position.y = 1.2; g.add(cover);
      [[-0.95, 1.1, 0], [0.95, 1.1, 0], [-0.95, -1.1, 0], [0.95, -1.1, 1]].forEach(([x, z, off]) => { const wh = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.06, 6, 14), m("#3d2a1a")); wh.rotation.y = Math.PI / 2; wh.position.set(x, off ? 0.3 : 0.45, z); if (off) wh.rotation.z = 1.1; g.add(wh); }); }
    else if (a.role === "lost") quad(1.0, coat.lost); else if (a.mounted) { quad(1.9, "#5a3a24"); person(1.15); } else person(0);
    g.position.set(a.x, H ? H(a.x, a.z) : 0, a.z); g.rotation.y = a.yaw || 0; scene.add(g); return g; };
  const clearActors = (leave) => { for (const a of W.actors) { if (leave && a.role !== "wagon") { a.leave = 8; a.yaw = Math.atan2(a.x - body.x, a.z - body.z); } else if (a.mesh) { a.mesh.removeFromParent(); a.mesh = null; a.gone = true; } } if (!leave) W.actors = []; };
  const castFor = (kind) => { clearActors(false); const yaw = ctl.yaw || 0, k = horse(), L = life(), riding = !!(L && k && L.riding === k), hx = riding && k.car ? k.car.x : body.x, hz = riding && k.car ? k.car.z : body.z, fy = riding && k.car ? k.car.yaw : yaw;
    const fx = riding && k.car ? Math.sin(fy) : -Math.sin(yaw), fz = riding && k.car ? Math.cos(fy) : -Math.cos(yaw);
    W.actors = pkEncounterCast(kind, hx, hz, fx, fz).map((a) => ({ ...a, mesh: makeActor(a) })); ev("cast", { kind, n: W.actors.length }); };
  W.castFor = castFor;
  /* the hud: honour, coin, the horse's bond and stamina, the Steady Eye meter */
  let hud = null; if (typeof document !== "undefined" && document.body) { try { hud = document.createElement("div"); hud.style.cssText = "position:fixed;left:16px;bottom:96px;font:600 13px system-ui;color:#fff;text-shadow:0 1px 2px #000;pointer-events:none;z-index:6"; document.body.appendChild(hud); } catch (e) { hud = null; } }
  const onRoad = (x, z) => P.roads.some((r) => { for (let i = 1; i < r.pts.length; i++) { const [ax, az] = r.pts[i - 1], [bx, bz] = r.pts[i], vx = bx - ax, vz = bz - az, L2 = vx * vx + vz * vz || 1, t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / L2)); if (Math.hypot(ax + vx * t - x, az + vz * t - z) < 6) return true; } return false; });
  W.onRoad = onRoad;
  /* whistle: the horse comes to you (within its hearing), stopping beside you */
  W.whistle = () => { const k = horse(); if (!k) return false; const L = life(); if (L && L.riding === k) return false; const g = k.v.group, d = Math.hypot(g.position.x - body.x, g.position.z - body.z); if (d > W.bond.whistle) { ev("whistle-far", { d }); return false; } k.come = { x: body.x - Math.sin(ctl.yaw || 0) * 2.5, z: body.z - Math.cos(ctl.yaw || 0) * 2.5 }; ev("whistle", { d: Math.round(d) }); return true; };
  W.brush = () => { const k = horse(); if (!k || Math.hypot(k.v.group.position.x - body.x, k.v.group.position.z - body.z) > 3) return false; const ok = W.bond.brush(W.clock); if (ok) ev("brush"); return ok; };
  W.feed = () => { const k = horse(); if (!k || Math.hypot(k.v.group.position.x - body.x, k.v.group.position.z - body.z) > 3) return false; const ok = W.bond.feed(W.clock); if (ok) ev("feed"); return ok; };
  /* shooting: at the animal ahead within 45 m (or all marked under Steady Eye); a hit to a still, calm animal can be clean */
  W.shoot = (target) => { W.lastShot = W.clock; flashAt(); const yaw = ctl.yaw || 0, fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    const live = W.animals.filter((a) => !a.dead), pick = target ? live.find((a) => a.id === target) : live.filter((a) => { const dx = a.x - body.x, dz = a.z - body.z, d = Math.hypot(dx, dz); return d < 45 && Math.abs(Math.atan2(dx * fz - dz * fx, dx * fx + dz * fz)) < 0.18; }).sort((a, b) => Math.hypot(a.x - body.x, a.z - body.z) - Math.hypot(b.x - body.x, b.z - body.z))[0];
    ev("shot", { at: pick ? pick.id : null }); if (!pick) return null; pick.shots++; const clean = pick.state !== "flee" && pick.shots === 1, part = clean ? "heart" : "body"; pick.hp -= clean ? 9 : 1;
    if (pick.hp <= 0) { pick.dead = true; pick.state = "down"; if (pick.mesh) pick.mesh.rotation.z = Math.PI / 2; const pelt = pkPelt(pick.kind, pick.shots, part); W.pelts.push(pelt); W.camp.raw++; ev("pelt", pelt); return pelt; } return { hit: true }; };
  W.steady = () => W.eye.start(); W.mark = (id) => W.eye.mark(id); W.fire = () => W.eye.fire().map((id) => W.shoot(id));
  W.sell = () => { const store = P.town.find((b) => b.role === "store"); if (!store || Math.hypot(store.x - body.x, store.z - body.z) > (store.r || 6) + 6) return 0; const sum = Math.round(W.pelts.reduce((s, p) => s + p.worth, 0) / W.honour.price); W.coin += sum; ev("sold", { pelts: W.pelts.length, coin: sum }); W.pelts = []; return sum; };
  W.choose = (id) => { const a = W.enc.active; if (a && a.kind === "duel" && id === "accept" && !W.duel) { W.duel = pkDuel({ seed: seed + W.enc.log.length * 97 }); ev("duel-start"); return { kind: "duel", choice: "accept", pending: true }; }
    if (a && a.kind === "lost" && id === "return") for (const q of W.actors) if (q.role === "lost") { const h0 = (P.homesteads || [])[0]; q.home = h0 ? { x: h0.x, z: h0.z } : null; }
    const r = W.enc.resolve(id); if (r) { W.honour.add(r.honour); W.coin = Math.max(0, W.coin + r.coin); ev("encounter-done", r); clearActors(true); } return r; };
  /* POLISH-B: the draw mini-game: F fires; the result settles the duel */
  W.duelFire = () => { const D = W.duel; if (!D || D.phase === "done") return null; const res = D.fire(); W.lastShot = W.clock; flashAt(); return W.endDuel(res); };
  W.endDuel = (res) => { const D = W.duel; if (!D) return null; if (typeof pkKitAct === "function") for (const a of W.actors) if (a.role === "duelist" && a.mesh) pkKitAct(a.mesh, "western", res === "won" ? "down" : "shot"); /* FEEL-A2: the duelist fires, or falls */ W.duel = null; const id = res === "won" ? "accept" : res === "early" ? "shoot first" : "refuse", r = W.enc.resolve(id); if (!r) return null; if (res === "lost") { r.coin = 0; r.honour = 0.02; try { const st = o.hero && o.hero.stats; if (st && typeof st.hp === "number") st.hp = Math.max(1, st.hp - 2); } catch (e) {} }
    r.duel = res; W.honour.add(r.honour); W.coin = Math.max(0, W.coin + r.coin); ev("duel-" + res, { time: D.time }); ev("encounter-done", r); const op = W.actors.find((q) => q.role === "duelist"); if (op && op.mesh && res !== "lost") op.mesh.rotation.x = -Math.PI / 2; clearActors(true); return r; };
  W.greet = (role) => W.honour.greet(role);
  W.restAtCamp = () => { const c = P.camps.find((q) => Math.hypot(q.x - body.x, q.z - body.z) < 8); if (!c) return null; const r = W.camp.rest(o.hero && o.hero.stats, { dayNight: !!bp.dayNight }); ev("rest", r); return r; };
  W.cookAtCamp = () => P.camps.some((q) => Math.hypot(q.x - body.x, q.z - body.z) < 8) && W.camp.cook();
  /* keys: H whistle, B brush, N feed, F shoot, R Steady Eye (then F marks the animal in the sight, R again fires all), 1 to 3 answer an encounter, C camp */
  if (typeof addEventListener === "function") addEventListener("keydown", (e) => { if (W.paused) return; const c = e.code; if (c === "KeyH") W.whistle(); else if (c === "KeyB") W.brush(); else if (c === "KeyN") W.feed(); else if (c === "KeyR") { if (W.eye.on) W.fire(); else W.steady(); } else if (c === "KeyF" && W.duel) W.duelFire(); else if (c === "KeyF") { if (W.eye.on) { const a = W.animals.filter((q) => !q.dead && !W.eye.marks.includes(q.id)).sort((p, q) => Math.hypot(p.x - body.x, p.z - body.z) - Math.hypot(q.x - body.x, q.z - body.z))[0]; if (a) W.mark(a.id); } else W.shoot(); } else if (/^Digit[1-3]$/.test(c) && W.enc.active) W.choose((W.enc.active.choices[+c.slice(5) - 1] || {}).id); else if (c === "KeyC") { W.cookAtCamp(); W.restAtCamp(); } });
  W.update = (dt0) => {
    if (W.paused) return; const slow = W.eye.step(dt0), dt = dt0 * slow; W.clock += dt0; const L = life(), k = horse(), riding = !!(L && k && L.riding === k);
    const sp = riding && k.car ? Math.abs(k.car.speed || 0) : 0; W.gait = pkHorseGait(sp); if (typeof pkMotionKit === "function") { pkMotionHold(ctl, "western", "ride", riding); ctl.gait = Math.min(1, sp / 16); pkMotionHold(ctl, "western", "aim", !riding && !!(W.eye && W.eye.on)); } /* front MOTION: the rider sits his horse by its gait; the Steady Eye holds the aim */ W.bond.ride(dt0, sp);
    if (riding && k.car) { k.car.topSpeed = W.bond.top; if (!W.bond.canGallop() && Math.abs(k.car.speed) > 9.8) k.car.speed = Math.sign(k.car.speed) * 9.8; if (k.v.group.userData.life && k.v.group.userData.life.drive) k.v.group.userData.life.drive(sp, W.gait); }
    if (k && k.come && !riding) { const g = k.v.group, dx = k.come.x - g.position.x, dz = k.come.z - g.position.z, d = Math.hypot(dx, dz); if (d < 0.6) k.come = null; else { const v = Math.min(d, (d > 12 ? 11 : 4) * dt0); g.position.x += (dx / d) * v; g.position.z += (dz / d) * v; if (H) g.position.y = H(g.position.x, g.position.z); g.rotation.y = Math.atan2(dx, dz); k.comeSpeed = v / Math.max(1e-3, dt0); } }
    const hx = riding && k.car ? k.car.x : body.x, hz = riding && k.car ? k.car.z : body.z, hs = riding ? sp : Math.hypot(body.vx || 0, body.vz || 0), shot = W.clock - W.lastShot < 0.4;
    for (const a of W.animals) { a.step(dt, { x: hx, z: hz, speed: hs, shot }); if (a.mesh) { a.mesh.position.set(a.x, H ? H(a.x, a.z) : 0, a.z); a.mesh.rotation.y = a.yaw; if (typeof pkActorSync === "function") { const am = W._am || (W._am = new WeakMap()); let st = am.get(a); if (!st) am.set(a, (st = { maxHp: Math.max(1, a.hp) })); st.hp = a.hp; st.alive = !a.dead; pkActorSync(a.mesh, "western", st); } /* FEEL-A2: a shot animal flinches, a killed one goes down */ if (a.mesh.userData.head) a.mesh.userData.head.position.y = PK_GAME[a.kind].size * (a.state === "graze" && a.speed < 0.2 ? 0.55 : 1.0); } }
    const e = W.enc.step(dt0, riding && onRoad(hx, hz), W.honour.v); if (e) ev("encounter", { kind: e.kind }); if (W.enc.active && W.castOf !== W.enc.active) { W.castOf = W.enc.active; castFor(W.enc.active.kind); }
    /* POLISH-B: the duel's clock, the actors' own small moves, the prints, the flash, and honour in the townsfolk's lines */
    { const dp = W.duel ? W.duel.phase : null; if (dp !== W._duelPh) { W._duelPh = dp; if (dp === "draw" && typeof pkKitAct === "function") for (const a of W.actors) if (a.role === "duelist" && a.mesh) pkKitAct(a.mesh, "western", "aim"); } } /* FEEL-A2: the duelist draws */ if (W.duel) { W.duel.step(dt0); if (W.duel.phase === "done" && W.duel.result === "lost") { W.lastShot = W.clock; W.endDuel("lost"); } }
    for (const a of W.actors) { if (a.gone) continue; if (a.leave != null) { a.leave -= dt0; const tx = a.home ? a.home.x - a.x : Math.sin(a.yaw), tz = a.home ? a.home.z - a.z : Math.cos(a.yaw), d = Math.hypot(tx, tz) || 1; a.x += tx / d * (a.mounted ? 8 : 2.5) * dt0; a.z += tz / d * (a.mounted ? 8 : 2.5) * dt0; a.yaw = Math.atan2(tx, tz); if (a.leave <= 0) { a.gone = true; if (a.mesh) { a.mesh.removeFromParent(); a.mesh = null; } } }
      else if (a.role === "rider") { const dx = hx - a.x, dz = hz - a.z, d = Math.hypot(dx, dz); if (d > 8) { a.x += dx / d * 6 * dt0; a.z += dz / d * 6 * dt0; } a.yaw = Math.atan2(dx, dz); }
      else if (a.role === "lost") { a.wt = (a.wt || 0) + dt0; a.yaw += Math.sin(a.wt * 0.7) * dt0 * 0.6; a.x += Math.sin(a.yaw) * 0.4 * dt0; a.z += Math.cos(a.yaw) * 0.4 * dt0; }
      else if (a.role !== "wagon") a.yaw = Math.atan2(hx - a.x, hz - a.z);
      if (a.role !== "wagon") { a.kind = a.mounted || a.role === "lost" ? "horse" : "boot"; W.tracks.leave(a, W.clock); }
      if (a.mesh) { a.mesh.position.set(a.x, H ? H(a.x, a.z) : 0, a.z); if (a.role !== "wagon") a.mesh.rotation.y = a.yaw; } }
    if (W.actors.length && W.actors.every((a) => a.gone || (a.role === "wagon" && !W.enc.active))) { for (const a of W.actors) if (a.mesh) { a.mesh.removeFromParent(); a.mesh = null; } W.actors = []; }
    if (riding && sp > 0.5) { const hf = W._hoof || (W._hoof = { kind: "horse" }); hf.x = hx; hf.z = hz; hf.yaw = k.car ? k.car.yaw || 0 : 0; W.tracks.leave(hf, W.clock); } /* the horse's own hoof prints */
    printT -= dt0; if (printT <= 0) { printT = 0.25; drawPrints(); }
    if (W.flashT > 0) { W.flashT -= dt0; if (W.flashT <= 0 && W.flash) W.flash.visible = false; }
    { const L2 = life(), api0 = (() => { try { return getApi && getApi(); } catch (e) { return null; } })(), npcs = (api0 && api0.life && api0.life.npcs) || (L2 && L2.npcs) || []; const tier = W.honour.tier;
      if (npcs.length && (W.voiceTier !== tier || W.voiced !== npcs.length)) { W.voiceTier = tier; W.voiced = npcs.length; for (const q of npcs) { const n = q && q.n; if (!n) continue; if (!n._ownLines) n._ownLines = (n.lines || []).slice(); const rl = String(n.role || ""), role = /sheriff|marshal|deputy|law/i.test(rl) ? "sheriff" : /keeper|store|shop|merchant|trader|barkeep|bartend/i.test(rl) ? "keeper" : "townsfolk"; n.honourLine = W.honour.greet(role); n.lines = [n.honourLine, ...n._ownLines.filter((l) => l !== n.honourLine)]; q.line = 0; } ev("voice", { tier }); } }
    if (hud) hud.textContent = `Honour: ${W.honour.tier}   Coin ${W.coin}   Bond ${Math.round(W.bond.bond * 100)}%   Stamina ${Math.round(W.bond.stamina * 100)}%${W.eye.on ? `   STEADY EYE ${W.eye.marks.length}/6` : ""}${W.duel ? (W.duel.phase === "stare" ? "   Steady..." : W.duel.phase === "draw" ? "   DRAW! (F)" : "") : W.enc.active ? `   ${W.enc.active.kind}: ${W.enc.active.choices.map((c, i) => `${i + 1} ${c.says}`).join("  ")}` : ""}`; };
  if (o.stage && o.stage.loop) o.stage.loop((dt) => W.update(Math.min(0.1, dt || 0.016)));
  return W;
}
