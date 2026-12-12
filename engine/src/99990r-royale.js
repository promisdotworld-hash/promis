
/* ---------- the mini battle royale with build fights (front K9, kit 9) ----------
   Runs bp.royale (src/lib/kits/royale.ts): a compact field with named places, everyone drops in from the sky, loots weapons and supplies by
   rarity, hits things for material and builds walls, ramps and floors on a grid, and survives a storm that closes in five steps until one is
   left. 12 fighters: the players in the world, bots for the rest. Original content only: the weapons, supplies, names and looks are Promis's own.
   pkRoyaleSim is the match as plain arithmetic (no three.js), so a test plays whole matches headless; pkRoyaleNet shares it through the world's
   session (the host runs the match, guests send what they do and see what the host says); pkRoyaleWorld draws it in a world. */

const PK_ROYALE_RARITY = [
  { name: "common", color: "#9aa3ad", mult: 1 }, { name: "uncommon", color: "#4fd36a", mult: 1.08 }, { name: "rare", color: "#4aa8ff", mult: 1.16 },
  { name: "epic", color: "#b46cff", mult: 1.25 }, { name: "legendary", color: "#ffb43a", mult: 1.35 },
];
/* the rarity table, in percent per tier of loot spot: a poor spot (between places) and a rich spot (at a named place) */
const PK_ROYALE_TABLE = [[55, 28, 12, 4, 1], [30, 32, 22, 12, 4]];
const PK_ROYALE_WEAPONS = {
  pop: { name: "Pop Blaster", dmg: 16, every: 0.32, range: 34, pellets: 1, spread: 0.02 },
  thump: { name: "Thump Cannon", dmg: 11, every: 0.95, range: 11, pellets: 6, spread: 0.12 },
  line: { name: "Line Rifle", dmg: 32, every: 0.9, range: 75, pellets: 1, spread: 0.008 },
  buzz: { name: "Buzz Repeater", dmg: 8, every: 0.11, range: 24, pellets: 1, spread: 0.05 },
};
const PK_ROYALE_ITEMS = { patch: { name: "Patch Kit", heal: 35, time: 2.4 }, tonic: { name: "Shell Tonic", shield: 45, time: 1.8 } };
const PK_ROYALE = { grid: 4, cost: 10, pieceHp: 150, matsMax: 500, slots: 5, sight: 26, speed: 5.6, dropY: 110, dropFall: 9, dropGlide: 16, gatherR: 3.4, botDmg: 0.42 };
const PK_ROYALE_ACC = { easy: 0.08, normal: 0.13, hard: 0.2 };

function pkRoyaleRng(seed) { let a = (seed >>> 0) || 1; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
/** A rarity rolled from the table for a spot's tier. */
function pkRoyaleRarity(r, tier) { const row = PK_ROYALE_TABLE[tier ? 1 : 0]; let v = r() * 100; for (let i = 0; i < row.length; i++) { v -= row[i]; if (v < 0) return i; } return row.length - 1; }
/** What lies at a loot spot: a weapon, a supply or ammo, with its rarity. */
function pkRoyaleRoll(r, tier) { const x = r(), rar = pkRoyaleRarity(r, tier);
  if (x < 0.58) { const ids = Object.keys(PK_ROYALE_WEAPONS); return { kind: "weapon", id: ids[Math.floor(r() * ids.length)], rarity: rar }; }
  if (x < 0.85) return { kind: "item", id: r() < 0.55 ? "patch" : "tonic", rarity: rar }; return { kind: "ammo", id: "ammo", n: 30 + Math.floor(r() * 30), rarity: 0 }; }
/** Where the storm is at match time t: its centre and radius now, the next circle, the damage a second outside, and the time to the next change. */
function pkRoyaleStorm(sched, R, centers, t) {
  let t0 = 0, r0 = R, c0 = centers[0];
  for (let i = 0; i < sched.length; i++) { const p = sched[i], c1 = centers[i + 1], r1 = p.r * R;
    if (t < t0 + p.wait) return { x: c0.x, z: c0.z, r: r0, nx: c1.x, nz: c1.z, nr: r1, dmg: i ? sched[i - 1].dmg : p.dmg, phase: i, shrinking: false, left: t0 + p.wait - t };
    if (t < t0 + p.wait + p.shrink) { const k = (t - t0 - p.wait) / p.shrink; return { x: c0.x + (c1.x - c0.x) * k, z: c0.z + (c1.z - c0.z) * k, r: r0 + (r1 - r0) * k, nx: c1.x, nz: c1.z, nr: r1, dmg: p.dmg, phase: i, shrinking: true, left: t0 + p.wait + p.shrink - t }; }
    t0 += p.wait + p.shrink; r0 = r1; c0 = c1; }
  const last = sched[sched.length - 1]; return { x: c0.x, z: c0.z, r: r0, nx: c0.x, nz: c0.z, nr: r0, dmg: last.dmg, phase: sched.length, shrinking: false, left: 0 };
}
/** A wall piece's two ends (it stands on a cell's edge, on the side it faces). */
function pkRoyaleWallEnds(p) { const G = PK_ROYALE.grid, x0 = p.i * G, z0 = p.j * G; switch (p.dir) { case 0: return [x0, z0 + G, x0 + G, z0 + G]; case 1: return [x0 + G, z0, x0 + G, z0 + G]; case 2: return [x0, z0, x0 + G, z0]; default: return [x0, z0, x0, z0 + G]; } }
function pkRoyaleCross(ax, az, bx, bz, cx, cz, dx, dz) { const d = (bx - ax) * (dz - cz) - (bz - az) * (dx - cx); if (Math.abs(d) < 1e-9) return -1; const u = ((cx - ax) * (dz - cz) - (cz - az) * (dx - cx)) / d, v = ((cx - ax) * (bz - az) - (cz - az) * (bx - ax)) / d; return u >= 0 && u <= 1 && v >= 0 && v <= 1 ? u : -1; }

/** The match. cfg: { R, cx, cz, seed, players, difficulty, pois, loot, props, storm, humans: [ids], mirror } -> the sim. */
function pkRoyaleSim(cfg = {}) {
  const r = pkRoyaleRng(cfg.seed || 1), R = cfg.R || 90, cx = cfg.cx || 0, cz = cfg.cz || 0, sched = cfg.storm || [{ wait: 90, shrink: 60, r: 0.62, dmg: 1 }, { wait: 70, shrink: 50, r: 0.36, dmg: 2 }, { wait: 60, shrink: 45, r: 0.18, dmg: 4 }, { wait: 45, shrink: 40, r: 0.07, dmg: 7 }, { wait: 30, shrink: 40, r: 0, dmg: 12 }];
  const N = Math.max(2, Math.min(16, cfg.players || 12)), acc = PK_ROYALE_ACC[cfg.difficulty] || PK_ROYALE_ACC.normal, humans = (cfg.humans || []).slice(0, N);
  const pois = (cfg.pois && cfg.pois.length ? cfg.pois : [{ name: "Middle", x: cx, z: cz, r: 9 }]).map((p) => ({ ...p }));
  /* the storm's circles: each next one lies inside the one before (and on the field) */
  const centers = [{ x: cx, z: cz }]; { let px = cx, pz = cz, pr = R; for (const p of sched) { const nr = p.r * R, room = Math.max(0, pr - nr), a = r() * Math.PI * 2, d = Math.sqrt(r()) * room * 0.85; px += Math.cos(a) * d; pz += Math.sin(a) * d; centers.push({ x: px, z: pz }); pr = nr; } }
  /* the loot on the ground: one or two things per spot */
  const ground = []; for (const l of cfg.loot || []) { const n = 1 + (r() < 0.35 ? 1 : 0); for (let k = 0; k < n; k++) ground.push({ ...pkRoyaleRoll(r, l.tier), x: l.x + (k ? 0.8 : 0), z: l.z, taken: false }); }
  const props = (cfg.props || []).map((p) => ({ ...p, hp: p.kind === "crate" ? 50 : 100 }));
  /* the fighters: the players named first, bots for the rest; everyone starts in the sky on the drop line */
  const actors = [], la = r() * Math.PI * 2;
  for (let i = 0; i < N; i++) { const human = i < humans.length, k = (i / N) * 2 - 1, sx = cx + Math.cos(la) * R * 1.1 * k, sz = cz + Math.sin(la) * R * 1.1 * k, poi = pois[Math.floor(r() * pois.length)];
    actors.push({ i, id: human ? String(humans[i]) : "bot" + i, human, ext: human, name: human ? "Player " + (i + 1) : "Bot " + (i + 1), x: sx, z: sz, y: PK_ROYALE.dropY, face: 0, hp: 100, shield: 0, alive: true, landed: false, place: 0, kills: 0,
      slots: [null, null, null, null, null], sel: 0, ammo: 24, mats: 0, cool: 0, use: null, hurtT: 0, hurtBy: -1, buildT: 0, think: r() * 0.2,
      target: { x: poi.x + (r() - 0.5) * 8, z: poi.z + (r() - 0.5) * 8 }, goal: null, aimErr: 0 }); }
  const builds = [], buildKey = new Map(), events = [];
  const S = { cfg, R, cx, cz, centers, sched, t: 0, actors, ground, props, builds, events, over: false, winner: null, alive: N, pois, mirror: !!cfg.mirror, stats: { shots: 0, hits: 0, built: 0 } };
  const weaponOf = (a) => { const s = a.slots[a.sel]; if (s && s.kind === "weapon") return s; for (const q of a.slots) if (q && q.kind === "weapon") return q; return null; };
  const freeSlot = (a) => a.slots.indexOf(null);
  S.storm = () => pkRoyaleStorm(sched, R, centers, S.t);
  /** Take what lies at the actor's feet (a better weapon swaps for the worst one when the bar is full). */
  const pick = (a) => { for (const g of ground) { if (g.taken || Math.hypot(g.x - a.x, g.z - a.z) > 1.8) continue;
      if (g.kind === "ammo") { a.ammo = Math.min(240, a.ammo + g.n); g.taken = true; continue; }
      let s = freeSlot(a); if (s < 0 && g.kind === "weapon") { let worst = -1, wv = 99; a.slots.forEach((q, k) => { if (q && q.kind === "weapon" && q.rarity < wv) { wv = q.rarity; worst = k; } }); if (worst >= 0 && g.rarity > wv) { const old = a.slots[worst]; ground.push({ ...old, x: a.x + 0.6, z: a.z, taken: false }); s = worst; } }
      if (s < 0) continue; a.slots[s] = { kind: g.kind, id: g.id, rarity: g.rarity }; g.taken = true; if (g.kind === "weapon" && !weaponOf(a)) a.sel = s; } };
  /** Fire the actor's weapon along (dx, dz): the first fighter or wall on the line is hit. Bots aim with an error by their skill. Returns hits. */
  S.shoot = (a, dx, dz) => { if (!a.alive || !a.landed || a.cool > 0 || a.use) return 0; const w = weaponOf(a); if (!w || a.ammo <= 0) return 0; const W = PK_ROYALE_WEAPONS[w.id], mult = PK_ROYALE_RARITY[w.rarity].mult;
    a.cool = W.every; a.ammo--; S.stats.shots++; const L = Math.hypot(dx, dz) || 1; let hits = 0; events.push({ k: "shot", a: a.i, x: a.x, z: a.z, dx: dx / L, dz: dz / L, w: w.id });
    for (let p = 0; p < W.pellets; p++) { const sp = (r() - 0.5) * 2 * W.spread + (a.human ? 0 : a.aimErr), c = Math.cos(sp), s = Math.sin(sp), ux = (dx * c - dz * s) / L, uz = (dx * s + dz * c) / L;
      let best = null, bt = W.range; for (const b of actors) { if (b === a || !b.alive || !b.landed) continue; const rx = b.x - a.x, rz = b.z - a.z, t = rx * ux + rz * uz; if (t <= 0 || t > bt) continue; const perp = Math.abs(rx * uz - rz * ux); if (perp < 0.6) { best = b; bt = t; } }
      let wall = null, wt = bt; for (const q of builds) { if (q.kind !== "wall" || q.hp <= 0 || q.edit) continue; /* FEEL-B: a door or a window lets shots through */ const e = pkRoyaleWallEnds(q), u = pkRoyaleCross(a.x, a.z, a.x + ux * bt, a.z + uz * bt, e[0], e[1], e[2], e[3]); if (u >= 0 && u * bt < wt) { wall = q; wt = u * bt; } }
      const fall = 1 - 0.35 * (bt / W.range), dmg = W.dmg * mult * fall * (a.human ? 1 : PK_ROYALE.botDmg);
      if (wall) { wall.hp -= dmg; if (wall.hp <= 0) S._unbuild(wall); continue; }
      if (best) { hits++; S.stats.hits++; const sh = Math.min(best.shield, dmg); best.shield -= sh; best.hp -= dmg - sh; best.hurtT = 1.2; best.hurtBy = a.i; if (best.hp <= 0) S._kill(best, a); } }
    return hits; };
  /** Hit the nearest prop in reach for building material. */
  S.gather = (a) => { if (!a.alive || !a.landed || a.cool > 0) return false; let best = null, bd = PK_ROYALE.gatherR; for (const p of props) { if (p.hp <= 0) continue; const d = Math.hypot(p.x - a.x, p.z - a.z); if (d < bd) { bd = d; best = p; } }
    if (!best) return false; a.cool = 0.35; best.hp -= 25; a.mats = Math.min(PK_ROYALE.matsMax, a.mats + 10); events.push({ k: "gather", a: a.i, p: props.indexOf(best), gone: best.hp <= 0 }); return true; };
  /** Build a piece where the actor faces: a wall on the edge of the next cell, a ramp or a floor in it. Snaps to the grid at once. */
  S.build = (a, kind) => { if (!a.alive || !a.landed || a.mats < PK_ROYALE.cost || !/^(wall|ramp|floor)$/.test(kind)) return null; const G = PK_ROYALE.grid, f = a.face, fx = Math.sin(f), fz = Math.cos(f);
    const dir = Math.abs(fx) > Math.abs(fz) ? (fx > 0 ? 1 : 3) : (fz > 0 ? 0 : 2), i = Math.floor(a.x / G), j = Math.floor(a.z / G), ti = kind === "wall" ? i : Math.floor((a.x + fx * G * 0.75) / G), tj = kind === "wall" ? j : Math.floor((a.z + fz * G * 0.75) / G);
    const key = kind + ":" + ti + ":" + tj + ":" + (kind === "floor" ? 0 : dir); if (buildKey.has(key)) return null;
    const p = { id: builds.length ? builds[builds.length - 1].id + 1 : 1, kind, i: ti, j: tj, dir, hp: PK_ROYALE.pieceHp, by: a.i, x: (ti + 0.5) * G, z: (tj + 0.5) * G, at: S.t };
    a.mats -= PK_ROYALE.cost; builds.push(p); buildKey.set(key, p); S.stats.built++; events.push({ k: "build", p }); return p; };
  S._unbuild = (p) => { const i = builds.indexOf(p); if (i >= 0) builds.splice(i, 1); for (const [k, v] of buildKey) if (v === p) buildKey.delete(k); events.push({ k: "break", id: p.id }); };
  /** FEEL-B: edit the actor's own piece ahead (within 5 m, in front or under him): a wall goes plain, door, window, plain; a floor gets a hole
      and back; a ramp turns to run the other way. Free, at once. Returns the piece or null. */
  S.edit = (a) => { if (!a.alive || !a.landed) return null; const fx = Math.sin(a.face), fz = Math.cos(a.face); let best = null, bd = 1e9;
    for (const q of builds) { if (q.by !== a.i || q.hp <= 0) continue; let px = q.x, pz = q.z; if (q.kind === "wall") { const e = pkRoyaleWallEnds(q); px = (e[0] + e[2]) / 2; pz = (e[1] + e[3]) / 2; }
      const dx = px - a.x, dz = pz - a.z, d = Math.hypot(dx, dz); if (d > 5) continue; const dot = d > 0.01 ? (dx * fx + dz * fz) / d : 1, ahead = d < 1.6 ? Math.max(dot, 0.4) : dot; if (ahead < 0.35) continue; const score = d - ahead * 3; /* what he faces first; a piece he stands on still counts */ if (score < bd) { bd = score; best = q; } }
    if (!best) return null; const q = best;
    if (q.kind === "wall") q.edit = !q.edit ? "door" : q.edit === "door" ? "window" : undefined;
    else if (q.kind === "floor") q.edit = q.edit ? undefined : "hole";
    else { for (const [k, v] of buildKey) if (v === q) buildKey.delete(k); q.dir = (q.dir + 2) % 4; buildKey.set("ramp:" + q.i + ":" + q.j + ":" + q.dir, q); }
    q.v = (q.v || 0) + 1; events.push({ k: "edit", id: q.id, e: q.edit || "", dir: q.dir }); return q; };
  /** Use a supply in the bar (it takes a moment; moving on cancels nothing, a hit does not either). */
  S.useItem = (a, slot) => { const s = a.slots[slot]; if (!a.alive || !s || s.kind !== "item" || a.use) return false; const I = PK_ROYALE_ITEMS[s.id]; a.use = { slot, left: I.time }; return true; };
  S._kill = (b, by) => { if (!b.alive) return; b.alive = false; b.hp = 0; b.place = S.alive; S.alive--; if (by && by !== b) by.kills++; events.push({ k: "out", a: b.i, by: by ? by.i : -1, place: b.place });
    for (const q of b.slots) if (q) ground.push({ ...q, x: b.x + (r() - 0.5) * 2, z: b.z + (r() - 0.5) * 2, taken: false }); if (b.ammo > 0) ground.push({ kind: "ammo", id: "ammo", n: Math.min(60, b.ammo), rarity: 0, x: b.x, z: b.z, taken: false });
    if (S.alive <= 1) { S.over = true; S.winner = actors.find((q) => q.alive) || b; S.winner.place = 1; events.push({ k: "win", a: S.winner.i }); } };
  /** Turn a bot into a player who joined (the bot's place in the match is theirs from now on). */
  S.claim = (id) => { id = String(id); let a = actors.find((q) => q.id === id); if (a) return a; a = actors.find((q) => !q.human && q.alive && !q.landed) || actors.find((q) => !q.human && q.alive); if (!a) return null; a.id = id; a.human = true; a.ext = true; a.name = "Player " + (a.i + 1); return a; };
  S.release = (id) => { const a = actors.find((q) => q.id === String(id)); if (!a || !a.human) return; a.human = false; a.ext = false; a.id = "bot" + a.i; a.name = "Bot " + (a.i + 1); };
  S.byId = (id) => actors.find((q) => q.id === String(id)) || null;

  /* the bots: drop to a place, loot, keep to the circle, fight what they see, build a wall when shot, heal when it is quiet */
  const bot = (a, dt) => { a.think -= dt; const st = S.storm();
    let enemy = null, ed = PK_ROYALE.sight; for (const b of actors) { if (b === a || !b.alive || !b.landed) continue; const d = Math.hypot(b.x - a.x, b.z - a.z); if (d < ed) { ed = d; enemy = b; } }
    /* early on a bot loots before it fights (unless one comes close), and a hurt bot breaks off and runs for the circle */
    if (enemy && ((S.t < 70 && ed > 9) || (a.hp + a.shield < 35 && ed > 6))) { if (a.hp + a.shield < 35) { const st0 = S.storm(), fx = a.x - enemy.x, fz = a.z - enemy.z, L0 = Math.hypot(fx, fz) || 1; a.x += (fx / L0 * 0.6 + (st0.nx - a.x) / (Math.hypot(st0.nx - a.x, st0.nz - a.z) || 1) * 0.4) * PK_ROYALE.speed * dt; a.z += (fz / L0 * 0.6 + (st0.nz - a.z) / (Math.hypot(st0.nx - a.x, st0.nz - a.z) || 1) * 0.4) * PK_ROYALE.speed * dt; } enemy = null; }
    const w = weaponOf(a), W = w ? PK_ROYALE_WEAPONS[w.id] : null; let mx = 0, mz = 0;
    const outNext = Math.hypot(a.x - st.nx, a.z - st.nz) > st.nr * 0.9, outNow = Math.hypot(a.x - st.x, a.z - st.z) > st.r - 2;
    if (a.hp < 60 && !a.use && (!enemy || ed > 18)) { const k = a.slots.findIndex((q) => q && q.kind === "item" && (q.id === "patch" ? a.hp < 70 : a.shield < 50)); if (k >= 0) S.useItem(a, k); }
    if (outNow || (outNext && st.shrinking) || (outNext && st.left < 25)) { mx = st.nx - a.x; mz = st.nz - a.z; }
    else if (enemy && W && a.ammo > 0) { const want = W.range * 0.7; const dx = enemy.x - a.x, dz = enemy.z - a.z; a.face = Math.atan2(dx, dz);
      if (ed > want) { mx = dx; mz = dz; } else { const side = (a.i % 2 ? 1 : -1); mx = dz * side; mz = -dx * side; }
      if (a.cool <= 0 && ed < W.range) { const p = acc * (cfg.difficulty === "hard" ? 1.1 : 1) * Math.max(0.15, 1 - 0.6 * ed / W.range); a.aimErr = r() < p ? 0 : (r() < 0.5 ? -1 : 1) * (0.12 + r() * 0.2); S.shoot(a, dx, dz); }
      if (a.hurtT > 0 && a.buildT <= 0 && a.mats >= PK_ROYALE.cost && r() < (cfg.difficulty === "easy" ? 0.25 : cfg.difficulty === "hard" ? 0.7 : 0.45)) { a.buildT = 1.6; const by = actors[a.hurtBy]; if (by) a.face = Math.atan2(by.x - a.x, by.z - a.z); S.build(a, "wall"); } }
    else { if (a.mats < 30 && a.cool <= 0) { const near = props.find((p) => p.hp > 0 && Math.hypot(p.x - a.x, p.z - a.z) < PK_ROYALE.gatherR); if (near) { a.face = Math.atan2(near.x - a.x, near.z - a.z); S.gather(a); } }
      if (!a.goal || a.think <= 0 || (a.goal.g && a.goal.g.taken)) { a.think = 0.6; let best = null, bd = 1e9; const need = !w || a.slots.filter(Boolean).length < 3;
        for (const g of ground) { if (g.taken) continue; if (Math.hypot(g.x - st.nx, g.z - st.nz) > st.nr * 0.95 && st.phase > 0) continue; const d = Math.hypot(g.x - a.x, g.z - a.z); if (d < bd) { bd = d; best = g; } }
        if (best && (need || bd < 25)) a.goal = { x: best.x, z: best.z, g: best }; else { const ang = r() * Math.PI * 2, d = r() * st.nr * 0.6; a.goal = { x: st.nx + Math.cos(ang) * d, z: st.nz + Math.sin(ang) * d, g: null }; } }
      mx = a.goal.x - a.x; mz = a.goal.z - a.z; if (Math.hypot(mx, mz) < 0.8) { mx = 0; mz = 0; } }
    const L = Math.hypot(mx, mz); if (L > 0.01) { const sp = PK_ROYALE.speed * (a.use ? 0.5 : 1); a.x += (mx / L) * sp * dt; a.z += (mz / L) * sp * dt; if (!enemy) a.face = Math.atan2(mx, mz); } };

  S.step = (dt) => { if (S.over || S.mirror) { if (S.mirror) S.t += dt; return; } dt = Math.min(0.1, dt); S.t += dt; if (S.beforeClear) S.beforeClear(); /* FEEL-B: the net reads what happened between steps (a guest's edit, a break) before the list clears */ events.length = 0; const st = S.storm();
    for (const a of actors) { if (!a.alive) continue; a.cool = Math.max(0, a.cool - dt); a.hurtT = Math.max(0, a.hurtT - dt); a.buildT = Math.max(0, a.buildT - dt);
      if (!a.landed) { if (!a.ext) { const dx = a.target.x - a.x, dz = a.target.z - a.z, d = Math.hypot(dx, dz); if (d > 0.5) { const k = Math.min(1, (PK_ROYALE.dropGlide * dt) / d); a.x += dx * k; a.z += dz * k; } a.y -= PK_ROYALE.dropFall * dt; if (a.y <= 0 && d < 30) { a.y = 0; a.landed = true; } else if (a.y < 0) a.y = 0.01; } else if (a.y <= 0) { a.y = 0; a.landed = true; } continue; }
      if (a.use) { a.use.left -= dt; if (a.use.left <= 0) { const s = a.slots[a.use.slot]; if (s && s.kind === "item") { const I = PK_ROYALE_ITEMS[s.id], m = PK_ROYALE_RARITY[s.rarity].mult; if (I.heal) a.hp = Math.min(100, a.hp + I.heal * m); if (I.shield) a.shield = Math.min(100, a.shield + I.shield * m); a.slots[a.use.slot] = null; } a.use = null; } }
      if (!a.ext) bot(a, dt);
      /* the field's edge holds everyone in */ const d0 = Math.hypot(a.x - cx, a.z - cz); if (d0 > R) { a.x = cx + (a.x - cx) * R / d0; a.z = cz + (a.z - cz) * R / d0; }
      pick(a); }
    /* the storm hurts whoever is outside it; the last one standing is never killed by it in the same moment as the others */
    const dying = []; for (const a of actors) { if (!a.alive || !a.landed) continue; if (Math.hypot(a.x - st.x, a.z - st.z) > st.r) { a.hp -= st.dmg * dt; if (a.hp <= 0) dying.push(a); } }
    if (dying.length && S.alive - dying.length < 1) { dying.sort((p, q) => q.hp - p.hp); dying.shift().hp = 0.1; }
    for (const a of dying) S._kill(a, null); };
  /** Where everyone ended: placement order (1 is the winner). */
  S.summary = () => ({ time: S.t, winner: S.winner ? S.winner.i : -1, places: actors.map((a) => ({ i: a.i, name: a.name, place: a.alive ? 1 : a.place, kills: a.kills, human: a.human })).sort((p, q) => p.place - q.place) });
  return S;
}

/** Shares a match through the world's session (99999f-session.js): the host runs pkRoyaleSim and says, ten times a second, where everyone is,
    what was built, taken and broken, and how the storm stands; a guest sends where he is and what he does (shoot, build, gather, use, pick a
    slot) and plays back what the host says. A newcomer takes a bot's place. me: the local player's actor id (the session's id). */
function pkRoyaleNet(sim, session, me) { if (!sim || !session || !session.joined) return null; const S = session, num = (v) => (Number.isFinite(+v) ? +v : 0); let acc = 0, mineAcc = 0, seenBuild = 0, takenKey = "";
  const host = () => !!S.host;
  S.on("rq:in", (d, p) => { if (!host() || !p) return; const a = sim.claim(p.id); if (!a) return; if (d.x != null) { a.x = num(d.x); a.z = num(d.z); a.y = Math.max(0, num(d.y)); a.face = num(d.f); if (a.y <= 0.05) a.landed = true; } });
  S.on("rq:do", (d, p) => { if (!host() || !p || !d) return; const a = sim.byId(p.id); if (!a) return; a.face = num(d.f ?? a.face);
    if (d.k === "shoot") sim.shoot(a, num(d.dx), num(d.dz)); else if (d.k === "build" && typeof d.b === "string") sim.build(a, d.b); else if (d.k === "gather") sim.gather(a); else if (d.k === "use") sim.useItem(a, num(d.s) | 0); else if (d.k === "sel") a.sel = Math.max(0, Math.min(4, num(d.s) | 0)); else if (d.k === "edit") sim.edit(a); });
  S.on("rq:s", (d) => { if (host() || !d || !Array.isArray(d.a)) return; sim.t = num(d.tm); /* the message's own type rides in t, so the match time is tm */
    const mine0 = sim.byId(me), myRow = d.a.find((row) => Array.isArray(row) && String(row[1]) === String(me));
    /* the host may have given this player another slot than the guest's own copy: the guest's place moves to that slot first */
    if (myRow && mine0 && sim.actors[myRow[0] | 0] && sim.actors[myRow[0] | 0] !== mine0) { const a = sim.actors[myRow[0] | 0]; a.x = mine0.x; a.z = mine0.z; a.y = mine0.y; a.face = mine0.face; a.landed = mine0.landed; mine0.id = "bot" + mine0.i; mine0.human = false; a.id = String(me); }
    for (const row of d.a.slice(0, 16)) { const a = sim.actors[row[0] | 0]; if (!a) continue;
      a.id = String(row[1]).slice(0, 40); a.human = a.id !== "bot" + a.i; if (a.id === String(me)) { a.hp = num(row[5]); a.shield = num(row[6]); a.alive = !!row[7]; a.mats = num(row[9]); a.ammo = num(row[10]); a.slots = Array.isArray(row[11]) ? row[11].slice(0, 5).map((q) => (q ? { kind: q[0], id: q[1], rarity: q[2] | 0 } : null)) : a.slots; a.place = row[8] | 0; continue; }
      /* POLISH-C: the others glide from where they are drawn to the host's point over one snapshot (0.1 s); a first sight or a long jump snaps */
      { const nx = num(row[2]), nz = num(row[3]), ny = num(row[4]); if (a.ix == null || Math.hypot(nx - a.x, nz - a.z) > 12) { a.x = nx; a.z = nz; a.y = ny; a.fx = nx; a.fz = nz; a.fy = ny; a.ip = 1; } else { a.fx = a.x; a.fz = a.z; a.fy = a.y; a.ip = 0; } a.ix = nx; a.iz = nz; a.iy = ny; }
      a.hp = num(row[5]); a.shield = num(row[6]); a.alive = !!row[7]; a.place = row[8] | 0; a.landed = a.iy <= 0.05; }
    if (Array.isArray(d.b)) for (const p of d.b) if (!sim.builds.some((q) => q.id === p.id)) sim.builds.push({ ...p, hp: num(p.hp) || PK_ROYALE.pieceHp });
    if (Array.isArray(d.e)) for (const row of d.e.slice(0, 64)) { if (!Array.isArray(row)) continue; const q = sim.builds.find((b) => b.id === (row[0] | 0)); if (!q) continue; const e = String(row[1] || ""); q.edit = /^(door|window|hole)$/.test(e) ? e : undefined; q.dir = (row[2] | 0) & 3; q.v = (q.v || 0) + 1; }
    if (Array.isArray(d.x)) for (const id of d.x) { const q = sim.builds.find((b) => b.id === id); if (q) sim.builds.splice(sim.builds.indexOf(q), 1); }
    if (Array.isArray(d.g)) for (const k of d.g) if (sim.ground[k]) sim.ground[k].taken = true;
    sim.alive = num(d.n); if (d.w != null && d.w >= 0) { sim.over = true; sim.winner = sim.actors[d.w | 0]; } });
  const broke = [], edited = new Map();
  /* FEEL-B: breaks and edits are read after every step (the sim clears its events each step, a snapshot comes every 0.1 s) */
  const collect = () => { for (const e of sim.events) { if (e.k === "break" && !broke.includes(e.id)) broke.push(e.id); else if (e.k === "edit") edited.set(e.id, [e.id, e.e, e.dir]); } };
  sim.beforeClear = collect;
  const snap = () => { collect();
    const a = sim.actors.map((q) => [q.i, q.id, +q.x.toFixed(2), +q.z.toFixed(2), +q.y.toFixed(2), Math.round(q.hp), Math.round(q.shield), q.alive ? 1 : 0, q.place, q.mats, q.ammo, q.human ? q.slots.map((s) => (s ? [s.kind, s.id, s.rarity] : 0)) : 0]);
    const nb = sim.builds.filter((p) => p.id > seenBuild).map((p) => ({ id: p.id, kind: p.kind, i: p.i, j: p.j, dir: p.dir, x: p.x, z: p.z, hp: Math.round(p.hp), by: p.by })); if (nb.length) seenBuild = Math.max(seenBuild, ...nb.map((p) => p.id));
    const g = []; sim.ground.forEach((q, k) => { if (q.taken) g.push(k); }); const gk = g.join(","); const gSend = gk !== takenKey ? g : null; takenKey = gk;
    const ed = [...edited.values()]; edited.clear(); return { tm: +sim.t.toFixed(2), a, b: nb, x: broke.splice(0), e: ed.length ? ed : undefined, g: gSend, n: sim.alive, w: sim.over && sim.winner ? sim.winner.i : -1 }; };
  return {
    /** A peer came: he takes a bot's place now (the host). */ join(id) { if (host()) sim.claim(id); },
    leave(id) { if (host()) sim.release(id); },
    /** What the local player does, sent to the host (the host does it itself). */
    act(k, d = {}) { const a = sim.byId(me); if (!a) return false; if (host()) { if (k === "shoot") return sim.shoot(a, d.dx, d.dz); if (k === "build") return sim.build(a, d.b); if (k === "gather") return sim.gather(a); if (k === "use") return sim.useItem(a, d.s | 0); if (k === "sel") { a.sel = d.s | 0; return true; } if (k === "edit") return sim.edit(a); return false; } S.toHost("rq:do", { k, f: +a.face.toFixed(2), ...d }); return true; },
    update(dt) { acc += dt; mineAcc += dt; const a = sim.byId(me); if (host()) collect();
      if (!host()) for (const q of sim.actors) if (q !== a && q.ix != null && q.ip < 1) { q.ip = Math.min(1, q.ip + dt / 0.1); q.x = q.fx + (q.ix - q.fx) * q.ip; q.z = q.fz + (q.iz - q.fz) * q.ip; q.y = q.fy + (q.iy - q.fy) * q.ip; }
      if (!host() && a && mineAcc >= 0.1) { mineAcc = 0; S.toHost("rq:in", { x: +a.x.toFixed(2), z: +a.z.toFixed(2), y: +a.y.toFixed(2), f: +a.face.toFixed(2) }); }
      if (host() && acc >= 0.1) { acc = 0; if (S.peers().length) S.all("rq:s", snap()); } },
    get host() { return host(); } };
}

/** Draws and plays the match in a world: the local hero is actor 0 (or the claimed one in a shared world), drops from the sky steering by the
    keys toward the place under the camera, then loots, shoots (F or click), builds (B wall, V ramp, C floor), gathers (G), uses a supply (H),
    picks a slot (1 to 5). The bots are plain figures, the builds solid for the hero, the storm a glowing wall, a minimap with the circles. */
function pkRoyaleWorld(o = {}) {
  const { ctl, bp, scene, phys, stage } = o, R0 = bp.royale; if (!R0 || !ctl) return null;
  const T3 = typeof THREE !== "undefined" && !!scene, body = ctl.body, sp = bp.spawn || { x: 0, z: 0 }, yAt = (x, z) => (o.H ? o.H(x, z) : 0);
  /* a shared world: the session comes up after the kit starts (the world makes it last), so it is looked for each step; the local player is
     "me" until then, and takes the session's id when it is joined (the host keeps running the match, a guest plays back the host's) */
  const sessOf = () => { const A = o.getApi && o.getApi(), s = A && A.session; if (s && s.core && s.core.joined) return s.core; return o.session && o.session.joined ? o.session : null; };
  let meId = "me";
  const cfgOf = () => ({ R: R0.R, cx: sp.x, cz: sp.z, seed: R0.seed, players: R0.players, difficulty: R0.difficulty, pois: R0.pois, loot: R0.loot, props: R0.props, storm: R0.storm, humans: [meId] });
  const W = { royale: R0, sim: pkRoyaleSim(cfgOf()), clock: 0, net: null, drawn: { actors: 0, builds: 0 } };
  W.attach = (session) => { if (W.net || !session) return W.net; const a0 = W.sim.byId(meId); meId = String(session.id); if (a0) a0.id = meId; if (!session.host) W.sim.mirror = true;
    W.net = pkRoyaleNet(W.sim, session, meId); if (W.net && session.peers) for (const p of session.peers()) W.net.join(p.id);
    if (session.onPeers) session.onPeers((kind, p) => { if (!W.net || !p) return; if (kind === "join") W.net.join(p.id); else if (kind === "leave") W.net.leave(p.id); });
    if (session.onHost) session.onHost((isHost) => { W.sim.mirror = !isHost; }); return W.net; };
  const me = () => W.sim.byId(meId) || W.sim.actors[0];
  /* the hero starts in the sky above the drop line */
  { const a = me(); ctl.place(a.x, yAt(a.x, a.z) + a.y, a.z, ctl.yaw); }
  const mat = (c, e) => (T3 ? new THREE.MeshStandardMaterial({ color: (typeof pksKitColor === "function" ? pksKitColor(c, bp) : c), roughness: 0.7, ...(e ? { emissive: e, emissiveIntensity: 0.5 } : {}) }) : null);
  /* the bots and far players: one capsule each, coloured; the loot glows in its rarity colour */
  const figs = [], loots = [], pieces = new Map(), propsM = [];
  if (T3) { for (const a of W.sim.actors) { const m = new THREE.Mesh((typeof pksDressGeo === "function" && pksDressGeo(a.human ? "hero" : "figure-scout", 1.9)) || new THREE.CapsuleGeometry(0.4, 1.1, 3, 8), mat(a.human ? "#ffd84a" : R0.look.accent)); if (typeof pksDressify === "function") pksDressify(m, pksStyleOf(bp)); m.castShadow = true; scene.add(m); figs.push(m); }
    for (const g of W.sim.ground) { const m = new THREE.Mesh(g.kind === "weapon" ? new THREE.BoxGeometry(0.9, 0.25, 0.25) : new THREE.OctahedronGeometry(0.28, 0), mat(PK_ROYALE_RARITY[g.rarity].color, PK_ROYALE_RARITY[g.rarity].color)); m.position.set(g.x, yAt(g.x, g.z) + 0.5, g.z); scene.add(m); loots.push(m); }
    for (const p of W.sim.props) if (p.kind === "crate") { const m = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.4, 1.4), mat("#a87a4a")); m.position.set(p.x, yAt(p.x, p.z) + 0.7, p.z); scene.add(m); propsM.push([p, m]); if (phys && phys.add) phys.add(p.x, yAt(p.x, p.z), p.z, 1.4, 1.4, 1.4); }
    W.stormWall = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 80, 64, 1, true), new THREE.MeshBasicMaterial({ color: R0.look.storm, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false })); W.stormWall.frustumCulled = false; scene.add(W.stormWall); }
  /* POLISH-C: each piece's solids carry an owner that leaves with the piece, so a broken wall, floor or ramp stops blocking (9-kit drops a solid whose owner has no parent) */
  const owners = new Map(), ownerOf = (p) => { let w = owners.get(p.id); if (!w) { w = T3 ? new THREE.Object3D() : { parent: true }; if (T3) scene.add(w); owners.set(p.id, w); } return w; };
  const G = PK_ROYALE.grid, pieceMesh = (p) => { const y0 = yAt(p.x, p.z), own = ownerOf(p); if (p.kind === "wall") { const e = pkRoyaleWallEnds(p), wx = (e[0] + e[2]) / 2, wz = (e[1] + e[3]) / 2, along = e[0] !== e[2], w = along ? G : 0.3, d = along ? 0.3 : G;
      /* C15: a wall stands on the edge of its cell, not its middle: on a slope it starts at the lowest ground along it and is as tall as the slope needs, so nobody walks under or over it */
      const yE = [yAt(e[0], e[1]), yAt(e[2], e[3]), yAt(wx, wz)], yLo = Math.min(...yE), wl = bp.water && isFinite(+bp.water.level) ? +bp.water.level : -Infinity, wh = 3.2 + (Math.max(Math.max(...yE), wl) - yLo); /* in the shallows the wall stands from the bed to 3.2 m over the water, where the hero wades */
      if (!p.edit) { if (phys && phys.add) phys.add(wx, yLo, wz, w, wh, d, own); if (!T3) return null; const m = new THREE.Mesh(new THREE.BoxGeometry(w, wh, d), mat(R0.look.build)); m.position.set(wx, yLo + wh / 2, wz); return m; }
      /* FEEL-B: an edited wall is boxes round its opening: a door (1.4 m wide, 2.4 m high, walked through) or a window (1.4 m by 1.2 m at chest height) */
      const g = T3 ? new THREE.Group() : null, yM = yAt(wx, wz), box = (off, len, by0, h0) => { /* C15: the opening is measured from the ground at the wall's middle, where the hero walks through; a part that stands on the ground reaches down to the lowest ground along the wall */ const by = by0 ? yM - yLo + by0 : 0, h = by0 ? h0 : h0 + (yM - yLo); const bx = wx + (along ? off : 0), bz = wz + (along ? 0 : off), bw = along ? len : 0.3, bd = along ? 0.3 : len; if (phys && phys.add) phys.add(bx, yLo + by, bz, bw, h, bd, own); if (g) { const m = new THREE.Mesh(new THREE.BoxGeometry(bw, h, bd), mat(R0.look.build)); m.position.set(bx, yLo + by + h / 2, bz); g.add(m); } };
      const O = 1.4, side = (G - O) / 2; box(-(O + side) / 2, side, 0, 3.2); box((O + side) / 2, side, 0, 3.2);
      if (p.edit === "door") box(0, O, 2.4, 0.8); else { box(0, O, 0, 1.1); box(0, O, 2.3, 0.9); } if (g) g.userData.edit = p.edit; return g; }
    if (p.kind === "floor" && p.edit === "hole") { /* FEEL-B: a floor with a hole: a 0.8 m rim round a 2.4 m opening */ const g = T3 ? new THREE.Group() : null, rim = 0.8, box = (ox, oz, w, d) => { if (phys && phys.add) phys.add(p.x + ox, y0 + 3, p.z + oz, w, 0.25, d, own); if (g) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.25, d), mat(R0.look.build)); m.position.set(p.x + ox, y0 + 3.1, p.z + oz); g.add(m); } };
      box(0, -(G - rim) / 2, G, rim); box(0, (G - rim) / 2, G, rim); box(-(G - rim) / 2, 0, rim, G - 2 * rim); box((G - rim) / 2, 0, rim, G - 2 * rim); if (g) g.userData.edit = "hole"; return g; }
    if (p.kind === "floor") { if (phys && phys.add) phys.add(p.x, y0 + 3, p.z, G, 0.25, G, own); if (!T3) return null; const m = new THREE.Mesh(new THREE.BoxGeometry(G, 0.25, G), mat(R0.look.build)); m.position.set(p.x, y0 + 3.1, p.z); return m; }
    /* a ramp: a sloped slab, walked up as a slope: 12 rises of 0.25 m (under the controller's 0.45 m step-up), no jump needed (POLISH-C) */ const RS = 12; for (let k = 0; k < RS; k++) { const t = (k + 0.5) / RS, fx = [0, 1, 0, -1][p.dir], fz = [1, 0, -1, 0][p.dir]; if (phys && phys.add) phys.add(p.x + fx * (t - 0.5) * G, y0, p.z + fz * (t - 0.5) * G, Math.abs(fx) ? G / RS + 0.03 : G, (3 / RS) * (k + 1), Math.abs(fz) ? G / RS + 0.03 : G, own); }
    if (!T3) return null; const m = new THREE.Mesh(new THREE.BoxGeometry(G, 0.25, G * 1.25), mat(R0.look.build)); m.position.set(p.x, y0 + 1.5, p.z); m.rotation.set(p.dir === 0 ? -0.64 : p.dir === 2 ? 0.64 : 0, p.dir === 1 || p.dir === 3 ? Math.PI / 2 : 0, 0); if (p.dir === 1 || p.dir === 3) m.rotation.z = p.dir === 1 ? 0.64 : -0.64; return m; };
  /* the screen: players left, the storm, health and shield, the bar, material; the minimap; placement and the victory screen */
  const Dc = typeof document !== "undefined" && document.body ? document : null; let hud = null, mapC = null, end = null;
  if (Dc) { hud = Dc.createElement("div"); hud.className = "pk-royale-hud"; hud.style.cssText = "position:fixed;left:50%;bottom:86px;transform:translateX(-50%);padding:6px 12px;border-radius:10px;background:rgba(10,12,20,.62);color:#fff;font:600 13px system-ui;z-index:30;pointer-events:none;white-space:nowrap"; Dc.body.appendChild(hud);
    mapC = Dc.createElement("canvas"); mapC.width = mapC.height = 140; mapC.className = "pk-royale-map"; mapC.style.cssText = "position:fixed;right:14px;top:120px;width:140px;height:140px;border-radius:70px;background:rgba(10,12,20,.55);z-index:30;pointer-events:none"; Dc.body.appendChild(mapC);
    end = Dc.createElement("div"); end.className = "pk-royale-end"; end.style.cssText = "position:fixed;left:50%;top:38%;transform:translate(-50%,-50%);display:none;padding:16px 22px;border-radius:14px;background:rgba(10,12,20,.84);color:#fff;font:600 16px system-ui;z-index:31;text-align:center"; Dc.body.appendChild(end); }
  const clock = (t) => `${Math.floor(Math.max(0, t) / 60)}:${String(Math.floor(Math.max(0, t) % 60)).padStart(2, "0")}`;
  W.hudText = () => { const s = W.sim, a = me(), st = s.storm(), bar = a.slots.map((q, k) => (q ? `${k + 1}${k === a.sel ? "*" : ""} ${q.kind === "weapon" ? PK_ROYALE_WEAPONS[q.id].name : PK_ROYALE_ITEMS[q.id].name} (${PK_ROYALE_RARITY[q.rarity].name})` : `${k + 1} -`)).join(" | ");
    return `${!a.landed && W.drop ? "Drop: " + W.drop.name + " · " : !a.landed ? "M picks a drop · " : ""}${R0.name} · ${s.alive} left · storm ${st.shrinking ? "closing" : "in"} ${clock(st.left)} · ${Math.round(a.hp)} hp ${Math.round(a.shield)} shield · ${a.mats} mat · ${a.ammo} ammo · ${bar}`; };
  W.endText = () => { const a = me(), s = W.sim; if (a.alive && !s.over) return ""; const won = s.over && s.winner === a; return won ? "Last one standing. You won." : `You placed #${a.place || s.alive + 1} of ${s.actors.length}`; };
  const drawMap = () => { if (!mapC) return; const g = mapC.getContext && mapC.getContext("2d"); if (!g) return; const s = W.sim, st = s.storm(), k = 66 / (R0.R || 1), X = (x) => 70 + (x - sp.x) * k, Z = (z) => 70 + (z - sp.z) * k; g.clearRect(0, 0, 140, 140);
    g.fillStyle = "rgba(120,180,110,.35)"; g.beginPath(); g.arc(70, 70, 66, 0, 7); g.fill(); g.strokeStyle = R0.look.storm; g.lineWidth = 2; g.beginPath(); g.arc(X(st.x), Z(st.z), st.r * k, 0, 7); g.stroke(); g.strokeStyle = "#fff"; g.lineWidth = 1; g.beginPath(); g.arc(X(st.nx), Z(st.nz), st.nr * k, 0, 7); g.stroke();
    g.fillStyle = "#fff"; for (const p of R0.pois) g.fillRect(X(p.x) - 1, Z(p.z) - 1, 3, 3); const a = me(); g.fillStyle = "#ffd84a"; g.beginPath(); g.arc(X(a.x), Z(a.z), 3, 0, 7); g.fill(); };
  /* the keys */
  const net = (k, d) => (typeof pkMotionKit === "function" && pkMotionKit(ctl, "royale", k), W.net ? W.net.act(k, d) : (() => { const a = me(); if (k === "shoot") return W.sim.shoot(a, d.dx, d.dz); if (k === "build") return W.sim.build(a, d.b); if (k === "gather") return W.sim.gather(a); if (k === "use") return W.sim.useItem(a, d.s); if (k === "sel") { a.sel = d.s; return true; } if (k === "edit") return W.sim.edit(a); return false; })());
  /* POLISH-C: the drop spot. M (or W.dropTo) picks a named place while in the air; the hero glides toward it as he falls */
  W.drop = null; W.dropTo = (x, z, name) => { if (typeof x === "string") { const q = R0.pois.find((p) => p.name === x); if (!q) return null; W.drop = { x: q.x, z: q.z, name: q.name }; return W.drop; } W.drop = { x: +x, z: +z, name: name || "marked spot" }; return W.drop; };
  W.nextDrop = () => { const ps = R0.pois || []; if (!ps.length || me().landed) return null; const k = W.drop ? (ps.findIndex((p) => p.name === W.drop.name) + 1) % ps.length : 0; return W.dropTo(ps[k].name); };
  /* FEEL-B: one fire button does what the bar says: a supply in the picked slot is used, an empty slot by a crate gathers, else the weapon
     fires (and with no weapon or ammo, fire gathers). So a gamepad or a phone needs no extra buttons for gather and heal. Held, it keeps firing. */
  W.fire = (held) => { const a = me(), q = a.slots[a.sel];
    if (q && q.kind === "item") return held ? 0 : net("use", { s: a.sel });
    const nearProp = W.sim.props.some((p) => p.hp > 0 && Math.hypot(p.x - a.x, p.z - a.z) < PK_ROYALE.gatherR), hasGun = a.slots.some((s) => s && s.kind === "weapon") && a.ammo > 0;
    /* FB2: gather only with a crate near (an empty slot, or no gun or ammo); with nothing near it is a shot, so the hero always shows the gun's fire */
    if (nearProp && (!q || !hasGun)) return net("gather", {}); return net("shoot", { dx: Math.sin(a.face), dz: Math.cos(a.face) }); };
  W.held = { fire: 0 }; const holdFire = (on) => { if (on && !W.held.fire) W.fire(false); W.held.fire = on ? 1 : 0; };
  W.edit = () => { const p = net("edit", {}); syncPieces(); return p; };
  W.nextSlot = () => { const a = me(); return net("sel", { s: (a.sel + 1) % 5 }); };
  /* FEEL-B: an edited piece (its version moved) is taken down, solids and all, and stood up again in its new shape */
  const drawnV = new Map(), unpiece = (id) => { const m = pieces.get(id); if (m && m !== true && scene) scene.remove(m); const w = owners.get(id); if (w) { if (T3 && w.isObject3D) scene.remove(w); else w.parent = null; owners.delete(id); } pieces.delete(id); drawnV.delete(id); };
  W.pieceShape = (id) => { const p = W.sim.builds.find((q) => q.id === id); return p && pieces.has(id) && drawnV.get(id) === (p.v || 0) ? (p.kind === "ramp" ? "ramp" + p.dir : p.edit || "plain") : null; };
  const syncPieces = () => { const s = W.sim; for (const p of s.builds) if (pieces.has(p.id) && drawnV.get(p.id) !== (p.v || 0)) unpiece(p.id);
    for (const p of s.builds) if (!pieces.has(p.id)) { const m = pieceMesh(p); if (m && scene) scene.add(m); pieces.set(p.id, m || true); drawnV.set(p.id, p.v || 0); }
    if (pieces.size > s.builds.length) for (const [id, m] of pieces) if (!s.builds.some((p) => p.id === id)) { if (m && m !== true && scene) scene.remove(m); const w = owners.get(id); if (w) { if (T3 && w.isObject3D) scene.remove(w); else w.parent = null; owners.delete(id); } pieces.delete(id); } W.drawn.builds = pieces.size; };
  W.buildPiece = (kind) => { const t0 = typeof performance !== "undefined" ? performance.now() : Date.now(); const p = net("build", { b: kind }); syncPieces(); W.lastBuildMs = (typeof performance !== "undefined" ? performance.now() : Date.now()) - t0; return p; };
  /* keys. FEEL-B: F or R (a gamepad's RT) or a click fire, held for more; Q (LT) is a ramp too, the right button (LB) a wall, E (RB) edits;
     a pad's B is C (floor), its d-pad 1 to 4, its Select M (the drop): the controller's own pad map sends these keys */
  const isFire = (c) => c === "KeyF" || c === "KeyR";
  const onKeyUp = (e) => { if (isFire(e.code)) holdFire(false); };
  const uiTarget = (e) => { const t = e && e.target; return !!(t && t.closest && t.closest("button,input,textarea,a,.pk-royale-touch,.pkm")); };
  /* FB2: a real mouse with no pointer lock: a press may only be the click that takes the lock or a drag, so nothing fires on the press. On the
     release a short click (under 280 ms, under 6 px) fires once, unless that click took the lock. With the lock (or a gamepad's or a test's
     made-up event) the press fires at once and holding keeps firing, as before. */
  const locked = () => !!(Dc && Dc.pointerLockElement); W.locked = locked;
  const realMouse = (e) => !!(e && (e.isTrusted || e.pkRealMouse)) && !coarse;
  let pend = null; const nowMs = () => (typeof performance !== "undefined" ? performance.now() : Date.now());
  const doPress = (b) => { if (b === 0) holdFire(true); else if (b === 2) W.buildPiece("wall"); };
  const onDown = (e) => { if (uiTarget(e)) return; if (e.button !== 0 && e.button !== 2) return; if (realMouse(e) && !locked()) { pend = { b: e.button, t: nowMs(), x: e.clientX || 0, y: e.clientY || 0, m: 0 }; return; } pend = null; doPress(e.button); };
  const onMove = (e) => { if (pend) pend.m += Math.abs(e.movementX || 0) + Math.abs(e.movementY || 0); };
  const onUp = (e) => { const p = pend; pend = null;
    if (p && p.b === e.button) { const moved = Math.max(p.m, Math.hypot((e.clientX || 0) - p.x, (e.clientY || 0) - p.y)); W.lastClick = { ms: nowMs() - p.t, moved, locked: locked() };
      if (!locked() && moved < 6 && nowMs() - p.t < 280) { if (p.b === 0) W.fire(false); else W.buildPiece("wall"); } return; }
    if (e.button === 0) holdFire(false); };
  const onKey = (e) => { const c = e.code; if (isFire(c)) { if (!e.repeat) holdFire(true); } else if (c === "KeyE") { if (!e.repeat) W.edit(); } else if (c === "KeyQ") W.buildPiece("ramp"); else if (c === "KeyB") W.buildPiece("wall"); else if (c === "KeyV") W.buildPiece("ramp"); else if (c === "KeyC") W.buildPiece("floor"); else if (c === "KeyG") net("gather", {}); else if (c === "KeyH") { const a = me(), k = a.slots.findIndex((q) => q && q.kind === "item"); if (k >= 0) net("use", { s: k }); } else if (c === "KeyM") W.nextDrop(); else if (/^Digit[1-5]$/.test(c)) net("sel", { s: +c.slice(5) - 1 }); };
  if (typeof window !== "undefined" && window.addEventListener) { window.addEventListener("keydown", onKey); window.addEventListener("keyup", onKeyUp); window.addEventListener("mousedown", onDown); window.addEventListener("mouseup", onUp); window.addEventListener("mousemove", onMove); }
  /* FEEL-B: touch. On a touch screen the royale draws its own buttons at the right, above the jump: Fire (held), Wall, Ramp, Floor, Edit,
     Slot (the next one in the bar) and, in the air, Drop (the next named place). The kit strip lists the keys but sends none of these. */
  const coarse = (() => { try { return typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches; } catch (e) { return false; } })();
  W.cross = null; if (Dc && !coarse) { const c = Dc.createElement("div"); c.className = "pk-royale-cross"; c.style.cssText = "position:fixed;left:50%;top:50%;width:22px;height:22px;margin:-11px 0 0 -11px;pointer-events:none;z-index:30;visibility:hidden"; c.innerHTML = '<i style="position:absolute;left:10px;top:0;width:2px;height:7px;background:#fff;box-shadow:0 0 2px #000"></i><i style="position:absolute;left:10px;bottom:0;width:2px;height:7px;background:#fff;box-shadow:0 0 2px #000"></i><i style="position:absolute;top:10px;left:0;width:7px;height:2px;background:#fff;box-shadow:0 0 2px #000"></i><i style="position:absolute;top:10px;right:0;width:7px;height:2px;background:#fff;box-shadow:0 0 2px #000"></i>'; Dc.body.appendChild(c); W.cross = c; }
  W.touch = null; W.touchButtons = {}; if (Dc && (o.touch || (ctl.input && ctl.input.touch) || coarse)) { const T = Dc.createElement("div"); T.className = "pk-royale-touch";
    T.style.cssText = "position:fixed;right:14px;bottom:calc(env(safe-area-inset-bottom,0px) + 118px);z-index:31;display:grid;grid-template-columns:repeat(2,58px);gap:8px;touch-action:none;user-select:none;-webkit-user-select:none";
    const btn = (label, act, o2 = {}) => { const b = Dc.createElement("button"); b.type = "button"; b.textContent = label; b.dataset.act = act; b.style.cssText = `height:${o2.big ? 70 : 50}px;${o2.wide ? "grid-column:span 2;" : ""}border-radius:14px;border:1px solid #fff5;background:${o2.big ? "rgba(255,110,80,.55)" : "rgba(10,12,20,.55)"};color:#fff;font:700 13px system-ui,sans-serif;touch-action:none`; T.appendChild(b); W.touchButtons[act] = b; return b; };
    const fire = btn("Fire", "fire", { big: true, wide: true }); fire.addEventListener("pointerdown", (e) => { e.preventDefault(); holdFire(true); }); for (const ev of ["pointerup", "pointercancel", "pointerleave"]) fire.addEventListener(ev, () => holdFire(false));
    const acts = { wall: () => W.buildPiece("wall"), ramp: () => W.buildPiece("ramp"), floor: () => W.buildPiece("floor"), edit: () => W.edit(), slot: () => W.nextSlot(), drop: () => W.nextDrop() };
    for (const [act, label] of [["wall", "Wall"], ["ramp", "Ramp"], ["floor", "Floor"], ["edit", "Edit"], ["slot", "Slot"], ["drop", "Drop"]]) btn(label, act).addEventListener("pointerdown", (e) => { e.preventDefault(); acts[act](); });
    Dc.body.appendChild(T); W.touch = T; W.touchPress = (act, on = true) => { if (act === "fire") holdFire(on); else if (on && acts[act]) return acts[act](); }; }
  /* the drop: the hero falls slowly from the sky and steers with the keys; the bots glide to their places */
  W.step = (dt) => { dt = Math.min(0.05, dt || 0.016); W.clock += dt; if (!W.net) { const ss = sessOf(); if (ss) W.attach(ss); } const s = W.sim, a = me();
    /* FB2: with the pointer lock the mouse aims: shots and builds go where the camera looks, and a crosshair shows the middle */
    const aim = locked() && typeof ctl.yaw === "number"; a.face = aim ? ctl.yaw : typeof ctl.heading === "number" ? ctl.heading : (ctl.character && ctl.character.rotation ? ctl.character.rotation.y : ctl.yaw || 0);
    if (W.cross) { const v = aim && a.alive ? "visible" : "hidden"; if (W.cross.style.visibility !== v) W.cross.style.visibility = v; }
    if (!a.landed && a.alive) { const gy = yAt(body.x, body.z); a.y = Math.max(0, a.y - PK_ROYALE.dropFall * dt); body.y = gy + a.y; if (body.vy != null) body.vy = 0;
      if (W.drop) { const dx = W.drop.x - body.x, dz = W.drop.z - body.z, L = Math.hypot(dx, dz), left = Math.max(0.2, a.y / PK_ROYALE.dropFall), st = Math.min(L, Math.max(PK_ROYALE.dropGlide, (L / left) * 1.15) * dt); /* fast enough to reach any place on the island before landing */ if (L > 0.01) { body.x += (dx / L) * st; body.z += (dz / L) * st; } } if (a.y <= 0.05) { a.y = 0; a.landed = true; } }
    a.x = body.x; a.z = body.z;
    if (W.held.fire && a.alive && a.landed && a.cool <= 0) W.fire(true); /* FEEL-B: held fire keeps firing at the weapon's own rate */
    if (W.touchButtons.drop) W.touchButtons.drop.style.visibility = a.landed ? "hidden" : "visible";
    s.step(dt); if (W.net) W.net.update(dt);
    /* the storm hurts and the edge holds the hero too (the sim already moved actor x, z back inside) */ if (Math.hypot(a.x - body.x, a.z - body.z) > 0.001) { body.x = a.x; body.z = a.z; }
    /* what is built stands at once (solid and drawn); what broke goes (built between two steps by a key or a guest's word, so read from the list) */
    syncPieces();
    if (hud) hud.textContent = W.hudText(); drawMap(); const et = W.endText(); if (end) { end.style.display = et ? "block" : "none"; end.textContent = et; }
    W.drawn.builds = pieces.size; if (!T3) { W.drawn.actors = s.actors.filter((q) => q.alive && q !== a).length; return; }
    let n = 0; s.actors.forEach((q, k) => { const m = figs[k]; m.visible = q.alive && q !== a; if (!m.visible) return; n++; m.position.set(q.x, yAt(q.x, q.z) + q.y + 0.95, q.z); m.rotation.y = q.face; if (typeof pkActorSync === "function") pkActorSync(m, "royale", q, { cool: "cool", attack: "shoot" }); }); W.drawn.actors = n;
    s.ground.forEach((g, k) => { const m = loots[k]; if (m) { m.visible = !g.taken; m.rotation.y += dt * 1.6; } else if (!g.taken) { const nm = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), mat(PK_ROYALE_RARITY[g.rarity].color, PK_ROYALE_RARITY[g.rarity].color)); nm.position.set(g.x, yAt(g.x, g.z) + 0.5, g.z); scene.add(nm); loots[k] = nm; } });
    for (const [p, m] of propsM) m.visible = p.hp > 0;
    const st = s.storm(); W.stormWall.position.set(st.x, yAt(st.x, st.z) + 30, st.z); W.stormWall.scale.set(Math.max(0.5, st.r), 1, Math.max(0.5, st.r)); };
  if (stage && stage.loop) stage.loop((dt) => W.step(dt));
  W.remove = () => { if (hud) hud.remove(); if (mapC) mapC.remove(); if (end) end.remove(); if (typeof window !== "undefined" && window.removeEventListener) { window.removeEventListener("keydown", onKey); window.removeEventListener("keyup", onKeyUp); window.removeEventListener("mousedown", onDown); window.removeEventListener("mouseup", onUp); window.removeEventListener("mousemove", onMove); } if (W.cross) W.cross.remove(); if (W.touch) W.touch.remove(); };
  return W;
}
