// @ts-nocheck: the page is a stand-in (tests/harness/engine-env.mjs); the engine is the real bundle
/* Fixer F4: the owner's second film of the live "a desert canyon with a river" (prj_b2bc819918290e0b8d), held in the node world on its own
   recorded land (tests/fixtures/live-canyon2-world.json):
   1. he swam over dry sand: the swim test took the river ribbon's whole bounding box for water;
   2. a bridge lay under the river: its deck followed banks levelled 4.7 m under the water;
   3. a 30 m rope ladder stood on the floor leading nowhere; a square was paved with nothing round it; smoke rose from bare roofs;
   4. a flat chapel and a palm made of picture cards stood as if they were the things;
   5. two hearts were gone before he took a step: the camps stood 28 m away, inside the 30 m at which a foe notices the hero. */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { planFor } from "./harness/see-world";
import { loadEngine, advance, now, FakeRenderer } from "./harness/engine-env.mjs";

const fx = JSON.parse(readFileSync("tests/fixtures/live-canyon2-world.json", "utf8"));
const quiet = () => { const w = console.warn, e = console.error; console.warn = () => {}; console.error = () => {}; return () => { console.warn = w; console.error = e; }; };
const flush = () => new Promise((r) => setTimeout(r, 0));
const tick = async (n, dt = 33) => { const R = FakeRenderer.last; for (let i = 0; i < n; i++) { advance(dt); R.loopFn(now()); if (i % 10 === 9) await flush(); } };
const liveCanyon = () => { const { bp } = planFor("a desert canyon with a river", 104); bp.terrain.format.script = fx.script; bp.water = fx.water; bp.spawn = { x: fx.script.spawn.x, z: fx.script.spawn.z };
  bp.structures = [...bp.structures.filter((s) => s.kind !== "bridge"), ...fx.bridges.map((b) => ({ ...b, asset: { route: "procedural" } }))]; bp.life = { ...(bp.life || {}), foes: [] }; return bp; };
const T = () => globalThis.__pkTest;

describe("fixer F4, in the owner's live canyon", () => {
  it("water is only where the river is: the dry floor beside it (lower than its surface) is never swum, the river is", async () => { const done = quiet(); try {
      const E = await loadEngine(), w = await E.kit.blueprintWorld(liveCanyon(), {}), H = (x, z) => w.land.heightAt(x, z), lv = fx.water.level;
      for (const [x, z] of [[48.5, 3.3], [40, -17], [37.3, 2], [17.3, -27.9], [-14.6, -29.9]]) { expect(H(x, z), `the floor at ${x},${z} lies under the river's surface (the case that swam)`).toBeLessThan(lv - 1.05); expect(T().waterLevel(x, z, H(x, z)), `dry floor at ${x},${z}`).toBeNull(); }
      /* the river runs at its written level or lower where its course falls (11 Dec: a river never hangs over a lower floor), always over its own bed */
      for (const [x, z] of [[8.6, 0.8], [-13, 56.9]]) { const l2 = T().waterLevel(x, z, H(x, z)); expect(l2, `the river at ${x},${z}`).not.toBeNull(); expect(l2).toBeLessThanOrEqual(lv + 1e-6); expect(l2, "over its bed").toBeGreaterThan(H(x, z)); }
    } finally { done(); } }, 120000);

  it("a bridge stands 0.6 m over the water at every point it crosses it, a river as well as the sea", async () => { const done = quiet(); try {
      const E = await loadEngine(), bp = liveCanyon(), w = await E.kit.blueprintWorld(bp, {}), H = (x, z) => w.land.heightAt(x, z), lv = fx.water.level;
      let over = 0; for (const b of fx.bridges) { const deck = T().deckOn(b, H, bp.water), c = Math.cos(b.yaw), s = -Math.sin(b.yaw);
        for (let k = -0.5; k <= 0.5001; k += 0.05) { const x = b.x + c * k * b.span, z = b.z + s * k * b.span; if (T().waterLevel(x, z, -1e9) == null) continue; over++; expect(deck(k * b.span, 0, b.span), `${b.id} at ${k.toFixed(2)} of its span`).toBeGreaterThanOrEqual(T().waterLevel(x, z, -1e9) + 0.6 - 1e-6); /* over the water where it is: a river's level falls along its course */ } }
      expect(over, "the bridges do cross the river").toBeGreaterThan(4);
    } finally { done(); } }, 120000);

  it("a camp stands past the distance a foe notices the hero, and a boss further: no blow lands in the first seconds", async () => { const done = quiet(); try {
      const E = await loadEngine(), { bp } = planFor("a desert canyon with a river", 104), sp = bp.spawn;
      bp.life = { ...(bp.life || {}), foes: [{ id: "c1", name: "sand lizards", kind: "melee", count: 3, x: sp.x + 20, z: sp.z, r: 4, hp: 3 }, { id: "b1", name: "Rockfall Colossus", kind: "boss", count: 1, x: sp.x, z: sp.z + 29, r: 6, hp: 40 }] };
      const w = await E.kit.blueprintWorld(bp, {}); await tick(20); await flush(); const L = typeof w.life.foes === "function" ? w.life.foes() : w.life.foes;
      expect(L.length).toBeGreaterThan(0); for (const f of L) { const home = f.home || [f.x, f.z], d = Math.hypot(home[0] - sp.x, home[1] - sp.z); expect(d, `${f.name} camps ${d.toFixed(0)} m from the start`).toBeGreaterThan(f.isBoss ? 50 : 36); /* a foe notices the hero at 30 m: every foe, not only its camp centre, starts well beyond that (before: 28 m camps, foes from 24 m) */ }
    } finally { done(); } }, 120000);

  it("a ladder is set down only where it leads to a landing; a landmark wearing a kit prop is not set down at all", async () => { const done = quiet(); try {
      await loadEngine(); const P = T().purposeless, flat = () => 0, step = (x) => (x < 0 ? 3 : 0);
      expect(P({ id: "f-spring-gate-1", x: 30.98, z: -26.86, family: "kit-rope-ladder", note: "rope ladder" }, "landmark", 30, flat)).toMatch(/kit prop/);
      expect(P({ id: "p1", x: 5, z: 5, family: "rope-ladder", note: "rope ladder" }, "prop", 4, flat)).toMatch(/no landing/);
      expect(P({ id: "p2", x: 1.2, z: 0, family: "rope-ladder", note: "rope ladder" }, "prop", 3.2, step)).toBeNull();
      expect(P({ id: "p3", x: 5, z: 5, family: "barrel" }, "prop", 1, flat)).toBeNull();
    } finally { done(); } }, 60000);

  it("smoke rises only from a chimney or a forge, never from a bare roof", async () => { const done = quiet(); try {
      const E = await loadEngine(), { bp } = planFor("a quiet farming village by a lake", 7), w = await E.kit.blueprintWorld(bp, {}); let puffs = 0, bare = 0;
      w.stage.scene.traverse((q) => { if (q.isSprite && q.material && q.material.color && q.material.color.getHexString() === new THREE.Color("#e9e6e0").getHexString()) { puffs++; if (!q.userData.smoke || !/chimney|forge/.test(q.userData.smoke.from)) bare++; } });
      expect(bare, `${bare} of ${puffs} puffs rise from nothing`).toBe(0);
    } finally { done(); } }, 120000);
});

describe("fixer F4: a facade and a picture card are never stood up as the thing", () => {
  const card = () => { const g = new THREE.Group(), m = new THREE.MeshBasicMaterial(); const a = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1), m), b = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1), m); b.rotation.y = Math.PI / 2; g.add(a, b); return g; };
  const box = (w, h, d) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial());
  it("a palm of two crossed pictures is a card; the engine's own palm, cactus and shrub are plants", async () => { await loadEngine(); const E = await loadEngine();
    expect(T().cardPlant(card())).not.toBeNull(); expect(T().cardPlant(box(0.6, 8, 0.6)), "a square trunk faces four ways but has a body").toBeNull();
    for (const kind of ["palm", "cactus", "bush", "round"]) { const g = E.kit.animeTrees([{ x: 0, z: 0, y: 0 }], { kind, solid: false }); expect(T().cardPlant(g), kind).toBeNull(); }
    expect(T().plantForm({ family: "kit-date-palm", kind: "round", model: { prompt: "a single date palm" } })).toBe("palm");
    expect(T().plantForm({ family: "kit-saguaro", kind: "round" })).toBe("cactus"); });
  it("a house as deep as a facade (the live chapel, 28% as deep as wide) is refused; a square house and a thin gate are not", async () => { await loadEngine();
    expect(T().facade(box(6.4, 10, 1.8), "house", "w-kit-role-chapel")).not.toBeNull();
    expect(T().facade(box(6, 6, 5.5), "house", "w-kit-role-cottage")).toBeNull();
    expect(T().facade(box(6, 5, 0.8), "house", "the town gate")).toBeNull();
    expect(T().facade(box(6, 5, 0.8), "bridge", "")).toBeNull(); });
  it("a square is paved only where houses face it", async () => { const E = await loadEngine(); void E;
    const H = () => 0, bp = (n) => ({ terrain: { surface: { plazas: [{ x: 0, z: 0, r: 8 }] }, colors: { path: "#8a7a62" } }, structures: Array.from({ length: n }, (_, i) => ({ id: "s" + i, kind: "house", x: Math.cos(i) * 14, z: Math.sin(i) * 14 })) });
    expect(globalThis.bpwPlazas ? globalThis.bpwPlazas(bp(0), H) : T().plazas(bp(0), H)).toBeNull();
    expect(globalThis.bpwPlazas ? globalThis.bpwPlazas(bp(4), H) : T().plazas(bp(4), H)).not.toBeNull(); });
});
