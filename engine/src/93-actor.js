/* ---------- character brains: how soldiers, snipers, brutes, beasts and squadmates fight ----------
   Pure rules with no drawing (tested in tests/actor.test.ts): perception, a shared alarm, attack tokens so the player is never shot by
   everyone at once, cover that really hides, peeking out to shoot, flanking, strafing in the open, falling back when hurt, and allies
   who follow the player and fight beside them. The game draws each actor with kit.character and asks this what each one does.
   The world: x across, z forward, obstacles are circles { x, z, r } that block sight and movement (rocks, pillars, crates, walls). */
const ACTOR_ROLES = {
  grunt: { hp: 60, walk: 1.5, run: 4.8, range: 24, sight: 32, fov: 150, dmg: 6, rate: 0.16, burst: 4, rest: 2.2, acc: 0.5, cover: true, flank: 0.3, keep: 14 },
  sniper: { hp: 45, walk: 1.4, run: 4.4, range: 55, sight: 58, fov: 100, dmg: 30, rate: 0, burst: 1, rest: 2.6, acc: 0.82, cover: true, flank: 0, keep: 30, aim: 1.4 },
  heavy: { hp: 170, walk: 1.3, run: 2.2, range: 20, sight: 30, fov: 150, dmg: 4, rate: 0.09, burst: 14, rest: 1.6, acc: 0.3, cover: false, flank: 0, keep: 9, free: true },
  melee: { hp: 75, walk: 1.6, run: 6.2, range: 1.9, sight: 28, fov: 170, dmg: 14, rate: 0, burst: 1, rest: 0.9, acc: 0.9, cover: false, flank: 1, keep: 0, free: true },
  ally: { hp: 140, walk: 1.6, run: 5.4, range: 26, sight: 34, fov: 200, dmg: 7, rate: 0.15, burst: 4, rest: 0.9, acc: 0.55, cover: true, flank: 0, keep: 12 },
};
function actorSystem(o = {}) {
  const obs = (o.obstacles || []).map((b) => ({ x: b.x, z: b.z, r: b.r || 1 })), bounds = o.bounds || { minX: -1e9, maxX: 1e9, minZ: -1e9, maxZ: 1e9 };
  let seed = (o.seed ?? 7) >>> 0; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const actors = [], events = [], sys = { actors, events, obstacles: obs, time: 0 };
  /* cover spots: a ring round every obstacle, a little out from its edge */
  const covers = []; for (const b of obs) { const n = Math.max(6, Math.round(b.r * 5)); for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; covers.push({ x: b.x + Math.cos(a) * (b.r + 0.75), z: b.z + Math.sin(a) * (b.r + 0.75), b, a, by: null }); } }
  /** True when nothing stands between the two points (an obstacle hides what is behind it). */
  const los = (ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1e-9; for (const b of obs) { const t = Math.max(0, Math.min(1, ((b.x - ax) * dx + (b.z - az) * dz) / L2)), px = ax + dx * t - b.x, pz = az + dz * t - b.z; if (px * px + pz * pz < (b.r * 0.92) ** 2 && t > 0.02 && t < 0.98) return false; } return o.los ? o.los(ax, az, bx, bz) : true; };
  sys.los = los;
  sys.add = (d = {}) => { const R = { ...ACTOR_ROLES[d.role] || ACTOR_ROLES.grunt, ...(d.stats || {}) }; const a = { id: d.id || "a" + actors.length, role: ACTOR_ROLES[d.role] ? d.role : "grunt", team: d.team || (d.role === "ally" ? "player" : "enemy"), R,
    x: d.x || 0, z: d.z || 0, home: { x: d.x || 0, z: d.z || 0 }, yaw: d.yaw || 0, aimYaw: d.yaw || 0, vx: 0, vz: 0, hp: d.hp ?? R.hp, maxHp: d.hp ?? R.hp, state: "idle", target: null, seen: null, alert: 0,
    goal: null, think: rnd() * 0.5, cover: null, peek: false, crouch: false, back: false, moving: 0, burstLeft: R.burst, cd: rnd() * 0.6, aimT: 0, shots: 0, flankSide: rnd() < 0.5 ? -1 : 1, flanking: false, strafe: rnd() < 0.5 ? -1 : 1, strafeT: 0, dead: false, token: false };
    actors.push(a); return a; };
  const foesOf = (a, all) => all.filter((e) => e.team !== a.team && !e.dead && e.hp > 0);
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const sees = (a, e) => { const d = dist(a, e); if (d > a.R.sight) return false; if (d > 4) { const ang = Math.atan2(e.x - a.x, e.z - a.z), df = Math.abs(((ang - a.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI); if (df > (a.R.fov * Math.PI) / 360 && !a.alert) return false; } return los(a.x, a.z, e.x, e.z); };
  /** a spot hidden from the threat with an open spot beside it to shoot from */
  const coverFrom = (a, t, minD, maxD, farther) => { let best = null, bs = Infinity; for (const c of covers) { if (c.by && c.by !== a) continue; const dt2 = Math.hypot(c.x - t.x, c.z - t.z); if (dt2 < minD || dt2 > maxD) continue; const bx = c.x - c.b.x, bz = c.z - c.b.z, tx = t.x - c.b.x, tz = t.z - c.b.z; if ((bx * tx + bz * tz) / (Math.hypot(bx, bz) * Math.hypot(tx, tz) || 1) > -0.72 || los(c.x, c.z, t.x, t.z)) continue; /* its own obstacle stands between it and the threat */
      const side = Math.atan2(c.z - c.b.z, c.x - c.b.x) + Math.PI / 2, step = c.b.r + 0.55, pk = [1, -1].map((s) => ({ x: c.x + Math.cos(side) * s * step, z: c.z + Math.sin(side) * s * step })).find((p) => los(p.x, p.z, t.x, t.z)); if (!pk) continue;
      const score = Math.hypot(c.x - a.x, c.z - a.z) + (farther ? -dt2 * 0.6 : Math.abs(dt2 - a.R.keep) * 0.35); if (score < bs) { bs = score; best = { c, peek: pk }; } } return best; };
  const free = (x, z) => obs.every((b) => (x - b.x) ** 2 + (z - b.z) ** 2 > (b.r + 0.45) ** 2);
  /** one step of every brain; ctx.player = { id, x, z, team, hp, moving } (the player, if any). Returns this step's events. */
  sys.step = (dt, ctx = {}) => { events.length = 0; sys.time += dt; const P = ctx.player ? { id: "player", team: "player", dead: false, ...ctx.player } : null, all = [...actors.filter((a) => !a.dead), ...(P ? [P] : [])];
    /* attack tokens: at most two shooters at any one target, the nearest with a clear line; brutes, beasts and allies need none */
    /* tokens are held for a few seconds, so the shooters do not change from one moment to the next */
    const byTarget = new Map(); for (const a of actors) { if (a.token && (a.dead || !a.target || sys.time > a.tokenUntil)) a.token = false; if (a.dead || !a.target || a.R.free || a.team === "player") continue; const k = a.target.id || "player"; if (!byTarget.has(k)) byTarget.set(k, { t: a.target, list: [] }); byTarget.get(k).list.push(a); }
    for (const { t, list } of byTarget.values()) { let held = list.filter((a) => a.token).length; for (const a of list.filter((x) => !x.token).sort((p, q) => dist(p, t) - dist(q, t))) { if (held >= (o.tokens ?? 2)) break; a.token = true; a.tokenAt = sys.time; a.tokenUntil = sys.time + 3 + rnd() * 2; held++; /* a new shooter takes a moment to line up */ } }
    for (const a of actors) { if (a.dead) continue; const R = a.R; a.think -= dt; a.cd -= dt; a.strafeT -= dt;
      /* perception: the nearest foe in view; out of view, the last place one was seen */
      const vis = foesOf(a, all).filter((e) => sees(a, e)).sort((p, q) => dist(a, p) - dist(a, q)); const t = vis[0] || null;
      if (t) { if (!a.alert) events.push({ t: "spot", id: a.id, at: t.id || "player" }); a.target = t; a.seen = { x: t.x, z: t.z, t: sys.time }; a.alert = 1; }
      else if (a.target && (a.target.dead || a.target.hp <= 0)) { a.target = null; }
      /* the alarm spreads: a squad shares what any one of them sees */
      if (t && a.team !== "player") for (const b of actors) if (!b.dead && b.team === a.team && b !== a && !b.alert && dist(a, b) < 22) { b.alert = 1; b.seen = { ...a.seen }; b.target = t; events.push({ t: "callout", id: a.id, to: b.id }); }
      if (a.alert && !t && a.seen && sys.time - a.seen.t > 14) { a.alert = 0; a.target = null; }
      const threat = t || (a.seen && a.alert ? a.seen : null), hurt = a.hp < a.maxHp * 0.35;
      /* deciding where to be, a few times a second */
      if (a.think <= 0) { a.think = 0.45 + rnd() * 0.35; a.peek = false;
        if (a.cover && (a.cover.c.by !== a || (threat && los(a.cover.c.x, a.cover.c.z, threat.x, threat.z)))) { if (a.cover.c.by === a) a.cover.c.by = null; a.cover = null; } /* cover that no longer hides is left */
        if (a.role === "ally" && P) { const near = threat && dist(P, threat) < 30; if (!near) { const bx = P.x - Math.sin(P.yaw || 0) * 3.2 + Math.cos(P.yaw || 0) * 2.4 * a.flankSide, bz = P.z - Math.cos(P.yaw || 0) * 3.2 - Math.sin(P.yaw || 0) * 2.4 * a.flankSide; a.goal = { x: bx, z: bz }; a.state = "follow"; if (a.cover) { a.cover.c.by = null; a.cover = null; } }
          else { a.state = "fight"; if (!a.cover || dist(a.cover.c, P) > 11) { if (a.cover) a.cover.c.by = null; const cv = coverFrom(a, threat, 6, R.range, false); a.cover = cv && dist(cv.c, P) < 12 ? cv : null; if (a.cover) a.cover.c.by = a; } a.goal = a.cover ? (t && a.cd < 0.4 ? a.cover.peek : a.cover.c) : { x: P.x + a.flankSide * 3, z: P.z - 2 }; a.peek = !!(a.cover && a.goal === a.cover.peek); } }
        else if (!threat) { a.state = "patrol"; if (!a.goal || dist(a, a.goal) < 0.8) { const g = { x: a.home.x + (rnd() - 0.5) * 10, z: a.home.z + (rnd() - 0.5) * 10 }; a.goal = free(g.x, g.z) ? g : a.home; } }
        else if (a.role === "melee") { a.state = "charge"; const d = dist(a, threat); if (d > 7 && R.flank) { const ang = Math.atan2(a.x - threat.x, a.z - threat.z) + a.flankSide * 0.9; a.goal = { x: threat.x + Math.sin(ang) * Math.min(d - 2, 9), z: threat.z + Math.cos(ang) * Math.min(d - 2, 9) }; } else a.goal = { x: threat.x, z: threat.z }; }
        else if (a.role === "heavy") { a.state = "advance"; const d = dist(a, threat); a.goal = d > R.keep ? { x: threat.x + (a.x - threat.x) / d * R.keep, z: threat.z + (a.z - threat.z) / d * R.keep } : { x: a.x, z: a.z }; }
        else { /* grunts and snipers: cover, peek, flank, strafe, fall back */
          if (hurt && !a.fellBack) { a.fellBack = true; if (a.cover) a.cover.c.by = null; a.cover = coverFrom(a, threat, dist(a, threat) + 4, R.range + 12, true); if (a.cover) { a.cover.c.by = a; a.state = "fallback"; events.push({ t: "fallback", id: a.id }); } }
          const flankers = actors.filter((b) => b.flanking && !b.dead && b.team === a.team).length; /* one flanker at a time: the rest hold and cover them */
          if (!a.flanking && !a.flanked && R.flank && flankers === 0 && rnd() < R.flank && dist(a, threat) > 10) { const ang = Math.atan2(a.x - threat.x, a.z - threat.z) + a.flankSide * 1.25, r = Math.max(8, R.keep * 0.8); let gx = threat.x + Math.sin(ang) * r, gz = threat.z + Math.cos(ang) * r; gx = Math.min(bounds.maxX, Math.max(bounds.minX, gx)); gz = Math.min(bounds.maxZ, Math.max(bounds.minZ, gz)); a.flankGoal = { x: gx, z: gz }; a.flankUntil = sys.time + 9; a.flanking = true; a.flanked = true; if (a.cover) { a.cover.c.by = null; a.cover = null; } events.push({ t: "flank", id: a.id }); }
          if (a.flanking) { a.goal = a.flankGoal; a.state = "flank"; if (dist(a, a.goal) < 2.5 || sys.time > a.flankUntil) a.flanking = false; }
          else { if (!a.cover && R.cover) { const cv = coverFrom(a, threat, Math.max(5, R.keep * 0.5), R.range, false); if (cv) { a.cover = cv; cv.c.by = a; } }
            if (a.cover) { a.state = "cover"; const shoot = threat && (a.token || a.role === "sniper") && a.cd < 0.5; a.goal = shoot ? a.cover.peek : a.cover.c; a.peek = shoot; }
            else { a.state = "strafe"; if (a.strafeT <= 0) { a.strafe = -a.strafe; a.strafeT = 1.2 + rnd() * 1.6; } const d = dist(a, threat) || 1, ux = (a.x - threat.x) / d, uz = (a.z - threat.z) / d, keep = (d - R.keep) * -0.6; a.goal = { x: a.x + uz * a.strafe * 3 + ux * keep, z: a.z - ux * a.strafe * 3 + uz * keep }; } } } }
      /* moving: toward the goal, round obstacles, apart from each other, inside the bounds */
      let mx = 0, mz = 0, speed = 0; if (a.goal) { const dx = a.goal.x - a.x, dz = a.goal.z - a.z, d = Math.hypot(dx, dz); if (d > 0.35) { const run = a.alert && (d > 1.2 || a.state === "charge" || a.state === "flank" || a.state === "fallback"); /* in a fight every move is a dash: out of cover, back into it, to the next rock */ speed = Math.min(run ? R.run : R.walk, d * 2.5); mx = dx / d; mz = dz / d; } }
      for (const b of obs) { const dx = a.x - b.x, dz = a.z - b.z, d = Math.hypot(dx, dz), reach = b.r + 1.4; if (d < reach && d > 1e-4 && speed > 0) { const push = (reach - d) / reach; if (mx * -dx + mz * -dz > 0) { const sx = -dz / d, sz = dx / d, sgn = sx * mx + sz * mz >= 0 ? 1 : -1; mx += sx * sgn * push * 2.2; mz += sz * sgn * push * 2.2; } mx += (dx / d) * push * 0.8; mz += (dz / d) * push * 0.8; } }
      for (const b of all) { if (b === a) continue; const dx = a.x - b.x, dz = a.z - b.z, d = Math.hypot(dx, dz); if (d < 1.1 && d > 1e-4) { mx += (dx / d) * (1.1 - d) * 2; mz += (dz / d) * (1.1 - d) * 2; } }
      const ml = Math.hypot(mx, mz); if (ml > 1e-4) { mx /= ml; mz /= ml; }
      a.vx += (mx * speed - a.vx) * Math.min(1, dt * 8); a.vz += (mz * speed - a.vz) * Math.min(1, dt * 8);
      let nx = a.x + a.vx * dt, nz = a.z + a.vz * dt; for (const b of obs) { const dx = nx - b.x, dz = nz - b.z, d = Math.hypot(dx, dz), m = b.r + 0.4; if (d < m) { nx = b.x + (dx / (d || 1)) * m; nz = b.z + (dz / (d || 1)) * m; } }
      a.x = Math.min(bounds.maxX, Math.max(bounds.minX, nx)); a.z = Math.min(bounds.maxZ, Math.max(bounds.minZ, nz)); a.moving = Math.hypot(a.vx, a.vz);
      /* facing: the body turns where it goes, the gun stays on the target; walking away from it, the body faces it and steps back */
      const moveYaw = Math.atan2(a.vx, a.vz); a.aimYaw = t ? Math.atan2(t.x - a.x, t.z - a.z) : a.moving > 0.3 ? moveYaw : a.aimYaw;
      const diff = Math.abs(((moveYaw - a.aimYaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI); a.back = !!t && a.moving > 0.3 && diff > 1.95;
      const wantYaw = a.moving > 0.3 && !a.back && !(t && a.role !== "melee" && diff > 1.0) ? moveYaw : a.aimYaw; a.yaw += ((((wantYaw - a.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI)) * Math.min(1, dt * 9);
      a.crouch = a.state === "cover" && !a.peek && a.cover && dist(a, a.cover.c) < 0.8;
      /* attacking */
      if (t && !t.dead) { const d = dist(a, t); const may = a.role === "melee" ? d <= R.range : d <= R.range && ((a.token && sys.time - a.tokenAt > 0.6) || R.free || a.team === "player" || a.role === "sniper") && !a.crouch;
        if (a.role === "sniper" && may) { a.aimT += dt; if (a.aimT < R.aim) { if (a.aimT - dt <= 0) events.push({ t: "aim", id: a.id, at: t.id || "player" }); } } else if (a.role === "sniper") a.aimT = Math.max(0, a.aimT - dt * 2);
        if (may && a.cd <= 0 && (a.role !== "sniper" || a.aimT >= R.aim)) { const covered = t.cover && t.crouch, moving = (t.moving || 0) > 1.5;
          const chance = a.role === "melee" ? R.acc : R.acc * (1 - Math.min(0.6, (d / R.range) * 0.5)) * (moving ? 0.7 : 1) * (covered ? 0.25 : 1), hit = rnd() < chance;
          events.push({ t: a.role === "melee" ? "strike" : "shot", id: a.id, at: t.id || "player", hit, dmg: hit ? R.dmg : 0, x: a.x, z: a.z, tx: t.x, tz: t.z }); a.shots++;
          if (hit && t !== P) { t.hp -= R.dmg; if (t.hp <= 0 && !t.dead) { t.dead = true; events.push({ t: "death", id: t.id, by: a.id }); if (t.cover) t.cover.c.by = null; } }
          a.burstLeft--; if (a.burstLeft <= 0) { a.burstLeft = R.burst; a.cd = R.rest * (0.8 + rnd() * 0.5); a.aimT = 0; } else a.cd = R.rate; } }
      if (a.cd > 0 && !a.peek && a.cover && a.state === "cover" && a.burstLeft === R.burst) a.think = Math.min(a.think, 0.15);
    }
    return events; };
  /** damage from outside (the player's shots, a blast); returns true if it killed */
  sys.hurt = (a, n, from) => { if (a.dead) return false; a.hp -= n; a.alert = 1; if (from) a.seen = { x: from.x, z: from.z, t: sys.time }; if (a.hp <= 0) { a.dead = true; if (a.cover) a.cover.c.by = null; events.push({ t: "death", id: a.id, by: (from && from.id) || "player" }); return true; } events.push({ t: "hurt", id: a.id, n }); return false; };
  /** the noise of a shot: everyone within reach turns toward it */
  sys.noise = (x, z, r = 25, from) => { for (const a of actors) if (!a.dead && Math.hypot(a.x - x, a.z - z) < r && (!from || a.team !== from.team)) { a.alert = 1; a.seen = { x, z, t: sys.time }; } };
  return sys;
}
