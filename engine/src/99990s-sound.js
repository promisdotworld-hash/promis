
/* ----- front SOUND: the sound of a Promis world -----
   One audio engine for every world and kit, on the Web Audio API:
   - buses: music, ambience, effects, ui and voice, into a master gain and a limiter (nothing clips), ducking of the music under big moments;
   - it starts only after the first click, key or touch (the browser rule) and keeps the creator's volume and mute on this computer;
   - spatial sound: each sound placed in the world is panned by where it is from the camera, quieter with distance, muffled behind walls;
   - a voice budget: at most a set number of sounds at once, the least important and oldest give way first;
   - procedural sound design (no files needed, original): footsteps by surface, jumps and landings, swings and hits by weight, casts, beams,
     explosions, pickups, coins, clicks, doors, water, fire, wind, rain, engines and drifts, hooves by gait, animal calls, crowds, hum;
     every sound varies a little each time so nothing repeats exactly;
   - ambience made of layers by place and style (forest birds, desert wind, sea and gulls, city traffic and neon hum, cave drips,
     station hum, haunted creaks), day by default;
   - a light procedural score per style and kit (calm, tension, combat, victory) that crossfades with what happens;
   - pkSoundWorld watches each kit's own state (counters, events, distances) and plays what fits, so the kits need no sound code of their own.
   The recorded CC0 library (library/sound, CREDITS.txt) still plays through kit.sfx; it now goes through these buses too. */

const PKSND_BUS = { music: 0.3, ambience: 0.42, effects: 0.85, ui: 0.55, voice: 1 };
const PKSND_SURF = ["grass", "sand", "stone", "wood", "metal", "snow", "water"];

function pkSndEngine(o = {}) {
  const AC = o.AudioContext !== undefined ? o.AudioContext : typeof AudioContext !== "undefined" ? AudioContext : typeof webkitAudioContext !== "undefined" ? webkitAudioContext : null; // eslint-disable-line no-undef
  const store = o.storage !== undefined ? o.storage : (() => { try { return localStorage; } catch (e) { return null; } })();
  const KEY = "promis-sound", MAX = o.maxVoices || 24, rnd = o.random || Math.random;
  let pref = { vol: 0.8, mute: false }; try { const s = store && store.getItem(KEY); if (s) pref = { ...pref, ...JSON.parse(s) }; } catch (e) {}
  let ctx = null, master = null, limiter = null, noise = null, started = false; const buses = {}, voices = [], waiting = [], log = [], last = {};
  const L = { x: 0, y: 0, z: 0, yaw: 0 }; let occluded = o.occluded || null; let duckUntil = 0;
  const now = () => (ctx ? ctx.currentTime : 0);
  const start = () => {
    if (started || !AC) return started;
    try { ctx = o.context || new AC(); } catch (e) { return false; }
    started = true;
    limiter = ctx.createDynamicsCompressor(); const P = (p, v) => { try { if (p) p.value = v; } catch (e) {} };
    P(limiter.threshold, -8); P(limiter.knee, 4); P(limiter.ratio, 20); P(limiter.attack, 0.002); P(limiter.release, 0.2);
    master = ctx.createGain(); master.gain.value = pref.mute ? 0 : pref.vol; master.connect(limiter); limiter.connect(ctx.destination);
    for (const [k, v] of Object.entries(PKSND_BUS)) { const g = ctx.createGain(); g.gain.value = v; g.connect(master); buses[k] = g; }
    try { const n = Math.floor(ctx.sampleRate * 2), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = rnd() * 2 - 1; noise = b; } catch (e) { noise = null; }
    try { if (ctx.resume) { const r = ctx.resume(); if (r && r.catch) r.catch(() => {}); } } catch (e) {}
    for (const f of waiting.splice(0)) { try { f(); } catch (e) {} }
    unhook(); return true; };
  const gesture = () => start();
  const EV = ["pointerdown", "keydown", "touchstart", "mousedown"];
  const unhook = () => { if (typeof removeEventListener === "function") for (const e of EV) removeEventListener(e, gesture, true); };
  if (o.autoGesture !== false && typeof addEventListener === "function") for (const e of EV) addEventListener(e, gesture, { capture: true, passive: true });
  if (typeof addEventListener === "function") addEventListener("message", (e) => { const d = e && e.data; if (d && d.type === "promis-sound") { if (typeof d.vol === "number") volume(d.vol); if (typeof d.mute === "boolean") mute(d.mute); } });
  const save = () => { try { store && store.setItem(KEY, JSON.stringify(pref)); } catch (e) {} };
  const apply = () => { if (master) { try { master.gain.setTargetAtTime(pref.mute ? 0 : pref.vol, now(), 0.05); } catch (e) { master.gain.value = pref.mute ? 0 : pref.vol; } } };
  function volume(v) { if (v != null) { pref.vol = Math.max(0, Math.min(1, +v || 0)); save(); apply(); } return pref.vol; }
  function mute(m) { if (m != null) { pref.mute = !!m; save(); apply(); } return pref.mute; }
  /** where the ear is: the camera's position and the way it looks (yaw, radians, 0 = facing +z) */
  const listener = (x, y, z, yaw) => { L.x = x; L.y = y; L.z = z; L.yaw = yaw || 0; };
  /** gain and pan for a point: falls off with distance, silent past `max`, pan from the angle to the right of the view */
  const where = (at, ref = 6, max = 90) => { if (!at) return { gain: 1, pan: 0, far: false, d: 0 }; const dx = at.x - L.x, dy = (at.y || 0) - L.y, dz = at.z - L.z, d = Math.hypot(dx, dy, dz); if (d > max) return { gain: 0, pan: 0, far: true, d };
    const rx = -Math.cos(L.yaw), rz = Math.sin(L.yaw), /* the right of the view: forward (sin yaw, cos yaw) crossed with up */ side = d > 0.001 ? (dx * rx + dz * rz) / Math.max(1, Math.hypot(dx, dz)) : 0; const g = d <= ref ? 1 : ref / (ref + 1.2 * (d - ref)); return { gain: g * Math.max(0, 1 - d / max) ** 0.5, pan: Math.max(-1, Math.min(1, side)), far: false, d }; };
  /** room for one more voice: drops finished ones, then the least important (and oldest) if it is less important than the new one */
  const room = (prio) => { const t = now(); for (let i = voices.length - 1; i >= 0; i--) if (voices[i].end <= t) voices.splice(i, 1);
    if (voices.length < MAX) return true; let w = -1; for (let i = 0; i < voices.length; i++) if (w < 0 || voices[i].prio < voices[w].prio || (voices[i].prio === voices[w].prio && voices[i].t0 < voices[w].t0)) w = i;
    if (w >= 0 && voices[w].prio <= prio) { try { voices[w].stop(); } catch (e) {} voices.splice(w, 1); return true; } return false; };
  /** the output chain for one sound: gain (with distance), pan, an optional muffle for something behind a wall, into its bus */
  const chain = (busName, p, at) => { const g = ctx.createGain(); g.gain.value = p.gain; let out = g; if (ctx.createStereoPanner) { const pn = ctx.createStereoPanner(); pn.pan.value = p.pan; out.connect(pn); out = pn; }
    if (at && occluded) { let occ = false; try { occ = !!occluded(at, L); } catch (e) {} if (occ) { const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 700; out.connect(f); out = f; g.gain.value *= 0.6; } }
    out.connect(buses[busName] || buses.effects); return g; };
  /** a sound made by a recipe; o: { at, bus, prio, vol, gap } ; returns false if it did not play */
  function play(name, opts = {}) {
    if (!started || !ctx) return false; const R = PKSND_RECIPES[name]; if (!R) return false; const t = now();
    if (opts.gap && last[name] != null && t - last[name] < opts.gap) return false;
    const p = where(opts.at, opts.ref, opts.max); if (p.far || p.gain <= 0.001) return false; const prio = opts.prio != null ? opts.prio : R.prio || 1;
    if (!room(prio)) return false; last[name] = t;
    const out = chain(opts.bus || R.bus || "effects", { gain: p.gain * (opts.vol != null ? opts.vol : 1), pan: p.pan }, opts.at);
    const nodes = []; let len = 0.3; try { len = R.make(pkSndKit(ctx, noise, rnd, nodes), out, t + (opts.delay || 0), opts) || 0.3; } catch (e) { return false; }
    const v = { name, prio, t0: t, end: t + len + 0.05, stop: () => { for (const n of nodes) { try { n.stop && n.stop(); } catch (e) {} } try { out.disconnect(); } catch (e) {} } }; voices.push(v);
    if (R.duck) duck(R.duck, len); log.push({ name, t, pan: p.pan, gain: p.gain }); if (log.length > 200) log.shift(); return true; }
  /** a held sound (an engine, a fire, wind, a beam): returns { set(params), stop() }, or null before the start */
  function hold(name, opts = {}) { if (!started || !ctx) return null; const R = PKSND_LOOPS[name]; if (!R) return null; const out = chain(opts.bus || R.bus || "effects", { gain: opts.vol != null ? opts.vol : 1, pan: 0 }, null); const nodes = []; let h = null;
    try { h = R.make(pkSndKit(ctx, noise, rnd, nodes), out, now(), opts) || {}; } catch (e) { return null; }
    const gain0 = out.gain.value; log.push({ name, t: now(), held: true });
    return { name, set: (q = {}) => { try { if (q.at) { const p = where(q.at, opts.ref, opts.max); out.gain.setTargetAtTime(gain0 * p.gain * (q.vol != null ? q.vol : 1), now(), 0.08); } else if (q.vol != null) out.gain.setTargetAtTime(gain0 * q.vol, now(), 0.08); if (h.set) h.set(q); } catch (e) {} },
      stop: (fade = 0.4) => { try { out.gain.setTargetAtTime(0, now(), fade / 3); } catch (e) {} setTimeout(() => { for (const n of nodes) { try { n.stop && n.stop(); } catch (e) {} } try { out.disconnect(); } catch (e) {} }, (fade + 0.2) * 1000); } }; }
  /** a recorded sound (the CC0 library) through the effects bus, under the same budget and placement; decoded once, kept */
  const decoded = new Map();
  function sample(url, opts = {}) { if (!started || !ctx || typeof fetch !== "function") return false; const p = where(opts.at, opts.ref, opts.max); if (p.far) return false; const prio = opts.prio != null ? opts.prio : 1;
    const go = (buf) => { if (!buf || !room(prio)) return; const t = now(), out = chain(opts.bus || "effects", { gain: p.gain * (opts.vol != null ? opts.vol : 0.6), pan: p.pan }, opts.at), s = ctx.createBufferSource(); s.buffer = buf; s.playbackRate.value = opts.rate || 1; s.connect(out); s.start(t);
      voices.push({ name: url, prio, t0: t, end: t + buf.duration / (opts.rate || 1) + 0.05, stop: () => { try { s.stop(); } catch (e) {} try { out.disconnect(); } catch (e) {} } }); log.push({ name: url, t, pan: p.pan, gain: p.gain, sample: true }); };
    let d = decoded.get(url); if (d && d.buf) { go(d.buf); return true; } if (d) { d.then(go); return true; }
    d = fetch(url).then((r) => (r.ok ? r.arrayBuffer() : null)).then((ab) => (ab ? new Promise((res) => { try { const q = ctx.decodeAudioData(ab, res, () => res(null)); if (q && q.then) q.then(res, () => res(null)); } catch (e) { res(null); } }) : null)).catch(() => null);
    d.then((buf) => { if (buf) decoded.set(url, { buf }); else decoded.delete(url); }); decoded.set(url, d); d.then(go); return true; }
  /** music goes down for a moment (an ultimate, a voice, a victory sting) */
  function duck(busName = "music", sec = 1, to = 0.25) { const b = buses[busName]; if (!b) return; const t = now(), base = PKSND_BUS[busName]; duckUntil = Math.max(duckUntil, t + sec);
    try { b.gain.cancelScheduledValues(t); b.gain.setTargetAtTime(base * to, t, 0.05); b.gain.setTargetAtTime(base, t + sec, 0.4); } catch (e) {} }
  return { start, play, hold, sample, duck, volume, mute, get level() { return pref.mute ? 0 : pref.vol; }, listener, where, get started() { return started; }, get ctx() { return ctx; }, get buses() { return buses; }, get master() { return master; }, get limiter() { return limiter; },
    get voices() { return voices.length; }, get max() { return MAX; }, get log() { return log; }, set occluded(f) { occluded = f; }, onStart(f) { if (started) f(); else waiting.push(f); }, random: rnd };
}

/* the tools a recipe builds with; every node it starts is kept so a voice can be stopped */
function pkSndKit(ctx, noise, rnd, nodes) {
  const j = (v, k = 0.08) => v * (1 + (rnd() * 2 - 1) * k);
  const env = (g, t, a, peak, dec, sus = 0, rel = 0.05, hold = 0) => { const p = g.gain; p.setValueAtTime(0.0001, t); p.linearRampToValueAtTime(peak, t + a); if (sus > 0) { p.setTargetAtTime(peak * sus, t + a, dec / 3); p.setTargetAtTime(0.0001, t + a + hold, rel / 3); } else p.exponentialRampToValueAtTime(0.0001, t + a + dec); };
  const osc = (type, f, t, len, out) => { const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.connect(out); o.start(t); o.stop(t + len + 0.05); nodes.push(o); return o; };
  const gain = (out, v = 1) => { const g = ctx.createGain(); g.gain.value = v; g.connect(out); return g; };
  const filt = (type, f, q, out) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; if (q != null) b.Q.value = q; b.connect(out); return b; };
  const hiss = (t, len, out, loop = false) => { if (!noise) return null; const s = ctx.createBufferSource(); s.buffer = noise; s.loop = loop || len > 1.8; s.connect(out); const off = rnd() * 1.5; s.start(t, off); if (!loop) s.stop(t + len + 0.05); nodes.push(s); return s; };
  /** a short tone with its own envelope */
  const tone = (type, f, t, len, vol, out, f2) => { const g = gain(out, 0); env(g, t, 0.005, vol, len); const o = osc(type, f, t, len, g); if (f2) o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + len); return o; };
  /** a burst of filtered noise with its own envelope */
  const burst = (type, f, q, t, len, vol, out, f2, a = 0.003) => { const g = gain(out, 0); env(g, t, a, vol, len); const b = filt(type, f, q, g); if (f2) b.frequency.exponentialRampToValueAtTime(Math.max(30, f2), t + len); hiss(t, len, b); return b; };
  return { ctx, rnd, j, env, osc, gain, filt, hiss, tone, burst, nodes };
}

/* one-shot recipes: (k, out, t, opts) => length in seconds. Original, procedural, varied by k.j() each time. */
const PKSND_RECIPES = {
  step: { prio: 0, make(k, out, t, o) { const s = o.surface || "grass", w = o.weight || 1, j = k.j;
      if (s === "grass") { k.burst("highpass", j(2400, 0.2), 0.7, t, j(0.07), 0.28 * w, out); k.burst("bandpass", j(500), 1, t, 0.05, 0.12 * w, out); return 0.1; }
      if (s === "sand") { k.burst("bandpass", j(900, 0.2), 0.8, t, j(0.11), 0.26 * w, out, 600, 0.012); return 0.13; }
      if (s === "snow") { k.burst("lowpass", j(1600, 0.2), 0.9, t, j(0.16), 0.3 * w, out, 700, 0.02); k.burst("highpass", 3200, 1, t + 0.02, 0.06, 0.08, out); return 0.18; }
      if (s === "wood") { k.burst("bandpass", j(650), 4, t, 0.09, 0.36 * w, out); k.tone("triangle", j(180), t, 0.07, 0.12 * w, out, 120); return 0.12; }
      if (s === "metal") { k.burst("bandpass", j(3200), 8, t, 0.12, 0.25 * w, out); k.tone("sine", j(1240, 0.15), t, 0.18, 0.05 * w, out); return 0.2; }
      if (s === "water") { k.burst("bandpass", j(1100, 0.3), 1.4, t, j(0.18), 0.3 * w, out, 500, 0.01); k.tone("sine", j(420, 0.3), t + 0.03, 0.09, 0.05, out, 900); return 0.22; }
      k.burst("bandpass", j(2400, 0.15), 2, t, 0.05, 0.3 * w, out); k.tone("sine", j(90), t, 0.06, 0.25 * w, out, 50); return 0.08; } },
  jump: { prio: 1, make(k, out, t) { k.burst("bandpass", k.j(600), 1.2, t, 0.16, 0.18, out, 1800, 0.02); k.burst("highpass", 3000, 1, t, 0.06, 0.08, out); return 0.2; } },
  land: { prio: 1, make(k, out, t, o) { const w = Math.min(2, o.weight || 1); k.tone("sine", k.j(85), t, 0.18 * w, 0.5 * w, out, 38); k.burst("lowpass", 900, 0.8, t, 0.12, 0.22 * w, out); return 0.25 * w; } },
  swing: { prio: 1, make(k, out, t, o) { const w = o.weight || 1, len = k.j(0.12 + 0.08 * w); k.burst("bandpass", k.j(900 / w), 1.6, t, len, 0.3, out, k.j(2600 / w), len * 0.4); return len + 0.05; } },
  hit: { prio: 2, make(k, out, t, o) { const w = Math.max(0.5, Math.min(3, o.weight || 1)); k.tone("sine", k.j(140 / Math.sqrt(w)), t, 0.12 * w, 0.55, out, 45); k.burst("bandpass", k.j(1800), 1.5, t, 0.05 + 0.04 * w, 0.45, out); if (w > 1.4) k.burst("lowpass", 400, 0.7, t, 0.3 * w, 0.4, out); return 0.15 + 0.15 * w; } },
  hurt: { prio: 3, make(k, out, t) { k.tone("sawtooth", k.j(220), t, 0.18, 0.18, out, 110); k.burst("lowpass", 700, 1, t, 0.14, 0.3, out); return 0.22; } },
  block: { prio: 2, make(k, out, t) { k.burst("bandpass", k.j(2600), 6, t, 0.16, 0.4, out); k.tone("triangle", k.j(880), t, 0.25, 0.1, out); return 0.3; } },
  cast: { prio: 2, make(k, out, t, o) { const base = { fire: 220, ice: 660, zap: 440, water: 330, earth: 110 }[o.element] || 440; k.tone("sine", k.j(base), t, 0.45, 0.22, out, base * 2.5); k.tone("triangle", k.j(base * 1.5), t + 0.05, 0.4, 0.08, out, base * 4); k.burst("highpass", 2400, 1, t, 0.35, 0.1, out, 6000, 0.08); return 0.5; } },
  explode: { prio: 3, make(k, out, t, o) { const w = o.weight || 1; k.burst("lowpass", k.j(2200), 0.7, t, 0.9 * w, 0.8, out, 120, 0.004); k.tone("sine", k.j(70), t, 0.7 * w, 0.8, out, 28); return 1 * w; } },
  pickup: { prio: 1, bus: "ui", make(k, out, t) { const f = k.j(660, 0.05); k.tone("sine", f, t, 0.08, 0.25, out); k.tone("sine", f * 1.5, t + 0.07, 0.12, 0.22, out); return 0.22; } },
  coin: { prio: 1, bus: "ui", make(k, out, t) { const f = k.j(1320, 0.04); k.tone("square", f, t, 0.06, 0.08, out); k.tone("sine", f * 1.5, t + 0.05, 0.22, 0.18, out); k.tone("sine", f * 2.7, t + 0.05, 0.12, 0.05, out); return 0.3; } },
  click: { prio: 0, bus: "ui", make(k, out, t) { k.tone("square", k.j(1800, 0.05), t, 0.025, 0.08, out); return 0.04; } },
  door: { prio: 1, make(k, out, t) { const o2 = k.tone("sawtooth", k.j(160), t, 0.5, 0.06, out, 120); const lfo = k.ctx.createOscillator(), lg = k.ctx.createGain(); lfo.frequency.value = 18; lg.gain.value = 30; lfo.connect(lg); lg.connect(o2.frequency); lfo.start(t); lfo.stop(t + 0.55); k.nodes.push(lfo); k.tone("sine", 70, t + 0.5, 0.2, 0.4, out, 40); return 0.75; } },
  splash: { prio: 1, make(k, out, t) { k.burst("bandpass", k.j(1300), 0.9, t, 0.45, 0.4, out, 400, 0.005); for (let i = 0; i < 3; i++) k.tone("sine", k.j(500, 0.4), t + 0.05 + i * 0.06, 0.08, 0.05, out, 1100); return 0.5; } },
  creak: { prio: 1, make(k, out, t) { const f = k.filt("bandpass", 600, 3, out); k.tone("sawtooth", k.j(90, 0.2), t, k.j(0.8), 0.12, f, k.j(130, 0.2)); return 0.9; } },
  drip: { prio: 0, bus: "ambience", make(k, out, t) { k.tone("sine", k.j(1400, 0.3), t, 0.06, 0.12, out, 600); return 0.08; } },
  bird: { prio: 0, bus: "ambience", make(k, out, t) { const f = k.j(2800, 0.25), n = 2 + ((k.rnd() * 4) | 0); for (let i = 0; i < n; i++) k.tone("sine", f * (1 + 0.15 * i), t + i * 0.09, 0.07, 0.07, out, f * (1.3 + 0.1 * i)); return 0.1 * n + 0.1; } },
  gull: { prio: 0, bus: "ambience", make(k, out, t) { const f = k.j(1100, 0.15); k.tone("sawtooth", f, t, 0.35, 0.05, out, f * 0.7); k.tone("sawtooth", f * 1.05, t + 0.4, 0.3, 0.04, out, f * 0.75); return 0.8; } },
  horn: { prio: 0, bus: "ambience", make(k, out, t) { k.tone("square", k.j(330, 0.05), t, 0.4, 0.03, out); k.tone("square", k.j(415, 0.05), t, 0.4, 0.025, out); return 0.45; } },
  animal: { prio: 1, make(k, out, t, o) { const kind = o.kind || "bird";
      if (kind === "cow") { const f = k.j(110), fl = k.filt("lowpass", 700, 2, out); k.tone("sawtooth", f, t, 1, 0.2, fl, f * 0.8); return 1.1; }
      if (kind === "hen") { for (let i = 0; i < 3; i++) k.tone("square", k.j(700, 0.2), t + i * 0.12, 0.06, 0.05, out, 500); return 0.45; }
      if (kind === "horse") { const f = k.j(400); k.tone("sawtooth", f, t, 0.6, 0.06, out, f * 1.6); k.tone("sawtooth", f * 1.6, t + 0.6, 0.5, 0.04, out, f * 0.7); return 1.2; }
      if (kind === "wolf") { const f = k.j(380); k.tone("sine", f, t, 1.4, 0.12, out, f * 1.5); return 1.5; }
      return PKSND_RECIPES.bird.make(k, out, t, o); } },
  hoof: { prio: 1, make(k, out, t, o) { const s = o.surface === "stone" ? 2400 : 900; k.tone("sine", k.j(150), t, 0.06, 0.3, out, 70); k.burst("bandpass", k.j(s), 2, t, 0.05, 0.25, out); return 0.08; } },
  shot: { prio: 3, make(k, out, t, o) { const w = o.weight || 1; k.burst("highpass", k.j(1500), 0.8, t, 0.06, 0.7, out); k.burst("lowpass", k.j(900), 0.8, t, 0.35 * w, 0.6, out, 150, 0.002); k.tone("sine", k.j(120), t, 0.2 * w, 0.5, out, 40); return 0.45 * w; } },
  zap: { prio: 2, make(k, out, t) { k.tone("sawtooth", k.j(1600), t, 0.12, 0.12, out, 200); k.burst("highpass", 4000, 1, t, 0.08, 0.12, out); return 0.15; } },
  boost: { prio: 2, make(k, out, t) { k.burst("bandpass", 500, 1, t, 0.6, 0.35, out, 3200, 0.05); k.tone("sawtooth", k.j(200), t, 0.5, 0.06, out, 600); return 0.65; } },
  boing: { prio: 2, make(k, out, t) { k.tone("sine", k.j(180), t, 0.35, 0.35, out, 520); return 0.4; } },
  whoosh: { prio: 1, make(k, out, t, o) { const len = o.len || 0.5; k.burst("bandpass", 400, 0.9, t, len, 0.3, out, 2400, len * 0.5); return len + 0.05; } },
  bell: { prio: 2, bus: "ui", make(k, out, t) { const f = k.j(880, 0.03); for (const [m, v] of [[1, 0.25], [2.76, 0.1], [5.4, 0.05]]) k.tone("sine", f * m, t, 1.2 / m, v, out); return 1.2; } },
  levelup: { prio: 3, bus: "ui", duck: "music", make(k, out, t) { const f = 523; [0, 4, 7, 12].forEach((s, i) => k.tone("triangle", f * 2 ** (s / 12), t + i * 0.08, 0.3, 0.2, out)); return 0.6; } },
  wave: { prio: 3, duck: "music", make(k, out, t) { const g = k.gain(out, 0); k.env(g, t, 0.25, 0.25, 0.9, 0.8, 0.4, 0.5); for (const m of [1, 1.5, 2]) k.osc("sawtooth", 110 * m, t, 1.3, k.filt("lowpass", 900, 0.8, g)); return 1.4; } },
  sting: { prio: 3, duck: "music", make(k, out, t, o) { const up = o.good !== false, f = up ? 392 : 220; (up ? [0, 4, 7, 12, 16] : [0, 3, 6]).forEach((s, i) => k.tone(up ? "triangle" : "sawtooth", f * 2 ** (s / 12), t + i * 0.11, 0.6, 0.16, out)); return 1.1; } },
  ultimate: { prio: 4, duck: "music", make(k, out, t) { k.burst("bandpass", 200, 0.7, t, 1.4, 0.4, out, 4000, 1.0); k.tone("sawtooth", 55, t, 1.6, 0.25, k.filt("lowpass", 600, 1, out), 110); PKSND_RECIPES.explode.make(k, out, t + 1.3, { weight: 1.2 }); return 2.5; } },
  heartbeat: { prio: 2, bus: "voice", make(k, out, t, o) { const v = 0.35 * (o.vol || 1); k.tone("sine", 60, t, 0.14, v, out, 40); k.tone("sine", 55, t + 0.22, 0.14, v * 0.75, out, 38); return 0.4; } },
  stinger: { prio: 4, duck: "music", make(k, out, t) { k.tone("sawtooth", 98, t, 1.2, 0.18, out, 92); k.tone("sawtooth", 104, t, 1.2, 0.16, out, 98); k.burst("highpass", 3000, 2, t, 0.4, 0.2, out); return 1.3; } },
  build: { prio: 2, make(k, out, t) { k.tone("square", k.j(220), t, 0.05, 0.15, out, 110); k.burst("bandpass", 1200, 2, t, 0.1, 0.3, out); return 0.15; } },
  pluck: { prio: 1, make(k, out, t) { k.burst("bandpass", k.j(700), 2, t, 0.12, 0.3, out, 300); k.tone("sine", k.j(300), t, 0.1, 0.12, out, 180); return 0.15; } },
  dig: { prio: 1, make(k, out, t) { k.burst("lowpass", k.j(900), 1, t, 0.14, 0.4, out, 300, 0.01); return 0.16; } },
  pour: { prio: 1, make(k, out, t) { k.burst("bandpass", k.j(1600), 1.5, t, 0.5, 0.18, out, 900, 0.05); return 0.55; } },
  alarm: { prio: 3, make(k, out, t) { for (let i = 0; i < 2; i++) k.tone("square", 880, t + i * 0.22, 0.15, 0.08, out, 660); return 0.5; } },
  ping: { prio: 2, bus: "ui", make(k, out, t) { k.tone("sine", 1760, t, 0.25, 0.15, out); k.tone("sine", 2640, t + 0.08, 0.2, 0.06, out); return 0.35; } },
};

/* held sounds: (k, out, t, opts) => { set(params) } */
const PKSND_LOOPS = {
  engine: { make(k, out, t, o) { const lp = k.filt("lowpass", 700, 2, k.gain(out, 0.16)); /* a saw at full scale is far louder than every other sound: brought to their level */ const a = k.osc("sawtooth", 45, t, 1e6, lp), b = k.osc("square", 45 * 1.01, t, 1e6, k.gain(lp, 0.4)); const sq = k.gain(out, 0), bp = k.filt("bandpass", 2200, 12, sq); k.hiss(t, 1e6, bp, true);
      return { set(q) { const sp = Math.max(0, q.speed || 0), f = 38 + sp * 2.2 + (q.boost ? 25 : 0); a.frequency.setTargetAtTime(f, k.ctx.currentTime, 0.08); b.frequency.setTargetAtTime(f * 1.01, k.ctx.currentTime, 0.08); lp.frequency.setTargetAtTime(500 + sp * 30, k.ctx.currentTime, 0.1); sq.gain.setTargetAtTime(q.drift ? 0.12 : 0, k.ctx.currentTime, 0.05); } }; } },
  wind: { bus: "ambience", make(k, out, t, o) { const g = k.gain(out, 0.3), f = k.filt("bandpass", o.freq || 420, 0.6, g); k.hiss(t, 1e6, f, true); const lfo = k.osc("sine", 0.11 + k.rnd() * 0.05, t, 1e6, k.gain(f.frequency, 160)); return { set(q) { if (q.strength != null) g.gain.setTargetAtTime(0.3 * q.strength, k.ctx.currentTime, 0.5); } }; } },
  sea: { bus: "ambience", make(k, out, t) { const g = k.gain(out, 0.25), f = k.filt("lowpass", 700, 0.5, g); k.hiss(t, 1e6, f, true); k.osc("sine", 0.085, t, 1e6, k.gain(g.gain, 0.18)); return {}; } },
  river: { bus: "ambience", make(k, out, t) { const g = k.gain(out, 0.2), f = k.filt("bandpass", 900, 0.7, g); k.hiss(t, 1e6, f, true); return {}; } },
  rain: { bus: "ambience", make(k, out, t) { const g = k.gain(out, 0.22), f = k.filt("highpass", 2500, 0.5, g); k.hiss(t, 1e6, f, true); return {}; } },
  fire: { make(k, out, t) { const g = k.gain(out, 0.25), f = k.filt("lowpass", 500, 0.6, g); k.hiss(t, 1e6, f, true); const c = k.gain(out, 0.12), hp = k.filt("highpass", 2500, 1, c); k.hiss(t, 1e6, hp, true); k.osc("square", 7, t, 1e6, k.gain(c.gain, 0.1)); return {}; } },
  hum: { bus: "ambience", make(k, out, t, o) { const g = k.gain(out, 0.06), b = o.base || 55; k.osc("sine", b, t, 1e6, g); k.osc("sine", b * 2, t, 1e6, k.gain(g, 0.5)); k.osc("triangle", b * 3, t, 1e6, k.gain(g, 0.2)); return {}; } },
  neon: { bus: "ambience", make(k, out, t) { const g = k.gain(out, 0.03); k.osc("sawtooth", 120, t, 1e6, k.filt("bandpass", 2400, 6, g)); return {}; } },
  traffic: { bus: "ambience", make(k, out, t) { const g = k.gain(out, 0.22), f = k.filt("lowpass", 260, 0.5, g); k.hiss(t, 1e6, f, true); k.osc("sine", 0.05, t, 1e6, k.gain(g.gain, 0.1)); return {}; } },
  crowd: { bus: "ambience", make(k, out, t) { const g = k.gain(out, 0.14); for (const f0 of [500, 900, 1400]) { const f = k.filt("bandpass", f0, 3, g); k.hiss(t, 1e6, f, true); k.osc("sine", 0.3 + k.rnd() * 0.6, t, 1e6, k.gain(g.gain, 0.04)); } return {}; } },
  storm: { make(k, out, t) { const g = k.gain(out, 0.3), f = k.filt("lowpass", 300, 0.6, g); k.hiss(t, 1e6, f, true); k.osc("sine", 0.4, t, 1e6, k.gain(g.gain, 0.15)); return { set(q) { if (q.vol != null) g.gain.setTargetAtTime(0.35 * q.vol, k.ctx.currentTime, 0.3); } }; } },
  beam: { make(k, out, t) { const lp = k.filt("lowpass", 1500, 4, k.gain(out, 0.16)); const a = k.osc("sawtooth", 110, t, 1e6, lp), b = k.osc("sawtooth", 112, t, 1e6, lp); k.osc("sine", 6, t, 1e6, k.gain(lp.frequency, 400)); return {}; } },
  drone: { bus: "voice", make(k, out, t) { const g = k.gain(out, 0.0), f = k.filt("lowpass", 400, 1, g); k.osc("sawtooth", 49, t, 1e6, f); k.osc("sawtooth", 51.9, t, 1e6, f); return { set(q) { g.gain.setTargetAtTime(0.15 * Math.max(0, Math.min(1, q.near || 0)), k.ctx.currentTime, 0.3); } }; } },
};

/* ambience by place and style: held layers plus one-shots now and then */
function pkSndAmbienceFor(bp) {
  const words = [bp && bp.prompt, bp && bp.name, bp && bp.style && bp.style.id, bp && bp.styleId, bp && bp.ambience, bp && bp.look && bp.look.ground, bp && bp.script && bp.script.theme && bp.script.theme.join && bp.script.theme.join(" "), bp && bp.kit].filter(Boolean).join(" ").toLowerCase();
  const night = bp && (bp.time === "night" || (bp.env && bp.env.time === "night"));
  const has = (re) => re.test(words); const L = { place: "meadow", layers: [], shots: [] };
  if (has(/station|space|orbit|starship|ship interior/)) Object.assign(L, { place: "station", layers: [["hum", { base: 50 }], ["hum", { base: 73 }]], shots: [["creak", 18]] });
  else if (has(/cyber|neon|city|metropolis|street/)) Object.assign(L, { place: "city", layers: [["traffic"], ...(has(/neon|cyber/) ? [["neon"]] : []), ["crowd"]], shots: [["horn", 9]] });
  else if (has(/haunt|ghost|graveyard|gothic|mansion|crypt|horror/)) Object.assign(L, { place: "haunted", layers: [["wind", { freq: 300 }]], shots: [["creak", 6]] });
  else if (has(/cave|cavern|mine|dungeon|underground|grotto/)) Object.assign(L, { place: "cave", layers: [["wind", { freq: 180 }]], shots: [["drip", 2.5]] });
  else if (has(/desert|dune|canyon|mesa|sand|mars|alien|wild west|frontier/)) Object.assign(L, { place: "desert", layers: [["wind", { freq: 520 }]], shots: [] });
  else if (has(/sea|ocean|harbou?r|beach|coast|island|pirate|cove|pier/)) Object.assign(L, { place: "sea", layers: [["sea"], ["wind", { freq: 700 }]], shots: [["gull", 7]] });
  else if (has(/snow|ice|frozen|arctic|winter/)) Object.assign(L, { place: "snow", layers: [["wind", { freq: 350 }]], shots: [] });
  else if (has(/forest|wood|jungle|grove|tree|valley|village|farm|meadow|garden/)) Object.assign(L, { place: "forest", layers: [["wind", { freq: 900 }]], shots: [["bird", 3.5]] });
  else Object.assign(L, { layers: [["wind", { freq: 900 }]], shots: [["bird", 5]] });
  if (has(/river|stream|waterfall/) && L.place !== "sea") L.layers.push(["river"]);
  if (has(/rain|storm/)) L.layers.push(["rain"]);
  if (night && L.place === "forest") L.shots = []; /* day by default: birds only by day */
  return L;
}

/* the score: a few voices on a scale, scheduled ahead; the state sets how busy it is, a change crossfades over a bar */
const PKSND_SCALES = { major: [0, 2, 4, 7, 9], minor: [0, 3, 5, 7, 10], dorian: [0, 2, 3, 7, 9], phryg: [0, 1, 5, 7, 8], whole: [0, 2, 4, 6, 8] };
function pkSndScoreFor(bp) {
  const w = [bp && bp.styleId, bp && bp.style && bp.style.id, bp && bp.kit, bp && bp.prompt].filter(Boolean).join(" ").toLowerCase();
  if (/horror|haunt|gothic|dark/.test(w)) return { root: 110, scale: "phryg", bpm: 70, wave: "sine" };
  if (/cyber|neon|sci|space|station|alien/.test(w)) return { root: 131, scale: "dorian", bpm: 112, wave: "sawtooth" };
  if (/candy|pastel|toy|cozy|farm|obby|rainbow/.test(w)) return { root: 262, scale: "major", bpm: 118, wave: "triangle" };
  if (/west|desert|frontier/.test(w)) return { root: 147, scale: "minor", bpm: 92, wave: "triangle" };
  if (/anime|arena|fight/.test(w)) return { root: 165, scale: "minor", bpm: 140, wave: "square" };
  if (/kart|race/.test(w)) return { root: 196, scale: "major", bpm: 150, wave: "square" };
  return { root: 196, scale: "major", bpm: 96, wave: "triangle" };
}
function pkSndMusic(eng, bp) {
  const S = pkSndScoreFor(bp), sc = PKSND_SCALES[S.scale]; let state = "calm", next = 0, step = 0, chord = 0, want = "calm", fadeT = 0, gainNode = null;
  const beat = 60 / S.bpm / 2; const PROG = [0, 3, 4, 2];
  const note = (deg, oct = 0) => S.root * 2 ** ((sc[((deg % sc.length) + sc.length) % sc.length] + 12 * (oct + Math.floor(deg / sc.length))) / 12);
  const ensure = () => { if (!gainNode && eng.ctx) { gainNode = eng.ctx.createGain(); gainNode.gain.value = 0.6; gainNode.connect(eng.buses.music); } return gainNode; };
  const blip = (f, t, len, vol, type) => { const c = eng.ctx, g = c.createGain(), o = c.createOscillator(); o.type = type || S.wave; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + len); o.connect(g); g.connect(ensure()); o.start(t); o.stop(t + len + 0.05); };
  const kick = (t) => { const c = eng.ctx, g = c.createGain(), o = c.createOscillator(); o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.12); g.gain.setValueAtTime(0.5, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.15); o.connect(g); g.connect(ensure()); o.start(t); o.stop(t + 0.2); };
  return { get state() { return state; }, get wanted() { return want; }, stop() { try { if (gainNode) { gainNode.gain.setTargetAtTime(0.0001, eng.ctx.currentTime, 0.2); const g = gainNode; setTimeout(() => { try { g.disconnect(); } catch (e) {} }, 1200); } } catch (e) {} gainNode = null; },
    set(s) { if (s !== want) { want = s; if (s === "victory" || s === "defeat") { eng.play("sting", { good: s === "victory" }); } } },
    tick() { if (!eng.started || !eng.ctx) return; const c = eng.ctx, t = c.currentTime; if (next < t) next = t + 0.05; ensure();
      while (next < t + 0.25) { const bar = step % 16 === 0; if (bar && want !== state) { /* crossfade at the bar */ try { gainNode.gain.setTargetAtTime(0.0001, next - 0.2, 0.1); gainNode.gain.setTargetAtTime(0.6, next + 0.1, 0.3); } catch (e) {} state = want === "victory" || want === "defeat" ? "calm" : want; if (want === "victory" || want === "defeat") want = "calm"; }
        if (bar) chord = PROG[(step / 16) % PROG.length | 0];
        const busy = state === "combat" ? 1 : state === "tension" ? 0.55 : 0.3;
        if (step % 8 === 0) for (const d of [0, 2, 4]) blip(note(chord + d, -1), next, beat * 7.5, 0.05, "sine");
        if (step % (state === "combat" ? 1 : 2) === 0 && eng.random() < busy) blip(note(chord + ((eng.random() * 7) | 0), 1), next, beat * 1.5, 0.035);
        if (step % 4 === 0) blip(note(chord, -2), next, beat * 3, state === "calm" ? 0.05 : 0.09, "triangle");
        if (state === "combat" && step % 4 === 0) kick(next); if (state === "tension" && step % 8 === 4) blip(note(chord + 1, 0), next, beat * 2, 0.03, "sine");
        next += beat; step++; } } };
}

/** wires the engine to one world: the ear on the camera, footsteps, the ambience and the score, and each kit's own events */
function pkSndWorld(api, o = {}) {
  const eng = o.engine || (typeof globalThis !== "undefined" && globalThis.__pkSound) || pkSndEngine(o);
  try { const old = globalThis.__pkSoundWorld; if (old && old.dispose) old.dispose(); } catch (e) {}
  try { globalThis.__pkSound = eng; } catch (e) {}
  const bp = api.bp || {}, cam = api.camera, ctl = api.ctl, held = {}, seen = typeof WeakSet !== "undefined" ? new WeakSet() : new Set(), prev = {};
  const amb = pkSndAmbienceFor(bp), music = pkSndMusic(eng, bp); let ambOn = false, shotT = {}, stepAcc = 0, wasGround = true, lastVy = 0, quietT = 0;
  const surfaceAt = () => { const w = ((bp.look && bp.look.ground) || bp.ground || amb.place || "").toString().toLowerCase(); if (/sand|dune|desert|regolith|dust/.test(w) || amb.place === "desert") return "sand"; if (/snow|ice/.test(w) || amb.place === "snow") return "snow"; if (/stone|rock|street|city|paved|tile|cobble/.test(w) || amb.place === "city" || amb.place === "cave") return "stone"; if (/metal|station|deck|chrome/.test(w) || amb.place === "station") return "metal"; if (/wood|plank|deck/.test(w)) return "wood"; return "grass"; };
  const surf0 = surfaceAt();
  /* behind a wall: the world's own ray from the ear to the sound, checked at most a few times a second per place (cached by cell) */
  if (api.phys && typeof api.phys.rayHit === "function" && typeof THREE !== "undefined") { const O = new THREE.Vector3(), D = new THREE.Vector3(), memo = new Map(); let memoT = 0;
    eng.occluded = (at, Lr) => { const t = eng.ctx ? eng.ctx.currentTime : 0; if (t - memoT > 0.25) { memo.clear(); memoT = t; } const key = ((at.x / 3) | 0) + ":" + ((at.z / 3) | 0); if (memo.has(key)) return memo.get(key);
      D.set(at.x - Lr.x, (at.y || 0) - Lr.y, at.z - Lr.z); const len = D.length(); let hit = false; if (len > 1.5) { D.divideScalar(len); O.set(Lr.x, Lr.y, Lr.z); try { const d = api.phys.rayHit(O, D, len - 0.8, true); hit = d != null && d < len - 1; } catch (e) {} } memo.set(key, hit); return hit; }; }
  const startAmb = () => { if (ambOn || !eng.started) return; ambOn = true; for (const [n, q] of amb.layers) { const h = eng.hold(n, { ...(q || {}), bus: "ambience" }); if (h) (held.amb ||= []).push(h); } };
  const pt = (x, y, z) => ({ x, y: y || 0, z });
  const near = (x, z, r) => ctl && ctl.body && Math.hypot(x - ctl.body.x, z - ctl.body.z) < r;
  const once = (e) => { if (!e || typeof e !== "object") return false; if (seen.has(e)) return false; seen.add(e); return true; };
  const diff = (key, v) => { const p = prev[key]; prev[key] = v; return p == null ? 0 : v - p; };
  const rise = (key, v) => { const p = prev[key]; prev[key] = !!v; return !p && !!v; };
  const kindOf = (e) => { if (!e) return ""; for (const f of ["k", "kind", "type", "e", "ev", "t"]) if (typeof e[f] === "string") return e[f]; return ""; }; /* t is often the time */
  const k = { kart: null };
  /* the race's own events come in through pkSnd("kart.events") from the play mode */
  const onKart = (evs) => { for (const e of evs || []) { if (e.count != null) eng.play("click", { vol: 1.5, bus: "ui" }); else if (e.go) eng.play("bell"); else if (e.finished) music.set(e.place === 1 || e.place == null ? "victory" : "defeat"); else if (e.lap != null) eng.play("bell", { vol: 1.2 }); else if (e.pad) eng.play("boost"); else if (e.item != null) eng.play("pickup"); else if (e.used) eng.play("zap"); else if (e.struck != null || e.slipped) eng.play("hit", { weight: 1.2 }); else if (e.slippedRival != null) eng.play("boing"); } };
  const tick = (dt) => {
    if (!eng.started) return; startAmb(); music.tick();
    if (cam) { const e = cam.rotation || {}; let yaw = 0; try { const d = cam.getWorldDirection ? cam.getWorldDirection(new THREE.Vector3()) : null; yaw = d ? Math.atan2(d.x, d.z) : e.y || 0; } catch (x) { yaw = e.y || 0; } eng.listener(cam.position.x, cam.position.y, cam.position.z, yaw); }
    /* ambience one-shots now and then */
    for (const [n, every] of amb.shots) { shotT[n] = (shotT[n] ?? every * eng.random()) - dt; if (shotT[n] <= 0) { shotT[n] = every * (0.5 + eng.random()); const b = ctl && ctl.body; const a = eng.random() * Math.PI * 2, r = 8 + eng.random() * 25; eng.play(n, { at: b ? pt(b.x + Math.cos(a) * r, b.y + 3, b.z + Math.sin(a) * r) : null, bus: "ambience", vol: 0.8 }); } }
    /* the hero: footsteps by speed and surface, jump and landing */
    const veh = (globalThis.__promisMode && globalThis.__promisMode.vehicle) || null, b = ctl && ctl.body;
    if (veh && veh.phys) { held.engine ||= eng.hold("engine", { vol: 0.5 }); if (held.engine) held.engine.set({ speed: Math.abs(veh.v || 0), drift: !!veh.drifting, boost: !!veh.boost }); if (rise("vboost", veh.boost)) eng.play("boost"); if (prev.vair && !veh.air) eng.play("land", { weight: 1.4 }); prev.vair = !!veh.air; }
    else { if (held.engine) { held.engine.stop(); held.engine = null; }
      if (b) { const sp = Math.hypot(b.vx || 0, b.vz || 0), g = !!b.onGround; const water = typeof api.water === "function" ? api.water(b.x, b.z) : null; const surface = water != null && water > b.y - 0.2 ? "water" : surf0;
        if (g && sp > 0.8) { stepAcc += dt * (1.2 + sp * 0.28); if (stepAcc > 1) { stepAcc = 0; eng.play("step", { surface, at: pt(b.x, b.y, b.z), vol: Math.min(1, 0.4 + sp / 10), prio: 0 }); } } else stepAcc = 0.7;
        if (wasGround && !g && (b.vy || 0) > 2) eng.play("jump", { at: pt(b.x, b.y, b.z) }); if (!wasGround && g && lastVy < -4) eng.play("land", { weight: Math.min(2, -lastVy / 9), at: pt(b.x, b.y, b.z) }); wasGround = g; lastVy = b.vy || 0;
        const hp = ctl.hp; if (hp != null && diff("hp", hp) < 0) eng.play("hurt"); } }
    let mood = "calm";
    /* each kit's own state */
    const A = api;
    try { const ad = A.adventure; if (ad) { if (rise("glide", ad.glide && ad.glide.open)) eng.play("whoosh", { len: 0.6 }); if (ad.glide && ad.glide.open) { held.glide ||= eng.hold("wind", { freq: 1200 }); } else if (held.glide) { held.glide.stop(); held.glide = null; } if (diff("adv.flames", ad.state.flames) > 0) eng.play("cast", { element: "fire" }); if (ad.elements && ad.elements.burned > 0) { held.fire ||= eng.hold("fire", { vol: 0.6 }); } else if (held.fire) { held.fire.stop(); held.fire = null; } if (diff("adv.opened", ad.state.opened) > 0) eng.play("sting"); if (rise("adv.rev", ad.revealed)) eng.play("bell"); if (ad.stamina && rise("adv.tired", ad.stamina.tired)) eng.play("hurt", { vol: 0.5 }); } } catch (e) {}
    try { const F = A.arenaFight, m = F && F.match; if (m) { mood = m.over ? "calm" : "combat"; for (const s of ["a", "b"]) { const f = m[s]; if (!f) continue; const d = diff("ar.hp" + s, f.hp); if (d < 0) eng.play(d < -60 ? "explode" : "hit", { weight: Math.min(3, 0.6 - d / 40), at: F.origin ? pt(F.origin.x + f.x, F.origin.y + f.y, F.origin.z + f.z) : null }); if (rise("ar.act" + s + "swing", f.act && /light|heavy|swing|strike|smash|launch/.test(f.act))) eng.play("swing", { weight: /heavy|smash/.test(f.act) ? 2 : 1 }); if (rise("ar.dash" + s, f.act && /dash|blink|after/.test(f.act))) eng.play("whoosh", { len: 0.25 }); }
        for (const e of m.events || []) if (once(e)) { const t2 = kindOf(e); if (t2 === "ult") eng.play("ultimate"); else if (t2 === "parry") eng.play("block"); else if (t2 === "blink") eng.play("whoosh", { len: 0.25 }); else if (t2 === "perfect") eng.play("sting"); else if (t2 === "overdrive") eng.play("levelup"); else if (t2 === "beam") eng.play("zap"); } if (m.clash && (m.clash.on || m.clash.t > 0)) { held.beam ||= eng.hold("beam", { vol: 0.5 }); } else if (held.beam) { held.beam.stop(); held.beam = null; } for (const sh of m.shots || []) if (once(sh)) eng.play("zap"); if (rise("ar.over", m.over)) music.set(m.winner && m.winner.id === "a" ? "victory" : "defeat"); if (diff("ar.round", m.round) > 0) eng.play("bell"); } } catch (e) {}
    try { const O = A.obby, s = O && O.state; if (s) { mood = "tension"; if (diff("ob.sec", s.section) > 0) eng.play("bell"); if (diff("ob.resp", s.respawns) > 0) eng.play("whoosh", { len: 0.4 }); if (diff("ob.bounce", s.bounces) > 0) eng.play("boing"); if (diff("ob.knock", s.knocks) > 0) eng.play("hit", { weight: 1.3 }); if (diff("ob.gems", s.gems) > 0) eng.play("coin"); if (rise("ob.fin", s.finished)) music.set("victory"); if (rise("ob.run", s.running)) eng.play("bell"); } } catch (e) {}
    try { const Hd = A.horde, s = Hd && Hd.sim; if (s) { mood = s.over ? "calm" : s.bossUp && !s.bossDown ? "combat" : s.t > 20 ? "combat" : "tension"; const kl = diff("hd.k", s.kills); if (kl > 0) eng.play("hit", { weight: 0.7, gap: 0.06, vol: 0.6 }); if (diff("hd.lv", s.level) > 0) eng.play("levelup"); if (diff("hd.xp", s.xp) > 0) eng.play("pickup", { gap: 0.08, vol: 0.5 }); if (rise("hd.boss", s.bossUp)) eng.play("wave"); if (rise("hd.won", s.won)) music.set("victory"); else if (rise("hd.over", s.over && !s.won)) music.set("defeat"); if (diff("hd.coin", s.coins) > 0) eng.play("coin", { gap: 0.1 }); const evs = Array.isArray(s.events) ? s.events : []; for (const e of evs) if (once(e) && /evo/.test(kindOf(e))) eng.play("ultimate"); } } catch (e) {}
    try { const W = A.western; if (W) { const gt = W.gait && W.gait.gait; if (gt && gt !== "stand" && W.gait.cadence > 0) { prev.hoofT = (prev.hoofT || 0) + dt * W.gait.cadence; const beats = gt === "walk" ? 4 : gt === "trot" ? 2 : 3; if (prev.hoofT > 1 / beats) { prev.hoofT = 0; const hb = ctl && ctl.body; eng.play("hoof", { at: hb ? pt(hb.x, hb.y, hb.z) : null }); } } if (diff("w.shot", W.lastShot) !== 0 && prev["w.shot.init"]) eng.play("shot"); prev["w.shot.init"] = true; for (const e of W.events || []) if (once(e)) { const t2 = kindOf(e); if (/whistle/.test(t2)) eng.play("animal", { kind: "horse", vol: t2 === "whistle-far" ? 0.4 : 0.8 }); else if (t2 === "brush" || t2 === "feed") eng.play("pluck"); else if (t2 === "sold" || t2 === "pelt") eng.play("coin"); else if (t2 === "encounter-done") eng.play("sting"); else if (t2 === "rest") eng.play("bell"); }
      if (rise("w.eye", W.eye && W.eye.on)) eng.play("whoosh", { len: 0.8 }); if (diff("w.coin", W.coin) > 0) eng.play("coin"); if (rise("w.enc", W.enc && W.enc.active)) eng.play("sting", { good: false }); if (eng.random() < dt / 40 && W.animals && W.animals.length) { const an = W.animals[(eng.random() * W.animals.length) | 0]; if (an && an.x != null) eng.play("animal", { kind: "horse", at: pt(an.x, an.y, an.z), vol: 0.5 }); } } } catch (e) {}
    try { const Fm = A.farm; if (Fm && Fm.farm) { if (diff("f.harv", Fm.farm.harvested) > 0) eng.play("pluck"); if (diff("f.sold", Fm.farm.sold) > 0) eng.play("coin"); if (diff("f.day", Fm.day && Fm.day.day) > 0) eng.play("bell"); for (const e of Fm.events || []) if (once(e)) { const t2 = kindOf(e); if (/harvest|sold/.test(t2)) continue; /* counted above */ eng.play(/till|hoe/.test(t2) ? "dig" : /water/.test(t2) ? "pour" : /plant/.test(t2) ? "dig" : /egg|milk|collect|feed/.test(t2) ? "pickup" : /gift|heart|request-done|upgrade/.test(t2) ? "bell" : /place|decor/.test(t2) ? "build" : /morning/.test(t2) ? "bird" : "click"); } if (eng.random() < dt / 25 && Fm.animals && Fm.animals.length) { const an = Fm.animals[(eng.random() * Fm.animals.length) | 0]; const kd = an && /cow/.test(an.kind || an.id || "") ? "cow" : "hen"; if (an && an.x != null) eng.play("animal", { kind: kd, at: pt(an.x, an.y || 0, an.z), vol: 0.6 }); } } } catch (e) {}
    try { const T = A.towers, s = T && T.sim; if (s) { mood = s.alive > 0 ? "combat" : "tension"; if (diff("t.wave", s.wave) > 0) eng.play("wave"); if (diff("t.lives", s.lives) < 0) eng.play("alarm"); if (diff("t.k", s.kills) > 0) eng.play("hit", { weight: 0.7, gap: 0.07, vol: 0.55 }); if (diff("t.tw", (s.towers || []).length) > 0) eng.play("build"); let shots = 0; if (s.llife) for (let i = 0; i < s.llife.length; i++) if (s.llife[i] > 0) shots++; if (diff("t.shots", shots) > 0) eng.play("zap", { gap: 0.05, vol: 0.4 }); if (rise("t.won", s.won)) music.set("victory"); else if (rise("t.over", s.over && !s.won)) music.set("defeat"); } } catch (e) {}
    try { const Rv = A.royale, s = Rv && Rv.sim; if (s) { mood = s.over ? "calm" : "tension"; for (const e of s.events || []) if (once(e)) { const t2 = kindOf(e), at = e.x != null ? pt(e.x, e.y || 1, e.z) : null; if (t2 === "shot") { eng.play("shot", { at, weight: 0.8 }); mood = "combat"; } else if (t2 === "build") eng.play("build", { at }); else if (t2 === "break") eng.play("hit", { at, weight: 1.5 }); else if (t2 === "gather") eng.play("dig", { at }); else if (t2 === "out") eng.play("sting", { good: false }); else if (t2 === "win") music.set("victory"); }
        const me = (s.actors || []).find((x) => x && (x.human || x.id === "me")); if (me && s.storm) { let out = 0; try { const st = s.storm(s.t); if (st && st.r != null) out = Math.max(0, Math.hypot(me.x - st.x, me.z - st.z) - st.r); } catch (e) {} held.storm ||= eng.hold("storm", { vol: 0.2 }); if (held.storm) held.storm.set({ vol: Math.min(1, 0.15 + out / 20) }); } } } catch (e) {}
    try { const Mb = A.moba, s = Mb && Mb.sim; if (s) { mood = s.over ? "calm" : "tension"; if (diff("m.wave", s.waveN) > 0) eng.play("horn", { vol: 2, bus: "effects" }); const me = Mb._me; if (me) { if (diff("m.kills", me.kills) > 0) eng.play("sting"); if (diff("m.deaths", me.deaths) > 0) eng.play("sting", { good: false }); if (diff("m.cs", me.cs) > 0) eng.play("coin", { gap: 0.1, vol: 0.5 }); if (me.hitHeroT != null && s.t - me.hitHeroT < 3) mood = "combat"; } for (const e of s.events || []) if (once(e)) { const t2 = kindOf(e), mine = me && e.h === me.i, at = e.x != null ? pt(e.x, 1, e.z) : null, q = mine ? 1 : 0.4;
          if (t2 === "cast") eng.play(e.slot === 3 ? "ultimate" : "cast", { element: ["fire", "ice", "zap", "earth"][e.slot || 0], vol: q, at: mine ? null : at, gap: mine ? 0 : 0.08 }); else if (t2 === "hit" || t2 === "swing") eng.play(t2, { vol: 0.5, gap: 0.05, at }); else if (t2 === "tower-shot") eng.play("zap", { at, gap: 0.1 }); else if (t2 === "level" && mine) eng.play("levelup"); else if (t2 === "down" && mine) eng.play("hurt"); else if (t2 === "core") eng.play("explode", { weight: 2 }); else if (t2 === "tower") eng.play("explode"); else if (t2 === "burst") eng.play("explode", { at, vol: 0.6 }); else if (t2 === "camp") eng.play("animal", { kind: "wolf", at }); }
        if (rise("m.over", s.over)) music.set(me && s.winner === me.team ? "victory" : "defeat"); } } catch (e) {}
    try { const D = A.dungeon, s = D && D.sim; if (s) { const fight = typeof s.inCombat === "function" ? !!s.inCombat() : false; mood = fight ? "combat" : D.inside ? "tension" : "calm"; const me = typeof s.me === "function" ? s.me() : null; if (me && me.cd) for (const kk of Object.keys(me.cd)) if (diff("d.cd" + kk, me.cd[kk] > 0 ? 1 : 0) > 0) eng.play(/heal|mend|light/i.test(kk) ? "cast" : "swing", { element: "water" }); for (const e of s.events || []) if (once(e)) { const t2 = kindOf(e); if (/hit|dmg|damage|kick/.test(t2)) eng.play("hit", { gap: 0.05, vol: 0.6 }); else if (/heal/.test(t2)) eng.play("cast", { element: "water", gap: 0.2 }); else if (/phase|tele/.test(t2)) eng.play(e.kind === "wipe" || /phase/.test(t2) ? "wave" : "alarm"); else if (t2 === "land") eng.play("explode", { weight: 1.3 }); else if (/loot|drop|found/.test(t2)) eng.play("coin"); else if (t2 === "quest") eng.play("bell"); else if (t2 === "kill") eng.play("hit", { weight: 1.8 }); else if (t2 === "died") eng.play("sting", { good: false }); } if (rise("d.in", D.inside)) eng.play("door"); if (rise("d.clear", s.cleared)) music.set("victory"); } } catch (e) {}
    try { const Hr = A.horror, s = Hr && Hr.sim; if (s) { mood = "tension"; const me = (s.players || [])[0], th = (s.threats || [])[0], Ox = (Hr.origin && Hr.origin.x) || 0, Oy = (Hr.origin && Hr.origin.y) || 0, Oz = (Hr.origin && Hr.origin.z) || 0; if (me && th) { const d = Math.hypot((th.x || 0) - (me.x || 0), (th.z || 0) - (me.z || 0)); held.drone ||= eng.hold("drone", {}); if (held.drone) held.drone.set({ near: 1 - Math.min(1, d / 30) }); const rate = d < 25 ? 0.5 + (25 - d) / 25 * 1.5 : 0; if (rate > 0) { prev.hb = (prev.hb || 0) + dt * rate; if (prev.hb > 1) { prev.hb = 0; eng.play("heartbeat", { vol: 0.4 + rate / 3 }); } } if (th.state === "chase" || th.chasing) mood = "combat"; }
        for (const e of s.events || []) if (once(e)) { const t2 = kindOf(e); const at = e.x != null ? pt(Ox + e.x, Oy + (e.y || 0) + 1, Oz + e.z) : null; if (t2 === "lift-start") eng.play("click", { at, vol: 0.8 }); else if (t2 === "lift-stop") eng.play("bell", { at, vol: 0.45 }); else if (t2 === "lift-door") eng.play("door", { at, vol: 0.7 }); /* FEEL-C2: the lift */ else if (t2 === "heard") eng.play("creak", { at, vol: 1 }); else if (/spotted/.test(t2)) eng.play("stinger"); else if (t2 === "step") eng.play("step", { surface: "wood", at, vol: 0.7, gap: 0.12 }); else if (t2 === "lure") eng.play("ping", { at }); else if (/pick|key/.test(t2)) eng.play("pickup"); else if (/home|deposit/.test(t2)) eng.play("coin"); else if (/down/.test(t2)) eng.play("hurt"); else if (/revive/.test(t2)) eng.play("bell"); else if (/drop/.test(t2)) { if (!e.loud) eng.play("hit", { weight: 0.8 }); } /* a loud drop is voiced by its noise below */ else if (/ping/.test(t2)) eng.play("ping"); else if (/end/.test(t2)) music.set(s.won ? "victory" : "defeat"); }
        const Lc = s.lift; if (Lc && Lc.moving) { held.lift ||= eng.hold("hum", { base: 70, vol: 0.7 }); } else if (held.lift) { held.lift.stop(0.3); held.lift = null; } /* FEEL-C2: the car hums while it rides */
        /* POLISH-C: the players' own noise, voiced by what made it, where it was (the building sits at the kit's origin): a run is loud boards, a heavy
           relic dragged alone scrapes, a drop crashes, a word carries; a walk is the hero's own footstep already, so only a friend's is voiced; and the
           house answers when a threat has heard it */
        const mine = (by) => by === (me ? me.i : 0);
        for (const snd of s.sounds || []) { if (!once(snd) || snd.x == null) continue; const at = pt(Ox + snd.x, Oy + (snd.y || 0) + 0.2, Oz + snd.z), w = snd.what;
          if (w === "run") { eng.play("step", { surface: "wood", at, vol: 1, gap: 0.1, heavy: 1 }); eng.play("creak", { at, vol: 0.7 }); }
          else if (w === "drag") eng.play("dig", { at, vol: 0.7 });
          else if (w === "drop") eng.play("hit", { at, weight: 1.6 });
          else if (w === "talk") eng.play("pluck", { at, vol: 0.6 });
          else if (w === "walk") { if (!mine(snd.by)) eng.play("step", { surface: "wood", at, vol: 0.35 }); }
          else eng.play("creak", { at, vol: 0.5 }); } } } catch (e) {}
    if (!A.arenaFight && !A.horde && !A.towers && !A.royale && !A.moba && !A.dungeon && !A.horror && !A.obby) { const fighting = A.play && A.play.state && A.play.state.fighting; mood = veh && veh.phys ? "tension" : fighting ? "combat" : "calm"; }
    music.set(mood === music.wanted || music.wanted === "victory" || music.wanted === "defeat" ? music.wanted : mood);
  };
  const off = api.stage && api.stage.loop ? api.stage.loop((dt) => { try { tick(dt); } catch (e) {} }) : null;
  try { globalThis.pkSnd = (name, q = {}) => { if (name === "kart.events") return onKart(q.ev); return eng.play(name, q); }; } catch (e) {}
  const self = { engine: eng, music, ambience: amb, tick, surface: surf0, held, dispose() { try { if (typeof off === "function") off(); } catch (e) {} for (const h of Object.values(held).flat()) { try { h && h.stop && h.stop(0.2); } catch (e) {} } for (const k2 of Object.keys(held)) delete held[k2]; music.stop && music.stop(); } };
  try { globalThis.__pkSoundWorld = self; } catch (e) {}
  return self;
}

/* for the tests and the console: the pieces by name */
try { globalThis.__pkSndLib = { pkSndEngine, pkSndWorld, pkSndAmbienceFor, pkSndScoreFor, pkSndMusic, recipes: PKSND_RECIPES, loops: PKSND_LOOPS }; } catch (e) {}
