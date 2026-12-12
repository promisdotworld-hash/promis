
/* ---------- the anime layer (front K3) ----------
   A layer any kit can wear: the impact language (hit-stop, impact frames, speed lines, camera punch, sound-word bursts), ultimates with a
   cut-in portrait and a camera path, lock-on with soft target switching, and presentation (name cards, comic-panel story beats).
   Original content only: the words, shapes and timings are Promis's own. The cores (pkImpact, pkUltimate, pkLockOn, pkPanels) are plain
   functions with no three.js in them, so a test loads this file alone and runs them; pkAnimeLayer joins them to a world. */

/** Sound-word bursts: Promis's own, never a known series' lettering. */
const PKN_WORDS = { light: ["TAK", "PAH", "SHK"], heavy: ["KRAKK", "THOOM", "BWOM"], launch: ["VWOOP", "HUP"], beam: ["VRRRM", "ZHAAA"], clash: ["GRRRK", "SKREE"], ult: ["KA-THOOM", "SHAAANG"], dodge: ["SHF"], parry: ["KLANG"], break: ["KRSHH", "CRUNCH"] };

/** The impact language for one hit. hitstop is the freeze in seconds (60 to 80 ms by kind), frames the impact frames in flat colour
    (0 for light hits, 1 to 3 for heavy ones), shake and punch the camera's kick, lines whether speed lines flash, word a sound-word. */
function pkImpact(o = {}) {
  const base = o.hitstop ?? 0.07, n = { i: 0 };
  return {
    hit(kind = "light", power = 1) {
      const stop = kind === "light" ? base - 0.008 : kind === "launch" ? base : kind === "heavy" ? base + 0.006 : kind === "ult" ? base + 0.01 : base;
      const frames = kind === "light" ? 0 : kind === "ult" ? 3 : kind === "heavy" || kind === "launch" ? (power > 1.4 ? 2 : 1) : 1;
      const list = PKN_WORDS[kind] || PKN_WORDS.light, word = list[n.i++ % list.length];
      return { stop: Math.max(0.06, Math.min(0.08, stop)), frames, shake: Math.min(1, 0.18 * power * (kind === "light" ? 0.6 : 1.4)), punch: kind === "light" ? 0.02 : 0.06 * power, lines: kind !== "light", word };
    },
  };
}

/** An ultimate: cut-in portrait, charge, release, impact, under four seconds and skippable. The camera follows a path of keys
    (offsets from the user, looking at the target). step(dt) returns the phase and the camera key; done when the phases end. */
function pkUltimate(o = {}) {
  const phases = o.phases || [["cutin", 0.6], ["charge", 0.8], ["release", 1.4], ["impact", 0.6]], total = phases.reduce((a, p) => a + p[1], 0);
  const keys = o.path || [{ t: 0, off: [1.2, 1.4, 2.2] }, { t: 0.6, off: [-1.6, 0.4, 1.6] }, { t: 1.4, off: [0.6, 0.3, -3.2] }, { t: 2.8, off: [3.5, 2.6, 4.5] }, { t: total, off: [4, 3, 6] }];
  const u = { t: 0, total, done: false, skipped: false, phase: phases[0][0], dmg: o.dmg ?? 320, hitAt: phases[0][1] + phases[1][1] + phases[2][1] * 0.6, hit: false };
  u.key = () => { for (let i = 0; i < keys.length - 1; i++) { const a = keys[i], b = keys[i + 1]; if (u.t <= b.t) { const k = (u.t - a.t) / Math.max(1e-6, b.t - a.t); return a.off.map((v, j) => v + (b.off[j] - v) * k); } } return keys[keys.length - 1].off; };
  u.step = (dt) => { if (u.done) return u; u.t = Math.min(total, u.t + dt); let acc = 0; for (const [p, d] of phases) { if (u.t <= acc + d) { u.phase = p; break; } acc += d; }
    if (!u.hit && u.t >= u.hitAt) u.hit = true; if (u.t >= total) { u.done = true; u.phase = "done"; } return u; };
  u.skip = () => { if (u.done) return u; u.skipped = true; u.t = Math.max(u.t, u.hitAt); u.hit = true; u.t = total; u.done = true; u.phase = "done"; return u; };
  return u;
}

/** Lock-on: the nearest target in front within range; next() moves to the next target round the circle (soft: the camera eases there).
    camera(user, target, big) gives a camera position behind the user and a look point between them, lower and wider for a big move. */
function pkLockOn(o = {}) {
  const range = o.range ?? 40, L = { target: null, ease: 0 };
  L.pick = (user, targets) => { let best = null, bd = 1e9; for (const t of targets) { if (t.dead) continue; const d = Math.hypot(t.x - user.x, t.z - user.z); if (d > range) continue; const fx = Math.sin(user.face ?? 0), fz = Math.cos(user.face ?? 0), dot = ((t.x - user.x) * fx + (t.z - user.z) * fz) / Math.max(1e-6, d), s = d * (1.6 - dot); if (s < bd) { bd = s; best = t; } } if (best !== L.target) { L.target = best; L.ease = 0; } return best; };
  L.next = (user, targets) => { const live = targets.filter((t) => !t.dead && Math.hypot(t.x - user.x, t.z - user.z) <= range); if (!live.length) { L.target = null; return null; } const ang = (t) => Math.atan2(t.x - user.x, t.z - user.z); live.sort((a, b) => ang(a) - ang(b)); const i = live.indexOf(L.target); L.target = live[(i + 1) % live.length]; L.ease = 0; return L.target; };
  L.camera = (user, target, big = false, dt = 1 / 60) => { L.ease = Math.min(1, L.ease + dt * 3); if (!target) return null; const dx = target.x - user.x, dz = target.z - user.z, d = Math.max(0.5, Math.hypot(dx, dz)), ux = dx / d, uz = dz / d, back = big ? 7.5 : 5.5, up = big ? 0.7 : 2.4;
    return { x: user.x - ux * back + uz * (big ? 2.4 : 1.2), y: (user.y ?? 0) + up, z: user.z - uz * back - ux * (big ? 2.4 : 1.2), lookX: user.x + dx * 0.5, lookY: ((user.y ?? 0) + (target.y ?? 0)) / 2 + (big ? 1.8 : 1.2), lookZ: user.z + dz * 0.5, ease: L.ease, low: big }; };
  return L;
}

/** Presentation: a name card for a fighter's intro, and story beats as comic panels (each a line and a mood), shown one at a time. */
function pkNameCard(name, title, o = {}) { return { name: String(name || "").slice(0, 24), title: String(title || "").slice(0, 40), side: o.side || "left", t: 0, dur: o.dur ?? 1.8 }; }
function pkPanels(beats = [], o = {}) {
  const P = { beats: beats.slice(0, 6).map((b) => (typeof b === "string" ? { line: b, mood: "calm" } : b)), i: 0, t: 0, per: o.per ?? 2.2, done: !beats.length };
  P.step = (dt) => { if (P.done) return P; P.t += dt; if (P.t >= P.per) { P.t = 0; P.i++; if (P.i >= P.beats.length) P.done = true; } return P; };
  P.skip = () => { P.done = true; return P; }; P.now = () => (P.done ? null : P.beats[P.i]);
  return P;
}

/** Speed lines and impact frames as a screen overlay (DOM; nothing when there is no document). */
function pkAnimeOverlay() {
  const D = typeof document !== "undefined" && document.body ? document : null; if (!D) return { flash() {}, word() {}, lines() {}, card() {}, panel() {}, cutin() {}, remove() {} };
  const root = D.createElement("div"); root.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:40;overflow:hidden"; D.body.appendChild(root);
  const flash = D.createElement("div"); flash.style.cssText = "position:absolute;inset:0;opacity:0;background:radial-gradient(ellipse at center,rgba(255,255,255,.55) 0%,rgba(255,255,255,.12) 45%,transparent 75%)"; root.appendChild(flash); /* an impact frame is a soft burst of light, never the whole screen turned white or inverted */
  const lines = D.createElement("div"); lines.style.cssText = "position:absolute;inset:-20%;opacity:0;background:repeating-conic-gradient(from 0deg at 50% 50%,transparent 0deg 4deg,rgba(255,255,255,.55) 4.4deg 4.8deg);transition:opacity .25s"; root.appendChild(lines);
  const T = (f, ms) => (typeof setTimeout === "function" ? setTimeout(f, ms) : f());
  return {
    flash(frames = 1) { if (!frames) return; flash.style.opacity = "0.7"; T(() => { flash.style.opacity = "0"; }, Math.round(frames * 16.7)); },
    lines(on = true) { lines.style.opacity = on ? "1" : "0"; if (on) T(() => { lines.style.opacity = "0"; }, 220); },
    word(text, x = 0.5, y = 0.4) { const w = D.createElement("div"); w.textContent = text; w.style.cssText = `position:absolute;left:${x * 100}%;top:${y * 100}%;transform:translate(-50%,-50%) rotate(-8deg);font:900 64px/1 system-ui,sans-serif;color:#fff;-webkit-text-stroke:3px #000;letter-spacing:.04em;transition:transform .5s,opacity .5s`; root.appendChild(w); T(() => { w.style.opacity = "0"; w.style.transform = "translate(-50%,-80%) rotate(-8deg) scale(1.3)"; }, 120); T(() => w.remove(), 700); },
    card(c) { const el = D.createElement("div"); el.style.cssText = `position:absolute;${c.side === "right" ? "right" : "left"}:6%;bottom:22%;padding:14px 28px;background:linear-gradient(90deg,#000c,#0000);color:#fff;font:800 40px/1.1 system-ui,sans-serif;transform:skewX(-12deg)`; el.innerHTML = `<div>${c.name}</div><div style="font-size:16px;font-weight:600;opacity:.8">${c.title}</div>`; root.appendChild(el); T(() => el.remove(), Math.round(c.dur * 1000)); },
    panel(b) { const el = D.createElement("div"); el.style.cssText = "position:absolute;left:50%;top:12%;transform:translateX(-50%);max-width:70%;padding:18px 26px;background:#fff;color:#111;border:4px solid #111;font:700 22px/1.35 system-ui,sans-serif;box-shadow:8px 8px 0 #111"; el.textContent = b.line; root.appendChild(el); T(() => el.remove(), 2100); },
    /* POLISH-A: the ultimate's cut-in: a slanted band across the screen with the fighter's own portrait (rendered from the hero at load) and name */
    cutin(src, name, dur = 0.6) { const el = D.createElement("div"); el.className = "pk-cutin"; el.style.cssText = "position:absolute;left:-10%;right:-10%;top:30%;height:26%;transform:skewY(-6deg) translateX(-100%);background:linear-gradient(90deg,#000e 0%,#111c 60%,#0000 100%);border-top:4px solid #fff;border-bottom:4px solid #fff;display:flex;align-items:center;gap:24px;padding-left:16%;transition:transform .18s ease-out;overflow:hidden";
      if (src) { const im = D.createElement("img"); im.src = src; im.alt = ""; im.style.cssText = "height:120%;transform:skewY(6deg);filter:drop-shadow(0 0 12px #fff8)"; el.appendChild(im); }
      const n = D.createElement("div"); n.textContent = String(name || ""); n.style.cssText = "font:900 54px/1 system-ui,sans-serif;color:#fff;-webkit-text-stroke:2px #000;transform:skewY(6deg)"; el.appendChild(n); root.appendChild(el);
      T(() => { el.style.transform = "skewY(-6deg) translateX(0)"; }, 16); T(() => { el.style.transform = "skewY(-6deg) translateX(100%)"; }, Math.round(dur * 1000)); T(() => el.remove(), Math.round(dur * 1000) + 300); return el; },
    remove() { root.remove(); },
  };
}

/** Switches the layer on for a world of any kit: o = { impact, ultimates, lockOn, moves, presentation } (all on by default). Returns hooks
    the kit calls: hit(kind, power) (gives the hit-stop to apply), ultimate(), card(name, title, side), story(beats). */
function pkAnimeLayer(world = {}, o = {}) {
  const on = { impact: true, ultimates: true, lockOn: true, moves: true, presentation: true, ...o }, ov = pkAnimeOverlay(), imp = pkImpact(o), lock = on.lockOn ? pkLockOn(o) : null;
  const L = { on, lock, active: null, story: null, freeze: 0, slow: 1, slowFor: 0, events: [] };
  L.hit = (kind, power = 1) => { if (!on.impact) return { stop: 0 }; const h = imp.hit(kind, power); const st = (typeof pkStopGate === "function" ? pkStopGate : (x) => x)(h.stop); L.freeze = Math.max(L.freeze, st); if (st) ov.flash(h.frames); if (h.lines) ov.lines(true); ov.word(h.word, 0.45 + Math.random() * 0.1, 0.35 + Math.random() * 0.1); if (world.shake) world.shake(h.shake, h.punch); L.events.push({ kind: "hit", ...h }); return h; };
  L.slowmo = (scale = 0.35, dur = 1.2) => { L.slow = scale; L.slowFor = dur; L.events.push({ kind: "slowmo", scale, dur }); };
  L.ultimate = (opt = {}) => { if (!on.ultimates) return null; L.active = pkUltimate(opt); ov.lines(true); if (opt.portrait || opt.name) { ov.cutin(opt.portrait || null, opt.name, (opt.phases && opt.phases[0] && opt.phases[0][1]) || 0.6); L.events.push({ kind: "cutin", portrait: opt.portrait || null, name: opt.name || "" }); } L.events.push({ kind: "ultimate" }); return L.active; };
  L.card = (name, title, side) => { if (!on.presentation) return null; const c = pkNameCard(name, title, { side }); ov.card(c); return c; };
  L.storyBeats = (beats) => { if (!on.presentation) return null; L.story = pkPanels(beats); const b = L.story.now(); if (b) ov.panel(b); return L.story; };
  /** advance by the real dt; returns the dt the world should run (0 while frozen, scaled in slow motion) */
  L.step = (dt) => { if (L.active && !L.active.done) L.active.step(dt); if (L.story && !L.story.done) { const i = L.story.i; L.story.step(dt); const b = L.story.now(); if (b && L.story.i !== i) ov.panel(b); }
    if (L.freeze > 0) { L.freeze = Math.max(0, L.freeze - dt); return 0; } if (L.slowFor > 0) { L.slowFor = Math.max(0, L.slowFor - dt); return dt * L.slow; } return dt; };
  L.remove = () => ov.remove();
  return L;
}
