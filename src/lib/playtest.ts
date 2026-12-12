/**
 * Play-test: a bot plays the built game in a sealed frame in the creator's own browser and reports what happened. Nothing is
 * guessed from code: it starts the game, measures real frames, then walks from place to place on the engine's own physics for a
 * minute and a half of game time, and counts what a player would meet: places reached, falls out of the world, getting stuck,
 * sinking into the ground, enemies met, damage taken and deaths. It is free (no model call) and runs after every build.
 * It tells whether the game works and holds together, not whether it is fun: that needs people.
 */
export interface PlaytestReport {
  at: string; engine: "template" | "other"; started: boolean; loadMs: number; fps: number; errors: string[];
  models: { wanted: number; failed: number };
  covers?: { what: string; pct: number; drawn: string }[]; sim: number; explored: number; landmarks: { total: number; reached: number; /** places no road, bridge or gate leads to from the start */ cut?: number; cutNames?: string[] };
  falls: number; stuck: number; sink: number;
  /** how figures' feet met the ground while they moved: seconds moving, percent of it with the legs not moving at all, and the speed of a planted foot over the ground (m/s) */
  feet?: { moving: number; frozen: number; slide: number };
  enemies: { total: number; bosses: number; seen: number; firstAt: number | null };
  hpLost: number; deaths: number; quests: number; npcs: number;
  /** what the engine dropped from the game's config because it named something that does not exist */
  warnings?: string[];
}

/* The bot, as plain browser script. It reads the engine's debug handle (window.__pg) and its test hooks (_test.step, _test.cam). */
const BOT = String.raw`(function (N) {
  var t0 = performance.now(), errs = [], sent = false;
  addEventListener("error", function (e) { errs.push(String((e && e.message) || e).slice(0, 160)); });
  addEventListener("unhandledrejection", function (e) { var r = e && e.reason; errs.push(String((r && r.message) || r).slice(0, 160)); });
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function send(r) { if (sent) return; sent = true; r.errors = errs.slice(0, 6); try { var SL = globalThis.__PROMIS_SLIP; if (SL && SL.m > 2) r.feet = { moving: Math.round(SL.m), frozen: Math.round(100 * SL.s / SL.m), slide: SL.t > 0.5 ? Math.round(100 * SL.d / SL.t) / 100 : 0 }; } catch (e) {} r.loadMs = Math.round(r.loadMs || 0); try { parent.postMessage({ promisPlaytest: N, report: r }, "*"); } catch (e) {} }
  function fpsOver(ms) { return new Promise(function (res) { var n = 0, s = performance.now(); function f() { n++; if (performance.now() - s < ms) requestAnimationFrame(f); else res(n * 1000 / (performance.now() - s)); } requestAnimationFrame(f); }); }
  function key(code, down) { dispatchEvent(new KeyboardEvent(down ? "keydown" : "keyup", { code: code, key: code.slice(3).toLowerCase(), bubbles: true })); }
  /* anything but the game's own view that covers most of the screen once the game is running: a map, a panel or a second canvas
     stretched over everything hides the game and makes it unplayable */
  function cover() { var vw = innerWidth, vh = innerHeight, all = Array.prototype.slice.call(document.querySelectorAll("canvas")), main = all.slice().sort(function (a, b) { var p = a.getBoundingClientRect(), q = b.getBoundingClientRect(); return q.width * q.height - p.width * p.height; })[0], out = [];
    all.forEach(function (c) { if (c === main) return; var q = c.getBoundingClientRect(), st = getComputedStyle(c), a = Math.max(0, Math.min(q.right, vw) - Math.max(q.left, 0)) * Math.max(0, Math.min(q.bottom, vh) - Math.max(q.top, 0)) / (vw * vh); if (a > 0.35 && st.visibility !== "hidden" && st.display !== "none" && +st.opacity > 0.3) out.push({ what: "canvas" + (c.id ? "#" + c.id : "") + (c.className && typeof c.className === "string" ? "." + c.className.trim().split(/\s+/).join(".") : ""), pct: Math.round(a * 100), drawn: c.width + "x" + c.height }); });
    if (main) { var m = main.getBoundingClientRect(); if (m.width * m.height < vw * vh * 0.2) out.push({ what: "the game view", pct: Math.round((m.width * m.height) / (vw * vh) * 100), drawn: "too small" }); }
    return out.slice(0, 4); }
  function glbs() { var w = 0, f = 0; try { performance.getEntriesByType("resource").forEach(function (e) { if (/\.glb(\?|$)/.test(e.name)) { w++; if (e.responseStatus >= 400) f++; } }); } catch (e) {} return { wanted: w, failed: f }; }
  async function run() {
    var g = null, i; for (i = 0; i < 120 && !(g = window.__pg); i++) await wait(250);
    var r = { engine: g ? "template" : "other", started: false, loadMs: performance.now() - t0, fps: 0, models: { wanted: 0, failed: 0 }, sim: 0, explored: 0, landmarks: { total: 0, reached: 0 }, falls: 0, stuck: 0, sink: 0, enemies: { total: 0, bosses: 0, seen: 0, firstAt: null }, hpLost: 0, deaths: 0, quests: 0, npcs: 0 };
    if (!g) { await wait(4000); r.started = !!document.querySelector("canvas");
      /* a game of its own: press through its screens the way a player would (the big button on each), then look at what is on screen */
      for (i = 0; i < 6; i++) { var bs = Array.prototype.slice.call(document.querySelectorAll("button, [data-play], .btn, [role=button]")).filter(function (b) { var q = b.getBoundingClientRect(), st = getComputedStyle(b); return q.width > 40 && q.height > 20 && st.visibility !== "hidden" && st.display !== "none" && +st.opacity > 0.2 && q.bottom > 0 && q.top < innerHeight; }); if (!bs.length) break; bs.sort(function (a, b) { var p = a.getBoundingClientRect(), q = b.getBoundingClientRect(); return q.width * q.height - p.width * p.height; }); bs[0].click(); await wait(1500); }
      await wait(2500); r.covers = cover(); r.fps = Math.round(await fpsOver(3000)); r.models = glbs(); return send(r); }
    var b = document.querySelector("[data-play]"); if (b) b.click();
    for (i = 0; i < 40 && !g.started; i++) await wait(250);
    r.warnings = (g.warnings || []).slice(0, 8).map(function (w) { return String(w).slice(0, 160); });
    r.started = !!g.started; await wait(4000); r.fps = Math.round(await fpsOver(4000)); r.models = glbs();
    var X = g._test, P = g.player, W = g.world; if (!X || !P || !W || !r.started) return send(r);
    var TRY = [0, 0.5, -0.5, 1, -1, 1.5, -1.5, 2.2, -2.2], cam = X.cam, fp = X.fp, M = g.monsters || [], L = W.landmarks || [];
    r.landmarks.total = L.length; r.enemies.total = M.length; r.enemies.bosses = M.filter(function (m) { return m.def && m.def.boss; }).length; r.npcs = (g.npcs || []).length;
    var qs = g.config && g.config.quests; r.quests = Array.isArray(qs) ? qs.length : qs && typeof qs === "object" ? Object.keys(qs).length : 0;
    var sx = P.x, sz = P.z, lx = P.x, lz = P.z, still = 0, target = null, hp = P.hp, max = Math.max(1, P.hp), reached = {}, seen = [], inFall = false, wasDead = false, DT = 1 / 30, steps = 90 / DT, s, k;
    function d2(a, x, z) { return Math.hypot(a.x - x, a.z - z); }
    /* A player follows the roads, crosses the bridges and steps through the gates, so does the bot: a walk map of the world (one cell
       a metre) and, for every place, how many steps away each cell is. A place no cell near the start leads to is one nobody can reach. */
    var NW = W.N | 0, nav = NW > 8 && NW <= 512, wetOk = !W.sky && !(g.config && g.config.world && g.config.world.swim === false), EH = null, OK = null, FIELD = {}, GT = (g.gates || []).filter(function (q) { return q && Number.isFinite(q.x) && Number.isFinite(q.tx); });
    function ci(x, z) { x = x | 0; z = z | 0; return x < 1 || z < 1 || x >= NW - 1 || z >= NW - 1 ? -1 : z * NW + x; }
    if (nav) { EH = new Float32Array(NW * NW); OK = new Uint8Array(NW * NW);
      for (var zz = 1; zz < NW - 1; zz++) for (var xx = 1; xx < NW - 1; xx++) { var q = zz * NW + xx, gq = W.ground(xx + 0.5, zz + 0.5, 120), wet = gq < W.seaY - 0.3;
        EH[q] = wet ? W.seaY : gq; OK[q] = (!wet || (wetOk && gq > W.seaY - 60)) && !(W.blockedAt && W.blockedAt(xx + 0.5, zz + 0.5)) ? 1 : 0; } }
    function field(l) { if (!nav) return null; if (FIELD[l.id]) return FIELD[l.id]; var D = new Int32Array(NW * NW).fill(-1), Qa = [], h = 0, a, b, dx, dz;
      for (dz = -3; dz <= 3; dz++) for (dx = -3; dx <= 3; dx++) { a = ci(l.x + 0.5 + dx, l.z + 0.5 + dz); if (a >= 0 && OK[a] && D[a] < 0) { D[a] = 0; Qa.push(a); } }
      while (h < Qa.length) { a = Qa[h++]; var ax = a % NW, az = (a / NW) | 0;
        for (dz = -1; dz <= 1; dz++) for (dx = -1; dx <= 1; dx++) { if (!dx && !dz) continue; b = a + dz * NW + dx; if (b < 0 || b >= D.length || !OK[b] || D[b] >= 0 || Math.abs(EH[b] - EH[a]) > 1.25) continue;
          if (dx && dz && (!OK[a + dx] || !OK[a + dz * NW])) continue; D[b] = D[a] + 1; Qa.push(b); }
        for (var j = 0; j < GT.length; j++) { var G = GT[j]; if (Math.abs(G.tx - ax - 0.5) < 3 && Math.abs(G.tz - az - 0.5) < 3) { b = ci(G.x, G.z); if (b >= 0 && D[b] < 0) { D[b] = D[a] + 1; Qa.push(b); } } } }
      return (FIELD[l.id] = D); }
    function hops(l, x, z) { var D = field(l); if (!D) return d2({ x: x, z: z }, l.x + 0.5, l.z + 0.5); var best = -1, dx, dz, a; for (dz = -2; dz <= 2; dz++) for (dx = -2; dx <= 2; dx++) { a = ci(x + dx, z + dz); if (a >= 0 && D[a] >= 0 && (best < 0 || D[a] < best)) best = D[a]; } return best < 0 ? Infinity : best; }
    /* wells, boots, hooks and leaps reach what walking does not: in such a world a place off the walk map is not called cut off */
    var C0 = g.config || {}, SK = C0.skills || {}, aids = ((C0.world && C0.world.wells) || []).length > 0 || Object.keys(SK).some(function (k) { return SK[k] && /^(float|grapple|leap|blink|dash)$/.test(SK[k].kind); });
    var cut = {}; L.forEach(function (l) { if (nav && hops(l, P.x, P.z) === Infinity) cut[l.id] = 1; }); if (!aids) r.landmarks.cut = Object.keys(cut).length;
    function pick() { var best = null, bd = Infinity; L.forEach(function (l) { if (reached[l.id] || cut[l.id] || l === target) return; var d = hops(l, P.x, P.z); if (d < bd) { bd = d; best = l; } }); return best || null; }
    function aim(l) { var D = field(l); if (!D) return null; var best = -1, by = null, dx, dz, a; for (dz = -3; dz <= 3; dz++) for (dx = -3; dx <= 3; dx++) { if (!dx && !dz) continue; a = ci(P.x + dx, P.z + dz); if (a < 0 || D[a] < 0) continue; if (best < 0 || D[a] < best) { best = D[a]; by = Math.atan2((a % NW) + 0.5 - P.x, ((a / NW) | 0) + 0.5 - P.z); } } return by; }
    key("KeyW", true);
    for (s = 0; s < steps; s++) {
      if (!target || d2(P, target.x + 0.5, target.z + 0.5) < 6 || still > 2.5) { if (still > 2.5) { r.stuck++; if (target) reached[target.id] = reached[target.id] || 0; } target = pick(); still = 0; }
      if (target && s % 3 === 0) { var dx = target.x + 0.5 - P.x, dz = target.z + 0.5 - P.z, a0 = Math.atan2(dx, dz), y = null, o, via = aim(target); if (via != null) a0 = via;
        for (o = 0; o < TRY.length && y == null; o++) { var a = a0 + TRY[o], px = P.x + Math.sin(a) * 2.5, pz = P.z + Math.cos(a) * 2.5, gy2 = W.ground(px, pz, P.y + 1.2); if (gy2 > W.seaY - 0.3 && Math.abs(gy2 - P.y) < 1.6 && !(W.blockedAt && W.blockedAt(px, pz))) y = a; }
        if (y == null) y = a0 + Math.PI; y = Math.atan2(-Math.sin(y), -Math.cos(y)); if (cam) cam.yaw = y; if (fp) fp.yaw = y; } /* a player walks round a gap, a wall or deep water, so does the bot */
      if (s % 45 === 0) { key("Space", true); } else if (s % 45 === 3) key("Space", false);
      X.step(DT); r.sim += DT;
      var mv = Math.hypot(P.x - lx, P.z - lz); if (mv > 8 && !GT.some(function (q) { return Math.hypot(q.tx - P.x, q.tz - P.z) < 6; })) r.falls++; /* stepping through a gate is travel, not a fall */ if (mv < 0.015) still += DT; else still = 0; lx = P.x; lz = P.z;
      var under = P.y < W.seaY - 2.5; if (under && !inFall) r.falls++; inFall = under;
      r.explored = Math.max(r.explored, Math.hypot(P.x - sx, P.z - sz));
      L.forEach(function (l) { if (d2(P, l.x + 0.5, l.z + 0.5) < 9) reached[l.id] = 1; });
      if (s % 6 === 0) { M.forEach(function (m) { if (m.alive && seen.indexOf(m) < 0 && d2(P, m.x, m.z) < 16) { seen.push(m); if (r.enemies.firstAt == null) r.enemies.firstAt = Math.round(r.sim); } });
        var body = g.body; if (body && body.group && !P.car) { var gy = W.ground(P.x, P.z, P.y + 0.5); if (P.y > W.seaY - 0.2) r.sink = Math.max(r.sink, gy - body.group.position.y); } }
      if (P.hp < hp) r.hpLost += hp - P.hp; if (P.dead && !wasDead) r.deaths++; wasDead = !!P.dead; if (!P.dead && P.hp < max * 0.35) P.hp = max; hp = P.hp;
      if (s % 60 === 0) await wait(0);
    }
    key("KeyW", false);
    for (k in reached) if (reached[k] === 1) r.landmarks.reached++;
    if (nav && !aids) for (k in cut) if (!reached[k]) { var lc = L.filter(function (l) { return l.id === k; })[0]; if (lc && lc.name) (r.landmarks.cutNames = r.landmarks.cutNames || []).push(String(lc.name).slice(0, 40)); }
    r.enemies.seen = seen.length; r.sim = Math.round(r.sim); r.explored = Math.round(r.explored); r.hpLost = Math.round(r.hpLost); r.sink = Math.round(r.sink * 100) / 100;
    send(r);
  }
  setTimeout(function () { send({ engine: "other", started: false, loadMs: performance.now() - t0, fps: 0, models: glbs(), sim: 0, explored: 0, landmarks: { total: 0, reached: 0 }, falls: 0, stuck: 0, sink: 0, enemies: { total: 0, bosses: 0, seen: 0, firstAt: null }, hpLost: 0, deaths: 0, quests: 0, npcs: 0, timeout: true }); }, 110000);
  if (document.readyState === "complete") run().catch(function (e) { errs.push(String(e && e.message).slice(0, 160)); send({ engine: "other", started: false, loadMs: 0, fps: 0, models: glbs(), sim: 0, explored: 0, landmarks: { total: 0, reached: 0 }, falls: 0, stuck: 0, sink: 0, enemies: { total: 0, bosses: 0, seen: 0, firstAt: null }, hpLost: 0, deaths: 0, quests: 0, npcs: 0 }); });
  else addEventListener("load", function () { run().catch(function (e) { errs.push(String(e && e.message).slice(0, 160)); }); });
})`;

/** The script that plays the game, for one frame, answering with this nonce. */
export const playtestScript = (nonce: string) => `<script>globalThis.__PROMIS_NO_LOADER=true;globalThis.__PROMIS_SLIP={d:0,t:0,m:0,s:0};${BOT}(${JSON.stringify(nonce)});</script>`;

const n = (v: unknown, max = 1e6) => (Number.isFinite(Number(v)) ? Math.max(0, Math.min(max, Number(v))) : 0);
/** A report from a browser is checked before it is stored: only known fields, only sane numbers. */
export function cleanReport(raw: unknown): PlaytestReport | null {
  if (!raw || typeof raw !== "object") return null; const r = raw as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  const o = (v: unknown) => (v && typeof v === "object" ? (v as Record<string, unknown>) : {});
  const lm = o(r.landmarks), en = o(r.enemies), md = o(r.models);
  return {
    at: new Date().toISOString(), engine: r.engine === "template" ? "template" : "other", started: !!r.started, loadMs: Math.round(n(r.loadMs, 600000)), fps: Math.round(n(r.fps, 500)),
    errors: (Array.isArray(r.errors) ? r.errors : []).slice(0, 6).map((e: unknown) => String(e).slice(0, 160)),
    models: { wanted: n(md.wanted, 2000), failed: n(md.failed, 2000) }, sim: n(r.sim, 1000), explored: n(r.explored, 100000),
    landmarks: { total: n(lm.total, 500), reached: n(lm.reached, 500), ...(lm.cut != null ? { cut: n(lm.cut, 500) } : {}), ...(Array.isArray(lm.cutNames) ? { cutNames: lm.cutNames.slice(0, 8).map((x: unknown) => String(x).slice(0, 40)) } : {}) }, falls: n(r.falls, 10000), stuck: n(r.stuck, 10000), sink: Math.round(n(r.sink, 100) * 100) / 100,
    enemies: { total: n(en.total, 5000), bosses: n(en.bosses, 500), seen: n(en.seen, 5000), firstAt: en.firstAt == null ? null : n(en.firstAt, 1000) },
    hpLost: n(r.hpLost, 1e7), deaths: n(r.deaths, 10000), quests: n(r.quests, 1000), npcs: n(r.npcs, 1000),
    ...(r.feet && typeof r.feet === "object" ? { feet: { moving: n(r.feet.moving, 100000), frozen: n(r.feet.frozen, 100), slide: Math.round(n(r.feet.slide, 100) * 100) / 100 } } : {}),
    warnings: (Array.isArray(r.warnings) ? r.warnings : []).slice(0, 8).map((w: unknown) => String(w).slice(0, 160)),
    ...(Array.isArray(r.covers) && r.covers.length ? { covers: r.covers.slice(0, 4).map((c: Record<string, unknown>) => ({ what: String(c?.what ?? "").slice(0, 60), pct: n(c?.pct, 100), drawn: String(c?.drawn ?? "").slice(0, 20) })) } : {}),
  };
}

/** What the play-test found wrong, worst first, in plain words. */
export function playtestProblems(r: PlaytestReport): { severity: "error" | "warning"; text: string }[] {
  const out: { severity: "error" | "warning"; text: string }[] = [];
  if (!r.started) out.push({ severity: "error", text: "the game did not start when Play was pressed" });
  for (const e of r.errors) out.push({ severity: "error", text: `script error while playing: ${e}` });
  for (const w of r.warnings ?? []) out.push({ severity: "error", text: `the game's config names something that does not exist, so the engine left it out: ${w}` });
  for (const c of r.covers ?? []) out.push({ severity: "error", text: c.what === "the game view" ? `the game's own view fills only ${c.pct}% of the screen once it runs` : `${c.what} (drawn ${c.drawn}) is stretched over ${c.pct}% of the screen once the game runs and hides it: give it its own small size and place in the CSS, never a rule that sizes every canvas` });
  if (r.models.failed) out.push({ severity: "error", text: `${r.models.failed} of ${r.models.wanted} 3D models failed to load` });
  if (r.falls) out.push({ severity: "error", text: `the player fell out of the world or was thrown back ${r.falls} time(s) in ${r.sim} s of play` });
  if (r.sink > 0.25) out.push({ severity: "error", text: `the hero sank ${r.sink} m into the ground at some point` });
  if (r.feet && r.feet.frozen > 12) out.push({ severity: "error", text: `figures slid: for ${r.feet.frozen}% of the ${r.feet.moving} s they were moving, their legs did not move` });
  if (r.feet && r.feet.slide > 2.5) out.push({ severity: "warning", text: `figures' feet slip: a planted foot moved over the ground at ${r.feet.slide} m/s` });
  if (r.stuck >= 3) out.push({ severity: "warning", text: `the player got stuck ${r.stuck} times walking between places` });
  if (r.fps && r.fps < 24) out.push({ severity: "warning", text: `only ${r.fps} frames per second on this computer` });
  if (r.landmarks.cut) out.push({ severity: "warning", text: `${r.landmarks.cut} of ${r.landmarks.total} places cannot be reached from the start: no road, bridge or gate leads there${r.landmarks.cutNames?.length ? ` (${r.landmarks.cutNames.join(", ")})` : ""}` });
  if (r.engine === "template" && r.landmarks.total >= 3 && r.landmarks.reached <= 1 && (r.landmarks.cut ?? 0) < r.landmarks.total - 1) out.push({ severity: "warning", text: `the bot reached only ${r.landmarks.reached} of ${r.landmarks.total} places in ${r.sim} s: paths are blocked or the world is hard to cross` });
  if (r.engine === "template" && r.enemies.total && r.enemies.firstAt == null) out.push({ severity: "warning", text: "no enemy was met in a minute and a half of walking" });
  else if (r.enemies.firstAt != null && r.enemies.firstAt > 45) out.push({ severity: "warning", text: `the first enemy is only met after ${r.enemies.firstAt} s` });
  if (r.deaths >= 3) out.push({ severity: "warning", text: `the hero died ${r.deaths} times just walking around: enemies may be too strong for the start` });
  if (r.loadMs > 20000) out.push({ severity: "warning", text: `it took ${Math.round(r.loadMs / 1000)} s before the game could start` });
  return out;
}

/** The report as evidence for the Game Director. */
export function playtestText(r: PlaytestReport | null | undefined): string {
  if (!r) return "No play-test of this version yet.";
  const p = playtestProblems(r);
  return [`Started: ${r.started ? "yes" : "no"}. Load ${Math.round(r.loadMs / 1000)} s, ${r.fps} fps on the creator's computer. Models loaded ${r.models.wanted - r.models.failed}/${r.models.wanted}.`,
    r.engine === "template" ? `Bot walked ${r.sim} s: reached ${r.landmarks.reached}/${r.landmarks.total} places, ${r.explored} m from the start, met ${r.enemies.seen}/${r.enemies.total} enemies (first after ${r.enemies.firstAt ?? "never"} s), lost ${r.hpLost} hp, died ${r.deaths} times, fell ${r.falls} times, stuck ${r.stuck} times, deepest sink ${r.sink} m. Quests ${r.quests}, people ${r.npcs}, bosses ${r.enemies.bosses}.` : "Not an engine template game: only start, frames, models and errors were measured.",
    p.length ? `Problems: ${p.map((x) => x.text).join("; ")}.` : "No problems found by the play-test."].join("\n");
}
