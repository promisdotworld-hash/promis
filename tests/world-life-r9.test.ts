// @ts-nocheck: the kit, the hero and the world are stand-ins built by hand here
/* Round nine: the hero's powers from a life (keys, a bar with cooldowns, real hits, heal and shield on the hearts, a dash, a friend that fights),
   the first play's foes fought as kit.foes' are (bars, numbers, a seen death, coins, never bitten from nowhere), land that carries what grows
   and lives on it and holds water in its lakes, the far land at half resolution and far figures holding still. In node, on three.js. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import * as THREE from "three";

const src = (f: string) => fs.readFileSync(f, "utf8");
const fn = (file: string, name: string) => { const s = src(file), i = s.indexOf(`function ${name}(`); let d = 0; const j = s.indexOf("{", i); for (let k = j; k < s.length; k++) { if (s[k] === "{") d++; else if (s[k] === "}") { d--; if (d === 0) return s.slice(i, k + 1); } } return ""; };
globalThis.THREE = THREE;
const powersMod = () => new Function("THREE", `${src("engine/src/99999d-hero-powers.js")}; return { pkHeroPowers, pkhpSlots };`)(THREE);
const foe = (x, z, hp = 999) => { const t = { x, y: 0, z, r: 0.5, h: 1.6, alive: true, hp, hits: [], group: {}, hurt(a, fx, fz, heavy) { t.hits.push({ a, fx, fz, heavy }); t.hp -= a; if (t.hp <= 0) t.alive = false; } }; return t; };
const rig = (list, extra = {}) => { const { pkHeroPowers } = powersMod(); const scene = new THREE.Scene(), body = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 }, acts = [], heals = [], guards = [];
  const hero = { group: new THREE.Group(), act: (n) => { acts.push(n); return n === "cast" || n === "heavy" || n === "roll"; } };
  const p = pkHeroPowers({}, { scene, ctl: { body }, H: () => 0, hero: () => hero, targets: () => list, heal: (n) => heals.push(n), guard: (s) => guards.push(s), playing: () => true, driving: () => false, powers: extra.powers, stage: extra.stage });
  const run = (s) => { for (let i = 0; i < Math.round(s * 60); i++) p.update(1 / 60); }; return { p, scene, body, acts, heals, guards, run, hero }; };

describe("round nine: the hero's powers", () => {
  it("slots take keys 1-4 then Q and R, a named key of their own, the kind's cooldown and damage; an unknown kind is left out", () => {
    const { pkhpSlots } = powersMod(); const s = pkhpSlots([{ name: "Fire", kind: "fireball" }, { name: "Frost", kind: "ice" }, { name: "Bolt", kind: "lightning" }, { name: "Mend", kind: "heal" }, { name: "Wall", kind: "shield" }, { name: "Go", kind: "dash" }, { name: "x", kind: "laser" }, { name: "Spin", kind: "spin", key: "e", cooldown: 1.5, damage: 50 }]);
    expect(s.map((q) => q.key)).toEqual(["Digit1", "Digit2", "Digit3", "Digit4", "KeyQ", "KeyR", "KeyE"]); expect(s.find((q) => q.kind === "spin").cooldown).toBe(1.5); expect(s.find((q) => q.kind === "spin").damage).toBe(50);
    expect(s.find((q) => q.kind === "fireball").damage).toBe(44); expect(s.some((q) => q.kind === "laser")).toBe(false);
  });
  it("a fireball flies to the foe in front, bursts on it and on what stands near; it cools down, plays the cast clip and leaves nothing behind", () => {
    const a = foe(0.6, 10), b = foe(2, 11), far = foe(30, -30); const r = rig([a, b, far], { powers: [{ name: "Fire", kind: "fireball" }] }); const kids = r.scene.children.length;
    expect(r.p.cast(0)).toBe(true); expect(r.acts[0]).toBe("cast_fireball"); expect(r.acts).toContain("cast"); expect(r.p.cast(0)).toBe(false); /* cooling down */
    r.run(1.2); expect(a.hits.length).toBe(1); expect(a.hits[0].a).toBe(44); expect(b.hits.length).toBe(1); expect(far.hits.length).toBe(0); expect(r.p.lights).toBeGreaterThanOrEqual(0);
    r.run(2.5); expect(r.p.slots[0].cd).toBe(0); expect(r.p.cast(0)).toBe(true); r.run(3); expect(r.p.busy).toBe(0); expect(r.scene.children.length).toBe(kids); /* the pooled lights stay, dark */
    r.p.dispose(); expect(r.scene.children.length).toBe(0);
  });
  it("ice and arrows hit one foe; lightning strikes the foe in front from the sky; spin, heavy and quake strike round the hero, heavy ones with weight", () => {
    const front = foe(0, 6), side = foe(2.5, 0), back = foe(0, -3), far = foe(0, 7.5);
    const r = rig([front, side, back, far], { powers: [{ name: "a", kind: "ice" }, { name: "b", kind: "arrow" }, { name: "c", kind: "lightning" }, { name: "d", kind: "spin" }, { name: "e", kind: "heavy" }, { name: "f", kind: "quake" }] });
    r.p.cast("ice"); r.run(0.6); expect(front.hits.length).toBe(1); expect(front.hits[0].a).toBe(33);
    r.p.cast("arrow"); r.run(0.4); expect(front.hits.length).toBe(2); expect(front.hits[1].a).toBe(22);
    r.p.cast("lightning"); r.run(0.1); expect(front.hits.length).toBe(3); expect(front.hits[2].heavy).toBe(true); expect(side.hits.length).toBe(0);
    r.p.cast("spin"); r.run(0.1); expect(side.hits.length).toBe(1); expect(back.hits.length).toBe(1); expect(far.hits.length).toBe(0);
    r.body.x = 0; r.body.z = 3; r.p.cast("heavy"); r.run(0.1); expect(front.hits.at(-1).heavy).toBe(true); expect(back.hits.length).toBe(1); /* only in front */
    r.body.z = 0; const n0 = far.hits.length; r.p.cast("quake"); r.run(1); expect(far.hits.length).toBe(n0 + 1); expect(back.hits.length).toBe(2); r.p.dispose();
  });
  it("heal mends the shared hearts; shield and dash hold blows off for their time; dash throws the hero forward", () => {
    const r = rig([], { powers: [{ name: "h", kind: "heal" }, { name: "s", kind: "shield", damage: 2 }, { name: "d", kind: "dash" }] });
    r.p.cast("heal"); expect(r.heals).toEqual([2]);
    r.p.cast("shield"); r.run(0.5); expect(r.p.guard).toBe(true); expect(r.guards.length).toBeGreaterThan(0); r.run(2); expect(r.p.guard).toBe(false);
    r.p.cast("dash"); r.run(0.05); expect(Math.hypot(r.body.vx, r.body.vz)).toBeGreaterThan(15); expect(r.p.guard).toBe(true); expect(r.acts).toContain("roll"); r.run(0.5); expect(r.p.guard).toBe(false); r.p.dispose();
  });
  it("a summoned friend runs to the nearest foe and strikes it again and again, then fades away", () => {
    const f = foe(8, 0); const r = rig([f], { powers: [{ name: "Spirit", kind: "summon" }] }); r.p.cast(0); r.run(4); expect(f.hits.length).toBeGreaterThanOrEqual(2); r.run(10); expect(r.p.busy).toBe(0); r.p.dispose();
  });
  it("the life layer makes the powers with the hero, strikes both kinds of foe with them, and a guard holds the blow off", () => {
    const w = src("engine/src/99999b-world-life.js"); expect(w).toMatch(/pkHeroPowers\(kit, \{ stage, scene, camera, ctl, H, hero: \(\) => api\.hero/); expect(w).toMatch(/api\.play && api\.play\.targets \? api\.play\.targets\(\)/);
    expect(w).toMatch(/\(powers && powers\.guard\)\) return;/); expect(w).toMatch(/off\.push\(\(\) => powers\.dispose\(\)\)/);
    const p = src("engine/src/99999d-hero-powers.js"); expect(p).toMatch(/conic-gradient/); expect(p).toMatch(/pointer: coarse/); expect(p).not.toMatch(/\u2014/);
  });
});

describe("round nine: the first play fights like kit.foes", () => {
  it("a foe hit shows its bar and the damage, dies tipping over and sinking, drops coins, and is gone; the pools stay small", () => {
    const can = () => ({ width: 0, height: 0, getContext: () => null }); globalThis.document = { createElement: can };
    const fx = new Function("THREE", `${src("engine/src/99990c-fight-fx.js")}; return pkFightFx;`)(THREE)(new THREE.Scene(), () => 0);
    const g = new THREE.Group(), f = { x: 1, z: 2, h: 1 }; fx.hit(f, 2, 3, 22, 1); expect(fx.counts.bars).toBe(1); fx.hit(f, 1, 3, 22, 1); expect(fx.counts.bars).toBe(1); expect(fx.counts.nums).toBeGreaterThanOrEqual(1);
    let done = 0; fx.die(f, g, 1, 50, () => done++); expect(fx.counts.bars).toBe(0); expect(fx.counts.coins).toBeLessThanOrEqual(40);
    for (let i = 0; i < 30; i++) fx.update(1 / 60); expect(g.rotation.z).toBeGreaterThan(1); expect(g.visible).toBe(true);
    for (let i = 0; i < 160; i++) fx.update(1 / 60); expect(g.visible).toBe(false); expect(done).toBe(1); fx.dispose(); delete globalThis.document;
  });
  it("a foe bites only when it can be seen: an empty or hidden model never does", () => {
    const seen = new Function("THREE", `${fn("engine/src/99991-first-play.js", "pkfpSeen")}; return pkfpSeen;`)(THREE);
    const body = new THREE.Group(); body.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1))); expect(seen({ g: new THREE.Group(), shape: body })).toBe(true);
    expect(seen({ g: new THREE.Group(), shape: new THREE.Group() })).toBe(false); const hid = new THREE.Group(); hid.visible = false; expect(seen({ g: hid, shape: body })).toBe(false);
  });
  it("its foes are targets for anyone's blows, in kit.foes units; the hearts can be guarded; the hearts surface stays", () => {
    const s = src("engine/src/99991-first-play.js"); expect(s).toMatch(/health: \{ get hearts\(\)/); expect(s).toMatch(/targets: \(\) => foes\.filter/); expect(s).toMatch(/Math\.round\(amount \/ 22\)/); expect(s).toMatch(/guard: \(s = 0\.5\) => \{ hurtT = Math\.max\(hurtT, s\); \}/);
    expect(s).toMatch(/ffx\.die\(f, f\.g, hF, 4\)/); expect(s).toMatch(/pkfpSeen\(f\)\) \{ f\.cd = 1\.3; hurt\(f\); \}/); expect(s).toMatch(/pkwlEdgeHit\(stage\.camera/);
  });
});

describe("round nine: land that carries its life and holds its lakes", () => {
  it("a lake's water stands under the lowest point of its rim, and nothing grows under it", () => {
    const m = new Function(`${fn("engine/src/99999-blueprint-world.js", "bpwLakeLevel")}; ${fn("engine/src/99999-blueprint-world.js", "bpwInLake")}; return { bpwLakeLevel, bpwInLake };`)();
    const L = { heightAt: (x, z) => (x > 5 ? 2 : 1) }; expect(m.bpwLakeLevel(L, { x: 0, z: 0, r: 10 })).toBeCloseTo(0.7, 5);
    const bp = { terrain: { edits: [{ kind: "lake", x: 0, z: 0, r: 10, level: 0.7 }] } }; expect(m.bpwInLake(bp, 2, 2, -1)).toBe(true); expect(m.bpwInLake(bp, 2, 2, 3)).toBe(false); expect(m.bpwInLake(bp, 40, 0, -1)).toBe(false);
    const w = src("engine/src/99999-blueprint-world.js"); expect(w).toMatch(/const lakeWater = \(e\) =>/); expect(w).toMatch(/for \(const e of \(bp\.terrain && bp\.terrain\.edits\) \|\| \[\]\) lakeWater\(e\);/); expect(w).toMatch(/lakeWater\(e\); if \(grassRef && grassRef\.refresh\) grassRef\.refresh\(\);/); expect(w).toMatch(/!bpwInLake\(bp, x, z, y\)/);
  });
  it("a reshape plants again what grows there (gone where it is now wet) and sets the life there down again", async () => {
    globalThis.bpwRecolor = () => {}; globalThis.bpwSway = () => {}; globalThis.bpwInLake = () => false;
    const bpwLiveOps = new Function(src("engine/src/99999c-live-ops.js") + "\nreturn bpwLiveOps;")(); const objects = new Map(), built = []; let lifeSet = 0;
    const bp = { palette: {}, structures: [], props: [], water: { kind: "sea", level: -0.6 }, vegetation: [{ family: "trees", kind: "round", spots: [[0, 0, 1, 0], [6, 0, 1, 0], [80, 80, 1, 0]] }, { family: "far", kind: "round", spots: [[90, 90, 1, 0]] }], life: { npcs: [{ id: "n", name: "Ann", role: "x", x: 3, z: 3, lines: [] }] }, terrain: {} };
    const kit = { animeTrees: (pts) => { built.push(pts.length); return new THREE.Group(); } };
    const live = bpwLiveOps({ bp, kit, scene: new THREE.Scene(), phys: { add() {}, remove() {} }, objects, H: (x) => (x < 3 ? -2 : 0), place: async () => {}, standIns: [], vegWaiting: [], B: { event() {}, instances() {} }, W: bp.water, P: bp.palette, under: [], live: true, plantH: () => 8, sway: 0, setLand: () => 9, applyLife: async () => { lifeSet++; } });
    const r = await live.apply([{ op: "land", kind: "lake", x: 0, z: 0, r: 12 }]); expect(r.ok).toBe(true);
    expect(bp.vegetation[0].spots.length).toBe(2); expect(built).toEqual([2]); expect(lifeSet).toBe(1); /* the far family is left as it was */
  });
  it("the far land is drawn at half resolution in chunks that share the land's vertices; a reshape shows in them; the rim keeps no crack", () => {
    const k = src("engine/src/9-kit.js"); const ground = new Function("THREE", "noiseOf", `const C = (v, d) => new THREE.Color(v || d), PK_TIME = { value: 0 }, PK_LANDS = []; ${(() => { const t = src("engine/src/9-kit.js"), i = t.indexOf("function ground("), e = "PK_LANDS.push(hMesh); return mesh; }"; return t.slice(i, t.indexOf(e, i) + e.length); })()}; return ground;`)(THREE, () => (x, z) => 0.5 + 0.25 * Math.sin(x * 1.7) * Math.cos(z * 1.3)); /* a plain rolling noise stands in for the kit's */
    const land = ground({ size: 200, segments: 160, relief: 4 }); const lod = land.lod({ far: 60 }); expect(lod.chunks.length).toBe(64); expect(land.geometry.drawRange.count).toBe(0);
    expect(lod.chunks[0].geometry.attributes.position).toBe(land.geometry.attributes.position);
    const cam = new THREE.PerspectiveCamera(); cam.position.set(-90, 10, -90); cam.updateMatrixWorld(); lod.update(cam, 1); expect(lod.coarse).toBeGreaterThan(30); expect(lod.coarse).toBeLessThan(64);
    const near = lod.chunks[0], farC = lod.chunks[63]; expect(near.geometry.index.count).toBe(20 * 20 * 6); expect(farC.geometry.index.count).toBeLessThan(20 * 20 * 6 * 0.6);
    /* every edge a coarse chunk draws on its rim is a whole cell long: its rim matches the whole chunk next to it */
    const n1 = 161, I = farC.geometry.index.array, L = farC.userData.lod, rimV = (v) => { const i = v % n1, kk = Math.floor(v / n1); return i === L.i0 || i === L.i1 || kk === L.k0 || kk === L.k1; };
    for (let t = 0; t < I.length; t += 3) for (let e = 0; e < 3; e++) { const a = I[t + e], b = I[t + (e + 1) % 3]; if (rimV(a) && rimV(b)) { const di = Math.abs((a % n1) - (b % n1)), dk = Math.abs(Math.floor(a / n1) - Math.floor(b / n1)); if ((di === 0 && (a % n1 === L.i0 || a % n1 === L.i1)) || (dk === 0 && (Math.floor(a / n1) === L.k0 || Math.floor(a / n1) === L.k1))) { if (di + dk !== 1) throw new Error(JSON.stringify({ t, a: [a % n1, Math.floor(a / n1)], b: [b % n1, Math.floor(b / n1)], L: { i0: L.i0, i1: L.i1, k0: L.k0, k1: L.k1, c: L.coarse }, tri: [I[t], I[t + 1], I[t + 2]].map((v) => [v % n1, Math.floor(v / n1)]) })); } } }
    land.reshape(80, 80, 10, (y) => y + 20); expect(farC.geometry.boundingBox.max.y).toBeGreaterThan(15); const ray = new THREE.Raycaster(new THREE.Vector3(0.31, 100, 0.47), new THREE.Vector3(0, -1, 0)); expect(ray.intersectObject(land, false).length).toBe(1);
    lod.dispose(); expect(land.geometry.drawRange.count).toBe(Infinity); void k;
  });
  it("far figures hold still: people and idle foes past 130 m are not animated", () => {
    const w = src("engine/src/99999b-world-life.js"), f = src("engine/src/997-foes.js"); expect(w).toMatch(/const PKWL_ANIM_FAR = 130;/); expect(w).toMatch(/if \(near == null \|\| near < PKWL_ANIM_FAR\) p\.ch\.animate/); expect(w).toMatch(/animFar: PKWL_ANIM_FAR/); expect(f).toMatch(/if \(!\(opt\.animFar && d > opt\.animFar\)\) ch\.animate\(da/);
    expect(src("engine/src/99999-blueprint-world.js")).toMatch(/landLod = land\.lod\(/);
  });
});
