/* Promis Arcade: the typed 2D engine. One file, no build step.
   A 2D game is a GameSpec (validated on the server by src/game/spec.ts and src/game/qa.ts), and this runtime turns it into a real
   Phaser game from a library of tested systems: top down, platformer and runner movement, combat, enemy behaviours, spawning, waves,
   bosses, power-ups, upgrades, scoring, health, lives, timers, level generation, touch controls, sound and a HUD.
   Nothing here talks to a server except the optional leaderboard of the game's own backend on its published address. */
export const VERSION = "1.1.0";
const PHASER = "https://cdn.jsdelivr.net/npm/phaser@3.90.0/dist/phaser.esm.min.js";

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const rngOf = (seed) => { let a = seed >>> 0 || 1; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const hexNum = (h) => parseInt(String(h || "#888888").slice(1, 7), 16) || 0x888888;
const shade = (h, k) => { const n = hexNum(h); const f = (v) => clamp(Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k), 0, 255); return `#${[n >> 16, (n >> 8) & 255, n & 255].map((v) => f(v).toString(16).padStart(2, "0")).join("")}`; };

/* ---------- art: every sprite is drawn in code from the spec's shapes and colours, so a whole game shares one visual language ---------- */
function drawShape(ctx, kind, s, color, accent, eyes) {
  const c = s / 2, dark = shade(color, -0.32), light = shade(color, 0.45);
  ctx.save(); ctx.translate(c, c); ctx.lineJoin = "round"; ctx.lineCap = "round";
  const fill = (path) => { const g = ctx.createLinearGradient(0, -c, 0, c); g.addColorStop(0, light); g.addColorStop(0.55, color); g.addColorStop(1, dark); ctx.fillStyle = g; path(); ctx.fill(); ctx.lineWidth = Math.max(1.5, s * 0.05); ctx.strokeStyle = dark; ctx.stroke(); };
  const poly = (pts) => () => { ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x * c, y * c) : ctx.moveTo(x * c, y * c))); ctx.closePath(); };
  const circle = (r = 0.86) => () => { ctx.beginPath(); ctx.arc(0, 0, c * r, 0, Math.PI * 2); };
  const round = (w, h, r) => () => { ctx.beginPath(); ctx.roundRect(-c * w, -c * h, c * w * 2, c * h * 2, c * r); };
  const star = (n, a, b) => () => { ctx.beginPath(); for (let i = 0; i < n * 2; i++) { const r = (i % 2 ? b : a) * c, t = (i / (n * 2)) * Math.PI * 2 - Math.PI / 2; i ? ctx.lineTo(Math.cos(t) * r, Math.sin(t) * r) : ctx.moveTo(Math.cos(t) * r, Math.sin(t) * r); } ctx.closePath(); };
  switch (kind) {
    case "square": case "crate": fill(round(0.8, 0.8, 0.22)); if (kind === "crate") { ctx.strokeStyle = dark; ctx.lineWidth = s * 0.06; ctx.beginPath(); ctx.moveTo(-c * 0.6, -c * 0.6); ctx.lineTo(c * 0.6, c * 0.6); ctx.moveTo(c * 0.6, -c * 0.6); ctx.lineTo(-c * 0.6, c * 0.6); ctx.stroke(); } break;
    case "triangle": fill(poly([[0, -0.86], [0.86, 0.72], [-0.86, 0.72]])); break;
    case "diamond": case "gem": fill(poly([[0, -0.88], [0.7, -0.2], [0, 0.88], [-0.7, -0.2]])); ctx.fillStyle = "rgba(255,255,255,.55)"; poly([[0, -0.7], [0.32, -0.2], [0, -0.05], [-0.3, -0.2]])(); ctx.fill(); break;
    case "star": fill(star(5, 0.9, 0.42)); break;
    case "hex": fill(poly([...Array(6)].map((_, i) => [Math.cos((i / 6) * Math.PI * 2) * 0.86, Math.sin((i / 6) * Math.PI * 2) * 0.86]))); break;
    case "coin": fill(circle(0.82)); ctx.strokeStyle = accent; ctx.lineWidth = s * 0.07; ctx.beginPath(); ctx.arc(0, 0, c * 0.5, 0, Math.PI * 2); ctx.stroke(); break;
    case "heart": fill(() => { ctx.beginPath(); ctx.moveTo(0, c * 0.78); ctx.bezierCurveTo(-c * 1.1, 0, -c * 0.6, -c * 0.95, 0, -c * 0.38); ctx.bezierCurveTo(c * 0.6, -c * 0.95, c * 1.1, 0, 0, c * 0.78); }); break;
    case "orb": case "circle": case "bolt": fill(circle()); if (kind === "bolt") { ctx.fillStyle = accent; poly([[0.1, -0.7], [-0.35, 0.08], [0, 0.08], [-0.1, 0.7], [0.35, -0.08], [0, -0.08]])(); ctx.fill(); } break;
    case "blob": case "slime": case "ghost": fill(() => { ctx.beginPath(); ctx.moveTo(-c * 0.85, c * 0.75); ctx.bezierCurveTo(-c * 0.95, -c * 1.05, c * 0.95, -c * 1.05, c * 0.85, c * 0.75); if (kind === "ghost") { for (let i = 0; i < 4; i++) ctx.quadraticCurveTo(c * (0.64 - i * 0.43), c * 0.98, c * (0.43 - i * 0.43), c * 0.75); } else ctx.quadraticCurveTo(0, c * 0.95, -c * 0.85, c * 0.75); ctx.closePath(); }); break;
    case "ship": fill(poly([[0, -0.9], [0.62, 0.55], [0.25, 0.4], [0, 0.85], [-0.25, 0.4], [-0.62, 0.55]])); break;
    case "car": fill(round(0.86, 0.5, 0.25)); ctx.fillStyle = "#1c1b2b"; for (const x of [-0.5, 0.5]) { ctx.beginPath(); ctx.arc(c * x, c * 0.5, c * 0.22, 0, Math.PI * 2); ctx.fill(); } break;
    case "bot": fill(round(0.72, 0.72, 0.18)); ctx.strokeStyle = dark; ctx.lineWidth = s * 0.05; ctx.beginPath(); ctx.moveTo(0, -c * 0.72); ctx.lineTo(0, -c * 0.95); ctx.stroke(); break;
    case "skull": fill(() => { ctx.beginPath(); ctx.arc(0, -c * 0.1, c * 0.78, Math.PI * 0.85, Math.PI * 2.15); ctx.lineTo(c * 0.45, c * 0.82); ctx.lineTo(-c * 0.45, c * 0.82); ctx.closePath(); }); break;
    case "tree": ctx.fillStyle = "#8a5a3c"; ctx.fillRect(-c * 0.12, c * 0.2, c * 0.24, c * 0.7); fill(circle(0.66)); break;
    case "rock": fill(poly([[-0.8, 0.6], [-0.65, -0.2], [-0.2, -0.7], [0.45, -0.55], [0.85, 0.05], [0.7, 0.65]])); break;
    case "flag": ctx.fillStyle = dark; ctx.fillRect(-c * 0.55, -c * 0.9, c * 0.1, c * 1.8); fill(poly([[-0.45, -0.88], [0.75, -0.58], [-0.45, -0.25]])); break;
    case "portal": ctx.lineWidth = s * 0.14; ctx.strokeStyle = color; ctx.beginPath(); ctx.ellipse(0, 0, c * 0.62, c * 0.86, 0, 0, Math.PI * 2); ctx.stroke(); ctx.fillStyle = shade(color, 0.6) + "88"; ctx.fill(); break;
    case "fish": fill(() => { ctx.beginPath(); ctx.ellipse(-c * 0.1, 0, c * 0.66, c * 0.42, 0, 0, Math.PI * 2); ctx.moveTo(c * 0.5, 0); ctx.lineTo(c * 0.92, -c * 0.4); ctx.lineTo(c * 0.92, c * 0.4); ctx.closePath(); }); break;
    case "flower": for (let i = 0; i < 5; i++) { const t = (i / 5) * Math.PI * 2; ctx.fillStyle = color; ctx.beginPath(); ctx.arc(Math.cos(t) * c * 0.45, Math.sin(t) * c * 0.45, c * 0.38, 0, Math.PI * 2); ctx.fill(); } ctx.fillStyle = accent; ctx.beginPath(); ctx.arc(0, 0, c * 0.3, 0, Math.PI * 2); ctx.fill(); break;
    case "house": fill(poly([[-0.72, 0.85], [-0.72, -0.1], [0, -0.85], [0.72, -0.1], [0.72, 0.85]])); ctx.fillStyle = accent; ctx.fillRect(-c * 0.18, c * 0.3, c * 0.36, c * 0.55); break;
    default: fill(circle());
  }
  if (eyes) { for (const x of [-0.28, 0.28]) { ctx.fillStyle = "#ffffff"; ctx.beginPath(); ctx.ellipse(c * x, -c * 0.12, c * 0.17, c * 0.21, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = "#17143a"; ctx.beginPath(); ctx.arc(c * x + c * 0.04, -c * 0.08, c * 0.09, 0, Math.PI * 2); ctx.fill(); } }
  ctx.restore();
}
function shapeCanvas(shape, size) {
  const s = Math.max(8, Math.round(size * 2)), cv = document.createElement("canvas"); cv.width = cv.height = s + 4;
  const ctx = cv.getContext("2d"); ctx.translate(2, 2); drawShape(ctx, shape.kind, s, shape.color, shape.accent, shape.eyes); return cv;
}

/* ---------- sound: synthesised, no files ---------- */
function audioOf(spec) {
  let ac = null, on = spec.audio.sfx, music = null;
  const ctx = () => { if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} } return ac; };
  const tone = (f, d, type = "sine", v = 0.08, slide = 0) => { const a = ctx(); if (!a || !on) return; const o = a.createOscillator(), g = a.createGain(), t = a.currentTime; o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f + slide), t + d); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g).connect(a.destination); o.start(t); o.stop(t + d); };
  const SCALES = { calm: [261.6, 329.6, 392, 523.3, 392, 329.6], upbeat: [392, 493.9, 587.3, 784, 587.3, 659.3, 523.3, 493.9], tense: [220, 233.1, 293.7, 220, 311.1, 293.7] };
  return {
    get on() { return on; }, toggle() { on = !on; if (!on && music) { clearInterval(music); music = null; } else if (on) this.music(); return on; },
    unlock() { const a = ctx(); if (a && a.state === "suspended") a.resume(); this.music(); },
    music() { if (music || !on || spec.audio.music === "none") return; const notes = SCALES[spec.audio.music] || SCALES.upbeat; let i = 0; music = setInterval(() => { tone(notes[i++ % notes.length] / 2, 0.32, "triangle", 0.025); }, spec.audio.music === "calm" ? 420 : spec.audio.music === "tense" ? 300 : 230); },
    stop() { if (music) { clearInterval(music); music = null; } },
    pick: () => tone(880, 0.12, "triangle", 0.07, 400), hit: () => tone(180, 0.18, "sawtooth", 0.06, -90), shoot: () => tone(660, 0.07, "square", 0.03, -300),
    jump: () => tone(330, 0.15, "triangle", 0.05, 260), power: () => { tone(523, 0.1, "triangle", 0.06); setTimeout(() => tone(784, 0.16, "triangle", 0.06), 90); },
    win: () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.22, "triangle", 0.07), i * 120)), lose: () => [392, 330, 262].forEach((f, i) => setTimeout(() => tone(f, 0.28, "sawtooth", 0.04), i * 160)),
    kill: () => tone(240, 0.16, "square", 0.05, -160),
  };
}

const CSS = (spec) => `
.ia{position:relative;width:100%;height:100%;overflow:hidden;background:${spec.world.background};font-family:${spec.ui.font === "pixel" ? "ui-monospace,Menlo,monospace" : spec.ui.font === "clean" ? "system-ui,-apple-system,Segoe UI,sans-serif" : "ui-rounded,'SF Pro Rounded',system-ui,sans-serif"};touch-action:none;user-select:none;-webkit-user-select:none}
.ia canvas{display:block;margin:0 auto}
.ia-hud{position:absolute;inset:0;pointer-events:none;padding:max(10px,env(safe-area-inset-top)) 12px 12px;display:flex;justify-content:space-between;align-items:flex-start;gap:8px;z-index:3}
.ia-stats{display:flex;flex-wrap:wrap;gap:6px}
.ia-chip{background:rgba(255,255,255,.82);color:#17143a;border-radius:999px;padding:5px 11px;font-weight:700;font-size:13px;box-shadow:0 2px 10px rgba(23,20,58,.12);font-variant-numeric:tabular-nums}
.ia-chip b{color:${spec.world.accent};margin-right:4px}
.ia-btns{display:flex;gap:6px;pointer-events:auto}
.ia-btns button{width:34px;height:34px;border-radius:999px;border:0;background:rgba(255,255,255,.82);color:#17143a;font-size:15px;cursor:pointer;box-shadow:0 2px 10px rgba(23,20,58,.12)}
.ia-boss{position:absolute;left:50%;top:52px;transform:translateX(-50%);width:min(60%,360px);height:9px;border-radius:9px;background:rgba(23,20,58,.18);overflow:hidden;display:none}
.ia-boss i{display:block;height:100%;background:linear-gradient(90deg,#ff5d73,#ffb547)}
.ia-over{position:absolute;inset:0;z-index:5;display:grid;place-items:center;text-align:center;background:rgba(244,242,255,.72);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);color:#17143a;padding:24px}
.ia-over h2{margin:0 0 6px;font-size:clamp(26px,6vw,46px);letter-spacing:-.02em;line-height:1.05}
.ia-over p{margin:0 auto 18px;max-width:420px;opacity:.75;font-size:15px}
.ia-over button{font:inherit;font-weight:700;border:0;border-radius:999px;padding:12px 26px;margin:4px;cursor:pointer;background:${spec.world.accent};color:#fff;box-shadow:0 8px 24px -8px ${spec.world.accent}}
.ia-over button.ghost{background:#fff;color:#17143a;box-shadow:none}
.ia-over[hidden],.ia-edit[hidden]{display:none}
.ia-demo .ia-btns{display:none}.ia-demo .ia-stick i{transition:transform .12s linear}
.ia-over small{display:block;margin-top:10px;opacity:.55;font-size:12px}
.ia-shop{display:grid;gap:8px;max-width:360px;margin:0 auto 14px;text-align:left}
.ia-shop button{display:flex;justify-content:space-between;width:100%;margin:0;background:#fff;color:#17143a;box-shadow:0 2px 10px rgba(23,20,58,.1)}
.ia-shop button:disabled{opacity:.45}
.ia-touch{position:absolute;inset:auto 0 0 0;height:46%;z-index:4;pointer-events:none;display:none}
.ia-touch.on{display:block}
.ia-stick{position:absolute;left:max(18px,env(safe-area-inset-left));bottom:max(18px,env(safe-area-inset-bottom));width:120px;height:120px;border-radius:50%;background:rgba(255,255,255,.35);border:2px solid rgba(255,255,255,.7);pointer-events:auto;touch-action:none}
.ia-stick i{position:absolute;left:50%;top:50%;width:52px;height:52px;margin:-26px;border-radius:50%;background:rgba(255,255,255,.9);box-shadow:0 4px 14px rgba(23,20,58,.2)}
.ia-acts{position:absolute;right:max(18px,env(safe-area-inset-right));bottom:max(18px,env(safe-area-inset-bottom));display:flex;gap:12px;align-items:flex-end;pointer-events:auto}
.ia-acts button{width:68px;height:68px;border-radius:50%;border:0;font:inherit;font-weight:800;font-size:13px;color:#fff;background:${spec.world.accent};opacity:.88;touch-action:none;box-shadow:0 6px 18px -6px rgba(23,20,58,.45)}
.ia-acts button.b{width:56px;height:56px;background:#17143a}
.ia-edit{position:absolute;left:12px;bottom:12px;z-index:6;background:#17143a;color:#fff;border-radius:999px;padding:6px 12px;font-size:12px;font-weight:700}
`;

/**
 * Starts a game. opts: { mount (element or selector), spec (a normalized GameSpec), touch (force touch controls), edit (editor mode),
 * demo (attract mode: the game plays itself, silently, with no menus, and starts over after each run), onEvent }.
 * Returns a controller: pause, resume, restart, setEdit, destroy, on(fn).
 */
export async function createArcade(opts) {
  const mount = typeof opts.mount === "string" ? document.querySelector(opts.mount) : opts.mount;
  if (!mount) throw new Error("Promis Arcade: mount element not found");
  const spec = opts.spec; const listeners = new Set(); if (opts.onEvent) listeners.add(opts.onEvent);
  const emit = (type, data = {}) => { const ev = { type, ...data }; for (const f of listeners) { try { f(ev); } catch (e) { console.error("[promis-arcade]", e); } } try { if (window.parent !== window) window.parent.postMessage({ promisArcade: ev }, "*"); } catch (e) {} };
  let Phaser; try { Phaser = await import(globalThis.__PROMIS_PHASER_URL || PHASER); } catch (e) { mount.innerHTML = `<p style="padding:24px;font:15px system-ui">The game engine could not load. Check the connection and reload.</p>`; throw e; }
  const style = document.createElement("style"); style.textContent = CSS(spec); document.head.appendChild(style);
  mount.classList.add("ia"); mount.innerHTML = "";
  const hud = document.createElement("div"); hud.className = "ia-hud"; hud.innerHTML = `<div class="ia-stats"></div><div class="ia-btns"><button data-a="shop" title="Upgrades" hidden>⬆</button><button data-a="sound" title="Sound">♪</button><button data-a="pause" title="Pause">II</button></div>`;
  const boss = document.createElement("div"); boss.className = "ia-boss"; boss.innerHTML = "<i></i>";
  const over = document.createElement("div"); over.className = "ia-over";
  const touchEl = document.createElement("div"); touchEl.className = "ia-touch"; touchEl.innerHTML = `<div class="ia-stick"><i></i></div><div class="ia-acts"></div>`;
  const editTag = document.createElement("div"); editTag.className = "ia-edit"; editTag.textContent = "Edit mode: drag things to move them"; editTag.hidden = true;
  const demo = opts.demo === true;
  const sfx = demo ? new Proxy({}, { get: () => () => false }) : audioOf(spec); // an attract loop never makes a sound
  const stats = hud.querySelector(".ia-stats");
  const touchOn = demo ? opts.touch === true : opts.touch === true || globalThis.__PROMIS_TOUCH === true || (opts.touch !== false && (window.matchMedia?.("(pointer: coarse)").matches || "ontouchstart" in window));
  touchEl.classList.toggle("on", !!touchOn);
  const top = spec.mode === "topdown", side = !top, runner = spec.mode === "runner";
  const has = (k) => spec.player.abilities.find((a) => a.kind === k);
  const acts = touchEl.querySelector(".ia-acts");
  acts.innerHTML = `${has("dash") ? `<button class="b" data-k="dash">DASH</button>` : ""}${has("shoot") ? `<button data-k="shoot">FIRE</button>` : ""}${side ? `<button data-k="jump">JUMP</button>` : ""}`;
  if (runner) touchEl.querySelector(".ia-stick").style.display = "none";

  // ---- input shared by keyboard and touch ----
  const input = { x: 0, y: 0, jump: false, jumpHit: false, shoot: false, dash: false, aim: null };
  const stick = touchEl.querySelector(".ia-stick"), knob = stick.querySelector("i"); let sid = null;
  const stickMove = (e) => { const r = stick.getBoundingClientRect(), dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2), m = Math.hypot(dx, dy), max = r.width / 2; const k = m > max ? max / m : 1; knob.style.transform = `translate(${dx * k}px,${dy * k}px)`; input.x = clamp(dx / max, -1, 1); input.y = clamp(dy / max, -1, 1); if (side && input.y < -0.6 && !input.jump) { input.jump = true; input.jumpHit = true; } else if (side && input.y > -0.4) input.jump = false; };
  stick.addEventListener("pointerdown", (e) => { sid = e.pointerId; stick.setPointerCapture(e.pointerId); stickMove(e); sfx.unlock(); });
  stick.addEventListener("pointermove", (e) => { if (e.pointerId === sid) stickMove(e); });
  const stickEnd = (e) => { if (e.pointerId !== sid) return; sid = null; knob.style.transform = ""; input.x = input.y = 0; input.jump = false; };
  stick.addEventListener("pointerup", stickEnd); stick.addEventListener("pointercancel", stickEnd);
  for (const b of acts.querySelectorAll("button")) {
    const k = b.dataset.k;
    b.addEventListener("pointerdown", (e) => { e.preventDefault(); sfx.unlock(); if (k === "jump") { input.jump = true; input.jumpHit = true; } else input[k] = true; });
    const up = () => { if (k === "jump") input.jump = false; else input[k] = false; };
    b.addEventListener("pointerup", up); b.addEventListener("pointercancel", up); b.addEventListener("pointerleave", up);
  }

  // ---- state ----
  let game = null, sceneRef = null, state = "start", paused = false, editing = !!opts.edit;
  const best = (() => { try { return Number(localStorage.getItem(`promis-arcade:best:${spec.meta.title}`)) || 0; } catch (e) { return 0; } })();
  const run = { score: 0, coins: 0, health: spec.player.health, maxHealth: spec.player.health, lives: spec.rules.lives, time: 0, wave: 0, distance: 0, level: 1, best, levelsWon: 0, revived: false, upgrades: {} };
  const mods = { speed: 1, damage: 1, fireRate: 1, magnet: 0, jump: 1 };

  const showOver = (html) => { over.innerHTML = `<div>${html}</div>`; over.hidden = false; };
  const hideOver = () => { over.hidden = true; };
  const startScreen = () => showOver(`<h2>${esc(spec.meta.title)}</h2><p>${esc(spec.meta.tagline || spec.ui.startText)}</p><button data-a="go">Play</button><small>${touchOn ? (side ? "Stick to move, JUMP to jump" : "Stick to move") : top ? "WASD or arrows to move" : "Arrows or A/D to move, Space or W to jump"}${has("shoot") ? (touchOn ? ", FIRE to shoot" : ", click or J to shoot") : ""}${has("dash") ? (touchOn ? ", DASH to dash" : ", Shift or K to dash") : ""}${spec.multiplayer.mode === "online" ? "<br>Online multiplayer is coming to Promis. This version plays alone." : ""}</small>`);
  const endScreen = (won) => {
    const rewarded = !won && spec.monetization.rewarded === "revive" && !run.revived;
    showOver(`<h2>${esc(won ? spec.ui.winText : spec.ui.loseText)}</h2><p>${esc(spec.rules.scoreLabel)}: ${run.score}${run.score > run.best ? " · new best" : run.best ? ` · best ${run.best}` : ""}</p><button data-a="go">Play again</button>${rewarded ? `<button class="ghost" data-a="revive">Revive once</button><small>Rewarded ad placement in test mode: no ad network is connected, so nothing is shown and nothing is earned.</small>` : ""}`);
  };
  const shopScreen = () => {
    const ups = spec.progression.upgrades;
    showOver(`<h2>Upgrades</h2><p>${esc(spec.rules.currency || "Coins")}: ${run.coins}</p><div class="ia-shop">${ups.map((u) => { const lv = run.upgrades[u.id] || 0, cost = Math.round(u.cost * (1 + lv * 0.5)); return `<button data-buy="${esc(u.id)}" ${lv >= u.max || run.coins < cost ? "disabled" : ""}><span>${esc(u.name)} <small>${lv}/${u.max}</small></span><span>${lv >= u.max ? "max" : cost}</span></button>`; }).join("")}</div><button data-a="resume">Back to the game</button>`);
  };
  over.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return; sfx.unlock();
    if (b.dataset.a === "go") { hideOver(); begin(); }
    else if (b.dataset.a === "resume") { hideOver(); setPaused(false); }
    else if (b.dataset.a === "revive") { run.revived = true; emit("ad_test", { placement: "revive" }); hideOver(); revive(); }
    else if (b.dataset.buy) buy(b.dataset.buy);
  });
  hud.addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; if (b.dataset.a === "pause") { if (state === "play") { setPaused(true); showOver(`<h2>Paused</h2><button data-a="resume">Resume</button><button class="ghost" data-a="go">Restart</button>`); } }
    else if (b.dataset.a === "sound") b.style.opacity = sfx.toggle() ? "1" : ".45"; else if (b.dataset.a === "shop" && state === "play") { setPaused(true); shopScreen(); } });
  if (spec.progression.upgrades.length) hud.querySelector('[data-a="shop"]').hidden = false;

  function buy(id) {
    const u = spec.progression.upgrades.find((x) => x.id === id); if (!u) return; const lv = run.upgrades[id] || 0, cost = Math.round(u.cost * (1 + lv * 0.5));
    if (lv >= u.max || run.coins < cost) return; run.coins -= cost; run.upgrades[id] = lv + 1; sfx.power();
    if (u.stat === "speed") mods.speed *= 1 + u.amount; else if (u.stat === "damage") mods.damage *= 1 + u.amount; else if (u.stat === "fire_rate") mods.fireRate *= 1 + u.amount; else if (u.stat === "magnet") mods.magnet += 60 * u.amount * 4; else if (u.stat === "jump") mods.jump *= 1 + u.amount * 0.5;
    else if (u.stat === "health") { const add = Math.max(1, Math.round(spec.player.health * u.amount)); run.maxHealth += add; run.health += add; }
    emit("upgrade", { id, level: lv + 1 }); shopScreen(); drawHud();
  }
  const setPaused = (p) => { paused = p; if (!sceneRef) return; if (p) { sceneRef.physics.pause(); sceneRef.time.paused = true; } else if (!editing) { sceneRef.physics.resume(); sceneRef.time.paused = false; } };
  const fmtTime = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
  function drawHud() {
    const items = [];
    for (const k of spec.ui.hud) {
      if (k === "score") items.push(`<span class="ia-chip"><b>${esc(spec.rules.scoreLabel)}</b>${run.score}${spec.rules.goal === "score" && spec.rules.target ? ` / ${spec.rules.target}` : ""}</span>`);
      if (k === "health") items.push(`<span class="ia-chip"><b>♥</b>${Math.max(0, Math.ceil(run.health))} / ${run.maxHealth}</span>`);
      if (k === "timer" && spec.rules.timeLimit) items.push(`<span class="ia-chip"><b>⏱</b>${fmtTime(Math.max(0, spec.rules.timeLimit - run.time))}</span>`);
      if (k === "coins" && spec.rules.currency) items.push(`<span class="ia-chip"><b>●</b>${run.coins} ${esc(spec.rules.currency)}</span>`);
      if (k === "wave") items.push(`<span class="ia-chip"><b>Wave</b>${run.wave}</span>`);
      if (k === "lives" && spec.rules.lives > 1) items.push(`<span class="ia-chip"><b>Lives</b>${run.lives}</span>`);
      if (k === "distance" && runner) items.push(`<span class="ia-chip"><b>m</b>${Math.floor(run.distance)}</span>`);
    }
    if (spec.rules.goal === "collect_all" && sceneRef) items.push(`<span class="ia-chip"><b>Left</b>${sceneRef.collectLeft()}</span>`);
    if (spec.progression.levels > 1) items.push(`<span class="ia-chip"><b>Level</b>${run.level} / ${spec.progression.levels}</span>`);
    stats.innerHTML = items.join("");
  }

  /* ---------- the scene ---------- */
  const W = spec.world.width, H = side ? clamp(spec.world.height, 600, 1400) : spec.world.height;
  class Play extends Phaser.Scene {
    constructor() { super("play"); }
    create() {
      sceneRef = this; const S = this, rnd = rngOf(spec.meta.seed * 7 + run.level * 101), R = (a, b) => a + rnd() * (b - a);
      S.collectLeft = () => S.items ? S.items.getChildren().filter((i) => i.active && i.def.role === "collectible").length : 0;
      S.cameras.main.setBackgroundColor(spec.world.background);
      const tex = (key, shape, size) => { if (!S.textures.exists(key)) S.textures.addCanvas(key, shapeCanvas(shape, size)); return key; };
      const worldW = runner ? 1e6 : W;
      S.physics.world.setBounds(0, 0, worldW, H); if (side) S.physics.world.gravity.y = spec.world.gravity;
      S.cameras.main.setBounds(0, 0, worldW, H);
      // ---- ground and decoration (never collide) ----
      const deco = { grass: ["flower", "#ffd6e8"], forest: ["tree", "#5aa868"], ocean: ["fish", "#9bd7ff"], space: ["star", "#ffffff"], desert: ["rock", "#e8c98f"], snow: ["star", "#ffffff"], city: ["square", "#d9dcf2"], cave: ["gem", "#b7a4ff"], neon: ["diamond", "#ff7ab6"], candy: ["heart", "#ff9ec8"], lava: ["triangle", "#ff8a5c"], sky: ["blob", "#ffffff"] }[spec.world.motif] || ["flower", "#ffd6e8"];
      if (top) {
        const g = S.add.graphics().setDepth(-10);
        if (spec.world.layout === "islands") { g.fillStyle(hexNum(spec.world.ground), 1); for (let i = 0; i < 9; i++) g.fillEllipse(R(0, W), R(0, H), R(260, 620), R(200, 480)); g.fillEllipse(W / 2, H / 2, 520, 420); }
        else { g.fillStyle(hexNum(spec.world.ground), 1); g.fillRoundedRect(16, 16, W - 32, H - 32, 40); }
        const n = Math.round(spec.world.decor * (W * H) / 26000);
        for (let i = 0; i < n; i++) S.add.image(R(30, W - 30), R(30, H - 30), tex(`deco`, { kind: deco[0], color: deco[1], accent: "#ffffff", eyes: false }, 9)).setAlpha(0.55).setDepth(-9).setScale(R(0.6, 1.2));
      } else if (spec.world.decor > 0) {
        for (let i = 0; i < 26 * spec.world.decor; i++) S.add.image(R(0, runner ? 9000 : W), R(40, H * 0.55), tex("deco", { kind: deco[0], color: deco[1], accent: "#ffffff", eyes: false }, 10)).setAlpha(0.4).setScrollFactor(0.4 + rnd() * 0.3).setDepth(-9);
      }
      // ---- solid world ----
      S.solids = S.physics.add.staticGroup();
      const obsKey = tex("obs", spec.world.obstacles.shape, spec.world.obstacles.size / 2);
      const start = spec.player.start ? { x: clamp(spec.player.start.x, 40, W - 40), y: clamp(spec.player.start.y, 40, H - 40) } : top ? { x: W / 2, y: H / 2 } : { x: 120, y: H - 200 };
      const near = (x, y, r = 160) => Math.hypot(x - start.x, y - start.y) < r;
      const block = (x, y, w, h, color) => { const r = S.add.rectangle(x, y, w, h, hexNum(color)).setStrokeStyle(3, hexNum(shade(color, -0.3))); S.solids.add(r); return r; };
      if (top) {
        if (spec.world.layout === "maze" || spec.world.layout === "rooms") {
          const cell = spec.world.layout === "maze" ? 170 : 340, cols = Math.max(3, Math.floor(W / cell)), rows = Math.max(3, Math.floor(H / cell)), ox = (W - cols * cell) / 2, oy = (H - rows * cell) / 2;
          const open = new Set(), seen = new Set(["0,0"]), stack = [[0, 0]];
          if (spec.world.layout === "maze") { while (stack.length) { const [cx, cy] = stack[stack.length - 1]; const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => [cx + dx, cy + dy]).filter(([x, y]) => x >= 0 && y >= 0 && x < cols && y < rows && !seen.has(`${x},${y}`)); if (!nb.length) { stack.pop(); continue; } const [nx, ny] = nb[Math.floor(rnd() * nb.length)]; seen.add(`${nx},${ny}`); open.add([cx, cy, nx, ny].join()); open.add([nx, ny, cx, cy].join()); stack.push([nx, ny]); } }
          const wallC = spec.world.accent, t = 18;
          for (let x = 0; x < cols; x++) for (let y = 0; y < rows; y++) {
            const px = ox + x * cell, py = oy + y * cell;
            const shut = (a, b) => spec.world.layout === "maze" ? !open.has([x, y, a, b].join()) : rnd() < 0.45;
            if (x < cols - 1 && shut(x + 1, y)) { const gap = spec.world.layout === "rooms" ? cell * 0.36 : 0; block(px + cell, py + (cell - gap) / 4, t, (cell - gap) / 2, wallC); if (gap) block(px + cell, py + cell - (cell - gap) / 4, t, (cell - gap) / 2, wallC); }
            if (y < rows - 1 && shut(x, y + 1)) { const gap = spec.world.layout === "rooms" ? cell * 0.36 : 0; block(px + (cell - gap) / 4, py + cell, (cell - gap) / 2, t, wallC); if (gap) block(px + cell - (cell - gap) / 4, py + cell, (cell - gap) / 2, t, wallC); }
          }
          start.x = ox + cell / 2; start.y = oy + cell / 2;
        }
        for (let i = 0; i < spec.world.obstacles.count; i++) { let x, y, k = 0; do { x = R(60, W - 60); y = R(60, H - 60); } while (near(x, y, 200) && k++ < 20); const o = S.solids.create(x, y, obsKey); o.setScale(R(0.8, 1.2)).refreshBody(); o.body.setCircle(o.width * 0.36, o.width * 0.14, o.height * 0.14); }
      } else {
        // side view: a floor with gaps, platforms stepping across, and the goal at the end
        const groundC = spec.world.ground, floorY = H - 30;
        S.floorY = floorY;
        if (!runner) {
          let x = 0; while (x < W) { const len = R(360, 820); block(x + len / 2, floorY + 30, len, 60, groundC); x += len + (x > 400 && x < W - 600 ? R(90, 170) : 0); }
          const reach = (spec.player.jump ** 2) / (2 * spec.world.gravity) * 0.82;
          S.ledges = [];
          let px = 380, py = floorY - Math.min(140, reach);
          while (px < W - 300) { const w = R(150, 300); const p = block(px, py, w, 24, spec.world.accent); S.ledges.push(p); px += w + R(110, 240); py = clamp(py + R(-reach * 0.9, reach * 0.8), floorY - reach * 2.6, floorY - 90); }
          for (let i = 0; i < Math.min(spec.world.obstacles.count, 30); i++) { const o = S.solids.create(R(500, W - 400), floorY - spec.world.obstacles.size / 2, obsKey); o.refreshBody(); }
        } else {
          S.runEdge = 0; S.runFloor = (to) => { while (S.runEdge < to) { const len = R(520, 1100); block(S.runEdge + len / 2, floorY + 30, len, 60, groundC); S.runEdge += len + (S.runEdge > 900 ? R(80, 150) : 0); } };
          S.runFloor(3000);
        }
      }
      // ---- player ----
      const pk = tex("player", spec.player.shape, spec.player.size / 2);
      const P = S.player = S.physics.add.sprite(start.x, start.y, pk).setDepth(5);
      P.body.setCircle(P.width * 0.38, P.width * 0.12, P.height * 0.12); P.setCollideWorldBounds(!runner || true);
      if (top) P.setDamping(true).setDrag(0.0009);
      S.physics.add.collider(P, S.solids);
      S.shadow = S.add.ellipse(P.x, P.y + P.height * 0.4, P.width * 0.7, P.height * 0.18, 0x17143a, 0.12).setDepth(4);
      S.cameras.main.startFollow(P, true, 0.12, 0.12);
      if (side) S.cameras.main.setFollowOffset(-160, 0);
      S.inv = 0; S.dashT = 0; S.dashCd = 0; S.shootCd = 0; S.jumps = 0; S.shieldT = 0; S.speedT = 0; S.doubleT = 0; S.magnetT = 0; S.growT = 0;
      // ---- groups ----
      S.items = S.physics.add.group({ allowGravity: false }); S.foes = S.physics.add.group(); S.shots = S.physics.add.group({ allowGravity: false }); S.foeShots = S.physics.add.group({ allowGravity: false });
      S.physics.add.collider(S.foes, S.solids); S.physics.add.collider(S.shots, S.solids, (s) => s.destroy()); S.physics.add.collider(S.foeShots, S.solids, (s) => s.destroy());
      S.physics.add.overlap(P, S.items, (_, it) => touchItem(S, it));
      S.physics.add.overlap(P, S.foes, (_, f) => touchFoe(S, f));
      S.physics.add.overlap(S.shots, S.foes, (s, f) => { s.destroy(); hurtFoe(S, f, s.dmg); });
      S.physics.add.overlap(P, S.foeShots, (_, s) => { s.destroy(); hurtPlayer(S, 1); });
      S.spawnAt = (def, x, y) => {
        const key = tex(`e_${def.id}`, def.shape, def.size / 2), foe = def.role === "enemy" || def.role === "boss", group = foe ? S.foes : S.items;
        const o = group.create(x, y, key); o.def = def; o.hp = def.health * (def.role === "boss" ? 1 : 1); o.maxHp = o.hp; o.home = { x, y }; o.t = rnd() * 10; o.setDepth(def.role === "boss" ? 6 : 3);
        o.body.setCircle(o.width * 0.4, o.width * 0.1, o.height * 0.1);
        if (foe) { o.body.setAllowGravity(side && def.behavior !== "orbit" && def.behavior !== "wander"); if (top || def.behavior === "orbit") o.body.setAllowGravity(false); o.setCollideWorldBounds(true); o.setBounce(top ? 0.6 : 0); }
        else if (def.role === "hazard" && side) { o.body.setAllowGravity(false); o.body.setImmovable(true); }
        if (def.role === "boss") { boss.style.display = "block"; S.bossObj = o; }
        if (def.role === "collectible" || def.role === "powerup") S.tweens.add({ targets: o, y: y - 6, duration: 700 + rnd() * 300, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
        return o;
      };
      S.spawnPos = (def) => {
        if (top) { for (let k = 0; k < 25; k++) { const x = R(60, W - 60), y = R(60, H - 60); if (!near(x, y, def.role === "enemy" || def.role === "boss" ? 320 : 90) && !S.physics.overlapRect(x - 18, y - 18, 36, 36, false, true).length) return [x, y]; } return [R(60, W - 60), R(60, H - 60)]; }
        const camX = runner ? S.cameras.main.scrollX : 0, left = runner ? camX + 900 : 420, right = runner ? camX + 1500 : W - 200;
        const x = R(left, right);
        if (def.role === "hazard") return [x, S.floorY - def.size / 2];
        if (def.role === "goal") return [W - 140, S.floorY - def.size / 2];
        const ledge = !runner && S.ledges && S.ledges.length && rnd() < 0.6 ? S.ledges[Math.floor(rnd() * S.ledges.length)] : null;
        if (ledge) return [ledge.x + R(-ledge.width / 3, ledge.width / 3), ledge.y - 12 - def.size / 2 - (def.role === "collectible" ? 30 : 0)];
        return [x, S.floorY - def.size / 2 - (def.role === "collectible" || def.role === "powerup" ? R(40, 180) : 2)];
      };
      for (const def of spec.entities) {
        if (def.role === "boss" && spec.rules.bossEvery > 0) continue; // timed bosses arrive later
        if (def.spawn === "waves") continue;
        if (def.positions.length) { for (const p of def.positions) S.spawnAt(def, p.x, p.y); continue; }
        for (let i = 0; i < def.count; i++) { const [x, y] = S.spawnPos(def); S.spawnAt(def, x, y); }
      }
      S.timers = spec.entities.map((d) => ({ def: d, t: 0 })); S.bossT = 0; S.waveT = 0;
      // ---- keyboard ----
      S.keys = S.input.keyboard.addKeys("W,A,S,D,UP,DOWN,LEFT,RIGHT,SPACE,SHIFT,J,K,P,U,ESC");
      S.input.on("pointerdown", (p) => { sfx.unlock(); if (!touchOn && has("shoot") && state === "play" && !editing) { input.aim = { x: p.worldX, y: p.worldY }; input.shoot = true; } });
      S.input.on("pointerup", () => { if (!touchOn) input.shoot = false; });
      S.input.keyboard.on("keydown-P", () => hud.querySelector('[data-a="pause"]').click()); S.input.keyboard.on("keydown-ESC", () => hud.querySelector('[data-a="pause"]').click());
      S.input.keyboard.on("keydown-U", () => hud.querySelector('[data-a="shop"]').click());
      // ---- editor ----
      S.input.on("dragstart", (_p, o) => { o.setTint(0xffe08a); });
      S.input.on("drag", (_p, o, x, y) => { o.x = x; o.y = y; if (o.body) o.body.reset(x, y); });
      S.input.on("dragend", (_p, o) => { o.clearTint(); if (o === S.player) emit("moved", { target: "player", positions: [{ x: Math.round(o.x), y: Math.round(o.y) }] }); else if (o.def) emit("moved", { target: o.def.id, positions: [...S.items.getChildren(), ...S.foes.getChildren()].filter((x) => x.def === o.def).map((x) => ({ x: Math.round(x.home && x === o ? o.x : x.x), y: Math.round(x.y) })) }); });
      S.input.on("gameobjectdown", (_p, o) => { if (editing) emit("select", { target: o === S.player ? "player" : o.def ? o.def.id : null }); });
      S.applyEdit = () => { for (const o of [S.player, ...S.items.getChildren(), ...S.foes.getChildren()]) { if (editing) { o.setInteractive({ draggable: true, useHandCursor: true }); S.input.setDraggable(o); } else o.disableInteractive(); } };
      S.applyEdit();
      if (editing || state !== "play") S.physics.pause(); else { S.physics.resume(); S.time.paused = false; }
      drawHud();
    }
    update(_t, dms) {
      const S = this, dt = Math.min(0.05, dms / 1000), P = S.player; if (!P) return;
      S.shadow.setPosition(P.x, P.y + P.displayHeight * 0.42);
      if (state !== "play" || paused || editing) return;
      run.time += dt; const ramp = 1 + spec.rules.difficultyRamp * Math.min(1.5, run.time / 90);
      if (demo) { autopilot(S, P, dt); if (touchOn) knob.style.transform = `translate(${input.x * 34}px,${input.y * 34}px)`; }
      const k = S.keys, L = k.LEFT.isDown || k.A.isDown, Rt = k.RIGHT.isDown || k.D.isDown, U = k.UP.isDown || k.W.isDown, D = k.DOWN.isDown || k.S.isDown;
      let mx = (Rt ? 1 : 0) - (L ? 1 : 0) || input.x, my = (D ? 1 : 0) - (U ? 1 : 0) || input.y;
      const speed = spec.player.speed * mods.speed * (S.speedT > 0 ? 1.45 : 1) * (S.dashT > 0 ? 2.6 : 1);
      // dash
      const dash = has("dash"); S.dashCd -= dt; S.dashT -= dt;
      if (dash && (Phaser.Input.Keyboard.JustDown(k.SHIFT) || Phaser.Input.Keyboard.JustDown(k.K) || input.dash) && S.dashCd <= 0) { input.dash = false; S.dashT = 0.18 * dash.power; S.dashCd = dash.cooldown; S.inv = Math.max(S.inv, 0.25); sfx.jump(); }
      if (top) {
        const m = Math.hypot(mx, my); if (m > 1) { mx /= m; my /= m; }
        P.setVelocity(mx * speed, my * speed);
        if (m > 0.1) P.rotation = Phaser.Math.Angle.RotateTo(P.rotation, Math.atan2(my, mx) + Math.PI / 2, 0.25) * (spec.player.shape.kind === "ship" || spec.player.shape.kind === "car" ? 1 : 0);
        if (Math.hypot(mx, my) > 0.1) S.face = { x: mx, y: my };
      } else {
        const onFloor = P.body.blocked.down || P.body.touching.down;
        if (onFloor) S.jumps = 0;
        if (runner) { P.setVelocityX(spec.player.speed * mods.speed * (1 + run.time / 160) * (S.dashT > 0 ? 1.8 : 1)); run.distance = (P.x - 120) / 40; S.runFloor(P.x + 2600); }
        else P.setVelocityX(mx * speed);
        if (mx) P.setFlipX(mx < 0);
        const jumpKey = Phaser.Input.Keyboard.JustDown(k.SPACE) || Phaser.Input.Keyboard.JustDown(k.UP) || Phaser.Input.Keyboard.JustDown(k.W) || input.jumpHit;
        input.jumpHit = false;
        const maxJ = has("double_jump") || S.doubleT > 0 ? 2 : 1;
        if (jumpKey && (onFloor || S.jumps < maxJ)) { P.setVelocityY(-spec.player.jump * mods.jump); S.jumps = onFloor ? 1 : S.jumps + 1; sfx.jump(); }
        if (!(k.SPACE.isDown || k.UP.isDown || k.W.isDown || input.jump) && P.body.velocity.y < -120) P.setVelocityY(P.body.velocity.y * 0.86); // short hop
        if (P.y > H + 120 || (runner && P.y > S.floorY + 80)) { hurtPlayer(S, 99, true); }
        if (side) S.face = { x: P.flipX ? -1 : 1, y: 0 };
      }
      // shoot
      const sh = has("shoot"); S.shootCd -= dt;
      if (sh && (input.shoot || k.J.isDown) && S.shootCd <= 0) {
        S.shootCd = sh.cooldown / mods.fireRate;
        let dir = S.face || { x: 1, y: 0 };
        if (input.aim && !touchOn) { const a = Math.atan2(input.aim.y - P.y, input.aim.x - P.x); dir = { x: Math.cos(a), y: Math.sin(a) }; input.aim = { x: S.input.activePointer.worldX, y: S.input.activePointer.worldY }; }
        else if (touchOn || top) { let bestF = null, bd = 520; for (const f of S.foes.getChildren()) { const d = Math.hypot(f.x - P.x, f.y - P.y); if (f.active && d < bd) { bd = d; bestF = f; } } if (bestF) { const a = Math.atan2(bestF.y - P.y, bestF.x - P.x); dir = { x: Math.cos(a), y: Math.sin(a) }; } }
        const b = S.shots.create(P.x, P.y, (() => { const key = "shot"; if (!S.textures.exists(key)) S.textures.addCanvas(key, shapeCanvas({ kind: "orb", color: sh.color, accent: "#fff", eyes: false }, 7)); return key; })());
        b.dmg = sh.power * mods.damage; b.body.setCircle(b.width / 2); b.setVelocity(dir.x * 620, dir.y * 620); b.life = 1.2; sfx.shoot();
      }
      for (const b of S.shots.getChildren()) { b.life -= dt; if (b.life <= 0) b.destroy(); }
      for (const b of S.foeShots.getChildren()) { b.life -= dt; if (b.life <= 0) b.destroy(); }
      // power-up timers
      S.inv -= dt; S.shieldT -= dt; S.speedT -= dt; S.doubleT -= dt; S.magnetT -= dt; S.growT -= dt;
      P.setAlpha(S.inv > 0 && S.dashT <= 0 ? (Math.floor(run.time * 14) % 2 ? 0.45 : 1) : 1);
      P.setScale(S.growT > 0 ? 1.35 : 1);
      if (S.shieldT > 0 || has("shield")) P.setTint(S.shieldT > 0 ? 0xbfe6ff : 0xffffff); else P.clearTint();
      // magnet pulls collectibles in
      const mag = (has("magnet") ? 140 * has("magnet").power : 0) + mods.magnet + (S.magnetT > 0 ? 220 : 0);
      if (mag > 0) for (const it of S.items.getChildren()) if (it.def.role === "collectible") { const d = Math.hypot(it.x - P.x, it.y - P.y); if (d < mag) { it.x += (P.x - it.x) * Math.min(1, dt * 6); it.y += (P.y - it.y) * Math.min(1, dt * 6); it.body.reset(it.x, it.y); } }
      // enemies think
      for (const f of S.foes.getChildren()) {
        if (!f.active) continue; const d = f.def, sp = d.speed * ramp, dx = P.x - f.x, dy = P.y - f.y, dist = Math.hypot(dx, dy) || 1; f.t += dt;
        const beh = d.role === "boss" && d.behavior === "none" ? "chase" : d.behavior;
        if (top || beh === "orbit") {
          if (beh === "chase") f.setVelocity((dx / dist) * sp, (dy / dist) * sp);
          else if (beh === "flee") f.setVelocity((-dx / dist) * sp * (dist < 260 ? 1 : 0.2), (-dy / dist) * sp * (dist < 260 ? 1 : 0.2));
          else if (beh === "wander") { if (f.t > 1.4) { f.t = 0; const a = Math.random() * Math.PI * 2; f.setVelocity(Math.cos(a) * sp, Math.sin(a) * sp); } }
          else if (beh === "patrol") f.setVelocity(Math.sin(f.t * 1.2) * sp, 0);
          else if (beh === "orbit") { const a = f.t * (sp / 80); f.body.reset(f.home.x + Math.cos(a) * 90, f.home.y + Math.sin(a) * 90); }
          else if (beh === "charge") { if (f.t > 2.2) { f.t = 0; f.setVelocity((dx / dist) * sp * 3, (dy / dist) * sp * 3); } else if (f.t > 0.7) f.setVelocity(f.body.velocity.x * 0.94, f.body.velocity.y * 0.94); }
          else if (beh === "turret" || beh === "none") f.setVelocity(0, 0);
        } else {
          if (beh === "chase" || beh === "charge") f.setVelocityX(Math.sign(dx) * sp * (beh === "charge" && f.t % 2.4 > 1.6 ? 2.6 : 1));
          else if (beh === "patrol" || beh === "wander") { if (!f.dir) f.dir = Math.random() < 0.5 ? -1 : 1; if (f.body.blocked.left) f.dir = 1; if (f.body.blocked.right) f.dir = -1; const ahead = S.physics.overlapRect(f.x + f.dir * f.width * 0.6, f.y + f.height * 0.6, 4, 30, false, true).length; if (f.body.blocked.down && !ahead) f.dir *= -1; f.setVelocityX(f.dir * sp); }
          else if (beh === "flee") f.setVelocityX(-Math.sign(dx) * sp);
          else f.setVelocityX(0);
          f.setFlipX(f.body.velocity.x < 0);
        }
        if ((beh === "turret" || d.role === "boss") && dist < 620 && f.t % (d.role === "boss" ? 2.4 : 1.8) < dt) {
          const n = d.role === "boss" ? 10 : 1;
          for (let i = 0; i < n; i++) { const a = n > 1 ? (i / n) * Math.PI * 2 + f.t : Math.atan2(dy, dx); const b = S.foeShots.create(f.x, f.y, (() => { const key = "fshot"; if (!S.textures.exists(key)) S.textures.addCanvas(key, shapeCanvas({ kind: "orb", color: "#ff5d73", accent: "#fff", eyes: false }, 7)); return key; })()); b.body.setCircle(b.width / 2); b.setVelocity(Math.cos(a) * 280, Math.sin(a) * 280); b.life = 3; }
        }
        if (runner && f.x < S.cameras.main.scrollX - 200) f.destroy();
      }
      if (runner) for (const it of S.items.getChildren()) if (it.x < S.cameras.main.scrollX - 200) it.destroy();
      if (S.bossObj) { if (!S.bossObj.active) { boss.style.display = "none"; S.bossObj = null; } else boss.firstChild.style.width = `${(S.bossObj.hp / S.bossObj.maxHp) * 100}%`; }
      // spawning
      for (const tm of S.timers) {
        const d = tm.def; tm.t += dt;
        if (d.spawn === "interval" && d.role !== "boss") { const alive = (d.role === "enemy" ? S.foes : S.items).getChildren().filter((o) => o.def === d && o.active).length; const want = runner ? d.count : d.count; if (alive < want && tm.t >= d.interval / ramp) { tm.t = 0; const [x, y] = S.spawnPos(d); S.spawnAt(d, x, y); } }
      }
      const waveDefs = spec.entities.filter((d) => d.spawn === "waves");
      if (waveDefs.length) { S.waveT += dt; const gap = Math.min(...waveDefs.map((d) => d.interval)); if (S.waveT >= gap || run.wave === 0) { S.waveT = 0; run.wave++; for (const d of waveDefs) { const n = Math.ceil(d.count * (1 + (run.wave - 1) * 0.35 * Math.max(0.3, spec.rules.difficultyRamp * 2))); for (let i = 0; i < Math.min(n, 40); i++) { const [x, y] = S.spawnPos(d); S.spawnAt(d, x, y); } } emit("wave", { wave: run.wave }); } }
      if (spec.rules.bossEvery > 0) { S.bossT += dt; const bd = spec.entities.find((d) => d.role === "boss"); if (bd && S.bossT >= spec.rules.bossEvery && !S.bossObj) { S.bossT = 0; const [x, y] = S.spawnPos(bd); S.spawnAt(bd, x, y); emit("boss", {}); } }
      // time and goals
      if (spec.rules.timeLimit > 0 && run.time >= spec.rules.timeLimit) { if (spec.rules.goal === "survive") return finish(true); if (spec.rules.goal !== "endless") return finish(false); }
      if (runner && spec.rules.goal === "score" && run.score + Math.floor(run.distance / 10) >= spec.rules.target) return finish(true);
      if (Math.floor(run.time * 4) !== S.hudTick) { S.hudTick = Math.floor(run.time * 4); drawHud(); }
    }
  }
  function touchItem(S, it) {
    const d = it.def; if (!it.active) return;
    if (d.role === "collectible") { it.destroy(); add(d.value); sfx.pick(); S.tweens.add({ targets: S.add.text(it.x, it.y - 10, `+${d.value}`, { fontFamily: "system-ui", fontSize: "16px", fontStyle: "bold", color: spec.world.accent }).setOrigin(0.5).setDepth(9), y: it.y - 50, alpha: 0, duration: 600, onComplete: (t) => t.targets[0].destroy() });
      if (spec.rules.goal === "collect_all" && S.collectLeft() === 0) finish(true); }
    else if (d.role === "powerup") { it.destroy(); sfx.power(); const t = d.duration; if (d.effect === "heal") run.health = Math.min(run.maxHealth, run.health + Math.max(1, d.value || 1)); if (d.effect === "speed") S.speedT = t; if (d.effect === "shield") S.shieldT = t; if (d.effect === "double_score") S.doubleT = t; if (d.effect === "magnet") S.magnetT = t; if (d.effect === "grow") S.growT = t; emit("powerup", { effect: d.effect }); drawHud(); }
    else if (d.role === "hazard") hurtPlayer(S, d.damage || 1);
    else if (d.role === "goal") { if (run.level < spec.progression.levels) { run.level++; emit("level", { level: run.level }); sfx.win(); S.scene.restart(); } else finish(true); }
  }
  function touchFoe(S, f) {
    const P = S.player;
    if (side && P.body.velocity.y > 60 && P.y < f.y - f.displayHeight * 0.3) { P.setVelocityY(-spec.player.jump * 0.7); hurtFoe(S, f, Math.max(1, f.def.role === "boss" ? 2 : f.hp)); return; } // stomp
    if (S.dashT > 0 && top) { hurtFoe(S, f, (has("dash").power || 1) * 2 * mods.damage); return; }
    hurtPlayer(S, f.def.damage || 1, false, f);
  }
  function hurtFoe(S, f, dmg) {
    if (!f.active) return; f.hp -= dmg; f.setTint(0xffffff); S.time.delayedCall(80, () => f.active && f.clearTint());
    if (f.hp <= 0) { sfx.kill(); add(f.def.value); const p = S.add.particles ? null : null; void p; S.tweens.add({ targets: f, scale: 0, alpha: 0, duration: 160, onComplete: () => f.destroy() }); f.body.enable = false;
      if (f.def.role === "boss") { emit("boss_defeated", {}); if (spec.rules.goal === "defeat_boss") S.time.delayedCall(200, () => finish(true)); } }
  }
  function hurtPlayer(S, dmg, fall = false, from = null) {
    if (S.inv > 0 && !fall) return; if (S.shieldT > 0 && !fall) { S.shieldT = 0; S.inv = 0.6; return; }
    run.health -= dmg; S.inv = 1; sfx.hit(); S.cameras.main.shake(120, 0.006);
    if (from && top) { const a = Math.atan2(S.player.y - from.y, S.player.x - from.x); S.player.setVelocity(Math.cos(a) * 420, Math.sin(a) * 420); }
    if (fall && run.health > 0) { const c = S.cameras.main; S.player.body.reset(Math.max(120, c.scrollX + 160), H - 260); }
    drawHud(); if (run.health <= 0) die(S);
  }
  function die(S) {
    if (run.lives > 1) { run.lives--; run.health = run.maxHealth; S.inv = 2; const c = S.cameras.main; S.player.body.reset(runner ? Math.max(120, c.scrollX + 160) : spec.player.start?.x ?? (top ? W / 2 : 120), runner ? H - 260 : spec.player.start?.y ?? (top ? H / 2 : H - 200)); drawHud(); emit("life_lost", { lives: run.lives }); return; }
    finish(false);
  }
  /* Attract mode: a simple pilot that plays like a careful first-timer. It heads for the nearest pickup, steers around
     enemies and hazards, jumps what is ahead and fires at what is close. It writes the same input touch and keys write. */
  const pilot = { t: 0, jumpT: 0, wander: { x: 1, y: 0 } };
  function autopilot(S, P, dt) {
    pilot.t -= dt; pilot.jumpT -= dt;
    const foes = S.foes.getChildren().filter((f) => f.active), all = S.items.getChildren().filter((i) => i.active && i.def);
    const items = all.filter((i) => i.def.role !== "hazard"), hazards = all.filter((i) => i.def.role === "hazard");
    let near = null, nd = 1e9; for (const it of items) { const d = Math.hypot(it.x - P.x, it.y - P.y); if (d < nd) { nd = d; near = it; } }
    if (top) {
      let vx, vy;
      if (near) { vx = (near.x - P.x) / (nd || 1); vy = (near.y - P.y) / (nd || 1); }
      else { if (pilot.t <= 0) { pilot.t = 1.6; const a = Math.random() * Math.PI * 2; pilot.wander = { x: Math.cos(a), y: Math.sin(a) }; } vx = pilot.wander.x; vy = pilot.wander.y; }
      for (const f of [...foes, ...hazards]) { const dx = P.x - f.x, dy = P.y - f.y, d = Math.hypot(dx, dy) || 1, r = 170 + (f.displayWidth || 40) / 2; if (d < r) { const k = ((r - d) / r) * 2.4; vx += (dx / d) * k; vy += (dy / d) * k; } }
      if (Math.hypot(P.body.velocity.x, P.body.velocity.y) < 25 && pilot.t <= 0) { pilot.t = 0.7; pilot.wander = { x: -vy, y: vx }; } // stuck on a wall: slide along it
      if (pilot.t > 0 && pilot.t < 0.7 && !near) { vx = pilot.wander.x; vy = pilot.wander.y; }
      const m = Math.hypot(vx, vy) || 1; input.x = vx / m; input.y = vy / m;
    } else {
      let dir = 1;
      if (!runner) { const goal = items.find((i) => i.def.role === "goal"), tgt = near && nd < 700 ? near : goal || near; if (tgt) dir = tgt.x < P.x - 12 ? -1 : 1; input.x = dir; }
      const onFloor = P.body.blocked.down || P.body.touching.down;
      const ahead = (o, range) => { const dx = (o.x - P.x) * dir; return dx > 0 && dx < range && Math.abs(o.y - P.y) < 130; };
      let want = [...foes, ...hazards].some((o) => ahead(o, runner ? 200 : 150)) || P.body.blocked.left || P.body.blocked.right;
      if (!runner && near && near.y < P.y - 60 && Math.abs(near.x - P.x) < 170) want = true;
      if (P.y > S.floorY - 120) { const floors = S.solids.getChildren().filter((o) => o.y === S.floorY + 30); const solidAt = (x) => floors.some((o) => Math.abs(o.x - x) < o.width / 2); if (!solidAt(P.x + dir * (runner ? 120 : 80))) want = true; }
      if (!runner && Math.random() < dt * 0.5) want = true;
      if (want && pilot.jumpT <= 0 && onFloor) { input.jumpHit = true; input.jump = true; pilot.jumpT = 0.35; }
      else if (onFloor || P.body.velocity.y > 0) input.jump = false;
    }
    input.shoot = !!has("shoot") && foes.some((f) => Math.hypot(f.x - P.x, f.y - P.y) < 480);
    input.dash = !!has("dash") && foes.some((f) => Math.hypot(f.x - P.x, f.y - P.y) < 110);
  }
  function revive() { run.health = run.maxHealth; state = "play"; setPaused(false); if (sceneRef) sceneRef.inv = 2; drawHud(); sfx.music(); }
  function add(v) { const k = sceneRef && sceneRef.doubleT > 0 ? 2 : 1; run.score += v * k; if (spec.rules.currency) run.coins += v * k; drawHud(); if (spec.rules.goal === "score" && !runner && run.score >= spec.rules.target) finish(true); }
  function finish(won) {
    if (state !== "play") return; state = "end"; setPaused(true); sfx.stop(); won ? sfx.win() : sfx.lose();
    if (demo) { emit("end", { result: won ? "win" : "lose", score: run.score, demo: true }); setTimeout(() => { if (game) begin(); }, 1600); return; } // attract mode: no menus, no saved best, just play again
    if (runner) run.score += Math.floor(run.distance / 10);
    if (run.score > run.best) { try { localStorage.setItem(`promis-arcade:best:${spec.meta.title}`, String(run.score)); } catch (e) {} }
    emit("end", { result: won ? "win" : "lose", score: run.score, seconds: Math.round(run.time), wave: run.wave, level: run.level });
    endScreen(won); if (run.score > run.best) run.best = run.score;
  }
  function begin() {
    Object.assign(run, { score: 0, coins: 0, health: spec.player.health, maxHealth: spec.player.health, lives: spec.rules.lives, time: 0, wave: 0, distance: 0, level: 1, revived: false, upgrades: {} });
    Object.assign(mods, { speed: 1, damage: 1, fireRate: 1, magnet: 0, jump: 1 });
    state = "play"; paused = false; boss.style.display = "none"; sfx.music();
    if (sceneRef) { sceneRef.scene.restart(); sceneRef.time.paused = false; }
    emit("start", {});
  }

  const portrait = spec.orientation === "portrait";
  game = new Phaser.Game({
    type: Phaser.AUTO, parent: mount, backgroundColor: spec.world.background, transparent: false,
    scale: { mode: Phaser.Scale.RESIZE, width: portrait ? 540 : 960, height: portrait ? 960 : 540 },
    physics: { default: "arcade", arcade: { debug: false } }, render: { antialias: true, roundPixels: false },
    input: { activePointers: 3 }, scene: [Play], banner: false,
  });
  // the world is drawn at a zoom that keeps the same amount of it visible on any screen
  const fit = () => { if (!sceneRef) return; const c = sceneRef.cameras.main; c.setZoom(clamp(Math.sqrt(c.width * c.height) / (side ? 760 : 820), demo ? 0.8 : 0.62, 1.5)); }; // a preview shows the action up close
  game.events.on("ready", () => { fit(); }); game.scale.on("resize", fit); setInterval(fit, 1000);
  mount.append(hud, boss, over, touchEl, editTag);
  if (demo) { mount.classList.add("ia-demo"); mount.style.pointerEvents = "none"; }
  else document.addEventListener("visibilitychange", () => { if (document.hidden && state === "play" && !paused) hud.querySelector('[data-a="pause"]').click(); });
  if (editing) { hideOver(); editTag.hidden = false; state = "edit"; } else if (demo) { hideOver(); begin(); } else startScreen();
  drawHud();

  const api = {
    get state() { return state; }, get score() { return run.score; }, spec,
    on(f) { listeners.add(f); return () => listeners.delete(f); },
    pause() { if (state === "play") hud.querySelector('[data-a="pause"]').click(); }, resume() { hideOver(); setPaused(false); },
    restart() { hideOver(); begin(); },
    setEdit(on) { editing = !!on; editTag.hidden = !editing; if (editing) { state = "edit"; hideOver(); if (sceneRef) { sceneRef.scene.restart(); } } else { state = "start"; startScreen(); if (sceneRef) sceneRef.scene.restart(); } setTimeout(() => sceneRef && sceneRef.applyEdit && sceneRef.applyEdit(), 60); },
    destroy() { sfx.stop(); try { game.destroy(true); } catch (e) {} game = null; style.remove(); mount.innerHTML = ""; },
  };
  try { window.__arcade = api; } catch (e) {}
  return api;
}
