/* Front K12: kit 12, co-op horror, in the engine. Original content only.
   The building is planned by src/lib/kits/horror.ts (bp.horror): cells on one or two floors, a corridor, rooms, stairs or a lift, locked
   doors and keys, hiding spots, lamps, relics, a quota and a timer, and the threats.
   pkHorrorSim  the play, headless: players (1 to 4) who sneak, run (loud), pick up keys and relics (a heavy relic moves at walking pace only
                with two carriers, dragged slowly by one), drop (loud), deposit at the exit, hide, get downed and revived; a stalker that
                patrols, hears (running, dropping, talking near it), goes to the last sound, sees in a cone, chases and loses a player who
                hides; a crawler (faster, uses the vents, sees less) or a mimic (lures with a relic's hum) when the plan has one; scripted
                light flicker with a reason when a threat is near (the renderer never flickers a lamp on its own); sound cues and a heartbeat.
   pkHorrorBot  a scripted player for the feel checks.
   pkHorrorNet  the play shared through the world's session (99999f-session.js): the host runs it, guests send moves and acts.
   pkHorrorWorld the building drawn and played in a world, stood off the open land: the outside keeps its day; the dark fog is set only while
                the hero is inside. */

const PK_HZ = { walk: 1.4, run: 5.0, drag: 1.1, carry2: 1.9, pickT: 1.2, reviveT: 3, battery: 240, hear: { run: 14, drop: 18, talk: 10, walk: 2.5, drag: 7 },
  threat: { stalker: { walk: 2.2, chase: 4.0, sight: 12, cone: 0.7, hear: 1.6 }, crawler: { walk: 3.0, chase: 4.8, sight: 8, cone: 1.2, hear: 1.3 }, mimic: { walk: 1.8, chase: 3.6, sight: 10, cone: 0.9, hear: 1.0 } },
  catchR: 1.2, flickerR: 10 };

function pkHzRng(seed) { let s = (seed >>> 0) || 1; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function pkHorrorSim(cfg = {}) {
  const H = cfg.horror || cfg, rnd = pkHzRng(cfg.seed || H.seed || 1), cells = H.cells || [], C = H.cell || 8, FH = H.floorH || 4.5;
  const edges = (H.edges || []).map((e) => ({ a: e.a, b: e.b, vent: !!e.vent, door: e.door ? { locked: !!e.door.locked, key: e.door.key || null } : null }));
  const adj = cells.map(() => []); edges.forEach((e, i) => { adj[e.a].push(i); adj[e.b].push(i); });
  const S = { horror: H, t: 0, left: H.timer || 900, quota: H.quota || 100, collected: 0, over: false, won: false, keys: new Set(), events: [], sounds: [], flicker: [], pings: [], emotes: [],
    edges, cells, mirror: !!cfg.mirror, maxStill: 0 };
  S.items = (H.items || []).map((q, k) => ({ k, id: q.id, name: q.name, value: q.value, weight: q.weight || 1, key: q.key || null, x: q.x, y: (cells[q.cell] || { y: 0 }).y, z: q.z, cell: q.cell, taken: false, home: false, holders: [] }));
  const ids = cfg.players && cfg.players.length ? cfg.players.slice(0, 4) : ["p0"];
  const e0 = cells[H.entry || 0] || { x: 0, y: 0, z: 0 };
  S.players = ids.map((id, i) => ({ i, id: String(id), x: e0.x + (i % 2 ? 1 : -1) * 0.8, y: e0.y, z: e0.z + (i > 1 ? 1 : -1) * 0.8, f: 0, hidden: null, carry: null, downed: false, battery: PK_HZ.battery, light: true, run: false, goal: null, revive: 0, pick: 0, face: 0, still: 0 }));
  S.threats = (H.threats || []).map((th, i) => { const c = cells[th.cell] || e0; const P = PK_HZ.threat[th.kind] || PK_HZ.threat.stalker; return { i, kind: th.kind, name: th.name, x: c.x, y: c.y, z: c.z, face: 0, state: "patrol", target: null, path: [], idle: 0, still: 0, seen: -99, cool: 0, P, lureT: 0, stepT: 0 }; });

  const floorOf = (y) => Math.max(0, Math.min((H.floors || 1) - 1, Math.round(y / FH)));
  const cellAt = (x, y, z) => { const f = floorOf(y), nx = H.nx || 1, nz = H.nz || 1; const cx = Math.max(0, Math.min(nx - 1, Math.round(x / C + (nx - 1) / 2))), cz = Math.max(0, Math.min(nz - 1, Math.round(z / C + (nz - 1) / 2))); return f * nx * nz + cz * nx + cx; };
  S.cellAt = cellAt;
  /* FEEL-C2: the lift lives in the play itself, one car per building: the host's play moves it for everyone (the session shares it), and
     threats and scripted players wait at its door, call it, step on and ride it instead of jumping between floors. A car that stopped keeps
     its doors open a moment (dwell) before a call from outside takes it away; a call from on board goes at once. */
  S.lift = null;
  { const lc = (H.floors || 1) > 1 ? cells.filter((c) => c.kind === "stair" && /lift/i.test(c.name || "")) : [], c0 = lc.find((c) => c.f === 0);
    if (c0) { const stops = lc.filter((q) => q.cx === c0.cx && q.cz === c0.cz).sort((a, b) => a.f - b.f); if (stops.length > 1) S.lift = { cells: stops.map((q) => q.id), ys: stops.map((q) => q.y), x: c0.x, z: c0.z, at: 0, to: 0, y: stops[0].y, moving: false, next: null, dwell: 0, started: true, speed: 2.4, rides: 0, calls: 0 }; } }
  const liftStop = (id) => (S.lift ? S.lift.cells.indexOf(id) : -1);
  S.liftStop = liftStop;
  S.callLift = (to, aboard) => { const L = S.lift; to = Math.round(+to); if (!L || !(to >= 0 && to < L.ys.length)) return false; L.calls++;
    if (L.moving) { if (to !== L.to) L.next = to; return true; }
    if (to === L.at) { L.next = null; return true; }
    if (L.dwell > 0 && !aboard) { L.next = to; return true; }
    L.to = to; L.moving = true; L.next = null; L.started = false; L.dwell = 0; return true; };
  S.stepLift = (dt) => { const L = S.lift; if (!L) return;
    if (!L.moving) { L.dwell = Math.max(0, L.dwell - dt); if (L.next != null && L.dwell <= 0) { const n = L.next; L.next = null; if (n !== L.at) { L.to = n; L.moving = true; L.started = false; } } }
    if (!L.moving) return;
    if (!L.started) { L.started = true; S.events.push({ k: "lift-door", open: false, x: L.x, y: L.ys[L.at], z: L.z, t: S.t }, { k: "lift-start", to: L.to, x: L.x, y: L.y, z: L.z, t: S.t }); }
    const ty = L.ys[L.to], left = ty - L.y; L.y += Math.sign(left) * Math.min(Math.abs(left), L.speed * dt);
    if (Math.abs(ty - L.y) < 1e-4) { L.y = ty; L.moving = false; L.at = L.to; L.rides++; L.dwell = 2; S.events.push({ k: "lift-stop", at: L.at, x: L.x, y: L.y, z: L.z, t: S.t }, { k: "lift-door", open: true, x: L.x, y: L.y, z: L.z, t: S.t }); } };
  const open = (e, who) => { if (e.vent) return who === "crawler"; if (who === "crawler" || who === "threat") return true; return !e.door || !e.door.locked || (e.door.key && S.keys.has(e.door.key)); };
  /** the cells from a to b over the graph (walkers keep to unlocked doors; a crawler also uses vents), as a list of cell ids */
  function path(a, b, who) { if (a === b) return [b]; const prev = new Map([[a, -1]]), q = [a];
    while (q.length) { const c = q.shift(); for (const ei of adj[c]) { const e = edges[ei]; if (!open(e, who)) continue; const o = e.a === c ? e.b : e.a; if (prev.has(o)) continue; prev.set(o, c); if (o === b) { const out = [b]; let p = c; while (p !== a) { out.unshift(p); p = prev.get(p); } return out; } q.push(o); } } return null; }
  S.path = path;
  const linked = (a, b) => a === b || adj[a].some((ei) => { const e = edges[ei]; return !e.vent && (e.a === b || e.b === b) && (!e.door || !e.door.locked || S.keys.has(e.door.key)); });
  const steps = (a, b, who) => { const p = path(a, b, who); return p ? p.length - 1 : 99; };
  /** heard: the sound's way through the building (cells crossed) against how loud it is and how keen the hearer is */
  /* what: run, walk, drag, drop or talk (POLISH-C: the sound watcher voices each its own way) */
  function sound(x, y, z, loud, by, what) { S.sounds.push({ x, y, z, loud, by, what, t: S.t }); S.events.push({ k: "sound", x, y, z, loud, by, what });
    for (const th of S.threats) { if (th.cool > 0 || th.state === "chase") continue; const d = steps(cellAt(th.x, th.y, th.z), cellAt(x, y, z), "threat") * C + Math.hypot(th.x - x, th.z - z) * 0.25;
      if (th.calm > 0 && loud < PK_HZ.hear.run) continue; if (d <= loud * th.P.hear) { if (th.state !== "hunt") S.events.push({ k: "heard", by: th.i, who: by, x: th.x, y: th.y, z: th.z }); th.state = "hunt"; th.target = { x, y, z }; th.path = []; th.idle = 0; } } }
  S.sound = sound;
  const alive = () => S.players.filter((p) => !p.downed);
  /** a threat sees a player: not hidden, the same floor, near, in its cone, and in the same cell or one joined to it by an open way */
  function sees(th, p) { if (p.hidden || p.downed || Math.abs(th.y - p.y) > FH / 2) return false; const dx = p.x - th.x, dz = p.z - th.z, d = Math.hypot(dx, dz); if (d > th.P.sight) return false;
    if (d > 1.6) { let a = Math.atan2(dx, dz) - th.face; a = Math.atan2(Math.sin(a), Math.cos(a)); if (Math.abs(a) > th.P.cone) return false; }
    const a = cellAt(th.x, th.y, th.z), b = cellAt(p.x, p.y, p.z); if (a === b || linked(a, b)) return true; const pa = path(a, b, "walker"); return !!pa && pa.length <= 3 && cells[a].kind === "hall" && cells[b].kind === "hall"; }
  function moveToward(o, tx, tz, sp, dt) { const dx = tx - o.x, dz = tz - o.z, d = Math.hypot(dx, dz); if (d < 0.05) return true; const s = Math.min(d, sp * dt); o.x += (dx / d) * s; o.z += (dz / d) * s; o.face = Math.atan2(dx, dz); return d - s < 0.05; }
  /** goes along the cells toward a point (center of each cell on the way, then the point); a floor change happens at the stair or lift */
  function travel(o, to, sp, dt, who) { const L = S.lift;
    /* FEEL-C2: on the car: carried with it; off at the floor it was sent to (called again if someone else took it elsewhere) */
    if (o.ride) { if (!L) o.ride = null; else { o.y = L.y; if (L.moving) return false; if (L.at === o.ride.to) { o.y = L.ys[L.at]; o.ride = null; o.path = []; } else { S.callLift(o.ride.to, true); return false; } } }
    const a = cellAt(o.x, o.y, o.z), b = cellAt(to.x, to.y, to.z);
    if (a === b) return moveToward(o, to.x, to.z, sp, dt);
    if (!o.path || !o.path.length || o.path[o.path.length - 1] !== b || o.pathFrom !== a) { o.path = path(a, b, who) || []; o.pathFrom = a; if (o.path[0] === a) o.path.shift(); }
    const n = o.path[0]; if (n == null) return false; const c = cells[n];
    if (L && who !== "walker") { const sa = liftStop(a), sn = liftStop(n); /* threats; the scripted feel-check players still step between floors (humans ride the real car in the world) */
      /* in the shaft for another floor: onto the car when it is here, then send it; else call it and wait */
      if (sa >= 0 && sn >= 0 && sa !== sn) { if (!L.moving && L.at === sa) { if (moveToward(o, L.x, L.z, sp, dt) || Math.hypot(o.x - L.x, o.z - L.z) < 1.2) { o.ride = { to: sn }; S.callLift(sn, true); } return false; } S.callLift(sa); moveToward(o, L.x + Math.sin(S.t * 1.7) * 0.6, L.z + Math.cos(S.t * 1.3) * 0.6, Math.min(sp, 1.2), dt); return false; }
      /* at the lift's door: in only when the car stands at this floor with its doors open; else call it and pace by the door */
      if (sn >= 0 && sa < 0 && (L.moving || L.at !== sn)) { S.callLift(sn); const dx = o.x - c.x, dz = o.z - c.z, d = Math.hypot(dx, dz) || 1, r = C / 2 + 0.9, sw = Math.sin(S.t * 1.7) * 0.7;
        moveToward(o, c.x + (dx / d) * r - (dz / d) * sw, c.z + (dz / d) * r + (dx / d) * sw, Math.min(sp, 1.2), dt); return false; } }
    if (Math.abs(c.y - o.y) > 0.5 && cells[a].kind === "stair" && c.kind === "stair") { o.y = c.y; o.path.shift(); return false; }
    if (moveToward(o, c.x, c.z, sp, dt)) { o.y = c.y; o.path.shift(); o.pathFrom = n; } return false; }
  S.travel = travel;
  /** a cell well away from where the threat lost someone: the other floor when there is one, else the farthest of a few tries */
  const farCell = (from) => { const f0 = cells[from].f; let best = cells[from], bd = -1; for (let k = 0; k < 24; k++) { const c = cells[Math.floor(rnd() * cells.length)]; const pa = path(from, c.id, "threat"); if (!pa) continue; const sc = pa.length + ((H.floors || 1) > 1 && c.f !== f0 ? 6 : 0); if (sc > bd) { bd = sc; best = c; } } return best; };
  const randomCell = (from) => { for (let k = 0; k < 30; k++) { const c = cells[Math.floor(rnd() * cells.length)]; if (c.id !== from && path(from, c.id, "threat")) return c; } return cells[from]; };

  function stepThreat(th, dt) { const P = th.P; th.cool = Math.max(0, th.cool - dt); th.calm = Math.max(0, (th.calm || 0) - dt); const px = th.x, pz = th.z, py = th.y;
    /* seeing beats hearing */ let best = null, bd = 1e9; for (const p of S.players) if (sees(th, p)) { const d = Math.hypot(p.x - th.x, p.z - th.z); if (d < bd) { bd = d; best = p; } }
    if (best && th.cool <= 0) { if (th.state !== "chase") S.events.push({ k: "spotted", by: th.i, who: best.i }); th.state = "chase"; th.target = { x: best.x, y: best.y, z: best.z, who: best.i }; th.seen = S.t; }
    else if (th.state === "chase" && S.t - th.seen > 0.6) { th.state = "search"; th.idle = 0; th.searchT = 8; } /* lost from sight (a hider is never seen): to where they were last */
    if (th.kind === "mimic" && th.state === "patrol" && (th.lureT -= dt) <= 0) { th.lureT = 9 + rnd() * 6; S.events.push({ k: "lure", by: th.i, x: th.x, y: th.y, z: th.z }); }
    let sp = P.walk;
    if (th.state === "chase") { sp = P.chase; const p = S.players[th.target.who]; if (p && !p.hidden && !p.downed) { th.target = { x: p.x, y: p.y, z: p.z, who: p.i }; }
      travel(th, th.target, sp, dt, th.kind === "crawler" ? "crawler" : "threat");
      for (const q of S.players) if (!q.downed && !q.hidden && Math.abs(q.y - th.y) < (th.ride ? 1 : FH / 2) /* FEEL-C2: not through the car's floor */ && Math.hypot(q.x - th.x, q.z - th.z) < PK_HZ.catchR) { down(q, th); th.state = "patrol"; th.cool = 12; th.calm = 20; const here = cellAt(th.x, th.y, th.z); let far = null; for (let k = 0; k < 40 && !far; k++) { const c = cells[Math.floor(rnd() * cells.length)]; const pa = path(here, c.id, "threat"); if (pa && pa.length >= 5) far = c; } th.target = far ? { x: far.x, y: far.y, z: far.z } : null; th.path = []; break; } }
    else if (th.state === "hunt") { if (!th.target || travel(th, th.target, sp * 1.15, dt, th.kind === "crawler" ? "crawler" : "threat")) { th.state = "search"; th.searchT = 8; th.target = null; } }
    else if (th.state === "search") { th.searchT -= dt;
      if (th.searchT <= 0) { th.state = "patrol"; th.calm = 25; th.lost = cellAt(th.x, th.y, th.z); const far = farCell(th.lost); th.target = { x: far.x, y: far.y, z: far.z }; th.path = []; }
      else if (!th.target || travel(th, th.target, sp, dt, th.kind === "crawler" ? "crawler" : "threat")) { const c0 = cellAt(th.x, th.y, th.z), n = adj[c0].map((ei) => edges[ei]).filter((e) => open(e, th.kind === "crawler" ? "crawler" : "threat")); const e = n[Math.floor(rnd() * n.length)]; const o2 = e ? cells[e.a === c0 ? e.b : e.a] : cells[c0]; th.target = { x: o2.x + (rnd() - 0.5) * 3, y: o2.y, z: o2.z + (rnd() - 0.5) * 3 }; th.path = []; } }
    else { if (!th.target) { const here = cellAt(th.x, th.y, th.z); let c = randomCell(here); if (th.calm > 0 && th.lost != null) for (let k = 0; k < 8 && (path(th.lost, c.id, "threat") || []).length < 4; k++) c = randomCell(here); th.target = { x: c.x + (rnd() - 0.5) * 3, y: c.y, z: c.z + (rnd() - 0.5) * 3 }; th.path = []; }
      if (travel(th, th.target, sp, dt, th.kind === "crawler" ? "crawler" : "threat")) { th.idle += dt; if (th.idle > 1.2) { th.idle = 0; th.target = null; } } }
    /* the threat never stands still for long */ const moved = Math.hypot(th.x - px, th.z - pz) > 1e-4 || Math.abs(th.y - py) > 1e-4; /* FEEL-C2: riding the car counts */ th.still = moved ? 0 : th.still + dt; S.maxStill = Math.max(S.maxStill, th.still);
    if (th.still > 2.5 && !th.ride) { th.target = null; th.state = th.state === "chase" ? "chase" : "patrol"; th.path = []; th.still = 0; }
    if (moved && (th.stepT -= dt) <= 0) { th.stepT = 0.5; S.events.push({ k: "step", by: th.i, x: th.x, y: th.y, z: th.z }); }
    /* scripted flicker: lamps near a threat flicker, each with its reason; nothing else ever dims a lamp */
    for (const c of cells) { if (c.lamp !== "on" || Math.abs(c.y - th.y) > FH / 2) continue; if (Math.hypot(c.x - th.x, c.z - th.z) < PK_HZ.flickerR) { const last = c._fl || -9; if (S.t - last > 0.6) { c._fl = S.t; S.flicker.push({ cell: c.id, t: S.t, dur: 0.25 + rnd() * 0.3, reason: "threat", by: th.i }); } } } }

  function down(p, th) { p.downed = true; p.hidden = null; if (p.carry) drop(p, true); S.events.push({ k: "down", who: p.i, by: th ? th.i : -1 }); if (!alive().length) end(false, "all down"); }
  function end(won, why) { if (S.over) return; S.over = true; S.won = won; S.why = why; S.events.push({ k: "end", won, why }); }
  S.end = end;

  /** the nearest thing in reach: a downed friend, an untaken item, the exit */
  S.pick = (p) => { if (p.downed || p.hidden || S.over) return false; if (p.carry != null) return S.deposit(p);
    let best = null, bd = 1.7; for (const q of S.items) if (!q.taken && Math.abs(q.y - p.y) < FH / 2) { const d = Math.hypot(q.x - p.x, q.z - p.z); if (d < bd) { bd = d; best = q; } }
    if (!best) return false; if (best.key) { best.taken = true; S.keys.add(best.key); S.events.push({ k: "key", who: p.i, key: best.key }); return true; }
    if (!best.holders.includes(p.i)) best.holders.push(p.i); p.carry = best.k; S.events.push({ k: "pick", who: p.i, item: best.k }); return true; };
  S.drop = (p, hit) => drop(p, hit);
  function drop(p, hit) { if (p.carry == null) return false; const q = S.items[p.carry]; q.holders = q.holders.filter((i) => i !== p.i); p.carry = null; if (!q.holders.length) { const loud = hit || p.run; if (loud) { q.value = Math.round(q.value * 0.9); sound(q.x, q.y, q.z, PK_HZ.hear.drop, p.i, "drop"); } S.events.push({ k: "drop", who: p.i, item: q.k, hit: !!hit, loud: !!loud }); } return true; }
  const atExit = (o) => { const e = cells[H.exit || 0]; return Math.abs(o.y - e.y) < FH / 2 && Math.hypot(o.x - e.x, o.z - e.z) < 3.2; };
  S.atExit = atExit;
  S.deposit = (p) => { if (p.carry == null) return false; const q = S.items[p.carry]; if (!atExit(q)) return false; q.home = true; q.taken = true; S.collected += q.value; for (const i of q.holders) S.players[i].carry = null; q.holders = []; S.events.push({ k: "home", item: q.k, value: q.value }); return true; };
  S.hide = (p) => { if (p.downed || S.over) return false; if (p.hidden) { p.hidden = null; return true; } if (p.carry != null) return false; let best = null, bd = 1.8; for (const h of H.hides || []) { const c = cells[h.cell]; if (Math.abs(c.y - p.y) > FH / 2) continue; const d = Math.hypot(h.x - p.x, h.z - p.z); if (d < bd) { bd = d; best = h; } } if (!best) return false; p.hidden = best.id; p.x = best.x; p.z = best.z; return true; };
  S.ping = (p, x, z) => { S.pings.push({ who: p.i, x: x ?? p.x, y: p.y, z: z ?? p.z, t: S.t }); S.events.push({ k: "ping", who: p.i }); return true; };
  S.emote = (p, e) => { S.emotes.push({ who: p.i, e: String(e || "wave").slice(0, 12), t: S.t }); sound(p.x, p.y, p.z, PK_HZ.hear.talk, p.i, "talk"); return true; };
  S.extract = (p) => { if (S.collected >= S.quota && atExit(p)) { end(true, "out with the quota"); return true; } return false; };
  S.byId = (id) => S.players.find((p) => p.id === String(id));

  S.step = (dt) => { if (S.over) return; S.t += dt; S.events.length = 0; S.stepLift(dt); S.left -= dt; if (S.left <= 0) { S.left = 0; end(S.collected >= S.quota && alive().some(atExit), "time"); return; }
    for (const p of S.players) {
      if (p.light && !p.downed) p.battery = Math.max(0, p.battery - dt); if (p.battery <= 0) p.light = false;
      if (p.goal && !p.downed && !p.hidden) { const heavy = p.carry != null && S.items[p.carry].weight === 2, n = heavy ? S.items[p.carry].holders.length : 0, sp = heavy ? (n >= 2 ? PK_HZ.carry2 : PK_HZ.drag) : p.run ? PK_HZ.run : PK_HZ.walk; const ox = p.x, oz = p.z;
        if (travel(p, p.goal, sp, dt, "walker")) p.goal = null; p.moved = Math.hypot(p.x - ox, p.z - oz) / Math.max(dt, 1e-3); }
      const v = p.moved || 0; p.moved = 0;
      if (!p.downed && !p.hidden && v > 0.3) { p.stepT = (p.stepT || 0) - dt; if (p.stepT <= 0) { p.stepT = 0.5; const heavy = p.carry != null && S.items[p.carry].weight === 2 && S.items[p.carry].holders.length < 2; sound(p.x, p.y, p.z, v > 3.6 ? PK_HZ.hear.run : heavy ? PK_HZ.hear.drag : PK_HZ.hear.walk, p.i, v > 3.6 ? "run" : heavy ? "drag" : "walk"); } }
      if (p.carry != null) { const q = S.items[p.carry]; if (q.holders[0] === p.i) { q.x = p.x; q.y = p.y; q.z = p.z; } }
      /* a doorway opens by itself when the team holds its key */
      if (p.revive > 0) { const f = S.players.find((q) => q.downed && Math.hypot(q.x - p.x, q.z - p.z) < 1.7); if (!f) p.revive = 0; else if ((p.revive += dt) >= PK_HZ.reviveT + 1e-6) { f.downed = false; p.revive = 0; S.events.push({ k: "revive", who: f.i, by: p.i }); } }
    }
    for (const th of S.threats) stepThreat(th, dt);
    S.sounds = S.sounds.filter((s) => S.t - s.t < 3); S.flicker = S.flicker.filter((f) => S.t - f.t < 30); S.pings = S.pings.filter((q) => S.t - q.t < 6);
  };
  S.startRevive = (p) => { if (p.downed) return false; const f = S.players.find((q) => q.downed && Math.hypot(q.x - p.x, q.z - p.z) < 1.7); if (!f) return false; p.revive = 1e-6; return true; };
  /** how fast the heart beats: 70 calm, up to 150 with a threat close */
  S.heartbeat = (p) => { let d = 99; for (const th of S.threats) if (Math.abs(th.y - p.y) < FH / 2) d = Math.min(d, Math.hypot(th.x - p.x, th.z - p.z)); return Math.round(70 + 80 * Math.max(0, Math.min(1, 1 - d / 20))); };
  /** a lamp's light right now, from the scripted flicker list alone (1 on, 0 out, dead lamps 0) */
  S.lampLevel = (cell) => { const c = cells[cell]; if (!c || c.lamp !== "on") return 0; for (const f of S.flicker) if (f.cell === cell && S.t >= f.t && S.t < f.t + f.dur) return ((S.t - f.t) * 37) % 1 < 0.5 ? 0.15 : 0.7; return 1; };
  S.summary = () => ({ won: S.won, why: S.why, collected: S.collected, quota: S.quota, time: Math.round(S.t), left: Math.round(S.left) });
  return S;
}

/** A scripted player: sneaks to the best reachable relic (a key first when the relic is behind a lock), carries it home (two carry a heavy
    one), hides when chased and a hiding spot is near, revives a downed friend, and leaves when the quota is met. */
function pkHorrorBot(S, i) { const H = S.horror, p = S.players[i]; let hideT = 0, pickT = 0, claim = null, lookT = 0; S.searched = S.searched || new Set([H.entry]);
  const reach = (cell) => !!S.path(S.cellAt(p.x, p.y, p.z), cell, "walker");
  return (dt) => { if (S.over || p.downed) return; p.run = false;
    const chaser = S.threats.find((t) => t.state === "chase" && t.target && t.target.who === p.i);
    if (p.hidden) { const near = S.threats.some((t) => Math.abs(t.y - p.y) < 2 && Math.hypot(t.x - p.x, t.z - p.z) < (t.state === "patrol" ? 14 : 26)); hideT = near ? 0 : hideT + dt; if (hideT > 3) { S.hide(p); hideT = 0; } return; }
    if (chaser) { const d = Math.hypot(chaser.x - p.x, chaser.z - p.z); let h = null, hd = 9; for (const s of H.hides || []) { const c = S.cells[s.cell]; if (Math.abs(c.y - p.y) > 2) continue; const dd = Math.hypot(s.x - p.x, s.z - p.z); if (dd < hd) { hd = dd; h = s; } }
      if (h && d < 12) { if (p.carry != null) S.drop(p); if (Math.hypot(h.x - p.x, h.z - p.z) < 1.6) { S.hide(p); hideT = 0; } else { p.goal = { x: h.x, y: S.cells[h.cell].y, z: h.z }; p.run = true; } return; }
      if (d < 14) { if (p.carry != null && S.items[p.carry].weight === 2) S.drop(p); const here = S.cellAt(p.x, p.y, p.z), tc = S.cellAt(chaser.x, chaser.y, chaser.z); let far = null, fd = -1; for (const c of S.cells) { if (Math.abs(c.y - p.y) > 2) continue; const a = S.path(here, c.id, "walker"), b = S.path(tc, c.id, "threat"); if (!a || a.length > 4) continue; const sc = (b ? b.length : 9) - a.length * 0.5; if (sc > fd) { fd = sc; far = c; } } if (far) { p.goal = { x: far.x, y: far.y, z: far.z }; p.run = true; return; } } }
    const down = S.players.find((q) => q.downed); if (down) { if (Math.hypot(down.x - p.x, down.z - p.z) < 1.5) { if (!p.revive) S.startRevive(p); p.goal = null; return; } p.goal = { x: down.x, y: down.y, z: down.z }; return; }
    if (S.collected >= S.quota) { const e = S.cells[H.exit]; if (S.atExit(p)) { S.extract(p); p.goal = null; } else p.goal = { x: e.x, y: e.y, z: e.z }; return; }
    if (p.carry != null) { const q = S.items[p.carry]; const e = S.cells[H.exit]; if (q.weight === 2 && q.holders[0] !== p.i) { p.goal = { x: q.x, y: q.y, z: q.z }; return; }
      if (q.weight === 2 && q.holders.length < 2) { const mate = S.players.find((m) => m.i !== p.i && !m.downed); if (mate && Math.hypot(mate.x - p.x, mate.z - p.z) > 1.8) { p.wait = (p.wait || 0) + dt; if (p.wait > 12 || mate.hidden) { p.wait = 0; S.drop(p); } else p.goal = null; return; } } p.wait = 0;
      if (S.atExit(q)) { S.deposit(p); p.goal = null; return; } p.goal = { x: e.x, y: e.y, z: e.z }; return; }
    /* help a friend who waits by a heavy relic */
    const help = S.items.find((q) => !q.taken && q.weight === 2 && q.holders.length === 1 && q.holders[0] !== p.i);
    const hereC = S.cellAt(p.x, p.y, p.z); if (S.cells[hereC].kind === "room" && !S.searched.has(hereC)) { p.goal = null; if ((lookT += dt) >= 6) { S.searched.add(hereC); lookT = 0; } return; } lookT = 0;
    let tgt = help || null;
    if (!tgt) { if (claim && (S.items[claim].taken || S.items[claim].holders.length)) claim = null;
      if (claim == null) { let best = null, bs = -1; for (const q of S.items) { if (q.taken || q.holders.length || !S.searched.has(q.cell)) continue; if (S.players.some((m) => m.i !== p.i && m.claim === q.k)) continue; if (!reach(q.cell)) continue;
          const d = S.path(S.cellAt(p.x, p.y, p.z), q.cell, "walker").length + 1, mates = S.players.filter((m) => !m.downed).length, sc = q.key ? 9999 / d : q.weight === 2 && mates < 2 ? 0 : q.value / d; if (sc > bs) { bs = sc; best = q; } }
        claim = best ? best.k : null; p.claim = claim; }
      tgt = claim != null ? S.items[claim] : null; }
    if (!tgt) { let best = null, bd = 1e9; for (const c of S.cells) { if (c.kind !== "room" || S.searched.has(c.id) || S.players.some((m) => m.i !== p.i && m.look === c.id)) continue; const a = S.path(hereC, c.id, "walker"); if (a && a.length < bd) { bd = a.length; best = c; } } p.look = best ? best.id : null; p.goal = best ? { x: best.x, y: best.y, z: best.z } : null; return; }
    if (Math.hypot(tgt.x - p.x, tgt.z - p.z) < 1.4 && Math.abs(tgt.y - p.y) < 2) { p.goal = null; if ((pickT += dt) >= 1.2) { pickT = 0; S.pick(p); claim = null; p.claim = null; } return; }
    pickT = 0; p.goal = { x: tgt.x, y: tgt.y, z: tgt.z }; };
}

/** Shares the play through the world's session: the host runs pkHorrorSim and says ten times a second where everyone and everything is;
    a guest sends where it is and what it does (pick, drop, hide, ping, emote, revive, light). The message's own type rides in t, so the
    play's time is tm. me: the local player's id. */
function pkHorrorNet(sim, session, me) { if (!sim || !session || !session.joined) return null; const S = session, num = (v) => (Number.isFinite(+v) ? +v : 0); let acc = 0, mineAcc = 0;
  const host = () => !!S.host;
  const claim = (id) => { let p = sim.byId(id); if (p) return p; p = sim.players.find((q) => !q.human && q.id !== String(me) && q.i > 0 && !sim.players.some((r) => r.id === String(id))); if (!p && sim.players.length < 4) { const e = sim.cells[sim.horror.entry || 0]; p = { i: sim.players.length, id: String(id), x: e.x, y: e.y, z: e.z, hidden: null, carry: null, downed: false, battery: PK_HZ.battery, light: true, revive: 0, face: 0 }; sim.players.push(p); } if (p) { p.id = String(id); p.human = true; } return p; };
  S.on("hz:in", (d, peer) => { if (!host() || !peer || !d) return; const p = claim(peer.id); if (!p || p.downed || p.hidden) return; const ox = p.x, oz = p.z; p.x = num(d.x); p.y = num(d.y); p.z = num(d.z); p.face = num(d.f); p.moved = Math.hypot(p.x - ox, p.z - oz) / 0.1; p.light = !!d.l; });
  S.on("hz:do", (d, peer) => { if (!host() || !peer || !d) return; const p = claim(peer.id); if (!p) return;
    if (d.k === "pick") sim.pick(p); else if (d.k === "drop") sim.drop(p); else if (d.k === "hide") sim.hide(p); else if (d.k === "ping") sim.ping(p, num(d.x), num(d.z)); else if (d.k === "emote") sim.emote(p, d.e); else if (d.k === "revive") sim.startRevive(p); else if (d.k === "extract") sim.extract(p); else if (d.k === "lift") sim.callLift(num(d.to), !!d.a); });
  S.on("hz:s", (d) => { if (host() || !d) return; sim.t = num(d.tm); sim.left = num(d.lf); sim.collected = num(d.col); sim.keys = new Set(Array.isArray(d.ks) ? d.ks.map(String) : []);
    if (Array.isArray(d.p)) { const old = sim.players.slice(), next = [];
      for (const row of d.p.slice(0, 4)) { const id = String(row[1]), i = row[0] | 0; let p = old.find((q) => q.id === id);
        if (!p) p = { id, x: num(row[2]), y: num(row[3]), z: num(row[4]), carry: null, hidden: null, downed: false, battery: PK_HZ.battery, light: true, revive: 0, face: 0 };
        p.i = i; p.downed = !!row[5]; p.hidden = row[6] || null; p.carry = row[7] < 0 ? null : row[7]; if (id !== String(me)) { p.x = num(row[2]); p.y = num(row[3]); p.z = num(row[4]); } next[i] = p; }
      const mine = old.find((q) => q.id === String(me)); if (mine && !next.includes(mine)) next.push(mine);
      sim.players = next.filter(Boolean); sim.players.forEach((p, k) => { p.i = k; }); }
    if (Array.isArray(d.th)) d.th.forEach((row, k) => { const th = sim.threats[k]; if (!th) return; th.x = num(row[0]); th.y = num(row[1]); th.z = num(row[2]); th.state = String(row[3]); th.face = num(row[4]); });
    if (Array.isArray(d.it)) for (const row of d.it) { const q = sim.items[row[0] | 0]; if (!q) continue; q.x = num(row[1]); q.y = num(row[2]); q.z = num(row[3]); q.taken = !!row[4]; q.home = !!row[5]; q.holders = Array.isArray(row[6]) ? row[6].map((v) => v | 0) : []; }
    if (Array.isArray(d.fl)) sim.flicker = d.fl.map((f) => ({ cell: f[0] | 0, t: num(f[1]), dur: num(f[2]), reason: "threat" }));
    if (Array.isArray(d.pg)) sim.pings = d.pg.map((q) => ({ who: q[0] | 0, x: num(q[1]), y: num(q[2]), z: num(q[3]), t: num(q[4]) }));
    if (Array.isArray(d.lc) && sim.lift) { const L = sim.lift, was = L.moving; L.at = d.lc[0] | 0; L.to = d.lc[1] | 0; L.moving = !!d.lc[2]; L.next = d.lc[4] < 0 ? null : d.lc[4] | 0; L.dwell = num(d.lc[5]); if (L.moving && !was) L.started = false; if (!L.moving || Math.abs(L.y - num(d.lc[3])) > 0.35) L.y = num(d.lc[3]); } /* FEEL-C2: the one car */
    if (d.ov) { sim.over = true; sim.won = !!d.won; } });
  const snap = () => ({ tm: +sim.t.toFixed(2), lf: +sim.left.toFixed(1), col: sim.collected, ks: [...sim.keys],
    p: sim.players.map((p) => [p.i, p.id, +p.x.toFixed(2), +p.y.toFixed(2), +p.z.toFixed(2), p.downed ? 1 : 0, p.hidden || 0, p.carry == null ? -1 : p.carry]),
    th: sim.threats.map((t) => [+t.x.toFixed(2), +t.y.toFixed(2), +t.z.toFixed(2), t.state, +t.face.toFixed(2)]),
    it: sim.items.map((q) => [q.k, +q.x.toFixed(2), +q.y.toFixed(2), +q.z.toFixed(2), q.taken ? 1 : 0, q.home ? 1 : 0, q.holders]),
    fl: sim.flicker.slice(-24).map((f) => [f.cell, +f.t.toFixed(2), +f.dur.toFixed(2)]), pg: sim.pings.map((q) => [q.who, +q.x.toFixed(1), +q.y.toFixed(1), +q.z.toFixed(1), +q.t.toFixed(2)]), ov: sim.over ? 1 : 0, won: sim.won ? 1 : 0,
    lc: sim.lift ? [sim.lift.at, sim.lift.to, sim.lift.moving ? 1 : 0, +sim.lift.y.toFixed(3), sim.lift.next == null ? -1 : sim.lift.next, +sim.lift.dwell.toFixed(2)] : 0 });
  return {
    join(id) { if (host()) claim(id); },
    leave(id) { const p = sim.byId(id); if (host() && p) p.human = false; },
    act(k, d = {}) { const p = sim.byId(me); if (!p) return false; if (host()) { if (k === "pick") return sim.pick(p); if (k === "drop") return sim.drop(p); if (k === "hide") return sim.hide(p); if (k === "ping") return sim.ping(p, d.x, d.z); if (k === "emote") return sim.emote(p, d.e); if (k === "revive") return sim.startRevive(p); if (k === "extract") return sim.extract(p); if (k === "lift") return sim.callLift(d.to, d.a); return false; }
      S.toHost("hz:do", { k, ...d }); return true; },
    update(dt) { acc += dt; mineAcc += dt; const p = sim.byId(me);
      if (!host() && p && mineAcc >= 0.1) { mineAcc = 0; S.toHost("hz:in", { x: +p.x.toFixed(2), y: +p.y.toFixed(2), z: +p.z.toFixed(2), f: +(p.face || 0).toFixed(2), l: p.light ? 1 : 0 }); }
      if (host() && acc >= 0.1) { acc = 0; if (S.peers().length) S.all("hz:s", snap()); } },
    get host() { return host(); } };
}

/** The building in a world: walls with doorways, floors and ceilings as solid boxes the hero's own controller walks in (no owner: an owner
    without a parent reads as gone to the physics), lamps, hiding spots, relics, keys, the exit, the threats, a flashlight; keys E (pick up,
    put down at the exit, revive, use the stair or lift), G drop, C hide, F light, Q ping, Z emote, X leave with the quota, R again. */
function pkHorrorWorld(o = {}) {
  const { ctl, bp, scene, phys, stage, camera } = o, H0 = bp.horror; if (!H0 || !ctl) return null;
  const T3 = typeof THREE !== "undefined" && !!scene, half = bp.size ? bp.size / 2 : 300, O = { x: -(half + 240), y: 40, z: 0 }, C = H0.cell, FH = H0.floorH, body = ctl.body;
  const W = { horror: H0, origin: O, sim: null, meshes: [], lamps: [], threatMeshes: [], itemMeshes: [], inside: false, fogSet: 0, light: null, drawn: { lamps: 0 } };
  const apiOf = () => { try { return o.getApi ? o.getApi() : null; } catch (e) { return null; } }; /* the world's api is made after the kit: read it late */
  const meId = () => { const A = apiOf(), s = A && A.session; return s && s.core && s.core.joined ? String(s.core.id) : "me"; };
  W.reset = () => { W.sim = pkHorrorSim({ horror: H0, seed: H0.seed, players: [meId()] }); const e = H0.cells[H0.entry]; ctl.place(O.x + e.x, O.y + e.y + 0.05, O.z + e.z, Math.PI / 2); body.vx = body.vy = body.vz = 0; };
  const solid = (x, y, z, w, h, d, color) => { if (phys && phys.add) phys.add(O.x + x, O.y + y, O.z + z, w, h, d); if (T3) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color: (typeof pksKitColor === "function" ? pksKitColor(color, bp) : color), roughness: 0.9 })); m.position.set(O.x + x, O.y + y + h / 2, O.z + z); scene.add(m); W.meshes.push(m); } };
  /* floors, ceilings and walls with a doorway wherever two cells are joined */
  const joined = (a, b) => H0.edges.some((e) => !e.vent && ((e.a === a && e.b === b) || (e.a === b && e.b === a)));
  const L = H0.look, at = (f, cx, cz) => (cx < 0 || cz < 0 || cx >= H0.nx || cz >= H0.nz ? null : H0.cells[f * H0.nx * H0.nz + cz * H0.nx + cx]);
  /* POLISH-C: real stairs in the stair cell (a lift stays a lift): two flights side by side, a turn landing, rises under the 0.45 m step-up */
  const realStair = (c) => c.kind === "stair" && H0.floors > 1 && !/lift/i.test(c.name || "");
  const liftCell = (c) => c.kind === "stair" && H0.floors > 1 && /lift/i.test(c.name || ""); /* FEEL-C: a lift is an open shaft with a car in it */
  const shaft = (c) => realStair(c) || liftCell(c);
  for (const c of H0.cells) { if (!(shaft(c) && c.f > 0)) solid(c.x, c.y - 0.3, c.z, C, 0.3, C, L.floor); if (!(shaft(c) && c.f < H0.floors - 1)) solid(c.x, c.y + FH - 0.2, c.z, C, 0.2, C, L.ceil);
    for (const [dx, dz] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) { const n = at(c.f, c.cx + dx, c.cz + dz); if (n && n.id < c.id) continue; const wx = c.x + dx * C / 2, wz = c.z + dz * C / 2, along = dx ? [0.3, C] : [C, 0.3];
      if (n && joined(c.id, n.id)) { const g = 1.6, seg = (C - g) / 2; if (dx) { solid(wx, c.y, wz - g / 2 - seg / 2, 0.3, FH, seg, L.wall); solid(wx, c.y, wz + g / 2 + seg / 2, 0.3, FH, seg, L.wall); } else { solid(wx - g / 2 - seg / 2, c.y, wz, seg, FH, 0.3, L.wall); solid(wx + g / 2 + seg / 2, c.y, wz, seg, FH, 0.3, L.wall); } solid(wx, c.y + 2.4, wz, dx ? 0.3 : g, FH - 2.6, dx ? g : 0.3, L.wall); }
      else if (!(n && n.kind !== "room" && c.kind !== "room")) solid(wx, c.y, wz, along[0], FH, along[1], L.wall); } }
  W.stairs = [];
  for (const c of H0.cells) { if (!realStair(c) || c.f >= H0.floors - 1) continue; const up = H0.cells.find((q) => q.kind === "stair" && q.f === c.f + 1 && q.cx === c.cx && q.cz === c.cz); if (!up) continue;
    /* the way in on both floors is from the hall (-x); the low flight climbs east along the south half, the high one west along the north half to a top landing over the entry */
    const hx = C / 2, land = 1.5, run = C - 2 * land, n = Math.max(2, Math.ceil((FH / 2) / 0.3)), rise = FH / 2 / n, dz = C / 2 - 0.2, zS = c.z - (0.2 + dz / 2), zN = c.z + (0.2 + dz / 2);
    for (let k = 0; k < n; k++) { const xa = c.x - hx + land + (k + 0.5) * (run / n), xb = c.x + hx - land - (k + 0.5) * (run / n); solid(xa, c.y, zS, run / n + 0.02, rise * (k + 1), dz, L.floor); solid(xb, c.y, zN, run / n + 0.02, FH / 2 + rise * (k + 1), dz, L.floor); }
    solid(c.x + hx - land / 2, c.y, c.z, land, FH / 2, C, L.floor); /* the turn landing */
    solid(c.x - hx + land / 2, up.y - 0.3, c.z, land, 0.3, C, L.floor); /* the top landing, over the entry */
    solid(c.x, c.y, c.z, run, FH + 1, 0.4, L.wall); /* the wall between the flights, a rail above the top */
    solid(c.x - hx + land + 0.1, up.y, zS, 0.2, 1.0, dz, L.wall); /* a rail at the top, over the low flight */
    W.stairs.push({ low: c.id, high: up.id, n, rise, x0: c.x - hx + land, zS, zN }); }
  /* FEEL-C: the lift. A car (a solid box the hero stands on) rides the shaft between the floors and carries whoever stands on it; a door
     in every doorway of the shaft is shut on a floor where the car is not, so nobody walks into the drop; E on the car sends it, E at a
     door calls it. Doors are boxes that fold to nothing when open (the lintel above them stays). */
  W.lift = null;
  const doorMat = T3 ? new THREE.MeshStandardMaterial({ color: (typeof pksKitColor === "function" ? pksKitColor("#5d6266", bp) : "#5d6266"), roughness: 0.5, metalness: 0.6 }) : null;
  for (const c of H0.cells) { if (!liftCell(c) || c.f !== 0 || W.lift) continue; const stops = H0.cells.filter((q) => liftCell(q) && q.cx === c.cx && q.cz === c.cz).sort((a, b) => a.f - b.f); if (stops.length < 2) continue;
    const doors = [];
    for (const q of stops) for (const [dx, dz] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) { const n = at(q.f, q.cx + dx, q.cz + dz); if (!n || !joined(q.id, n.id)) continue;
      const x = q.x + dx * C / 2, z = q.z + dz * C / 2, w = dx ? 0.16 : 1.7, d = dx ? 1.7 : 0.16, box = phys && phys.add ? phys.add(O.x + x, O.y + q.y, O.z + z, w, 2.4, d) : null; let mesh = null;
      if (T3) { mesh = new THREE.Mesh(new THREE.BoxGeometry(w, 2.4, d), doorMat); mesh.position.set(O.x + x, O.y + q.y + 1.2, O.z + z); scene.add(mesh); W.meshes.push(mesh); }
      doors.push({ f: q.f, x, z, y: q.y, box, mesh, open: false }); }
    const cw = C - 0.12, box = phys && phys.add ? phys.add(O.x + c.x, O.y + c.y - 0.3, O.z + c.z, cw, 0.3, cw) : null; let mesh = null;
    if (T3) { mesh = new THREE.Group(); const fl = new THREE.Mesh(new THREE.BoxGeometry(cw, 0.3, cw), new THREE.MeshStandardMaterial({ color: (typeof pksKitColor === "function" ? pksKitColor("#3c4044", bp) : "#3c4044"), roughness: 0.6, metalness: 0.5 })); fl.position.y = -0.15; mesh.add(fl);
      const lampM = new THREE.MeshStandardMaterial({ color: "#ffe2a8", emissive: "#ffcf70", emissiveIntensity: 0.8 }); const strip = new THREE.Mesh(new THREE.BoxGeometry(cw * 0.6, 0.05, 0.12), lampM); strip.position.y = 0.03; mesh.add(strip);
      mesh.position.set(O.x + c.x, O.y + c.y, O.z + c.z); scene.add(mesh); W.meshes.push(mesh); }
    W.lift = { low: c.id, cells: stops.map((q) => q.id), ys: stops.map((q) => q.y), x: c.x, z: c.z, half: cw / 2, y: stops[0].y, doors, box, mesh };
    /* FEEL-C2: where the car is and where it goes is the play's (W.sim.lift, shared in co-op); here is only what is drawn and stood on */
    const SL = () => (W.sim && W.sim.lift) || { at: 0, to: 0, moving: false, rides: 0, speed: 1.6 };
    Object.defineProperties(W.lift, { at: { get: () => SL().at }, to: { get: () => SL().to }, moving: { get: () => SL().moving }, rides: { get: () => SL().rides }, speed: { get: () => SL().speed } }); }
  const setDoor = (d, open) => { d.open = open; if (d.box) { d.box.min.y = O.y + d.y + (open ? 2.4 : 0); d.box.max.y = O.y + d.y + 2.4; } if (d.mesh) d.mesh.visible = !open; };
  if (W.lift) for (const d of W.lift.doors) setDoor(d, d.f === 0);
  const inShaft = () => { const Lf = W.lift; return !!Lf && Math.abs(body.x - (O.x + Lf.x)) < Lf.half + 0.05 && Math.abs(body.z - (O.z + Lf.z)) < Lf.half + 0.05; };
  const floorOf = () => Math.max(0, Math.min(H0.floors - 1, Math.round((body.y - O.y) / FH)));
  /* FEEL-C2: a call goes to the play; a guest's goes to the host too (the host's word wins, the guest's own car moves at once meanwhile) */
  W.callLift = (to, aboard) => { const Lf = W.lift, S = W.sim; if (!Lf || !S || !S.lift || to < 0 || to >= Lf.ys.length) return false; const n = W.net; if (n && !n.host) n.act("lift", { to, a: aboard ? 1 : 0 }); return S.callLift(to, !!aboard); };
  W.stepLift = (dt) => { const Lf = W.lift; if (!Lf || !W.sim || !W.sim.lift) return; const L = W.sim.lift, top = O.y + Lf.y, inside = inShaft();
    const mv = L.y - Lf.y; if (Math.abs(mv) > 1e-6) { const on = inside && body.y > top - 0.5 && body.y < top + 0.7;
      Lf.y = L.y; if (Lf.box) { Lf.box.min.y += mv; Lf.box.max.y += mv; } if (Lf.mesh) Lf.mesh.position.y = O.y + Lf.y; if (on) { body.y += mv; if (mv > 0 && body.vy < 0) body.vy = 0; } }
    for (const d of Lf.doors) { const want = !L.moving && L.at === d.f; if (d.open !== want) setDoor(d, want); }
    /* never through the car: a hero in the shaft a little under its top is put back on it */
    const t2 = O.y + Lf.y; if (inside && body.y < t2 - 0.02 && body.y > t2 - 1.2) { body.y = t2; if (body.vy < 0) body.vy = 0; } };
  if (T3) {
    for (const c of H0.cells) if (c.lamp === "on") { const l = new THREE.PointLight(L.lamp, 1.2, C * 1.6, 2); l.position.set(O.x + c.x, O.y + c.y + FH - 0.6, O.z + c.z); scene.add(l); W.lamps.push({ cell: c.id, light: l }); }
    W.light = new THREE.SpotLight("#fff4e0", 2.4, 22, 0.42, 0.5, 1.5); W.light.position.set(0, 0, 0); if (camera) { camera.add(W.light); W.light.target.position.set(0, 0, -1); camera.add(W.light.target); }
    const tm = new THREE.MeshStandardMaterial({ color: "#14110f", roughness: 1, emissive: "#200606", emissiveIntensity: 0.4 });
    for (const th of H0.threats) { const g = new THREE.Group(), tall = th.kind === "crawler" ? 0.7 : th.kind === "mimic" ? 1.2 : 2.4; const m = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.35, tall, 8), tm); m.position.y = tall / 2; g.add(m); g.userData.kitCast = "horror-" + th.kind; /* front LOOK2 */ scene.add(g); W.threatMeshes.push(g); }
    for (const q of H0.items) { const m = new THREE.Mesh(q.key ? new THREE.TorusGeometry(0.15, 0.04, 6, 12) : new THREE.BoxGeometry(q.weight === 2 ? 0.9 : 0.4, q.weight === 2 ? 0.6 : 0.35, q.weight === 2 ? 0.6 : 0.3), new THREE.MeshStandardMaterial({ color: q.key ? "#d8b45a" : "#b89a6a", emissive: q.key ? "#3a2a08" : "#1a1408", roughness: 0.6 })); m.userData.kitCast = q.key ? "horror-key" : q.weight === 2 ? "horror-relic-heavy" : "horror-relic"; /* POLISH-C: relics and keys through LOOK2's cast */ scene.add(m); W.itemMeshes.push(m); }
  }
  W.reset();
  const me = () => W.sim.players[0];
  W.inBuilding = () => { const b = H0.nx * C / 2 + 1, d = H0.nz * C / 2 + 1; return Math.abs(body.x - O.x) < b && Math.abs(body.z - O.z) < d && body.y > O.y - 1 && body.y < O.y + H0.floors * FH + 1; };
  const fog0 = scene ? scene.fog : null;
  W.setInside = (on) => { if (!scene || on === W.inside) return; W.inside = on; W.fogSet++; if (on && T3) scene.fog = new THREE.FogExp2(L.fog, 0.07); else scene.fog = fog0; };
  W.useStair = () => { const Lf = W.lift; if (Lf) { const f = floorOf();
      if (inShaft()) { const aboard = !Lf.moving && Lf.at === f; return W.callLift(Lf.moving ? Lf.to : (aboard ? (f + 1) % Lf.ys.length : f), aboard); } /* on the car: send it; under a car that is elsewhere: call it */
      if (Lf.doors.some((d) => d.f === f && Math.hypot(body.x - (O.x + d.x), body.z - (O.z + d.z)) < 2.4)) return W.callLift(f); }
    const p = me(), c = W.sim.cells[W.sim.cellAt(p.x, p.y, p.z)]; if (c.kind !== "stair") return false; const other = W.sim.cells.find((q) => q.kind === "stair" && q.id !== c.id); if (!other) return false; if (realStair(c)) return false; /* POLISH-C: real stairs are walked; E is the lift's */ ctl.place(O.x + other.x, O.y + other.y + 0.05, O.z + other.z, ctl.yaw); p.y = other.y; return true; };
  W.hudText = () => { const S = W.sim, p = me(), carry = p.carry != null ? S.items[p.carry].name : "nothing"; return `${H0.name}: ${S.collected} of ${S.quota} | ${Math.floor(S.left / 60)}:${String(Math.floor(S.left % 60)).padStart(2, "0")} left | light ${Math.round(p.battery / PK_HZ.battery * 100)}% | carrying ${carry} | heart ${S.heartbeat(p)}${p.hidden ? " | hidden" : ""}${p.downed ? " | down: a friend can revive you" : ""}${S.over ? (S.won ? " | out with the haul! R to go again" : " | caught. R to go again") : ""}`; };
  const Dc = typeof document !== "undefined" && document.body ? document : null; let hud = null;
  if (Dc) { hud = Dc.createElement("div"); hud.className = "pk-horror-hud"; hud.style.cssText = "position:fixed;left:50%;top:10px;transform:translateX(-50%);max-width:92vw;padding:6px 12px;border-radius:10px;background:rgba(6,6,8,.66);color:#e8e2d8;font:13px/1.4 system-ui,sans-serif;z-index:30;pointer-events:none"; Dc.body.appendChild(hud); }
  const act = (k, d) => { if (typeof pkMotionKit === "function") pkMotionKit(ctl, "horror", k); const n = W.net; if (n && !n.host) return n.act(k, d); const p = me(); if (k === "pick") return W.sim.pick(p); if (k === "drop") return W.sim.drop(p); if (k === "hide") return W.sim.hide(p); if (k === "ping") return W.sim.ping(p); if (k === "emote") return W.sim.emote(p, d && d.e); if (k === "revive") return W.sim.startRevive(p); if (k === "extract") return W.sim.extract(p); return false; };
  W.act = act;
  const onKey = (ev) => { const c = ev.code; if (W.sim.over) { if (c === "KeyR") W.reset(); return; } const p = me();
    if (c === "KeyE") { if (W.useStair()) return; if (W.sim.startRevive(p)) return; act("pick"); }
    else if (c === "KeyG") act("drop"); else if (c === "KeyC") { act("hide"); if (p.hidden) { const h = H0.hides.find((q) => q.id === p.hidden); if (h) ctl.place(O.x + h.x, O.y + W.sim.cells[h.cell].y + 0.05, O.z + h.z, ctl.yaw); } }
    else if (c === "KeyF") { p.light = !p.light && p.battery > 0; } else if (c === "KeyQ") act("ping"); else if (c === "KeyZ") act("emote", { e: "wave" }); else if (c === "KeyX") act("extract"); };
  if (typeof window !== "undefined" && window.addEventListener) window.addEventListener("keydown", onKey);
  let lx = body.x, lz = body.z;
  W.step = (dt) => { const S = W.sim, p = me(); if (!S) return;
    W.stepLift(Math.min(0.05, dt || 0.016));
    /* FEEL-C: the building stands off the land with nothing under it; a hero who drops out under it is put back at the way in */
    if (body.y < O.y - 8 && Math.abs(body.x - O.x) < H0.nx * C / 2 + 30 && Math.abs(body.z - O.z) < H0.nz * C / 2 + 30) { const e = H0.cells[H0.entry]; ctl.place(O.x + e.x, O.y + e.y + 0.05, O.z + e.z, ctl.yaw); body.vx = body.vy = body.vz = 0; W.rescued = (W.rescued || 0) + 1; }
    if (p && typeof pkMotionKit === "function") { const hv = p.carry != null && S.items[p.carry] && S.items[p.carry].weight === 2; pkMotionHold(ctl, "horror", "hide", !!p.hidden); pkMotionHold(ctl, "horror", "carry", p.carry != null && !hv && !p.hidden); pkMotionHold(ctl, "horror", "carryHeavy", !!hv && !p.hidden); if (p.downed && !W._moDown) pkMotionKit(ctl, "horror", "down"); W._moDown = !!p.downed; } /* front MOTION: crouched in a hiding place, the find carried in one hand or both */
    const A = apiOf(), sess = A && A.session; if (!W.net && sess && sess.core && sess.core.joined) { W.net = pkHorrorNet(S, sess.core, String(sess.core.id)); p.id = String(sess.core.id); }
    if (p.hidden) { const h = H0.hides.find((q) => q.id === p.hidden); if (h) { body.x = O.x + h.x; body.z = O.z + h.z; body.vx = body.vz = 0; } }
    else if (!p.downed) { p.x = body.x - O.x; p.z = body.z - O.z; p.y = Math.max(0, Math.round((body.y - O.y) / FH)) * FH; p.moved = Math.hypot(body.x - lx, body.z - lz) / Math.max(dt, 1e-3); }
    else { body.vx = body.vz = 0; }
    lx = body.x; lz = body.z; if (o.hero) o.hero.visible = !p.hidden;
    S.step(dt); if (W.net) W.net.update(dt);
    W.setInside(W.inBuilding());
    W.threatMeshes.forEach((g, k) => { const t = S.threats[k]; if (t) { g.position.set(O.x + t.x, O.y + t.y, O.z + t.z); g.rotation.y = t.face; if (typeof pkActorSync === "function") { pkActorSync(g, "horror", t, { cool: "cool", attack: "strike1" }); const ts = W._thSeen || (W._thSeen = []); if (t.state === "chase" && ts[k] !== "chase") pkKitAct(g, "horror", "emote"); ts[k] = t.state; } } }); /* FEEL-A2: a threat that catches someone strikes, one that spots someone rears up */
    W.itemMeshes.forEach((m, k) => { const q = S.items[k]; m.visible = !(q.key && q.taken) && !q.home; m.position.set(O.x + q.x, O.y + q.y + 0.3, O.z + q.z); });
    let on = 0; for (const L2 of W.lamps) { L2.light.intensity = 1.2 * S.lampLevel(L2.cell); if (L2.light.intensity > 0) on++; } W.drawn.lamps = on;
    if (W.light) W.light.intensity = p.light && p.battery > 0 ? 2.4 : 0;
    if (hud) hud.textContent = W.hudText(); };
  if (stage && stage.loop) stage.loop((dt) => W.step(dt));
  W.remove = () => { if (hud) hud.remove(); if (typeof window !== "undefined" && window.removeEventListener) window.removeEventListener("keydown", onKey); W.setInside(false); };
  return W;
}
