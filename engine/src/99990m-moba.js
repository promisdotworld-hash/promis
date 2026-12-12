
/* ---------- the mini MOBA kit (front K10, kit 10) ----------
   Runs bp.moba (src/lib/kits/moba.ts): one lane (a duel) or three lanes between two bases, towers along each lane (the inner one guarded until
   the outer falls, the core guarded until an inner falls), a core and a healing fountain in each base, jungle camps with buffs, six heroes with
   four abilities each (QWER: skillshots that hit what they show, targeted, area and a long ultimate), mana and cooldowns, levels to 12 with
   ability points, minion waves every 30 s per lane, last-hit gold, a shop of twelve items bought in the base, bots on both sides, and a win by
   destroying the core. Original content only: the heroes, abilities, items, camps and names are Promis's own.
   pkMobaSim is the match as plain arithmetic (no three.js), so a test plays whole matches headless; pkMobaBot thinks for a bot hero; pkMobaNet
   shares a match through the world's session (the host runs it); pkMobaWorld draws and plays it in a world, seen from an angle, click to move. */

const PK_MOBA = { overtime: 840, wave: 30, firstWave: 12, fountain: 6, fountainHurt: 7, fountainBack: 8, base: 13, respawn0: 5, respawnLvl: 1.6, maxLvl: 12, passiveGold: 1.6, startGold: 500 };
/* the heroes: Promis's own. range is the auto attack's reach; abilities Q W E R. kinds: line (a skillshot that flies), area (lands after a
   delay where aimed), self (on the hero), dash (moves the hero toward the aim), target (the nearest foe hero within range of the aim) */
/* POLISH-C balance pass (2026-11-30): hp, attack and ability numbers scaled per hero from a 3v3 bot search (ember 0.86, warden 1.27, gale 0.84,
   tide 1.23, shade 1.04, grove 1.11) so no two heroes on one team win more than 65 percent over 40 bot matches; tests/pc-moba.test.ts.
   FEEL-B (2026-11-30): with lanes by role, tide hp 725 and Riptide 80, gale hp 435 and attack 51: every pair wins 40 to 60 percent; tests/fb-moba.test.ts */
const PK_MOBA_HEROES = {
  ember: { name: "Ember Witch", role: "mage", hp: 447, mp: 360, ad: 40, range: 6, as: 1.1, speed: 6.0, prio: [0, 1, 2],
    ab: [{ key: "Q", name: "Cinder Lance", kind: "line", range: 11, w: 1.3, spd: 24, dmg: 73, mana: 40, cd: 6 },
         { key: "W", name: "Ash Ring", kind: "area", range: 9, r: 3, delay: 0.55, dmg: 64, slow: 0.35, slowT: 1.5, mana: 55, cd: 9 },
         { key: "E", name: "Flicker", kind: "dash", dist: 6, mana: 40, cd: 13 },
         { key: "R", name: "Sunfall", kind: "area", range: 12, r: 5, delay: 0.9, dmg: 206, mana: 100, cd: 60 }] },
  tide: { name: "Tidecaller", role: "support", hp: 725, mp: 380, ad: 54, range: 5.5, as: 1.1, speed: 6.0, prio: [1, 0, 2],
    ab: [{ key: "Q", name: "Riptide", kind: "line", range: 10, w: 1.6, spd: 20, dmg: 80, slow: 0.4, slowT: 2, mana: 45, cd: 7 },
         { key: "W", name: "Mending Spring", kind: "area", range: 7, r: 4, delay: 0.3, heal: 135, mana: 70, cd: 12 },
         { key: "E", name: "Undertow", kind: "target", range: 8, dmg: 55, root: 1.2, mana: 50, cd: 12 },
         { key: "R", name: "Maelstrom", kind: "area", range: 9, r: 6, delay: 0.6, dmg: 209, slow: 0.5, slowT: 2.5, mana: 100, cd: 70 }] },
  warden: { name: "Iron Warden", role: "tank", hp: 889, mp: 280, ad: 66, range: 2.2, as: 1.25, speed: 5.8, prio: [0, 2, 1],
    ab: [{ key: "Q", name: "Chain Hook", kind: "line", range: 10, w: 1.2, spd: 26, dmg: 89, pull: 1, stun: 0.5, mana: 50, cd: 11 },
         { key: "W", name: "Bulwark", kind: "self", shield: 203, shieldT: 4, mana: 50, cd: 12 },
         { key: "E", name: "Shoulder Charge", kind: "dash", dist: 6, dmg: 70, stun: 0.8, r: 2.4, mana: 45, cd: 12 },
         { key: "R", name: "Earthbreak", kind: "area", range: 4, r: 5.5, delay: 0.5, dmg: 190, stun: 1.4, mana: 100, cd: 70 }] },
  gale: { name: "Gale Archer", role: "marksman", hp: 435, mp: 300, ad: 51, range: 6.5, as: 0.9, speed: 6.1, prio: [0, 2, 1],
    ab: [{ key: "Q", name: "Piercing Arrow", kind: "line", range: 12, w: 1.0, spd: 30, dmg: 67, pierce: 1, mana: 35, cd: 7 },
         { key: "W", name: "Volley", kind: "area", range: 9, r: 3.5, delay: 0.4, dmg: 55, mana: 50, cd: 9 },
         { key: "E", name: "Tumble", kind: "dash", dist: 5, mana: 30, cd: 9 },
         { key: "R", name: "Skybolt", kind: "line", range: 40, w: 2.0, spd: 40, dmg: 218, mana: 100, cd: 60 }] },
  shade: { name: "Shade Dancer", role: "assassin", hp: 562, mp: 300, ad: 62, range: 2.2, as: 1.0, speed: 6.3, prio: [0, 1, 2],
    ab: [{ key: "Q", name: "Shadow Dart", kind: "line", range: 9, w: 1.1, spd: 28, dmg: 83, mana: 35, cd: 6 },
         { key: "W", name: "Blade Flurry", kind: "self", aoe: 3, dmg: 78, mana: 45, cd: 8 },
         { key: "E", name: "Veilstep", kind: "target", range: 8, blink: 1, dmg: 42, mana: 50, cd: 12 },
         { key: "R", name: "Final Mark", kind: "target", range: 6, dmg: 312, mana: 100, cd: 60 }] },
  grove: { name: "Grove Keeper", role: "bruiser", hp: 710, mp: 300, ad: 60, range: 2.4, as: 1.15, speed: 5.9, prio: [0, 1, 2],
    ab: [{ key: "Q", name: "Thorn Lash", kind: "line", range: 9, w: 1.4, spd: 22, dmg: 78, root: 1.0, mana: 45, cd: 8 },
         { key: "W", name: "Barkskin", kind: "self", shield: 133, shieldT: 4, heal: 67, mana: 50, cd: 11 },
         { key: "E", name: "Vine Leap", kind: "dash", dist: 6, dmg: 44, r: 2.2, mana: 40, cd: 11 },
         { key: "R", name: "Wild Growth", kind: "area", range: 7, r: 6, delay: 0.6, dmg: 167, heal: 167, mana: 100, cd: 70 }] },
};
/* FEEL-B: which lane a bot takes by role (lanes 0 side, 1 mid, 2 the other side; the lowest rank takes the first free lane) */
/* NEXT-A (2026-11-30): a one-lane duel (1v1) was won by range: Gale took 88 percent of her duels, Warden 23. Only in a duel, close fighters
   (reach under 4 m) take less from every hit and heal a little faster while they close in, and each hero carries a small duel scale of its own.
   Three lanes are left as they were (like meets like there). cfg.duelTune false turns it off; a test may pass its own table. */
const PK_MOBA_DUEL = { meleeGuard: 0.15, meleeRegen: 3, hero: { ember: { ad: 1.05, hp: 1.08, power: 8 }, gale: { ad: 0.8, hp: 0.9 }, warden: { ad: 1.2, hp: 1.06 }, shade: { ad: 0.9 }, grove: { ad: 1.1, hp: 1.05 } } };
const PK_MOBA_LANE_RANK = { tank: 0, bruiser: 1, mage: 2, assassin: 3, support: 4, marksman: 5 };
const PK_MOBA_HERO_IDS = ["ember", "warden", "gale", "tide", "shade", "grove"];
/* the shop: Promis's own items, three tiers */
const PK_MOBA_ITEMS = [
  { id: "boots", name: "Quickstep Boots", cost: 300, speed: 0.8 },
  { id: "shard", name: "Ember Shard", cost: 400, power: 25 },
  { id: "charm", name: "Oak Charm", cost: 400, hp: 160 },
  { id: "vial", name: "Moon Vial", cost: 450, mp: 140, mregen: 2 },
  { id: "edge", name: "Duelist's Edge", cost: 900, ad: 22, as: 0.1 },
  { id: "plate", name: "Warden Plate", cost: 1000, hp: 320, guard: 0.1 },
  { id: "glass", name: "Stormglass", cost: 1100, power: 50, haste: 0.1 },
  { id: "bow", name: "Hunter's Recurve", cost: 1200, ad: 30, as: 0.18 },
  { id: "feather", name: "Phoenix Plume", cost: 2100, hp: 420, regen: 4 },
  { id: "prism", name: "Void Prism", cost: 2300, power: 95 },
  { id: "girdle", name: "Titan's Girdle", cost: 2400, hp: 650, guard: 0.12 },
  { id: "greaves", name: "Winged Greaves", cost: 2000, speed: 1.4, haste: 0.15, ad: 15 },
];
const PK_MOBA_BUILD = { mage: ["shard", "vial", "boots", "glass", "prism", "greaves"], support: ["vial", "charm", "boots", "glass", "feather", "girdle"], tank: ["charm", "boots", "plate", "feather", "girdle", "greaves"], marksman: ["edge", "boots", "bow", "greaves", "feather", "prism"], assassin: ["edge", "boots", "shard", "bow", "glass", "greaves"], bruiser: ["charm", "edge", "boots", "plate", "girdle", "greaves"] };
const PK_MOBA_MINION = [{ name: "melee", hp: 300, dmg: 14, range: 1.6, speed: 4.2, as: 1.0, gold: 20, xp: 30, r: 0.5 }, { name: "ranged", hp: 220, dmg: 22, range: 6, speed: 4.2, as: 1.2, gold: 16, xp: 25, r: 0.45 }];
const PK_MOBA_TOWER = { hp: 1600, dmg: 150, heroDmg: 105, range: 8, as: 1.0 }, PK_MOBA_CORE = { hp: 2600, dmg: 170, range: 7.5, as: 1.0 };
const PK_MOBA_CAMP = { red: { hp: 900, dmg: 40, gold: 80, xp: 80, buff: "red", respawn: 90 }, blue: { hp: 900, dmg: 40, gold: 80, xp: 80, buff: "blue", respawn: 90 }, gold: { hp: 650, dmg: 30, gold: 120, xp: 60, buff: null, respawn: 60 } };
const pkMobaNeed = (lvl) => 220 + 110 * lvl;
/* the siege: from the fifth minute minions hit buildings harder and harder, so a match ends in 10 to 15 minutes */
const pkMobaSiege = (t) => 1 + Math.pow(Math.max(0, (t - 590) / 70), 2);

function pkMobaRng(seed) { let s = (seed >>> 0) || 1; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
/** Distance from (px, pz) to the segment a-b, and how far along it (0 to 1) the nearest point is. */
function pkMobaSeg(ax, az, bx, bz, px, pz) { const vx = bx - ax, vz = bz - az, L = vx * vx + vz * vz || 1e-9, t = Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / L)); return [Math.hypot(ax + vx * t - px, az + vz * t - pz), t]; }

/**
 * The match. cfg: { lanes [{pts}], bases [{x,z}x2], towers [{team,lane,x,z,tier}], camps [{x,z,kind,name}], team (1 or 3), seed,
 * difficulty, humans [ids] (the first takes team 0's first hero), picks [hero ids] (optional), mirror (a guest's copy: plays back only) }.
 */
function pkMobaSim(cfg = {}) {
  const rnd = pkMobaRng(cfg.seed || 1), TEAM = cfg.team === 1 ? 1 : 3, bases = cfg.bases || [{ x: -50, z: 0 }, { x: 50, z: 0 }];
  const mid = { x: (bases[0].x + bases[1].x) / 2, z: (bases[0].z + bases[1].z) / 2 };
  const founts = bases.map((b) => { const dx = b.x - mid.x, dz = b.z - mid.z, d = Math.hypot(dx, dz) || 1; return { x: b.x + dx / d * PK_MOBA.fountainBack, z: b.z + dz / d * PK_MOBA.fountainBack }; });
  const mkLane = (pts) => { const n = pts.length, x = new Float32Array(n), z = new Float32Array(n), cum = new Float32Array(n); for (let i = 0; i < n; i++) { x[i] = pts[i][0]; z[i] = pts[i][1]; if (i) cum[i] = cum[i - 1] + Math.hypot(x[i] - x[i - 1], z[i] - z[i - 1]); } return { x, z, cum, len: cum[n - 1], n }; };
  const lanes = (cfg.lanes || [{ pts: [[bases[0].x, bases[0].z], [bases[1].x, bases[1].z]] }]).map((L) => mkLane(L.pts));
  const at = (L, s) => { const l = lanes[L]; s = Math.max(0, Math.min(l.len, s)); let k = 0; while (k < l.n - 2 && l.cum[k + 1] < s) k++; const a = l.cum[k], b = l.cum[k + 1] || a + 1, t = (s - a) / (b - a || 1); return [l.x[k] + (l.x[k + 1] - l.x[k]) * t, l.z[k] + (l.z[k + 1] - l.z[k]) * t]; };
  /* how far along a lane a point is (the nearest lane point), for "the front of the wave" */
  const sOf = (L, x, z) => { const l = lanes[L]; let bs = 0, bd = 1e9; for (let i = 0; i < l.n; i++) { const d = Math.hypot(l.x[i] - x, l.z[i] - z); if (d < bd) { bd = d; bs = l.cum[i]; } } return bs; };
  const S = { seed: cfg.seed || 1, t: 0, over: false, winner: -1, team: TEAM, lanes, bases, mirror: !!cfg.mirror, difficulty: cfg.difficulty || "normal", founts, kills: [0, 0], events: [], log: { waves: [], shots: [] }, nextWave: PK_MOBA.firstWave, waveN: 0 };
  /* the heroes: picks in order, team 0 first */
  const rot = (cfg.seed >>> 0) % 6, picks = cfg.picks && cfg.picks.length ? cfg.picks : PK_MOBA_HERO_IDS.slice(rot).concat(PK_MOBA_HERO_IDS).slice(0, 6); rnd();
  S.heroes = []; const humans = (cfg.humans || []).slice(0, 6);
  for (let t = 0; t < 2; t++) for (let k = 0; k < TEAM; k++) { const kind = picks[(t * 3 + k) % picks.length] in PK_MOBA_HEROES ? picks[(t * 3 + k) % picks.length] : PK_MOBA_HERO_IDS[(t * 3 + k) % 6], B = PK_MOBA_HEROES[kind], i = S.heroes.length;
    const h = { i, team: t, kind, name: B.name, role: B.role, id: "bot" + i, human: false, lane: TEAM === 1 ? 0 : [0, 1, 2][k], x: founts[t].x, z: founts[t].z, vx: 0, vz: 0, face: 0,
      lvl: 1, xp: 0, pts: 1, ranks: [0, 0, 0, 0], cd: [0, 0, 0, 0], gold: PK_MOBA.startGold, items: [], alive: true, respawn: 0, atkCd: 0, kills: 0, deaths: 0, assists: 0, cs: 0,
      shield: 0, shieldT: 0, slowK: 0, slowT: 0, stunT: 0, rootT: 0, red: 0, blue: 0, hitHeroT: -99, dealtBy: {}, dmgDealt: 0, goal: null };
    S.heroes.push(h); }
  humans.forEach((id, k) => { const h = S.heroes[k === 0 ? 0 : k < TEAM ? k : TEAM + (k - TEAM)]; if (h) { h.human = true; h.id = String(id); } });
  /* FEEL-B (2026-11-30): bots take lanes by role, like meets like (tank and bruiser side lane, mage and assassin mid, marksman and support the
     other side), so a team's strength no longer hangs on the order it was picked in; a human keeps his own lane. cfg.laneByRole false keeps the pick order. */
  if (TEAM === 3 && cfg.laneByRole !== false) for (let t = 0; t < 2; t++) { const mine = S.heroes.filter((h) => h.team === t), free = [0, 1, 2].filter((L) => !mine.some((h) => h.human && h.lane === L));
    const bots = mine.filter((h) => !h.human).sort((p, q) => (PK_MOBA_LANE_RANK[p.role] ?? 9) - (PK_MOBA_LANE_RANK[q.role] ?? 9) || p.i - q.i), order = [0, 1, 2].filter((L) => free.includes(L));
    bots.forEach((h, k) => { h.lane = order[k]; }); }
  const stat = (h) => { const B = PK_MOBA_HEROES[h.kind], lv = h.lvl - 1; let hp = B.hp + 82 * lv, mp = B.mp + 40 * lv, ad = B.ad + 3.2 * lv, as = B.as, speed = B.speed, power = 0, haste = 0, guard = B.guard || 0, regen = 1.6 + (B.regen || 0), mregen = 2.2; /* POLISH-C: a hero's own toughness (the close fighters stand in the wave) */
    for (const id of h.items) { const I = PK_MOBA_ITEMS.find((q) => q.id === id); if (!I) continue; hp += I.hp || 0; mp += I.mp || 0; ad += I.ad || 0; as *= 1 / (1 + (I.as || 0)); speed += I.speed || 0; power += I.power || 0; haste += I.haste || 0; guard += I.guard || 0; regen += I.regen || 0; mregen += I.mregen || 0; }
    { const DT = TEAM === 1 && cfg.duelTune !== false ? (cfg.duelTune || PK_MOBA_DUEL) : null; if (DT) { const dh = (DT.hero && DT.hero[h.kind]) || {}; hp *= dh.hp || 1; ad *= dh.ad || 1; power += dh.power || 0; if (B.range < 4) { guard += DT.meleeGuard || 0; regen += DT.meleeRegen || 0; } } }
    if (h.blue > 0) { mregen += 6; haste += 0.1; } return { hp, mp, ad: ad * (h.red > 0 ? 1.2 : 1), as, speed, power, haste: Math.min(0.4, haste), guard: Math.min(0.3, guard), regen, mregen, range: B.range }; };
  S.stat = stat;
  for (const h of S.heroes) { const st = stat(h); h.hp = h.maxHp = st.hp; h.mp = h.maxMp = st.mp; }
  /* towers and cores */
  S.towers = (cfg.towers || []).map((q, i) => ({ i, team: q.team, lane: q.lane, x: q.x, z: q.z, tier: q.tier, hp: PK_MOBA_TOWER.hp, max: PK_MOBA_TOWER.hp, alive: true, atkCd: 0, target: null }));
  S.cores = bases.map((b, t) => ({ team: t, x: b.x, z: b.z, hp: PK_MOBA_CORE.hp, max: PK_MOBA_CORE.hp, alive: true, atkCd: 0 }));
  S.camps = (cfg.camps || []).map((c, i) => { const C = PK_MOBA_CAMP[c.kind] || PK_MOBA_CAMP.gold; return { i, x: c.x, z: c.z, kind: c.kind, name: c.name || c.kind, hp: C.hp, max: C.hp, alive: true, respawnT: 0, atkCd: 0, aggro: -1 }; });
  /* minions: a fixed pool */
  const MM = 160; S.minions = []; for (let i = 0; i < MM; i++) S.minions.push({ i, alive: false, team: 0, lane: 0, kind: 0, s: 0, x: 0, z: 0, hp: 0, max: 0, atkCd: 0 });
  S.shots = []; S.areas = [];
  /** A tower or core can be hit: an inner tower only once the outer one of its lane has fallen, a core once any inner tower of its team has. */
  S.open = (b) => { if (b.tier === 2) return !S.towers.some((q) => q.alive && q.team === b.team && q.lane === b.lane && q.tier === 1); if (b.tier === 1) return true; return !S.towers.some((q) => q.team === b.team && q.tier === 2) || S.towers.some((q) => !q.alive && q.team === b.team && q.tier === 2); };
  const ev = (k, d) => { S.events.push({ k, t: S.t, ...d }); if (S.events.length > 400) S.events.splice(0, 200); };
  /* ---------- damage ---------- */
  function giveXp(team, x, z, xp, r = 12) { const near = S.heroes.filter((h) => h.alive && h.team === team && Math.hypot(h.x - x, h.z - z) <= r); for (const h of near) addXp(h, xp / Math.max(1, near.length * 0.7)); }
  function addXp(h, xp) { h.xp += xp; while (h.lvl < PK_MOBA.maxLvl && h.xp >= pkMobaNeed(h.lvl)) { h.xp -= pkMobaNeed(h.lvl); const before = stat(h); h.lvl++; h.pts++; const after = stat(h); h.maxHp = after.hp; h.maxMp = after.mp; h.hp += after.hp - before.hp; h.mp += after.mp - before.mp; ev("level", { h: h.i, lvl: h.lvl }); } }
  function heroHit(h, dmg, by) { if (!h.alive) return 0; const st = stat(h); let d = dmg * (1 - st.guard); if (h.shield > 0) { const a = Math.min(h.shield, d); h.shield -= a; d -= a; } h.hp -= d;
    if (by && by.team !== undefined && by.i !== undefined && S.heroes[by.i] === by) { h.dealtBy[by.i] = S.t; by.dmgDealt += d; by.hitHeroT = S.t; }
    if (h.hp <= 0) heroDie(h, by); return d; }
  function heroDie(h, by) { h.alive = false; h.hp = 0; h.deaths++; h.respawn = PK_MOBA.respawn0 + h.lvl * PK_MOBA.respawnLvl; h.shield = 0; h.stunT = h.rootT = h.slowT = 0; h.red = h.blue = 0;
    const killer = by && S.heroes[by.i] === by ? by : null; if (killer) { killer.kills++; killer.gold += 250 + 40 * Math.max(0, h.lvl - killer.lvl); addXp(killer, 120 + 30 * h.lvl); }
    S.kills[1 - h.team]++; for (const [k, t0] of Object.entries(h.dealtBy)) { const a = S.heroes[+k]; if (a && a !== killer && a.team !== h.team && S.t - t0 < 8) { a.assists++; a.gold += 100; addXp(a, 50 + 15 * h.lvl); } } h.dealtBy = {}; ev("down", { h: h.i, by: killer ? killer.i : -1 }); }
  function minionHit(m, dmg, by) { if (!m.alive) return; m.hp -= dmg; if (m.hp <= 0) { m.alive = false; const M = PK_MOBA_MINION[m.kind]; if (by && S.heroes[by.i] === by) { by.gold += M.gold; by.cs++; } giveXp(1 - m.team, m.x, m.z, M.xp); } }
  function buildingHit(b, dmg, by) { if (!b.alive || !S.open(b)) return; b.hp -= dmg; if (b.hp <= 0) { b.alive = false; b.hp = 0;
      if (b.tier) { for (const h of S.heroes) if (h.team !== b.team) h.gold += 150; ev("tower", { team: b.team, lane: b.lane, tier: b.tier }); } else { S.over = true; S.winner = 1 - b.team; ev("core", { team: b.team }); } } }
  function campHit(c, dmg, by) { if (!c.alive) return; c.hp -= dmg; if (by && S.heroes[by.i] === by) c.aggro = by.i; if (c.hp <= 0) { c.alive = false; const C = PK_MOBA_CAMP[c.kind] || PK_MOBA_CAMP.gold; c.respawnT = C.respawn; if (by && S.heroes[by.i] === by) { by.gold += C.gold; addXp(by, C.xp); if (C.buff === "red") by.red = 60; if (C.buff === "blue") by.blue = 60; ev("camp", { c: c.i, by: by.i }); } } }
  S._heroHit = heroHit; S.addXp = addXp;
  /* everything a team can hit, near a point */
  const foesNear = (team, x, z, r) => { const out = []; for (const h of S.heroes) if (h.alive && h.team !== team && Math.hypot(h.x - x, h.z - z) <= r) out.push({ k: "h", o: h, d: Math.hypot(h.x - x, h.z - z), r: 0.6 }); for (const m of S.minions) if (m.alive && m.team !== team && Math.hypot(m.x - x, m.z - z) <= r) out.push({ k: "m", o: m, d: Math.hypot(m.x - x, m.z - z), r: PK_MOBA_MINION[m.kind].r }); for (const c of S.camps) if (c.alive && Math.hypot(c.x - x, c.z - z) <= r) out.push({ k: "c", o: c, d: Math.hypot(c.x - x, c.z - z), r: 1.2 }); return out; };
  const hitAny = (f, dmg, by) => { if (f.k === "h") heroHit(f.o, dmg, by); else if (f.k === "m") minionHit(f.o, dmg, by); else if (f.k === "c") campHit(f.o, dmg, by); else buildingHit(f.o, dmg, by); };
  const effects = (f, A, rankK, by) => { if (f.k !== "h") return; const h = f.o; if (A.slow) { h.slowK = Math.max(h.slowK, A.slow); h.slowT = Math.max(h.slowT, A.slowT || 1.5); } if (A.stun) h.stunT = Math.max(h.stunT, A.stun); if (A.root) h.rootT = Math.max(h.rootT, A.root);
    if (A.pull && by) { const dx = by.x - h.x, dz = by.z - h.z, d = Math.hypot(dx, dz) || 1, m = Math.max(0, d - 1.6); h.x += dx / d * m; h.z += dz / d * m; } };
  /* ---------- abilities ---------- */
  const dmgOf = (h, A, slot) => (A.dmg || 0) * (slot === 3 ? 1 + 0.5 * (h.ranks[slot] - 1) : 1 + 0.3 * (h.ranks[slot] - 1)) * (1 + stat(h).power / 100);
  const cdOf = (h, A, slot) => A.cd * (slot === 3 ? 1 - 0.12 * (h.ranks[slot] - 1) : 1 - 0.06 * (h.ranks[slot] - 1)) * (1 - stat(h).haste);
  S.canCast = (h, slot) => { const B = PK_MOBA_HEROES[h.kind], A = B && B.ab[slot]; return !!A && h.alive && h.ranks[slot] > 0 && h.cd[slot] <= 0 && h.mp >= A.mana && h.stunT <= 0 && !S.over; };
  /** Casts ability slot (0 Q, 1 W, 2 E, 3 R) of hero h aimed at (x, z). Returns what happened or null. */
  S.cast = (h, slot, x, z) => {
    if (!S.canCast(h, slot)) return null; const A = PK_MOBA_HEROES[h.kind].ab[slot]; let dx = x - h.x, dz = z - h.z, d = Math.hypot(dx, dz);
    if (d < 1e-3) { dx = Math.sin(h.face); dz = Math.cos(h.face); d = 1; } const ux = dx / d, uz = dz / d; h.face = Math.atan2(ux, uz);
    const dmg = dmgOf(h, A, slot);
    if (A.kind === "target") { const tx = h.x + ux * Math.min(d, A.range), tz = h.z + uz * Math.min(d, A.range); let best = null, bd = 3.5; for (const o of S.heroes) if (o.alive && o.team !== h.team && Math.hypot(o.x - h.x, o.z - h.z) <= A.range + 0.6) { const dd = Math.hypot(o.x - tx, o.z - tz); if (dd < bd) { bd = dd; best = o; } }
      if (!best) return null; if (A.blink) { const bx = best.x - h.x, bz = best.z - h.z, bl = Math.hypot(bx, bz) || 1; h.x = best.x - bx / bl * 1.2; h.z = best.z - bz / bl * 1.2; }
      heroHit(best, dmg, h); effects({ k: "h", o: best }, A, 1, h); ev("cast", { h: h.i, slot, kind: A.kind, to: best.i }); }
    else if (A.kind === "line") { const s = { alive: true, x: h.x, z: h.z, x0: h.x, z0: h.z, dx: ux, dz: uz, range: A.range, left: A.range, w: A.w, spd: A.spd, team: h.team, by: h, dmg, A, pierce: !!A.pierce, hit: new Set(), slot }; S.shots.push(s); S.log.shots.push({ h: h.i, x0: h.x, z0: h.z, dx: ux, dz: uz, range: A.range, w: A.w, hits: [] }); s.rec = S.log.shots[S.log.shots.length - 1]; if (S.log.shots.length > 600) S.log.shots.splice(0, 300); ev("cast", { h: h.i, slot, kind: "line" }); }
    else if (A.kind === "area") { const r = Math.min(d, A.range); S.areas.push({ x: h.x + ux * r, z: h.z + uz * r, r: A.r, left: A.delay, team: h.team, by: h, dmg, A }); ev("cast", { h: h.i, slot, kind: "area", x: h.x + ux * r, z: h.z + uz * r, r: A.r }); }
    else if (A.kind === "dash") { if (h.rootT > 0) return null; const m = Math.min(d, A.dist); h.x += ux * m; h.z += uz * m; h.goal = null; if (A.dmg) for (const f of foesNear(h.team, h.x, h.z, A.r || 2.2)) { hitAny(f, dmg, h); effects(f, A, 1, h); } ev("cast", { h: h.i, slot, kind: "dash" }); }
    else if (A.kind === "self") { if (A.shield) { h.shield = A.shield * (1 + 0.25 * (h.ranks[slot] - 1)); h.shieldT = A.shieldT || 4; } if (A.heal) h.hp = Math.min(h.maxHp, h.hp + A.heal * (1 + 0.25 * (h.ranks[slot] - 1))); if (A.aoe) for (const f of foesNear(h.team, h.x, h.z, A.aoe)) hitAny(f, dmg, h); ev("cast", { h: h.i, slot, kind: "self" }); }
    h.mp -= A.mana; h.cd[slot] = cdOf(h, A, slot); return { slot, kind: A.kind };
  };
  /** Spends an ability point (R at 6, 9 and 12; Q W E up to 4, never above half the level rounded up). */
  S.canLearn = (h, slot) => h.pts > 0 && (slot === 3 ? h.ranks[3] < [6, 9, 12].filter((l) => h.lvl >= l).length : h.ranks[slot] < Math.min(4, Math.ceil(h.lvl / 2)));
  S.learn = (h, slot) => { if (!S.canLearn(h, slot)) return false; h.ranks[slot]++; h.pts--; return true; };
  /** Spends the points by the hero's own order (R first when it can). */
  S.autoLearn = (h) => { const pr = PK_MOBA_HEROES[h.kind].prio; for (let g = 0; g < 20 && h.pts > 0; g++) { if (S.learn(h, 3)) continue; const order = pr.slice().sort((a, b) => h.ranks[a] - h.ranks[b] || pr.indexOf(a) - pr.indexOf(b)); let ok = false; for (const s of order) if (S.learn(h, s)) { ok = true; break; } if (!ok) for (const s of pr) if (S.learn(h, s)) { ok = true; break; } if (!ok) break; } };
  S.inBase = (h) => Math.hypot(h.x - founts[h.team].x, h.z - founts[h.team].z) <= PK_MOBA.base;
  /** Buys an item in the base. */
  S.buy = (h, id) => { const I = PK_MOBA_ITEMS.find((q) => q.id === id); if (!I || !h.alive && !h.respawn || !S.inBase(h) || h.gold < I.cost || h.items.length >= 6 || h.items.includes(id)) return false; const before = stat(h); h.gold -= I.cost; h.items.push(id); const after = stat(h); h.maxHp = after.hp; h.maxMp = after.mp; h.hp += after.hp - before.hp; h.mp += after.mp - before.mp; return true; };
  /** Auto attack: the hero hits what is nearest in reach (a foe hero only when nothing else is, or when told to). */
  S.attack = (h, target) => { if (!h.alive || h.stunT > 0 || h.atkCd > 0) return false; const st = stat(h); let f = target || null;
    if (!f) { const near = foesNear(h.team, h.x, h.z, st.range + 0.8); const tw = [...S.towers, ...S.cores].filter((b) => b.alive && b.team !== h.team && S.open(b) && Math.hypot(b.x - h.x, b.z - h.z) <= st.range + 1.6).map((b) => ({ k: "b", o: b, d: Math.hypot(b.x - h.x, b.z - h.z), r: 1.6 }));
      near.sort((a, b) => (a.k === "h") - (b.k === "h") || a.d - b.d); f = near[0] || tw[0] || null; }
    if (!f || !f.o || f.o.alive === false) return false; const fr = f.k === "b" ? 1.6 : f.k === "c" ? 1.2 : f.k === "m" ? PK_MOBA_MINION[f.o.kind].r : 0.6; if (Math.hypot(f.o.x - h.x, f.o.z - h.z) > st.range + fr + 0.6) return false; if (f.k === "b" && (f.o.team === h.team || !S.open(f.o))) return false; if (f.k !== "c" && f.o.team === h.team) return false; hitAny(f, st.ad, h); h.atkCd = st.as; h.face = Math.atan2(f.o.x - h.x, f.o.z - h.z); ev("swing", { h: h.i, x: f.o.x, z: f.o.z }); return true; };
  /* ---------- minions ---------- */
  function spawnWave() { S.waveN++; S.log.waves.push({ t: S.t, n: S.waveN }); for (let L = 0; L < lanes.length; L++) for (let t = 0; t < 2; t++) for (let k = 0; k < 5; k++) { const m = S.minions.find((q) => !q.alive); if (!m) return; const kind = k < 3 ? 0 : 1, M = PK_MOBA_MINION[kind];
      m.alive = true; m.team = t; m.lane = L; m.kind = kind; m.s = t === 0 ? 2 + k * 1.4 : lanes[L].len - 2 - k * 1.4; const p = at(L, m.s); m.x = p[0]; m.z = p[1]; m.max = m.hp = M.hp * (1 + 0.025 * S.waveN); m.atkCd = 0.5; } }
  S.spawnWave = spawnWave;
  function minionStep(m, dt) { const M = PK_MOBA_MINION[m.kind]; m.atkCd -= dt;
    /* a target: the nearest foe minion, then a building, then a camp never, then a foe hero within 4 m (or one that hit a friend lately) */
    let tgt = null, td = 1e9; for (const o of S.minions) if (o.alive && o.team !== m.team && o.lane === m.lane) { const d = Math.hypot(o.x - m.x, o.z - m.z); if (d < td && d < 7) { td = d; tgt = { k: "m", o }; } }
    if (!tgt) for (const b of [...S.towers, ...S.cores]) if (b.alive && b.team !== m.team && S.open(b)) { const d = Math.hypot(b.x - m.x, b.z - m.z); if (d < td && d < 7.5) { td = d; tgt = { k: "b", o: b, r: 1.6 }; } }
    if (!tgt) for (const h of S.heroes) if (h.alive && h.team !== m.team) { const d = Math.hypot(h.x - m.x, h.z - m.z); if (d < td && S.t - h.hitHeroT < 2 && d < 7) { /* POLISH-C: only a hero who hit a hero lately draws the wave (standing close used to, so close fighters bled in every lane and lost) */ td = d; tgt = { k: "h", o: h }; } }
    const reach = M.range + (tgt && tgt.k === "b" ? 1.4 : 0.4);
    if (tgt && td <= reach) { if (m.atkCd <= 0) { m.atkCd = M.as; if (tgt.k === "m") minionHit(tgt.o, M.dmg, null); else if (tgt.k === "b") buildingHit(tgt.o, M.dmg * pkMobaSiege(S.t), null); else heroHit(tgt.o, M.dmg * 0.6, null); } return; }
    m.s += (m.team === 0 ? 1 : -1) * M.speed * dt; const p = at(m.lane, m.s); m.x = p[0]; m.z = p[1];
    if (m.team === 0 && m.s >= lanes[m.lane].len - 1 || m.team === 1 && m.s <= 1) { const c = S.cores[1 - m.team]; if (c.alive && S.open(c)) { if (m.atkCd <= 0) { m.atkCd = M.as; buildingHit(c, M.dmg * pkMobaSiege(S.t), null); } } } }
  /* ---------- buildings ---------- */
  function buildingStep(b, dt, isCore) { const P = isCore ? PK_MOBA_CORE : PK_MOBA_TOWER; b.atkCd -= dt; if (b.atkCd > 0) return;
    let pick = null, pd = 1e9; for (const h of S.heroes) if (h.alive && h.team !== b.team && S.t - h.hitHeroT < 2.5) { const d = Math.hypot(h.x - b.x, h.z - b.z); if (d <= P.range) { const hitFriend = S.heroes.some((f) => f.team === b.team && f.dealtBy[h.i] != null && S.t - f.dealtBy[h.i] < 2.5 && Math.hypot(f.x - b.x, f.z - b.z) <= P.range + 3); if (hitFriend && d < pd) { pd = d; pick = { k: "h", o: h }; } } }
    if (!pick) for (const m of S.minions) if (m.alive && m.team !== b.team) { const d = Math.hypot(m.x - b.x, m.z - b.z); if (d <= P.range && d < pd) { pd = d; pick = { k: "m", o: m }; } }
    if (!pick) for (const h of S.heroes) if (h.alive && h.team !== b.team) { const d = Math.hypot(h.x - b.x, h.z - b.z); if (d <= P.range && d < pd) { pd = d; pick = { k: "h", o: h }; } }
    if (!pick) return; b.atkCd = P.as; ev("tower-shot", { x0: b.x, z0: b.z, x: pick.o.x, z: pick.o.z });
    if (pick.k === "h") heroHit(pick.o, (isCore ? P.dmg : P.heroDmg) * (1 + S.t / 600), null); else minionHit(pick.o, P.dmg, null); }
  /* ---------- the step ---------- */
  S.step = (dt) => {
    if (S.over || S.mirror) { S.t += S.mirror ? dt : 0; return; } dt = Math.min(0.1, dt || 0.016); S.t += dt;
    if (S.t >= S.nextWave) { S.nextWave += PK_MOBA.wave; spawnWave(); }
    for (const h of S.heroes) {
      if (!h.alive) { h.respawn -= dt; if (h.respawn <= 0) { h.alive = true; const st = stat(h); h.maxHp = st.hp; h.maxMp = st.mp; h.hp = st.hp; h.mp = st.mp; h.x = founts[h.team].x; h.z = founts[h.team].z; h.goal = null; ev("up", { h: h.i }); } continue; }
      const st = stat(h); h.gold += PK_MOBA.passiveGold * dt; h.atkCd -= dt; for (let s = 0; s < 4; s++) h.cd[s] = Math.max(0, h.cd[s] - dt);
      h.hp = Math.min(h.maxHp, h.hp + st.regen * dt); h.mp = Math.min(h.maxMp, h.mp + st.mregen * dt); if (h.shieldT > 0) { h.shieldT -= dt; if (h.shieldT <= 0) h.shield = 0; }
      if (h.slowT > 0) { h.slowT -= dt; if (h.slowT <= 0) h.slowK = 0; } if (h.stunT > 0) h.stunT -= dt; if (h.rootT > 0) h.rootT -= dt; if (h.red > 0) h.red -= dt; if (h.blue > 0) h.blue -= dt;
      /* the fountain heals its own and burns the other team */
      const own = Math.hypot(h.x - founts[h.team].x, h.z - founts[h.team].z), foe = Math.hypot(h.x - founts[1 - h.team].x, h.z - founts[1 - h.team].z);
      if (own <= PK_MOBA.fountain) { h.hp = Math.min(h.maxHp, h.hp + h.maxHp * 0.18 * dt); h.mp = Math.min(h.maxMp, h.mp + h.maxMp * 0.18 * dt); }
      if (foe <= PK_MOBA.fountainHurt) heroHit(h, 320 * dt, null);
      /* a bot's goal: walk to it (a human's body is moved by the world) */
      if (!h.human && h.goal && h.stunT <= 0 && h.rootT <= 0) { const dx = h.goal.x - h.x, dz = h.goal.z - h.z, d = Math.hypot(dx, dz), sp = st.speed * (1 - h.slowK) * dt; if (d > 0.2) { const m = Math.min(d, sp); h.x += dx / d * m; h.z += dz / d * m; h.face = Math.atan2(dx, dz); } }
    }
    /* a human's velocity, from where the world put him */
    for (const h of S.heroes) { h.vx = (h.x - (h.px ?? h.x)) / dt; h.vz = (h.z - (h.pz ?? h.z)) / dt; h.px = h.x; h.pz = h.z; }
    for (const m of S.minions) if (m.alive) minionStep(m, dt);
    for (const b of S.towers) if (b.alive) buildingStep(b, dt, false); for (const c of S.cores) if (c.alive && S.open(c)) buildingStep(c, dt, true);
    /* camps: hit back at whoever hit them last; leash home past 9 m; come back after a while */
    for (const c of S.camps) { if (!c.alive) { c.respawnT -= dt; if (c.respawnT <= 0) { c.alive = true; c.hp = c.max; c.aggro = -1; } continue; } const C = PK_MOBA_CAMP[c.kind] || PK_MOBA_CAMP.gold; const a = c.aggro >= 0 ? S.heroes[c.aggro] : null;
      if (!a || !a.alive || Math.hypot(a.x - c.x, a.z - c.z) > 9) { c.aggro = -1; c.hp = Math.min(c.max, c.hp + c.max * 0.2 * dt); continue; } c.atkCd -= dt; if (c.atkCd <= 0 && Math.hypot(a.x - c.x, a.z - c.z) <= 3.5) { c.atkCd = 1.2; heroHit(a, C.dmg * (1 + S.t / 900), null); } }
    /* skillshots fly; each hits the first foe whose body touches its line (all of them when it pierces) */
    for (const s of S.shots) { if (!s.alive) continue; const step = Math.min(s.left, s.spd * dt), nx = s.x + s.dx * step, nz = s.z + s.dz * step;
      const cand = foesNear(s.team, (s.x + nx) / 2, (s.z + nz) / 2, step / 2 + s.w / 2 + 1.5); cand.sort((a, b) => pkMobaSeg(s.x0, s.z0, s.x0 + s.dx, s.z0 + s.dz, a.o.x, a.o.z)[1] - pkMobaSeg(s.x0, s.z0, s.x0 + s.dx, s.z0 + s.dz, b.o.x, b.o.z)[1]);
      for (const f of cand) { if (s.hit.has(f.o)) continue; const [dd] = pkMobaSeg(s.x, s.z, nx, nz, f.o.x, f.o.z); if (dd > s.w / 2 + f.r) continue; s.hit.add(f.o);
        s.rec.hits.push({ x: f.o.x, z: f.o.z, r: f.r, k: f.k }); hitAny(f, s.dmg, s.by); effects(f, s.A, 1, s.by); ev("hit", { x: f.o.x, z: f.o.z }); if (!s.pierce) { s.alive = false; break; } s.dmg *= 0.55; /* POLISH-C: a piercing shot weakens with each body it goes through (it used to clear a whole wave at full damage) */ }
      if (!s.alive) continue; s.x = nx; s.z = nz; s.left -= step; if (s.left <= 1e-4) s.alive = false; }
    if (S.shots.length > 60) S.shots = S.shots.filter((s) => s.alive);
    /* areas land after their delay */
    for (const a of S.areas) { if (a.left <= 0) continue; a.left -= dt; if (a.left > 0) continue; ev("burst", { x: a.x, z: a.z, r: a.r });
      if (a.A.heal) for (const h of S.heroes) if (h.alive && h.team === a.team && Math.hypot(h.x - a.x, h.z - a.z) <= a.r) h.hp = Math.min(h.maxHp, h.hp + a.A.heal);
      if (a.dmg) for (const f of foesNear(a.team, a.x, a.z, a.r + 0.5)) { if (f.d > a.r + f.r) continue; hitAny(f, a.dmg, a.by); effects(f, a.A, 1, a.by); } }
    if (S.areas.length > 40) S.areas = S.areas.filter((a) => a.left > 0);
    /* overtime: from 14:00 both cores crumble, faster for the side that lost more towers, so no match runs past 15 minutes */
    if (S.t >= PK_MOBA.overtime && !S.over) { S.overtime = true; const lost = [0, 1].map((t) => S.towers.filter((b) => b.team === t && !b.alive).length), left = S.cores.map((c, t) => c.hp - (45 + 30 * lost[t]) * dt);
      if (left[0] <= 0 || left[1] <= 0) { const loser = left[0] <= 0 && left[1] <= 0 ? (left[0] !== left[1] ? (left[0] < left[1] ? 0 : 1) : S.kills[0] !== S.kills[1] ? (S.kills[0] < S.kills[1] ? 0 : 1) : lost[0] >= lost[1] ? 0 : 1) : left[0] <= 0 ? 0 : 1; S.cores[loser].hp = 0; S.cores[loser].alive = false; S.cores[1 - loser].hp = Math.max(1, left[1 - loser]); S.over = true; S.winner = 1 - loser; ev("core", { team: loser }); }
      else { S.cores[0].hp = left[0]; S.cores[1].hp = left[1]; } }
  };
  /** A newcomer takes a bot's hero: on the side with fewer humans. Leaving gives it back. */
  S.byId = (id) => S.heroes.find((h) => h.id === String(id)) || null;
  S.claim = (id) => { id = String(id); const had = S.byId(id); if (had) return had; const humansOn = [0, 1].map((t) => S.heroes.filter((h) => h.team === t && h.human).length); const t = humansOn[0] <= humansOn[1] ? 0 : 1;
    const h = S.heroes.find((q) => q.team === t && !q.human) || S.heroes.find((q) => !q.human); if (!h) return null; h.human = true; h.id = id; h.ext = true; return h; };
  S.release = (id) => { const h = S.byId(id); if (!h) return; h.human = false; h.ext = false; h.id = "bot" + h.i; };
  S.laneS = sOf; S.laneAt = at;
  S.summary = () => ({ over: S.over, winner: S.winner, t: Math.round(S.t), kills: S.kills.slice(), heroes: S.heroes.map((h) => ({ name: h.name, team: h.team, human: h.human, lvl: h.lvl, kills: h.kills, deaths: h.deaths, assists: h.assists, cs: h.cs, gold: Math.round(h.gold), items: h.items.slice() })), towers: [0, 1].map((t) => S.towers.filter((b) => b.team === t && b.alive).length) });
  return S;
}

/**
 * A bot hero's thinking. Lanes behind its wave, last-hits, trades with abilities when it is ahead, pushes a tower its minions are hitting,
 * keeps out of a foe tower's reach with no minions under it, goes home to heal and shop when low, groups late. difficulty sets how often it
 * thinks, how well it aims and how bold it is.
 */
function pkMobaBot(S, h, difficulty) {
  const D = difficulty || S.difficulty || "normal", think = D === "hard" ? 0.15 : D === "easy" ? 0.55 : 0.3, err = D === "hard" ? 0.3 : D === "easy" ? 2.4 : 1.1, bold = D === "hard" ? 1.0 : D === "easy" ? 0.55 : 0.8, lastHit = D !== "easy", rnd = pkMobaRng((S.heroes.indexOf(h) + 7) * 9973 + (S.seed | 0) * 131 + Math.round(S.t));
  let acc = 0, home = false;
  const base = S.founts[h.team], dirS = h.team === 0 ? 1 : -1;
  const lead = (o, spd) => { const d = Math.hypot(o.x - h.x, o.z - h.z), t = spd ? d / spd : 0.4; return [o.x + (o.vx || 0) * t * 0.9 + (rnd() - 0.5) * 2 * err, o.z + (o.vz || 0) * t * 0.9 + (rnd() - 0.5) * 2 * err]; };
  return (dt) => {
    acc -= dt; if (acc > 0 || !h.alive || S.over || h.human) { if (!h.alive) home = false; return; } acc = think; const st = S.stat(h);
    if (h.pts > 0) S.autoLearn(h);
    /* home: low, or rich and near home; shop there */
    if (h.hp < h.maxHp * (D === "easy" ? 0.22 : 0.32)) home = true;
    if (home) { h.goal = { x: base.x, z: base.z }; if (S.inBase(h)) { for (const id of PK_MOBA_BUILD[h.role] || []) if (!h.items.includes(id)) { S.buy(h, id); break; } if (h.hp >= h.maxHp * 0.95 && h.mp >= h.maxMp * 0.6) home = false; } return; }
    if (S.inBase(h)) for (const id of PK_MOBA_BUILD[h.role] || []) if (!h.items.includes(id)) { if (!S.buy(h, id)) break; }
    /* the lane: where my wave's front is (or my tower when none) */
    const L = h.lane, ln = S.lanes[L]; let front = null;
    for (const m of S.minions) if (m.alive && m.team === h.team && m.lane === L && (front === null || (m.s - front) * dirS > 0)) front = m.s;
    const myTowers = S.towers.filter((b) => b.alive && b.team === h.team && b.lane === L).map((b) => S.laneS(L, b.x, b.z));
    const safe = myTowers.length ? (h.team === 0 ? Math.max(...myTowers) : Math.min(...myTowers)) : (h.team === 0 ? 6 : ln.len - 6);
    const stand = front !== null ? front - dirS * (st.range > 4 ? 4.5 : 2.2) : safe - dirS * 3;
    const foeTower = [...S.towers.filter((b) => b.alive && b.team !== h.team), ...S.cores.filter((c) => c.alive && c.team !== h.team)].map((b) => ({ b, d: Math.hypot(b.x - h.x, b.z - h.z) })).sort((a, b) => a.d - b.d)[0];
    const tankedBy = (b) => S.minions.some((m) => m.alive && m.team === h.team && Math.hypot(m.x - b.x, m.z - b.z) < 8);
    /* a foe hero near: trade when I am ahead, else keep my distance */
    const foes = S.heroes.filter((o) => o.alive && o.team !== h.team && Math.hypot(o.x - h.x, o.z - h.z) < 12).sort((a, b) => Math.hypot(a.x - h.x, a.z - h.z) - Math.hypot(b.x - h.x, b.z - h.z));
    const allies = S.heroes.filter((o) => o.alive && o.team === h.team && Math.hypot(o.x - h.x, o.z - h.z) < 12).length;
    const underFoeTower = (x, z) => foeTower && S.open(foeTower.b) !== false && Math.hypot(foeTower.b.x - x, foeTower.b.z - z) < 9 && !tankedBy(foeTower.b);
    const f = foes[0];
    if (f) { const mine = h.hp / h.maxHp, theirs = f.hp / f.maxHp, ahead = mine * (1 + 0.1 * (h.lvl - f.lvl)) * (allies) >= theirs * (foes.length) / bold * 0.9;
      if (ahead && !underFoeTower(f.x, f.z)) {
        const B = PK_MOBA_HEROES[h.kind], dF = Math.hypot(f.x - h.x, f.z - h.z);
        const order = theirs < 0.5 || foes.length > 1 ? [3, 0, 1, 2] : [0, 1, 2, 3];
        for (const s of order) { const A = B.ab[s]; if (!S.canCast(h, s)) continue; if (A.kind === "self") { if (A.shield ? dF < 6 : A.aoe ? dF < A.aoe : true) { S.cast(h, s, f.x, f.z); break; } continue; }
          if (A.kind === "dash") { if (A.dmg && dF < A.dist + 1.5) { S.cast(h, s, f.x, f.z); break; } continue; }
          const reach = A.kind === "line" ? A.range * 0.95 : A.kind === "area" ? A.range + A.r * 0.5 : A.range; if (dF > reach) continue; if (s === 3 && A.kind === "line" && dF > 14) continue;
          const [ax, az] = lead(f, A.kind === "line" ? A.spd : A.kind === "area" ? dF / A.delay : 0); S.cast(h, s, ax, az); break; }
        if (dF <= st.range + 0.7) { S.attack(h, { k: "h", o: f }); h.goal = null; } else h.goal = { x: f.x, z: f.z };
        return; }
      /* behind: poke when it is safe; back off only when the foe is in his reach (POLISH-C: two even heroes used to back off from each other forever and the lane froze), else keep farming */
      const A = PK_MOBA_HEROES[h.kind].ab[0], dF0 = Math.hypot(f.x - h.x, f.z - h.z); if (A.kind === "line" && S.canCast(h, 0) && dF0 < A.range * 0.9 && rnd() < 0.5 * bold) { const [ax, az] = lead(f, A.spd); S.cast(h, 0, ax, az); }
      if ((dF0 < S.stat(f).range + 1.5 && S.t - f.hitHeroT < 2) || mine < 0.45) { const p = S.laneAt(L, stand - dirS * 4); h.goal = { x: p[0], z: p[1] }; return; } }
    /* minions in reach: last hit the low ones (an easy bot hits whatever is nearest) */
    let best = null, bv = 1e9; for (const m of S.minions) { if (!m.alive || m.team === h.team) continue; const d = Math.hypot(m.x - h.x, m.z - h.z); if (d > st.range + 4) continue; const v = lastHit ? (m.hp <= st.ad * 1.05 ? -1000 + m.hp : m.hp + d * 8) : d; if (v < bv) { bv = v; best = m; } }
    if (best) { const d = Math.hypot(best.x - h.x, best.z - h.z); if (!lastHit || best.hp <= st.ad * 1.05 || best.hp <= st.ad * 2.2 && S.minions.filter((m) => m.alive && m.team === h.team && Math.hypot(m.x - best.x, m.z - best.z) < 3).length === 0 || bv > 0 && h.lvl >= 4) {
        if (d <= st.range + 0.4) { S.attack(h, { k: "m", o: best }); h.goal = null; return; } if (!underFoeTower(best.x, best.z)) { h.goal = { x: best.x, z: best.z }; return; } } }
    /* a foe building my minions are hitting: hit it too */
    if (foeTower && foeTower.b.alive && S.open(foeTower.b) && tankedBy(foeTower.b) && foeTower.d < 14) { if (foeTower.d <= st.range + 1.4) { S.attack(h, { k: "b", o: foeTower.b }); h.goal = null; } else h.goal = { x: foeTower.b.x, z: foeTower.b.z }; return; }
    /* a camp on the way when the lane is empty (three lanes: the jungle), for gold and the buff */
    if (front === null && S.camps.length) { const c = S.camps.filter((q) => q.alive && Math.hypot(q.x - h.x, q.z - h.z) < 22).sort((a, b) => Math.hypot(a.x - h.x, a.z - h.z) - Math.hypot(b.x - h.x, b.z - h.z))[0];
      if (c && h.hp > h.maxHp * 0.6) { if (Math.hypot(c.x - h.x, c.z - h.z) <= st.range + 1.2) { S.attack(h, { k: "c", o: c }); h.goal = null; } else h.goal = { x: c.x, z: c.z }; return; } }
    /* late: walk with the wave toward their base (the push) */
    const p = S.laneAt(L, stand); if (underFoeTower(p[0], p[1]) && front === null) { const q = S.laneAt(L, safe - dirS * 2); h.goal = { x: q[0], z: q[1] }; } else h.goal = { x: p[0], z: p[1] };
  };
}

/** Plays a whole match headless with bots on every hero (or a mix: botsFor maps team to difficulty). For tests and "watch it play". */
function pkMobaPlay(cfg, o = {}) { const S = pkMobaSim(cfg), bots = S.heroes.map((h) => pkMobaBot(S, h, o.botsFor ? o.botsFor[h.team] : cfg.difficulty)); const dt = o.dt || 0.1, max = o.max || 1500; while (!S.over && S.t < max) { for (const b of bots) b(dt); S.step(dt); if (o.onStep) o.onStep(S); } return S; }

/** Shares a match through the session core: the host runs it and says how it stands 10 times a second; a guest sends where he walks and what
    he casts or buys, and plays back what the host says. A newcomer takes a bot's hero. Message types ride in the field t, so the match time is
    tm and no payload uses t. */
function pkMobaNet(sim, session, me) { if (!sim || !session || !session.joined) return null; const S = session, num = (v) => (Number.isFinite(+v) ? +v : 0); let acc = 0, inAcc = 0;
  const host = () => !!S.host;
  S.on("mb:in", (d, p) => { if (!host() || !p) return; const h = sim.claim(p.id); if (!h || !h.alive) return; h.x = num(d.x); h.z = num(d.z); h.face = num(d.f); });
  S.on("mb:do", (d, p) => { if (!host() || !p || !d) return; const h = sim.byId(p.id); if (!h) return; if (d.k === "cast") sim.cast(h, Math.max(0, Math.min(3, num(d.s) | 0)), num(d.x), num(d.z)); else if (d.k === "buy" && typeof d.id === "string") sim.buy(h, d.id); else if (d.k === "learn") sim.learn(h, Math.max(0, Math.min(3, num(d.s) | 0))); });
  S.on("mb:s", (d) => { if (host() || !d || !Array.isArray(d.h)) return; sim.t = num(d.tm);
    for (const row of d.h.slice(0, 6)) { const h = sim.heroes[row[0] | 0]; if (!h) continue; h.id = String(row[1]).slice(0, 40); h.human = h.id !== "bot" + h.i; const mine = h.id === String(me);
      if (!mine || !row[6]) { h.x = num(row[2]); h.z = num(row[3]); } h.hp = num(row[4]); h.mp = num(row[5]); h.alive = !!row[6]; h.lvl = row[7] | 0; h.gold = num(row[8]); h.kills = row[9] | 0; h.deaths = row[10] | 0; h.ranks = Array.isArray(row[11]) ? row[11].slice(0, 4).map((r) => r | 0) : h.ranks; h.items = Array.isArray(row[12]) ? row[12].slice(0, 6).map(String) : h.items; h.cd = Array.isArray(row[13]) ? row[13].slice(0, 4).map(num) : h.cd; h.pts = row[14] | 0; }
    if (Array.isArray(d.m)) { let k = 0; for (const m of sim.minions) m.alive = false; for (let i = 0; i + 4 < d.m.length + 1 && k < sim.minions.length; i += 5) { const m = sim.minions[k++]; m.alive = true; m.team = d.m[i] | 0; m.kind = d.m[i + 1] | 0; m.x = num(d.m[i + 2]); m.z = num(d.m[i + 3]); m.hp = num(d.m[i + 4]); } }
    if (Array.isArray(d.b)) d.b.forEach((hp, i) => { const b = sim.towers[i]; if (b) { b.hp = num(hp); b.alive = b.hp > 0; } });
    if (Array.isArray(d.c)) d.c.forEach((hp, i) => { const c = sim.cores[i]; if (c) { c.hp = num(hp); c.alive = c.hp > 0; } });
    if (Array.isArray(d.k)) sim.kills = [num(d.k[0]), num(d.k[1])]; if (d.w != null && d.w >= 0) { sim.over = true; sim.winner = d.w | 0; } });
  const snap = () => { const h = sim.heroes.map((q) => [q.i, q.id, +q.x.toFixed(2), +q.z.toFixed(2), Math.round(q.hp), Math.round(q.mp), q.alive ? 1 : 0, q.lvl, Math.round(q.gold), q.kills, q.deaths, q.ranks, q.items, q.cd.map((c) => +c.toFixed(1)), q.pts]);
    const m = []; for (const q of sim.minions) if (q.alive && m.length < 600) m.push(q.team, q.kind, +q.x.toFixed(1), +q.z.toFixed(1), Math.round(q.hp));
    return { tm: +sim.t.toFixed(2), h, m, b: sim.towers.map((b) => Math.round(b.alive ? b.hp : 0)), c: sim.cores.map((c) => Math.round(c.alive ? c.hp : 0)), k: sim.kills, w: sim.over ? sim.winner : -1 }; };
  return {
    join(id) { if (host()) sim.claim(id); }, leave(id) { if (host()) sim.release(id); },
    /** What the local player does: the host does it, a guest asks the host. */
    act(k, d = {}) { const h = sim.byId(me); if (!h) return null; if (host()) { if (k === "cast") return sim.cast(h, d.s | 0, +d.x, +d.z); if (k === "buy") return sim.buy(h, d.id); if (k === "learn") return sim.learn(h, d.s | 0); return null; } S.toHost("mb:do", { k, ...d }); return true; },
    update(dt) { acc += dt; inAcc += dt; const h = sim.byId(me);
      if (!host() && h && inAcc >= 0.1) { inAcc = 0; S.toHost("mb:in", { x: +h.x.toFixed(2), z: +h.z.toFixed(2), f: +h.face.toFixed(2) }); }
      if (host() && acc >= 0.1) { acc = 0; if (S.peers().length) S.all("mb:s", snap()); } },
    get host() { return host(); } };
}

/** Draws and plays the match in a world: the local hero is the player's own figure (team 0's first hero, or the one claimed in a shared world),
    moved by clicks (iso + click), casting Q W E R at the pointer (Ctrl + key spends a point), buying with 1 to 0, - and = in the base, Tab for
    the scoreboard. Everything else (minions instanced per team and kind, heroes, towers, cores, camps, skillshots and areas) is drawn here. */
function pkMobaWorld(o = {}) {
  const { ctl, bp, scene, phys, stage, camera } = o, M0 = bp.moba; if (!M0 || !ctl) return null;
  const T3 = typeof THREE !== "undefined" && !!scene, body = ctl.body, yAt = (x, z) => (o.H ? o.H(x, z) : 0);
  const sessOf = () => { const A = o.getApi && o.getApi(), s = A && A.session; if (s && s.core && s.core.joined) return s.core; return o.session && o.session.joined ? o.session : null; };
  let meId = "me";
  const cfgOf = () => ({ lanes: M0.lanes, bases: M0.bases, towers: M0.towers, camps: M0.camps, team: M0.team, seed: M0.seed, difficulty: M0.difficulty, humans: [meId] });
  const W = { moba: M0, sim: null, bots: [], clock: 0, net: null, aim: null, board: false, drawn: { minions: 0, draws: 0 }, meshes: [] };
  const start = () => { W.sim = pkMobaSim(cfgOf()); W.bots = W.sim.heroes.map((h) => pkMobaBot(W.sim, h, M0.difficulty)); };
  start();
  const me = () => W.sim.byId(meId) || W.sim.heroes[0];
  W.attach = (session) => { if (W.net || !session) return W.net; const h0 = W.sim.byId(meId); meId = String(session.id); if (h0) h0.id = meId; if (!session.host) W.sim.mirror = true;
    W.net = pkMobaNet(W.sim, session, meId); if (W.net && session.peers) for (const p of session.peers()) W.net.join(p.id);
    if (session.onPeers) session.onPeers((kind, p) => { if (!W.net || !p) return; if (kind === "join") W.net.join(p.id); else if (kind === "leave") W.net.leave(p.id); });
    if (session.onHost) session.onHost((isHost) => { W.sim.mirror = !isHost; }); return W.net; };
  const mat = (c, e, op) => T3 ? new THREE.MeshStandardMaterial({ color: (typeof pksKitColor === "function" ? pksKitColor(c, bp) : c), roughness: 0.7, ...(e ? { emissive: e, emissiveIntensity: 0.55 } : {}), ...(op ? { transparent: true, opacity: op, depthWrite: false } : {}) }) : null;
  const add = (m) => { scene.add(m); W.meshes.push(m); return m; };
  const TC = M0.look.teams;
  /* the lanes: packed ground ribbons, readable from above */
  if (T3) for (const L of M0.lanes) { const p = L.pts, n = p.length, pos = new Float32Array(n * 6), idx = [], w = 2.6;
    for (let i = 0; i < n; i++) { const a = p[Math.max(0, i - 1)], b = p[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], dl = Math.hypot(dx, dz) || 1, nx = -dz / dl * w, nz = dx / dl * w; const x0 = p[i][0] + nx, z0 = p[i][1] + nz, x1 = p[i][0] - nx, z1 = p[i][1] - nz; pos.set([x0, yAt(x0, z0) + 0.07, z0, x1, yAt(x1, z1) + 0.07, z1], i * 6); if (i) idx.push((i - 1) * 2, i * 2, (i - 1) * 2 + 1, i * 2, i * 2 + 1, (i - 1) * 2 + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); const m = add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: M0.look.lane, roughness: 0.95, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 }))); m.receiveShadow = true; m.name = "moba-lane"; }
  /* the bases: a round floor in the team's colour, the core crystal on it */
  W.coreMeshes = []; if (T3) M0.bases.forEach((b, t) => { const y = yAt(b.x, b.z), f = W.sim.founts[t], fl = add(new THREE.Mesh(new THREE.CylinderGeometry(PK_MOBA.fountain, PK_MOBA.fountain + 0.4, 0.3, 28), mat(TC[t], null, 0.75))); fl.position.set(f.x, yAt(f.x, f.z) + 0.15, f.z); fl.name = "moba-fountain";
    const c = add(new THREE.Mesh(new THREE.OctahedronGeometry(1.6, 0), mat(TC[t], TC[t]))); c.position.set(b.x, y + 3, b.z); c.scale.set(1, 1.7, 1); c.castShadow = true; W.coreMeshes.push(c); });
  for (const b of M0.bases) if (phys && phys.add) phys.add(b.x, yAt(b.x, b.z), b.z, 2.6, 4, 2.6);
  /* the towers: a stone column with a head in the team's colour; solid */
  W.towerMeshes = []; for (const q of M0.towers) { if (phys && phys.add) phys.add(q.x, yAt(q.x, q.z), q.z, 1.8, 5, 1.8); if (!T3) { W.towerMeshes.push(null); continue; } const g = new THREE.Group(), y = yAt(q.x, q.z);
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1.1, 4.4, 8), mat("#8c8478")); col.position.y = 2.2; col.castShadow = true; g.add(col); const head = new THREE.Mesh(new THREE.ConeGeometry(1.1, 1.4, 8), mat(TC[q.team], TC[q.team])); head.position.y = 5.1; g.add(head); g.position.set(q.x, y, q.z); add(g); W.towerMeshes.push(g); }
  /* the camps: a round beast for each, in the theme's colour */
  W.campMeshes = []; if (T3) for (const c of M0.camps) { const m = add(new THREE.Mesh(new THREE.SphereGeometry(c.kind === "gold" ? 0.9 : 1.3, 12, 10).scale(1, 0.8, 1), mat(c.kind === "red" ? "#d8603a" : c.kind === "blue" ? "#5a8fd8" : M0.look.camp))); m.position.set(c.x, yAt(c.x, c.z) + 1, c.z); m.castShadow = true; W.campMeshes.push(m); }
  /* minions: one instanced mesh per team and kind; heroes: capsules in the team's colour (the local hero is the player's own figure) */
  const inst = []; if (T3) for (let t = 0; t < 2; t++) for (let k = 0; k < 2; k++) { const im = new THREE.InstancedMesh(k === 0 ? ((typeof pksDressGeo === "function" && pksDressGeo("minion", 1.3)) || new THREE.CapsuleGeometry(0.35, 0.6, 3, 8)) : ((typeof pksDressGeo === "function" && pksDressGeo("caster", 1.25)) || new THREE.ConeGeometry(0.4, 1.1, 6)), mat(TC[t]), 160); im.count = 0; if (typeof pksDressify === "function") pksDressify(im, pksStyleOf(bp)); im.castShadow = true; im.frustumCulled = false; add(im); inst.push(im); }
  W.heroMeshes = []; if (T3) for (const h of W.sim.heroes) { const role = { mage: "mage", support: "healer", tank: "tank", marksman: "scout", assassin: "rogue", bruiser: "fighter" }[String(h.role || (h.def && h.def.role) || "")] || "fighter", g = new THREE.Mesh((typeof pksDressGeo === "function" && pksDressGeo("figure-" + role, 2.1)) || new THREE.CapsuleGeometry(0.45, 1.2, 3, 8), mat(TC[h.team])); if (typeof pksDressify === "function") pksDressify(g, pksStyleOf(bp)); g.castShadow = true; add(g); W.heroMeshes.push(g); }
  const shotInst = T3 ? add(new THREE.InstancedMesh(new THREE.SphereGeometry(0.35, 8, 6), mat("#fff2b0", "#fff2b0"), 64)) : null; if (shotInst) { shotInst.count = 0; shotInst.frustumCulled = false; }
  W.rings = []; if (T3) for (let k = 0; k < 10; k++) { const m = add(new THREE.Mesh(new THREE.RingGeometry(0.88, 1, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#ffd08a", transparent: true, opacity: 0, depthWrite: false }))); m.visible = false; m.userData.life = 0; W.rings.push(m); }
  const M4 = T3 ? new THREE.Matrix4() : null, Q = T3 ? new THREE.Quaternion() : null, V = T3 ? new THREE.Vector3() : null, SC = T3 ? new THREE.Vector3(1, 1, 1) : null, UP = T3 ? new THREE.Vector3(0, 1, 0) : null;
  /* the screen */
  const Dc = typeof document !== "undefined" && document.body ? document : null; let hud = null, end = null, board = null;
  if (Dc) { hud = Dc.createElement("div"); hud.className = "pk-moba-hud"; hud.style.cssText = "position:fixed;left:50%;bottom:12px;transform:translateX(-50%);max-width:94vw;padding:6px 12px;border-radius:10px;background:rgba(10,12,20,.66);color:#fff;font:600 13px system-ui;z-index:30;pointer-events:none;text-align:center;white-space:pre-line"; Dc.body.appendChild(hud);
    board = Dc.createElement("div"); board.className = "pk-moba-board"; board.style.cssText = "position:fixed;left:50%;top:18%;transform:translateX(-50%);display:none;padding:12px 16px;border-radius:12px;background:rgba(10,12,20,.82);color:#fff;font:500 13px system-ui;z-index:31;white-space:pre"; Dc.body.appendChild(board);
    end = Dc.createElement("div"); end.className = "pk-moba-end"; end.style.cssText = "position:fixed;left:50%;top:40%;transform:translate(-50%,-50%);display:none;padding:16px 20px;border-radius:14px;background:rgba(10,12,20,.85);color:#fff;font:500 14px system-ui;z-index:32;min-width:320px;white-space:pre-line"; Dc.body.appendChild(end); }
  const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
  W.boardText = () => { const s = W.sim; return [`${M0.name} · ${fmt(s.t)} · blue ${s.kills[0]} : ${s.kills[1]} red`, ...s.heroes.map((h) => `${h.team ? "red " : "blue"} ${h.name.padEnd(14)} lv ${String(h.lvl).padStart(2)}  ${h.kills}/${h.deaths}/${h.assists}  cs ${h.cs}${h.human ? "  (you)" : ""}`)].join("\n"); };
  W.hudText = () => { const s = W.sim, h = me(), B = PK_MOBA_HEROES[h.kind], parts = [];
    parts.push(`${h.name} · lv ${h.lvl}${h.pts ? ` (+${h.pts}: Ctrl+Q W E R)` : ""} · ${Math.round(h.hp)}/${Math.round(h.maxHp)} hp · ${Math.round(h.mp)} mana · ${Math.floor(h.gold)} gold · ${fmt(s.t)} · ${s.kills[0]} : ${s.kills[1]}`);
    if (W.target && W.target.o.alive !== false) parts.push(`target: ${W.target.k === "h" ? W.target.o.name : "minion"}${W.target.o.hp != null ? ` ${Math.round(W.target.o.hp)} hp` : ""} ([ ] or flick the right stick)`); parts.push(B.ab.map((A, k) => `${A.key} ${A.name}${h.ranks[k] ? (h.cd[k] > 0 ? ` ${Math.ceil(h.cd[k])}s` : "") : " (locked)"}`).join(" · "));
    if (!h.alive) parts.push(`down: back in ${Math.ceil(h.respawn)} s`);
    if (s.inBase(h)) parts.push("shop: " + PK_MOBA_ITEMS.map((I, k) => `${["1", "2", "3", "4", "5", "6", "7", "8", "9", "0", "-", "="][k]} ${I.name} ${I.cost}${h.items.includes(I.id) ? " ✓" : ""}`).join(" · "));
    return parts.join("\n"); };
  const drawEnd = () => { if (!end) return; const s = W.sim, won = s.winner === me().team; end.style.display = "block"; end.textContent = `${won ? "Victory" : "Defeat"} · ${fmt(s.t)}\n` + W.boardText().split("\n").slice(1).join("\n") + "\nEnter plays again"; };
  /** Where an ability aims: what was set (W.aim), else the ground under the pointer, else 6 m ahead of the hero. */
  let ptr = null; const ray = T3 ? new THREE.Raycaster() : null, P2 = T3 ? new THREE.Vector2() : null;
  const onMove = (e) => { if (!T3 || !camera || !e || !(e.target && e.target.tagName === "CANVAS")) return; const r = e.target.getBoundingClientRect(); P2.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(P2, camera); const o3 = ray.ray.origin, d3 = ray.ray.direction; if (Math.abs(d3.y) < 1e-4) return; const t = (body.y - o3.y) / d3.y; if (t > 0) ptr = { x: o3.x + d3.x * t, z: o3.z + d3.z * t }; };
  const aimAt = () => W.aim || ptr || { x: body.x + Math.sin(ctl.yaw || 0) * 6, z: body.z + Math.cos(ctl.yaw || 0) * 6 };
  W.cast = (slot, at) => { const p = at || aimAt(); if (typeof pkMotionKit === "function") pkMotionKit(ctl, "moba", slot); /* front MOTION */ if (W.net && !W.net.host) return W.net.act("cast", { s: slot, x: p.x, z: p.z }); return W.sim.cast(me(), slot, p.x, p.z); };
  W.learn = (slot) => W.net && !W.net.host ? W.net.act("learn", { s: slot }) : W.sim.learn(me(), slot);
  W.buy = (k) => { const I = PK_MOBA_ITEMS[k]; if (!I) return false; return W.net && !W.net.host ? W.net.act("buy", { id: I.id }) : W.sim.buy(me(), I.id); };
  /* FEEL-A: a chosen target. The player's blows go to it while it lives and is in reach, else to what is nearest as before. Foes within
     reach + 8 m, heroes first, then by the way they lie from the hero (so left and right step around him). */
  W.target = null; W.targets = () => { const h = me(), r = ((W.sim.stat && W.sim.stat(h).range) || 6) + 8, out = []; for (const q of W.sim.heroes) if (q.alive && q.team !== h.team && Math.hypot(q.x - h.x, q.z - h.z) <= r) out.push({ k: "h", o: q }); for (const m of W.sim.minions) if (m.alive && m.team !== h.team && Math.hypot(m.x - h.x, m.z - h.z) <= r) out.push({ k: "m", o: m });
    const ang = (f) => Math.atan2(f.o.x - h.x, f.o.z - h.z); out.sort((a, b) => (a.k === "h" ? 0 : 1) - (b.k === "h" ? 0 : 1) || ang(a) - ang(b)); return out; };
  W.nextTarget = (dir = 1) => { const L = W.targets(); if (!L.length) { W.target = null; return null; } const i = W.target ? L.findIndex((f) => f.o === W.target.o) : -1; W.target = L[(((i < 0 ? (dir > 0 ? -1 : 0) : i) + dir) % L.length + L.length) % L.length]; return W.target; };
  W.restart = () => { start(); ended = false; if (end) end.style.display = "none"; place(); };
  let ended = false; const SHOP = ["Digit1", "Digit2", "Digit3", "Digit4", "Digit5", "Digit6", "Digit7", "Digit8", "Digit9", "Digit0", "Minus", "Equal"], SLOT = { KeyQ: 0, KeyW: 1, KeyE: 2, KeyR: 3 };
  const onKey = (e) => { const c = e.code, s = W.sim;
    if (s.over) { if (c === "Enter" || c === "Space") W.restart(); return; }
    if (c === "Tab") { W.board = !W.board; if (e.preventDefault) e.preventDefault(); return; }
    if (c === "BracketRight" || c === "BracketLeft") { W.nextTarget(c === "BracketRight" ? 1 : -1); return; } /* FEEL-A: switch the target (a right-stick flick on a gamepad) */
    if (c in SLOT) { if (e.ctrlKey || e.metaKey) W.learn(SLOT[c]); else W.cast(SLOT[c]); return; }
    const k = SHOP.indexOf(c); if (k >= 0) W.buy(k); };
  if (typeof window !== "undefined" && window.addEventListener) { window.addEventListener("keydown", onKey); window.addEventListener("pointermove", onMove); }
  /* the keyboard never walks here (Q W E R are abilities): the hero goes where the player clicks (the click mode's own goal) */
  const quietKeys = () => { const f = ctl.walkMap; if (typeof f === "function" && !f.__moba) { const g = (w) => f({ x: 0, z: 0 }); g.__moba = 1; ctl.walkMap = g; } };
  const place = () => { const b = W.sim.founts[me().team], L = M0.lanes[Math.min(M0.lanes.length - 1, me().lane)], p = me().team === 0 ? L.pts[Math.min(3, L.pts.length - 1)] : L.pts[Math.max(0, L.pts.length - 4)]; const x = b.x + (p[0] - b.x) * 0.5, z = b.z + (p[1] - b.z) * 0.5; ctl.place(x, yAt(x, z) + 0.5, z, Math.atan2(p[0] - b.x, p[1] - b.z)); };
  place();
  W.step = (dt) => {
    dt = Math.min(0.05, dt || 0.016); W.clock += dt; quietKeys(); const s = W.sim;
    if (!W.net) { const ses = sessOf(); if (ses) W.attach(ses); }
    const h = me();
    /* a shared world can hand the player another hero (the host's choice): the body goes to it */
    if (W._me && W._me !== h) { const f = s.founts[h.team]; ctl.place(f.x, yAt(f.x, f.z) + 0.5, f.z, ctl.yaw || 0); } W._me = h;
    /* the player's body is the hero: where he walks, the hero is; while down he waits at the fountain */
    if (h.alive) { h.x = body.x; h.z = body.z; h.face = ctl.yaw || h.face; } else { const b = s.founts[h.team]; if (Math.hypot(body.x - b.x, body.z - b.z) > 2) ctl.place(b.x, yAt(b.x, b.z) + 0.5, b.z, ctl.yaw || 0); }
    if (h.alive && h.pts > 0 && W.clock % 5 < dt) s.autoLearn(h);
    /* the human attacks what is in reach on his own */
    if (W.target && (!W.target.o.alive || W.target.o.alive === false)) W.target = null; if (h.alive && !s.mirror) { if (!(W.target && s.attack(h, W.target))) s.attack(h); }
    if (!s.mirror) for (const b of W.bots) b(dt); const was = s.over; s.step(dt); if (W.net) W.net.update(dt);
    if (s.over && !was && !ended) { ended = true; drawEnd(); }
    if (hud) hud.textContent = W.hudText(); if (board) { board.style.display = W.board ? "block" : "none"; if (W.board) board.textContent = W.boardText(); }
    let n = 0; for (const m of s.minions) n += m.alive ? 1 : 0; W.drawn.minions = n; if (!T3) return;
    const cnt = [0, 0, 0, 0]; for (const m of s.minions) { if (!m.alive) continue; const k = m.team * 2 + m.kind, im = inst[k]; V.set(m.x, yAt(m.x, m.z) + 0.65, m.z); Q.setFromAxisAngle(UP, m.team === 0 ? 0 : Math.PI); let r = null; if (typeof pkCrowdGait === "function") { const cg = W._cg || (W._cg = new WeakMap()); r = cg.get(m); if (!r) cg.set(m, (r = { seed: cg.n = (cg.n || 0) + 1 })); pkCrowdGait(r, m.x, m.z, dt, 1, V, Q); } /* FEEL-A2: each minion steps */ SC.setScalar(1); M4.compose(V, Q, SC); const ki = cnt[k]++; im.setMatrixAt(ki, M4); if (r && typeof pkCrowdLegs === "function") pkCrowdLegs(im, ki, r); /* NEXT-A: and its legs */ }
    for (let k = 0; k < 4; k++) { inst[k].count = cnt[k]; inst[k].instanceMatrix.needsUpdate = true; }
    s.heroes.forEach((q, i) => { const g = W.heroMeshes[i]; if (!g) return; const local = q === h; g.visible = q.alive && !local; g.position.set(q.x, yAt(q.x, q.z) + 1.05, q.z); if (typeof pkActorSync === "function") pkActorSync(g, "moba", q); });
    s.towers.forEach((b, i) => { const g = W.towerMeshes[i]; if (g) g.visible = b.alive; }); s.cores.forEach((c, i) => { const g = W.coreMeshes[i]; if (g) { g.visible = c.alive; g.rotation.y += dt * 0.7; } });
    s.camps.forEach((c, i) => { const g = W.campMeshes[i]; if (g) g.visible = c.alive; });
    let k = 0; for (const sh of s.shots) { if (!sh.alive || k >= 64) continue; V.set(sh.x, yAt(sh.x, sh.z) + 1.1, sh.z); Q.identity(); SC.setScalar(Math.max(0.6, sh.w * 0.6)); M4.compose(V, Q, SC); shotInst.setMatrixAt(k++, M4); } shotInst.count = k; shotInst.instanceMatrix.needsUpdate = true;
    let ri = 0; for (const e of s.events) { if (e.t < s.t - dt - 1e-6) continue; if (e.k === "burst" || (e.k === "cast" && e.kind === "area")) { const m = W.rings[ri++ % W.rings.length]; m.visible = true; m.userData.life = e.k === "burst" ? 0.35 : 0.6; m.position.set(e.x, yAt(e.x, e.z) + 0.15, e.z); m.scale.setScalar(e.r); m.material.color.set(e.k === "burst" ? "#ff9a5a" : "#ffe08a"); } }
    for (const m of W.rings) if (m.visible) { m.userData.life -= dt; m.material.opacity = Math.max(0, m.userData.life * 1.6); if (m.userData.life <= 0) m.visible = false; }
    W.drawn.draws = 4 + 1 + W.heroMeshes.length + M0.towers.length + 2 + M0.camps.length; /* minions do not add draw calls */
  };
  if (stage && stage.loop) stage.loop((dt) => W.step(dt));
  W.remove = () => { if (hud) hud.remove(); if (end) end.remove(); if (board) board.remove(); if (typeof window !== "undefined" && window.removeEventListener) { window.removeEventListener("keydown", onKey); window.removeEventListener("pointermove", onMove); } };
  return W;
}
