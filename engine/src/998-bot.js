/* ---------- a player made of code ----------
   playBot plays a game the way a person would, through the same keys and mouse buttons (synthetic events, so every system reacts as it
   does to a person): it walks to the nearest foe, strikes in chains, finishes guards with heavy blows, launches and follows into the air,
   guards at the last instant before a telegraphed blow (a parry), rolls out of rings on the ground and away from unblockable blows. It
   keeps a record of everything (damage dealt and taken, parries, rolls, kills, time) so a game can be playtested without a person, and the
   same bot can drive an honest attract mode (always labelled as a bot). Deterministic when the game's time is stepped by hand. */
function playBot(o = {}) {
  const ctl = o.controller, m = o.melee, keys = { light: "Mouse0", heavy: "KeyF", roll: "KeyC", block: "Mouse2", ...(m && o.keys ? o.keys : {}), ...(o.keys || {}) }, down = new Set(), rnd = o.random || Math.random;
  const ev = (code, on) => { if (on === down.has(code)) return; if (on) down.add(code); else down.delete(code); if (/^Mouse(\d)/.test(code)) dispatchEvent(new MouseEvent(on ? "mousedown" : "mouseup", { button: +code.slice(5) })); else dispatchEvent(new KeyboardEvent(on ? "keydown" : "keyup", { code })); };
  const tap = []; const press = (code, frames = 1) => { ev(code, true); tap.push([code, frames]); };
  const S = { time: 0, dealt: 0, taken: 0, parries: 0, rolls: 0, guards: 0, kills: 0, swings: 0, launches: 0, airHits: 0, idle: 0, log: [] };
  let guardT = 0, rollCd = 0, swingCd = 0, plan = 0, hp0 = null;
  const B = { stats: S, on: true,
    /** Call once a frame before the game's own update. */
    step(dt) { if (!B.on) return; S.time += dt; for (let i = tap.length - 1; i >= 0; i--) { if (--tap[i][1] < 0) { ev(tap[i][0], false); tap.splice(i, 1); } }
      const b = ctl.body, foes = (o.foes ? o.foes() : []).filter((f) => f.alive !== false && !f.dead); guardT -= dt; rollCd -= dt; swingCd -= dt;
      if (o.hp) { const hp = o.hp(); if (hp0 != null && hp < hp0) S.taken += hp0 - hp; hp0 = hp; }
      if (!foes.length) { for (const k of ["KeyW", "ShiftLeft", keys.block]) ev(k, false); S.idle += dt; return; }
      let t = null, td = 1e9; for (const f of foes) { const d = Math.hypot(f.x - b.x, f.z - b.z); if (d < td) { td = d; t = f; } }
      /* threats: a blow about to land */ let threat = null; for (const f of foes) { if (f.state !== "wind" || !f.att) continue; const left = f.att.wind - f.t, d = Math.hypot(f.x - b.x, f.z - b.z); if (f.att.area) { const mx = f.mx ?? f.x, mz = f.mz ?? f.z; if (Math.hypot(b.x - mx, b.z - mz) < f.att.area + 0.6 && left < 0.5) threat = { f, roll: true, from: { x: mx, z: mz } }; } else if (!f.att.bolt && d < (f.att.range || 2.5) + 1.2 && left < 0.13) threat = threat || { f, roll: !!f.att.unblockable || f.att.blink, from: f }; }
      if (threat && !(m && m.move && (m.phase === "startup" || m.phase === "active"))) { if (threat.roll && rollCd <= 0) { const ax = b.x - threat.from.x, az = b.z - threat.from.z; ctl.yaw = Math.atan2(ax, az); ev("KeyW", true); press(keys.roll, 2); rollCd = 0.8; S.rolls++; return; } if (!threat.roll) { ev(keys.block, true); guardT = 0.22; if (!B._g) { S.guards++; B._g = true; } } }
      if (guardT > 0) { ev("KeyW", false); return; } ev(keys.block, false); B._g = false;
      ctl.yaw = Math.atan2(t.x - b.x, t.z - b.z); const reach = (t.r || 0.5) + 2.1, air = !b.onGround;
      if (td > reach && !air) { ev("KeyW", true); ev("ShiftLeft", td > 9); return; } ev("KeyW", false); ev("ShiftLeft", false);
      if (m && m.move && (m.phase === "startup" || m.phase === "active")) return; if (swingCd > 0) return;
      /* a guard is broken with a heavy blow; otherwise a chain, and now and then a launcher into an air string */
      let heavy = false; if (t.guarding) heavy = true; else if (m && m.move && (m.move.id === "l2") && (plan || (plan = rnd() < 0.5 ? 1 : -1)) > 0) heavy = true;
      if (m && m.move && m.move.id === "launcher") S.launches++; if (air) S.airHits++; press(heavy ? keys.heavy : keys.light, 1); swingCd = 0.06; S.swings++; if (heavy) plan = 0; },
    /** Let go of every key (call when the bot is switched off). */ release() { for (const k of [...down]) ev(k, false); tap.length = 0; },
    note(e) { S.log.push([+S.time.toFixed(2), e]); if (S.log.length > 300) S.log.shift(); } };
  return B;
}

/* ---------- a playtest that runs in the player's own browser ----------
   playtest runs a list of steps (each an async function that drives the game, usually through kit.bot, and returns what it measured),
   times them, records every frame time and every error, and shows a report: each check with its measured value, the bar it had to
   clear, and pass, warn or fail. Nothing in the report is estimated: a value is either measured on this machine in this run, or the
   check says "not measured". The report can be copied as JSON. */
function playtestRun(o = {}) { const stage = o.stage, frames = [], errors = []; let rec = true; const t0 = performance.now(); let last = performance.now();
  const tick = () => { const n = performance.now(); if (rec) frames.push(n - last); last = n; }; tick.always = true; const stop = stage.loop(tick);
  const onErr = (e) => errors.push(String((e && (e.message || (e.reason && e.reason.message) || e.reason)) || e)); addEventListener("error", onErr); addEventListener("unhandledrejection", onErr);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms)), results = {}, panel = document.createElement("div");
  panel.style.cssText = "position:absolute;left:16px;top:16px;z-index:70;max-width:420px;padding:12px 14px;border-radius:10px;background:rgba(8,12,24,.86);color:#e8eefc;font:12px/1.45 ui-monospace,monospace;pointer-events:auto;white-space:pre-wrap"; (stage.el || document.body).appendChild(panel); const say = (t) => { panel.textContent = "PLAYTEST (a bot is playing)\n" + t; };
  const pct = (a, p) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
  return (async () => { for (const st of o.steps || []) { say("step: " + st.name); const s0 = performance.now(); try { results[st.name] = { ...(await st.run({ wait, say })), seconds: +((performance.now() - s0) / 1000).toFixed(1) }; } catch (e) { results[st.name] = { error: String(e && e.message || e) }; errors.push(st.name + ": " + (e && e.message || e)); } }
    rec = false; stop(); removeEventListener("error", onErr); removeEventListener("unhandledrejection", onErr);
    const perf = { frames: frames.length, p50ms: +pct(frames, 0.5).toFixed(1), p95ms: +pct(frames, 0.95).toFixed(1), worstMs: +Math.max(0, ...frames).toFixed(1), fps: +(1000 / Math.max(1, pct(frames, 0.5))).toFixed(0) };
    const checks = (o.checks || []).map((c) => { let v; try { v = c.value(results, perf); } catch (e) { v = undefined; } const slow = !c.perf && perf.fps < (o.minFps || 20); /* at a few frames a second the game itself runs slow: its gameplay numbers say nothing, so they are not judged */ const st = v == null || Number.isNaN(v) || slow ? "not measured" : c.pass(v) ? "pass" : c.warn && c.warn(v) ? "warn" : "fail"; return { name: c.name + (slow ? " (frame rate too low to judge)" : ""), value: v, bar: c.bar, status: st }; });
    checks.push({ name: "Errors during the run", value: errors.length, bar: "0", status: errors.length ? "fail" : "pass" });
    const report = { game: o.game || document.title, when: new Date().toISOString(), seconds: +((performance.now() - t0) / 1000).toFixed(1), userAgent: navigator.userAgent, perf, checks, results, errors: errors.slice(0, 20) };
    const icon = { pass: "PASS", warn: "WARN", fail: "FAIL", "not measured": "----" };
    panel.innerHTML = ""; const pre = document.createElement("div"); pre.textContent = `PLAYTEST REPORT, ${report.game}\n${report.seconds} s, ${perf.fps} fps median, p95 frame ${perf.p95ms} ms\n\n` + checks.map((c) => `${icon[c.status]}  ${c.name}: ${c.value ?? "-"} (bar ${c.bar})`).join("\n"); panel.appendChild(pre);
    const btn = document.createElement("button"); btn.textContent = "Copy report (JSON)"; btn.style.cssText = "margin-top:10px;padding:6px 10px;border-radius:6px;border:0;background:#4ab8ff;color:#06101e;font-weight:700;cursor:pointer"; btn.onclick = () => { try { navigator.clipboard.writeText(JSON.stringify(report, null, 2)); btn.textContent = "Copied"; } catch (e) {} }; panel.appendChild(btn);
    window.__playtest = report; console.log("[playtest]", JSON.stringify(report)); if (o.onDone) o.onDone(report); return report; })(); }
