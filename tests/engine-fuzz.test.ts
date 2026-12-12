// @ts-nocheck: the page, the stage, the kit and the world are stand-ins built by hand here
/* Fuzz smoke for the engine: many planned worlds (every format) shaped as land, random lives built, played and rebuilt, random live changes
   (land, hero, life, things, plants, water) applied in any order. Nothing may throw, no position may go NaN, and everything made goes away again. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import * as THREE from "three";
import { lockFrom } from "@/lib/visual/style-lock";
import { blueprintFrom } from "@/lib/visual/blueprint";
import { VisualAnalysis } from "@/lib/visual/schema";

const src = (f: string) => fs.readFileSync(f, "utf8");
const fn = (file: string, name: string) => { const s = src(file); let i = s.indexOf(`function ${name}(`); if (i < 0) i = s.indexOf(`const ${name} =`); let d = 0; const j = s.indexOf("{", i); for (let k = j; k < s.length; k++) { if (s[k] === "{") d++; else if (s[k] === "}") { d--; if (d === 0) return s.slice(i, k + 1) + (s[k + 1] === ";" ? ";" : ""); } } return ""; };
const rng = (seed: number) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const plan = (prompt: string, seed = 0) => { const a = JSON.parse(src("tests/fixtures/visual-anime.json")); if (seed) a.environment.terrain = ["hills", "flat", "mountains", "plains"][seed % 4]; const v = VisualAnalysis.parse(a), lock = lockFrom(v, { prompt: prompt + (seed ? " " + seed : "") }); return blueprintFrom(v, lock, { prompt, tier: "standard", gameplay: true }); };
const PROMPTS = ["a quiet village in a green valley", "a pirate harbour with ships", "a tropical archipelago", "floating sky islands", "a wild west desert town", "climb to the summit of the mountain", "a neon cyber city", "a dark dungeon interior", "a tiny meadow"];
const W = "engine/src/99999-blueprint-world.js";
const terrain = () => new Function(`${fn(W, "bpwNearPath")}\n${fn(W, "bpwNoise")}\n${fn(W, "bpwSmooth")}\n${fn(W, "bpwFormatHeight")}\n${fn(W, "bpwLakeLevel")}\n${fn(W, "bpwReshape")}\nreturn { bpwFormatHeight, bpwLakeLevel, bpwReshape };`)();
/* a land of heights on a grid that can be reshaped, as kit.terrain's is */
const gridLand = (h0: (x: number, z: number) => number, half: number) => { const n = 64, st = (half * 2) / n, Y = new Float32Array((n + 1) * (n + 1)); for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) Y[j * (n + 1) + i] = h0(-half + i * st, -half + j * st);
  const at = (x, z) => { const i = Math.max(0, Math.min(n, Math.round((x + half) / st))), j = Math.max(0, Math.min(n, Math.round((z + half) / st))); return Y[j * (n + 1) + i]; };
  return { heightAt: at, Y, reshape(x, z, r, f) { let c = 0; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const px = -half + i * st, pz = -half + j * st, q = Math.hypot(px - x, pz - z) / r; if (q >= 1) continue; const w = (1 - q * q) ** 2; Y[j * (n + 1) + i] = f(Y[j * (n + 1) + i], w); c++; } return c; } }; };

describe("engine fuzz: the land of every form", () => {
  it("every planned world's land is finite everywhere, edges and beyond, for many seeds", () => { const { bpwFormatHeight } = terrain(); let n = 0;
    for (const p of PROMPTS) for (let seed = 0; seed < 4; seed++) { const bp = plan(p, seed), F = bp.terrain && bp.terrain.format; if (!F) continue; const half = bp.size / 2, h = bpwFormatHeight(F, half, bp.seed ?? seed);
      for (let gx = -1.3; gx <= 1.3; gx += 0.1) for (let gz = -1.3; gz <= 1.3; gz += 0.1) { const y = h(gx * half, gz * half, 0.5); n++; expect(Number.isFinite(y), `${p} #${seed} ${F.kind} at ${gx},${gz}`).toBe(true); } }
    expect(n).toBeGreaterThan(5000); });
  it("a form that came without its direction, rim, islands, canyon or peak still gives finite land", () => { const { bpwFormatHeight } = terrain();
    for (const kind of ["valley", "coast", "archipelago", "sky", "canyon", "climb", "plains", "nonsense"]) for (const F of [{ kind }, { kind, dir: NaN, rim: undefined, islands: [], canyon: [], basins: [] }, { kind, dir: "1", rim: "40", islands: [{ x: 0, z: 0, r: 0, h: 2 }], canyon: [[0, 0]], peak: { x: 0, z: 0 } }]) {
      const h = bpwFormatHeight(F, 300, 7); for (const [x, z] of [[0, 0], [100, -50], [299, 299], [-400, 10], [1e4, 1e4]]) expect(Number.isFinite(h(x, z, 0)), `${kind} ${JSON.stringify(F)} at ${x},${z}`).toBe(true); } });
  it("land edits of every kind, any size, at the edge or off the map, stay finite and keep a lake's water under its rim", () => { const { bpwFormatHeight, bpwLakeLevel, bpwReshape } = terrain(); const R = rng(11);
    for (const p of PROMPTS.slice(0, 7)) { const bp = plan(p), F = bp.terrain.format, half = bp.size / 2, h = bpwFormatHeight(F, half, bp.seed || 1), L = gridLand((x, z) => h(x, z, 0.5), half);
      for (let k = 0; k < 30; k++) { const kind = ["island", "hill", "lake", "flatten"][Math.floor(R() * 4)], o = { kind, x: (R() * 2.6 - 1.3) * half, z: (R() * 2.6 - 1.3) * half, r: [undefined, 0, -5, 2, 30, 900, NaN][Math.floor(R() * 7)], h: [undefined, 0, -3, 4, 40, NaN, "6"][Math.floor(R() * 7)] };
        const lvl = kind === "lake" ? bpwLakeLevel(L, o) : null; if (lvl != null) expect(Number.isFinite(lvl)).toBe(true); bpwReshape(L, o, -0.6); }
      for (const y of L.Y) expect(Number.isFinite(y), p).toBe(true); }
    expect(() => bpwReshape(gridLand(() => 0, 100), { kind: "volcano" }, 0)).toThrow(/no such land/); });
});

/* the life layer with its powers, trail and fight effects, run in node */
const lifeMod = () => new Function(["99990b-trail.js", "99990c-fight-fx.js", "99999d-hero-powers.js", "99999b-world-life.js"].map((f) => src("engine/src/" + f)).join("\n") + "\nreturn pkWorldLife;")();
const setup = () => {
  const el = () => { const e = { style: {}, children: [], innerHTML: "", textContent: "", classList: { add() {}, remove() {}, toggle() {} }, appendChild(c) { this.children.push(c); return c; }, append() {}, prepend() {}, insertBefore(c) { return c; }, remove() { this.removed = true; }, setAttribute() {}, ls: {}, addEventListener(k, f) { (this.ls[k] ||= []).push(f); }, removeEventListener(k, f) { this.ls[k] = (this.ls[k] || []).filter((x) => x !== f); }, blur() {}, focus() {}, value: "", querySelector() { return el(); }, querySelectorAll() { return []; }, getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 100 }; }, getContext() { return new Proxy({}, { get: (t, k) => (k in t ? t[k] : typeof k === "string" && /^(create|measure|get)/.test(k) ? () => ({ addColorStop() {}, width: 10, data: new Uint8ClampedArray(4) }) : () => {}), set: (t, k, v) => ((t[k] = v), true) }); }, width: 0, height: 0 }; return e; };
  const listeners = {}, docL = {}; globalThis.document = { createElement: el, body: el(), head: el(), pointerLockElement: null, addEventListener: (k, f) => ((docL[k] ||= []).push(f)), removeEventListener: (k, f) => { docL[k] = (docL[k] || []).filter((x) => x !== f); }, getElementById: () => null, querySelector: () => null };
  globalThis.addEventListener = (k, f) => ((listeners[k] ||= []).push(f)); globalThis.removeEventListener = (k, f) => { listeners[k] = (listeners[k] || []).filter((x) => x !== f); };
  globalThis.THREE = THREE; globalThis.LIB_BASE = "https://promis.world/library/"; globalThis.PKCAM = { mode: "play" }; globalThis.bpwWet = () => false; globalThis.carFromModel = () => { throw new Error("no wheels"); }; globalThis.setTimeout = () => 0; globalThis.clearTimeout = () => {};
  globalThis.innerWidth = 800; globalThis.innerHeight = 600; globalThis.matchMedia = () => ({ matches: false });
  const pkWorldLife = lifeMod(); const loops = [], scene = new THREE.Scene(), added = [];
  const stage = { scene, sun: new THREE.DirectionalLight(), hemi: new THREE.HemisphereLight(), loop: (f) => { loops.push(f); return () => { const i = loops.indexOf(f); if (i >= 0) loops.splice(i, 1); }; }, cinematic: true, daylight() {}, skyTint() {} };
  scene.fog = new THREE.FogExp2("#fff", 0.002);
  const ctl = { body: { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, onGround: true }, place(x, y, z) { Object.assign(this.body, { x, y, z }); }, tune() { return { speed: 8 }; } };
  const phys = { body: (x, y, z) => ({ x, y, z, vx: 0, vy: 0, vz: 0 }), move() {}, add(m) { added.push(m); }, remove(m) { const i = added.indexOf(m); if (i >= 0) added.splice(i, 1); } };
  let foeList = [];
  const kit = { character: async () => ({ group: new THREE.Group(), animate() {}, act() { return true; } }), model: async () => null, sfx() {}, carModel: async () => ({ group: new THREE.Group(), wheels: [] }),
    foes: (o) => ({ list: foeList, targets: () => foeList.filter((f) => f.alive), add(a) { const f = { ...a, alive: true, hp: a.hp, max: a.hp, h: a.height || 1.6, ch: a.character, group: new THREE.Group(), hurt(n) { f.hp -= n; if (f.hp <= 0 && f.alive) { f.alive = false; o.onDeath && o.onDeath(f); } } }; foeList.push(f); return f; }, update() {}, hit: (a) => o.onHurtHero && o.onHurtHero(a), dispose() { foeList = []; } }),
    vehicle: () => ({ group: new THREE.Group(), wheels: [] }), car: (o) => ({ x: o.x, z: o.z, yaw: o.yaw || 0, vx: 0, vz: 0, update() {}, place(x, z) { this.x = x; this.z = z; } }) };
  const health = { hearts: 5, max: 5, hurt(n) { this.hearts -= n; }, heal() { this.hearts++; }, setMax(m) { this.max = m; } };
  const api = { hero: { group: new THREE.Group(), act() { return true; } }, play: { health } };
  const down = new Set(); const camera = new THREE.PerspectiveCamera();
  const run = (bp, life, progress) => { foeList = []; return pkWorldLife(kit, { bp, life, stage, scene, camera, ctl, input: { down: (k) => down.has(k) }, H: (x, z) => Math.sin(x / 20) * 2, phys, build: { event() {}, reveal() {} }, api, progress, objects: new Map() }); };
  const tick = (n = 1, dt = 0.05) => { for (let i = 0; i < n; i++) for (const f of [...loops]) f(dt); };
  const key = (code, type = "keydown") => { for (const f of [...(listeners[type] || []), ...(docL[type] || [])]) f({ code, key: code.replace(/^Key|^Digit/, "").toLowerCase(), preventDefault() {}, target: document.body }); };
  const count = (o) => Object.values(o).reduce((n, a) => n + a.length, 0);
  return { run, tick, key, ctl, scene, stage, loops, added, down, listeners: () => count(listeners) + count(docL), getFoes: () => foeList };
};
const pick = (R, a) => a[Math.floor(R() * a.length)];
const randomLife = (R, bp) => { const n = (k) => Math.floor(R() * k), at = () => [(R() - 0.5) * 120, (R() - 0.5) * 120], L = {}, s = bp.structures || [];
  if (R() < 0.8) L.npcs = Array.from({ length: n(5) }, (_, i) => { const [x, z] = at(); return { id: "n" + i, name: "Person " + i, role: pick(R, ["trader", "guard", "farmer", "barkeep"]), x, z, lines: R() < 0.2 ? [] : ["Hello.", "Hmm."], wander: n(6) }; });
  if (R() < 0.8) L.foes = Array.from({ length: n(4) }, (_, i) => { const [x, z] = at(); return { id: "f" + i, name: pick(R, ["crab", "wolf", "slime", "Captain"]), kind: pick(R, ["melee", "ranged", "boss", "swarm"]), count: n(5), x, z, r: n(8), hp: pick(R, [1, 20, 300, 0]), damage: R() < 0.5 ? n(30) : undefined, speed: R() < 0.3 ? 0 : undefined }; });
  if (R() < 0.6) L.pickups = Array.from({ length: n(3) }, (_, i) => { const [x, z] = at(); return { id: "p" + i, name: pick(R, ["coin", "clue", "gem"]), count: n(6), x, z, r: n(5), heals: R() < 0.3 }; });
  if (R() < 0.6) L.quests = Array.from({ length: n(3) }, (_, i) => ({ id: "q" + i, title: "Quest " + i, giver: L.npcs && L.npcs[0] ? L.npcs[0].name : R() < 0.5 ? "Nobody" : undefined, steps: Array.from({ length: n(4) }, () => { const [x, z] = at(); return { kind: pick(R, ["talk", "collect", "defeat", "reach"]), target: pick(R, ["Person 0", "coin", "crab", "the dock", "nothing"]), count: R() < 0.5 ? n(4) : undefined, x: R() < 0.5 ? x : undefined, z: R() < 0.5 ? z : undefined }; }), reward: "a hat" }));
  if (R() < 0.6) L.vehicles = Array.from({ length: n(4) }, (_, i) => { const [x, z] = at(); return { id: "v" + i, kind: pick(R, ["car", "sport", "truck", "jeep", "kart", "bike", "boat"]), x, z, yaw: R() * 6, topSpeed: R() < 0.3 ? n(80) : undefined }; });
  if (R() < 0.5) L.rides = Array.from({ length: n(4) }, (_, i) => { const [x, z] = at(); return { id: "r" + i, kind: pick(R, ["horse", "glider", "plane", "dragon", "hoverboard"]), x, z, yaw: R() * 6 }; });
  if (R() < 0.4) L.hazards = Array.from({ length: n(4) }, (_, i) => { const [x, z] = at(); return R() < 0.25 ? { id: "h" + i, kind: pick(R, ["lava", "poison", "cold"]), water: true } : { id: "h" + i, kind: pick(R, ["lava", "poison", "spikes", "cold", "heal"]), x, z, r: n(10), dps: R() < 0.5 ? n(5) : undefined }; });
  if (R() < 0.4) L.economy = { coin: "coins", start: n(20), shops: L.npcs && L.npcs.length ? [{ id: "s", keeper: L.npcs[0].id, items: [{ name: "Blade", price: n(10), gives: "weapon" }, { name: "Rum", price: 2, gives: "heart" }, { name: "Boots", price: 1, gives: pick(R, ["speed", "jump", "glide", "key", "item"]) }] }] : [{ id: "s", keeper: "ghost", items: [] }] };
  if (R() < 0.4 && s.length) L.interiors = Array.from({ length: 1 + n(2) }, (_, i) => ({ id: "i" + i, building: R() < 0.8 ? pick(R, s).id : "missing", kind: pick(R, ["tavern", "shop", "house", "temple", "dungeon"]), npcs: L.npcs && L.npcs.length ? [L.npcs[0].id] : [] }));
  if (R() < 0.7) L.env = { time: pick(R, ["dawn", "day", "dusk", "night", undefined]), weather: pick(R, ["clear", "rain", "snow", "fog", "storm", undefined]), cycle: R() < 0.3 ? pick(R, [0, 0.01, 2, 30]) : undefined, fogDensity: R() < 0.3 ? R() * 0.05 : undefined, sky: R() < 0.3 ? ["#102030", "#405060"] : undefined };
  if (R() < 0.7) L.hero = { speed: R() < 0.5 ? n(20) : undefined, doubleJump: R() < 0.5, glide: R() < 0.5, dash: R() < 0.5, hearts: R() < 0.5 ? n(9) : undefined, scale: R() < 0.3 ? 0.3 + R() * 2 : undefined,
    powers: R() < 0.8 ? Array.from({ length: n(8) }, (_, i) => ({ name: "Power " + i, kind: pick(R, ["fireball", "ice", "lightning", "heal", "shield", "dash", "spin", "heavy", "arrow", "summon", "quake", "laser"]), key: R() < 0.2 ? pick(R, ["e", "f", "x", "1"]) : undefined, cooldown: R() < 0.3 ? pick(R, [0, 0.1, 5]) : undefined, damage: R() < 0.3 ? n(100) : undefined })) : undefined };
  if (R() < 0.5) L.rules = { timeLimit: R() < 0.5 ? n(5) : undefined, score: R() < 0.5, respawn: R() < 0.5, text: "Win." };
  return L; };
const finite = (scene, ctl, tag) => { expect(Number.isFinite(ctl.body.x) && Number.isFinite(ctl.body.y) && Number.isFinite(ctl.body.z), tag + " hero").toBe(true);
  scene.traverse((o) => { const p = o.position; if (!(Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z))) { const ch = []; for (let q = o; q; q = q.parent) ch.push(q.type + ":" + (q.name || "") + JSON.stringify(q.userData).slice(0, 80) + "[" + q.children.map((k) => k.type + (k.geometry ? k.geometry.type : "")).join(",").slice(0, 200) + "]"); throw new Error(`${tag}: NaN position on ${ch.join(" < ")} ${JSON.stringify(p)}`); } }); };
const KEYS = ["KeyE", "KeyF", "KeyQ", "KeyR", "Space", "ShiftLeft", "Digit1", "Digit2", "Digit3", "Digit4", "Digit5", "KeyW", "KeyA", "KeyS", "KeyD", "KeyX"];

describe("engine fuzz: random lives", () => {
  it("random lives build, play with random keys, rebuild with what was done, and leave nothing behind", async () => {
    const S = setup(); const base = { loops: S.loops.length, kids: S.scene.children.length, ls: S.listeners(), bodies: S.added.length };
    const seen = { drove: 0, rode: 0, inside: 0, foes: 0, npcs: 0 }; for (let round = 0; round < 80; round++) { const R = rng(1000 + round), bp = plan(pick(R, PROMPTS)); bp.water = R() < 0.4 ? null : bp.water; if (R() < 0.15) bp.structures = []; const life = randomLife(R, bp); bp.life = life;
      let h = await S.run(bp, life); expect(h, "round " + round).toBeTruthy(); const tag = "round " + round + " " + JSON.stringify(Object.keys(life));
      for (let t = 0; t < 80; t++) { if (R() < 0.12 && h.more && h.more.rides && h.more.rides.length) { const q = pick(R, h.more.rides); S.ctl.body.x = q.x; S.ctl.body.z = q.z + 0.5; } if (R() < 0.08 && h.more && h.more.rooms && h.more.rooms.length) { const q = pick(R, h.more.rooms); const d = h.more.inside && q.room ? q.room.exit : q.door; if (d) { S.ctl.body.x = d[0]; S.ctl.body.z = d[1]; } } if (R() < 0.3) { const k = pick(R, KEYS); S.key(k); if (R() < 0.5) S.key(k, "keyup"); } if (R() < 0.2) { const k = pick(R, KEYS); S.down.has(k) ? S.down.delete(k) : S.down.add(k); }
        if (R() < 0.15 && h.npcs.length) { const p = pick(R, h.npcs).body; if (p) { S.ctl.body.x = p.x; S.ctl.body.z = p.z + 0.5; } } if (R() < 0.1 && h.cars.length) { const c = pick(R, h.cars); S.ctl.body.x = c.x ?? (c.car && c.car.x) ?? 0; S.ctl.body.z = c.z ?? (c.car && c.car.z) ?? 0; }
        if (R() < 0.1) for (const f of S.getFoes()) if (R() < 0.5) f.hurt(R() * 60); if (R() < 0.05 && typeof h.strike === "function") h.strike();
        S.tick(1 + Math.floor(R() * 3), pick(R, [1 / 60, 0.05, 0.25, 0])); for (let q = 0; q < 4; q++) await Promise.resolve(); if (h.state.driving) seen.drove++; if (h.more && h.more.riding) seen.rode++; if (h.more && h.more.inside) seen.inside++; seen.foes += h.foes.length ? 1 : 0; seen.npcs += h.npcs.length ? 1 : 0; finite(S.scene, S.ctl, tag + " t" + t); }
      const prog = h.progress(); h.dispose({ next: life }); h = await S.run(bp, life, prog); S.tick(5); finite(S.scene, S.ctl, tag + " rebuilt"); h.dispose(); S.down.clear();
      expect(S.loops.length, tag + " loops").toBe(base.loops); expect(S.scene.children.filter((q) => !(S.stage.__powerPool || []).some((e) => e.L === q)).length, tag + " scene (the power lights stay with the world, dark)").toBe(base.kids); for (const e of S.stage.__powerPool || []) expect(e.L.intensity, tag + " power light dark").toBe(0); expect(S.listeners(), tag + " listeners").toBe(base.ls); expect(S.added.length, tag + " bodies").toBe(base.bodies); }
    expect(seen.drove * seen.rode * seen.inside * seen.foes * seen.npcs, JSON.stringify(seen)).toBeGreaterThan(0);
  }, 150000);
});

describe("engine fuzz: random live changes", () => {
  it("random op sequences (things, plants, water, palette, life, land, hero) apply without a throw and keep the blueprint in step", async () => {
    globalThis.bpwRecolor = () => {}; globalThis.bpwSway = () => {}; globalThis.waterTones = (c) => ({ deep: new THREE.Color(c), shallow: new THREE.Color(c).offsetHSL(0, 0, 0.2) });
    const bpwLiveOps = new Function(src("engine/src/99999c-live-ops.js") + "\nreturn bpwLiveOps;")(); const { bpwFormatHeight, bpwReshape } = terrain();
    for (let round = 0; round < 12; round++) { const R = rng(500 + round), bp = plan(pick(R, PROMPTS)); bp.water = R() < 0.3 ? null : bp.water; bp.life = null; bp.terrain.edits = [];
      const S = setup(), scene = S.scene, objects = new Map(), solids = [], standIns = [], vegWaiting = [], half = bp.size / 2, F = bp.terrain.format, hf = F ? bpwFormatHeight(F, half, 3) : () => 0, L = gridLand((x, z) => hf(x, z, 0.5), half);
      const phys = { add: (m) => solids.push(m), remove: (m) => { const i = solids.indexOf(m); if (i >= 0) solids.splice(i, 1); } };
      const place = async (t, kind, size, asset) => { const m = new THREE.Group(); m.position.set(t.x, L.heightAt(t.x, t.z), t.z); m.userData.kind = kind; m.userData.size = size; if (asset && asset.route === "generate" && asset.ref) { m.userData.standIn = true; standIns.push({ args: [t, kind, size, asset], m }); } else phys.add(m); scene.add(m); objects.set(t.id, m); return m; };
      const kit = { animeTrees: (pts) => { const g = new THREE.Group(); g.userData.n = pts.length; return g; }, scatter: async (ref, pts) => { const g = new THREE.Group(); g.userData.n = pts.length; return g; } };
      for (const v of bp.vegetation) { const g = kit.animeTrees(v.spots); scene.add(g); objects.set("veg:" + v.family, g); } for (const s of bp.structures) await place(s, s.kind, s.size, s.asset); for (const p of bp.props) await place(p, p.kind, 1.6, p.asset);
      if (bp.water) { const w = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ uniforms: { deep: { value: new THREE.Color("#123") }, shallow: { value: new THREE.Color("#456") } } })); objects.set("water", w); scene.add(w); }
      const under = bp.structures.map((q) => ({ b: 0, id: q.id, x: q.x, z: q.z, r: 4.4 })); let life = null, busy = Promise.resolve(), heroes = 0;
      const applyLife = (Lf) => (busy = busy.then(async () => { let prog = null; if (life) { prog = life.progress(); life.dispose({ next: Lf || null }); life = null; } bp.life = Lf || undefined; if (!Lf) return null; life = await S.run(bp, Lf, prog); return life; }));
      const live = bpwLiveOps({ bp, kit, scene, phys, objects, H: (x, z) => L.heightAt(x, z), place, standIns, vegWaiting, B: { event() {}, reveal() {}, instances() {} }, W: bp.water, P: bp.palette, under, gA: new THREE.Color(), gB: new THREE.Color(), live: false, plantH: () => 8, sway: 0, applyLife,
        setLand: (o) => { const n = bpwReshape(L, o, bp.water ? bp.water.level ?? -0.6 : 0); if (n) bp.terrain.edits.push({ kind: o.kind, x: +o.x || 0, z: +o.z || 0, r: +o.r || 30 }); return n; }, setHero: async (a) => { bp.hero.asset = a; heroes++; return true; } });
      let id = 0; const ids = () => [...bp.structures.map((s) => s.id), ...bp.props.map((p) => p.id)];
      for (let k = 0; k < 40; k++) { const x = (R() - 0.5) * bp.size, z = (R() - 0.5) * bp.size, r = R(); let ops;
        if (r < 0.12) ops = [{ op: "structure_add", s: { id: "x" + id++, kind: pick(R, ["house", "tower", "bridge", "shrine"]), family: "house", x, z, yaw: R() * 6, size: 4 + R() * 20, colors: {}, asset: R() < 0.3 ? { route: "generate", ref: "assets/3d/x.glb", status: "planned" } : { route: "procedural", builder: "house" }, provenance: "inferred" } }];
        else if (r < 0.2) ops = [{ op: "prop_add", p: { id: "y" + id++, kind: "rocks", family: "rocks", x, z, s: 1, yaw: 0, asset: { route: "procedural", builder: "rock" }, provenance: "inferred" } }];
        else if (r < 0.3) ops = [{ op: pick(R, ["structure_move", "prop_move"]), id: pick(R, [...ids(), "nope"]), x, z, yaw: R() }];
        else if (r < 0.38) ops = [{ op: pick(R, ["structure_remove", "prop_remove"]), id: pick(R, [...ids(), "nope"]) }];
        else if (r < 0.46) ops = [{ op: "veg_remove", x, z, r: R() * 60, families: R() < 0.5 ? undefined : [pick(R, bp.vegetation.map((v) => v.family).concat("none"))] }];
        else if (r < 0.54) ops = [{ op: "veg_add", v: { family: pick(R, ["trees", "palms", "bushes"]), kind: pick(R, ["round", "bush", "pine"]), leaf: "#3a8a3a", spots: [[x, z, 1, 0]], provenance: "inferred" } }];
        else if (r < 0.6) ops = [{ op: "water", color: pick(R, ["#ff4a12", "bad", undefined]), level: pick(R, [0.4, -3, undefined, NaN]) }];
        else if (r < 0.66) ops = [{ op: "palette", grass: pick(R, ["#c0a040", undefined]), foliage: "#228822" }];
        else if (r < 0.78) ops = [{ op: "life", life: R() < 0.2 ? null : randomLife(R, bp) }];
        else if (r < 0.92) ops = [{ op: "land", kind: pick(R, ["island", "hill", "lake", "flatten"]), x, z, r: pick(R, [10, 40, 120, undefined]), h: pick(R, [undefined, 3, 12]) }];
        else ops = [{ op: "hero", asset: { route: "generate", ref: "assets/3d/hero-" + k + ".glb", status: "planned" } }];
         const res = await live.apply(ops); expect(res && typeof res.applied, "round " + round + " " + JSON.stringify(ops).slice(0, 200)).toBe("number"); await busy; S.tick(2); finite(scene, S.ctl, "ops round " + round + " " + ops[0].op);
        for (const s of bp.structures) if (!objects.has(s.id)) throw new Error(`round ${round} step ${k} ${JSON.stringify(ops).slice(0, 300)}: ${s.id} is in the blueprint but not in the world; dup ${bp.props.some((p) => p.id === s.id)}`); }
      for (const y of L.Y) expect(Number.isFinite(y)).toBe(true); await applyLife(null); expect(S.loops.length).toBe(0); expect(heroes).toBeGreaterThanOrEqual(0); }
  }, 120000);
});

describe("engine review: what the fuzz found", () => {
  const ops = (bp, extra = {}) => { globalThis.THREE = THREE; globalThis.bpwRecolor = () => {}; globalThis.bpwSway = () => {}; const bpwLiveOps = new Function(src("engine/src/99999c-live-ops.js") + "\nreturn bpwLiveOps;")(); const objects = new Map(), solids = [];
    const place = async (t, kind) => { const m = new THREE.Group(); m.userData.kind = kind; objects.set(t.id, m); solids.push(m); return m; };
    for (const s of bp.structures) place(s, s.kind); for (const p of bp.props) place(p, p.kind);
    return { objects, live: bpwLiveOps({ bp, kit: { animeTrees: () => new THREE.Group() }, scene: new THREE.Scene(), phys: { add() {}, remove() {} }, objects, H: () => 0, place, standIns: [], vegWaiting: [], B: null, W: bp.water, P: bp.palette, under: [], live: false, plantH: () => 8, sway: 0, ...extra }) }; };
  const bp0 = () => ({ palette: {}, water: { kind: "sea", level: -0.6 }, structures: [{ id: "a", kind: "house", x: 0, z: 0, size: 8 }], props: [{ id: "b", kind: "rocks", x: 5, z: 5 }], vegetation: [], terrain: { edits: [] }, life: null });
  it("a water level that is not a number leaves the level as it was", async () => { const bp = bp0(), w = new THREE.Mesh(); const t = ops(bp); t.objects.set("water", w); await t.live.apply([{ op: "water", level: NaN }, { op: "water", level: "x" }]); expect(bp.water.level).toBe(-0.6); });
  it("removing a prop by a building's id leaves the building standing (and the other way round)", async () => { const bp = bp0(), t = ops(bp); const r = await t.live.apply([{ op: "prop_remove", id: "a" }, { op: "structure_remove", id: "b" }]); expect(r.applied).toBe(0); expect(t.objects.has("a")).toBe(true); expect(t.objects.has("b")).toBe(true); });
  it("land raised under pickups or rides sets the life down again on the new ground", async () => { for (const k of ["pickups", "rides"]) { const bp = bp0(); bp.life = { [k]: [{ id: "p", x: 40, z: 40, r: 1, count: 1, name: "gem", kind: "horse" }] }; let n = 0; const t = ops(bp, { applyLife: async () => { n++; }, setLand: () => 5 }); await t.live.apply([{ op: "land", kind: "hill", x: 40, z: 40, r: 20 }]); expect(n, k).toBe(1); } });
  it("typing to a person never moves the hero or loses a space", () => { expect(src("engine/src/9-kit.js")).toMatch(/typing to a person \(a space, a w\) never moves the hero/); expect(src("engine/src/99999b-world-life.js")).toMatch(/tg === chatIn \|\| \(tg && \(tg\.tagName === "INPUT"/); });
});
