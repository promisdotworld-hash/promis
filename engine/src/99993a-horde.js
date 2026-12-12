
/* ---------- the survivors-like horde kit (front K5, kit 5) ----------
   Runs bp.horde (src/lib/kits/horde.ts): an arena cut from the start of the land, hundreds of foes that walk a flow field toward the hero and
   keep apart, weapons that fire on their own, XP gems with a magnet, a level-up every half minute or so early with three choices, evolutions
   when a maxed weapon meets its maxed partner, waves that grow for ten minutes, a boss at 10:00 and dawn at 15:00, an end screen with coins
   that buy small permanent boosts. Original content only: the foes, weapons, evolutions and names are Promis's own.
   The core (pkHordeSim) is plain arithmetic on typed arrays with no three.js in it and no allocation in its step, so a test loads this file
   alone and plays whole runs headless; pkHordeWorld draws it with instanced meshes in a world. */

const PK_HORDE_TYPES = {
  runner: { hp: 6, speed: 4.6, r: 0.4, dmg: 5, xp: 1 },
  brute: { hp: 36, speed: 1.9, r: 0.85, dmg: 13, xp: 5 },
  spitter: { hp: 10, speed: 2.7, r: 0.45, dmg: 5, xp: 2, range: 9, shot: 7, every: 2.4 },
  burster: { hp: 8, speed: 3.7, r: 0.5, dmg: 16, xp: 2, boom: 2.6 },
  boss: { hp: 2600, speed: 2.9, r: 1.9, dmg: 22, xp: 80 },
};
const PK_HORDE_TYPE_IDS = ["runner", "brute", "spitter", "burster", "boss"];
/* the weapons and passives: Promis's own names; each weapon evolves when it is at level 5 and its partner passive at level 3 */
const PK_HORDE_WEAPONS = {
  lash: { name: "Lash Arc", says: "a sweeping arc where you face", evo: "comet", partner: "swift" },
  orbit: { name: "Orbit Shards", says: "shards that circle you", evo: "halo", partner: "reach" },
  seeker: { name: "Seeker Motes", says: "motes that hunt the nearest foe", evo: "swarm", partner: "quick" },
  pulse: { name: "Pulse Ring", says: "a ring of force around you", evo: "quake", partner: "hide" },
  spark: { name: "Arc Spark", says: "a spark that leaps from foe to foe", evo: "weave", partner: "edge" },
};
const PK_HORDE_EVOS = { comet: "Comet Tail", halo: "Halo Storm", swarm: "Swarm of Stars", quake: "Heartquake", weave: "Stormweave" };
const PK_HORDE_PASSIVES = {
  swift: { name: "Swift Boots", says: "move faster" }, reach: { name: "Wide Reach", says: "bigger areas" }, quick: { name: "Quick Hands", says: "weapons fire sooner" },
  hide: { name: "Thick Hide", says: "more health" }, edge: { name: "Keen Edge", says: "more damage" }, lode: { name: "Lodestone", says: "pull gems from farther" },
};
const PK_HORDE_W_MAX = 5, PK_HORDE_P_MAX = 3;
/** XP needed for the next level (levels start at 1). */
const pkHordeNext = (lv) => Math.round(18 + lv * 9 + lv * lv * 0.6);
/** Foes spawned per second at run time t (s) and how many may be alive. */
const pkHordeRate = (t) => Math.min(16, 0.6 + t * 0.022);
const pkHordeCap = (t) => Math.min(320, Math.round(36 + t * 0.85));
/** The mix of foe kinds at time t: weights for runner, brute, spitter, burster. */
function pkHordeMix(t) { return [1, t > 240 ? 0.3 : 0, t > 100 ? 0.24 : 0, t > 300 ? 0.2 : 0]; }

/* a tiny seeded random (no Math.random: a run plays the same twice with the same seed) */
function pkHordeRng(seed) { let s = (seed >>> 0) || 1; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/**
 * The run. cfg: { R (arena radius), cx, cz (its centre), blocks [{x,z,r}], seed, difficulty "easy"|"normal"|"hard", meta {hp,speed,magnet,revive},
 * ownHero (true: the sim moves the hero from S.input; false: the world tells it where the hero is), boss (s, default 600), dawn (s, default 900),
 * start weapon (default "lash") }.
 */
function pkHordeSim(cfg = {}) {
  const R = cfg.R || 50, CX = cfg.cx || 0, CZ = cfg.cz || 0, rnd = pkHordeRng(cfg.seed || 1), blocks = cfg.blocks || [];
  const D = cfg.difficulty === "easy" ? { hp: 0.75, dmg: 0.7 } : cfg.difficulty === "hard" ? { hp: 1.35, dmg: 1.3 } : { hp: 1, dmg: 1 };
  const meta = Object.assign({ hp: 0, speed: 0, magnet: 0, revive: 0 }, cfg.meta || {});
  const BOSS_T = cfg.boss || 600, DAWN_T = cfg.dawn || 900;
  /* pools: sized once, never grown */
  const MF = 420, MP = 360, ME = 160, MG = 900;
  const fx = new Float32Array(MF), fz = new Float32Array(MF), fhp = new Float32Array(MF), ftype = new Uint8Array(MF), falive = new Uint8Array(MF), fcd = new Float32Array(MF), fshot = new Float32Array(MF), fblade = new Float32Array(MF), fflash = new Float32Array(MF), fknx = new Float32Array(MF), fknz = new Float32Array(MF);
  const px = new Float32Array(MP), pz = new Float32Array(MP), pvx = new Float32Array(MP), pvz = new Float32Array(MP), plife = new Float32Array(MP), pdmg = new Float32Array(MP), ptgt = new Int32Array(MP), palive = new Uint8Array(MP);
  const ex = new Float32Array(ME), ez = new Float32Array(ME), evx = new Float32Array(ME), evz = new Float32Array(ME), elife = new Float32Array(ME), ealive = new Uint8Array(ME), eboss = new Uint8Array(ME); /* POLISH-B: eboss marks the boss's own shots */
  const gx = new Float32Array(MG), gz = new Float32Array(MG), gv = new Float32Array(MG), galive = new Uint8Array(MG);
  /* the spatial hash (cells of 2.5 m over the arena) and the flow field (cells of 2 m) */
  const HC = 2.5, HN = Math.ceil((R * 2 + 24) / HC), head = new Int32Array(HN * HN), next = new Int32Array(MF);
  const FC = 2, FN = Math.ceil((R * 2 + 12) / FC), fdist = new Uint16Array(FN * FN), fblock = new Uint8Array(FN * FN), queue = new Int32Array(FN * FN);
  const fcell = (x, z) => { const i = Math.floor((x - CX + R + 6) / FC), j = Math.floor((z - CZ + R + 6) / FC); return i < 0 || j < 0 || i >= FN || j >= FN ? -1 : j * FN + i; };
  for (let j = 0; j < FN; j++) for (let i = 0; i < FN; i++) { const x = CX - R - 6 + (i + 0.5) * FC, z = CZ - R - 6 + (j + 0.5) * FC; for (const b of blocks) if (Math.hypot(x - b.x, z - b.z) < b.r + 0.6) { fblock[j * FN + i] = 1; break; } }
  const S = {
    t: 0, kills: 0, level: 1, xp: 0, next: pkHordeNext(1), levelUps: [], paused: false, pending: null, over: false, won: false, revived: false, bossUp: false, bossDown: false, coins: 0, steps: 0,
    hero: { x: CX, z: CZ, face: 0, hp: 100, maxHp: 100, speed: 7.2, inv: 0, hits: 0 },
    weapons: [{ id: cfg.start || "lash", lvl: 1, cd: 0.4, evo: false, ang: 0 }], passives: {},
    input: { mx: 0, mz: 0 }, fx, fz, fhp, ftype, falive, fflash, px, pz, palive, ex, ez, ealive, gx, gz, gv, galive, MF, MP, ME, MG,
    events: { pulse: 0, pulseR: 0, sparks: [], lash: 0, lashA: 0, lashR: 0, booms: 0 }, alive: 0, gems: 0, R, cx: CX, cz: CZ, blocks,
  };
  const mods = () => { const p = S.passives; return { speed: 1 + 0.1 * (p.swift || 0) + 0.06 * meta.speed, area: 1 + 0.15 * (p.reach || 0), cd: 1 - 0.1 * (p.quick || 0), dmg: 1 + 0.15 * (p.edge || 0), magnet: (3.2 + 1.2 * (p.lode || 0)) * (1 + 0.12 * meta.magnet) }; };
  const fitHp = () => { const want = 120 * (1 + 0.15 * (S.passives.hide || 0)) * (1 + 0.06 * meta.hp), d = want - S.hero.maxHp; S.hero.maxHp = want; S.hero.hp = Math.min(want, S.hero.hp + Math.max(0, d)); };
  fitHp(); S.hero.hp = S.hero.maxHp;
  let spawnAcc = 0, flowT = 0, bossIx = -1, sparkBuf = S.events.sparks;
  /* POLISH-B: the boss's own attacks. Each is shown on the ground first (a ring for the slam, a lane for the charge, a fan for the volley)
     for at least 0.8 s, and the boss stands still while it winds up, so a player who reads it can step out. */
  const BA = { slam: { warn: 1.1, r: 5.5, dmg: 34 }, charge: { warn: 0.95, len: 15, w: 2.6, speed: 22, dmg: 28 }, volley: { warn: 0.85, n: 7, spread: 1.0, speed: 9, dmg: 10, reach: 9 } };
  S.bossAttacks = BA; S.boss = { phase: "idle", kind: null, wait: 2.5, t: 0, x: 0, z: 0, ax: 0, az: 1, warnAt: 0, hitOnce: false, cur: null, order: 0, log: [], hits: { slam: 0, charge: 0, volley: 0 } }; S.events.tele = null;
  function bossHit(kind, d) { const h0 = S.hero.hits; if (kind !== "volley") S.hero.inv = 0; /* a big telegraphed blow is not lost to a bite's brief grace */ hitHero(d * D.dmg); if (S.hero.hits > h0) { S.boss.hits[kind]++; if (S.boss.cur && S.boss.cur.kind === kind) S.boss.cur.hit = true; } }
  function bossAct(dt) {
    const B = S.boss, h = S.hero, i = bossIx; B.t += dt;
    if (B.phase === "idle") { B.wait -= dt; if (B.wait > 0) return; const dx = h.x - fx[i], dz = h.z - fz[i], d = Math.hypot(dx, dz) || 1;
      B.kind = d < 6 ? "slam" : d > 13 ? "volley" : ["charge", "slam", "volley"][B.order++ % 3]; B.phase = "wind"; B.t = 0; B.x = fx[i]; B.z = fz[i]; B.ax = dx / d; B.az = dz / d; B.warnAt = S.t;
      S.events.tele = { kind: B.kind, x: B.x, z: B.z, ax: B.ax, az: B.az, r: B.kind === "slam" ? BA.slam.r : B.kind === "charge" ? BA.charge.len : BA.volley.reach, w: BA.charge.w, spread: BA.volley.spread, k: 0 }; return; }
    if (B.phase === "wind") { const A = BA[B.kind]; fx[i] = B.x; fz[i] = B.z; if (S.events.tele) S.events.tele.k = Math.min(1, B.t / A.warn); if (B.t < A.warn) return;
      B.phase = "act"; B.t = 0; B.hitOnce = false; B.cur = { kind: B.kind, warnAt: B.warnAt, landAt: S.t, hit: false }; B.log.push(B.cur); if (B.log.length > 60) B.log.shift();
      if (B.kind === "slam") { S.events.tele = null; S.events.booms++; S.events.slam = 0.3; if (Math.hypot(h.x - B.x, h.z - B.z) < A.r) bossHit("slam", A.dmg); B.phase = "idle"; B.wait = 2.6; }
      else if (B.kind === "volley") { S.events.tele = null; const base = Math.atan2(B.ax, B.az); for (let n = 0; n < A.n; n++) { const a = base + (n / (A.n - 1) - 0.5) * A.spread; for (let k = 0; k < ME; k++) if (!ealive[k]) { ealive[k] = 1; eboss[k] = 1; ex[k] = B.x; ez[k] = B.z; evx[k] = Math.sin(a) * A.speed; evz[k] = Math.cos(a) * A.speed; elife[k] = 2.2; break; } } B.phase = "idle"; B.wait = 2.4; }
      return; }
    if (B.phase === "act" && B.kind === "charge") { const A = BA.charge, st = A.speed * dt; fx[i] = (B.cx ?? B.x) + B.ax * st; fz[i] = (B.cz ?? B.z) + B.az * st;
      { const dc = Math.hypot(fx[i] - CX, fz[i] - CZ); if (dc > R) { fx[i] = CX + (fx[i] - CX) / dc * R; fz[i] = CZ + (fz[i] - CZ) / dc * R; } } B.cx = fx[i]; B.cz = fz[i];
      if (!B.hitOnce && Math.hypot(h.x - fx[i], h.z - fz[i]) < PK_HORDE_TYPES.boss.r + 0.6) { B.hitOnce = true; bossHit("charge", A.dmg); }
      if (B.t * A.speed >= A.len) { S.events.tele = null; B.phase = "idle"; B.wait = 2.8; B.cx = B.cz = undefined; } }
  }
  /* ---------- foes ---------- */
  function spawn(type, x, z) {
    for (let i = 0; i < MF; i++) if (!falive[i]) { const T = PK_HORDE_TYPES[PK_HORDE_TYPE_IDS[type]]; falive[i] = 1; ftype[i] = type; fx[i] = x; fz[i] = z; fhp[i] = T.hp * D.hp * (type === 4 ? 1 : 1 + S.t / 240); fcd[i] = 0; fshot[i] = rnd() * 2; fblade[i] = 0; fflash[i] = 0; fknx[i] = 0; fknz[i] = 0; S.alive++; return i; }
    return -1;
  }
  function ring() { /* a point 22 to 30 m from the hero, inside the arena (or on its inner edge) */
    for (let k = 0; k < 8; k++) { const a = rnd() * Math.PI * 2, d = 22 + rnd() * 8; let x = S.hero.x + Math.cos(a) * d, z = S.hero.z + Math.sin(a) * d; const dc = Math.hypot(x - CX, z - CZ); if (dc > R - 1) { x = CX + (x - CX) / dc * (R - 1); z = CZ + (z - CZ) / dc * (R - 1); }
      if (Math.hypot(x - S.hero.x, z - S.hero.z) < 12) continue; const c = fcell(x, z); if (c >= 0 && fblock[c]) continue; return [x, z]; }
    return [CX + (rnd() - 0.5) * R, CZ + (rnd() - 0.5) * R];
  }
  function kill(i) {
    falive[i] = 0; S.alive--; S.kills++; const T = PK_HORDE_TYPES[PK_HORDE_TYPE_IDS[ftype[i]]];
    if (ftype[i] === 4) { S.bossDown = true; S.coins += 50; for (let k = 0; k < 20; k++) drop(fx[i] + (rnd() - 0.5) * 4, fz[i] + (rnd() - 0.5) * 4, 4); }
    else drop(fx[i], fz[i], T.xp);
    if (ftype[i] === 3) boom(fx[i], fz[i], i);
  }
  function hurt(i, d, kx, kz) { if (!falive[i]) return; fhp[i] -= d; fflash[i] = 0.12; if (kx || kz) { const w = ftype[i] === 1 || ftype[i] === 4 ? 0.25 : 1; fknx[i] += kx * w; fknz[i] += kz * w; } if (fhp[i] <= 0) kill(i); }
  function boom(x, z, self) { S.events.booms++; const r = PK_HORDE_TYPES.burster.boom; if (Math.hypot(S.hero.x - x, S.hero.z - z) < r) hitHero(PK_HORDE_TYPES.burster.dmg * D.dmg); if (self >= 0 && falive[self]) { falive[self] = 0; S.alive--; } }
  function hitHero(d) { const h = S.hero; if (h.inv > 0 || S.over) return; h.hp -= d; h.inv = 0.35; h.hits++; if (h.hp <= 0) die(); }
  function die() {
    if (!S.revived && meta.revive > 0) { S.revived = true; S.hero.hp = S.hero.maxHp * 0.5; S.hero.inv = 2; for (let i = 0; i < MF; i++) if (falive[i] && ftype[i] !== 4) { const dx = fx[i] - S.hero.x, dz = fz[i] - S.hero.z, d = Math.hypot(dx, dz) || 1; if (d < 9) { fx[i] = S.hero.x + dx / d * 9; fz[i] = S.hero.z + dz / d * 9; } } return; }
    S.hero.hp = 0; finish(false);
  }
  function finish(won) { if (S.over) return; S.over = true; S.won = won; S.coins += Math.floor(S.kills / 10) + Math.floor(S.t / 60) * 5 + (won ? 40 : 0); }
  /* ---------- gems ---------- */
  function drop(x, z, v) {
    for (let i = 0; i < MG; i++) if (!galive[i]) { galive[i] = 1; gx[i] = x; gz[i] = z; gv[i] = v; S.gems++; return; }
    let best = 0, bd = 1e9; for (let i = 0; i < MG; i += 7) { const d = Math.abs(gx[i] - x) + Math.abs(gz[i] - z); if (d < bd) { bd = d; best = i; } } gv[best] += v; /* full: merged into one near it */
  }
  function gain(v) { S.xp += v; while (S.xp >= S.next && !S.pending) { S.xp -= S.next; S.level++; S.next = pkHordeNext(S.level); S.levelUps.push(Math.round(S.t * 10) / 10); S.pending = offer(); S.paused = true; } }
  /* ---------- level-up choices ---------- */
  function offer() {
    const out = [], have = (id) => S.weapons.find((w) => w.id === id || w.base === id);
    for (const w of S.weapons) if (!w.evo && w.lvl >= PK_HORDE_W_MAX && (S.passives[PK_HORDE_WEAPONS[w.id].partner] || 0) >= PK_HORDE_P_MAX) out.push({ kind: "evo", id: w.id, name: PK_HORDE_EVOS[PK_HORDE_WEAPONS[w.id].evo], says: "evolves " + PK_HORDE_WEAPONS[w.id].name });
    const pool = [];
    for (const w of S.weapons) if (!w.evo && w.lvl < PK_HORDE_W_MAX) pool.push({ kind: "up", id: w.id, name: PK_HORDE_WEAPONS[w.id].name + " " + (w.lvl + 1), says: PK_HORDE_WEAPONS[w.id].says });
    if (S.weapons.length < 4) for (const id of Object.keys(PK_HORDE_WEAPONS)) if (!have(id)) pool.push({ kind: "new", id, name: PK_HORDE_WEAPONS[id].name, says: PK_HORDE_WEAPONS[id].says });
    for (const id of Object.keys(PK_HORDE_PASSIVES)) if ((S.passives[id] || 0) < PK_HORDE_P_MAX && (S.passives[id] || Object.keys(S.passives).length < 4)) pool.push({ kind: "passive", id, name: PK_HORDE_PASSIVES[id].name + " " + ((S.passives[id] || 0) + 1), says: PK_HORDE_PASSIVES[id].says });
    while (out.length < 3 && pool.length) out.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0]);
    if (!out.length) out.push({ kind: "heal", id: "heal", name: "A breath", says: "heal 30" });
    return out;
  }
  S.choose = (k = 0) => {
    const c = S.pending && S.pending[Math.max(0, Math.min(S.pending.length - 1, k))]; if (!c) return null;
    if (c.kind === "evo") { const w = S.weapons.find((q) => q.id === c.id); w.evo = true; w.base = w.id; }
    else if (c.kind === "up") { const w = S.weapons.find((q) => q.id === c.id); w.lvl++; }
    else if (c.kind === "new") S.weapons.push({ id: c.id, lvl: 1, cd: 0.3, evo: false, ang: 0 });
    else if (c.kind === "passive") { S.passives[c.id] = (S.passives[c.id] || 0) + 1; fitHp(); }
    else S.hero.hp = Math.min(S.hero.maxHp, S.hero.hp + 30);
    S.pending = null; S.paused = false; gain(0); return c;
  };
  /* ---------- the flow field: a breadth-first walk from the hero's cell round the blocks ---------- */
  function flow() {
    fdist.fill(65535); const c0 = fcell(S.hero.x, S.hero.z); if (c0 < 0) return; let qh = 0, qt = 0; fdist[c0] = 0; queue[qt++] = c0;
    while (qh < qt) { const c = queue[qh++], i = c % FN, j = (c - i) / FN, d = fdist[c] + 1;
      if (i > 0 && !fblock[c - 1] && fdist[c - 1] > d) { fdist[c - 1] = d; queue[qt++] = c - 1; } if (i < FN - 1 && !fblock[c + 1] && fdist[c + 1] > d) { fdist[c + 1] = d; queue[qt++] = c + 1; }
      if (j > 0 && !fblock[c - FN] && fdist[c - FN] > d) { fdist[c - FN] = d; queue[qt++] = c - FN; } if (j < FN - 1 && !fblock[c + FN] && fdist[c + FN] > d) { fdist[c + FN] = d; queue[qt++] = c + FN; } }
  }
  /* ---------- weapons ---------- */
  function nearest(x, z, maxD, skip) { let b = -1, bd = maxD * maxD; for (let i = 0; i < MF; i++) { if (!falive[i] || i === skip) continue; const dx = fx[i] - x, dz = fz[i] - z, d = dx * dx + dz * dz; if (d < bd) { bd = d; b = i; } } return b; }
  function shoot(x, z, tgt, dmg, speed) { for (let i = 0; i < MP; i++) if (!palive[i]) { palive[i] = 1; px[i] = x; pz[i] = z; ptgt[i] = tgt; pdmg[i] = dmg; plife[i] = 2.2; const dx = fx[tgt] - x, dz = fz[tgt] - z, d = Math.hypot(dx, dz) || 1; pvx[i] = dx / d * speed; pvz[i] = dz / d * speed; return; } }
  /* every foe within r of (x, z) by the hash: calls f(i, dx, dz, d2) */
  function within(x, z, r, f) { const i0 = Math.max(0, Math.floor((x - r - CX + R + 12) / HC)), i1 = Math.min(HN - 1, Math.floor((x + r - CX + R + 12) / HC)), j0 = Math.max(0, Math.floor((z - r - CZ + R + 12) / HC)), j1 = Math.min(HN - 1, Math.floor((z + r - CZ + R + 12) / HC)), r2 = r * r;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) for (let k = head[j * HN + i]; k >= 0; k = next[k]) { if (!falive[k]) continue; const dx = fx[k] - x, dz = fz[k] - z, d2 = dx * dx + dz * dz; const rr = r + PK_HORDE_TYPES[PK_HORDE_TYPE_IDS[ftype[k]]].r; if (d2 < rr * rr) f(k, dx, dz, d2); } }
  function fire(w, dt, M) {
    const h = S.hero; w.cd -= dt; w.ang += dt * (w.evo ? 4.2 : 3.0);
    if (w.id === "orbit") { /* always on: shards that circle */
      const n = w.evo ? 8 : 1 + w.lvl, rad = (w.evo ? 3.6 : 2.2) * M.area, dmg = (w.evo ? 18 : 6 + 2.5 * w.lvl) * M.dmg;
      for (let k = 0; k < n; k++) { const a = w.ang + k * Math.PI * 2 / n, bx = h.x + Math.cos(a) * rad, bz = h.z + Math.sin(a) * rad; within(bx, bz, 0.6, (i, dx, dz) => { if (fblade[i] <= 0) { fblade[i] = 0.4; hurt(i, dmg, dx * 0.6, dz * 0.6); } }); }
      return; }
    if (w.cd > 0) return;
    if (w.id === "lash") { const r = (w.evo ? 6 : 3.2 + 0.3 * w.lvl) * M.area, dmg = (w.evo ? 30 : 12 + 5 * w.lvl) * M.dmg, sides = w.evo ? 2 : 1; w.cd = (w.evo ? 0.55 : 1.05) * M.cd; S.events.lash = 0.15; S.events.lashA = h.face; S.events.lashR = r;
      const tg = nearest(h.x, h.z, r + 1.5, -1), aim = tg >= 0 ? Math.atan2(fx[tg] - h.x, fz[tg] - h.z) : h.face; S.events.lashA = aim; /* it sweeps toward the nearest foe in reach, else where the hero faces */
      for (let s = 0; s < sides; s++) { const fa = aim + s * Math.PI, cx = Math.sin(fa), cz = Math.cos(fa); within(h.x, h.z, r, (i, dx, dz, d2) => { const d = Math.sqrt(d2) || 1; if ((dx * cx + dz * cz) / d > 0.35) hurt(i, dmg, dx / d * 1.2, dz / d * 1.2); }); } }
    else if (w.id === "seeker") { const k = w.evo ? 6 : 1 + Math.floor(w.lvl / 2), dmg = (w.evo ? 20 : 10 + 3 * w.lvl) * M.dmg; w.cd = (w.evo ? 0.5 : 1.15) * M.cd; let last = -1; for (let n = 0; n < k; n++) { const t = nearest(h.x, h.z, 18, last); if (t < 0) break; shoot(h.x, h.z, t, dmg, 15); last = t; } }
    else if (w.id === "pulse") { const r = (w.evo ? 8 : 3.4 + 0.6 * w.lvl) * M.area, dmg = (w.evo ? 26 : 9 + 4 * w.lvl) * M.dmg; w.cd = (w.evo ? 1.4 : 2.2) * M.cd; S.events.pulse = 0.25; S.events.pulseR = r; let got = 0;
      within(h.x, h.z, r, (i, dx, dz, d2) => { const d = Math.sqrt(d2) || 1; hurt(i, dmg, dx / d * 2.2, dz / d * 2.2); got++; }); if (w.evo) h.hp = Math.min(h.maxHp, h.hp + Math.min(6, got * 0.3)); }
    else if (w.id === "spark") { const chain = w.evo ? 10 : 2 + w.lvl, dmg = (w.evo ? 22 : 12 + 3 * w.lvl) * M.dmg; w.cd = (w.evo ? 0.8 : 1.6) * M.cd; let at = nearest(h.x, h.z, 10, -1), lx = h.x, lz = h.z; sparkBuf.length = 0;
      for (let n = 0; n <= chain && at >= 0; n++) { sparkBuf.push(lx, lz, fx[at], fz[at]); lx = fx[at]; lz = fz[at]; const was = at; hurt(at, dmg, 0, 0); at = nearest(lx, lz, 4, was); } }
  }
  /* ---------- the step ---------- */
  S.step = (dt) => {
    if (S.over || S.paused) return; dt = Math.min(0.1, dt); S.t += dt; S.steps++; const h = S.hero, M = mods();
    S.events.pulse = Math.max(0, S.events.pulse - dt); S.events.lash = Math.max(0, S.events.lash - dt); S.events.slam = Math.max(0, (S.events.slam || 0) - dt); h.inv = Math.max(0, h.inv - dt); if (h.hp > 0) h.hp = Math.min(h.maxHp, h.hp + 0.4 * dt); /* a slow breath back */
    /* the hero: moved here when the sim owns it; kept inside the soft bound and out of the blocks */
    if (cfg.ownHero) { const L = Math.hypot(S.input.mx, S.input.mz); if (L > 0.01) { const sp = h.speed * M.speed; h.x += S.input.mx / L * sp * dt; h.z += S.input.mz / L * sp * dt; h.face = Math.atan2(S.input.mx, S.input.mz); } }
    { const dc = Math.hypot(h.x - CX, h.z - CZ); if (dc > R) { h.x = CX + (h.x - CX) / dc * R; h.z = CZ + (h.z - CZ) / dc * R; S.pushedBack = (S.pushedBack || 0) + 1; }
      for (const b of blocks) { const dx = h.x - b.x, dz = h.z - b.z, d = Math.hypot(dx, dz); if (d < b.r + 0.4) { const k = (b.r + 0.4) / (d || 1); h.x = b.x + dx * k; h.z = b.z + dz * k; } } }
    /* waves */
    if (!S.bossUp && S.t >= BOSS_T) { S.bossUp = true; const [x, z] = ring(); bossIx = spawn(4, x, z); }
    const rate = pkHordeRate(S.t) * (S.bossUp && !S.bossDown ? 0.5 : 1); spawnAcc += rate * dt; const cap = pkHordeCap(S.t), mix = pkHordeMix(S.t), tot = mix[0] + mix[1] + mix[2] + mix[3];
    while (spawnAcc >= 1) { spawnAcc -= 1; if (S.alive >= cap) { spawnAcc = 0; break; } let r = rnd() * tot, ty = 0; for (; ty < 3; ty++) { if (r < mix[ty]) break; r -= mix[ty]; } const [x, z] = ring(); spawn(ty, x, z); }
    if (S.t >= DAWN_T) finish(true);
    /* the hash */
    head.fill(-1); for (let i = 0; i < MF; i++) { if (!falive[i]) continue; const ci = Math.min(HN - 1, Math.max(0, Math.floor((fx[i] - CX + R + 12) / HC))), cj = Math.min(HN - 1, Math.max(0, Math.floor((fz[i] - CZ + R + 12) / HC))), c = cj * HN + ci; next[i] = head[c]; head[c] = i; }
    flowT -= dt; if (flowT <= 0) { flowT = 0.25; flow(); }
    /* foes walk the field toward the hero, keep apart, bite, spit, burst */
    for (let i = 0; i < MF; i++) {
      if (!falive[i]) continue; const T = PK_HORDE_TYPES[PK_HORDE_TYPE_IDS[ftype[i]]]; fcd[i] -= dt; fblade[i] -= dt; fflash[i] = Math.max(0, fflash[i] - dt);
      let dx = h.x - fx[i], dz = h.z - fz[i]; const d = Math.hypot(dx, dz) || 1; let mx = dx / d, mz = dz / d;
      if (d > 5) { const c = fcell(fx[i], fz[i]); if (c >= 0 && fdist[c] < 65535) { const ci = c % FN; let best = fdist[c], bx = 0, bz = 0;
        if (ci > 0 && fdist[c - 1] < best) { best = fdist[c - 1]; bx = -1; bz = 0; } if (ci < FN - 1 && fdist[c + 1] < best) { best = fdist[c + 1]; bx = 1; bz = 0; } if (c - FN >= 0 && fdist[c - FN] < best) { best = fdist[c - FN]; bx = 0; bz = -1; } if (c + FN < FN * FN && fdist[c + FN] < best) { best = fdist[c + FN]; bx = 0; bz = 1; }
        if (bx || bz) { mx = mx * 0.35 + bx * 0.65; mz = mz * 0.35 + bz * 0.65; const L = Math.hypot(mx, mz) || 1; mx /= L; mz /= L; } } }
      if (ftype[i] === 2 && d < T.range) { mx = -mx * 0.3; mz = -mz * 0.3; if (fcd[i] <= 0) { fcd[i] = T.every; for (let k = 0; k < ME; k++) if (!ealive[k]) { ealive[k] = 1; ex[k] = fx[i]; ez[k] = fz[i]; evx[k] = dx / d * T.shot; evz[k] = dz / d * T.shot; elife[k] = 2.5; break; } } }
      /* keep apart: a push from each neighbour that overlaps */
      let sx = 0, sz = 0; const ri = T.r; within(fx[i], fz[i], ri, (k, ddx, ddz, d2) => { if (k === i) return; const rr = ri + PK_HORDE_TYPES[PK_HORDE_TYPE_IDS[ftype[k]]].r, dd = Math.sqrt(d2) || 0.01; const o = (rr - dd) / rr; sx -= ddx / dd * o; sz -= ddz / dd * o; });
      const sp = T.speed * (1 + Math.min(0.35, S.t / 1500));
      fx[i] += (mx * sp + sx * 3 + fknx[i] * 8) * dt; fz[i] += (mz * sp + sz * 3 + fknz[i] * 8) * dt; fknx[i] *= 0.82; fknz[i] *= 0.82;
      for (const b of blocks) { const bx = fx[i] - b.x, bz = fz[i] - b.z, bd = Math.hypot(bx, bz); if (bd < b.r + ri) { const k = (b.r + ri) / (bd || 1); fx[i] = b.x + bx * k; fz[i] = b.z + bz * k; } }
      if (d < ri + 0.45) { if (ftype[i] === 3) { boom(fx[i], fz[i], i); continue; } if (fcd[i] <= 0 && ftype[i] !== 2) { fcd[i] = 0.8; hitHero(T.dmg * D.dmg); } }
    }
    if (bossIx >= 0 && falive[bossIx] && ftype[bossIx] === 4) bossAct(dt); else if (S.events.tele) S.events.tele = null; /* POLISH-B */
    /* weapons */
    for (const w of S.weapons) fire(w, dt, M);
    /* the hero's shots: homing on their foe (or the nearest when it is gone) */
    for (let i = 0; i < MP; i++) { if (!palive[i]) continue; plife[i] -= dt; if (plife[i] <= 0) { palive[i] = 0; continue; } let t = ptgt[i]; if (t < 0 || !falive[t]) { t = nearest(px[i], pz[i], 8, -1); ptgt[i] = t; }
      if (t >= 0) { const dx = fx[t] - px[i], dz = fz[t] - pz[i], d = Math.hypot(dx, dz) || 1, s = 15; pvx[i] += (dx / d * s - pvx[i]) * Math.min(1, dt * 8); pvz[i] += (dz / d * s - pvz[i]) * Math.min(1, dt * 8); if (d < 0.6 + PK_HORDE_TYPES[PK_HORDE_TYPE_IDS[ftype[t]]].r) { hurt(t, pdmg[i], dx / d * 0.8, dz / d * 0.8); palive[i] = 0; continue; } }
      px[i] += pvx[i] * dt; pz[i] += pvz[i] * dt; }
    /* their spit */
    for (let k = 0; k < ME; k++) { if (!ealive[k]) continue; elife[k] -= dt; ex[k] += evx[k] * dt; ez[k] += evz[k] * dt; if (elife[k] <= 0) { ealive[k] = 0; eboss[k] = 0; continue; } if (Math.hypot(ex[k] - h.x, ez[k] - h.z) < 0.6) { ealive[k] = 0; if (eboss[k]) { eboss[k] = 0; bossHit("volley", BA.volley.dmg); } else hitHero(PK_HORDE_TYPES.spitter.dmg * D.dmg); } }
    /* gems: drawn in from the magnet's reach, taken at the feet */
    let got = 0; for (let i = 0; i < MG; i++) { if (!galive[i]) continue; const dx = h.x - gx[i], dz = h.z - gz[i], d = Math.hypot(dx, dz); if (d < 0.9) { galive[i] = 0; S.gems--; got += gv[i]; continue; } if (d < M.magnet) { gx[i] += dx / d * 14 * dt; gz[i] += dz / d * 14 * dt; } }
    if (got) gain(got);
  };
  S._spawn = (type, x, z) => spawn(type, x, z); /* tests fill the arena at once */
  S.reset = () => { const n = pkHordeSim(cfg); Object.assign(S, n); return S; };
  S.summary = () => ({ time: Math.round(S.t), kills: S.kills, level: S.level, won: S.won, coins: S.coins, weapons: S.weapons.map((w) => (w.evo ? PK_HORDE_EVOS[PK_HORDE_WEAPONS[w.id].evo] : PK_HORDE_WEAPONS[w.id].name + " " + w.lvl)), boss: S.bossDown });
  return S;
}

/** A plain player for tests and for "watch it play": steps away from the crowd (each foe pushes by 1/d^2), takes gems when nothing is close,
    keeps off the arena's edge, and blunders by `skill` (0 to 1: how much of each move is its own good idea and how quickly it reacts). */
function pkHordeBot(S, skill = 0.6, seed = 7) {
  const r = pkHordeRng(seed); let mx = 0, mz = 0, think = 0, wx = 0, wz = 0;
  return (dt) => {
    think -= dt; if (think > 0) { S.input.mx = mx; S.input.mz = mz; return; } think = 0.12 + (1 - skill) * 0.25; const h = S.hero; let ax = 0, az = 0, close = 99;
    for (let i = 0; i < S.MF; i++) { if (!S.falive[i]) continue; const dx = h.x - S.fx[i], dz = h.z - S.fz[i], d2 = dx * dx + dz * dz; if (d2 > 100) continue; const d = Math.sqrt(d2) || 0.1; close = Math.min(close, d); ax += dx / (d2 * d); az += dz / (d2 * d); }
    for (let i = 0; i < S.ME; i++) { if (!S.ealive[i]) continue; const dx = h.x - S.ex[i], dz = h.z - S.ez[i], d2 = dx * dx + dz * dz; if (d2 < 9) { ax += dx / d2 * 2; az += dz / d2 * 2; } }
    if (close > 3.5) { let bg = -1, bd = 36; for (let i = 0; i < S.MG; i++) { if (!S.galive[i]) continue; const d = (S.gx[i] - h.x) ** 2 + (S.gz[i] - h.z) ** 2; if (d < bd) { bd = d; bg = i; } } if (bg >= 0) { const d = Math.sqrt(bd) || 1; ax += (S.gx[bg] - h.x) / d * 0.35; az += (S.gz[bg] - h.z) / d * 0.35; } }
    const dc = Math.hypot(h.x - S.cx, h.z - S.cz); if (dc > S.R * 0.6) { ax -= (h.x - S.cx) / dc * (dc / S.R) * 0.4; az -= (h.z - S.cz) / dc * (dc / S.R) * 0.4; }
    if (r() < 0.15) { const a = r() * Math.PI * 2; wx = Math.cos(a); wz = Math.sin(a); }
    const L = Math.hypot(ax, az) || 1; mx = (ax / L) * skill + wx * (1 - skill); mz = (az / L) * skill + wz * (1 - skill); S.input.mx = mx; S.input.mz = mz;
    if (S.pending) { const evo = S.pending.findIndex((c) => c.kind === "evo"), up = S.pending.findIndex((c) => c.kind === "up"); S.choose(evo >= 0 ? evo : up >= 0 && r() < 0.6 ? up : Math.floor(r() * S.pending.length)); }
  };
}

/** The meta progression: coins buy small permanent boosts, kept per player per world (localStorage, and the authority's save when it answers). */
const PK_HORDE_BOOSTS = { hp: { name: "Sturdier", cost: (n) => 20 + n * 15, max: 5 }, speed: { name: "Lighter step", cost: (n) => 20 + n * 15, max: 5 }, magnet: { name: "Wider pull", cost: (n) => 15 + n * 10, max: 5 }, revive: { name: "Second wind", cost: () => 60, max: 1 } };
function pkHordeBuy(meta, id) { const B = PK_HORDE_BOOSTS[id], n = meta[id] || 0; if (!B || n >= B.max) return false; const c = B.cost(n); if ((meta.coins || 0) < c) return false; meta.coins -= c; meta[id] = n + 1; return true; }

function pkHordeWorld(o = {}) {
  const { ctl, bp, scene, phys, stage, camera } = o, H0 = bp.horde; if (!H0 || !ctl) return null;
  const T3 = typeof THREE !== "undefined" && !!scene, body = ctl.body, sp = bp.spawn || { x: 0, z: 0 };
  const key = "promis:horde:meta:" + String(bp.id || H0.seed);
  let meta = { coins: 0, hp: 0, speed: 0, magnet: 0, revive: 0 };
  try { const m = typeof localStorage !== "undefined" ? JSON.parse(localStorage.getItem(key) || "null") : null; if (m) meta = Object.assign(meta, m); } catch (e) {}
  const cfgOf = () => ({ R: H0.R, cx: sp.x, cz: sp.z, blocks: H0.blocks, seed: H0.seed, difficulty: H0.difficulty, meta, ownHero: false, boss: H0.boss, dawn: H0.dawn, start: H0.start });
  const W = { horde: H0, meta, sim: pkHordeSim(cfgOf()), clock: 0, drawn: { foes: 0, draws: 0 } };
  /* the blocks: solid for the hero, drawn as the place's rocks or crates */
  const mat = (c, e) => T3 ? new THREE.MeshStandardMaterial({ color: (typeof pksKitColor === "function" ? pksKitColor(c, bp) : c), roughness: 0.7, ...(e ? { emissive: e, emissiveIntensity: 0.6 } : {}) }) : null;
  for (const b of H0.blocks) { if (phys && phys.add) phys.add(b.x, (o.H ? o.H(b.x, b.z) : 0), b.z, b.r * 1.6, b.h || 2.2, b.r * 1.6);
    if (T3) { const m = new THREE.Mesh(b.shape === "crate" ? new THREE.BoxGeometry(b.r * 1.6, b.h || 2.2, b.r * 1.6) : new THREE.DodecahedronGeometry(b.r, 0), mat(H0.look.block)); m.position.set(b.x, (o.H ? o.H(b.x, b.z) : 0) + (b.shape === "crate" ? (b.h || 2.2) / 2 : b.r * 0.6), b.z); m.castShadow = m.receiveShadow = true; scene.add(m); } }
  /* the soft bound: a ring of glowing posts at the arena's edge */
  if (T3) { const n = 40; for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2, x = sp.x + Math.cos(a) * H0.R, z = sp.z + Math.sin(a) * H0.R, post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1.4, 6), mat(H0.look.edge, H0.look.edge)); post.position.set(x, (o.H ? o.H(x, z) : 0) + 0.7, z); scene.add(post); } }
  /* instanced foes: one mesh per kind, its shape by the place */
  const inst = []; const S0 = W.sim;
  if (T3) { const shapeOf = (ty) => { const T = PK_HORDE_TYPES[PK_HORDE_TYPE_IDS[ty]], r = T.r, look = H0.look.foeShape;
      const dk = look === "blob" ? "blob" : look === "bot" ? "bot" : (["figure", "brute", "caster", "blob", "brute"][ty] || "figure"), dg = (typeof pksDressGeo === "function" && pksDressGeo(dk, look === "blob" ? r * 1.5 : look === "bot" ? r * 2.4 : r * 3.1)); if (dg) return dg; /* front LOOK: readable foes */
      return look === "blob" ? new THREE.SphereGeometry(r, 10, 8).scale(1, 0.75, 1) : look === "bot" ? new THREE.BoxGeometry(r * 1.5, r * 2.4, r * 1.2) : new THREE.CapsuleGeometry(r * 0.75, r * 1.6, 3, 8); };
    for (let ty = 0; ty < 5; ty++) { const im = new THREE.InstancedMesh(shapeOf(ty), mat(H0.look.foes[ty] || "#88aa66"), ty === 4 ? 1 : S0.MF); im.count = 0; if (typeof pksDressify === "function") pksDressify(im, pksStyleOf(bp)); im.castShadow = true; im.frustumCulled = false; scene.add(im); inst.push(im); }
    W.gemMesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.22, 0), mat("#5fd7ff", "#5fd7ff"), S0.MG); W.gemMesh.count = 0; W.gemMesh.frustumCulled = false; scene.add(W.gemMesh);
    W.shotMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.16, 8, 6), mat("#ffe680", "#ffd040"), S0.MP + S0.ME); W.shotMesh.count = 0; W.shotMesh.frustumCulled = false; scene.add(W.shotMesh);
    W.bladeMesh = new THREE.InstancedMesh(new THREE.ConeGeometry(0.18, 0.7, 4).rotateZ(Math.PI / 2), mat("#d8f4ff", "#9fe6ff"), 8); W.bladeMesh.count = 0; W.bladeMesh.frustumCulled = false; scene.add(W.bladeMesh);
    W.ring = new THREE.Mesh(new THREE.RingGeometry(0.92, 1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#9fe6ff", transparent: true, opacity: 0.6, depthWrite: false })); W.ring.visible = false; scene.add(W.ring);
    W.arc = new THREE.Mesh(new THREE.RingGeometry(0.6, 1, 24, 1, -0.9, 1.8).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false })); W.arc.visible = false; scene.add(W.arc);
    const sg = new THREE.BufferGeometry(); sg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(2 * 3 * 24), 3)); W.sparks = new THREE.LineSegments(sg, new THREE.LineBasicMaterial({ color: "#c6f0ff" })); W.sparks.frustumCulled = false; scene.add(W.sparks);
    /* POLISH-B: the boss's telegraphs on the ground: a ring for the slam, a lane for the charge, a fan for the volley; red, filling as it nears */
    const tm = () => new THREE.MeshBasicMaterial({ color: "#ff4a3a", transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false });
    const fan = new THREE.BufferGeometry(), fp = [], sp0 = 1.0; for (let k = 0; k < 16; k++) { const a0 = (k / 16 - 0.5) * sp0, a1 = ((k + 1) / 16 - 0.5) * sp0; fp.push(0, 0, 0, Math.sin(a0), 0, Math.cos(a0), Math.sin(a1), 0, Math.cos(a1)); } fan.setAttribute("position", new THREE.BufferAttribute(new Float32Array(fp), 3));
    W.teleMesh = { slam: new THREE.Mesh(new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2), tm()), charge: new THREE.Mesh(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0).rotateX(Math.PI / 2), tm()), volley: new THREE.Mesh(fan, tm()) };
    for (const m of Object.values(W.teleMesh)) { m.visible = false; m.renderOrder = 2; m.frustumCulled = false; scene.add(m); } }
  const M4 = T3 ? new THREE.Matrix4() : null, Q = T3 ? new THREE.Quaternion() : null, V = T3 ? new THREE.Vector3() : null, SC = T3 ? new THREE.Vector3(1, 1, 1) : null, UP = T3 ? new THREE.Vector3(0, 1, 0) : null;
  const yAt = (x, z) => (o.H ? o.H(x, z) : 0);
  /* the screen: time, kills, level and XP, health; the level-up cards; the end screen with coins and boosts */
  const Dc = typeof document !== "undefined" && document.body ? document : null; let hud = null, cards = null, end = null;
  if (Dc) { hud = Dc.createElement("div"); hud.className = "pk-horde-hud"; hud.style.cssText = "position:fixed;left:50%;top:10px;transform:translateX(-50%);min-width:320px;padding:6px 12px;border-radius:10px;background:rgba(10,12,20,.62);color:#fff;font:600 13px system-ui;z-index:30;pointer-events:none"; Dc.body.appendChild(hud);
    cards = Dc.createElement("div"); cards.className = "pk-horde-cards"; cards.style.cssText = "position:fixed;left:50%;top:38%;transform:translate(-50%,-50%);display:none;gap:10px;z-index:31"; Dc.body.appendChild(cards);
    end = Dc.createElement("div"); end.className = "pk-horde-end"; end.style.cssText = "position:fixed;left:50%;top:40%;transform:translate(-50%,-50%);display:none;padding:16px 20px;border-radius:14px;background:rgba(10,12,20,.82);color:#fff;font:500 14px system-ui;z-index:31;min-width:300px"; Dc.body.appendChild(end); }
  const clock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
  W.hudText = () => { const s = W.sim; return `${H0.name} · ${clock(s.t)} · ${s.kills} ${H0.foeWord} · level ${s.level} (${s.xp}/${s.next}) · ${Math.max(0, Math.round(s.hero.hp))}/${Math.round(s.hero.maxHp)}${s.bossUp && !s.bossDown ? " · " + H0.bossName + " is here" : ""}`; };
  let shownCards = null, shownSel = -1, ended = false; W.cardSel = 0; W.cardEls = []; W.camHigh = H0.camera === "high"; W.teleShown = null;
  /* POLISH-B: each card is its own element, picked by a tap or a click as well as by keys 1 to 3 and a gamepad (left and right, then A) */
  const drawCards = () => { if (!cards) return; const p = W.sim.pending; if (p === shownCards && W.cardSel === shownSel) return; if (p !== shownCards) W.cardSel = 0; shownCards = p; shownSel = W.cardSel; cards.style.display = p ? "flex" : "none"; cards.innerHTML = ""; W.cardEls = []; if (!p) return;
    p.forEach((c, i) => { const el = Dc.createElement("div"); el.className = "pk-horde-card"; el.style.cssText = `padding:10px 12px;border-radius:12px;background:rgba(10,12,20,.85);color:#fff;font:500 13px system-ui;min-width:150px;cursor:pointer;pointer-events:auto;touch-action:manipulation;border:2px solid ${i === W.cardSel ? "#ffd75e" : "transparent"}`; el.innerHTML = `<b>${i + 1}. ${c.name}</b><br><span style="opacity:.8">${c.says}</span>`;
      const pick = (e) => { if (e && e.preventDefault) e.preventDefault(); if (W.sim.pending === p) W.choose(i); }; el.onpointerdown = pick; el.onclick = pick; cards.appendChild(el); W.cardEls.push(el); }); };
  const drawEnd = () => { if (!end) return; const s = W.sim.summary(); end.style.display = "block"; end.innerHTML = `<b style="font-size:17px">${s.won ? "Dawn. You held out." : "The horde took you."}</b><br>${clock(s.time)} · ${s.kills} ${H0.foeWord} · level ${s.level}${s.boss ? " · " + H0.bossName + " fell" : ""}<br>${s.weapons.join(", ")}<br><br>Coins ${meta.coins}: ` + Object.keys(PK_HORDE_BOOSTS).map((id, i) => `${i + 1}. ${PK_HORDE_BOOSTS[id].name} (${meta[id] || 0}/${PK_HORDE_BOOSTS[id].max}, ${PK_HORDE_BOOSTS[id].cost(meta[id] || 0)})`).join(" · ") + "<br>R to run again"; };
  const save = () => { try { if (typeof localStorage !== "undefined") localStorage.setItem(key, JSON.stringify(meta)); } catch (e) {} try { if (typeof pkAuthority === "function") { const a = pkAuthority({ world: String(bp.id || bp.name || "") }); a.load().then(() => a.save("horde:meta", meta)).catch(() => {}).finally(() => { try { a.dispose(); } catch (e) {} }); } } catch (e) {} };
  W.choose = (k) => { const c = W.sim.choose(k); if (c && typeof pkMotionKit === "function") pkMotionKit(ctl, "horde", "level"); drawCards(); return c; };
  W.buy = (id) => { const ok = pkHordeBuy(meta, id); if (ok) { save(); drawEnd(); } return ok; };
  W.restart = () => { W.sim = pkHordeSim(cfgOf()); ended = false; if (end) end.style.display = "none"; shownCards = null; ctl.place(sp.x, yAt(sp.x, sp.z) + 0.5, sp.z, ctl.yaw); };
  const onKey = (e) => { const s = W.sim; if (e.code === "KeyV" && !e.repeat) { W.camHigh = !W.camHigh; W.camSnap = true; } if (s.pending && /^Digit[1-3]$/.test(e.code)) { W.choose(+e.code.slice(5) - 1); e.preventDefault && e.preventDefault(); } else if (s.over && /^Digit[1-4]$/.test(e.code)) W.buy(Object.keys(PK_HORDE_BOOSTS)[+e.code.slice(5) - 1]); else if (s.over && e.code === "KeyR") W.restart(); };
  if (typeof window !== "undefined" && window.addEventListener) window.addEventListener("keydown", onKey);
  W.step = (dt) => {
    dt = Math.min(0.05, dt || 0.016); W.clock += dt; const s = W.sim, h = s.hero;
    /* the hero is the controller's: the sim reads where it is and which way it faces, and puts it back inside the bound */
    h.x = body.x; h.z = body.z; h.face = ctl.yaw != null ? (typeof ctl.heading === "number" ? ctl.heading : (ctl.character && ctl.character.rotation ? ctl.character.rotation.y : ctl.yaw)) : h.face;
    const was = s.over, hits0 = h.hits; s.step(dt); if (typeof pkMotionKit === "function") { if (h.hits > hits0 && !s.over) pkMotionKit(ctl, "horde", "hurt"); if (!was && s.over) pkMotionKit(ctl, "horde", s.won ? "won" : "down"); } /* closer 9 */ if (Math.hypot(h.x - body.x, h.z - body.z) > 0.001) { body.x = h.x; body.z = h.z; }
    if (s.over && !was && !ended) { ended = true; meta.coins = (meta.coins || 0) + s.coins; save(); drawEnd(); }
    /* POLISH-B: a gamepad picks a card: left and right (d-pad or stick) move the mark, A takes it; Y switches the high camera */
    { let L = false, Rt = false, A = false, Y = false; try { const pads = typeof navigator !== "undefined" && navigator.getGamepads ? navigator.getGamepads() : []; for (const pd of pads || []) { if (!pd || !pd.buttons) continue; const b = (n) => !!(pd.buttons[n] && (pd.buttons[n].pressed || pd.buttons[n].value > 0.5)), ax = (pd.axes && pd.axes[0]) || 0; L = L || b(14) || ax < -0.5; Rt = Rt || b(15) || ax > 0.5; A = A || b(0); Y = Y || b(3); } } catch (e) {}
      const pv = W.padPrev || {}; if (s.pending) { const n = s.pending.length; if (L && !pv.L) W.cardSel = (W.cardSel + n - 1) % n; if (Rt && !pv.Rt) W.cardSel = (W.cardSel + 1) % n; if (A && !pv.A) W.choose(Math.min(W.cardSel, n - 1)); } if (Y && !pv.Y) { W.camHigh = !W.camHigh; W.camSnap = true; } W.padPrev = { L, Rt, A, Y }; }
    drawCards(); if (hud) hud.textContent = W.hudText();
    /* POLISH-B: the high follow camera: well above and a little behind the hero, so the crowd around is seen */
    if (W.camHigh && camera && T3) { ctl.camOwned = true; W.camMine = true; const yw = ctl.yaw || 0; V.set(body.x - Math.sin(yw) * 9, body.y + 17, body.z - Math.cos(yw) * 9); camera.position.lerp(V, W.camSnap ? 1 : Math.min(1, dt * 6)); W.camSnap = false; camera.lookAt(body.x, body.y + 1, body.z); }
    else if (W.camMine) { ctl.camOwned = false; W.camMine = false; }
    W.teleShown = s.events.tele ? s.events.tele.kind : null;
    if (W.teleMesh) for (const kd of ["slam", "charge", "volley"]) { const m = W.teleMesh[kd], tl = s.events.tele; m.visible = !!tl && tl.kind === kd; if (!m.visible) continue; m.position.set(tl.x, yAt(tl.x, tl.z) + 0.06, tl.z); m.rotation.y = Math.atan2(tl.ax, tl.az); m.material.opacity = 0.2 + 0.5 * tl.k;
      if (kd === "slam") m.scale.set(tl.r, 1, tl.r); else if (kd === "charge") m.scale.set(tl.w, 1, tl.r); else m.scale.set(tl.r, 1, tl.r); }
    if (!T3) { let n = 0; for (let i = 0; i < s.MF; i++) n += s.falive[i]; W.drawn.foes = n; return; }
    const cnt = [0, 0, 0, 0, 0];
    for (let i = 0; i < s.MF; i++) { if (!s.falive[i]) continue; const ty = s.ftype[i], im = inst[ty], k = cnt[ty]++; const T = PK_HORDE_TYPES[PK_HORDE_TYPE_IDS[ty]]; V.set(s.fx[i], yAt(s.fx[i], s.fz[i]) + T.r * 1.1, s.fz[i]); Q.setFromAxisAngle(UP, Math.atan2(h.x - s.fx[i], h.z - s.fz[i])); if (typeof pkCrowdGait === "function") { const cg = W._cg || (W._cg = []); pkCrowdGait(cg[i] || (cg[i] = { seed: i }), s.fx[i], s.fz[i], dt, T.r * 2, V, Q); } /* FEEL-A2: each foe steps */ const fl = s.fflash[i] > 0 ? 1.15 : 1; SC.set(fl, fl, fl); M4.compose(V, Q, SC); im.setMatrixAt(k, M4); if (typeof pkCrowdLegs === "function" && W._cg && W._cg[i]) pkCrowdLegs(im, k, W._cg[i]); /* NEXT-A: legs step */ }
    for (let ty = 0; ty < 5; ty++) { inst[ty].count = cnt[ty]; inst[ty].instanceMatrix.needsUpdate = true; }
    let g = 0; SC.set(1, 1, 1); Q.identity(); for (let i = 0; i < s.MG && g < s.MG; i++) { if (!s.galive[i]) continue; V.set(s.gx[i], yAt(s.gx[i], s.gz[i]) + 0.35 + Math.sin(W.clock * 3 + i) * 0.08, s.gz[i]); M4.compose(V, Q, SC); W.gemMesh.setMatrixAt(g++, M4); } W.gemMesh.count = g; W.gemMesh.instanceMatrix.needsUpdate = true;
    let p = 0; for (let i = 0; i < s.MP; i++) { if (!s.palive[i]) continue; V.set(s.px[i], yAt(s.px[i], s.pz[i]) + 1, s.pz[i]); M4.compose(V, Q, SC); W.shotMesh.setMatrixAt(p++, M4); } for (let i = 0; i < s.ME; i++) { if (!s.ealive[i]) continue; V.set(s.ex[i], yAt(s.ex[i], s.ez[i]) + 1, s.ez[i]); M4.compose(V, Q, SC); W.shotMesh.setMatrixAt(p++, M4); } W.shotMesh.count = p; W.shotMesh.instanceMatrix.needsUpdate = true;
    const ow = s.weapons.find((w) => w.id === "orbit"); let b = 0; if (ow) { const n = ow.evo ? 8 : 1 + ow.lvl, rad = (ow.evo ? 3.6 : 2.2) * (1 + 0.15 * (s.passives.reach || 0)); for (let k = 0; k < n; k++) { const a = ow.ang + k * Math.PI * 2 / n; V.set(h.x + Math.cos(a) * rad, body.y + 1, h.z + Math.sin(a) * rad); Q.setFromAxisAngle(UP, -a); M4.compose(V, Q, SC); W.bladeMesh.setMatrixAt(b++, M4); } Q.identity(); } W.bladeMesh.count = b; W.bladeMesh.instanceMatrix.needsUpdate = true;
    const ev = s.events; W.ring.visible = ev.pulse > 0; if (ev.pulse > 0) { W.ring.position.set(h.x, body.y + 0.1, h.z); W.ring.scale.setScalar(ev.pulseR * (1 - ev.pulse * 1.6)); W.ring.material.opacity = ev.pulse * 2.4; }
    W.arc.visible = ev.lash > 0; if (ev.lash > 0) { W.arc.position.set(h.x, body.y + 1, h.z); W.arc.rotation.y = ev.lashA - Math.PI / 2; W.arc.scale.setScalar(ev.lashR); W.arc.material.opacity = ev.lash * 4.6; }
    { const a = W.sparks.geometry.attributes.position, sb = ev.sparks, n = Math.min(24, sb.length / 4); for (let k = 0; k < n; k++) { a.array[k * 6] = sb[k * 4]; a.array[k * 6 + 1] = body.y + 1; a.array[k * 6 + 2] = sb[k * 4 + 1]; a.array[k * 6 + 3] = sb[k * 4 + 2]; a.array[k * 6 + 4] = body.y + 1; a.array[k * 6 + 5] = sb[k * 4 + 3]; } W.sparks.geometry.setDrawRange(0, n * 2); a.needsUpdate = true; if (n) sb.length = 0; }
    W.drawn.foes = cnt[0] + cnt[1] + cnt[2] + cnt[3] + cnt[4]; W.drawn.draws = 9; /* five foe kinds, gems, shots, shards, sparks: draw calls do not grow with the horde */
  };
  /* the hero starts in the middle of the arena */
  ctl.place(sp.x, yAt(sp.x, sp.z) + 0.5, sp.z, ctl.yaw);
  if (stage && stage.loop) stage.loop((dt) => W.step(dt));
  W.remove = () => { if (W.camMine) ctl.camOwned = false; if (hud) hud.remove(); if (cards) cards.remove(); if (end) end.remove(); if (typeof window !== "undefined" && window.removeEventListener) window.removeEventListener("keydown", onKey); };
  return W;
}
