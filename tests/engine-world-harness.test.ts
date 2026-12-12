// @ts-nocheck: the page is a stand-in (tests/harness/engine-env.mjs); the engine is the real bundle
/* The whole world, built and played for real: engine/promis-game.js runs here in node on three.js from node_modules, with a page and a
   renderer that draw nothing. kit.blueprintWorld builds every format from blueprintFrom end to end (land and its chunks, grass, water and
   lakes, the cloud sea, the skyline, buildings and stand-ins, the first play, the hero, the life, the live ops listener), then the loop runs
   for simulated minutes with the hero walking, fighting, driving every car and riding every mount, while live changes arrive. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { lockFrom } from "@/lib/visual/style-lock";
import { blueprintFrom } from "@/lib/visual/blueprint";
import { VisualAnalysis } from "@/lib/visual/schema";
import { buildKit } from "@/lib/visual/kit";
import { skylineFor, applyMotion } from "@/lib/visual/library";
import { playByRules, playForBlueprint } from "@/lib/creation/firstplay";
import { loadEngine, advance, now, FakeRenderer } from "./harness/engine-env.mjs";
import { sceneCost } from "./harness/scene-cost.mjs";

const plan = (prompt, env = {}, o = {}) => { const a = JSON.parse(fs.readFileSync("tests/fixtures/visual-anime.json", "utf8")); Object.assign(a.environment, env); const v = VisualAnalysis.parse(a), lock = lockFrom(v, { prompt });
  const bp = blueprintFrom(v, lock, { prompt, tier: "standard", gameplay: true, ...(o.sizeM ? { sizeM: o.sizeM } : {}) });
  if (o.kit) { buildKit(bp, "tripoV31", { lock, words: prompt, env: { PROMIS_KIT: "library" } }); bp.skyline = skylineFor(lock, prompt); applyMotion(bp, lock, prompt); delete bp.terrain.format; /* a world of the library: its own mountains round it, no planned form */ }
  if (o.play) bp.play = playForBlueprint(playByRules(prompt), "tripoV31"); return bp; };
const quiet = () => { const w = console.warn, e = console.error, keep = []; const f = (...a) => { const s = a.map(String).join(" "); if (!/texture|flatShading|roughness|is not a property|could not load|offline|no images/.test(s)) keep.push(s.slice(0, 300)); }; console.warn = f; console.error = f; return { keep, done() { console.warn = w; console.error = e; } }; };
const flush = () => new Promise((r) => setTimeout(r, 0));
const tick = async (n, each, dt = 50) => { const R = FakeRenderer.last; for (let i = 0; i < n; i++) { advance(dt); R.loopFn(now()); if (each) each(i); if (i % 20 === 19) await flush(); } };
const key = (type, code) => globalThis.dispatchEvent({ type, code, key: code, target: document.body, preventDefault() {}, stopPropagation() {} });
const press = async (code) => { key("keydown", code); await tick(2); key("keyup", code); await tick(1); };
const forget = () => { for (const k in globalThis.__pkListeners) globalThis.__pkListeners[k].length = 0; }; /* one world per page: the last one's listeners go with it */
const count = (w) => { let n = 0; const geo = new Set(), mat = new Set(); w.scene.traverse((q) => { n++; if (q.geometry) geo.add((q.userData && q.userData.fullGeo) || q.geometry); /* a far copy in place of its model is the same thing */ if (q.material) [].concat(q.material).forEach((m) => mat.add(m)); }); return { objects: n, geometries: geo.size, materials: mat.size, listeners: Object.values(globalThis.__pkListeners).reduce((a, l) => a + l.length, 0), page: document.body.children.length }; };
const finite = (w) => { const bad = []; w.scene.traverse((q) => { if (![q.position.x, q.position.y, q.position.z, q.scale.x, q.quaternion.w].every(Number.isFinite)) bad.push(q.name || q.type); else if (q.isInstancedMesh) { const a = q.instanceMatrix.array; for (let i = 0; i < q.count * 16; i++) if (!Number.isFinite(a[i])) { bad.push("instances of " + (q.name || q.parent?.name || "?")); break; } } }); return bad; };

const WORLDS = [["a quiet village in a green valley", { terrain: "valley", water: "lake" }], ["a pirate harbour with ships", { terrain: "coast", water: "sea" }], ["a tropical archipelago", { terrain: "island", water: "sea" }], ["floating sky islands", { terrain: "hills", water: "none" }], ["a wild west desert canyon", { terrain: "canyon", water: "river" }], ["climb to the summit of the mountain", { terrain: "mountains", water: "none" }], ["a neon cyber city", { terrain: "urban", water: "none" }], ["a farm by a river", { terrain: "hills", water: "river" }], ["a pond garden", { terrain: "flat", water: "pond" }], ["a candy valley from the library", { terrain: "valley", water: "lake" }, { kit: true }], ["a dark dungeon interior", { terrain: "interior", water: "none" }]];

describe("the whole world, built for real", () => {
  it("every format builds end to end: finite, on the ground, nothing inside a building, and flat over time", async () => { const E = await loadEngine(), Q = quiet(), M = new E.THREE.Matrix4(), V = new E.THREE.Vector3(), kinds = new Set();
    try { for (const [p, env, o0] of WORLDS) { const E = await loadEngine(); const bp = plan(p, env, { play: !/interior/.test(p), ...(o0 || {}) }), indoor = bp.mode === "interior"; kinds.add(indoor ? "interior" : (bp.terrain.format ? bp.terrain.format.kind : "library") + "/" + (bp.water ? bp.water.kind : "dry"));
        const w = await E.kit.blueprintWorld(bp, {}); await tick(60); const H = (x, z) => w.land.heightAt(x, z), b = w.ctl.body, at = `${p}`;
        expect(finite(w), at).toEqual([]); const v = w.validate(); expect(v.problems, at).toEqual([]); expect(Number.isFinite(b.x + b.y + b.z), at).toBe(true);
        if (!indoor) { expect(b.y, at + " hero on the land").toBeGreaterThan(H(b.x, b.z) - 0.1); expect(b.y, at + " hero not floating").toBeLessThan(H(b.x, b.z) + 0.6);
          if (bp.terrain.format && bp.terrain.format.kind === "sky") expect(w.objects.has("cloud sea"), at).toBe(true);
          if (bp.water) expect(w.objects.has("water"), at).toBe(true); if (o0 && o0.kit) expect(w.objects.has("skyline"), at).toBe(true);
          if (bp.effects.grass) { let blades = 0; w.scene.traverse((q) => { if (q.isInstancedMesh && q.material && q.material.type === "MeshLambertMaterial" && q.count > 1000) blades += q.count; }); expect(blades, at + " grass").toBeGreaterThan(1000); }
          /* nothing stands inside a building: no plant (read from the drawn instances themselves) and no prop */
          const foot = bp.structures.filter((s) => s.kind !== "bridge" && !s.span).map((s) => ({ x: s.x, z: s.z, r: (s.size || 6) * 0.4, id: s.id })), inside = [];
          for (const [id, g] of w.objects) { if (!String(id).startsWith("veg:")) continue; g.updateMatrixWorld(true); let n = 0; g.traverse((q) => { if (!q.isInstancedMesh) return; n += q.count; for (let i = 0; i < q.count; i++) { q.getMatrixAt(i, M); V.setFromMatrixPosition(M).applyMatrix4(q.matrixWorld); for (const f of foot) if (Math.hypot(V.x - f.x, V.z - f.z) < f.r) inside.push(id + " in " + f.id); } });
            const fam = bp.vegetation.find((q) => "veg:" + q.family === id); if (fam && !(fam.model && fam.model.ref)) expect(n, at + " " + id + " every planned plant drawn once").toBe(fam.spots.length * (n / fam.spots.length | 0 || 1)); }
          for (const t of bp.props) for (const f of foot) if (t.y == null && Math.hypot(t.x - f.x, t.z - f.z) < f.r) inside.push(t.id + " in " + f.id); expect(inside, at).toEqual([]); }
        const c1 = count(w); await tick(300); const c2 = count(w); expect(c2, at + " nothing grows while it runs").toEqual(c1); expect(finite(w), at).toEqual([]); forget(); }
      expect(kinds.size).toBeGreaterThanOrEqual(10); expect(Q.keep, "nothing went wrong on the way").toEqual([]); } finally { Q.done(); } }, 160000);

  it("a long session: walking, fighting, every car and every mount, the first play, a day passing, live changes; the car on the land, the hero in the seat, nothing piling up", async () => { const E = await loadEngine(), Q = quiet();
    try { const bp = plan("a quiet village in a green valley", { terrain: "valley", water: "lake" }, { play: true }), s0 = { ...bp.spawn }, at = (dx, dz) => ({ x: s0.x + dx, z: s0.z + dz });
      bp.life = { npcs: [{ id: "n1", name: "Old Salt", role: "harbour master", ...at(4, 0), lines: ["Ahoy.", "Mind the crabs."], wander: 4 }],
        foes: [{ id: "f1", name: "crab", kind: "melee", count: 3, ...at(25, 25), r: 4, hp: 40 }, { id: "f2", name: "archer", kind: "ranged", count: 2, ...at(-30, 20), r: 4, hp: 30 }, { id: "f3", name: "gnash", kind: "boss", count: 1, ...at(40, -30), r: 2, hp: 200 }],
        quests: [{ id: "q1", title: "Clues", giver: "Old Salt", steps: [{ kind: "talk", target: "Old Salt" }, { kind: "collect", target: "clue", count: 2 }, { kind: "defeat", target: "crab", count: 3 }] }],
        vehicles: ["car", "jeep", "truck", "kart", "bike", "sport"].map((k, i) => ({ id: "v" + i, kind: k, ...at(-12 + i * 5, 10), yaw: 0 })), rides: ["horse", "glider", "dragon", "hoverboard", "plane"].map((k, i) => ({ id: "r" + i, kind: k, ...at(-12 + i * 6, -10), yaw: 0 })),
        pickups: [{ id: "p1", name: "clue", count: 2, ...at(2, 6), r: 2 }], env: { cycle: 1, time: "day", weather: "rain" }, hazards: [{ id: "h1", kind: "lava", ...at(60, 60), r: 5 }], rules: { score: true, respawn: true },
        hero: { speed: 9, doubleJump: true, glide: true, dash: true, hearts: 5, powers: [{ name: "Fire", kind: "fireball", key: "Digit1" }, { name: "Shield", kind: "shield", key: "Digit2" }, { name: "Quake", kind: "quake", key: "Digit3" }] } };
      const w = await E.kit.blueprintWorld(bp, {}), b = w.ctl.body, H = (x, z) => w.land.heightAt(x, z), L = () => w.life; expect(L().cars.length).toBe(6); expect(L().more.rides.length).toBe(5); expect(w.play).toBeTruthy();
      const day0 = w.stage.sun.intensity; await tick(60); const base = count(w);
      /* walking, jumping and fighting */ key("keydown", "KeyW"); let low = 0, went = 0; await tick(200, (i) => { low = Math.min(low, b.y - H(b.x, b.z)); went = Math.max(went, Math.hypot(b.x - s0.x, b.z - s0.z)); if (i % 40 === 0) key("keydown", "Space"); if (i % 40 === 3) key("keyup", "Space"); }); key("keyup", "KeyW"); expect(low).toBeGreaterThan(-0.1); expect(went, "walked away from the spawn").toBeGreaterThan(20);
      for (let i = 0; i < 8; i++) { await press("KeyF"); globalThis.dispatchEvent({ type: "mousedown", button: 0, target: { tagName: "CANVAS" }, preventDefault() {} }); await tick(3); globalThis.dispatchEvent({ type: "mouseup", button: 0, target: {}, preventDefault() {} }); } for (const k of ["Digit1", "Digit2", "Digit3"]) await press(k); await tick(40);
      /* every car, twice: on the land, never up a wall, the hero in the seat; in and out again leaves nothing behind */
      const bad = [], drive = async (k) => { const p = k.veh.group.position; w.ctl.place(p.x + 1.5, H(p.x + 1.5, p.z) + 0.5, p.z, 0); await tick(3); await press("KeyE"); const d = L().state.driving; if (!d) { bad.push("could not get into the " + k.v.kind); return; }
        let px = d.car.x, pz = d.car.z, py = d.car.y; key("keydown", "KeyW"); await tick(120, (i) => { const c = d.car; if (i === 40) key("keydown", "KeyD"); if (i === 70) key("keyup", "KeyD"); const g = H(c.x, c.z), hd = Math.hypot(c.x - px, c.z - pz), hp = w.hero.group.position;
          if (![c.x, c.y, c.z].every(Number.isFinite)) bad.push("NaN"); if (c.y < g - 0.6) bad.push(k.v.kind + " under the land"); if (c.grounded && hd > 0.05 && Math.atan2(c.y - py, hd) > (33 * Math.PI) / 180) bad.push(k.v.kind + " climbed a wall"); if (Math.hypot(hp.x - c.x, hp.z - c.z) > 3) bad.push(k.v.kind + ": the hero left the seat"); px = c.x; pz = c.z; py = c.y; });
        key("keyup", "KeyW"); key("keyup", "KeyD"); await tick(20); await press("KeyE"); if (L().state.driving) bad.push("could not get out of the " + k.v.kind); };
      for (let r = 0; r < 2; r++) for (const k of L().cars) await drive(k); /* W9: counted from one place with the world at rest, after one more round of every car. The count is not one number: a foe of 34 objects that fell comes back on its own clock, and what is near is a full model where what is far is a far copy (measured 1473, 1475, 1441, 1507 with nothing growing). Piling up is growth with the rounds: seven objects left behind per drive would pass 40 here */ const restAt = async () => { w.ctl.place(s0.x, H(s0.x, s0.z) + 0.5, s0.z, 0); await tick(90); return count(w); }; const afterCars = await restAt(); for (let rr = 0; rr < 1; rr++) { for (const k of L().cars) await drive(k); const c = await restAt(); expect(Math.abs(c.objects - afterCars.objects), "getting in and out piles nothing up (round " + rr + ")").toBeLessThanOrEqual(40); expect(Math.abs(c.geometries - afterCars.geometries)).toBeLessThanOrEqual(3); expect(Math.abs(c.materials - afterCars.materials)).toBeLessThanOrEqual(3); expect(c.listeners).toBe(afterCars.listeners); }
      /* every mount: the hero rides it, it stays over the land */
      const more = L().more; for (const k of more.rides) { const g = k.v.group.position; w.ctl.place(g.x + 1.2, H(g.x + 1.2, g.z) + 0.5, g.z, 0); await tick(3); await press("KeyE"); if (!more.riding) { bad.push("could not mount the " + k.r.kind); continue; } key("keydown", "KeyW"); if (!more.riding.car) key("keydown", "Space");
        await tick(160, (i) => { if (i === 30) key("keyup", "Space"); if (!more.riding) return; const gp = k.v.group.position, hp = w.hero.group.position; if (![gp.x, gp.y, gp.z].every(Number.isFinite)) bad.push("NaN"); if (gp.y < H(gp.x, gp.z) - 0.2) bad.push(k.r.kind + " under the land"); if (Math.hypot(hp.x - gp.x, hp.z - gp.z) > 3) bad.push(k.r.kind + ": the hero fell off"); });
        key("keyup", "KeyW"); key("keyup", "Space"); await tick(10); if (more.riding) await press("KeyE"); await tick(40); expect(more.riding, k.r.kind).toBeFalsy(); expect(b.y, k.r.kind + " the hero back on the land").toBeGreaterThan(H(b.x, b.z) - 0.1); }
      expect([...new Set(bad)]).toEqual([]);
      /* the first play to its end */ for (let i = 0; i < 80 && w.play.debugStep() !== "done"; i++) await tick(12); expect(w.play.state().finished || w.play.state().open).toBe(true); const played = count(w); /* the end of the first play puts up its own panel */
      /* a day: one minute per day, so the light changed */ await tick(600); expect(Math.abs(w.stage.sun.intensity - day0)).toBeGreaterThan(0.01);
      /* live changes, and the same again: the second round must leave the world as the first one did */
      const ops = (n) => [{ op: "structure_add", s: { id: "h-live-" + n, kind: "house", family: "house", x: s0.x + 30, z: s0.z - 20, yaw: 0, size: 7, colors: {}, asset: { route: "procedural", builder: "house" }, provenance: "observed" } }, { op: "prop_add", p: { id: "r-live-" + n, kind: "rocks", family: "rocks", x: s0.x + 10, z: s0.z - 14, s: 1, yaw: 0, asset: { route: "procedural", builder: "rock" }, provenance: "expansion" } },
        { op: "veg_add", v: { family: "live-trees", kind: "round", leaf: "#3a8a3a", spots: [[s0.x - 30, s0.z - 30, 1, 0], [s0.x - 34, s0.z - 30, 1, 0]], provenance: "inferred" } }, { op: "land", kind: "hill", x: s0.x + 60, z: s0.z + 60, r: 12, h: 4 }, { op: "palette", grass: "#66bb44" }, { op: "water", level: -0.5 }];
      const undo = (n) => [{ op: "structure_remove", id: "h-live-" + n }, { op: "prop_remove", id: "r-live-" + n }, { op: "veg_remove", x: s0.x - 32, z: s0.z - 30, r: 6, families: ["live-trees"] }];
      { const fs0 = (w.life && w.life.foes) || []; for (const f of fs0) { f.aggro = 0; f.state = "idle"; if (f.home) { f.x = f.home[0]; f.z = f.home[1]; } } let best = null, bd = -1; for (let i = -4; i <= 4; i++) for (let k = -4; k <= 4; k++) { const x = s0.x + i * bp.size * 0.09, z = s0.z + k * bp.size * 0.09, d = Math.min(999, ...fs0.map((f) => Math.hypot(f.x - x, f.z - z))); if (d > bd && H(x, z) > -0.3) { bd = d; best = [x, z]; } } if (best) w.ctl.place(best[0], H(best[0], best[1]) + 0.6, best[1], 0); } await tick(240); /* far from every foe: no fight goes on while the world itself is counted */ /* the foes see the hero from afar now: they keep still while the world itself is counted */
      const r1 = await w.applyOps(ops(1)); expect(r1.failed || []).toEqual([]); await tick(20); await w.applyOps(undo(1)); await tick(20); const once = count(w);
      await w.applyOps(ops(2)); await tick(20); await w.applyOps(undo(2)); await tick(20); expect(count(w), "a second round of the same changes leaves the same world").toEqual({ ...once });
      await w.applyLife({ ...bp.life }); await tick(20); globalThis.postMessage({ type: "promis-models-ready", refs: null }); await tick(20); await flush(); await tick(20);
      expect(finite(w)).toEqual([]); expect(w.validate().problems).toEqual([]); const end = count(w); expect(end.listeners, "no listener piles up").toBeLessThanOrEqual(base.listeners); expect(end.page, "nothing piles up on the page").toBe(played.page);
      expect(Q.keep, "nothing went wrong on the way").toEqual([]); forget(); } finally { Q.done(); } }, 160000);

  it("water raised or lowered live is swum at its new level, and the land's own cliffs still stop a walker", async () => { const E = await loadEngine(), Q = quiet();
    try { const bp = plan("a quiet village in a green valley", { terrain: "valley", water: "lake" }); const w = await E.kit.blueprintWorld(bp, {}), W = bp.water, b = w.ctl.body; await tick(20);
      const deepest = (() => { let best = [W.x, W.z], lo = 1e9; for (let a = 0; a < 6.28; a += 0.4) for (let r = 0; r < W.r; r += 3) { const x = W.x + Math.cos(a) * r, z = W.z + Math.sin(a) * r, h = w.land.heightAt(x, z); if (h < lo) { lo = h; best = [x, z]; } } return { x: best[0], z: best[1], h: lo }; })();
      const swimAt = async (level) => { const r = await w.applyOps([{ op: "water", level }]); w.ctl.place(deepest.x, level + 0.5, deepest.z, 0); await tick(40); return b.y; };
      expect(deepest.h).toBeLessThan(W.level - 1.5); const y0 = await swimAt(W.level), up = W.level + 3; const y1 = await swimAt(up); expect(y1 - y0).toBeGreaterThan(2.5); expect(y1).toBeGreaterThan(up - 1.4);
      await swimAt(deepest.h - 4); expect(b.y).toBeLessThan(deepest.h + 0.6); /* the lake drained: the hero stands on its bed, not swimming in the air */
      const ph = E.kit.physics({ gravity: 28 }), cliff = new E.THREE.Mesh(new E.THREE.BoxGeometry(200, 16, 200)); cliff.geometry.translate(0, 0, 0); cliff.heightAt = (x) => (x > 2 ? 8 : 0); ph.add(cliff);
      const body = ph.body(-3, 0, 0); body.onGround = true; for (let i = 0; i < 80; i++) ph.move(body, 0.05, 6, 0); expect(body.x).toBeLessThan(2.2); /* walked into the cliff and stopped */
      const ramp = new E.THREE.Mesh(new E.THREE.BoxGeometry(200, 16, 200)); ramp.heightAt = (x) => Math.max(0, x) * 0.3; const ph2 = E.kit.physics({ gravity: 28 }); ph2.add(ramp); const b2 = ph2.body(-3, 0, 0); b2.onGround = true; for (let i = 0; i < 80; i++) ph2.move(b2, 0.05, 6, 0); expect(b2.x).toBeGreaterThan(10); /* a gentle slope is walked up */
      forget(); } finally { Q.done(); } }, 60000);

  it("foes asked for on the spot where the hero starts get their own camps: away from the start, and a boss apart from the rest", async () => { const E = await loadEngine(), Q = quiet();
    try { const bp = plan("a pirate harbour with ships", { terrain: "coast", water: "sea" }), s0 = bp.spawn; const w = await E.kit.blueprintWorld(bp, {}); await tick(20);
      const at = { x: s0.x + 4, z: s0.z + 2 }; /* what a live world saved: three groups on one spot, a few metres from the start */
      const L = await w.applyLife({ foes: [{ id: "g", name: "Isle Ghouls", kind: "swarm", count: 8, ...at }, { id: "a", name: "Bone Archers", kind: "ranged", count: 3, ...at }, { id: "b", name: "Ember Dragon", kind: "boss", count: 1, ...at }] }); await tick(10);
      const foes = (L || w.life).foes, mid = (id) => { const g = foes.filter((f) => f.group === id); return [g.reduce((a, f) => a + f.home[0], 0) / g.length, g.reduce((a, f) => a + f.home[1], 0) / g.length]; };
      expect(foes.length).toBe(12); for (const f of foes) expect(Math.hypot(f.home[0] - s0.x, f.home[1] - s0.z), f.name).toBeGreaterThan(f.isBoss ? 38 : 20);
      const [g, a, b] = ["g", "a", "b"].map(mid); expect(Math.hypot(g[0] - a[0], g[1] - a[1])).toBeGreaterThan(12); expect(Math.hypot(b[0] - g[0], b[1] - g[1])).toBeGreaterThan(18); expect(Math.hypot(b[0] - a[0], b[1] - a[1])).toBeGreaterThan(18);
      forget(); } finally { Q.done(); } }, 60000);

  it("a life layer rebuilt live keeps the world's light count and shows all it built once its shaders are ready", async () => { const E = await loadEngine(), Q = quiet();
    try { const bp = plan("a pirate harbour with ships", { terrain: "coast", water: "sea" }), s0 = bp.spawn; const w = await E.kit.blueprintWorld(bp, {}); await tick(20);
      const lights = () => { const ids = []; w.scene.traverse((q) => { if (q.isLight) ids.push(q.uuid); }); return ids.sort().join(); }, life = (k) => ({ hero: { powers: [{ name: "Fireball", kind: "fireball" }, { name: "Frost", kind: "ice" }] }, foes: [{ id: "w" + k, name: "Wolves", kind: "melee", count: 4, x: s0.x + 40, z: s0.z + 40, r: 4 }] });
      await w.applyLife(life(1)); await tick(10); const n1 = lights(); await w.applyLife(life(2)); await tick(10); expect(lights(), "the same lights, never removed and added again").toBe(n1); await w.applyLife(life(3)); await tick(10); expect(lights()).toBe(n1);
      for (const f of w.life.foes) { let v = true; for (let q = (f.ch || f.character).group; q; q = q.parent) if (!q.visible) v = false; expect(v, "a foe is shown once built").toBe(true); expect(Object.getOwnPropertyDescriptor((f.ch || f.character).group, "visible")?.get).toBeUndefined(); }
      forget(); } finally { Q.done(); } }, 60000);

  it("the picture gets softer only when that makes frames faster: a battery saver's 30 fps keeps it sharp, a slow GPU still gets fewer pixels", async () => { const Q = quiet();
    try { for (const gpu of [false, true]) { const E = await loadEngine(); globalThis.devicePixelRatio = 2; const bp = plan("a quiet village in a green valley", { terrain: "valley", water: "lake" }); const w = await E.kit.blueprintWorld(bp, {}); const R = FakeRenderer.last;
        R.setPixelRatio(1.75); const frame = () => (gpu ? 12 + 16 * (R.getPixelRatio() / 1.75) ** 2 : 1000 / 30); let low = 9;
        for (let i = 0; i < 1800; i++) { advance(frame()); R.loopFn(now()); low = Math.min(low, R.getPixelRatio()); if (i % 60 === 59) await flush(); }
        if (gpu) expect(R.getPixelRatio(), "a slow GPU draws fewer pixels").toBeLessThan(1.4); else { expect(R.getPixelRatio(), "capped at 30 fps: the sharp picture comes back").toBeGreaterThan(1.6); expect(low, "and it tried once, at most to 1.4").toBeGreaterThan(1.3); }
        globalThis.devicePixelRatio = 1; forget(); } } finally { Q.done(); } }, 90000);

  it("a bridge lies on its banks and over the land between, never under it, and is walked on its deck, not its rails", async () => { const E = await loadEngine(), Q = quiet();
    try { let checked = 0; for (const [prompt, env] of [["a tropical archipelago", { terrain: "island", water: "sea" }], ["a wild canyon with a river", { terrain: "canyon", water: "river" }]] as const) { const bp = plan(prompt, env); const w = await E.kit.blueprintWorld(bp, {}); await tick(10);
        w.scene.traverse((m) => { if (!m.userData || !m.userData.deck || m.userData.placeholder !== "bridge") return; m.updateWorldMatrix(true, true); const c = Math.cos(m.rotation.y), sn = -Math.sin(m.rotation.y); let L = 0; m.traverse((q) => { if (q.isMesh && q.userData.walk) { q.geometry.computeBoundingBox(); L = q.geometry.boundingBox.max.x - q.geometry.boundingBox.min.x; } }); expect(L).toBeGreaterThan(1);
          for (let k = 0; k <= 20; k++) { const x = -L / 2 + (k / 20) * L, wx = m.position.x + c * x, wz = m.position.z + sn * x, y = m.position.y + m.userData.deck(x); expect(y, "deck above the land").toBeGreaterThan(w.land.heightAt(wx, wz) + 0.1); }
          const mid = m.userData.deck(0) + m.position.y; w.ctl.place(m.position.x, mid + 1.5, m.position.z, 0); checked++; });
        if (checked) { await tick(40); const b = w.ctl.body; const near = []; w.scene.traverse((m) => { if (m.userData && m.userData.deck && m.userData.placeholder === "bridge") near.push(m); }); const m = near[near.length - 1]; expect(Math.abs(b.y - (m.position.y + m.userData.deck(0))), "stands on the deck").toBeLessThan(0.6); }
        forget(); }
      expect(checked, "at least one bridge was laid").toBeGreaterThan(0); } finally { Q.done(); } }, 90000);

  it("the camera stops short of a tree's crown instead of filling the screen with it", async () => { const E = await loadEngine();
    expect(typeof E.pkSoftHit === "function" || /function pkSoftHit/.test(fs.readFileSync("engine/promis-game.js", "utf8"))).toBe(true);
    const src = fs.readFileSync("engine/promis-game.js", "utf8"), body = src.slice(src.indexOf("function pkSoftHit"), src.indexOf("function pkAutoSolid")), f = new Function("PK_SOFT", `${body}; return pkSoftHit;`);
    const soft = [[0, 6, -6, 2.5, null]], hit = f(soft)({ x: 0, y: 1.5, z: 0 }, { x: 0, y: 0.3, z: -0.954 }, 9); expect(hit).toBeLessThan(7.2); expect(hit).toBeGreaterThan(6.5); /* the ray meets the crown at about 6.9 m */
    expect(f([[0, 1.5, 0, 3, null]])({ x: 0, y: 1.5, z: 0 }, { x: 0, y: 0, z: -1 }, 9), "under a crown the camera stays back").toBe(9); });

  it("what it costs to draw: plants one draw per cell and variant, made models drawn from a coarse copy far away, the grass laid a little at a time", async () => { const Q = quiet(), report = {};
    try { for (const sizeM of [600, 900]) { const E = await loadEngine(); const bp = plan("a quiet village in a green valley", { terrain: "valley", water: "lake" }, { play: true, sizeM }), s0 = bp.spawn;
        const w = await E.kit.blueprintWorld(bp, {}); await tick(40); const a = sceneCost(w.scene, { objects: w.objects });
        await w.applyLife({ npcs: [{ id: "n1", name: "Old Salt", role: "x", x: s0.x + 4, z: s0.z, lines: ["Ahoy."] }], foes: [{ id: "f1", name: "crab", kind: "melee", count: 4, x: s0.x + 20, z: s0.z + 20, r: 4, hp: 40 }], vehicles: [{ id: "v1", kind: "jeep", x: s0.x - 6, z: s0.z + 6, yaw: 0 }], rides: [{ id: "r1", kind: "horse", x: s0.x + 6, z: s0.z + 6 }], pickups: [{ id: "p1", name: "coin", count: 8, x: s0.x, z: s0.z + 8, r: 5 }] });
        await tick(40); const c = sceneCost(w.scene, { objects: w.objects }), plants = c.top.find((t) => t.k === "plants");
        expect(plants.draws, "plants: a few draws per cell, not one per handful of trees").toBeLessThan(sizeM === 600 ? 130 : 180);
        let made = 0; w.scene.traverse((q) => { if (q.isMesh && q.userData.fullGeo) made++; }); expect(made, "made buildings have a far copy").toBeGreaterThan(5);
        const x = bp.size * 0.42; w.ctl.place(x, w.land.heightAt(x, x) + 0.5, x, 0); await tick(20); let far = 0, fullT = 0, farT = 0; w.scene.traverse((q) => { if (!q.isMesh || !q.userData.fullGeo) return; fullT += q.userData.fullGeo.index.count / 3; farT += q.geometry.index.count / 3; if (q.geometry !== q.userData.fullGeo) far++; });
        expect(far, "seen from far away, drawn from the far copy").toBe(made); expect(farT).toBeLessThan(fullT * 0.3);
        let grass = 0; w.scene.traverse((q) => { if (q.isInstancedMesh && q.material && q.material.type === "MeshLambertMaterial" && q.geometry.index && q.geometry.index.count === 60) grass++; }); expect(grass, "two grass meshes: one drawn, one being laid").toBe(2);
        report[bp.size] = { before: { draws: a.draws, materials: a.materials, programs: a.programs, triangles: a.triangles, casters: a.casters }, after: { draws: c.draws, materials: c.materials, programs: c.programs, triangles: c.triangles, casters: c.casters }, made: { full: fullT, far: farT }, top: c.top.slice(0, 5).map((t) => `${t.k} ${t.draws}d ${t.triangles}t`) };
        forget(); }
      fs.mkdirSync("node_modules/.promis-harness", { recursive: true }); fs.writeFileSync("node_modules/.promis-harness/cost.json", JSON.stringify(report, null, 1)); } finally { Q.done(); } }, 90000);
});
