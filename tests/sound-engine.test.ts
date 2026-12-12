// @ts-nocheck
// front SOUND: the audio engine on its own (engine/src/99990s-sound.js), on a recorded stand-in for the Web Audio API.
import { describe, it, expect, beforeEach } from "vitest";
import { StubContext, memStore, fakeWindow, loadSound } from "./harness/audio-stub.mjs";

let L, W;
const seeded = (s = 7) => () => ((s = (s * 16807) % 2147483647) / 2147483647);
const make = (o = {}) => L.pkSndEngine({ AudioContext: StubContext, storage: memStore(), random: seeded(), ...o });
beforeEach(async () => { W = fakeWindow(); L = await loadSound(); StubContext.made = 0; });

describe("sound: starts only after the first gesture", () => {
  it("sound-gesture: no AudioContext before a click or key, one after, and nothing plays before", () => {
    const e = make();
    expect(StubContext.made).toBe(0); expect(e.started).toBe(false);
    expect(e.play("coin")).toBe(false); expect(e.hold("wind")).toBe(null);
    W.fire("mousemove"); W.fire("wheel"); expect(StubContext.made).toBe(0);
    W.fire("keydown"); expect(StubContext.made).toBe(1); expect(e.started).toBe(true); expect(e.ctx.resumed).toBe(true);
    W.fire("pointerdown"); W.fire("keydown"); expect(StubContext.made).toBe(1);
    expect(W.ls.pointerdown.length + W.ls.keydown.length + W.ls.touchstart.length).toBe(0); /* the gesture listeners go once it has started */
    expect(e.play("coin")).toBe(true);
  });
  it("sound-gesture: things asked for before the start wait for it (onStart)", () => {
    const e = make(); let ran = 0; e.onStart(() => ran++); expect(ran).toBe(0); W.fire("touchstart"); expect(ran).toBe(1); e.onStart(() => ran++); expect(ran).toBe(2);
  });
});

describe("sound: buses, limiter and volume", () => {
  it("sound-limiter: every bus goes into the master, the master into a hard limiter, the limiter alone into the speakers", () => {
    const e = make(); e.start(); const c = e.ctx;
    expect(Object.keys(e.buses).sort()).toEqual(["ambience", "effects", "music", "ui", "voice"]);
    for (const b of Object.values(e.buses)) { expect(b.outs).toEqual([e.master]); expect(b.gain.value).toBeLessThanOrEqual(1); }
    expect(e.master.outs).toEqual([e.limiter]); expect(e.limiter.kind).toBe("compressor"); expect(e.limiter.outs).toEqual([c.destination]);
    expect(c.destination.ins).toEqual([e.limiter]);
    expect(e.limiter.threshold.value).toBeLessThanOrEqual(-6); expect(e.limiter.ratio.value).toBeGreaterThanOrEqual(12); expect(e.limiter.attack.value).toBeLessThanOrEqual(0.005);
  });
  it("sound-limiter: no recipe asks for a level past full scale on its own (every scheduled gain at most 1)", () => {
    const e = make({ maxVoices: 400 }); e.start(); const c = e.ctx;
    for (const n of Object.keys(L.recipes)) { const before = c.nodes.length; expect(e.play(n, { weight: 3 }), n).toBe(true);
      for (const nd of c.nodes.slice(before)) if (nd.kind === "gain") expect(Math.abs(nd.gain.peak), n).toBeLessThanOrEqual(1); }
  });
  it("sound-volume: volume and mute are kept on this computer and read back next time; the Lab's message sets them", () => {
    const store = memStore(); const e = make({ storage: store }); e.start();
    e.volume(0.3); expect(e.master.gain.calls.at(-1)[1]).toBeCloseTo(0.3); e.mute(true); expect(e.master.gain.calls.at(-1)[1]).toBe(0); expect(e.level).toBe(0);
    expect(JSON.parse(store.getItem("promis-sound"))).toEqual({ vol: 0.3, mute: true });
    const e2 = make({ storage: store }); expect(e2.volume()).toBeCloseTo(0.3); expect(e2.mute()).toBe(true); e2.start(); expect(e2.master.gain.value).toBe(0);
    W.fire("message", { type: "promis-sound", vol: 0.6, mute: false }); expect(e2.volume()).toBeCloseTo(0.6); expect(e2.mute()).toBe(false);
    e2.volume(7); expect(e2.volume()).toBe(1); e2.volume(-2); expect(e2.volume()).toBe(0);
  });
  it("sound-duck: a big moment (ultimate, level up, wave) brings the music down and back", () => {
    const e = make(); e.start(); const m = e.buses.music; e.play("ultimate");
    const tg = m.gain.calls.filter((x) => x[0] === "target"); expect(tg.length).toBeGreaterThanOrEqual(2); expect(tg[0][1]).toBeLessThan(0.3 * 0.5); expect(tg.at(-1)[1]).toBeCloseTo(0.3); expect(tg.at(-1)[2]).toBeGreaterThan(1);
  });
});

describe("sound: voice budget", () => {
  it("sound-budget: never more voices than the budget, however many are asked for", () => {
    const e = make({ maxVoices: 8 }); e.start(); let max = 0;
    for (let i = 0; i < 300; i++) { e.play(["hit", "step", "coin", "swing", "explode"][i % 5], { surface: "stone" }); max = Math.max(max, e.voices); if (i % 37 === 0) e.ctx.t += 0.01; }
    expect(max).toBeLessThanOrEqual(8); expect(e.max).toBe(8);
  });
  it("sound-budget: a more important sound takes the place of the least important one, never the other way", () => {
    const e = make({ maxVoices: 4 }); e.start();
    for (let i = 0; i < 4; i++) expect(e.play("step")).toBe(true);
    expect(e.play("explode")).toBe(true); expect(e.voices).toBe(4);
    for (let i = 0; i < 4; i++) e.play("ultimate"); expect(e.play("step")).toBe(false); expect(e.voices).toBe(4);
  });
  it("sound-budget: finished voices free their place as the clock moves on", () => {
    const e = make({ maxVoices: 3 }); e.start(); for (let i = 0; i < 3; i++) e.play("ultimate"); expect(e.play("click")).toBe(false); e.ctx.t += 5; expect(e.play("click")).toBe(true); expect(e.voices).toBe(1);
  });
  it("sound-budget: a sound asked for again too soon (gap) is skipped", () => {
    const e = make(); e.start(); expect(e.play("coin", { gap: 0.1 })).toBe(true); expect(e.play("coin", { gap: 0.1 })).toBe(false); e.ctx.t += 0.2; expect(e.play("coin", { gap: 0.1 })).toBe(true);
  });
});

describe("sound: placed in the world", () => {
  const panOf = (e, before) => e.ctx.nodes.slice(before).find((n) => n.kind === "panner").pan.value;
  it("sound-spatial: a source on the left pans left, on the right pans right, ahead stays centred (camera looking down -z)", () => {
    const e = make(); e.start(); e.listener(0, 2, 0, Math.PI);
    let b = e.ctx.nodes.length; e.play("hit", { at: { x: -10, y: 2, z: 0 } }); expect(panOf(e, b)).toBeLessThan(-0.8);
    b = e.ctx.nodes.length; e.play("hit", { at: { x: 10, y: 2, z: 0 } }); expect(panOf(e, b)).toBeGreaterThan(0.8);
    b = e.ctx.nodes.length; e.play("hit", { at: { x: 0, y: 2, z: -10 } }); expect(Math.abs(panOf(e, b))).toBeLessThan(0.05);
  });
  it("sound-spatial: turning round swaps the sides (camera looking down +z)", () => {
    const e = make(); e.start(); e.listener(0, 0, 0, 0); const b = e.ctx.nodes.length; e.play("hit", { at: { x: -10, y: 0, z: 0 } }); expect(panOf(e, b)).toBeGreaterThan(0.8);
  });
  it("sound-spatial: quieter with distance, silent (not played) past the far limit", () => {
    const e = make(); e.listener(0, 0, 0, Math.PI); const g = (d) => e.where({ x: 0, y: 0, z: -d }).gain;
    expect(g(2)).toBeCloseTo(1, 1); expect(g(20)).toBeLessThan(g(8)); expect(g(60)).toBeLessThan(g(20)); expect(g(60)).toBeGreaterThan(0);
    e.start(); expect(e.play("hit", { at: { x: 0, y: 0, z: -200 } })).toBe(false);
  });
  it("sound-spatial: behind a wall it is muffled (a low-pass in its chain) and quieter", () => {
    const e = make(); e.start(); e.listener(0, 0, 0, Math.PI);
    let b = e.ctx.nodes.length; e.play("hit", { at: { x: 0, y: 0, z: -10 } }); const open = e.ctx.nodes.slice(b);
    e.occluded = () => true; b = e.ctx.nodes.length; e.play("hit", { at: { x: 0, y: 0, z: -10 } }); const shut = e.ctx.nodes.slice(b);
    const wall = (ns) => ns.find((n) => n.kind === "biquad" && n.type === "lowpass" && n.outs.includes(e.buses.effects));
    expect(wall(open)).toBeUndefined(); expect(wall(shut)).toBeDefined(); expect(wall(shut).frequency.value).toBeLessThan(1000);
    expect(shut[0].gain.value).toBeLessThan(open[0].gain.value);
  });
});

describe("sound: the procedural library", () => {
  it("sound-recipes: every sound in the design list exists and builds", () => {
    const want = ["step", "jump", "land", "swing", "hit", "cast", "zap", "explode", "pickup", "coin", "click", "door", "splash", "creak", "drip", "bird", "gull", "horn", "animal", "hoof", "shot", "boost", "boing", "bell", "levelup", "wave", "sting", "ultimate", "heartbeat", "stinger", "build", "pluck", "dig", "pour", "alarm", "ping"];
    for (const n of want) expect(L.recipes[n], n).toBeDefined();
    for (const n of ["engine", "wind", "sea", "river", "rain", "fire", "hum", "neon", "traffic", "crowd", "storm", "beam", "drone"]) expect(L.loops[n], n).toBeDefined();
    const e = make({ maxVoices: 999 }); e.start();
    for (const n of Object.keys(L.recipes)) expect(e.play(n), n).toBe(true);
    for (const s of ["grass", "sand", "stone", "wood", "metal", "snow", "water"]) expect(e.play("step", { surface: s }), s).toBe(true);
    for (const k of ["cow", "hen", "horse", "wolf", "bird"]) expect(e.play("animal", { kind: k }), k).toBe(true);
    for (const n of Object.keys(L.loops)) { const h = e.hold(n); expect(h, n).toBeTruthy(); h.set({ speed: 30, drift: true, boost: true, strength: 0.5, near: 0.8, vol: 0.5, at: { x: 1, y: 0, z: 1 } }); h.stop(0); }
  });
  it("sound-recipes: footsteps sound different by surface and never twice the same", () => {
    const e = make({ maxVoices: 999, random: () => 0.5 }); e.start(); const c = e.ctx; const S7 = ["grass", "sand", "stone", "wood", "metal", "snow", "water"];
    const voice = (s) => { const b = c.nodes.length; e.play("step", { surface: s }); return c.nodes.slice(b); };
    const key = (s) => { const ns = voice(s), f = ns.find((n) => n.kind === "biquad"); return f.type + ":" + Math.round(f.frequency.value) + ":" + ns.map((n) => n.kind + (n.type || "")).join("/"); };
    expect(new Set(S7.map(key)).size).toBe(7);
    const shapes = new Set(S7.map((s) => voice(s).map((n) => n.kind + (n.type || "")).join("/"))); expect(shapes.size).toBeGreaterThanOrEqual(5);
    const e2 = make({ maxVoices: 999 }); e2.start(); const sig = () => { const b = e2.ctx.nodes.length; e2.play("step", { surface: "stone" }); return e2.ctx.nodes.slice(b).filter((n) => n.frequency).map((n) => Math.round(n.frequency.value)).join(","); };
    const runs = new Set(); for (let i = 0; i < 12; i++) runs.add(sig()); expect(runs.size).toBeGreaterThan(10);
  });
  it("sound-recipes: hits get lower and longer with weight (the heavy hit lands with the hit-stop)", () => {
    const e = make({ maxVoices: 999, random: () => 0.5 }); e.start(); const c = e.ctx;
    const hit = (w) => { const b = c.nodes.length; e.play("hit", { weight: w }); const ns = c.nodes.slice(b); return { f: ns.find((n) => n.kind === "osc").frequency.value, n: ns.length, end: Math.max(...ns.filter((n) => n.stopped != null).map((n) => n.stopped)) }; };
    const lite = hit(0.6), heavy = hit(2.5); expect(heavy.f).toBeLessThan(lite.f); expect(heavy.end).toBeGreaterThan(lite.end); expect(heavy.n).toBeGreaterThan(lite.n);
    const sw = (w) => { const b = c.nodes.length; e.play("swing", { weight: w }); return Math.max(...c.nodes.slice(b).filter((n) => n.stopped != null).map((n) => n.stopped)); }; expect(sw(2)).toBeGreaterThan(sw(1));
  });
  it("sound-recipes: the engine climbs with speed and squeals when drifting", () => {
    const e = make(); e.start(); const h = e.hold("engine"); const oscs = e.ctx.byKind("osc"), saw = oscs.find((o) => o.type === "sawtooth");
    h.set({ speed: 0 }); const idle = saw.frequency.calls.at(-1)[1]; h.set({ speed: 30 }); const fast = saw.frequency.calls.at(-1)[1]; expect(fast).toBeGreaterThan(idle * 2);
    const squeal = () => e.ctx.byKind("gain").some((g) => g.gain.calls.length && g.gain.calls.at(-1)[1] === 0.12); expect(squeal()).toBe(false); h.set({ speed: 30, drift: true }); expect(squeal()).toBe(true);
  });
  it("sound-recipes: a recorded library sound plays through the effects bus once decoded", async () => {
    globalThis.fetch = async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) });
    const e = make(); e.start(); expect(e.sample("library/sound/coin_0.mp3", { vol: 0.5 })).toBe(true); await new Promise((r) => setTimeout(r, 5));
    const s = e.ctx.byKind("buffer").find((b) => b.buffer && b.buffer.length === 800); expect(s).toBeDefined(); expect(e.log.at(-1).sample).toBe(true);
    let n = s, hops = 0; while (n && !n.outs.includes(e.buses.effects) && hops < 6) { n = n.outs[0]; hops++; } expect(n.outs).toContain(e.buses.effects);
  });
});

describe("sound: ambience and music", () => {
  const A = (prompt, extra = {}) => L.pkSndAmbienceFor({ prompt, ...extra });
  const names = (a) => [...a.layers.map((x) => x[0]), ...a.shots.map((x) => x[0])];
  it("sound-ambience: each place has its own bed of layers", () => {
    expect(A("a quiet forest by a stream").place).toBe("forest"); expect(names(A("a quiet forest by a stream"))).toEqual(expect.arrayContaining(["wind", "bird", "river"]));
    expect(names(A("dunes of a wide desert"))).toEqual(["wind"]); expect(A("dunes of a wide desert").place).toBe("desert");
    expect(names(A("a pirate cove by the sea"))).toEqual(expect.arrayContaining(["sea", "gull"]));
    expect(names(A("a neon cyber city at rain"))).toEqual(expect.arrayContaining(["traffic", "neon", "crowd", "horn", "rain"]));
    expect(names(A("a deep crystal cave"))).toEqual(expect.arrayContaining(["drip"]));
    expect(names(A("an orbital space station"))).toEqual(expect.arrayContaining(["hum"]));
    expect(names(A("a haunted mansion"))).toEqual(expect.arrayContaining(["creak"]));
  });
  it("sound-ambience: day by default (birds), no birds at night", () => {
    expect(names(A("a forest"))).toContain("bird"); expect(names(A("a forest", { time: "night" }))).not.toContain("bird");
  });
  it("sound-music: a score per style (horror minor and slow, kart fast, cozy major)", () => {
    const S = (w) => L.pkSndScoreFor({ prompt: w }); expect(S("a haunted manor").scale).toBe("phryg"); expect(S("a haunted manor").bpm).toBeLessThan(S("a kart race").bpm); expect(S("a cozy farm").scale).toBe("major"); expect(S("a neon cyber city").scale).toBe("dorian");
  });
  it("sound-music: the state changes on the bar, with a crossfade; victory plays a sting then settles back to calm", () => {
    const e = make(); e.start(); const m = L.pkSndMusic(e, { prompt: "a meadow" }); m.tick(); expect(m.state).toBe("calm");
    m.set("combat"); expect(m.state).toBe("calm"); for (let i = 0; i < 80; i++) { e.ctx.t += 0.1; m.tick(); } expect(m.state).toBe("combat");
    const before = e.log.length; m.set("victory"); expect(e.log.slice(before).map((x) => x.name)).toContain("sting"); for (let i = 0; i < 80; i++) { e.ctx.t += 0.1; m.tick(); } expect(m.state).toBe("calm");
    const mg = e.ctx.byKind("gain").find((g) => g.outs.includes(e.buses.music)); expect(mg.gain.calls.some((c) => c[0] === "target" && c[1] < 0.01)).toBe(true);
  });
  it("sound-music: combat is busier than calm (more notes in the same time)", () => {
    const count = (st) => { const e = make(); e.start(); const m = L.pkSndMusic(e, { prompt: "a meadow" }); m.set(st); for (let i = 0; i < 80; i++) { e.ctx.t += 0.1; m.tick(); } const n0 = e.ctx.started; for (let i = 0; i < 100; i++) { e.ctx.t += 0.1; m.tick(); } return e.ctx.started - n0; };
    expect(count("combat")).toBeGreaterThan(count("calm") * 1.4);
  });
  it("sound-music: the score schedules ahead without piling up (a long pause does not burst notes)", () => {
    const e = make(); e.start(); const m = L.pkSndMusic(e, { prompt: "a meadow" }); m.tick(); e.ctx.t += 30; const n0 = e.ctx.started; m.tick(); expect(e.ctx.started - n0).toBeLessThan(40);
  });
});
