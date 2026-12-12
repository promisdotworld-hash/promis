import { describe, it, expect } from "vitest";
import fs from "node:fs";
import * as THREE from "three";

/* Bug A: a bridge narrower than 5 m blocked as its whole box, so a hero who hopped its edge fell inside and stuck. Runs the real physics(). */
const src = fs.readFileSync("engine/src/9-kit.js", "utf8"), i = src.indexOf("  function physics("), j = src.indexOf("  function", i + 20);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const physics = new Function("THREE", "PK_AUTO", "PK_PHYS", src.slice(i, j) + "\nreturn physics;")(THREE, [], []) as (o?: object) => any;
const mat = new THREE.MeshBasicMaterial();
const bridge = () => { const g = new THREE.Group();
  for (let k = 0; k < 12; k++) { const x = -5.5 + k, p = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.2, 3), mat); p.position.set(x, 1.2 * Math.cos((x / 6) * Math.PI / 2) + 0.2, 0); g.add(p); }
  for (const z of [-1.45, 1.45]) { const r = new THREE.Mesh(new THREE.BoxGeometry(12, 0.9, 0.1), mat); r.position.set(0, 1.9, z); g.add(r); }
  g.userData.kind = "bridge"; return g; };
const world = () => { const ph = physics({ gravity: 28 }), gr = new THREE.Mesh(new THREE.BoxGeometry(80, 1, 80), mat); gr.position.y = -0.5; gr.updateMatrixWorld(); ph.add(gr); return ph; };

/* P3: a thing that is walked straight at still blocks: the body never comes into it (its middle never nearer the thing's box than a body's own radius, less a finger). Since step-up and the slide along walls (front P, round 3) a body that keeps pushing is carried round a narrow thing (a crate, a trunk, a post) instead of standing dead in front of it, as it is round a rock: so these tests no longer ask where it ended, they ask that it never went THROUGH. */
const never = (ph: any, b: any, n: number, vx: number, vz: number, box: [number, number, number, number]) => { let nearest = Infinity; for (let t = 0; t < n; t++) { ph.move(b, 1 / 60, vx, vz, false, {}); const dx = Math.max(box[0] - b.x, 0, b.x - box[1]), dz = Math.max(box[2] - b.z, 0, b.z - box[3]); nearest = Math.min(nearest, Math.hypot(dx, dz)); } return nearest; };
describe("bridges are walked on", () => {
  it("a hero walks from the bank over a narrow bridge and off the far side", () => { const ph = world(); ph.add(bridge()); const b = ph.body(-9, 0, 0); let top = 0;
    for (let t = 0; t < 360; t++) { ph.move(b, 1 / 60, 5, 0, false, {}); if (Math.abs(b.x) < 1) top = Math.max(top, b.y); } expect(b.x).toBeGreaterThan(7); expect(top).toBeGreaterThan(1.2); });
  it("a hero dropped inside the bridge's box gets out", () => { const ph = world(); ph.add(bridge()); const b = ph.body(-2, 0.6, 0); for (let t = 0; t < 300; t++) ph.move(b, 1 / 60, 5, 0, t % 40 === 0, {}); expect(b.x).toBeGreaterThan(7); });
  it("the rail still holds the hero on the deck", () => { const ph = world(); ph.add(bridge()); const b = ph.body(0, 1.4, 0); for (let t = 0; t < 200; t++) ph.move(b, 1 / 60, 0, t < 20 ? 0 : 5, false, {}); expect(Math.abs(b.z)).toBeLessThan(1.45); });
  it("a crate still blocks, and one stuck inside it walks out", () => { const ph = world(), c = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2, 1.5), mat); c.position.set(0, 1, 0); c.updateMatrixWorld(); ph.add(c);
    const a = ph.body(-4, 0, 0); expect(never(ph, a, 240, 5, 0, [-0.75, 0.75, -0.75, 0.75])).toBeGreaterThan(0.3);
    const o = ph.body(0.2, 0, 0); for (let t = 0; t < 120; t++) ph.move(o, 1 / 60, 5, 0, false, {}); expect(o.x).toBeGreaterThan(1.1); });
  it("the world marks a bridge, an arch or stairs as walkable, never an archer or a rampart", () => {
    const bpw = fs.readFileSync("engine/src/99999-blueprint-world.js", "utf8"); expect(bpw).toContain("m.userData.walkable = true");
    const R = /bridge|(^|[^a-z])(arch(es|way)?|ramps?|stairs?|staircase|steps|deck|pier|dock|walkway|boardwalk)([^a-z]|$)/i;
    for (const k of ["bridge", "rainbow_bridge", "stone arch", "stairs", "deck"]) expect(R.test(k)).toBe(true); for (const k of ["archer", "rampart", "house", "archive"]) expect(R.test(k)).toBe(false); });
});

/* Invisible walls: a small model blocked as its whole box (a crown overhead, the air under an arch), and a scatter's solids stayed after the scatter was gone. */
const tree = () => { const g = new THREE.Group(), trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.3, 3, 10), mat), crown = new THREE.Mesh(new THREE.SphereGeometry(2.2, 16, 10), mat); trunk.position.y = 1.5; crown.position.y = 4.2; g.add(trunk, crown); g.position.set(0, 0, 0); g.updateMatrixWorld(true); return g; };
describe("nothing blocks where nothing is", () => {
  it("a hero walks under a tree's crown but not through its trunk", () => { const ph = world(); ph.add(tree());
    const a = ph.body(-5, 0, 1.2); for (let t = 0; t < 180; t++) ph.move(a, 1 / 60, 5, 0, false, {}); expect(a.x).toBeGreaterThan(4);
    const b = ph.body(-5, 0, 0); expect(never(ph, b, 180, 5, 0, [-0.25, 0.25, -0.25, 0.25])).toBeGreaterThan(0.3); });
  it("a hero walks through an arch and is stopped by its pillars", () => { const ph = world(), g = new THREE.Group();
    for (const x of [-1.6, 1.6]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.5, 3, 0.8), mat); p.position.set(x, 1.5, 0); g.add(p); } const top = new THREE.Mesh(new THREE.BoxGeometry(3.7, 0.5, 0.8), mat); top.position.set(0, 3.25, 0); g.add(top); g.updateMatrixWorld(true); ph.add(g);
    const a = ph.body(0, 0, -4); for (let t = 0; t < 180; t++) ph.move(a, 1 / 60, 0, 5, false, {}); expect(a.z).toBeGreaterThan(3);
    const b = ph.body(1.6, 0, -4); expect(never(ph, b, 180, 0, 5, [1.35, 1.85, -0.4, 0.4])).toBeGreaterThan(0.3); });
  it("a scatter's solid blocks while the scatter stands and not once it is gone", () => { const ph = world(), scene = new THREE.Scene(), grp = new THREE.Group(); scene.add(grp); ph.add(0, 0, 0, 1, 2, 1, grp);
    const a = ph.body(-4, 0, 0); for (let t = 0; t < 120; t++) ph.move(a, 1 / 60, 5, 0, false, {}); expect(a.x).toBeLessThan(-0.5);
    scene.remove(grp); const b = ph.body(-4, 0, 0); for (let t = 0; t < 120; t++) ph.move(b, 1 / 60, 5, 0, false, {}); expect(b.x).toBeGreaterThan(3); });
  it("the scatters pass their group with every solid", () => { const kit = fs.readFileSync("engine/src/9-kit.js", "utf8"), an = fs.readFileSync("engine/src/9997-anime-nature.js", "utf8");
    expect(kit).toContain("Math.min(h, tree ? 4 : h) + 0.2, tree ? m : m, grp"); expect(an.match(/, grp[,)]/g)!.length).toBeGreaterThanOrEqual(2); /* fixer 8: the group is still passed; trees now also pass { noTop: true } */ });
});

/* Blocked by nothing where something hangs overhead: a tall model with a low plinth read the plinth as a wall as high as the model. */
describe("a low ledge under something tall", () => {
  const tower = () => { const g = new THREE.Group(), plinth = new THREE.Mesh(new THREE.BoxGeometry(8, 0.3, 8), mat), top = new THREE.Mesh(new THREE.BoxGeometry(6, 4, 6), mat), post = new THREE.Mesh(new THREE.BoxGeometry(0.6, 12, 0.6), mat);
    plinth.position.y = 0.15; top.position.y = 14; post.position.set(3.5, 6, 3.5); g.add(plinth, top, post); g.updateMatrixWorld(true); return g; };
  it("a hero walks onto a low plinth under a block that hangs 12 m up, across it and off", () => { const ph = world(); ph.add(tower()); const b = ph.body(-7, 0, 0); let up = 0;
    for (let t = 0; t < 240; t++) { ph.move(b, 1 / 60, 5, 0, false, {}); if (Math.abs(b.x) < 2) up = Math.max(up, b.y); } expect(b.x).toBeGreaterThan(6); expect(up).toBeCloseTo(0.3, 1); });
  it("its post still blocks", () => { const ph = world(); ph.add(tower()); const b = ph.body(-7, 0, 3.5); expect(never(ph, b, 240, 5, 0, [3.2, 3.8, 3.2, 3.8])).toBeGreaterThan(0.3); });
  it("a hero stands on a crate's lid and walks off it", () => { const ph = world(), c = new THREE.Mesh(new THREE.BoxGeometry(2, 1, 2), mat); c.position.set(0, 0.5, 0); c.updateMatrixWorld(); ph.add(c); const b = ph.body(0, 1.2, 0);
    for (let t = 0; t < 30; t++) ph.move(b, 1 / 60, 0, 0, false, {}); expect(b.y).toBeCloseTo(1, 1); for (let t = 0; t < 90; t++) ph.move(b, 1 / 60, 5, 0, false, {}); expect(b.x).toBeGreaterThan(3); expect(b.y).toBeCloseTo(0, 1); });
});

describe("no giant boxes", () => {
  it("a thing the engine cannot draw and nobody will make is left out, and a thing being made stands in at 3 m at most", () => { const e = fs.readFileSync("engine/src/99999-blueprint-world.js", "utf8");
    expect(e).toContain('if (t.asset && t.asset.route === "procedural") { const g0 = new THREE.Group();'); expect(e).toContain("size = Math.min(size, 3);"); });
});
