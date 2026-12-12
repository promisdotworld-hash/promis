// front SOUND: a stand-in for the Web Audio API in node. It records the graph (who connects to whom), every node's settings
// and every scheduled value, and its clock moves only when a test moves it.
export class Param {
  constructor(v = 0) { this.value = v; this.peak = v; this.calls = []; }
  _rec(k, v, t) { this.calls.push([k, v, t]); if (typeof v === "number" && Math.abs(v) > Math.abs(this.peak)) this.peak = v; }
  setValueAtTime(v, t) { this._rec("set", v, t); this.value = v; return this; }
  linearRampToValueAtTime(v, t) { this._rec("lin", v, t); return this; }
  exponentialRampToValueAtTime(v, t) { if (!(v > 0)) throw new RangeError("exponential ramp to a value that is not positive"); this._rec("exp", v, t); return this; }
  setTargetAtTime(v, t, c) { this._rec("target", v, t); return this; }
  cancelScheduledValues() { return this; }
}
let ids = 0;
export class Node {
  constructor(ctx, kind) { this.ctx = ctx; this.kind = kind; this.id = ++ids; this.outs = []; this.ins = []; ctx.nodes.push(this); }
  connect(d) { this.outs.push(d); if (d && d.ins) d.ins.push(this); return d; }
  disconnect() { for (const d of this.outs) if (d && d.ins) d.ins = d.ins.filter((x) => x !== this); this.outs = []; }
}
const src = (n) => { n.started = null; n.stopped = null; n.start = (t = 0) => { n.started = t; n.ctx.started++; }; n.stop = (t = 0) => { n.stopped = t; }; return n; };
export class StubContext {
  constructor() { StubContext.made++; this.t = 0; this.sampleRate = 8000; this.nodes = []; this.started = 0; this.state = "running"; this.destination = new Node(this, "destination"); }
  get currentTime() { return this.t; }
  resume() { this.resumed = true; return Promise.resolve(); }
  createGain() { const n = new Node(this, "gain"); n.gain = new Param(1); return n; }
  createOscillator() { const n = src(new Node(this, "osc")); n.type = "sine"; n.frequency = new Param(440); n.detune = new Param(0); return n; }
  createBufferSource() { const n = src(new Node(this, "buffer")); n.buffer = null; n.loop = false; n.playbackRate = new Param(1); return n; }
  createBiquadFilter() { const n = new Node(this, "biquad"); n.type = "lowpass"; n.frequency = new Param(350); n.Q = new Param(1); n.gain = new Param(0); return n; }
  createStereoPanner() { const n = new Node(this, "panner"); n.pan = new Param(0); return n; }
  createDynamicsCompressor() { const n = new Node(this, "compressor"); for (const [k, v] of [["threshold", -24], ["knee", 30], ["ratio", 12], ["attack", 0.003], ["release", 0.25]]) n[k] = new Param(v); return n; }
  createBuffer(ch, len, sr) { const d = new Float32Array(len); return { length: len, sampleRate: sr, duration: len / sr, numberOfChannels: ch, getChannelData: () => d }; }
  decodeAudioData(ab, ok) { const b = this.createBuffer(1, 800, 8000); if (ok) ok(b); return Promise.resolve(b); }
  byKind(k) { return this.nodes.filter((n) => n.kind === k); }
}
StubContext.made = 0;
export const memStore = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
/** a window-like event target on globalThis (node has none); returns dispatch */
export const fakeWindow = () => { const G = globalThis, ls = {}; G.addEventListener = (k, f) => (ls[k] ||= []).push(f); G.removeEventListener = (k, f) => { ls[k] = (ls[k] || []).filter((x) => x !== f); };
  G.dispatchEvent = (e) => { for (const f of [...(ls[e.type] || [])]) f(e); return true; }; return { ls, fire: (type, data) => G.dispatchEvent({ type, data }) }; };
/** the sound file alone, evaluated as a script; returns its pieces */
export const loadSound = async () => { const fs = await import("node:fs"); const s = fs.readFileSync("engine/src/99990s-sound.js", "utf8"); new Function(s)(); return globalThis.__pkSndLib; };
