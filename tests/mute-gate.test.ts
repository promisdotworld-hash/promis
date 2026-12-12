// @ts-nocheck
/* 11 Dec 2026, the owner: "jag har den på mute men de låter fortfarande". Muted, or with the volume all the way down, no sound may reach the
   speakers: every connection to a context's speakers goes through a gate that is shut, even for a context made before the mute code ran or
   one woken by the original resume; autoplay media is muted; offline renders are left alone; the interface's own sounds follow the same Mute. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import vm from "node:vm";
function world(stored) {
  const store = new Map(stored ? [["promis-sound", JSON.stringify(stored)]] : []), docL = {}, winL = {};
  class AudioNode { constructor(ctx) { this.context = ctx; this.out = []; } connect(d) { this.out.push(d); return d; } }
  class AudioDestinationNode extends AudioNode {}
  class GainNode extends AudioNode { constructor(c) { super(c); this.gain = { value: 1 }; } }
  class AudioContext { constructor() { this.state = "running"; this.destination = new AudioDestinationNode(this); } createGain() { return new GainNode(this); } createOscillator() { return new AudioNode(this); } resume() { this.state = "running"; return Promise.resolve(); } suspend() { this.state = "suspended"; return Promise.resolve(); } }
  class OfflineAudioContext extends AudioContext {}
  class HTMLMediaElement { constructor() { this.muted = false; } play() { return Promise.resolve(); } }
  const g = { localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) }, AudioNode, AudioDestinationNode, AudioContext, OfflineAudioContext, HTMLMediaElement,
    document: { addEventListener: (t, f) => (docL[t] = f), querySelectorAll: () => [] }, addEventListener: (t, f) => (winL[t] = f), postMessage() {}, Promise, JSON, Math, Set, Map, Object };
  g.globalThis = g; const early = new AudioContext(); // made before the mute code
  vm.createContext(g); vm.runInContext(fs.readFileSync("engine/src/00-mute.js", "utf8"), g);
  return { g, early, docL, winL, M: g.__pkTest.mute, speakers: (ctx) => { const gate = ctx.__pkGate; return gate ? gate.gain.value : 1; } };
}
describe("mute gate", () => {
  it("muted: nothing reaches the speakers, even from an early context or after the original resume; unmuted it plays again", () => {
    const { g, early, M, speakers } = world({ vol: 0.8, mute: true });
    const ac = new g.AudioContext(), o = ac.createOscillator(); o.connect(ac.destination);
    expect(o.out[0]).toBe(ac.__pkGate); expect(speakers(ac)).toBe(0);
    const e = early.createOscillator(); e.connect(early.destination); expect(e.out[0]).toBe(early.__pkGate); expect(speakers(early)).toBe(0);
    g.AudioContext.prototype.resume.call(ac); expect(speakers(ac)).toBe(0); // woken, still silent
    M.set({ mute: false }); expect(speakers(ac)).toBe(1); expect(speakers(early)).toBe(1);
  });
  it("volume all the way down is silent too", () => {
    const { g, M, speakers } = world({ vol: 0.8, mute: false }); const ac = new g.AudioContext(); ac.createOscillator().connect(ac.destination);
    expect(speakers(ac)).toBe(1); M.set({ vol: 0 }); expect(speakers(ac)).toBe(0); M.set({ vol: 0.4 }); expect(speakers(ac)).toBe(1);
  });
  it("autoplay media is muted from its play event; offline renders are not gated", () => {
    const { g, docL, M } = world({ vol: 0.8, mute: true }); const el = new g.HTMLMediaElement(); docL.play({ target: el }); expect(el.muted).toBe(true);
    M.set({ mute: false }); expect(el.muted).toBe(false);
    const off = new g.OfflineAudioContext(), n = off.createOscillator(); n.connect(off.destination); expect(n.out[0]).toBe(off.destination);
  });
  it("the interface's own sounds follow the world's Mute", () => {
    const s = fs.readFileSync("src/lib/sfx.ts", "utf8"); expect(s).toMatch(/promis-sound/); expect(s).toMatch(/w\.mute === true/);
  });
});
