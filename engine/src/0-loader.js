/* ----- the Promis loading screen -----
   Every game made with Promis opens on the same loading screen while its world and its own 3D models come in: a floating island is
   built block by block in front of the player. Blocks fly in from every side and land with a bounce, first the rock underneath, then
   the ground, the hill, a tree and last the glowing Promis crystal above it. How much of the island stands is how much of the game has
   loaded. At 100 the crystal flares, the island bursts apart into its blocks and the game is behind it. Each game gets its own colour
   of grass from its name, so no two loading screens are the same. It is drawn by the page itself (SVG, no canvas, no request, no cost),
   follows the models really arriving, never goes back, and lifts after 25 seconds whatever happens.
   A page turns it off with globalThis.__PROMIS_NO_LOADER = true (the Lab's automatic tests do). */
const PROMIS_LOAD = { want: 0, done: 0 };
/* the page keeps itself dark until the loading screen is up (see src/lib/loader-wait.ts): this lets it show */
function plUnwait() { try { document.documentElement.classList.remove("pl-wait"); } catch (e) {} }
function promisLoader(opts) {
  if (typeof document === "undefined" || typeof window === "undefined") return null;
  const G = globalThis; if (G.__promisLoader) return G.__promisLoader; if (G.__PROMIS_NO_LOADER) { plUnwait(); return null; }
  const esc = (s) => String(s).replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);
  const raw = (opts && opts.name) || (document.title || "").split(/\s[:|\u00b7\u2013\u2014-]\s|:\s/)[0] || "", name = raw.trim().slice(0, 40);
  const ref = (() => { try { return encodeURIComponent(location.hostname || "game"); } catch (e) { return "game"; } })();
  const calm = (() => { try { return matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { return false; } })();
  /* the game's own colour, from its name */
  let hash = 7; for (const ch of name || "promis") hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  const hue = [92, 118, 142, 162, 186, 268, 300, 328][hash % 8], hsl = (h, s, l) => `hsl(${h} ${s}% ${l}%)`;
  /* ---- the island, as blocks on an isometric grid ---- */
  const W = 30, H = 15, C = 17, B = [];
  const add = (x, y, z, kind) => B.push({ x, y, z, kind });
  for (let z = -3; z <= 2; z++) for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const r = Math.hypot(x - 3.5, y - 3.5), lim = [0.9, 1.9, 2.9, 3.75, 2.3, 1.1][z + 3]; if (r <= lim) add(x, y, z, z < 0 ? "rock" : "land"); }
  add(5, 2, 1, "wood"); add(5, 2, 2, "wood"); for (const [a, b, c] of [[5, 2, 3], [4, 2, 3], [6, 2, 3], [5, 1, 3], [5, 3, 3], [5, 2, 4]]) add(a, b, c, "leaf");
  add(1, 5, 1, "stone"); add(1, 5, 2, "stone"); add(2, 6, 1, "stone");
  const crystal = { x: 3, y: 3, z: 5, kind: "crystal" }; B.push(crystal);
  const order = B.slice(); /* the order they arrive in: from the bottom up, then the dressing, the crystal last */
  order.sort((a, b) => (a.kind === "crystal") - (b.kind === "crystal") || (a.kind !== "rock" && a.kind !== "land") - (b.kind !== "rock" && b.kind !== "land") || a.z - b.z || Math.hypot(a.x - 3.5, a.y - 3.5) - Math.hypot(b.x - 3.5, b.y - 3.5));
  const draw = B.slice().sort((a, b) => a.z - b.z || a.x + a.y - (b.x + b.y)); /* painter's order: lower and further first */
  const sx = (b) => (b.x - b.y) * (W / 2), sy = (b) => (b.x + b.y) * (H / 2) - b.z * C;
  const face = (k, l) => ({ rock: [hsl(255, 10, 34 + l), hsl(255, 12, 25 + l), hsl(255, 14, 18 + l)], land: [hsl(hue, 58, 54 + l), hsl(28, 32, 36 + l), hsl(26, 34, 27 + l)], wood: [hsl(30, 40, 40), hsl(28, 42, 30), hsl(26, 44, 22)], leaf: [hsl((hue + 18) % 360, 52, 46 + l), hsl((hue + 18) % 360, 50, 36 + l), hsl((hue + 18) % 360, 48, 28 + l)], stone: [hsl(250, 8, 70), hsl(250, 9, 54), hsl(250, 10, 42)], crystal: ["#e6dcff", "#b9a3ff", "#7d63e6"] })[k];
  const poly = (pts, fill) => `<polygon points="${pts.map((p) => p.join(",")).join(" ")}" fill="${fill}" stroke="rgba(8,7,12,.28)" stroke-width=".7" stroke-linejoin="round"/>`;
  const cube = (b) => { const f = face(b.kind, b.kind === "land" && b.z > 0 ? 4 : 0), w = W / 2, h = H / 2;
    if (b.kind === "crystal") return `<g class="pl-cr">${poly([[0, -6], [w * 0.7, h], [0, H + C * 0.7], [-w * 0.7, h]], f[1])}${poly([[0, -6], [w * 0.7, h], [0, h + 2]], f[0])}${poly([[0, -6], [-w * 0.7, h], [0, h + 2]], "#fff")}${poly([[0, h + 2], [w * 0.7, h], [0, H + C * 0.7]], f[2])}</g>`;
    return poly([[0, 0], [w, h], [0, H], [-w, h]], f[0]) + poly([[-w, h], [0, H], [0, H + C], [-w, h + C]], f[1]) + poly([[0, H], [w, h], [w, h + C], [0, H + C]], f[2]); };
  const minX = Math.min(...B.map(sx)) - W, maxX = Math.max(...B.map(sx)) + W, minY = Math.min(...B.map(sy)) - 30, maxY = Math.max(...B.map(sy)) + H + C + 20;
  const svg = `<svg class="pl-isle" viewBox="${minX} ${minY} ${maxX - minX} ${maxY - minY}" aria-hidden="true"><defs><radialGradient id="pl-glow"><stop offset="0" stop-color="#b9a3ff" stop-opacity=".55"/><stop offset="1" stop-color="#b9a3ff" stop-opacity="0"/></radialGradient></defs><ellipse class="pl-halo" cx="${sx(crystal)}" cy="${sy(crystal) + H}" rx="60" ry="60" fill="url(#pl-glow)"/><g class="pl-bob">${draw.map((b, i) => `<g data-i="${i}" style="opacity:0">${cube(b)}</g>`).join("")}</g><g class="pl-sparks"></g></svg>`;
  const el = document.createElement("div"); el.className = "pl-load"; el.setAttribute("role", "progressbar"); el.setAttribute("aria-label", "Loading"); el.setAttribute("aria-valuemin", "0"); el.setAttribute("aria-valuemax", "100"); el.setAttribute("aria-valuenow", "0");
  el.innerHTML = `<style>
.pl-load{position:fixed;inset:0;z-index:2147483600;display:grid;place-items:center;background:radial-gradient(ellipse at 50% 40%,#16131f 0,#08070c 62%);color:#f2f0ea;font-family:ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;overflow:hidden;transition:background .7s ease,opacity .7s ease,visibility .7s;-webkit-font-smoothing:antialiased}
.pl-load.pl-out{background:transparent;opacity:0;visibility:hidden}
.pl-load:before{content:"";position:absolute;inset:0;background-image:linear-gradient(rgba(242,240,234,.035) 1px,transparent 1px),linear-gradient(90deg,rgba(242,240,234,.035) 1px,transparent 1px);background-size:44px 44px;mask-image:radial-gradient(ellipse at 50% 45%,#000 0,transparent 70%);-webkit-mask-image:radial-gradient(ellipse at 50% 45%,#000 0,transparent 70%)}
.pl-in{position:relative;display:flex;flex-direction:column;align-items:center;width:min(560px,92vw)}
.pl-isle{width:min(500px,80vw);max-height:56vh;height:auto;overflow:visible}
.pl-bob{animation:pl-bob 3.6s ease-in-out infinite}
.pl-cr{animation:pl-cr 2.4s ease-in-out infinite;transform-box:fill-box;transform-origin:center}
.pl-halo{opacity:0;transition:opacity .6s}
.pl-txt{display:flex;flex-direction:column;align-items:center;margin-top:6px;transition:opacity .35s}
.pl-out .pl-txt{opacity:0}
.pl-name{font-size:12px;letter-spacing:.32em;text-transform:uppercase;color:rgba(242,240,234,.55)}
.pl-name b{color:#f2f0ea;font-weight:700}
.pl-num{font-weight:800;font-size:clamp(54px,9vw,76px);line-height:1;letter-spacing:-.03em;margin-top:10px;font-variant-numeric:tabular-nums;background:linear-gradient(180deg,#fff,#c9bcff);-webkit-background-clip:text;background-clip:text;color:transparent}
.pl-num small{font-size:.38em;letter-spacing:0;margin-left:4px;color:#b9a3ff;-webkit-text-fill-color:#b9a3ff}
.pl-step{margin-top:10px;font:600 11px/1 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;letter-spacing:.22em;text-transform:uppercase;color:rgba(242,240,234,.42)}
.pl-by{position:absolute;left:50%;bottom:max(26px,env(safe-area-inset-bottom));transform:translateX(-50%);display:flex;align-items:center;gap:10px;color:rgba(242,240,234,.6);text-decoration:none;font-size:11px;letter-spacing:.26em;text-transform:uppercase;white-space:nowrap;transition:color .2s,opacity .4s}
.pl-out .pl-by{opacity:0}.pl-by:hover{color:#f2f0ea}.pl-by b{color:#f2f0ea;font-weight:700}.pl-by svg{width:18px;height:18px}
@keyframes pl-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-6px)}}
@keyframes pl-cr{0%,100%{transform:translateY(0) scale(1)}50%{transform:translateY(-5px) scale(1.06)}}
@media (prefers-reduced-motion:reduce){.pl-bob,.pl-cr{animation:none}}
</style><div class="pl-in">${svg}<div class="pl-txt"><div class="pl-name">${name ? `<b>${esc(name)}</b>` : "<b>Loading</b>"}</div><div class="pl-num">0<small>%</small></div><div class="pl-step">Loading</div></div></div><a class="pl-by" href="https://promis.world/?ref=${ref}" target="_blank" rel="noopener"><svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M25.4 9.6A11.5 11.5 0 1 0 27.5 16"/><path d="M10.2 20.2A6.2 6.2 0 1 0 9.8 16"/><rect x="14.2" y="14.2" width="3.6" height="3.6" fill="currentColor" stroke="none" transform="rotate(45 16 16)"/></svg><span>Powered by <b>Promis</b></span></a>`;
  const put = () => { if (!el.isConnected && document.body) { document.body.appendChild(el); plUnwait(); } }; if (document.body) put(); else document.addEventListener("DOMContentLoaded", put, { once: true });
  const num = el.querySelector(".pl-num"), step = el.querySelector(".pl-step"), halo = el.querySelector(".pl-halo"), sparks = el.querySelector(".pl-sparks");
  const nodes = [...el.querySelectorAll(".pl-bob > g")], nodeOf = new Map(draw.map((b, i) => [b, nodes[i]]));
  const STEPS = ["Loading", "Loading the world", "Loading the people", "Almost there", "Ready"]; /* a player loads a finished game: no building words here (building is the creator's, in the Lab) */
  const now = () => (G.performance && performance.now ? performance.now() : Date.now()), t0 = now();
  const flying = []; let placed = 0;
  const rnd = (a) => { hash = (hash * 1103515245 + 12345) >>> 0; return (hash / 4294967296) * a; };
  const land = (b) => { const n = nodeOf.get(b); if (!n) return; const a = rnd(Math.PI * 2), d = 260 + rnd(220);
    flying.push({ n, b, fx: Math.cos(a) * d, fy: -Math.abs(Math.sin(a)) * d - 120, t: now(), dur: calm ? 1 : 520 + rnd(160) }); n.style.opacity = "1"; };
  const spark = (x, y) => { if (calm || !sparks) return; for (let i = 0; i < 3; i++) { const p = document.createElementNS("http://www.w3.org/2000/svg", "circle"); p.setAttribute("r", "1.6"); p.setAttribute("fill", i ? "#e6dcff" : "#fff"); p.setAttribute("cx", String(x)); p.setAttribute("cy", String(y)); sparks.appendChild(p); const vx = (rnd(2) - 1) * 26, vy = -12 - rnd(20), s = now(); const go = () => { const k = (now() - s) / 520; if (k >= 1) { p.remove(); return; } p.setAttribute("cx", String(x + vx * k)); p.setAttribute("cy", String(y + vy * k + 30 * k * k)); p.setAttribute("opacity", String(1 - k)); requestAnimationFrame(go); }; requestAnimationFrame(go); } };
  const back = (k) => { const c1 = 1.5, c3 = c1 + 1; return 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2); }; /* lands with a small bounce */
  let shown = 0, extra = 0, ready = 0, gone = false, last = t0, lastN = -1, lastS = -1, burstAt = 0;
  const frame = () => { const t = now(), dt = Math.min(0.1, (t - last) / 1000); last = t; const el2 = (t - t0) / 1000;
    if (!burstAt) {
      const real = PROMIS_LOAD.want ? PROMIS_LOAD.done / PROMIS_LOAD.want : Math.min(1, el2 / 2.5);
      let goal = Math.max(extra, Math.min(0.94, 0.06 + 0.82 * real + 0.06 * (1 - Math.exp(-el2 / 3)))); /* honest progress, with a little drift so it is never frozen */
      if (ready && t - t0 > 1400) goal = 1;
      shown = Math.max(shown, shown + (goal - shown) * Math.min(1, dt * (goal === 1 ? 5 : 2.2))); if (goal === 1 && shown > 0.996) shown = 1;
      const want = Math.round(shown * order.length); while (placed < want) land(order[placed++]);
      const n = Math.floor(shown * 100); if (n !== lastN) { lastN = n; num.firstChild.nodeValue = String(n); el.setAttribute("aria-valuenow", String(n)); }
      const s = shown >= 1 ? 4 : shown < 0.3 ? 0 : shown < 0.72 ? 1 : shown < 0.9 ? 2 : 3; if (s !== lastS) { lastS = s; step.textContent = STEPS[s]; }
      if (placed >= order.length) halo.style.opacity = "1";
      if (shown >= 1 && !flying.length) burstAt = t + (calm ? 120 : 420);
    }
    for (let i = flying.length - 1; i >= 0; i--) { const f = flying[i], k = Math.min(1, (t - f.t) / f.dur), e = back(k); f.n.setAttribute("transform", `translate(${sx(f.b) + f.fx * (1 - e)} ${sy(f.b) + f.fy * (1 - e)})`); if (k >= 1) { flying.splice(i, 1); spark(sx(f.b), sy(f.b) + H / 2); } }
    if (burstAt && t >= burstAt) { /* the island bursts into its blocks and the game is behind it */
      const k = Math.min(1, (t - burstAt) / (calm ? 300 : 900)), e = k * k; if (!el.classList.contains("pl-out")) el.classList.add("pl-out");
      if (!calm) draw.forEach((b, i) => { const n = nodes[i], dx = sx(b) - sx(crystal), dy = sy(b) - sy(crystal) - 30, d = Math.hypot(dx, dy) || 1, sp = 520 + ((i * 37) % 200); n.setAttribute("transform", `translate(${sx(b) + (dx / d) * sp * e} ${sy(b) + (dy / d) * sp * e + 160 * e * e}) rotate(${((i % 7) - 3) * 40 * e})`); });
      if (k >= 1) { gone = true; el.remove(); if (G.__promisLoader === api) G.__promisLoader = null; return; } }
    requestAnimationFrame(frame); };
  for (const b of draw) nodeOf.get(b).setAttribute("transform", `translate(${sx(b)} ${sy(b)})`);
  requestAnimationFrame(frame);
  const api = {
    set(f) { extra = Math.max(extra, Math.min(0.94, +f || 0)); },
    /** The game is ready: the island is finished, the count runs to 100 and the screen lifts, after two more frames have been drawn. */
    finish() { if (ready) return; requestAnimationFrame(() => requestAnimationFrame(() => { ready = now(); })); },
    /** Lift as soon as models are in and the world has drawn a few frames, or after 25 seconds. */
    whenLoaded(frames = 6, least = 0) { const start = now(); let still = 0; const look = () => { if (ready || gone) return; const t = now(); still = PROMIS_LOAD.done >= PROMIS_LOAD.want ? still + 1 : 0; if ((still >= frames && t - start >= least) || t - start > 25000) api.finish(); else requestAnimationFrame(look); }; requestAnimationFrame(look); },
  };
  G.__promisLoader = api;
  setTimeout(() => api.finish(), 30000); /* never stays up for good */
  return api;
}
