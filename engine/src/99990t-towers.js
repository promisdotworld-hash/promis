
/* ---------- the tower defence kit (front K8, kit 8) ----------
   Runs bp.towers (src/lib/kits/towers.ts): lanes walked over the land from spawn gates to what is defended, build spots beside them, five
   towers with three tiers and a branch at tier 3, targeting modes (first, strong, close), waves that grow with foe kinds by the place (fast,
   armoured, flying, splitting, a boss), gold per kill and per wave, lives, a bonus for calling a wave early, selling for a refund.
   Original content only: the towers, branches, foes and names are Promis's own.
   The core (pkTowersSim) is plain arithmetic on typed arrays with no three.js in it and no allocation in its step, so a test loads this file
   alone and plays whole games headless; pkTowersWorld draws it (instanced foes) in a world, seen from an angle. */

const PK_TD_FOES = {
  runner: { hp: 30, speed: 4.4, armour: 0, fly: 0, gold: 5, lives: 1, r: 0.45 },
  armoured: { hp: 84, speed: 2.1, armour: 5, fly: 0, gold: 10, lives: 2, r: 0.7 },
  flyer: { hp: 36, speed: 3.3, armour: 0, fly: 1, gold: 8, lives: 1, r: 0.5 },
  splitter: { hp: 56, speed: 2.7, armour: 0, fly: 0, gold: 6, lives: 1, r: 0.6, split: 2 },
  boss: { hp: 1500, speed: 1.35, armour: 4, fly: 0, gold: 120, lives: 10, r: 1.4 },
  shard: { hp: 18, speed: 4.0, armour: 0, fly: 0, gold: 2, lives: 1, r: 0.35 },
};
const PK_TD_FOE_IDS = ["runner", "armoured", "flyer", "splitter", "boss", "shard"];
/* the towers: Promis's own names; tier 2 makes it better, tier 3 is a choice of two branches */
const PK_TD_TOWERS = {
  bolt: { name: "Bolt Spire", says: "fast single shots, hits flyers", cost: 70, range: 11, cd: 0.55, dmg: 14, air: true,
    t2: { range: 1.5, dmg: 1.5 }, a: { name: "Longshot", range: 7, dmg: 2.2, cd: 1.6 }, b: { name: "Hailstring", cd: 0.38 } },
  splash: { name: "Ember Mortar", says: "slow shells that burst on the ground", cost: 110, range: 12, cd: 1.6, dmg: 22, area: 2.6, air: false,
    t2: { dmg: 1.45, area: 1.25 }, a: { name: "Cinderfield", burn: 9 }, b: { name: "Rendshell", pierce: 1, dmg: 1.4 } },
  frost: { name: "Frost Bell", says: "a ring that slows all near it", cost: 90, range: 8, cd: 1.0, dmg: 3, slow: 0.45, air: true,
    t2: { range: 1.5, slow: 1.25 }, a: { name: "Deep Chime", stop: 0.55 }, b: { name: "Brittle Toll", brittle: 0.3 } },
  chain: { name: "Storm Coil", says: "lightning that leaps between foes", cost: 140, range: 10, cd: 1.1, dmg: 18, jumps: 3, air: true,
    t2: { dmg: 1.4, jumps: 1 }, a: { name: "Thousand Forks", jumps: 3 }, b: { name: "Overcharge", dmg: 2.0 } },
  banner: { name: "Banner Post", says: "towers near it hit harder and reach farther; gold each wave", cost: 100, range: 9, cd: 0, dmg: 0, buff: 0.25, reach: 0.15, tithe: 15, air: true,
    t2: { buff: 1.4, range: 1.5 }, a: { name: "War Drums", haste: 0.5 }, b: { name: "Tithe Hall", tithe: 40 } },
};
const PK_TD_KINDS = ["bolt", "splash", "frost", "chain", "banner"];
const pkTdUpCost = (kind, tier) => Math.round(PK_TD_TOWERS[kind].cost * (tier === 1 ? 0.9 : 1.6));
const PK_TD_TARGETS = ["first", "strong", "close"];

/* a tiny seeded random (a game plays the same twice with the same seed) */
function pkTdRng(seed) { let s = (seed >>> 0) || 1; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** The make-up of wave n (1 based): counts of each kind and the gap between spawns (s). */
function pkTdWave(n, difficulty) {
  const k = difficulty === "hard" ? 1.35 : difficulty === "easy" ? 0.8 : 1, gk = difficulty === "hard" ? 0.85 : 1; /* POLISH-B: hard is a real step up (more foes, closer together, tougher) */
  const runner = Math.round((6 + n * 1.6) * k), armoured = n >= 3 ? Math.round((1 + (n - 3) * 0.9) * k) : 0, flyer = n >= 5 ? Math.round((1 + (n - 5) * 0.7) * k) : 0, splitter = n >= 7 ? Math.round((1 + (n - 7) * 0.6) * k) : 0, boss = n === 10 ? 1 : n === 15 ? 1 : n === 20 ? 2 : 0;
  return { runner, armoured, flyer, splitter, boss, gap: Math.max(0.32 * gk, (0.95 - n * 0.03) * gk) };
}

/**
 * The game. cfg: { lanes [{pts:[[x,z]...]}], spots [{x,z}], core {x,z}, seed, difficulty "easy"|"normal"|"hard", waves (default 20),
 * gold (default 260), lives (default 20), firstWait (s before wave 1, default 15), breakTime (s between waves, default 12) }.
 */
function pkTowersSim(cfg = {}) {
  const rnd = pkTdRng(cfg.seed || 1), D = cfg.difficulty === "easy" ? { hp: 0.8 } : cfg.difficulty === "hard" ? { hp: 1.9 } : { hp: 1 };
  const WAVES = cfg.waves || 20, BREAK = cfg.breakTime != null ? cfg.breakTime : 12;
  /* lanes as flat arrays with the length run along them; a flyer's lane is the straight line from the gate to the core */
  const mkLane = (pts) => { const n = pts.length, x = new Float32Array(n), z = new Float32Array(n), cum = new Float32Array(n); for (let i = 0; i < n; i++) { x[i] = pts[i][0]; z[i] = pts[i][1]; if (i) cum[i] = cum[i - 1] + Math.hypot(x[i] - x[i - 1], z[i] - z[i - 1]); } return { x, z, cum, len: cum[n - 1], n }; };
  const core = cfg.core || { x: 0, z: 0 }, ground = (cfg.lanes || []).map((L) => mkLane(L.pts)), air = (cfg.lanes || []).map((L) => mkLane([L.pts[0], [core.x, core.z]]));
  const lanes = [...ground, ...air], NG = ground.length;
  /* pools: sized once, never grown */
  const MF = 420, MT = 40, ML = 64;
  const flane = new Uint8Array(MF), fs = new Float32Array(MF), fseg = new Uint16Array(MF), fx = new Float32Array(MF), fz = new Float32Array(MF), fhp = new Float32Array(MF), fmax = new Float32Array(MF), ftype = new Uint8Array(MF), falive = new Uint8Array(MF), fslow = new Float32Array(MF), fslowK = new Float32Array(MF), fstop = new Float32Array(MF), fburn = new Float32Array(MF), fbrittle = new Float32Array(MF);
  /* the lines drawn for shots: x0 z0 x1 z1 and a kind (0 bolt, 1 chain), fading */
  const lx0 = new Float32Array(ML), lz0 = new Float32Array(ML), lx1 = new Float32Array(ML), lz1 = new Float32Array(ML), llife = new Float32Array(ML), lkind = new Uint8Array(ML);
  const spots = (cfg.spots || []).map((p, i) => ({ i, x: p.x, z: p.z, tower: -1 }));
  const S = {
    t: 0, wave: 0, waves: WAVES, gold: cfg.gold != null ? cfg.gold : 260 + 160 * Math.max(0, (cfg.lanes || []).length - 1), lives: cfg.lives != null ? cfg.lives : 20, maxLives: cfg.lives != null ? cfg.lives : 20, over: false, won: false,
    kills: 0, leaked: 0, spent: 0, steps: 0, next: cfg.firstWait != null ? cfg.firstWait : 15, spawning: null, earlyBonus: 0, alive: 0,
    towers: [], spots, lanes, core, MF, flane, fs, fx, fz, fhp, fmax, ftype, falive, fslow, lx0, lz0, lx1, lz1, llife, lkind, ML, NG,
    events: { shots: 0, bursts: [], rings: [], hits: [] }, log: [],
  };
  const posAt = (L, i) => { const l = lanes[L], s = fs[i]; let k = fseg[i]; while (k < l.n - 2 && l.cum[k + 1] < s) k++; fseg[i] = k; const a = l.cum[k], b = l.cum[k + 1] || a + 1, t = Math.min(1, Math.max(0, (s - a) / (b - a || 1))); fx[i] = l.x[k] + (l.x[k + 1] - l.x[k]) * t; fz[i] = l.z[k] + (l.z[k + 1] - l.z[k]) * t; };
  function spawn(type, lane, s = 0) {
    for (let i = 0; i < MF; i++) if (!falive[i]) { const T = PK_TD_FOES[PK_TD_FOE_IDS[type]], w = Math.max(1, S.wave); falive[i] = 1; ftype[i] = type; flane[i] = lane % NG; /* flyers follow the lane too, high over it: towers along it reach them, a mortar's shell does not */ fs[i] = s; fseg[i] = 0;
      fmax[i] = fhp[i] = T.hp * D.hp * (1 - 0.15 * (NG - 1)) * (type === 4 ? 1 + (w - 10) * 0.07 : 1 + (w - 1) * 0.12 + Math.max(0, w - 12) * 0.05); fslow[i] = 0; fslowK[i] = 0; fstop[i] = 0; fburn[i] = 0; fbrittle[i] = 0; posAt(flane[i], i); S.alive++; return i; }
    return -1;
  }
  function kill(i, by) { if (!falive[i]) return; const T = PK_TD_FOES[PK_TD_FOE_IDS[ftype[i]]]; falive[i] = 0; S.alive--; S.kills++; S.gold += T.gold; if (by) by.kills++;
    if (T.split) for (let k = 0; k < T.split; k++) spawn(5, flane[i] % NG, Math.max(0, fs[i] - 0.8 - k * 0.7)); }
  function hurt(i, dmg, tw, pierce) { if (!falive[i]) return; const T = PK_TD_FOES[PK_TD_FOE_IDS[ftype[i]]]; let d = dmg * (1 + fbrittle[i]); d = pierce ? d : Math.max(d / 3, d - T.armour); fhp[i] -= d; if (tw) tw.dealt += d; if (fhp[i] <= 0) kill(i, tw); }
  /* ---------- waves ---------- */
  function startWave() {
    if (S.wave >= WAVES || S.over) return false; S.wave++; const W = pkTdWave(S.wave, cfg.difficulty), q = [];
    for (let k = 0; k < W.runner; k++) q.push(0); for (let k = 0; k < W.armoured; k++) q.push(1); for (let k = 0; k < W.flyer; k++) q.push(2); for (let k = 0; k < W.splitter; k++) q.push(3);
    for (let i = q.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const t = q[i]; q[i] = q[j]; q[j] = t; } for (let k = 0; k < W.boss; k++) q.push(4);
    S.spawning = { q, i: 0, gap: W.gap, acc: 0, lane: 0 }; S.next = 0; S.log.push({ wave: S.wave, at: S.t, n: q.length }); return true;
  }
  /** The next wave's make-up, for the preview. */
  S.preview = () => { const n = Math.min(WAVES, S.wave + 1), W = pkTdWave(n, cfg.difficulty); return { wave: n, ...W }; };
  /** Calls the next wave now: during a break the bonus is 2 gold a second left; while a wave is still coming it stacks the next on top for 10 + 3 a second of its break. */
  S.callEarly = () => { if (S.over || S.wave >= WAVES) return 0; const bonus = S.spawning ? 0 : Math.round(10 + S.next * 2.2); if (S.spawning) return 0; S.gold += bonus; S.earlyBonus += bonus; startWave(); return bonus; };
  /* ---------- towers ---------- */
  const statsOf = (tw) => { const B = PK_TD_TOWERS[tw.kind]; let range = B.range, cd = B.cd, dmg = B.dmg, area = B.area || 0, slow = B.slow || 0, jumps = B.jumps || 0, buff = B.buff || 0, tithe = B.tithe || 0;
    if (tw.tier >= 2) { const u = B.t2; if (u.range) range += u.range; if (u.dmg) dmg *= u.dmg; if (u.area) area *= u.area; if (u.slow) slow *= u.slow; if (u.jumps) jumps += u.jumps; if (u.buff) buff *= u.buff; }
    const br = tw.tier >= 3 ? B[tw.branch] : null; if (br) { if (br.range) range += br.range; if (br.dmg) dmg *= br.dmg; if (br.cd) cd = br.cd === 1.6 ? cd * 1.6 : br.cd; if (br.jumps) jumps += br.jumps; if (br.tithe) tithe = br.tithe; }
    let haste = 1; for (const o of S.towers) { if (o === tw || o.kind !== "banner") continue; const ob = statsOf0(o); if (Math.hypot(o.x - tw.x, o.z - tw.z) <= ob.range) { dmg *= 1 + ob.buff; range *= 1 + ob.reach; if (o.tier >= 3 && o.branch === "a") haste *= 1.5; } }
    return { range, cd: cd / haste, dmg, area, slow, jumps, buff, tithe, reach: B.reach || 0, br }; };
  const statsOf0 = (tw) => { const B = PK_TD_TOWERS[tw.kind]; let range = B.range, buff = B.buff || 0; if (tw.tier >= 2) { if (B.t2.range) range += B.t2.range; if (B.t2.buff) buff *= B.t2.buff; } return { range, buff, reach: B.reach || 0 }; };
  S.stats = (tw) => statsOf(tw);
  /** Builds a tower on a free spot; returns it or null (no gold, taken, no such spot). */
  S.build = (spot, kind) => { const p = spots[spot], B = PK_TD_TOWERS[kind]; if (!p || p.tower >= 0 || !B || S.gold < B.cost || S.over) return null; S.gold -= B.cost; S.spent += B.cost;
    const tw = { id: S.towers.length, kind, spot, x: p.x, z: p.z, tier: 1, branch: null, cd: 0.2, target: "first", paid: B.cost, kills: 0, dealt: 0, shots: 0, gone: false }; S.towers.push(tw); p.tower = tw.id; return tw; };
  /** Upgrades a tower (tier 3 needs a branch, "a" or "b"); returns true when it was bought. */
  S.upgrade = (id, branch) => { const tw = S.towers[id]; if (!tw || tw.gone || tw.tier >= 3) return false; if (tw.tier === 2 && branch !== "a" && branch !== "b") return false; const c = pkTdUpCost(tw.kind, tw.tier); if (S.gold < c) return false; S.gold -= c; S.spent += c; tw.paid += c; tw.tier++; if (tw.tier === 3) tw.branch = branch; return true; };
  S.upCost = (id) => { const tw = S.towers[id]; return tw && !tw.gone && tw.tier < 3 ? pkTdUpCost(tw.kind, tw.tier) : 0; };
  S.refund = (id) => { const tw = S.towers[id]; return tw && !tw.gone ? Math.round(tw.paid * 0.7) : 0; };
  /** Sells a tower for 70 % of all paid into it. */
  S.sell = (id) => { const tw = S.towers[id]; if (!tw || tw.gone) return 0; const g = S.refund(id); S.gold += g; tw.gone = true; spots[tw.spot].tower = -1; return g; };
  S.setTarget = (id, mode) => { const tw = S.towers[id]; if (!tw || tw.gone) return null; tw.target = mode && PK_TD_TARGETS.includes(mode) ? mode : PK_TD_TARGETS[(PK_TD_TARGETS.indexOf(tw.target) + 1) % 3]; return tw.target; };
  const progress = (i) => fs[i] / (lanes[flane[i]].len || 1);
  function pick(tw, st) { let best = -1, bv = -1e9; const air = PK_TD_TOWERS[tw.kind].air;
    for (let i = 0; i < MF; i++) { if (!falive[i]) continue; if (!air && PK_TD_FOES[PK_TD_FOE_IDS[ftype[i]]].fly) continue; const d = Math.hypot(fx[i] - tw.x, fz[i] - tw.z); if (d > st.range) continue;
      const v = tw.target === "strong" ? fhp[i] : tw.target === "close" ? -d : progress(i); if (v > bv) { bv = v; best = i; } } return best; }
  function line(x0, z0, x1, z1, kind) { for (let k = 0; k < ML; k++) if (llife[k] <= 0) { lx0[k] = x0; lz0[k] = z0; lx1[k] = x1; lz1[k] = z1; llife[k] = 0.16; lkind[k] = kind; return; } }
  function fire(tw, st) {
    const B = PK_TD_TOWERS[tw.kind], ev = S.events;
    if (tw.kind === "frost") { let any = 0; for (let i = 0; i < MF; i++) { if (!falive[i]) continue; const d = Math.hypot(fx[i] - tw.x, fz[i] - tw.z); if (d > st.range) continue; any = 1;
        fslow[i] = 1.5; fslowK[i] = Math.max(fslowK[i], Math.min(0.8, st.slow)); if (st.br && st.br.stop && ftype[i] !== 4) fstop[i] = Math.max(fstop[i], st.br.stop); if (st.br && st.br.brittle) fbrittle[i] = st.br.brittle; hurt(i, st.dmg, tw); ev.hits.push(tw.id, i, d, st.range); }
      if (any) { ev.rings.push(tw.x, tw.z, st.range); tw.shots++; return true; } return false; }
    const i = pick(tw, st); if (i < 0) return false; const d = Math.hypot(fx[i] - tw.x, fz[i] - tw.z); ev.hits.push(tw.id, i, d, st.range); tw.shots++; S.events.shots++;
    if (tw.kind === "bolt") { line(tw.x, tw.z, fx[i], fz[i], 0); hurt(i, st.dmg, tw); return true; }
    if (tw.kind === "splash") { const cx = fx[i], cz = fz[i]; ev.bursts.push(cx, cz, st.area); for (let k = 0; k < MF; k++) { if (!falive[k] || PK_TD_FOES[PK_TD_FOE_IDS[ftype[k]]].fly) continue; if (Math.hypot(fx[k] - cx, fz[k] - cz) <= st.area) { hurt(k, st.dmg, tw, st.br && st.br.pierce); if (st.br && st.br.burn) fburn[k] = Math.max(fburn[k], 3); } } return true; }
    if (tw.kind === "chain") { let cur = i, px = tw.x, pz = tw.z, dmg = st.dmg; const hit = []; for (let j = 0; j <= st.jumps && cur >= 0; j++) { line(px, pz, fx[cur], fz[cur], 1); hit.push(cur); px = fx[cur]; pz = fz[cur]; const was = cur; hurt(cur, dmg, tw); dmg *= 0.82; cur = -1; let bd = 6.5;
        for (let k = 0; k < MF; k++) { if (!falive[k] || k === was || hit.includes(k)) continue; const dd = Math.hypot(fx[k] - px, fz[k] - pz); if (dd < bd) { bd = dd; cur = k; } } } return true; }
    return false;
  }
  /* ---------- the step: no allocation in here ---------- */
  S.step = (dt) => {
    if (S.over) return; dt = Math.min(0.1, dt || 0.016); S.t += dt; S.steps++; const ev = S.events; ev.shots = 0; ev.bursts.length = 0; ev.rings.length = 0; ev.hits.length = 0;
    for (let k = 0; k < ML; k++) if (llife[k] > 0) llife[k] -= dt;
    /* the waves: a break, then a wave spawning one by one, lane by lane */
    if (S.spawning) { const sp = S.spawning; sp.acc += dt; while (sp.i < sp.q.length && sp.acc >= sp.gap) { sp.acc -= sp.gap; spawn(sp.q[sp.i], sp.lane % NG); sp.lane++; sp.i++; } if (sp.i >= sp.q.length) { S.spawning = null; S.next = BREAK; } }
    else if (S.wave < WAVES) { S.next -= dt; if (S.next <= 0 && S.alive === 0 || S.next <= -BREAK) startWave(); }
    /* foes walk their lane; at its end they cost lives */
    for (let i = 0; i < MF; i++) { if (!falive[i]) continue; const T = PK_TD_FOES[PK_TD_FOE_IDS[ftype[i]]]; if (fstop[i] > 0) { fstop[i] -= dt; continue; }
      if (fslow[i] > 0) { fslow[i] -= dt; if (fslow[i] <= 0) fslowK[i] = 0; } if (fburn[i] > 0) { fburn[i] -= dt; hurt(i, 9 * dt, null, true); if (!falive[i]) continue; }
      fs[i] += T.speed * (1 - fslowK[i]) * dt; const L = lanes[flane[i]]; if (fs[i] >= L.len) { falive[i] = 0; S.alive--; S.leaked++; S.lives -= T.lives; continue; } posAt(flane[i], i); }
    /* towers fire */
    let tithe = 0; for (const tw of S.towers) { if (tw.gone) continue; const st = statsOf(tw); if (tw.kind === "banner") { tithe += st.tithe; continue; } tw.cd -= dt; if (tw.cd <= 0) { if (fire(tw, st)) tw.cd = st.cd; else tw.cd = 0.05; } }
    /* a wave is cleared when nothing is left of it: gold for the wave, and the banners' tithe */
    if (!S.spawning && S.alive === 0 && S.wave > 0 && !S._paid[S.wave]) { S._paid[S.wave] = 1; S.gold += Math.round((50 + S.wave * 8) * (1 + 0.35 * (NG - 1))) + tithe; if (S.wave >= WAVES) { S.won = true; S.over = true; } }
    if (S.lives <= 0) { S.lives = 0; S.over = true; S.won = false; }
  };
  S._paid = {};
  S._spawn = (type, lane, s) => spawn(type, lane || 0, s || 0);
  S.summary = () => ({ wave: S.wave, waves: WAVES, won: S.won, lives: S.lives, kills: S.kills, leaked: S.leaked, gold: S.gold, earlyBonus: S.earlyBonus, towers: S.towers.filter((t) => !t.gone).map((t) => PK_TD_TOWERS[t.kind].name + (t.tier >= 3 ? " / " + PK_TD_TOWERS[t.kind][t.branch].name : " " + t.tier)), stars: S.won ? (S.lives >= S.maxLives * 0.9 ? 3 : S.lives >= S.maxLives * 0.5 ? 2 : 1) : 0 });
  return S;
}

/** How much of the lanes a spot at range r covers (metres of lane), for a player picking where to build. */
function pkTdCover(S, x, z, r) { let m = 0; for (let L = 0; L < S.NG; L++) { const l = S.lanes[L]; for (let i = 1; i < l.n; i++) { const mx = (l.x[i] + l.x[i - 1]) / 2, mz = (l.z[i] + l.z[i - 1]) / 2; if (Math.hypot(mx - x, mz - z) <= r) m += l.cum[i] - l.cum[i - 1]; } } return m; }

/**
 * A plain player for tests and for "watch it play". good: builds where the lanes are covered most, a mix by plan (bolts first, a mortar and a
 * bell where foes bunch, coils when flyers come, a banner among the towers), upgrades the best ones and picks branches, calls a wave early only
 * when it is strong. bad: builds bolts only, on the spots that cover least, never upgrades.
 */
function pkTowersBot(S, plan = "good") {
  const order = ["bolt", "bolt", "splash", "frost", "bolt", "chain", "splash", "banner", "chain", "bolt", "splash", "chain", "frost", "bolt"];
  let k = 0, think = 0; const rank = (r) => S.spots.map((p) => ({ i: p.i, c: pkTdCover(S, p.x, p.z, r) })).sort((a, b) => b.c - a.c);
  const byCover = rank(11), worst = byCover.slice().reverse();
  /* which lane a spot stands by: the nearest lane */
  const laneOfSpot = (i) => { const p = S.spots[i]; let bl = 0, bd = 1e9; for (let L = 0; L < S.NG; L++) { const l = S.lanes[L]; for (let k = 0; k < l.n; k++) { const d = Math.hypot(l.x[k] - p.x, l.z[k] - p.z); if (d < bd) { bd = d; bl = L; } } } return bl; };
  return (dt) => { think -= dt; if (think > 0 || S.over) return; think = 0.5;
    if (plan === "bad") { const p = worst.find((q) => S.spots[q.i].tower < 0); if (p && S.gold >= PK_TD_TOWERS.bolt.cost && S.towers.filter((t) => !t.gone).length < 6) S.build(p.i, "bolt"); return; }
    for (let guard = 0; guard < 6; guard++) {
      const want = order[k % order.length], cost = PK_TD_TOWERS[want].cost, built = S.towers.filter((t) => !t.gone);
      /* upgrade first when a strong tower can be had: tier 2 for any, tier 3 with the branch that suits it */
      const up = built.filter((t) => t.tier < 3 && t.kind !== "frost").sort((a, b) => a.tier - b.tier || b.dealt - a.dealt)[0];
      const free = byCover.filter((q) => S.spots[q.i].tower < 0);
      if (up && (built.length >= 6 || !free.length) && S.gold >= S.upCost(up.id) + (built.length < 10 && free.length ? cost * 0.5 : 0)) { S.upgrade(up.id, up.kind === "bolt" ? "b" : up.kind === "chain" ? "b" : up.kind === "banner" ? "a" : "a"); continue; }
      /* keep the lanes even: build next on the lane whose towers cover it least (each lane gets its share before any gets more) */
      const share = new Array(S.NG).fill(0); for (const t of built) share[laneOfSpot(t.spot)] += 1; const thin = share.indexOf(Math.min(...share)); const onThin = free.filter((q) => laneOfSpot(q.i) === thin); if (onThin.length && want !== "banner") free.unshift(...onThin.splice(0, 1));
      if (free.length && S.gold >= cost) { const p = want === "banner" ? free.reduce((a, q) => (built.filter((t) => Math.hypot(t.x - S.spots[q.i].x, t.z - S.spots[q.i].z) < 9).length > built.filter((t) => Math.hypot(t.x - S.spots[a.i].x, t.z - S.spots[a.i].z) < 9).length ? q : a), free[0]) : free[0]; if (S.build(p.i, want)) { k++; continue; } }
      break; }
    if (!S.spawning && S.next > 6 && S.wave >= 1 && S.wave <= 3 && S.alive === 0 && S.lives === S.maxLives && S.towers.filter((t) => !t.gone).length >= 5 + S.wave * 2) S.callEarly();
  };
}

/** Best wave per player per world, kept in localStorage (and the authority's save when it answers). */
function pkTowersWorld(o = {}) {
  const { ctl, bp, scene, phys, stage, camera } = o, T0 = bp.towers; if (!T0 || !ctl) return null;
  const T3 = typeof THREE !== "undefined" && !!scene, body = ctl.body, core = T0.core, yAt = (x, z) => (o.H ? o.H(x, z) : 0);
  const key = "promis:towers:best:" + String(bp.id || T0.seed); let best = { wave: 0, stars: 0 };
  try { const m = typeof localStorage !== "undefined" ? JSON.parse(localStorage.getItem(key) || "null") : null; if (m) best = Object.assign(best, m); } catch (e) {}
  const cfgOf = () => ({ lanes: T0.lanes, spots: T0.spots, core, seed: T0.seed, difficulty: T0.difficulty, waves: T0.waves });
  const W = { towers: T0, best, sim: pkTowersSim(cfgOf()), clock: 0, selected: null, kind: "bolt", drawn: { foes: 0, draws: 0 }, meshes: [] };
  const mat = (c, e, op) => T3 ? new THREE.MeshStandardMaterial({ color: (typeof pksKitColor === "function" ? pksKitColor(c, bp) : c), roughness: 0.7, ...(e ? { emissive: e, emissiveIntensity: 0.55 } : {}), ...(op ? { transparent: true, opacity: op, depthWrite: false } : {}) }) : null;
  const add = (m) => { scene.add(m); W.meshes.push(m); return m; };
  /* the lanes: a ribbon of packed ground on the land, lighter edges, readable from above */
  if (T3) for (const L of T0.lanes) { const p = L.pts, n = p.length, pos = new Float32Array(n * 2 * 3), idx = []; const w = T0.width / 2;
    for (let i = 0; i < n; i++) { const a = p[Math.max(0, i - 1)], b = p[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], dl = Math.hypot(dx, dz) || 1, nx = -dz / dl * w, nz = dx / dl * w;
      const x0 = p[i][0] + nx, z0 = p[i][1] + nz, x1 = p[i][0] - nx, z1 = p[i][1] - nz; pos.set([x0, yAt(x0, z0) + 0.07, z0, x1, yAt(x1, z1) + 0.07, z1], i * 6); if (i) idx.push((i - 1) * 2, i * 2, (i - 1) * 2 + 1, i * 2, i * 2 + 1, (i - 1) * 2 + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); const m = add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: T0.look.path, roughness: 0.95, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 }))); m.receiveShadow = true; m.name = "td-lane";
    /* the gate the foes come through: two posts and a lintel */
    const [gx, gz] = L.gate, gy = yAt(gx, gz), gm = mat(T0.look.gate); for (const s of [-1, 1]) { const post = add(new THREE.Mesh(new THREE.BoxGeometry(0.8, 4.2, 0.8), gm)); post.position.set(gx + s * 2.6, gy + 2.1, gz); post.castShadow = true; }
    const lin = add(new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.7, 1), gm)); lin.position.set(gx, gy + 4.3, gz); }
  /* what is defended: a glowing crystal on a stone base, solid */
  if (T3) { const cy = yAt(core.x, core.z), base = add(new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.6, 0.8, 10), mat("#7d7a74"))); base.position.set(core.x, cy + 0.4, core.z);
    W.coreMesh = add(new THREE.Mesh(new THREE.OctahedronGeometry(1.4, 0), mat(T0.look.core, T0.look.core))); W.coreMesh.position.set(core.x, cy + 2.6, core.z); W.coreMesh.scale.set(1, 1.6, 1); W.coreMesh.castShadow = true; }
  if (phys && phys.add) phys.add(core.x, yAt(core.x, core.z), core.z, 4.4, 4, 4.4);
  /* the build spots: low round pads, and the towers on them */
  const towerMeshes = new Map(); W.spotMeshes = [];
  if (T3) for (const p of T0.spots) { const m = add(new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.7, 0.25, 16), mat("#cfc7b4"))); m.position.set(p.x, yAt(p.x, p.z) + 0.13, p.z); m.receiveShadow = true; W.spotMeshes.push(m); }
  const KIND_COL = { bolt: "#e8c26a", splash: "#d0603a", frost: "#8fd8ff", chain: "#a98bff", banner: "#e05a6a" };
  const drawTower = (tw) => { if (!T3) return; const old = towerMeshes.get(tw.id); if (old) { scene.remove(old); towerMeshes.delete(tw.id); } if (tw.gone) return;
    const g = new THREE.Group(), y = yAt(tw.x, tw.z), col = KIND_COL[tw.kind], h = 2.2 + tw.tier * 0.7;
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 1.05, h, 8), mat("#8c8478")); body.position.y = h / 2 + 0.25; body.castShadow = true; g.add(body);
    const head = new THREE.Mesh(tw.kind === "bolt" ? new THREE.ConeGeometry(0.7, 1.4, 6) : tw.kind === "splash" ? new THREE.CylinderGeometry(0.75, 0.95, 0.9, 8) : tw.kind === "frost" ? new THREE.SphereGeometry(0.85, 12, 8) : tw.kind === "chain" ? new THREE.TorusGeometry(0.6, 0.18, 6, 14) : new THREE.BoxGeometry(0.15, 1.6, 1.1), mat(col, col));
    head.position.y = h + 0.95; if (tw.kind === "chain") head.rotation.x = Math.PI / 2; g.add(head);
    for (let t = 1; t < tw.tier; t++) { const ring = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.09, 5, 16), mat(tw.tier >= 3 ? "#ffe9a0" : "#d8d0c0")); ring.rotation.x = Math.PI / 2; ring.position.y = 0.6 + t * 0.7; g.add(ring); }
    g.position.set(tw.x, y, tw.z); scene.add(g); towerMeshes.set(tw.id, g); };
  /* instanced foes: one mesh per kind (flyers float), shaped by the place */
  const inst = []; const S0 = W.sim;
  if (T3) { const shapeOf = (ty) => { const F = PK_TD_FOES[PK_TD_FOE_IDS[ty]], r = F.r, look = T0.look.foeShape; if (F.fly) return (typeof pksDressGeo === "function" && pksDressGeo("flyer", r * 1.6)) || new THREE.ConeGeometry(r, r * 2, 4).rotateX(Math.PI / 2); const dk = look === "blob" ? "blob" : look === "bot" ? "bot" : (["quad", "brute", "flyer", "blob", "brute", "blob"][ty] || "figure"), dg = (typeof pksDressGeo === "function" && pksDressGeo(dk, look === "blob" ? r * 1.5 : look === "bot" ? r * 2 : r * 2.8)); if (dg) return dg; /* front LOOK: readable foes */
      return look === "blob" ? new THREE.SphereGeometry(r, 10, 8).scale(1, 0.75, 1) : look === "bot" ? new THREE.BoxGeometry(r * 1.5, r * 2, r * 1.2) : new THREE.CapsuleGeometry(r * 0.7, r * 1.4, 3, 8); };
    for (let ty = 0; ty < 6; ty++) { const im = new THREE.InstancedMesh(shapeOf(ty), mat(T0.look.foes[ty === 5 ? 3 : ty] || "#88aa66"), ty === 4 ? 4 : S0.MF); im.count = 0; if (typeof pksDressify === "function") pksDressify(im, pksStyleOf(bp)); im.castShadow = true; im.frustumCulled = false; scene.add(im); inst.push(im); W.meshes.push(im); } W.foeCrowds = inst; /* NEXT-B: the foe crowds, by name */
    const lg = new THREE.BufferGeometry(); lg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(S0.ML * 6), 3)); W.lines = add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: "#fff2b0" }))); W.lines.frustumCulled = false;
    W.rings = []; for (let k = 0; k < 8; k++) { const m = add(new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#ffd08a", transparent: true, opacity: 0, depthWrite: false }))); m.visible = false; m.userData.life = 0; W.rings.push(m); }
    W.rangeRing = add(new THREE.Mesh(new THREE.RingGeometry(0.96, 1, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.55, depthWrite: false }))); W.rangeRing.visible = false; }
  const M4 = T3 ? new THREE.Matrix4() : null, Q = T3 ? new THREE.Quaternion() : null, V = T3 ? new THREE.Vector3() : null, SC = T3 ? new THREE.Vector3(1, 1, 1) : null, UP = T3 ? new THREE.Vector3(0, 1, 0) : null;
  /* the screen */
  const Dc = typeof document !== "undefined" && document.body ? document : null; let hud = null, end = null;
  if (Dc) { hud = Dc.createElement("div"); hud.className = "pk-towers-hud"; hud.style.cssText = "position:fixed;left:50%;top:10px;transform:translateX(-50%);max-width:92vw;padding:6px 12px;border-radius:10px;background:rgba(10,12,20,.62);color:#fff;font:600 13px system-ui;z-index:30;pointer-events:none;text-align:center;white-space:pre-line"; Dc.body.appendChild(hud);
    end = Dc.createElement("div"); end.className = "pk-towers-end"; end.style.cssText = "position:fixed;left:50%;top:40%;transform:translate(-50%,-50%);display:none;padding:16px 20px;border-radius:14px;background:rgba(10,12,20,.82);color:#fff;font:500 14px system-ui;z-index:31;min-width:300px"; Dc.body.appendChild(end); }
  const nearest = (list, r) => { let b = null, bd = r; for (const p of list) { const d = Math.hypot(p.x - body.x, p.z - body.z); if (d < bd) { bd = d; b = p; } } return b; };
  /** What the keys act on: the spot or tower clicked last, else the one nearest the hero (within 4.5 m). */
  W.focus = () => { const s = W.sim, sel = W.selected; if (sel) return sel; const tw = nearest(s.towers.filter((t) => !t.gone), 4.5); if (tw) return { tower: tw.id }; const p = nearest(s.spots.filter((q) => q.tower < 0), 4.5); return p ? { spot: p.i } : null; };
  W.hudText = () => { const s = W.sim, f = W.focus(), pv = s.preview(), parts = [];
    parts.push(`${T0.name} · wave ${s.wave}/${s.waves} · gold ${s.gold} · lives ${s.lives}`);
    if (!s.spawning && s.wave < s.waves) parts.push(`next: wave ${pv.wave} in ${Math.max(0, Math.ceil(s.next))} s (${pv.runner + pv.armoured + pv.flyer + pv.splitter} ${T0.foeWord}${pv.flyer ? ", flyers" : ""}${pv.boss ? ", " + T0.foeNames[4] : ""}) · G calls it now (+${Math.round(10 + Math.max(0, s.next) * 2.2)} gold)`);
    if (f && f.spot != null) parts.push("build here: " + PK_TD_KINDS.map((k, i) => `${i + 1} ${PK_TD_TOWERS[k].name} ${PK_TD_TOWERS[k].cost}`).join(" · "));
    if (f && f.tower != null) { const tw = s.towers[f.tower], B = PK_TD_TOWERS[tw.kind], c = s.upCost(tw.id); parts.push(`${B.name}${tw.tier >= 3 ? " / " + B[tw.branch].name : " tier " + tw.tier} · aims at ${tw.target} (T) · ${tw.tier === 1 ? "U upgrade " + c : tw.tier === 2 ? `B ${B.a.name} or N ${B.b.name}: ${c}` : "top tier"} · X sells for ${s.refund(tw.id)}`); }
    return parts.join("\n"); };
  const drawEnd = () => { if (!end) return; const s = W.sim.summary(); end.style.display = "block"; end.innerHTML = `<b style="font-size:17px">${s.won ? `${T0.core.name[0].toUpperCase() + T0.core.name.slice(1)} held.` : `${T0.core.name[0].toUpperCase() + T0.core.name.slice(1)} fell.`}</b><br>wave ${s.wave}/${s.waves} · ${s.kills} ${T0.foeWord} · ${s.lives} lives left${s.won ? " · " + "★".repeat(s.stars) : ""}<br><span style="opacity:.75">best: wave ${best.wave}${best.stars ? " " + "★".repeat(best.stars) : ""} · R plays again</span>`; };
  const save = () => { const s = W.sim.summary(); if (s.wave > best.wave || s.stars > best.stars) { best.wave = Math.max(best.wave, s.wave); best.stars = Math.max(best.stars, s.stars); }
    try { if (typeof localStorage !== "undefined") localStorage.setItem(key, JSON.stringify(best)); } catch (e) {} try { if (typeof pkAuthority === "function") { const a = pkAuthority({ world: String(bp.id || bp.name || "") }); a.load().then(() => a.save("towers:best", best)).catch(() => {}); } } catch (e) {} };
  const tmo = (k) => { if (typeof pkMotionKit === "function") pkMotionKit(ctl, "towers", k); }; /* closer 9: tower actions read in the hero's body */
  W.build = (kind, at) => { const f = at || W.focus(); if (!f || f.spot == null) return null; const tw = W.sim.build(f.spot, kind); if (tw) { drawTower(tw); W.selected = { tower: tw.id }; tmo("build"); } return tw; };
  W.upgrade = (branch, at) => { const f = at || W.focus(); if (!f || f.tower == null) return false; const ok = W.sim.upgrade(f.tower, branch); if (ok) { drawTower(W.sim.towers[f.tower]); tmo("upgrade"); } return ok; };
  W.sell = (at) => { const f = at || W.focus(); if (!f || f.tower == null) return 0; const tw = W.sim.towers[f.tower], g = W.sim.sell(f.tower); drawTower(tw); W.selected = { spot: tw.spot }; tmo("sell"); return g; };
  W.target = (at) => { const f = at || W.focus(); return f && f.tower != null ? W.sim.setTarget(f.tower) : null; };
  W.call = () => { const r = W.sim.callEarly(); if (r) tmo("call"); return r; };
  W.restart = () => { for (const [, m] of towerMeshes) scene && scene.remove(m); towerMeshes.clear(); W.sim = pkTowersSim(cfgOf()); W.selected = null; ended = false; if (end) end.style.display = "none"; place(); };
  /** A click picks the spot or tower nearest the point of the ground under the pointer (within 3.5 m). */
  W.pick = (x, z) => { const s = W.sim; let b = null, bd = 3.5; for (const t of s.towers) if (!t.gone) { const d = Math.hypot(t.x - x, t.z - z); if (d < bd) { bd = d; b = { tower: t.id }; } } for (const p of s.spots) if (p.tower < 0) { const d = Math.hypot(p.x - x, p.z - z); if (d < bd) { bd = d; b = { spot: p.i }; } } W.selected = b; return b; };
  let ended = false;
  const onKey = (e) => { const s = W.sim, c = e.code;
    if (s.over) { if (c === "KeyR") W.restart(); return; }
    if (/^Digit[1-5]$/.test(c)) { W.build(PK_TD_KINDS[+c.slice(5) - 1]); } else if (c === "KeyU") W.upgrade(); else if (c === "KeyB") W.upgrade("a"); else if (c === "KeyN") W.upgrade("b"); else if (c === "KeyT") W.target(); else if (c === "KeyX") W.sell(); else if (c === "KeyG") W.call(); else if (c === "Escape") W.selected = null; };
  const ray = T3 ? new THREE.Raycaster() : null, P2 = T3 ? new THREE.Vector2() : null;
  /* POLISH-B: a click lands on what it touches first: a pad or a tower under the pointer, else the land under the ray (marched against the
     ground), never a flat plane at the hero's own height, which put clicks on raised or sunken pads beside the pad meant */
  W.pickRay = (o3, d3) => { if (!T3) return null; ray.ray.origin.copy(o3); ray.ray.direction.copy(d3).normalize(); const s = W.sim, objs = [...W.spotMeshes]; for (const [, m] of towerMeshes) objs.push(m); for (const m of objs) m.updateWorldMatrix(true, true);
    const hits = ray.intersectObjects(objs, true); for (const h of hits) { const si = W.spotMeshes.indexOf(h.object); if (si >= 0) { const sp = s.spots[si]; const b = sp.tower >= 0 && s.towers[sp.tower] && !s.towers[sp.tower].gone ? { tower: sp.tower } : { spot: sp.i }; W.selected = b; return b; }
      for (let q = h.object; q; q = q.parent) { for (const [id, m] of towerMeshes) if (m === q) { W.selected = { tower: id }; return W.selected; } } }
    const O = ray.ray.origin, D = ray.ray.direction, gr = (x, z) => (phys && phys.groundAt ? phys.groundAt(x, z, 500) : yAt(x, z)); let t0 = 0, hit = -1; for (let t = 0.5; t < 600; t += 0.5) { const x = O.x + D.x * t, y = O.y + D.y * t, z = O.z + D.z * t; if (y <= gr(x, z)) { hit = t; break; } t0 = t; }
    if (hit < 0) return null; let a = t0, b2 = hit; for (let k = 0; k < 12; k++) { const m = (a + b2) / 2, x = O.x + D.x * m, y = O.y + D.y * m, z = O.z + D.z * m; if (y <= gr(x, z)) b2 = m; else a = m; } return W.pick(O.x + D.x * b2, O.z + D.z * b2); };
  const onClick = (e) => { if (!T3 || !camera || !e || e.button !== 0 || !(e.target && e.target.tagName === "CANVAS")) return; const r = e.target.getBoundingClientRect(); P2.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); camera.updateMatrixWorld(); ray.setFromCamera(P2, camera);
    W.clicked = W.pickRay(ray.ray.origin.clone(), ray.ray.direction.clone()); W.clickAt = W.clock; };
  if (typeof window !== "undefined" && window.addEventListener) { window.addEventListener("keydown", onKey); window.addEventListener("pointerdown", onClick); }
  /* the selection wanders off when the hero walks away from it */
  W.step = (dt) => {
    dt = Math.min(0.05, dt || 0.016); W.clock += dt; const s = W.sim, was = s.over; s.step(dt);
    if (W.selected) { const f = W.selected, at = f.tower != null ? s.towers[f.tower] : s.spots[f.spot]; if (!at || Math.hypot(at.x - body.x, at.z - body.z) > 30 || (f.tower != null && at.gone)) W.selected = null; }
    if (s.over && !was && !ended) { ended = true; save(); drawEnd(); }
    if (hud) hud.textContent = W.hudText();
    let n = 0; for (let i = 0; i < s.MF; i++) n += s.falive[i]; W.drawn.foes = n; if (!T3) return;
    const cnt = [0, 0, 0, 0, 0, 0];
    for (let i = 0; i < s.MF; i++) { if (!s.falive[i]) continue; const ty = s.ftype[i], im = inst[ty], k = cnt[ty]++; const F = PK_TD_FOES[PK_TD_FOE_IDS[ty]]; V.set(s.fx[i], yAt(s.fx[i], s.fz[i]) + (F.fly ? 4.5 : F.r * 1.1), s.fz[i]); Q.setFromAxisAngle(UP, Math.atan2(core.x - s.fx[i], core.z - s.fz[i])); if (typeof pkCrowdGait === "function") { const cg = W._cg || (W._cg = []); pkCrowdGait(cg[i] || (cg[i] = { seed: i }), s.fx[i], s.fz[i], dt, F.r * 2, V, Q, F.fly ? { fly: true } : null); } /* FEEL-A2: each foe steps (a flyer hovers) */ SC.setScalar(s.fslow[i] > 0 ? 0.92 : 1); M4.compose(V, Q, SC); im.setMatrixAt(k, M4); if (typeof pkCrowdLegs === "function" && W._cg && W._cg[i]) pkCrowdLegs(im, k, W._cg[i], F.fly ? { fly: true } : null); /* NEXT-A: legs step */ }
    for (let ty = 0; ty < 6; ty++) { inst[ty].count = cnt[ty]; inst[ty].instanceMatrix.needsUpdate = true; }
    { const a = W.lines.geometry.attributes.position; let m = 0; for (let k = 0; k < s.ML; k++) { if (s.llife[k] <= 0) continue; a.array.set([s.lx0[k], yAt(s.lx0[k], s.lz0[k]) + 3.4, s.lz0[k], s.lx1[k], yAt(s.lx1[k], s.lz1[k]) + 1, s.lz1[k]], m * 6); m++; } for (let k = m; k < s.ML; k++) a.array.fill(0, k * 6, k * 6 + 6); a.needsUpdate = true; }
    const ev = s.events; let ri = 0; const ringAt = (x, z, r, col) => { const m = W.rings[ri++ % W.rings.length]; m.visible = true; m.userData.life = 0.35; m.position.set(x, yAt(x, z) + 0.15, z); m.scale.setScalar(r); m.material.color.set(col); };
    for (let k = 0; k < ev.bursts.length; k += 3) ringAt(ev.bursts[k], ev.bursts[k + 1], ev.bursts[k + 2], "#ff9a5a"); for (let k = 0; k < ev.rings.length; k += 3) ringAt(ev.rings[k], ev.rings[k + 1], ev.rings[k + 2], "#9fe6ff");
    for (const m of W.rings) if (m.visible) { m.userData.life -= dt; m.material.opacity = Math.max(0, m.userData.life * 2); if (m.userData.life <= 0) m.visible = false; }
    if (W.coreMesh) W.coreMesh.rotation.y += dt * 0.8;
    /* the range ring: where a tower would reach (the chosen kind on a free spot, the tower's own reach on a tower) */
    const f = W.focus(); W.rangeRing.visible = !!f; if (f) { const at = f.tower != null ? s.towers[f.tower] : s.spots[f.spot], r = f.tower != null ? s.stats(s.towers[f.tower]).range : PK_TD_TOWERS[W.kind].range; W.rangeRing.position.set(at.x, yAt(at.x, at.z) + 0.2, at.z); W.rangeRing.scale.setScalar(r); W.rangeRing.userData.r = r; }
    W.drawn.draws = 8 + towerMeshes.size; /* six foe kinds, the lines, the rings: foes do not add draw calls */
  };
  /* the hero starts beside what is defended, facing the first lane */
  const place = () => { const L = T0.lanes[0], p = L.pts[Math.max(0, L.pts.length - 3)], dx = p[0] - core.x, dz = p[1] - core.z, d = Math.hypot(dx, dz) || 1, x = core.x + dx / d * 6, z = core.z + dz / d * 6; ctl.place(x, yAt(x, z) + 0.5, z, Math.atan2(dx, dz)); };
  place();
  /* POLISH-B: the opening view frames every lane, its gate and what is defended, looking down at the play camera's own angle; it holds until
     the hero walks off or a tower goes up (or 7 s), then the play camera takes over again. Its frame function is added on the first frame, so
     it runs after the play mode's own camera. */
  W.overview = !!(T3 && camera); W.overT = 0; const ov0 = { x: body.x, z: body.z }, built0 = () => W.sim.towers.length;
  W.framePoints = () => { const pts = [[core.x, core.z]]; for (const L of T0.lanes) { for (const q of L.pts) pts.push(q); pts.push(L.gate); } return pts.map(([x, z]) => [x, yAt(x, z) + 0.5, z]); };
  const frameAll = () => { const pts = W.framePoints(); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, ym = 0; for (const [x, y, z] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); ym += y / pts.length; }
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, pitch = 0.95, yw = W.ovYaw, cp = Math.cos(pitch), V3 = new THREE.Vector3(); let d = 30;
    for (let k = 0; k < 40; k++) { camera.position.set(cx - Math.sin(yw) * cp * d, ym + Math.sin(pitch) * d, cz - Math.cos(yw) * cp * d); camera.lookAt(cx, ym, cz); camera.updateMatrixWorld(); if (camera.far < d * 3) { camera.far = d * 3; camera.updateProjectionMatrix(); }
      let ok = true; for (const [x, y, z] of pts) { V3.set(x, y, z).project(camera); if (Math.abs(V3.x) > 0.86 || Math.abs(V3.y) > 0.82 || V3.z > 1) { ok = false; break; } } if (ok) break; d *= 1.12; } W.ovDist = d; };
  const camTick = (dt) => { if (!W.overview) return; W.overT += dt || 0.016; if (W.overT > 7 || Math.hypot(body.x - ov0.x, body.z - ov0.z) > 1.5 || built0() > 0) { W.overview = false; if (camera.far < 1000) { camera.far = Math.max(camera.far, 1000); camera.updateProjectionMatrix(); } return; } frameAll(); };
  let camOff = null; if (stage && stage.loop) stage.loop((dt) => { W.step(dt); if (W.overview) { if (W.ovYaw == null) { const dv = new THREE.Vector3(); camera.getWorldDirection(dv); W.ovYaw = Math.hypot(dv.x, dv.z) > 0.05 ? Math.atan2(dv.x, dv.z) : Math.PI / 4; } if (camOff) camOff(); camOff = stage.loop(camTick); /* re-added each frame: always last, after a play mode set up late */ } else if (camOff) { camOff(); camOff = null; } });
  W.remove = () => { if (hud) hud.remove(); if (end) end.remove(); if (typeof window !== "undefined" && window.removeEventListener) { window.removeEventListener("keydown", onKey); window.removeEventListener("pointerdown", onClick); } };
  return W;
}
