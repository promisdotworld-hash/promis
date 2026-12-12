import { describe, it, expect } from "vitest";
import fs from "node:fs";
import * as THREE from "three";

/* Round 8: buildings are solid (never walked into, a roof only by a jump), steep roofs are slid off, feet sit on the drawn grass. Runs the real physics() and ground(). */
const src = fs.readFileSync("engine/src/9-kit.js", "utf8"), cut = (name: string) => { const i = src.indexOf("  function " + name + "("), j = src.indexOf("\n  function", i + 20); return src.slice(i, j); };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const physics = new Function("THREE", "PK_AUTO", "PK_PHYS", cut("physics") + "\nreturn physics;")(THREE, [], []) as (o?: object) => any;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const ground = new Function("THREE", "noiseOf", "C", "PK_LANDS", cut("ground") + "\nreturn ground;")(THREE, () => () => 0.5, (_c: unknown, d: string) => new THREE.Color(d), []) as (o?: object) => any;
const mat = new THREE.MeshBasicMaterial();
const world = () => { const ph = physics({ gravity: 28 }), gr = new THREE.Mesh(new THREE.BoxGeometry(200, 1, 200), mat); gr.position.y = -0.5; gr.updateMatrixWorld(); ph.add(gr); return ph; };
/* a long low house: 14 x 12 m and 5 m tall, wide enough that it used to count as land */
const house = (solid: boolean) => { const g = new THREE.Group(), walls = new THREE.Mesh(new THREE.BoxGeometry(14, 3, 12), mat); walls.position.y = 1.5; g.add(walls);
  for (const s of [-1, 1]) { const r = new THREE.Mesh(new THREE.BoxGeometry(14, 0.2, 8.6), mat); r.position.set(0, 4.1, s * 3); r.rotation.x = s * 0.785; g.add(r); }
  if (solid) g.userData.solid = true; g.position.set(10, 0, 0); g.updateMatrixWorld(true); return g; };

describe("buildings are solid", () => {
  it("a hero walking at a wide house is stopped at its wall and never lifted onto it", () => { const ph = world(); ph.add(house(true)); const b = ph.body(-4, 0, 0); let top = 0;
    for (let t = 0; t < 400; t++) { ph.move(b, 1 / 60, 6, 0, false, {}); top = Math.max(top, b.y); } expect(b.x).toBeLessThan(3.0); expect(top).toBeLessThan(0.05); });
  it("a hero steps up 0.4 m but not 0.6 m", () => { for (const [h, ok] of [[0.4, true], [0.6, false]] as const) { const ph = world(), s = new THREE.Mesh(new THREE.BoxGeometry(3, h, 3), mat); s.position.set(3, h / 2, 0); s.updateMatrixWorld(); ph.add(s);
    const b = ph.body(0, 0, 0); let top = 0; for (let t = 0; t < 70; t++) { ph.move(b, 1 / 60, 4, 0, false, {}); top = Math.max(top, b.y); } expect(top > h - 0.05).toBe(ok); if (!ok) expect(b.x).toBeLessThan(1.6); } });
  it("a 45 degree roof is not stood on: a hero put on it slides off", () => { const ph = world(); ph.add(house(true)); const b = ph.body(10, 5.2, 2.4); b.onGround = false;
    for (let t = 0; t < 240; t++) ph.move(b, 1 / 60, 0, 0, false, {}); expect(b.y).toBeLessThan(3.2); });
  it("a flat roof is stood on, even at its brink", () => { const ph = world(), r = new THREE.Mesh(new THREE.BoxGeometry(6, 3, 6), mat); r.position.set(0, 1.5, 0); r.updateMatrixWorld(); ph.add(r); const b = ph.body(2.75, 3.4, 0);
    for (let t = 0; t < 120; t++) ph.move(b, 1 / 60, 0, 0, false, {}); expect(b.y).toBeGreaterThan(2.95); expect(Math.abs(b.x - 2.75)).toBeLessThan(0.05); });
  it("the world marks its buildings solid and makes stand-ins solid (only a hologram is not)", () => { const bpw = fs.readFileSync("engine/src/99999-blueprint-world.js", "utf8");
    expect(bpw).toContain("m.userData.solid = true"); expect(bpw).toContain('if (!m.userData.holo && (kind !== "lantern" || '); expect(bpw).toMatch(/e\.m\.removeFromParent\(\); phys\.remove\(e\.m\)/); });
});

describe("feet on the grass", () => {
  it("heightAt is the drawn surface: within 2 cm of a ray cast down on the land mesh", () => { const shape = (x: number, z: number) => 6 * Math.sin(x / 9) * Math.cos(z / 7) + 0.02 * x * x * 0.05;
    const land = ground({ size: 120, segments: 40, shape }); land.updateMatrixWorld(true); const ray = new THREE.Raycaster(); let worst = 0, smooth = 0;
    for (let k = 0; k < 400; k++) { const x = (Math.random() - 0.5) * 110, z = (Math.random() - 0.5) * 110; ray.set(new THREE.Vector3(x, 100, z), new THREE.Vector3(0, -1, 0)); const hit = ray.intersectObject(land)[0];
      worst = Math.max(worst, Math.abs(land.heightAt(x, z) - hit.point.y)); smooth = Math.max(smooth, Math.abs(shape(x, z) - hit.point.y)); }
    expect(worst).toBeLessThan(0.02); expect(smooth).toBeGreaterThan(0.05); });
  it("a grounded hero walking over hills stays on the land it stands on", () => { const ph = physics({ gravity: 28 }), land = ground({ size: 120, segments: 40, shape: (x: number, z: number) => 4 * Math.sin(x / 8) + 3 * Math.cos(z / 6) }); ph.add(land);
    const b = ph.body(-40, land.heightAt(-40, 0), 0); b.onGround = true; let worst = 0; for (let t = 0; t < 600; t++) { ph.move(b, 1 / 60, 5, 1, false, {}); if (b.onGround) worst = Math.max(worst, Math.abs(b.y - land.heightAt(b.x, b.z))); } expect(worst).toBeLessThan(0.02); });
  it("live terrain: an island rises from the sea and the physics stands on it at once", () => { const land = ground({ size: 120, segments: 60, shape: () => -4 }), ph = physics({ gravity: 28 }); ph.add(land);
    expect(land.heightAt(10, 10)).toBeCloseTo(-4, 3); const n = land.reshape(10, 10, 20, (y: number, w: number) => Math.max(y, -2.6 + 5.1 * Math.min(1, w * 1.6))); expect(n).toBeGreaterThan(50);
    expect(land.heightAt(10, 10)).toBeGreaterThan(2.4); expect(land.heightAt(-40, -40)).toBeCloseTo(-4, 3); const b = ph.body(10, 6, 10); for (let t = 0; t < 120; t++) ph.move(b, 1 / 60, 0, 0, false, {}); expect(b.y).toBeGreaterThan(2.4); expect(b.onGround).toBe(true); });
});

describe("fights read like a game", () => {
  const foes = fs.readFileSync("engine/src/997-foes.js", "utf8"), life = fs.readFileSync("engine/src/99999b-world-life.js", "utf8");
  it("a hurt foe shows a bar and the damage; a dead one falls, sinks and pops coins (no instant vanish)", () => { expect(foes).toContain("paintBar(f); numAt(f, amount);"); expect(foes).toContain("dieTick(f, dt)"); expect(foes).toContain("pop(f)"); expect(foes).not.toMatch(/setTimeout\(\(\) => scene\.remove\(ch\.group\)/); });
  it("group members are spread by their size and big things keep clear of buildings, bridges and each other", () => { expect(life).toContain("spotNear(cx, cz, Math.max(2, d.r || 8), i, n, h)"); expect(life).toContain("const spans ="); expect(life).toContain("bigs.push"); });
});
