/* A page without a screen for the real engine bundle: a document, a window, a canvas and a renderer that draws nothing, so the whole
   engine (engine/promis-game.js, with three.js from node_modules) builds and runs worlds in node. Used by tests/engine-world-harness.test.ts. */
import fs from "node:fs";
import path from "node:path";
import * as T0 from "three";

const ctx2d = (cv) => new Proxy({ canvas: cv }, { get(t, k) { if (k in t) return t[k];
  if (k === "getImageData" || k === "createImageData") return (x, y, w, h) => { w = w ?? x; h = h ?? y; w = Math.max(1, w | 0 || cv.width || 1); h = Math.max(1, h | 0 || cv.height || 1); return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; };
  if (k === "measureText") return (s) => ({ width: String(s).length * 7, actualBoundingBoxAscent: 8, actualBoundingBoxDescent: 2 });
  if (k === "createLinearGradient" || k === "createRadialGradient" || k === "createConicGradient" || k === "createPattern") return () => ({ addColorStop() {} });
  if (typeof k === "string") return () => {}; return undefined; }, set(t, k, v) { t[k] = v; return true; } });

export class FakeEl {
  constructor(tag = "div") { this.tagName = String(tag).toUpperCase(); this.nodeName = this.tagName; this.style = new Proxy({ setProperty() {}, removeProperty() {}, getPropertyValue() { return ""; } }, { get: (t, k) => (k in t ? t[k] : ""), set: (t, k, v) => ((t[k] = v), true) });
    this.children = []; this.childNodes = this.children; this.parentNode = null; this.parentElement = null; this.dataset = {}; this.attrs = {}; this._ls = {}; this.innerHTML = ""; this.textContent = ""; this.value = ""; this.width = 300; this.height = 150; this.clientWidth = 1280; this.clientHeight = 720; this.offsetWidth = 1280; this.offsetHeight = 720; this.hidden = false; this.disabled = false; this.checked = false;
    const cl = new Set(); this.classList = { add: (...a) => a.forEach((x) => cl.add(x)), remove: (...a) => a.forEach((x) => cl.delete(x)), toggle: (x, f) => { const on = f ?? !cl.has(x); on ? cl.add(x) : cl.delete(x); return on; }, contains: (x) => cl.has(x) }; }
  get firstChild() { return this.children[0] || null; } get lastChild() { return this.children[this.children.length - 1] || null; } get firstElementChild() { return this.firstChild; } get isConnected() { return true; }
  appendChild(c) { if (c && c.parentNode) c.parentNode.removeChild(c); if (c) { c.parentNode = c.parentElement = this; this.children.push(c); } return c; }
  append(...cs) { for (const c of cs) if (typeof c === "object") this.appendChild(c); } prepend(...cs) { for (const c of cs) if (typeof c === "object") { c.parentNode = this; this.children.unshift(c); } }
  insertBefore(c, ref) { if (!c) return c; if (c.parentNode) c.parentNode.removeChild(c); const i = this.children.indexOf(ref); c.parentNode = c.parentElement = this; if (i < 0) this.children.push(c); else this.children.splice(i, 0, c); return c; }
  insertAdjacentElement(_, c) { return this.appendChild(c); } insertAdjacentHTML() {} replaceChildren(...cs) { this.children.length = 0; this.append(...cs); }
  removeChild(c) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); if (c) c.parentNode = c.parentElement = null; return c; }
  remove() { if (this.parentNode) this.parentNode.removeChild(this); this.removed = true; } replaceWith(n) { if (this.parentNode) { this.parentNode.insertBefore(n, this); this.remove(); } }
  cloneNode() { return new FakeEl(this.tagName); } contains(n) { for (let p = n; p; p = p.parentNode) if (p === this) return true; return false; }
  setAttribute(k, v) { this.attrs[k] = String(v); } getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; } removeAttribute(k) { delete this.attrs[k]; } hasAttribute(k) { return k in this.attrs; } setAttributeNS(_, k, v) { this.setAttribute(k, v); }
  addEventListener(k, f) { (this._ls[k] ||= []).push(f); } removeEventListener(k, f) { this._ls[k] = (this._ls[k] || []).filter((x) => x !== f); } dispatchEvent(e) { for (const f of this._ls[e.type] || []) f(e); return true; }
  /* markup set through innerHTML is not parsed here: a query finds one stand-in element per selector, as the real page would find the one it wrote */
  querySelector(sel) { const q = (this._q ||= {}); if (!q[sel]) { q[sel] = new FakeEl("div"); q[sel].parentNode = this; } return q[sel]; } querySelectorAll(sel) { return [this.querySelector(sel)]; } getElementsByTagName() { return []; } closest() { return null; } matches() { return false; }
  getBoundingClientRect() { return { left: 0, top: 0, x: 0, y: 0, width: this.clientWidth, height: this.clientHeight, right: this.clientWidth, bottom: this.clientHeight }; }
  getContext(kind) { if (kind === "2d") return (this._c2 ||= ctx2d(this)); return null; } toDataURL() { return "data:image/png;base64,"; } toBlob(f) { f && f(null); }
  focus() {} blur() {} click() {} requestPointerLock() {} releasePointerCapture() {} setPointerCapture() {} hasPointerCapture() { return false; } scrollIntoView() {} animate() { return { finished: Promise.resolve(), cancel() {}, onfinish: null }; }
  requestFullscreen() { return Promise.resolve(); } play() { return Promise.resolve(); } pause() {} load() {} showModal() {} close() {} select() {} getTotalLength() { return 100; } getPointAtLength() { return { x: 0, y: 0 }; } getBBox() { return { x: 0, y: 0, width: 10, height: 10 }; }
}

/* the renderer that draws nothing: it keeps the settings the engine gives it and counts what it was asked to do */
export class FakeRenderer {
  constructor(o = {}) { this.o = o; this.domElement = new FakeEl("canvas"); this.domElement.width = 1280; this.domElement.height = 720; this.shadowMap = { enabled: false, type: 0, autoUpdate: true, needsUpdate: false }; this.toneMapping = 0; this.toneMappingExposure = 1; this.outputColorSpace = "srgb"; this.autoClear = true; this.autoClearColor = true; this.sortObjects = true; this.localClippingEnabled = false; this.xr = { enabled: false, isPresenting: false, addEventListener() {}, setAnimationLoop() {} };
    this.capabilities = { isWebGL2: true, maxTextures: 16, maxVertexTextures: 16, maxTextureSize: 8192, maxSamples: 4, precision: "highp", getMaxAnisotropy: () => 8, logarithmicDepthBuffer: false };
    this.info = { autoReset: true, render: { calls: 0, triangles: 0, points: 0, lines: 0, frame: 0 }, memory: { geometries: 0, textures: 0 }, programs: [], reset() {} }; this.extensions = { get: () => null, has: () => false };
    this._pr = 1; this._w = 1280; this._h = 720; this.loopFn = null; this.renders = 0; FakeRenderer.last = this; (FakeRenderer.all ||= []).push(this); }
  setSize(w, h) { this._w = w; this._h = h; this.domElement.width = Math.round(w * this._pr); this.domElement.height = Math.round(h * this._pr); } getSize(v) { return (v || new T0.Vector2()).set(this._w, this._h); } getDrawingBufferSize(v) { return (v || new T0.Vector2()).set(this._w * this._pr, this._h * this._pr); }
  setPixelRatio(p) { this._pr = p; } getPixelRatio() { return this._pr; } setAnimationLoop(f) { this.loopFn = f; } render() { this.renders++; } setRenderTarget(t) { this.target = t; } getRenderTarget() { return this.target || null; }
  clear() {} clearDepth() {} clearColor() {} setClearColor() {} getClearColor(c) { return c || new T0.Color(); } setClearAlpha() {} getClearAlpha() { return 1; } setViewport() {} setScissor() {} setScissorTest() {} getContext() { return { getExtension: () => null, getParameter: () => 0, drawingBufferWidth: this._w, drawingBufferHeight: this._h }; }
  compile() {} compileAsync() { return Promise.resolve(); } dispose() { this.disposed = true; } forceContextLoss() {} initTexture() {} copyFramebufferToTexture() {} readRenderTargetPixels() {} resetState() {} getActiveCubeFace() { return 0; } getActiveMipmapLevel() { return 0; }
}

/* a module is evaluated once per name: each world gets its own copy under its own name (game-1.mjs, game-2.mjs, ... the same names each run) */
/* Each engine instance is its own module file. The files are named by the bundle they hold (a short hash of the source), so two test runs at
   once, one of them started before a rebuild, never write over each other's engine or import a half-written one (that race gave a stale or broken
   engine to whichever run read second). A file that is already whole is not written again; files of older bundles are emptied, since nothing here may delete. */
const fresh = () => { const G = globalThis; if (!G.__pkHash) { let h = 2166136261; const src = G.__pkSrc; for (let i = 0; i < src.length; i += 7) { h ^= src.charCodeAt(i); h = Math.imul(h, 16777619); } G.__pkHash = ((h >>> 0).toString(36) + "-" + src.length.toString(36));
    try { for (const n of fs.readdirSync(G.__pkDir)) if (/^game-.*\.mjs$/.test(n) && !n.startsWith("game-" + G.__pkHash + "-")) { const q = path.join(G.__pkDir, n), st = fs.statSync(q); if (st.size > 0 && Date.now() - st.mtimeMs > 3600000) fs.writeFileSync(q, ""); } } catch (e) {} }
  const f = path.join(G.__pkDir, `game-${G.__pkHash}-${++G.__pkN}.mjs`); let whole = false; try { whole = fs.statSync(f).size === Buffer.byteLength(G.__pkSrc); } catch (e) {} if (!whole) { /* W10: one worker makes the file (created exclusively), the others wait until it is whole. A rename over a file another worker was importing (and, on a folder that refuses deletes, a rewrite in place) gave ENOENT whenever several test files met a new bundle at once */ let fd = -1; try { fd = fs.openSync(f, "wx"); } catch (e) {} if (fd >= 0) { try { fs.writeSync(fd, G.__pkSrc); } finally { fs.closeSync(fd); } } else { const want = Buffer.byteLength(G.__pkSrc), t0 = Date.now(), nap = new Int32Array(new SharedArrayBuffer(4)); let ok = false; while (Date.now() - t0 < 9000) { try { if (fs.statSync(f).size === want) { ok = true; break; } } catch (e) {} Atomics.wait(nap, 0, 0, 40); } if (!ok) fs.writeFileSync(f, G.__pkSrc); } } return import(/* @vite-ignore */ f); };
let clockOff = 0, clockBase = 0, realMark = 0, realHeld = false; export const advance = (ms) => { clockOff += ms; };
/* C7: while a test ticks frames (holdReal(true)), the engine's clock moves only by the ticks: real time spent computing a frame no longer leaks into dt.
   Under load (other test files in parallel) a frame took longer in real time, the engine saw dt up to its 0.05 s cap, and the physics differed run to run.
   Outside ticking, real time still flows (waits with timeouts keep working); the switch folds the real time into the base, so the clock never goes back. */
const clockStart = () => { const g = globalThis; if (!g.__pkClockStart) g.__pkClockStart = g.__pkRealNow(); if (!realMark) realMark = g.__pkClockStart; return g.__pkClockStart; };
export const holdReal = (on) => { clockStart(); const r = globalThis.__pkRealNow(); if (on && !realHeld) { clockBase += r - realMark; realHeld = true; } else if (!on && realHeld) { realMark = r; realHeld = false; } };
export const now = () => { const t0 = clockStart(), r = globalThis.__pkRealNow(); return t0 + clockBase + clockOff + (realHeld ? 0 : r - realMark); };

/* sets up the page, then loads the real bundle with three.js from node_modules (the renderer swapped for the one above) */
/* a page holds one world, as the real one does (the next place is a new page): each call gives a fresh copy of the engine, so nothing one
   world registered (its land, its waters, its trees' trunks, its physics) is seen by the next. The page itself is made once. */
export async function loadEngine(root = process.cwd()) {
  const G = globalThis; if (G.__pkSrc) { for (const k in G.__pkListeners) G.__pkListeners[k].length = 0; return fresh(); }
  const win = {}; const ls = (G.__pkListeners = {}); const doc = new FakeEl("#document"); const body = new FakeEl("body"), head = new FakeEl("head"), html = new FakeEl("html"), mount = new FakeEl("div"); mount.id = "game"; body.appendChild(mount); html.appendChild(head); html.appendChild(body);
  Object.assign(doc, { body, head, documentElement: html, title: "harness", hidden: false, visibilityState: "visible", pointerLockElement: null, fullscreenElement: null, readyState: "complete", fonts: { ready: Promise.resolve(), load: () => Promise.resolve([]), add() {} },
    createElement: (t) => new FakeEl(t), createElementNS: (_, t) => new FakeEl(t), createTextNode: (s) => Object.assign(new FakeEl("#text"), { textContent: s }), createDocumentFragment: () => new FakeEl("#fragment"),
    querySelector: (s) => (s === "#game" ? mount : s === "body" ? body : s === "head" ? head : null), querySelectorAll: () => [], getElementById: (id) => (id === "game" ? mount : null), exitPointerLock() {}, exitFullscreen() { return Promise.resolve(); }, hasFocus: () => true, activeElement: body });
  G.__pkRealNow = G.__pkRealNow || performance.now.bind(performance); /* the engine reads the time itself: it runs on the harness's clock, which a test moves on frame by frame */
  try { performance.now = now; } catch (e) { def("performance", { ...performance, now, mark() {}, measure() {}, getEntriesByName: () => [] }); }
  const store = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), clear: () => m.clear(), key: (i) => [...m.keys()][i] ?? null, get length() { return m.size; } }; };
  const def = (k, v) => { try { Object.defineProperty(G, k, { value: v, configurable: true, writable: true }); } catch (e) { G[k] = v; } };
  def("window", G); def("self", G); def("document", doc); def("parent", { postMessage(m) { (G.__pkPosted ||= []).push(m); } }); def("top", G.parent);
  def("navigator", { userAgent: "Mozilla/5.0 (X11; Linux x86_64) harness", language: "en", languages: ["en"], hardwareConcurrency: 8, maxTouchPoints: 0, getGamepads: () => [], sendBeacon: () => true, clipboard: { writeText: () => Promise.resolve() }, vibrate() {}, mediaDevices: null, deviceMemory: 8 });
  def("screen", { width: 1920, height: 1080, orientation: { type: "landscape-primary", addEventListener() {} } }); def("innerWidth", 1280); def("innerHeight", 720); def("devicePixelRatio", 1);
  def("location", { href: "https://promis.world/play/harness", origin: "https://promis.world", hostname: "promis.world", pathname: "/play/harness", search: "", hash: "", protocol: "https:", reload() {} }); def("history", { pushState() {}, replaceState() {}, back() {}, length: 1, state: null });
  def("localStorage", store()); def("sessionStorage", store()); def("matchMedia", (q) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }));
  def("getComputedStyle", () => ({ position: "relative", getPropertyValue: () => "" })); def("requestAnimationFrame", (f) => setTimeout(() => f(now()), 0)); def("cancelAnimationFrame", (id) => clearTimeout(id)); def("requestIdleCallback", (f) => setTimeout(() => f({ timeRemaining: () => 10, didTimeout: false }), 0)); def("cancelIdleCallback", (id) => clearTimeout(id));
  def("addEventListener", (k, f) => ((ls[k] ||= []).push(f))); def("removeEventListener", (k, f) => { ls[k] = (ls[k] || []).filter((x) => x !== f); }); def("dispatchEvent", (e) => { for (const f of [...(ls[e.type] || [])]) f(e); return true; }); def("postMessage", (d) => { for (const f of [...(ls.message || [])]) f({ data: d, source: G.parent }); });
  def("ResizeObserver", class { constructor(f) { this.f = f; (G.__pkRO ||= []).push(this); } observe() {} unobserve() {} disconnect() { this.off = true; } }); def("IntersectionObserver", class { observe() {} unobserve() {} disconnect() {} }); def("MutationObserver", class { observe() {} disconnect() {} takeRecords() { return []; } });
  def("Image", class extends FakeEl { constructor() { super("img"); } set src(v) { this._src = v; setTimeout(() => this.onerror && this.onerror(new Error("no images here")), 0); } get src() { return this._src; } decode() { return Promise.reject(new Error("no images here")); } });
  def("HTMLCanvasElement", FakeEl); def("HTMLElement", FakeEl); def("HTMLImageElement", FakeEl); def("HTMLVideoElement", class {}); def("ImageBitmap", class {}); def("OffscreenCanvas", undefined); def("createImageBitmap", () => Promise.reject(new Error("no images here")));
  def("Audio", class extends FakeEl { constructor() { super("audio"); this.volume = 1; this.currentTime = 0; } });
  const node = () => new Proxy({ gain: { value: 1, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {}, cancelScheduledValues() {} }, frequency: { value: 440, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {} }, Q: { value: 1, setValueAtTime() {} }, playbackRate: { value: 1 }, detune: { value: 0 }, pan: { value: 0, setValueAtTime() {} }, delayTime: { value: 0 }, connect(n) { return n; }, disconnect() {}, start() {}, stop() {}, buffer: null, loop: false, onended: null }, { get: (t, k) => (k in t ? t[k] : typeof k === "string" ? (t[k] = { value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, setTargetAtTime() {} }) : undefined) });
  def("AudioContext", class { constructor() { this.currentTime = 0; this.sampleRate = 44100; this.state = "running"; this.destination = node(); this.listener = node(); } resume() { return Promise.resolve(); } suspend() { return Promise.resolve(); } close() { return Promise.resolve(); } createBuffer(c, n) { return { getChannelData: () => new Float32Array(n), duration: n / 44100, numberOfChannels: c, length: n }; } decodeAudioData() { return Promise.reject(new Error("no audio")); } createGain() { return node(); } createOscillator() { return node(); } createBufferSource() { return node(); } createBiquadFilter() { return node(); } createStereoPanner() { return node(); } createPanner() { return node(); } createDynamicsCompressor() { return node(); } createConvolver() { return node(); } createDelay() { return node(); } createWaveShaper() { return node(); } createAnalyser() { return node(); } createMediaElementSource() { return node(); } });
  def("webkitAudioContext", G.AudioContext); def("ProgressEvent", class { constructor(type, o = {}) { this.type = type; Object.assign(this, o); } });
  /* what the engine asks the network for: files the project itself serves (public/) come from disk, the rest is offline */
  def("fetch", async (u) => { u = String(u && u.url ? u.url : u); (G.__pkFetched ||= []).push(u); const m = /^https:\/\/promis\.world\/(.+?)(\?.*)?$/.exec(u), f = m && path.join(root, "public", decodeURIComponent(m[1]));
    if (f && f.startsWith(path.join(root, "public")) && fs.existsSync(f) && fs.statSync(f).isFile()) { (G.__pkServed ||= []).push(u); return new Response(fs.readFileSync(f), { status: 200 }); } throw new Error("offline: " + u.slice(0, 80)); });
  G.__PROMIS_NO_LOADER = true; G.__PK_NO_DRAW = true;
  /* the bundle, with three.js from node_modules and the renderer above */
  const bundle = fs.readFileSync(path.join(root, "engine/promis-game.js"), "utf8");
  const line = 'import * as THREE from "https://unpkg.com/three@0.170.0/build/three.module.js";'; if (!bundle.includes(line)) throw new Error("the bundle's three.js import changed");
  const out = path.join(root, "node_modules/.promis-harness"); fs.mkdirSync(out, { recursive: true }); 
  G.__PK_RENDERER = FakeRenderer;
  G.__pkSrc = 'import * as T0 from "three"; const THREE = { ...T0, WebGLRenderer: globalThis.__PK_RENDERER || T0.WebGLRenderer };\n' + bundle.replace(line, "").replace(/import\(ADDONS\)/g, 'import("three")').replace(/import\(ADDONS \+ "\/examples\//g, 'import("three/examples/'); G.__pkDir = out; G.__pkN = 0; return fresh();
}
