// @ts-nocheck
/* Front P, round 3: how the hero moves, the owner's first complaint ("I get stuck a bit everywhere", "when I run up a stair I fly forward", "it also gets stuck when I try to run down").
   Measured on the code before this round by the same runs: a flight of boxes with a 0.3 m rise and 0.35 m treads stopped a walker at its foot (x 4.99), a 0.45 m flight on its second step;
   the same flight as one model threw the body off as from a roof; a body leaning on a house came 0.09 to 0.18 m into its wall; a body dropped on a ridge stood there. */
import { describe, it, expect } from "vitest";
import { loadEngine } from "./harness/engine-env.mjs";

const world = (E) => { const ph = E.kit.physics({ gravity: 28 }); ph.add(0, -1, 0, 400, 1, 400); return ph; };
const flight = (E, ph, rise, tread, n, asModel) => { const T = E.THREE, end = 5 + n * tread; if (!asModel) { for (let i = 0; i < n; i++) ph.add(5 + i * tread + tread / 2, 0, 0, tread, rise * (i + 1), 4); ph.add(end + 50, 0, 0, 100, rise * n, 4); return end; }
  const g = new T.Group(); for (let i = 0; i < n; i++) { const m = new T.Mesh(new T.BoxGeometry(tread, rise * (i + 1), 3)); m.position.set(5 + i * tread + tread / 2, (rise * (i + 1)) / 2, 0); g.add(m); } const top = new T.Mesh(new T.BoxGeometry(4, rise * n, 3)); top.position.set(end + 2, (rise * n) / 2, 0); g.add(top); g.userData.solid = true; if (asModel !== "house") g.userData.climb = true; /* a flight of steps a kit made says it is one; a house with ledges does not */ ph.add(g); return end; };
/* a body runs the flight up, then down again; what a player would feel on the way */
const runFlight = (E, rise, tread, n, speed, asModel) => { const ph = world(E), end = flight(E, ph, rise, tread, n, asModel), b = ph.body(0, 0, 0); b.onGround = true; const R = { top: +(rise * n).toFixed(3), upAir: 0, downAir: 0, upFrames: 0, downFrames: 0, biggest: 0, sunk: 0 }; let py = 0;
  for (let i = 0; i < 1500 && b.x < end + (asModel ? 1.5 : 3); i++) { ph.move(b, 1 / 60, speed, 0); R.upFrames++; if (!b.onGround) R.upAir++; R.biggest = Math.max(R.biggest, b.y - py); py = b.y; const onStep = Math.floor((Math.min(b.x, end - 1e-6) - 5) / tread); if (b.x > 5 && b.x < end && b.y < rise * (onStep + 1) - 0.02) R.sunk++; }
  R.upY = +b.y.toFixed(3); R.upX = +b.x.toFixed(2);
  for (let i = 0; i < 1500 && b.x > 2; i++) { ph.move(b, 1 / 60, -speed, 0); R.downFrames++; if (!b.onGround) R.downAir++; }
  R.downY = +b.y.toFixed(3); return R; };

describe("stairs are climbed by the feet, a step at a time, at a walk and at a sprint", () => {
  it("flights of boxes with a rise up to a step (0.45 m) are run to the top and down again: never in the air, never inside the flight, never more than a step at once", async () => { const E = await loadEngine();
    for (const [rise, tread] of [[0.18, 0.28], [0.3, 0.35], [0.45, 0.5], [0.25, 0.2]]) for (const sp of [4, 7, 11.2]) { const R = runFlight(E, rise, tread, 14, sp, false), at = `rise ${rise} tread ${tread} at ${sp} m/s: ${JSON.stringify(R)}`;
      expect(R.upY, at).toBeCloseTo(R.top, 2); expect(R.upAir, at).toBe(0); expect(R.sunk, at).toBe(0); expect(R.biggest, at).toBeLessThanOrEqual(0.47); expect(R.downY, at).toBeCloseTo(0, 2); expect(R.downAir, at).toBe(0); expect(R.upFrames, at).toBeLessThan(900); } }, 120000);
  it("a rise over a step is a wall: nobody walks up a flight of half-metre blocks", async () => { const E = await loadEngine(), ph = world(E); for (let i = 0; i < 10; i++) ph.add(5 + i * 0.5 + 0.25, 0, 0, 0.5, 0.5 * (i + 1), 40); const b = ph.body(0, 0, 0); b.onGround = true; for (let i = 0; i < 400; i++) ph.move(b, 1 / 60, 7, 0); expect(b.y).toBeLessThan(0.05); expect(b.x).toBeLessThan(4.7); }, 60000);
  it("the same flight as one model (a stair a creator's kit made) is stairs, not a roof: up and down with the feet on it all the way", async () => { const E = await loadEngine();
    for (const [rise, tread] of [[0.18, 0.28], [0.3, 0.35]]) for (const sp of [7, 11.2]) { const R = runFlight(E, rise, tread, 12, sp, true), at = `model, rise ${rise} tread ${tread} at ${sp}: ${JSON.stringify(R)}`; expect(R.upY, at).toBeCloseTo(R.top, 1); expect(R.upAir, at).toBe(0); expect(R.downY, at).toBeCloseTo(0, 2); expect(R.downAir, at).toBe(0); } }, 120000);
});

describe("a model that is not a stair is not climbed by walking at it", () => {
  it("the same stepped shape with no word that it is a stair (a house with a woodpile, a lean-to and a roof) is stepped onto at its foot only: nobody walks up it to the top", async () => { const E = await loadEngine();
    for (const sp of [4, 7, 11.2]) { const ph = world(E); flight(E, ph, 0.3, 0.35, 12, "house"); const b = ph.body(0, 0, 0); b.onGround = true; let top = 0; for (let i = 0; i < 400; i++) { ph.move(b, 1 / 60, sp, 0); top = Math.max(top, b.y); } expect(top, `at ${sp}`).toBeLessThanOrEqual(0.61); expect(b.x, `at ${sp}: held at its foot`).toBeLessThan(8); } }, 60000);
});
describe("a wall is a wall at its face, from every side and at every speed", () => {
  it("a body run at a house from thirty-two sides, straight and at a slant, never comes nearer its wall than its own radius", async () => { const E = await loadEngine(), T = E.THREE, ph = world(E), m = new T.Mesh(new T.BoxGeometry(6, 5, 6)); m.position.set(10, 2.5, 0); m.userData.solid = true; ph.add(m);
    const gap = (b) => (Math.abs(b.x - 10) < 3 && Math.abs(b.z) < 3 ? -1 : Math.hypot(Math.max(Math.abs(b.x - 10) - 3, 0), Math.max(Math.abs(b.z) - 3, 0))); let min = 9;
    for (let k = 0; k < 32; k++) for (const sp of [3, 7, 11.2]) for (const slant of [0, 0.5, -0.9]) { const a = (k / 32) * Math.PI * 2, b = ph.body(10 + Math.cos(a) * 9, 0, Math.sin(a) * 9); b.onGround = true; const vx = -Math.cos(a + slant) * sp, vz = -Math.sin(a + slant) * sp; for (let i = 0; i < 260; i++) { ph.move(b, 1 / 60, vx, vz); const g = gap(b); if (g < min) min = g; } }
    expect(min).toBeGreaterThan(0.345); }, 120000);
  it("pushed at a wall at a slant the body goes along it, at a good half of its pace, and a corner never holds it", async () => { const E = await loadEngine(), ph = world(E); ph.add(10, 0, 0, 6, 5, 30); const b = ph.body(6.2, 0, -10); b.onGround = true; const z0 = b.z; for (let i = 0; i < 120; i++) ph.move(b, 1 / 60, 5, 5); expect(b.z - z0).toBeGreaterThan(5); expect(b.x).toBeLessThanOrEqual(7 - 0.35 + 1e-6);
    const c = ph.body(3, 0, -18.5); c.onGround = true; for (let i = 0; i < 300; i++) ph.move(c, 1 / 60, 5, 0.6); expect(c.x).toBeGreaterThan(14); /* past the corner of the block and on */ }, 60000);
});

describe("along a wall, whichever way the house is turned", () => {
  /* 36 directions, three lines each (through the middle and 3 m to either side), all that do not come nearly square on to a face. Before: 30 to 56 of 60 such runs at a turned house ended held on the wall with the keys down; a house on the square held none. */
  const slantRuns = (E, yaw, sp) => { const T = E.THREE, ph = world(E), m = new T.Mesh(new T.BoxGeometry(9, 8, 9)); m.position.set(0, 4, 0); m.rotation.y = yaw; m.userData.solid = true; ph.add(m); const c = Math.cos(yaw), sn = Math.sin(yaw); let held = 0, runs = 0, nearest = 9, jolt = 0;
    for (let k = 0; k < 36; k++) { const th = (k / 36) * Math.PI * 2 + 0.02; let off = (((th + yaw) % (Math.PI / 2)) + Math.PI / 2) % (Math.PI / 2); off = Math.min(off, Math.PI / 2 - off); if (off < 0.35) continue;
      for (const o of [-3, 0, 3]) { const dx = Math.cos(th), dz = Math.sin(th), b = ph.body(-dx * 12 - dz * o, 0, -dz * 12 + dx * o); b.onGround = true; runs++; let lx = b.x, lz = b.z, st = 0, px = b.x, pz = b.z;
        for (let i = 0; i < 420; i++) { ph.move(b, 1 / 60, dx * sp, dz * sp); const lxx = b.x * c - b.z * sn, lzz = b.x * sn + b.z * c, g = Math.abs(lxx) < 4.5 && Math.abs(lzz) < 4.5 ? -1 : Math.hypot(Math.max(Math.abs(lxx) - 4.5, 0), Math.max(Math.abs(lzz) - 4.5, 0)); if (g < nearest) nearest = g; jolt = Math.max(jolt, Math.hypot(b.x - px, b.z - pz)); px = b.x; pz = b.z;
          if (i % 30 === 29) { if (Math.hypot(b.x - lx, b.z - lz) < 0.25 && b.x * dx + b.z * dz < 8) st++; lx = b.x; lz = b.z; } if (b.x * dx + b.z * dz > 9) break; } if (st) held++; } }
    return { held, runs, nearest: +nearest.toFixed(3), jolt: +jolt.toFixed(3) }; };
  it("a body run at a turned house at a slant goes along its wall and on past it: never held, never into the wall, never thrown about", async () => { const E = await loadEngine();
    for (const yaw of [0, 0.12, 0.4, 0.785, 1.45, 2.3]) for (const sp of [4, 7, 11.2]) { const R = slantRuns(E, yaw, sp), at = `turned ${yaw} at ${sp} m/s: ${JSON.stringify(R)}`; expect(R.runs, at).toBeGreaterThan(30); expect(R.held, at).toBe(0); expect(R.nearest, at).toBeGreaterThan(0.19); expect(R.jolt, at).toBeLessThan(sp / 60 + 0.12); } }, 160000);
});

describe("a roof is not a place to stand", () => {
  const house = (E, ph) => { const T = E.THREE, g = new T.Group(), wall = new T.Mesh(new T.BoxGeometry(6, 3, 6)); wall.position.y = 1.5; g.add(wall); const r1 = new T.Mesh(new T.BoxGeometry(5.2, 0.2, 6.4)); r1.position.set(-1.62, 4.4, 0); r1.rotation.z = 0.87; g.add(r1); const r2 = r1.clone(); r2.position.x = 1.62; /* the eaves hang over the walls, as eaves do */ r2.rotation.z = -0.87; g.add(r2); g.userData.solid = true; ph.add(g); };
  it("a body that comes down on a steep roof slides off it to the ground: it is not caught on the eaves, and not left standing on the ridge", async () => { const E = await loadEngine(), ph = world(E); house(E, ph);
    for (const x of [1.2, -1.6, 0.2, 0, -0.15, 2.6]) { const b = ph.body(x, 9, 0.3); for (let i = 0; i < 420; i++) ph.move(b, 1 / 60, 0, 0); expect(b.y, `dropped at x ${x}: ends at ${b.x.toFixed(2)}, ${b.y.toFixed(2)}`).toBeLessThan(0.05); expect(Math.abs(b.x)).toBeGreaterThan(3.3); } }, 60000);
  it("a flat roof and a crate's lid are still stood on", async () => { const E = await loadEngine(), T = E.THREE, ph = world(E), f = new T.Mesh(new T.BoxGeometry(6, 3, 6)); f.position.set(0, 1.5, 0); f.userData.solid = true; ph.add(f); const b = ph.body(0.4, 9, 0.2); for (let i = 0; i < 300; i++) ph.move(b, 1 / 60, 0, 0); expect(b.y).toBeCloseTo(3, 1); expect(b.onGround).toBe(true); }, 60000);
});

describe("a jump is forgiving in third person too", () => {
  const rig = (E, ph, o = {}) => { const T = E.THREE, st = { wx: 0, wz: 0, held: new Set(), hit: new Set() }, input = { look: () => ({ x: 0, y: 0 }), walk: () => ({ x: st.wx, z: st.wz }), down: (c) => st.held.has(c), hit: (c) => { const h = st.hit.has(c); st.hit.delete(c); return h; } }; const camera = new T.PerspectiveCamera(60, 1.6, 0.1, 500), ctl = E.kit.controller({ camera, physics: ph, input, wallClimb: false, climb: false, ...o }); return { ctl, st }; };
  it("a jump pressed a moment after the ledge is left still happens (coyote time), and one pressed a moment before landing happens on landing (buffer)", async () => { const E = await loadEngine(), ph = world(E); ph.add(0, 0, 0, 10, 2, 10);
    { const { ctl, st } = rig(E, ph), b = ctl.body; ctl.place ? ctl.place(4, 2, 0) : Object.assign(b, { x: 4, y: 2, z: 0 }); b.onGround = true; st.wx = 1; let left = -1, jumped = false; for (let i = 0; i < 120 && !jumped; i++) { if (left >= 0 && i - left === 3) st.hit.add("Space"); ctl.update(1 / 60); if (left < 0 && !b.onGround) left = i; if (left >= 0 && i - left >= 3 && b.vy > 3) jumped = true; } expect(left, "the body left the ledge").toBeGreaterThan(0); expect(jumped, "a jump three frames after the ledge").toBe(true); }
    { const { ctl, st } = rig(E, ph), b = ctl.body; Object.assign(b, { x: 20, y: 1.1, z: 0, vy: -3 }); b.onGround = false; let pressed = false, rose = false, landed = false; for (let i = 0; i < 120 && !rose; i++) { if (!pressed && b.y < 0.35) { st.hit.add("Space"); pressed = true; } ctl.update(1 / 60); if (b.onGround) landed = true; if (pressed && b.vy > 3) rose = true; } expect(pressed).toBe(true); expect(rose, "the early press is kept and used on landing").toBe(true); } }, 60000);
  it("on a step the figure rises over a few frames while the body is already there (no pop of 0.45 m in one frame)", async () => { const E = await loadEngine(), T = E.THREE, ph = world(E); ph.add(25, 0, 0, 44, 0.45, 8); const fig = { group: new T.Group(), animate() {}, act() {} }, { ctl, st } = rig(E, ph, { character: fig }), b = ctl.body; b.onGround = true; st.wx = 1; let jump = 0, prev = 0, up = false; for (let i = 0; i < 90; i++) { ctl.update(1 / 60); const y = fig.group.position.y; jump = Math.max(jump, y - prev); prev = y; if (b.y > 0.44) up = true; } expect(up).toBe(true); expect(fig.group.position.y).toBeCloseTo(0.45, 1); expect(jump).toBeLessThan(0.2); }, 60000);
});
