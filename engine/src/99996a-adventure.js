/* ---------- the open-air adventure kit (front K, round 1) ----------
   Kit 2 of docs/loop/market.md: an adventure in the open air. Climb what is meant to be climbed with a stamina wheel, open a glider
   in the air and cover about three times the height in distance, things that burn, soak, blow and conduct, small puzzle rooms with
   one idea each, and something to find every 100 to 200 m. Original content only: the glider, the rooms, the reward chests and the
   look are the engine's own; no other game's names, shapes, items, rooms or music.
   The cores (pkStamina, pkGlide, pkElements, pkRoomNew, pkRoomSolve, pkRoomStep) are plain functions with no three.js in them, so a test
   loads this file alone and runs them; pkAdventureWorld joins them to a world. */
const PKA_CL = (v, a, b) => Math.max(a, Math.min(b, v));

/** The stamina wheel: drains while climbing (faster on a leap), gliding and sprint-swimming, refills on the ground. At empty the hero lets
    go and cannot climb or glide until it has come back to a third. o: { max, climb, leap, glide, regen, regenAir } (per second). */
function pkStamina(o = {}) {
  const max = o.max || 1, st = { value: max, max, tired: false };
  st.step = (dt, s = {}) => { let d = 0;
    if (s.climbing) d -= (o.climb ?? 0.11) * dt * (s.climbV > 0 ? 1 : s.climbV < 0 ? 0.35 : 0.6);
    if (s.leap) d -= o.leap ?? 0.16;
    if (s.gliding) d -= (o.glide ?? 0.055) * dt;
    if (!s.climbing && !s.gliding) d += (s.grounded ? o.regen ?? 0.42 : o.regenAir ?? 0) * dt;
    st.value = PKA_CL(st.value + d, 0, max); if (st.value <= 0) st.tired = true; else if (st.tired && st.value >= max / 3) st.tired = false; return st; };
  st.can = () => !st.tired && st.value > 0;
  return st;
}

/** The glider: opened by holding jump while falling at least o.minFall above the ground; it holds the fall to o.fall m/s and carries the
    hero forward at o.speed m/s, so the distance is about speed / fall times the height (6.9 / 2.2 = 3.1). Steered by the walk keys toward
    where the camera points; an updraft (over fire) lifts it, a wind pushes it. It closes on the ground, in water, at empty stamina, or when
    jump is let go for o.letGo seconds. step(body, dt, { want, wx, wz, faceX, faceZ, ground, lift, windX, windZ, stamina }) */
function pkGlide(o = {}) {
  const speed = o.speed || 6.9, fall = o.fall || 2.2, g = { open: false, t: 0, flown: 0, opened: 0 };
  g.step = (b, dt, s = {}) => {
    const above = b.y - (s.ground ?? -1e9), can = !s.stamina || s.stamina.can();
    if (!g.open && s.want && !b.onGround && b.vy < 0.5 && above > (o.minFall ?? 1.6) && can) { g.open = true; g.t = 0; g.opened++; }
    if (g.open && (b.onGround || !s.want || !can || s.swimming || above < 0.15)) { g.open = false; }
    if (!g.open) return g;
    g.t += dt; const l = Math.hypot(s.wx || 0, s.wz || 0), fx = l > 0.1 ? s.wx / l : s.faceX ?? 0, fz = l > 0.1 ? s.wz / l : s.faceZ ?? 1, k = Math.min(1, dt * 3.2);
    const tx = fx * speed + (s.windX || 0), tz = fz * speed + (s.windZ || 0); b.vx += (tx - b.vx) * k; b.vz += (tz - b.vz) * k;
    const lift = s.lift || 0; if (lift > 0) b.vy = Math.min(lift * 4, b.vy + lift * 9 * dt); else b.vy += (-fall - b.vy) * Math.min(1, dt * 5);
    g.flown += Math.hypot(b.vx, b.vz) * dt; return g; };
  return g;
}

/** Things that burn, soak, blow and conduct, on a grid of cells (o.cell metres). kindAt(x, z): "grass" | "wood" | "stone" | "water" |
    "metal" | "air". Fire passes to a touching grass cell in o.grass s (0.7) and to wood in o.wood s (2.2); grass burns o.grassBurn s, wood
    o.woodBurn s, then is ash; water never burns and puts out a fire put into it; a burning cell lifts a glider above it (updraft). A spark
    passes through touching metal at once and reaches every switch on the chain. The rules are a small table, read per cell. */
const PKA_FUEL = { grass: { catch: 0.7, burn: 3.5 }, wood: { catch: 2.2, burn: 9 }, dry: { catch: 0.4, burn: 2.5 } };
function pkElements(o = {}) {
  const c = o.cell || 2, kindAt = o.kindAt || (() => "stone"), cells = new Map(), key = (i, j) => i + "," + j, E = { cells, burned: 0, t: 0, windX: o.windX || 0, windZ: o.windZ || 0 };
  const ix = (v) => Math.floor(v / c), cell = (i, j) => { const k = key(i, j); let q = cells.get(k); if (!q) { q = { i, j, kind: kindAt((i + 0.5) * c, (j + 0.5) * c), fire: 0, heat: 0, ash: false, wet: 0 }; cells.set(k, q); } return q; };
  E.at = (x, z) => cell(ix(x), ix(z));
  /** set fire to the cell at x, z: false when it cannot burn (stone, water, metal, ash) or is wet */
  E.ignite = (x, z) => { const q = E.at(x, z); if (!PKA_FUEL[q.kind] || q.ash || q.wet > 0) return false; if (q.fire <= 0) q.fire = 1e-6; return true; };
  E.douse = (x, z, r = c) => { let n = 0; for (let i = ix(x - r); i <= ix(x + r); i++) for (let j = ix(z - r); j <= ix(z + r); j++) { const q = cell(i, j); if (q.fire > 0) n++; q.fire = 0; q.heat = 0; q.wet = 6; } return n; };
  E.burning = () => [...cells.values()].filter((q) => q.fire > 0);
  E.step = (dt) => { E.t += dt; const lit = E.burning();
    for (const q of lit) { const fu = PKA_FUEL[q.kind]; q.fire += dt; if (q.fire >= fu.burn) { q.fire = 0; q.ash = true; E.burned++; continue; }
      const wi = Math.sign(E.windX), wj = Math.sign(E.windZ);
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = cell(q.i + di, q.j + dj), nf = PKA_FUEL[n.kind]; if (!nf || n.ash || n.fire > 0) continue; if (n.wet > 0) { n.wet -= dt; continue; } const down = di === wi && wi !== 0 || dj === wj && wj !== 0 ? 1.8 : 1; n.heat += dt * down; if (n.heat >= nf.catch) n.fire = 1e-6; } }
    for (const q of cells.values()) if (q.wet > 0 && q.fire <= 0) q.wet = Math.max(0, q.wet - dt * 0.2); return E; };
  /** the lift over a fire at x, z (0 to 1): what a glider rides up on */
  E.updraft = (x, z) => { let best = 0; for (const q of E.burning()) { const d = Math.hypot((q.i + 0.5) * c - x, (q.j + 0.5) * c - z); if (d < c * 1.6) best = Math.max(best, 1 - d / (c * 1.6)); } return best; };
  /** a spark at x, z: the set of metal cells it reaches through touching metal (each a "i,j" key) */
  E.spark = (x, z) => { const start = E.at(x, z); if (start.kind !== "metal") return new Set(); const seen = new Set([key(start.i, start.j)]), todo = [start];
    while (todo.length) { const q = todo.pop(); for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = cell(q.i + di, q.j + dj), k = key(n.i, n.j); if (n.kind === "metal" && !seen.has(k)) { seen.add(k); todo.push(n); } } } return seen; };
  /** wind pushes a light thing (mass under o.light kg) or a glider: the push in m/s for a mass */
  E.push = (mass = 1) => (mass > (o.light ?? 30) ? [0, 0] : [E.windX, E.windZ]);
  E.set = (x, z, kind) => { const q = E.at(x, z); q.kind = kind; q.fire = 0; q.heat = 0; q.ash = false; return q; };
  return E;
}

/* ---------- puzzle rooms: one idea each, on a grid of 2 m cells ----------
   A room is { mech, w, d, ... } in cells, with the hero entering at (door) and the reward chest behind the goal. The same rules as the server
   (src/lib/kits/rooms.ts): the server makes the room and proves it can be solved; the engine builds it, runs it and can solve it itself. */
const PKA_DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
/** Reads a room the server made into a running state. */
function pkRoomNew(def) { const r = JSON.parse(JSON.stringify(def)); r.solved = false; r.t = 0; r.events = []; if (r.mech === "platforms") r.phase = 0; return r; }
const pkaFree = (r, x, z, skip = -1) => x >= 0 && z >= 0 && x < r.w && z < r.d && !(r.walls || []).some((p) => p[0] === x && p[1] === z) && !(r.crates || []).some((p, i) => i !== skip && p[0] === x && p[1] === z) && !(r.pit && z >= r.pit[0] && z <= r.pit[1]);
/** Can the hero walk from a to b without passing through crates, walls or the pit (a flood over cells) */
function pkaReach(r, a, b) { const seen = new Set([a[0] + "," + a[1]]), todo = [a]; while (todo.length) { const [x, z] = todo.pop(); if (x === b[0] && z === b[1]) return true; for (const [dx, dz] of PKA_DIRS) { const nx = x + dx, nz = z + dz, k = nx + "," + nz; if (!seen.has(k) && pkaFree(r, nx, nz)) { seen.add(k); todo.push([nx, nz]); } } } return false; }
/** The beam from the lamp, mirror by mirror: the cells it lights and whether it reaches the crystal. A mirror's turn (0 to 3) sends a beam
    arriving along +x to +z, -x, -z, +x... in turn: ( "/" or "\" style with two blank turns that let it pass). */
function pkaBeam(r) { let [x, z] = r.lamp.at, [dx, dz] = r.lamp.dir, lit = [], hit = false; for (let n = 0; n < r.w * r.d * 2; n++) { x += dx; z += dz; if (x < 0 || z < 0 || x >= r.w || z >= r.d) break; if ((r.walls || []).some((p) => p[0] === x && p[1] === z)) break; lit.push([x, z]);
    if (r.crystal[0] === x && r.crystal[1] === z) { hit = true; break; } const m = (r.mirrors || []).find((q) => q.at[0] === x && q.at[1] === z); if (m) { const t = ((m.turn % 4) + 4) % 4; if (t === 0) [dx, dz] = [dz, dx]; else if (t === 1) [dx, dz] = [-dz, -dx]; else if (t === 2) break; /* edge on: the light stops */ } }
  return { lit, hit }; }
/** A fuel or metal line: from a source through touching cells of that kind (crates count as their kind) to the target */
function pkaLine(r, kind) { const cells = new Map(); for (const p of r.line || []) cells.set(p[0] + "," + p[1], true); for (const p of r.crates || []) cells.set(p[0] + "," + p[1], true); const seen = new Set(), todo = [r.source]; seen.add(r.source[0] + "," + r.source[1]);
  while (todo.length) { const [x, z] = todo.pop(); for (const [dx, dz] of PKA_DIRS) { const nx = x + dx, nz = z + dz, k = nx + "," + nz; if (nx === r.target[0] && nz === r.target[1]) return true; if (!seen.has(k) && cells.has(k)) { seen.add(k); todo.push([nx, nz]); } } } return false; }
/** Is the room solved in this state */
function pkaDone(r) { if (r.mech === "plates") return r.plates.every((p) => r.crates.some((c) => c[0] === p[0] && c[1] === p[1]));
  if (r.mech === "beams") return pkaBeam(r).hit; if (r.mech === "burn" || r.mech === "chain") return pkaLine(r); if (r.mech === "platforms") return !!r.across; return false; }
/** Proves a room can be solved and gives the moves: a breadth-first search over pushes (plates, burn, chain) or turns (beams); for the
    platforms, that the platform's ends meet both ledges and waits long enough at each to step on and off. null when it cannot be solved. */
function pkRoomSolve(def, limit = 20000) { const r = JSON.parse(JSON.stringify(def));
  if (r.mech === "beams") { const n = r.mirrors.length, total = 4 ** n; for (let c = 0; c < total; c++) { let v = c; const turns = []; for (let i = 0; i < n; i++) { turns.push(v % 4); v = Math.floor(v / 4); } r.mirrors.forEach((m, i) => (m.turn = turns[i])); if (pkaBeam(r).hit) { const moves = []; def.mirrors.forEach((m, i) => { let k = ((turns[i] - m.turn) % 4 + 4) % 4; while (k-- > 0) moves.push({ turn: i }); }); return moves; } } return null; }
  if (r.mech === "platforms") { const p = r.platform; return p && p.ends && p.ends[0] <= r.pit[0] - 1 && p.ends[1] >= r.pit[1] + 1 && p.wait >= 1 && p.speed > 0 ? [{ ride: true }] : null; }
  const start = { hero: r.door, crates: r.crates }, sig = (s) => s.hero.join(",") + "|" + s.crates.map((c) => c.join(",")).sort().join(";");
  const seen = new Set([sig(start)]), q = [{ s: start, moves: [] }];
  while (q.length && seen.size < limit) { const { s, moves } = q.shift(); const st = { ...r, crates: s.crates }; if (pkaDone(st)) return moves;
    s.crates.forEach((c, i) => { for (const [dx, dz] of PKA_DIRS) { const stand = [c[0] - dx, c[1] - dz], to = [c[0] + dx, c[1] + dz]; if (!pkaFree(st, stand[0], stand[1], -1) || !pkaFree(st, to[0], to[1], i)) continue;
        if (!pkaReach({ ...st }, s.hero, stand)) continue; const crates = s.crates.map((q2, j) => (j === i ? to : q2)), ns = { hero: c.slice(), crates }, k = sig(ns); if (seen.has(k)) continue; seen.add(k); q.push({ s: ns, moves: [...moves, { push: i, dir: [dx, dz], stand }] }); } }); }
  return null; }
/** Runs a room: act({ push, dir } | { turn } | { ride }) and the clock; sets solved and opens the chest when done */
function pkRoomStep(r, dt, act) {
  r.t += dt;
  if (act && act.push != null) { const c = r.crates[act.push], to = [c[0] + act.dir[0], c[1] + act.dir[1]]; if (pkaFree(r, to[0], to[1], act.push)) { r.crates[act.push] = to; r.events.push("push"); } }
  if (act && act.turn != null) { r.mirrors[act.turn].turn = (r.mirrors[act.turn].turn + 1) % 4; r.events.push("turn"); }
  if (r.mech === "platforms") { const p = r.platform, T = (p.ends[1] - p.ends[0]) / p.speed, cyc = 2 * (T + p.wait); const u = r.t % cyc; r.phase = u < p.wait ? 0 : u < p.wait + T ? (u - p.wait) / T : u < 2 * p.wait + T ? 1 : 1 - (u - 2 * p.wait - T) / T; r.platZ = p.ends[0] + (p.ends[1] - p.ends[0]) * r.phase; if (act && act.ride && r.phase >= 1) r.across = true; }
  if (!r.solved && pkaDone(r)) { r.solved = true; r.events.push("solved"); }
  return r;
}

/* ---------- the world: joins the cores to a playable world ----------
   o: { kit, ctl, H, bp, scene, stage, camera, hero, phys }. bp.adventure comes from the server (src/lib/kits/index.ts): { climb, wind,
   pois: [{ kind, name, x, z, y, r, room }], rooms: [room] }. The glider steers through the controller's airHook; climbing is limited to the
   land's own cliffs by the controller's canClimb (set where the world makes the controller). Returns { stamina, glide, elements, pois,
   rooms, state, enter(i), leave(), inRoom }. */
/* POLISH-A: a puzzle room's door in the world's own look: frame in its wall or rock colour, lintel in its roof colour, a wooden leaf, a lamp
   in its accent; every colour through the kit tint (pksKitColor), so a candy world gets a pastel door and a gothic one a dark door. */
function pkaDoorLook(bp) { const P = (bp && bp.palette) || {}, k = (c) => (typeof pksKitColor === "function" ? pksKitColor(c, bp) : c);
  return { frame: k(P.wall || P.rock || "#9a948a"), lintel: k(P.roof || P.rock || "#7d766c"), leaf: k(P.wood || "#7a5a3a"), lamp: k(P.accent || "#ffd27a"), art: (bp && bp.style && bp.style.art) || "" }; }
/* POLISH-A: the map a viewpoint fills: every place in 0 to 1 across the land (found or not, once a viewpoint is reached; only the found ones
   before), and the hero. What the map screen draws, and what a test reads. */
function pkaMapView(adv, body, half) { const S = (v) => Math.max(0, Math.min(1, (v + half) / (2 * half)));
  return { open: !!adv.mapOpen, revealed: !!adv.revealed, places: adv.pois.filter((p) => adv.revealed || p.found).map((p) => ({ kind: p.kind, name: p.name, found: !!p.found, u: S(p.x), v: S(p.z) })), hero: body ? { u: S(body.x), v: S(body.z) } : null }; }
const PKA_MAP_ICON = { viewpoint: "\u25B2", camp: "\u2668", room: "\u25A3", foes: "\u2694", peak: "\u2726" };

function pkAdventureWorld(o) {
  const { ctl, H, bp, scene, phys } = o, A = bp.adventure || {}, inp = ctl.input, body = ctl.body, st = pkStamina(), gl = pkGlide(), T3 = typeof THREE !== "undefined";
  const surf = (bp.terrain && bp.terrain.surface && bp.terrain.surface.ground) || "", wl = bp.water && bp.water.level != null ? bp.water.level : -1e9;
  const hasPlants = /grass|moss|meadow|leaf|heath|paddy|lawn|field|forest|jungle/i.test(surf) || (bp.vegetation || []).length > 0 && !/sand|dust|regolith|rock|stone|snow|ice|metal|deck|asphalt|tile/i.test(surf);
  const trees = []; for (const v of bp.vegetation || []) if (/tree|palm|pine|bush/i.test((v.family || "") + " " + (v.kind || ""))) for (const sp of v.spots || []) trees.push([sp[0], sp[1]]);
  const fuel = (x, z) => { if (H(x, z) < wl) return "water"; const near = (bp.props || []).find((q) => Math.hypot(q.x - x, q.z - z) < 1.2); if (near) { const t = (near.kind || "") + " " + (near.name || ""); return /crate|barrel|fence|log|cart|hut|stall|wood/i.test(t) ? "wood" : /chain|pipe|rail|metal|iron|steel|anvil/i.test(t) ? "metal" : "stone"; } if (trees.some((t) => Math.hypot(t[0] - x, t[1] - z) < 1.3)) return "wood"; return hasPlants ? "grass" : "stone"; };
  const el = pkElements({ cell: 2, kindAt: fuel, windX: (A.wind || [0, 0])[0], windZ: (A.wind || [0, 0])[1] });
  const adv = { stamina: st, glide: gl, elements: el, pois: (A.pois || []).map((p) => ({ ...p, found: false })), rooms: [], inRoom: -1, revealed: false, mapOpen: false, life: o.life || null, state: { climbs: 0, glides: 0, flames: 0, opened: 0, burnedFoes: 0, heroBurns: 0, maps: 0 } };
  adv.doorLook = pkaDoorLook(bp);
  const mat = (c, x = {}) => (T3 ? new THREE.MeshStandardMaterial({ color: (typeof pksKitColor === "function" ? pksKitColor(c, bp) : c), roughness: 0.85, ...x }) : null);
  const box = (w, h, d, m, x, y, z, solid) => { if (!T3 || !scene) return null; const k = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); k.position.set(x, y, z); k.castShadow = true; k.receiveShadow = true; scene.add(k); if (solid && phys && phys.add) { k.updateMatrixWorld(true); phys.add(k); } return k; };
  /* the stamina wheel: a ring beside the hero, seen only while not full */
  const ui = typeof document !== "undefined" && document.createElement ? document.createElement("div") : null;
  if (ui) { ui.className = "pk-stamina"; ui.style.cssText = "position:absolute;left:50%;top:56%;width:34px;height:34px;margin-left:46px;border-radius:50%;pointer-events:none;opacity:0;transition:opacity .25s;z-index:6"; const host = (o.stage && o.stage.renderer && o.stage.renderer.domElement && o.stage.renderer.domElement.parentNode) || document.body; if (host && host.appendChild) host.appendChild(ui); }
  const wheel = () => { if (!ui) return; const v = st.value / st.max, col = st.tired ? "#e2533b" : v < 0.3 ? "#f2b13b" : "#7fe08a"; ui.style.opacity = v < 0.999 ? "1" : "0"; ui.style.background = `conic-gradient(${col} ${Math.round(v * 360)}deg, rgba(0,0,0,.35) 0)`; };
  /* POLISH-A: the map screen. A viewpoint tower, once climbed, opens it and fills it with every place; M opens and shuts it after that */
  const mapHalf = bp.size ? bp.size / 2 : 300; let mapEl = null;
  const drawMap = () => { if (typeof document === "undefined" || !document.createElement) return; if (!mapEl) { mapEl = document.createElement("div"); mapEl.className = "pk-adv-map"; mapEl.style.cssText = "position:absolute;left:50%;top:50%;width:min(70vmin,560px);height:min(70vmin,560px);transform:translate(-50%,-50%);background:rgba(28,36,30,.86);border:2px solid rgba(240,226,190,.7);border-radius:14px;z-index:9;pointer-events:none;font:12px system-ui,sans-serif;color:#f4ead2;display:none"; const host = (o.stage && o.stage.renderer && o.stage.renderer.domElement && o.stage.renderer.domElement.parentNode) || document.body; if (host && host.appendChild) host.appendChild(mapEl); }
    if (!adv.mapOpen) { mapEl.style.display = "none"; return; } const V = pkaMapView(adv, body, mapHalf); mapEl.style.display = "block";
    mapEl.innerHTML = `<div style="position:absolute;left:12px;top:8px;font-weight:600">Map</div><div style="position:absolute;right:12px;top:8px;opacity:.7">M to close</div>` + V.places.map((q) => `<div title="${q.name}" style="position:absolute;left:${(q.u * 100).toFixed(1)}%;top:${(q.v * 100).toFixed(1)}%;transform:translate(-50%,-50%);font-size:18px;opacity:${q.found ? 0.55 : 1};color:${q.kind === "foes" ? "#ff8a7a" : q.kind === "room" ? "#9fdcff" : "#ffe9a0"}">${PKA_MAP_ICON[q.kind] || "\u2022"}</div>`).join("") + (V.hero ? `<div style="position:absolute;left:${(V.hero.u * 100).toFixed(1)}%;top:${(V.hero.v * 100).toFixed(1)}%;width:10px;height:10px;margin:-5px 0 0 -5px;border-radius:50%;background:#fff;box-shadow:0 0 0 3px rgba(255,255,255,.35)"></div>` : ""); };
  adv.openMap = (on = !adv.mapOpen) => { if (on && !adv.revealed && !adv.pois.some((p) => p.found)) return false; if (on && !adv.mapOpen) adv.state.maps++; adv.mapOpen = !!on; drawMap(); return adv.mapOpen; };
  adv.map = () => pkaMapView(adv, body, mapHalf);
  /* POLISH-A: fire hurts. Twice a second every burning cell scorches the foes and the hero standing in it (a foe takes 6, the hero one blow) */
  let burnT = 0; const foeList = () => { const L = adv.life; const f = L && (typeof L.foes === "function" ? L.foes() : L.foes); return Array.isArray(f) ? f : []; };
  adv.burn = () => { const lit = el.burning(); if (!lit.length) return; const c = 2, near = (x, z, r) => lit.some((q) => Math.hypot((q.i + 0.5) * c - x, (q.j + 0.5) * c - z) < r);
    for (const f of foeList()) if (f && f.alive && near(f.x, f.z, 1.7) && f.hurt) { f.hurt(6, f.x, f.z, false, { fire: true }); adv.state.burnedFoes++; }
    if (body && adv.inRoom < 0 && near(body.x, body.z, 1.3)) { const L = adv.life, h = o.hurtHero || (L && L.hurtHero); if (h) h(6); adv.state.heroBurns++; } };
  /* the glider: a fabric wing over the hero's head while open */
  let wing = null; if (T3 && scene) { const sh = new THREE.Shape(); sh.moveTo(-1.6, 0); sh.quadraticCurveTo(0, 0.55, 1.6, 0); sh.lineTo(1.2, -0.25); sh.quadraticCurveTo(0, 0.15, -1.2, -0.25); sh.lineTo(-1.6, 0); wing = new THREE.Mesh(new THREE.ShapeGeometry(sh), new THREE.MeshStandardMaterial({ color: A.wingColor || "#e8d9b4", side: THREE.DoubleSide, roughness: 0.8 })); wing.visible = false; scene.add(wing); }
  const faceY = () => { const f = o.hero || ctl.character; return f && f.group ? f.group.rotation.y : ctl.yaw || 0; };
  ctl.airHook = (b, dt, w) => { if (adv.inRoom >= 0 || ctl.climbing) return null; const p = { x: b.x, y: b.y, z: b.z, vx: b.vx, vy: b.vy, vz: b.vz, onGround: b.onGround }, fy = faceY(), was = gl.open;
    gl.step(p, dt, { want: inp.down && inp.down("Space"), wx: w ? w.x : 0, wz: w ? w.z : 0, faceX: Math.sin(fy), faceZ: Math.cos(fy), ground: H(b.x, b.z), lift: el.updraft(b.x, b.z), windX: el.windX * 0.4, windZ: el.windZ * 0.4, stamina: st, swimming: ctl.swimming });
    if (gl.open && !was) adv.state.glides++; return gl.open ? { mx: p.vx, mz: p.vz, vy: p.vy } : null; };
  /* the places to find: a marker each, by kind; a viewpoint, once reached, lights a beacon over every other place */
  const beacons = [];
  for (const p of adv.pois) { if (!T3 || !scene) break; const y = H(p.x, p.z), stone = mat("#9a948a"), wood = mat("#7a5a3a");
    if (p.kind === "viewpoint") { box(2.2, 9, 2.2, stone, p.x, y + 4.5, p.z, true); box(4, 0.4, 4, wood, p.x, y + 9.2, p.z, true); for (let k = 0; k < 9; k++) box(1.2, 0.3, 1.2, wood, p.x + 1.7 * Math.cos(k * 0.75), y + 0.5 + k, p.z + 1.7 * Math.sin(k * 0.75), true); /* a stair winding up */ }
    else if (p.kind === "camp") { const f = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.9, 6), new THREE.MeshBasicMaterial({ color: "#ff8a3a" })); f.position.set(p.x, y + 0.45, p.z); scene.add(f); for (let k = 0; k < 7; k++) box(0.35, 0.25, 0.35, stone, p.x + 0.8 * Math.cos(k * 0.9), y + 0.12, p.z + 0.8 * Math.sin(k * 0.9)); const tent = new THREE.Mesh(new THREE.ConeGeometry(1.6, 2.2, 4), mat("#c9b48a")); tent.position.set(p.x + 3, y + 1.1, p.z + 1); scene.add(tent); }
    else if (p.kind === "room") { const L = pkaDoorLook(bp), fm = mat(L.frame), lm = mat(L.lintel), lf = mat(L.leaf), flat = /^(lowpoly|voxel|pixel)$/.test(L.art);
      box(1, 3.6, 1, fm, p.x - 1.7, y + 1.8, p.z, true); box(1, 3.6, 1, fm, p.x + 1.7, y + 1.8, p.z, true); box(4.6, 0.7, 1.3, lm, p.x, y + 3.95, p.z, true); box(4.9, 0.2, 1.5, lm, p.x, y + 4.4, p.z); /* the frame and a lintel with a cap */
      box(1.2, 0.3, 1.2, lm, p.x - 1.7, y + 0.15, p.z); box(1.2, 0.3, 1.2, lm, p.x + 1.7, y + 0.15, p.z); /* plinths */
      const leaf = box(2.3, 3.1, 0.18, lf, p.x, y + 1.6, p.z - 0.2); if (leaf && flat && leaf.material) leaf.material.flatShading = true; for (const dy of [0.7, 2.5]) box(2.35, 0.12, 0.24, mat("#3a3632", { metalness: 0.6, roughness: 0.4 }), p.x, y + dy, p.z - 0.22); /* a wooden door with two iron bands */
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), new THREE.MeshStandardMaterial({ color: L.lamp, emissive: L.lamp, emissiveIntensity: 1.2 })); lamp.position.set(p.x, y + 3.45, p.z - 0.75); scene.add(lamp); p.door = { leaf, look: L }; }
    else if (p.kind === "foes") { box(0.15, 4, 0.15, wood, p.x, y + 2, p.z); const fl = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.8), new THREE.MeshStandardMaterial({ color: "#8a2a24", side: THREE.DoubleSide })); fl.position.set(p.x + 0.7, y + 3.5, p.z); scene.add(fl); }
    else if (p.kind === "peak") { const s = new THREE.Mesh(new THREE.OctahedronGeometry(0.45), new THREE.MeshStandardMaterial({ color: "#ffe9a0", emissive: "#ffcc55", emissiveIntensity: 0.8 })); s.position.set(p.x, y + 1.2, p.z); scene.add(s); p.mesh = s; }
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 60, 6, 1, true), new THREE.MeshBasicMaterial({ color: "#bfe8ff", transparent: true, opacity: 0.22, depthWrite: false })); b.position.set(p.x, y + 30, p.z); b.visible = false; scene.add(b); beacons.push(b); }
  /* the puzzle rooms: built off the land, entered by a door in the rock; cells of 2 m */
  const half = bp.size ? bp.size / 2 : 300, C = 2;
  (A.rooms || []).forEach((def, i) => { const r = pkRoomNew(def), ox = half + 160 + i * 40, oz = 0, oy = 120; r.o = { x: ox, y: oy, z: oz }; r.cell = (x, z) => [ox + (x - r.w / 2 + 0.5) * C, oz + (z + 0.5) * C];
    r.entry = adv.pois.find((p) => p.room === def.id) || null; r.meshes = { crates: [], mirrors: [] };
    if (T3 && scene) { const floor = mat(r.mech === "burn" ? "#5a4636" : r.mech === "chain" ? "#4a5560" : "#6a6f78"), wall = mat("#8d8a84"), W = r.w * C, D = r.d * C;
      box(W + 2, 1, D + 2, floor, ox, oy - 0.5, oz + D / 2, true); box(W + 2, 6, 1, wall, ox, oy + 3, oz - 0.5, true); box(W + 2, 6, 1, wall, ox, oy + 3, oz + D + 0.5, true); box(1, 6, D + 2, wall, ox - W / 2 - 0.5, oy + 3, oz + D / 2, true); box(1, 6, D + 2, wall, ox + W / 2 + 0.5, oy + 3, oz + D / 2, true);
      const light = new THREE.PointLight("#fff2d0", 30, 40); light.position.set(ox, oy + 5, oz + D / 2); scene.add(light);
      for (const wv of r.walls || []) { const [x, z] = r.cell(wv[0], wv[1]); box(C, 2.4, C, wall, x, oy + 1.2, z, true); }
      for (const pl of r.plates || []) { const [x, z] = r.cell(pl[0], pl[1]); box(1.6, 0.12, 1.6, mat("#c9a640", { metalness: 0.5 }), x, oy + 0.06, z); }
      for (const c of r.crates || []) { const [x, z] = r.cell(c[0], c[1]); r.meshes.crates.push(box(1.7, 1.7, 1.7, mat(r.mech === "chain" ? "#9aa4ad" : "#8a6238", r.mech === "chain" ? { metalness: 0.7, roughness: 0.4 } : {}), x, oy + 0.85, z, true)); }
      for (const ln of r.line || []) { const [x, z] = r.cell(ln[0], ln[1]); box(1.8, 0.2, 1.8, mat(r.mech === "chain" ? "#a8b0b8" : "#b89a5a", r.mech === "chain" ? { metalness: 0.8, roughness: 0.3 } : {}), x, oy + 0.1, z); }
      if (r.source) { const [x, z] = r.cell(r.source[0], r.source[1]); box(1.2, 1.2, 1.2, mat(r.mech === "chain" ? "#d8c040" : "#6a3a2a", r.mech === "chain" ? { emissive: "#806010" } : {}), x, oy + 0.6, z); if (r.mech === "burn") { const f = new THREE.Mesh(new THREE.ConeGeometry(0.4, 1, 6), new THREE.MeshBasicMaterial({ color: "#ff8a3a" })); f.position.set(x, oy + 1.6, z); scene.add(f); } }
      if (r.target) { const [x, z] = r.cell(r.target[0], r.target[1]); r.meshes.target = box(r.mech === "burn" ? 1.9 : 0.8, r.mech === "burn" ? 3 : 1.2, r.mech === "burn" ? 0.4 : 0.8, mat(r.mech === "burn" ? "#7a5530" : "#556070"), x, oy + (r.mech === "burn" ? 1.5 : 0.6), z, r.mech === "burn"); }
      if (r.lamp) { const [x, z] = r.cell(r.lamp.at[0] + 0.5, r.lamp.at[1]); box(0.6, 0.6, 0.6, mat("#fff1b0", { emissive: "#ffe066", emissiveIntensity: 1 }), x, oy + 1.2, z); }
      for (const m of r.mirrors || []) { const [x, z] = r.cell(m.at[0], m.at[1]), g = new THREE.Group(); g.position.set(x, oy + 1.2, z); const pane = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.6, 0.12), mat("#cfe6f2", { metalness: 0.9, roughness: 0.1 })); g.add(pane); scene.add(g); r.meshes.mirrors.push(g); }
      if (r.crystal) { const [x, z] = r.cell(r.crystal[0], r.crystal[1]); r.meshes.crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.6), mat("#7fd8ff", { emissive: "#205a80" })); r.meshes.crystal.position.set(x, oy + 1.2, z); scene.add(r.meshes.crystal); }
      if (r.pit) { const [, z0] = r.cell(0, r.pit[0]), [, z1] = r.cell(0, r.pit[1]); const lava = new THREE.Mesh(new THREE.PlaneGeometry(W, z1 - z0 + C), new THREE.MeshBasicMaterial({ color: "#2a0d08" })); lava.rotation.x = -Math.PI / 2; lava.position.set(ox, oy + 0.02, (z0 + z1) / 2); scene.add(lava); r.meshes.plat = box(3, 0.5, 3, mat("#b8a07a"), ox + (r.platform.x - r.w / 2 + 0.5) * C, oy + 0.25, oz + (r.platform.ends[0] + 0.5) * C); }
      { const [x, z] = r.cell(r.chest[0], r.chest[1]); r.meshes.chest = box(1.4, 0.9, 1, mat("#7a4a20"), x, oy + 0.45, z); r.meshes.lid = box(1.45, 0.25, 1.05, mat("#c8a040", { metalness: 0.5 }), x, oy + 1.0, z); } }
    adv.rooms.push(r); });
  const cellOf = (r, x, z) => [Math.round((x - r.o.x) / C + r.w / 2 - 0.5), Math.round((z - r.o.z) / C - 0.5)];
  adv.enter = (i) => { const r = adv.rooms[i]; if (!r) return false; adv.inRoom = i; const [x, z] = r.cell(r.door[0], r.door[1]); ctl.place(x, r.o.y + 0.6, z, 0); return true; };
  adv.leave = () => { const r = adv.rooms[adv.inRoom]; adv.inRoom = -1; if (r && r.entry) ctl.place(r.entry.x, H(r.entry.x, r.entry.z) + 0.6, r.entry.z + 3, 0); };
  let push = { t: 0, crate: -1, dir: null }, wasClimb = false, leapWas = false;
  adv.step = (dt) => { if (!body) return; const climbing = !!ctl.climbing, space = !!(inp.down && inp.down("Space")), leap = climbing && space && !leapWas; leapWas = space;
    if (climbing && !wasClimb) adv.state.climbs++; wasClimb = climbing;
    st.step(dt, { climbing, climbV: ctl.climbV || 0, leap, gliding: gl.open, grounded: body.onGround && !climbing });
    if (typeof pkMotionKit === "function") { pkMotionHold(ctl, "adventure", "glide", !!gl.open); pkMotionHold(ctl, "adventure", "climbSide", climbing && Math.abs(ctl.climbV || 0) < 0.3 && (ctl.moving || 0) > 0.3); } /* front MOTION: wings out in the glide, hand over hand along the wall */
    if (climbing && !st.can() && ctl.letGo) ctl.letGo();
    const fy = faceY(); if (wing) { wing.visible = gl.open; if (gl.open) { wing.position.set(body.x, body.y + 2.35, body.z); wing.rotation.set(-Math.PI / 2, 0, -fy); } }
    if (adv.inRoom < 0) {
      if (inp.hit && inp.hit("KeyQ")) { if (typeof pkMotionKit === "function") pkMotionKit(ctl, "adventure", "fire"); if (el.ignite(body.x + Math.sin(fy) * 2.2, body.z + Math.cos(fy) * 2.2)) adv.state.flames++; }
      el.step(dt); burnT += dt; if (burnT >= 0.5) { burnT -= 0.5; adv.burn(); }
      if (inp.hit && inp.hit("KeyM")) adv.openMap(); else if (adv.mapOpen) drawMap();
      for (const p of adv.pois) if (!p.found && Math.hypot(p.x - body.x, p.z - body.z) < (p.r || 4)) { p.found = true; if (p.kind === "viewpoint") { const first = !adv.revealed; adv.revealed = true; beacons.forEach((b) => (b.visible = true)); if (first) adv.openMap(true); } if (p.mesh) p.mesh.visible = false; }
      for (let i = 0; i < adv.rooms.length; i++) { const e = adv.rooms[i].entry; if (e && Math.hypot(e.x - body.x, e.z - body.z) < 2.6 && inp.hit && inp.hit("KeyE")) { if (typeof pkMotionKit === "function") pkMotionKit(ctl, "adventure", "open"); adv.enter(i); } }
    } else { const r = adv.rooms[adv.inRoom], [cx, cz] = cellOf(r, body.x, body.z), w = inp.walk ? inp.walk(o.camera) : { x: 0, z: 0 };
      /* walking into a crate from the next cell for a quarter of a second pushes it one cell */
      let want = -1, dir = null; if (Math.hypot(w.x, w.z) > 0.5) { const ax = Math.abs(w.x) > Math.abs(w.z), d = ax ? [Math.sign(w.x), 0] : [0, Math.sign(w.z)]; want = (r.crates || []).findIndex((c) => c[0] === cx + d[0] && c[1] === cz + d[1]); dir = d; }
      if (want >= 0 && push.crate === want && push.dir && push.dir[0] === dir[0] && push.dir[1] === dir[1]) push.t += dt; else push = { t: 0, crate: want, dir };
      let act = null; if (push.crate >= 0 && push.t > 0.25) { act = { push: push.crate, dir: push.dir }; push.t = -0.3; }
      if (inp.hit && inp.hit("KeyE")) { const mi = (r.mirrors || []).findIndex((m) => Math.abs(m.at[0] - cx) + Math.abs(m.at[1] - cz) <= 1); if (mi >= 0) act = { turn: mi }; else if (r.solved && Math.abs(r.chest[0] - cx) + Math.abs(r.chest[1] - cz) <= 1) { adv.state.opened++; adv.leave(); return; } else if (cx === r.door[0] && cz === r.door[1]) { adv.leave(); return; } }
      const pz0 = r.platZ; if (r.mech === "platforms" && cz >= (r.pit ? r.pit[1] + 1 : 99)) act = { ride: true };
      if (act && !act.ride && typeof pkMotionKit === "function") pkMotionKit(ctl, "adventure", act.push != null ? "push" : "turn");
      pkRoomStep(r, dt, act);
      (r.crates || []).forEach((c, k) => { const m = r.meshes.crates[k]; if (m) { const [x, z] = r.cell(c[0], c[1]); if (Math.abs(x - m.position.x) + Math.abs(z - m.position.z) > 0.01) { if (phys && phys.remove) phys.remove(m); m.position.x = x; m.position.z = z; m.updateMatrixWorld(true); if (phys && phys.add) phys.add(m); } } }); /* a crate is solid: the hero leans on it to push, and it moves a whole cell */
      (r.mirrors || []).forEach((m, k) => { const g = r.meshes.mirrors[k]; if (g) g.rotation.y = m.turn === 0 ? Math.PI / 4 : m.turn === 1 ? -Math.PI / 4 : m.turn === 2 ? 0 : Math.PI / 2; });
      if (r.mech === "platforms" && r.meshes.plat) { const z = r.o.z + (r.platZ + 0.5) * C, dz = z - r.meshes.plat.position.z; const on = Math.abs(body.x - r.meshes.plat.position.x) < 1.6 && Math.abs(body.z - r.meshes.plat.position.z) < 1.6; r.meshes.plat.position.z = z; if (on && body.onGround) body.z += dz; else if (r.pit && cz >= r.pit[0] && cz <= r.pit[1] && body.onGround) { const [x0, z0] = r.cell(r.door[0], r.door[1]); ctl.place(x0, r.o.y + 0.6, z0, 0); } }
      if (r.solved) { if (r.meshes.lid) r.meshes.lid.rotation.x = Math.max(-1.1, (r.meshes.lid.rotation.x || 0) - dt * 2); if (r.meshes.target && r.mech === "burn") { r.meshes.target.visible = false; if (phys && phys.remove) phys.remove(r.meshes.target); } if (r.meshes.crystal) r.meshes.crystal.material.emissiveIntensity = 2; } }
    wheel(); };
  if (o.stage && o.stage.loop) o.stage.loop((dt) => adv.step(Math.min(0.1, dt || 0.016)));
  adv.solveRoom = (i) => pkRoomSolve(adv.rooms[i]);
  adv.ground = H; /* the land's own height (no buildings): what is climbable is read from it */
  return adv;
}
