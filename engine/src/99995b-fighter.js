
/* ---------- the anime arena fighter (front K3, kit 3) ----------
   Two fighters in a bounded arena: light strings with a launcher and air juggles, a heavy smash, dash and air dash, a double jump, free
   flight (rise and dive), the Afterstep (a blink to the foe's back), wall runs, a perfect dodge with slow motion, parry, an energy meter
   filled by hits and by a charge stance, energy shots, a beam and the beam clash won by mashing, the Overdrive (a timed power state with an
   aura) and an ultimate with a cut-in. A rival AI uses the same moves with telegraphs; a match runs rounds with a timer.
   Original content only: names (Afterstep, Overdrive, Skybreak), moves, timings and sounds are Promis's own.
   The cores (pkFighter, pkMatch, pkRival, pkArenaProps) are plain functions with no three.js, so a test loads this file with 99995a-anime.js
   and runs whole matches; pkArenaWorld (99995c) draws them. */

const PKF_G = 26, PKF_R = 0.55; /* gravity, body radius */
/* startup, active, recovery (s), damage, reach (m), kind, launch vy, knock (m/s), energy gained by the hitter */
const PKF_MOVES = {
  L1: { s: 0.08, a: 0.06, r: 0.14, dmg: 34, reach: 1.9, kind: "light", knock: 1.5, lunge: 2.2 },
  L2: { s: 0.08, a: 0.06, r: 0.14, dmg: 36, reach: 1.9, kind: "light", knock: 1.5, lunge: 2.2 },
  L3: { s: 0.08, a: 0.06, r: 0.16, dmg: 40, reach: 1.9, kind: "light", knock: 1.6, lunge: 2.4 },
  L4: { s: 0.09, a: 0.07, r: 0.18, dmg: 46, reach: 2.0, kind: "light", knock: 1.8, lunge: 2.6 },
  launch: { s: 0.12, a: 0.08, r: 0.24, dmg: 70, reach: 2.0, kind: "launch", up: 9.5, knock: 1, lunge: 2 },
  heavy: { s: 0.22, a: 0.09, r: 0.36, dmg: 95, reach: 2.2, kind: "heavy", knock: 11, lunge: 3 },
  air: { s: 0.06, a: 0.07, r: 0.12, dmg: 30, reach: 2.3, kind: "light", up: 3.4, knock: 0.6, lunge: 0, aerial: true },
};
const PKF_COST = { shot: 20, beam: 100, blink: 25, transform: 150, ult: 300 };

function pkFighter(o = {}) {
  const f = { id: o.id || "f", name: o.name || "", x: o.x ?? 0, y: 0, z: o.z ?? 0, vx: 0, vy: 0, vz: 0, face: o.face ?? 0, hp: o.hp ?? 1000, maxHp: o.hp ?? 1000,
    energy: o.energy ?? 0, maxEnergy: 300, grounded: true, jumps: 0, airDash: true, flying: false, act: null, at: 0, hitDone: false, stun: 0, air: false,
    invuln: 0, parryWin: 0, dodgeWin: 0, dodgeT: 0, overdrive: 0, wall: null, wallT: 0, combo: 0, comboT: 0, juggle: 0, charging: false, tell: 0, tellMove: null,
    queue: [], dead: false, pose: "idle", stats: { hits: 0, launches: 0, airHits: 0, parries: 0, perfect: 0, shots: 0, beams: 0, clashes: 0, ults: 0, blinks: 0, wallRuns: 0 } };
  f.cmd = (c) => { if (f.queue.length < 6) f.queue.push(typeof c === "string" ? { c } : c); return f; };
  f.busy = () => !!f.act || f.stun > 0 || f.dead;
  f.mult = () => (f.overdrive > 0 ? 1.3 : 1);
  return f;
}

/** Things in the arena that break: rocks and pillars take damage and fall into debris; heavy hits on the floor leave craters. */
function pkArenaProps(list = []) {
  const P = { list: list.map((p) => ({ ...p, hpLeft: p.hp ?? 200, broken: false, debris: 0 })), craters: [], events: [] };
  P.hit = (id, dmg) => { const p = P.list.find((q) => q.id === id); if (!p || p.broken) return null; p.hpLeft -= dmg; if (p.hpLeft <= 0) { p.broken = true; p.debris = 6 + Math.round(p.r * 4); P.events.push({ kind: "break", id: p.id, debris: p.debris }); } return p; };
  P.near = (x, z, r) => P.list.filter((p) => !p.broken && Math.hypot(p.x - x, p.z - z) < p.r + r);
  P.crater = (x, z, r) => { if (P.craters.length < 40) P.craters.push({ x, z, r }); P.events.push({ kind: "crater", x, z, r }); };
  P.wallNear = (x, z, d = 1.4) => P.list.find((p) => !p.broken && p.kind === "wall" && Math.hypot(p.x - x, p.z - z) < p.r + d) || null;
  return P;
}

/** A rival that uses the same moves. Difficulty sets its reaction time, how often it parries and dodges, how hard it mashes a clash and
    how bold it is. Before a heavy smash, a beam or an ultimate it telegraphs for tellTime seconds (f.tell, shown as a glow). */
const PKR_LEVELS = {
  dummy: { react: 9, parry: 0, dodge: 0, mash: 0, bold: 0 },
  easy: { react: 0.5, parry: 0.05, dodge: 0.05, mash: 5, bold: 0.45 },
  normal: { react: 0.3, parry: 0.16, dodge: 0.13, mash: 7.5, bold: 0.65 },
  average: { react: 0.3, parry: 0.15, dodge: 0.12, mash: 8, bold: 0.6 },
  hard: { react: 0.17, parry: 0.32, dodge: 0.28, mash: 10, bold: 0.8 },
};
function pkRival(me, foe, level = "normal", seed = 1, o = {}) {
  const L = PKR_LEVELS[level] || PKR_LEVELS.normal, tellTime = o.tellTime ?? 0.35; let a = seed >>> 0 || 1;
  const R = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const ai = { level, wait: L.react * (0.5 + R()), mashAcc: 0, defended: null };
  const tell = (move) => { me.tell = tellTime; me.tellMove = move; };
  ai.step = (dt, m) => {
    if (me.dead || foe.dead) return;
    /* a clash: mash at the level's rate */
    if (m.clash) { ai.mashAcc += L.mash * dt * (0.8 + R() * 0.4); while (ai.mashAcc >= 1) { ai.mashAcc -= 1; m.mash(me); } return; }
    if (me.tell > 0) return;
    if (me.tellMove) { me.cmd(me.tellMove); me.tellMove = null; return; }
    /* defend against a swing that is about to land: parry or dodge, by chance, once per swing */
    if (foe.act && foe.swing !== ai.defended && PKF_MOVES[foe.act] && foe.at < PKF_MOVES[foe.act].s && Math.hypot(foe.x - me.x, foe.z - me.z) < 3 && !me.busy()) {
      ai.defended = foe.swing; const r = R(); if (r < L.parry) { me.cmd("parry"); return; } if (r < L.parry + L.dodge) { me.cmd("dodge"); return; } }
    ai.wait -= dt; if (ai.wait > 0 || me.busy() || me.queue.length) return; ai.wait = L.react * (0.6 + R() * 0.8);
    const d = Math.hypot(foe.x - me.x, foe.z - me.z), r = R();
    if (me.energy >= PKF_COST.ult && d < 12 && r < 0.5 * L.bold) { tell("ult"); return; }
    if (me.energy >= PKF_COST.transform && me.overdrive <= 0 && me.hp < me.maxHp * 0.55 && r < 0.3) { me.cmd("transform"); return; }
    if (foe.act === "beam" && me.energy >= PKF_COST.beam && d < 30 && r < 0.6) { me.cmd("beam"); return; }
    if (d > 7) {
      if (me.energy >= PKF_COST.beam && r < 0.18 * L.bold) { tell("beam"); return; }
      if (me.energy >= PKF_COST.shot && r < 0.35) { me.cmd("shot"); return; }
      if (me.energy < 90 && r < 0.45) { me.cmd({ c: "charge", dur: 0.6 + R() * 0.6 }); return; }
      if (me.energy >= PKF_COST.blink && r < 0.62) { me.cmd("blink"); return; }
      me.cmd("dash"); return;
    }
    if (d > 2.2) { me.cmd(r < 0.8 ? "dash" : "jump"); return; }
    /* close: a string, sometimes into the launcher and air hits, sometimes a telegraphed smash */
    if (r < 0.14 * L.bold) { tell("heavy"); return; }
    const n = 2 + Math.floor(R() * 3); for (let i = 0; i < n; i++) me.cmd("L"); if (R() < 0.55 * L.bold) { me.cmd("H"); if (R() < 0.6) { me.cmd("jump"); me.cmd("L"); me.cmd("L"); } }
  };
  return ai;
}

/** A 1v1 match: rounds (best of rounds), a round timer, hit resolution, energy, shots, beams and clashes, ultimates, props that break.
    step(dt) runs the world by dt, holding it still for hit-stop and slowing it for a perfect dodge (as told by impact, from 99995a). */
function pkMatch(o = {}) {
  const A = o.a || pkFighter({ id: "a", z: -10, face: 0 }), B = o.b || pkFighter({ id: "b", z: 10, face: Math.PI }), arenaR = o.r ?? 34, imp = typeof pkImpact === "function" ? pkImpact({ hitstop: o.hitstop ?? 0.07 }) : null;
  const props = pkArenaProps(o.props || []), M = { a: A, b: B, r: arenaR, props, round: 1, rounds: o.rounds ?? 3, wins: { a: 0, b: 0 }, t: 0, roundTime: o.roundTime ?? 99, over: false, winner: null,
    freeze: 0, slow: 1, slowFor: 0, shots: [], clash: null, ult: null, ultBy: null, ending: 0, events: [], starts: { a: { x: A.x, z: A.z }, b: { x: B.x, z: B.z } }, maxFreeze: 0 };
  const foeOf = (f) => (f === A ? B : A), ev = (e) => { if (M.events.length < 4000) M.events.push({ t: M.t, ...e }); };
  const startMove = (f, name) => { f.act = name; f.at = 0; f.hitDone = false; f.pose = name; f.swing = (f.swing || 0) + 1; };
  const face = (f, g) => { f.face = Math.atan2(g.x - f.x, g.z - f.z); };
  const hit = (att, vic, mv, name, opt = {}) => {
    if (vic.dead) return false;
    if (vic.invuln > 0) { if (vic.dodgeT > 0 && vic.dodgeT <= 0.15 && !opt.unblockable) { vic.stats.perfect++; vic.invuln = Math.max(vic.invuln, 0.5); M.slow = 0.35; M.slowFor = 1.2; ev({ kind: "perfect", by: vic.id }); } return false; }
    if (vic.parryWin > 0 && !opt.unblockable && mv.kind !== "beam") { vic.stats.parries++; vic.parryWin = 0; att.stun = Math.max(att.stun, 0.6); att.act = null; ev({ kind: "parry", by: vic.id }); if (imp) M.freeze = Math.max(M.freeze, (typeof pkStopGate === "function" ? pkStopGate : (x) => x)(imp.hit("parry").stop)); return false; }
    const scale = Math.pow(0.9, Math.max(0, vic.juggle - 1)), dmg = Math.round(mv.dmg * att.mult() * scale * (opt.scale ?? 1));
    vic.hp = Math.max(0, vic.hp - dmg); vic.charging = false; vic.act = null; vic.tell = 0; vic.tellMove = null; vic.queue.length = 0;
    vic.stun = mv.kind === "light" ? 0.36 : mv.kind === "launch" ? 0.9 : mv.kind === "beam" ? 0.5 : 0.7;
    const ux = Math.sin(att.face), uz = Math.cos(att.face); vic.vx = ux * (mv.knock ?? 1); vic.vz = uz * (mv.knock ?? 1);
    if (mv.up) { vic.vy = Math.max(vic.vy, mv.up); vic.grounded = false; vic.air = true; }
    if (!vic.grounded) { vic.air = true; vic.juggle++; if (!mv.up) vic.vy = Math.max(vic.vy, 2.2); }
    att.energy = Math.min(att.maxEnergy, att.energy + 8); vic.energy = Math.min(vic.maxEnergy, vic.energy + 4);
    att.stats.hits++; if (mv.kind === "launch") att.stats.launches++; if (mv.aerial) att.stats.airHits++;
    att.combo = att.comboT > 0 ? att.combo + 1 : 1; att.comboT = 1.0;
    if (imp && !opt.tick) { const h = imp.hit(name === "ult" ? "ult" : mv.kind === "beam" ? "heavy" : mv.kind, mv.kind === "heavy" ? 1.5 : 1); const st = (typeof pkStopGate === "function" ? pkStopGate : (x) => x)(h.stop); M.freeze = Math.max(M.freeze, st); M.maxFreeze = Math.max(M.maxFreeze, st); ev({ kind: "hit", by: att.id, move: name, dmg, stop: h.stop, frames: h.frames, word: h.word, combo: att.combo }); }
    if (mv.kind === "heavy" || name === "ult") props.crater(vic.x, vic.z, name === "ult" ? 5 : 2.5);
    if (vic.hp <= 0) { vic.dead = true; vic.pose = "down"; }
    return true;
  };
  const doCmd = (f, c) => {
    const g = foeOf(f), d = Math.hypot(g.x - f.x, g.z - f.z), cost = PKF_COST[c.c];
    if (cost && f.energy < cost) return true; /* not enough energy: dropped */
    switch (c.c) {
      case "L": { if (f.act && !(PKF_MOVES[f.act] && f.at >= PKF_MOVES[f.act].s + PKF_MOVES[f.act].a)) return false; if (!f.grounded && !f.flying) { startMove(f, "air"); return true; } const n = f.comboT > 0 && f.act !== "heavy" ? Math.min(4, (f._str || 0) + 1) : 1; f._str = n; startMove(f, "L" + n); return true; }
      case "H": { if (f.act && !(PKF_MOVES[f.act] && f.at >= PKF_MOVES[f.act].s + PKF_MOVES[f.act].a)) return false; startMove(f, f.comboT > 0 && (f._str || 0) >= 1 ? "launch" : "heavy"); f._str = 0; return true; }
      case "heavy": startMove(f, "heavy"); f._str = 0; return true;
      case "dash": case "back": { if (!f.grounded && !f.flying) { if (!f.airDash) return true; f.airDash = false; } const s = c.c === "back" ? -1 : 1, ux = (g.x - f.x) / Math.max(0.01, d), uz = (g.z - f.z) / Math.max(0.01, d), sp = s < 0 ? 22 : Math.min(22, Math.max(4, (d - 1.4) / 0.18)); f.vx = ux * sp * s; f.vz = uz * sp * s; /* a dash in stops short of the foe, it does not fly past */ if (!f.grounded) { const dy = (g.y + 0.6) - f.y; f.vy = Math.max(-6, Math.min(8, dy * 4)); } f.act = "dash"; f.at = 0; f.pose = "dash";
        const w = props.wallNear(f.x, f.z); if (w) { f.wall = w.id; f.wallT = 1.2; f.stats.wallRuns++; f.pose = "wallrun"; } return true; }
      case "jump": if (f.flying) { f.vy = 8; return true; } if (f.grounded || f.jumps < 2) { f.vy = 11; f.grounded = false; f.jumps++; f.pose = "jump"; } return true;
      case "fly": f.flying = !f.flying; if (f.flying) { f.grounded = false; f.vy = 4; f.pose = "fly"; } return true;
      case "rise": if (f.flying) f.vy = 8; return true;
      case "dive": if (f.flying) f.vy = -12; return true;
      case "blink": { f.energy -= cost; const bx = g.x - Math.sin(g.face) * 2, bz = g.z - Math.cos(g.face) * 2; f.x = bx; f.z = bz; f.y = g.y; f.invuln = Math.max(f.invuln, 0.25); face(f, g); f.stats.blinks++; ev({ kind: "blink", by: f.id }); return true; }
      case "shot": { f.energy -= cost; face(f, g); const ux = Math.sin(f.face), uz = Math.cos(f.face); M.shots.push({ owner: f, x: f.x + ux, y: f.y + 1.1, z: f.z + uz, vx: ux * 30, vz: uz * 30, vy: ((g.y + 1) - (f.y + 1.1)) / Math.max(0.1, d / 30), life: 1.6 }); f.stats.shots++; f.act = "shot"; f.at = 0; return true; }
      case "beam": f.energy -= cost; face(f, g); f.act = "beam"; f.at = 0; f.hitDone = false; f.stats.beams++; f.pose = "beam"; ev({ kind: "beam", by: f.id }); return true;
      case "charge": f.charging = true; f.chargeT = c.dur ?? 0.8; f.act = "charge"; f.at = 0; f.pose = "charge"; return true;
      case "transform": f.energy -= cost; f.overdrive = 10; ev({ kind: "overdrive", by: f.id }); return true;
      case "ult": { if (M.ult) return true; f.energy -= cost; face(f, g); M.ult = typeof pkUltimate === "function" ? pkUltimate({ dmg: 320 }) : { t: 0, total: 3.4, hitAt: 2.2, hit: false, done: false, step(dt) { this.t += dt; if (this.t >= this.hitAt) this.hit = true; if (this.t >= this.total) this.done = true; return this; } }; M.ultBy = f; f.stats.ults++; f.invuln = 4; ev({ kind: "ult", by: f.id }); return true; }
      case "parry": f.parryWin = 0.12; return true;
      case "dodge": { f.invuln = Math.max(f.invuln, 0.3); f.dodgeT = 0.0001; const sx = Math.cos(f.face) * 6, sz = -Math.sin(f.face) * 6; f.vx = sx; f.vz = sz; return true; }
      case "walk": { const ux = (g.x - f.x) / Math.max(0.01, d), uz = (g.z - f.z) / Math.max(0.01, d); f.vx = ux * 7; f.vz = uz * 7; return true; }
    }
    return true;
  };
  M.mash = (f) => { if (!M.clash) return; M.clash.push += (f === A ? 1 : -1) * 0.09; f.stats.clashes++; };
  const resetRound = () => { for (const [f, s] of [[A, M.starts.a], [B, M.starts.b]]) { Object.assign(f, { x: s.x, z: s.z, y: 0, vx: 0, vy: 0, vz: 0, hp: f.maxHp, dead: false, act: null, stun: 0, air: false, juggle: 0, invuln: 0, overdrive: 0, flying: false, grounded: true, jumps: 0, charging: false, tell: 0, tellMove: null, pose: "idle" }); f.queue.length = 0; face(f, foeOf(f)); } M.shots.length = 0; M.clash = null; M.ult = null; M.t = 0; };
  const stepFighter = (f, dt) => {
    const g = foeOf(f);
    f.invuln = Math.max(0, f.invuln - dt); f.parryWin = Math.max(0, f.parryWin - dt); if (f.dodgeT > 0) f.dodgeT += dt; if (f.dodgeT > 0.4) f.dodgeT = 0; f.tell = Math.max(0, f.tell - dt);
    f.comboT = Math.max(0, f.comboT - dt); if (f.comboT === 0) { f.combo = 0; f._str = 0; } if (f.overdrive > 0) f.overdrive = Math.max(0, f.overdrive - dt);
    if (f.dead) { f.vx *= 0.9; f.vz *= 0.9; }
    if (f.stun > 0) { f.stun = Math.max(0, f.stun - dt); if (f.stun > 0 && f.air) f.stun = Math.max(f.stun, 0.05); }
    else if (!f.dead) {
      /* the queue: one command when free (a string or launcher may cancel the end of a swing) */
      if (f.queue.length) { const c = f.queue[0]; if (!f.act || f.act === "dash" || ["L", "H"].includes(c.c)) { if (doCmd(f, c) !== false) f.queue.shift(); } }
      if (f.act && PKF_MOVES[f.act]) {
        const mv = PKF_MOVES[f.act]; f.at += dt; if (f.at < mv.s + mv.a && g) face(f, g);
        if (mv.aerial && f.at < mv.s + 0.02) { const dx = g.x - f.x, dz = g.z - f.z, d = Math.max(0.01, Math.hypot(dx, dz)), k = (d - 1.2) / d; f.vx = Math.max(-14, Math.min(14, dx * k * 6)); f.vz = Math.max(-14, Math.min(14, dz * k * 6)); f.vy = Math.max(-6, Math.min(8, (g.y - f.y) * 5)); } /* an air swing closes on the juggled foe */
        if (f.at < mv.s + 0.02 && mv.lunge && Math.hypot(g.x - f.x, g.z - f.z) > 1.3) { f.vx = Math.sin(f.face) * mv.lunge * 2.5; f.vz = Math.cos(f.face) * mv.lunge * 2.5; }
        if (!f.hitDone && f.at >= mv.s && f.at <= mv.s + mv.a) {
          const dx = g.x - f.x, dz = g.z - f.z, dy = (g.y - f.y), d = Math.hypot(dx, dz), dot = (dx * Math.sin(f.face) + dz * Math.cos(f.face)) / Math.max(0.01, d);
          if (d <= mv.reach + PKF_R && Math.abs(dy) < 1.8 && dot > 0.3) { f.hitDone = true; hit(f, g, mv, f.act); }
          else for (const p of props.near(f.x + Math.sin(f.face) * mv.reach * 0.7, f.z + Math.cos(f.face) * mv.reach * 0.7, 0.8)) { f.hitDone = true; props.hit(p.id, mv.dmg * f.mult()); }
        }
        if (f.at >= mv.s + mv.a + mv.r) f.act = null;
      } else if (f.act === "dash") { f.at += dt; if (f.at > 0.18) { f.act = null; f.vx *= 0.3; f.vz *= 0.3; } }
      else if (f.act === "shot") { f.at += dt; if (f.at > 0.2) f.act = null; }
      else if (f.act === "charge") { f.at += dt; f.energy = Math.min(f.maxEnergy, f.energy + 60 * dt); if (f.at >= (f.chargeT || 0.8)) { f.act = null; f.charging = false; } }
      else if (f.act === "beam") {
        f.at += dt; if (g) face(f, g);
        const gb = g.act === "beam" && g.at > 0.25;
        if (f.at > 0.3 && gb && !M.clash && Math.hypot(g.x - f.x, g.z - f.z) < 40) { M.clash = { push: 0, t: 0 }; ev({ kind: "clash" }); }
        if (f.at > 0.3 && !M.clash && g.act !== "beam") { const dx = g.x - f.x, dz = g.z - f.z, d = Math.hypot(dx, dz), dot = (dx * Math.sin(f.face) + dz * Math.cos(f.face)) / Math.max(0.01, d), lat = Math.sqrt(Math.max(0, d * d - (dot * d) ** 2));
          if (d < 40 && dot > 0 && lat < 1.3) { if (!f.hitDone) { f.hitDone = true; hit(f, g, { dmg: 40, kind: "beam", knock: 4 }, "beam"); } else hit(f, g, { dmg: 220 * dt, kind: "beam", knock: 2 }, "beam", { tick: true }); } }
        if (f.at > 1.9 && !M.clash) f.act = null;
      }
    }
    /* body */
    if (f.wallT > 0) { f.wallT -= dt; f.vy = Math.max(f.vy, 2); if (!props.wallNear(f.x, f.z, 2)) f.wallT = 0; }
    if (!f.flying && !f.grounded && f.wallT <= 0) f.vy -= PKF_G * dt * (f.air && f.stun > 0 ? 0.55 : 1); /* a juggled body hangs a little: air combos land */
    if (f.flying) { f.vy *= Math.pow(0.15, dt); }
    f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt;
    if (f.y <= 0) { f.y = 0; if (!f.grounded && f.air && f.vy < -14) props.crater(f.x, f.z, 1.5); f.vy = 0; if (!f.flying) { f.grounded = true; f.jumps = 0; f.airDash = true; f.air = false; f.juggle = 0; } } else if (!f.flying) f.grounded = false;
    if (f.flying && f.y > 30) { f.y = 30; f.vy = Math.min(0, f.vy); }
    if (f.grounded && f.act !== "dash") { f.vx *= Math.pow(0.002, dt); f.vz *= Math.pow(0.002, dt); }
    /* the soft rim: past the floor's edge the body is pushed back, never out of the arena */
    const rr = Math.hypot(f.x, f.z); if (rr > arenaR) { const k = (rr - arenaR) / rr; f.x -= f.x * k * 0.5; f.z -= f.z * k * 0.5; f.vx *= 0.5; f.vz *= 0.5; }
    for (const p of props.near(f.x, f.z, PKF_R)) { if (f.y > p.h) continue; const dx = f.x - p.x, dz = f.z - p.z, d = Math.max(0.01, Math.hypot(dx, dz)), push = p.r + PKF_R - d; f.x += (dx / d) * push; f.z += (dz / d) * push; if (f.air && f.stun > 0 && Math.hypot(f.vx, f.vz) > 6) props.hit(p.id, 60); }
    if (!f.act && !f.stun && !f.dead && f.grounded && g && f.act !== "dash") face(f, g);
    if (!f.act && f.stun <= 0 && !f.dead) f.pose = f.flying ? "fly" : f.grounded ? (Math.hypot(f.vx, f.vz) > 1 ? "run" : "idle") : "air";
  };
  M.step = (dt) => {
    if (M.over) return M;
    if (M.freeze > 0) { M.freeze = Math.max(0, M.freeze - dt); return M; }
    if (M.slowFor > 0) { M.slowFor = Math.max(0, M.slowFor - dt); dt *= M.slow; }
    if (M.ending > 0) { M.ending -= dt; if (M.ending <= 0) { if (M.wins.a > M.rounds / 2 || M.wins.b > M.rounds / 2 || M.round >= M.rounds) { M.over = true; M.winner = M.wins.a > M.wins.b ? A : M.wins.b > M.wins.a ? B : (A.hp >= B.hp ? A : B); ev({ kind: "match", winner: M.winner.id }); } else { M.round++; resetRound(); ev({ kind: "round", n: M.round }); } } return M; }
    M.t += dt;
    if (M.ult) { M.ult.step(dt); const v = foeOf(M.ultBy); if (M.ult.hit && !M.ult._landed) { M.ult._landed = true; hit(M.ultBy, v, { dmg: M.ult.dmg ?? 320, kind: "heavy", knock: 12 }, "ult", { unblockable: true }); } if (M.ult.done) { M.ultBy.invuln = 0.2; M.ult = null; M.ultBy = null; } return M; }
    if (M.clash) { M.clash.t += dt; const c = M.clash; if (c.t > 2) c.push += Math.sign(c.push || (A.energy - B.energy) || 1) * 0.35 * (c.t - 2) * dt;
      if (Math.abs(c.push) >= 1 || c.t >= 5) { const win = (c.push || 0) >= 0 ? A : B, lose = foeOf(win); M.clash = null; win.act = null; lose.act = null; ev({ kind: "clashEnd", winner: win.id, t: c.t }); M.lastClash = { winner: win.id, t: c.t }; hit(win, lose, { dmg: 180, kind: "heavy", knock: 14 }, "beam", { unblockable: true }); } return M; }
    if (o.ai) for (const ai of o.ai) ai.step(dt, M);
    stepFighter(A, dt); stepFighter(B, dt);
    /* LF2: two bodies never share a place: while they overlap in height they are pushed apart sideways, so one never stands on the other's head (live: the hero stood on the rival) */
    { const dx = B.x - A.x, dz = B.z - A.z, d = Math.hypot(dx, dz), need = PKF_R * 2 + 0.3; if (d < need && Math.abs(A.y - B.y) < 1.9 && !A.dead && !B.dead) { const ux = d > 0.001 ? dx / d : Math.sin(A.face), uz = d > 0.001 ? dz / d : Math.cos(A.face), push = (need - d) / 2; A.x -= ux * push; A.z -= uz * push; B.x += ux * push; B.z += uz * push; if (A.y > B.y + 0.6 && A.vy < 0) { A.vx -= ux * 2; A.vz -= uz * 2; } if (B.y > A.y + 0.6 && B.vy < 0) { B.vx += ux * 2; B.vz += uz * 2; } } }
    for (let i = M.shots.length - 1; i >= 0; i--) { const s = M.shots[i], v = foeOf(s.owner); s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; s.life -= dt;
      if (Math.hypot(v.x - s.x, v.z - s.z) < 0.9 && Math.abs(v.y + 1 - s.y) < 1.4) { hit(s.owner, v, { dmg: 40, kind: "light", knock: 3 }, "shot"); M.shots.splice(i, 1); continue; }
      const p = props.near(s.x, s.z, 0.3)[0]; if (p && s.y < p.h) { props.hit(p.id, 40); M.shots.splice(i, 1); continue; } if (s.life <= 0) M.shots.splice(i, 1); }
    const ko = A.dead || B.dead, timeUp = M.t >= M.roundTime;
    if (ko || timeUp) { const w = A.dead && !B.dead ? B : B.dead && !A.dead ? A : A.hp / A.maxHp >= B.hp / B.maxHp ? A : B; M.wins[w === A ? "a" : "b"]++; w.pose = "victory"; M.ending = 2; ev({ kind: "roundEnd", winner: w.id, ko, round: M.round }); }
    return M;
  };
  M.input = (f, c) => f.cmd(c);
  return M;
}
