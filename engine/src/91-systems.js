/* ---------- game systems: whole kinds of game as tested rules ----------
   Pure rules with no drawing in them, so the same rules run in any look and are tested on their own (tests/game-systems.test.ts).
   A game draws its fighters, creatures and stages however it likes and asks these for what happens.
   fighterSystem: a platform fighter (damage percent that builds knockback, stocks, ledges, blast zones, one-way platforms).
   creatureSystem: a creature collector (species and types, a party, catching, turn-based battles, levels). */

/* ---- platform fighter ----
   The stage is a side view: x across, y up. Fighters fall, run, jump twice, attack and are launched. The more damage a fighter has taken
   (its percent) the farther it flies; flying past a blast zone costs a stock. A fighter falling past a ledge can grab it. */
function fighterSystem(o = {}) {
  const G = o.gravity ?? 52, stage = { platforms: (o.platforms || [{ x: 0, y: 0, w: 24, solid: true }]).map((p) => ({ x: p.x, y: p.y, w: p.w, solid: p.solid !== false })), blast: { l: -40, r: 40, t: 30, b: -18, ...(o.blast || {}) }, spawn: o.spawn || [{ x: -6, y: 6 }, { x: 6, y: 6 }, { x: -2, y: 8 }, { x: 2, y: 8 }] };
  const MOVES = { jab: { damage: 3, base: 2.2, growth: 0.06, angle: 30, reach: 1.4, startup: 0.05, active: 0.08, lag: 0.12 }, smash: { damage: 14, base: 6, growth: 0.18, angle: 40, reach: 1.8, startup: 0.22, active: 0.1, lag: 0.35 }, up: { damage: 8, base: 5, growth: 0.12, angle: 85, reach: 1.6, startup: 0.1, active: 0.12, lag: 0.25 }, ...(o.moves || {}) };
  const fighters = [], events = [], sys = { stage, fighters, events, time: 0, over: false, winner: null };
  const groundAt = (f) => { let best = null; for (const p of stage.platforms) { const half = p.w / 2; if (f.x >= p.x - half && f.x <= p.x + half && f.y >= p.y - 0.05 && (!best || p.y > best.y)) best = p; } return best; };
  sys.add = (d = {}) => { const s = stage.spawn[fighters.length % stage.spawn.length]; const f = { id: d.id || "f" + fighters.length, name: d.name || "Fighter", x: s.x, y: s.y, vx: 0, vy: 0, percent: 0, stocks: d.stocks ?? 3, facing: 1, onGround: false, jumps: 2, weight: d.weight ?? 1, speed: d.speed ?? 9, jump: d.jump ?? 16, cpu: !!d.cpu, attack: null, hitstun: 0, ledge: null, out: false, respawn: 0, invuln: 1.5, moves: { ...MOVES, ...(d.moves || {}) } }; fighters.push(f); return f; };
  const launch = (target, mv, dir) => { target.percent += mv.damage; const kb = (mv.base + target.percent * mv.growth * (mv.damage / 6)) * (1.4 / (0.6 + target.weight * 0.8)), a = (mv.angle * Math.PI) / 180;
    target.vx = Math.cos(a) * kb * dir * 2.2; target.vy = Math.sin(a) * kb * 2.2; target.hitstun = Math.min(1.6, 0.12 + kb * 0.035); target.onGround = false; target.ledge = null; target.attack = null; events.push({ t: "hit", by: mv.by, to: target.id, damage: mv.damage, percent: target.percent, knockback: kb }); };
  /** input per fighter: { x: -1..1, jump (pressed), attack: "jab" | "smash" | "up" | null, drop (pressed: through a thin platform) } */
  sys.step = (dt, inputs = {}) => { if (sys.over) return sys; sys.time += dt; events.length = 0;
    for (const f of fighters) {
      if (f.out) { f.respawn -= dt; if (f.respawn <= 0 && f.stocks > 0) { const s = stage.spawn[fighters.indexOf(f) % stage.spawn.length]; Object.assign(f, { out: false, x: s.x, y: s.y + 4, vx: 0, vy: 0, percent: 0, invuln: 2, jumps: 2 }); events.push({ t: "respawn", id: f.id }); } continue; }
      const inp = f.cpu ? cpuInput(f) : inputs[f.id] || {}; f.invuln = Math.max(0, f.invuln - dt);
      if (f.hitstun > 0) { f.hitstun -= dt; }
      else if (f.ledge) { if (inp.jump) { f.vy = f.jump; f.y += 0.6; f.ledge = null; f.jumps = 1; } else if (inp.x && Math.sign(inp.x) === -f.ledge.side) { f.y = f.ledge.y; f.x = f.ledge.x - f.ledge.side * 0.6; f.ledge = null; f.onGround = true; } else { f.vx = f.vy = 0; } }
      else { const want = (inp.x || 0) * f.speed; f.vx += (want - f.vx) * Math.min(1, dt * (f.onGround ? 14 : 5)); if (inp.x) f.facing = Math.sign(inp.x);
        if (inp.jump && f.jumps > 0) { f.vy = f.jump * (f.onGround ? 1 : 0.9); f.jumps--; f.onGround = false; events.push({ t: "jump", id: f.id }); }
        if (inp.attack && !f.attack && f.moves[inp.attack]) f.attack = { name: inp.attack, t: 0, hit: new Set() }; }
      if (f.attack) { const mv = f.moves[f.attack.name]; f.attack.t += dt;
        if (f.attack.t >= mv.startup && f.attack.t <= mv.startup + mv.active) for (const o2 of fighters) { if (o2 === f || o2.out || o2.invuln > 0 || f.attack.hit.has(o2)) continue; const dx = o2.x - f.x, dy = o2.y - f.y; const inFront = f.attack.name === "up" ? Math.abs(dx) < mv.reach && dy > -0.4 && dy < mv.reach + 0.6 : dx * f.facing > -0.3 && Math.abs(dx) < mv.reach && Math.abs(dy) < 1.2;
          if (inFront) { f.attack.hit.add(o2); launch(o2, { ...mv, by: f.id }, f.facing); } }
        if (f.attack.t > mv.startup + mv.active + mv.lag) f.attack = null; }
      if (!f.ledge) { const was = f.y; f.vy -= G * dt; if (f.hitstun > 0) { f.vx *= Math.pow(0.5, dt); } f.x += f.vx * dt; f.y += f.vy * dt; f.onGround = false;
        if (f.vy <= 0) for (const p of stage.platforms) { const half = p.w / 2; if (f.x >= p.x - half && f.x <= p.x + half && was >= p.y - 0.02 && f.y <= p.y && !(inp.drop && !p.solid)) { f.y = p.y; f.vy = 0; f.onGround = true; f.jumps = 2; if (f.hitstun > 0 && Math.abs(f.vx) > 12) f.vx *= 0.4; } }
        if (!f.onGround && f.vy < 0 && f.hitstun <= 0) for (const p of stage.platforms) { if (!p.solid) continue; for (const side of [-1, 1]) { const ex = p.x + side * p.w / 2; if (Math.abs(f.x - ex) < 0.9 && f.y < p.y && f.y > p.y - 1.6 && (f.x - ex) * side > -0.2) { f.ledge = { x: ex, y: p.y, side }; f.x = ex + side * 0.3; f.y = p.y - 1.1; f.vx = f.vy = 0; f.jumps = 1; events.push({ t: "ledge", id: f.id }); } } } }
      const B = stage.blast; if (f.x < B.l || f.x > B.r || f.y > B.t || f.y < B.b) { f.stocks--; f.out = true; f.respawn = 1.6; f.attack = null; f.ledge = null; events.push({ t: "ko", id: f.id, stocks: f.stocks }); }
    }
    const alive = fighters.filter((f) => f.stocks > 0); if (fighters.length > 1 && alive.length <= 1) { sys.over = true; sys.winner = alive[0] ? alive[0].id : null; events.push({ t: "game", winner: sys.winner }); }
    return sys; };
  /* a simple opponent: goes for the nearest fighter, attacks in reach, recovers toward the stage when off it */
  const cpuInput = (f) => { const foes = fighters.filter((o2) => o2 !== f && !o2.out); const stg = stage.platforms.find((p) => p.solid) || stage.platforms[0]; const inp = { x: 0, jump: false, attack: null };
    const off = !groundAt(f) && (f.x < stg.x - stg.w / 2 || f.x > stg.x + stg.w / 2); if (off) { inp.x = Math.sign(stg.x - f.x); if (f.vy < 0 && f.jumps > 0 && f.y < stg.y + 1) inp.jump = true; return inp; }
    const t = foes.sort((a, b) => Math.abs(a.x - f.x) - Math.abs(b.x - f.x))[0]; if (!t) return inp; const dx = t.x - f.x;
    if (Math.abs(dx) > 1.3) inp.x = Math.sign(dx); else { f.facing = Math.sign(dx) || f.facing; inp.attack = t.y > f.y + 1 ? "up" : t.percent > 70 && Math.random() < 0.3 ? "smash" : "jab"; }
    if (t.y > f.y + 2.5 && f.onGround && Math.random() < 0.05) inp.jump = true; return inp; };
  /** where a side camera should look so every fighter on the stage is in view: { x, y, dist } */
  sys.frame = (min = 12) => { const on = fighters.filter((f) => !f.out); if (!on.length) return { x: 0, y: 4, dist: min * 1.6 }; let l = Infinity, r = -Infinity, b = Infinity, t = -Infinity; for (const f of on) { l = Math.min(l, f.x); r = Math.max(r, f.x); b = Math.min(b, f.y); t = Math.max(t, f.y); } return { x: (l + r) / 2, y: (b + t) / 2 + 2, dist: Math.max(min, (r - l) * 0.9 + 6, (t - b) * 1.6 + 6) }; };
  return sys;
}

/* ---- creature collector ----
   Species have a type, base stats and moves. A party of up to six. Wild creatures are weakened and then caught; the lower their health
   the likelier. Battles are turn by turn: the faster creature moves first, damage follows level, attack, defence, the move's power and
   how its type fares against the target's. Winning gives experience and levels raise stats. */
function creatureSystem(o = {}) {
  const TYPES = o.types || { flame: { strong: ["leaf", "frost"], weak: ["tide", "stone"] }, tide: { strong: ["flame", "stone"], weak: ["leaf", "spark"] }, leaf: { strong: ["tide", "stone"], weak: ["flame", "frost"] }, spark: { strong: ["tide"], weak: ["stone"] }, stone: { strong: ["flame", "spark"], weak: ["tide", "leaf"] }, frost: { strong: ["leaf"], weak: ["flame"] }, plain: { strong: [], weak: [] } };
  const species = {}; for (const [id, s] of Object.entries(o.species || {})) species[id] = { id, name: s.name || id, type: TYPES[s.type] ? s.type : "plain", hp: s.hp ?? 40, atk: s.atk ?? 10, def: s.def ?? 10, spd: s.spd ?? 10, moves: (s.moves || [{ name: "Tackle", type: "plain", power: 40 }]).slice(0, 4), catchRate: s.catchRate ?? 0.45 };
  let seed = (o.seed ?? 12345) >>> 0; const rnd = o.random || (() => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296));
  const statAt = (base, lv) => Math.floor(base * (1 + lv / 20)) + lv;
  const make = (id, level = 5) => { const s = species[id]; if (!s) throw new Error(`No species "${id}"`); const c = { species: id, name: s.name, type: s.type, level, xp: 0, moves: s.moves.map((m) => ({ ...m })) }; stats(c); c.hp = c.maxHp; return c; };
  const stats = (c) => { const s = species[c.species]; c.maxHp = statAt(s.hp, c.level) + 10; c.atk = statAt(s.atk, c.level); c.def = statAt(s.def, c.level); c.spd = statAt(s.spd, c.level); return c; };
  const mult = (mt, tt) => (TYPES[mt] && TYPES[mt].strong.includes(tt) ? 2 : TYPES[mt] && TYPES[mt].weak.includes(tt) ? 0.5 : 1);
  const damage = (a, b, mv) => { const m = mult(mv.type, b.type) * (mv.type === a.type ? 1.5 : 1), roll = 0.85 + rnd() * 0.15; return { amount: Math.max(1, Math.floor(((2 * a.level / 5 + 2) * mv.power * (a.atk / Math.max(1, b.def)) / 50 + 2) * m * roll)), effect: m >= 2 ? "strong" : m < 1 ? "weak" : "normal" }; };
  const party = []; const sys = { TYPES, species, party, make, damage, mult, random: rnd };
  sys.add = (c) => { if (party.length >= 6) return false; party.push(c); return true; };
  /** the chance to catch: low health, a good ball and an easy species all help */
  sys.catchChance = (wild, ball = 1) => Math.min(0.98, species[wild.species].catchRate * ball * (1 - (wild.hp / wild.maxHp) * 0.7));
  sys.tryCatch = (wild, ball = 1) => { const ok = rnd() < sys.catchChance(wild, ball); if (ok) sys.add(wild); return ok; };
  sys.gainXp = (c, n) => { c.xp += n; const ups = []; while (c.xp >= c.level * c.level * 4) { c.xp -= c.level * c.level * 4; c.level++; const hpGain = c.maxHp; stats(c); c.hp = Math.min(c.maxHp, c.hp + (c.maxHp - hpGain)); ups.push(c.level); } return ups; };
  /** one battle between the party's first fit creature and a foe; act(moveIndex | "catch" | "run") plays one turn and returns its log */
  sys.battle = (foe, opt = {}) => { const b = { foe, over: false, result: null, log: [], wild: opt.wild !== false, get mine() { return party.find((c) => c.hp > 0) || null; } };
    const hit = (a, d, mv) => { const r = damage(a, d, mv); d.hp = Math.max(0, d.hp - r.amount); b.log.push({ t: "move", who: a.name, move: mv.name, to: d.name, amount: r.amount, effect: r.effect }); if (d.hp === 0) b.log.push({ t: "faint", who: d.name }); };
    b.act = (choice) => { if (b.over) return b.log; b.log = []; const me = b.mine; if (!me) { b.over = true; b.result = "lost"; return b.log; }
      if (choice === "run") { if (b.wild && rnd() < 0.7) { b.over = true; b.result = "ran"; b.log.push({ t: "ran" }); return b.log; } b.log.push({ t: "nope" }); }
      else if (choice === "catch") { if (!b.wild) { b.log.push({ t: "nope" }); } else if (sys.tryCatch(foe, opt.ball || 1)) { b.over = true; b.result = "caught"; b.log.push({ t: "caught", who: foe.name }); return b.log; } else b.log.push({ t: "escaped", who: foe.name }); }
      const fm = foe.moves[(rnd() * foe.moves.length) | 0], mm = typeof choice === "number" ? me.moves[choice] : null;
      const order = mm ? (me.spd >= foe.spd ? [[me, foe, mm], [foe, me, fm]] : [[foe, me, fm], [me, foe, mm]]) : [[foe, me, fm]];
      for (const [a, d, mv] of order) { if (a.hp <= 0 || d.hp <= 0) continue; hit(a, d, mv); }
      if (foe.hp <= 0) { b.over = true; b.result = "won"; const ups = sys.gainXp(me, foe.level * 12); b.log.push({ t: "xp", who: me.name, amount: foe.level * 12, levels: ups }); }
      else if (!b.mine) { b.over = true; b.result = "lost"; }
      return b.log; };
    return b; };
  return sys;
}
