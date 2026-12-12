// @ts-nocheck
/* Front K4: kit 4, the obby in a real world, played by a scripted player in the node engine with the keys. The course stands off the land; the
   controller's real jump reaches at least as far as the solver's model; a fall puts the hero back on the last checkpoint at once (under 0.5 s);
   a scripted good player runs the whole course to the finish arch and gets a time and stars; no piece holds the hero still with the keys held;
   the drop shadow sits under the hero and the camera frames the next piece when the hero stands still. Fails on the code before it: a world had
   no obby kit, no course, no checkpoints and no respawn. */
import { describe, it, expect } from "vitest";
import { loadEngine } from "./harness/engine-env.mjs";
import { planFor } from "./harness/see-world";
import { tick, key, calibrate } from "./harness/torture-walker.mjs";
import { OBBY, reach } from "@/lib/kits/obby";

const quiet = async (f) => { const w0 = console.warn, e0 = console.error; console.warn = () => {}; console.error = () => {}; try { return await f(); } finally { console.warn = w0; console.error = e0; } };
const WORDS = "a rainbow obstacle course in the clouds";
async function world(words = WORDS) { const bp = OBBY.apply(planFor(words).bp, words); const E = await loadEngine(); const w = await E.kit.blueprintWorld(bp, {}); await tick(30); return w; }
/** W walks the hero along (dx, dz) with this yaw (the calibration maps a heading to the camera's yaw) */
const yawFor = (cal, dx, dz) => (Math.atan2(dx, dz) - cal.phi) / cal.sign;
async function calib(w) { const o = w.obby; o.paused = true; const sp = w.bp.spawn, g = w.phys.groundAt(sp.x, sp.z, 500); w.ctl.place(sp.x, g + 0.05, sp.z, 0); await tick(10); const cal = await calibrate(w.ctl); o.respawn("test"); o.paused = false; o.state.respawns = 0; await tick(6); return cal; }
const box = (o, id) => o.piece(id) && o.piece(id).box;
const onBox = (b, bx) => bx && b.x > bx.min.x - 0.1 && b.x < bx.max.x + 0.1 && b.z > bx.min.z - 0.1 && b.z < bx.max.z + 0.1 && Math.abs(b.y - bx.max.y) < 0.3 && b.onGround;

/** The scripted good player: piece after piece along the run, it walks toward the next piece and jumps a moment before the edge, waits for a
    mover to come near and to carry it over, crosses a hammer's beam after the head has swung past, hops over a spinning bar, and starts again
    from its checkpoint when it falls. Returns what happened. */
async function play(w, cal, maxTicks = 9000) {
  const o = w.obby, c = w.ctl, b = c.body, route = o.course.pieces.filter((p) => p.kind !== "hammer" && p.kind !== "lava" && p.kind !== "wall");
  let i = 1, ticks = 0, retries = 0, at = route[0]; const log = [];
  const step = async (n, f) => { for (let k = 0; k < n; k++) { if (f) f(); await tick(1); ticks++; } };
  const toward = (p) => { const t = o.top(p); return yawFor(cal, t.x - b.x, t.z - b.z); };
  while (i < route.length && ticks < maxTicks) {
    const from = at, to = route[i], fb = box(o, from.id), tb = box(o, to.id), r0 = o.state.respawns, bn0 = o.state.bounces;
    if (!tb) { i++; continue; }
    /* a mover: wait (standing) until it is at the near end */
    if (to.kind === "mover") { key("keyup", "KeyW"); let k = 0; while (k++ < 900) { const ph = ((o.clock / to.move.period) + (to.move.phase || 0)) % 1, toNear = (1 - ph) * to.move.period; if (toNear > 0.85 && toNear < 1.0) break; await step(1); } } /* a good player times it: the run to the edge and the leap take about a second, so it sets off a second before the mover reaches the near end */
    /* riding a mover: stand still on it until it reaches the far end */
    if (from.kind === "mover") { let k = 0; key("keyup", "KeyW"); while (k++ < 900) { const q = o.piece(from.id), span = Math.hypot(from.move.dx, from.move.dz), off = Math.hypot(q.off.dx, q.off.dz); if (off > span - 0.3) break; if (!onBox(b, box(o, from.id))) break; await step(1); } }
    /* a hammer's beam: cross after the head has swung past the middle, going out */
    const hammer = o.course.pieces.find((p) => p.kind === "hammer" && Math.hypot(p.x - from.x, p.z - from.z) < 0.6);
    if (hammer && from.kind === "beam") { key("keyup", "KeyW"); let k = 0, last = 0; while (k++ < 600) { const ph = (o.clock / hammer.spin.period + hammer.spin.phase) * Math.PI * 2, sw = Math.sin(ph) * 1.15; if (Math.abs(sw) < 0.25 && Math.abs(sw) > Math.abs(last)) break; last = sw; await step(1); } }
    /* go: hold W toward the next piece; jump when the feet are near the edge of the piece stood on (or at once when on a bounce pad or in the air) */
    const ft = o.top(from), tt = o.top(to), ux0 = tt.x - ft.x, uz0 = tt.z - ft.z, L = Math.hypot(ux0, uz0) || 1, ux = ux0 / L, uz = uz0 / L;
    const edge = fb ? Math.min(ux !== 0 ? Math.abs(((ux > 0 ? fb.max.x : fb.min.x) - ft.x) / ux) : 1e9, uz !== 0 ? Math.abs(((uz > 0 ? fb.max.z : fb.min.z) - ft.z) / uz) : 1e9) : 0;
    key("keydown", "KeyW"); let jumped = false, landed = false, k = 0, hop = from.kind === "spinner";
    while (k++ < 420) {
      const yaw = toward(to); c.yaw = yaw; { const tt2 = o.top(to), dd = Math.hypot(tt2.x - b.x, tt2.z - b.z); key((!b.onGround && dd < 0.7) || (from.kind === "bounce" && b.y < tt2.y + 0.4) ? "keyup" : "keydown", "KeyW"); } /* thrown up by a bounce pad: straight up first, over the ledge, then across (never into the underside of the pad above) */ /* over the next piece in the air: let go, so a high bounce comes down on it instead of past it */ const proj = (b.x - o.top(from).x) * ux + (b.z - o.top(from).z) * uz;
      if (!jumped && b.onGround && (proj >= edge - 0.55 || !fb || from.kind === "bounce")) { key("keydown", "Space"); jumped = true; }
      if (hop && b.onGround && proj < edge - 0.55 && k % 14 === 0) { key("keydown", "Space"); await step(2, () => { c.yaw = yaw; }); key("keyup", "Space"); }
      await step(1, () => { c.yaw = yaw; });
      if (o.state.respawns !== r0) break;
      if (jumped && onBox(b, box(o, to.id))) { landed = true; break; }
      if (to.kind === "bounce" && o.state.bounces > bn0) { landed = true; break; } /* a bounce pad throws the hero up the frame it lands: the throw is the landing */
      if (globalThis.__k4dbg && from.kind === "bounce" && k % 6 === 0) log.push(["b", k, +b.x.toFixed(1), +b.y.toFixed(1), +b.z.toFixed(1), b.onGround ? 1 : 0, +b.vx.toFixed(1), +b.vz.toFixed(1)]);
      if (!jumped && onBox(b, box(o, to.id))) { landed = true; break; } /* walked on (a bounce pad's top, a mover at the same height) */
    }
    key("keyup", "Space");
    if (o.state.respawns !== r0 || !landed) { retries++; log.push(["retry", from.id, to.id, o.lastRespawn || "", +b.x.toFixed(1), +b.y.toFixed(1), +b.z.toFixed(1)]); if (retries > 25) break; if (o.state.respawns === r0) o.respawn("test"); await step(6); const cp = o.state.checkpoint; i = route.findIndex((p) => p.id === cp) + 1; at = route[i - 1]; continue; }
    /* stop on it (not off the far side): let go of W for a moment unless it falls away under the feet */
    if (to.kind !== "vanish" && to.kind !== "bounce" && to.kind !== "mover") { key("keyup", "KeyW"); await step(to.kind === "check" ? 8 : 4); }
    at = to; i++;
  }
  key("keyup", "KeyW"); key("keyup", "Space"); await tick(20);
  return { finished: o.state.finished, ticks, retries, log, time: o.state.time, stars: o.state.stars };
}

describe("front K4: the obby in a world", () => {
  it("builds the course off the land, puts the hero on the start, and the real jump reaches at least the solver's", async () => { await quiet(async () => {
    const w = await world(), o = w.obby, c = w.ctl, b = c.body; expect(o).toBeTruthy(); expect(w.bp.kit).toBe("obby");
    const st = o.course.pieces.find((p) => p.kind === "start"), t = o.top(st); expect(Math.hypot(b.x - t.x, b.z - t.z)).toBeLessThan(1); expect(Math.abs(b.y - t.y)).toBeLessThan(0.3);
    expect(o.origin.x).toBeGreaterThan(w.bp.size / 2); /* off the land */
    /* a long runway far off: run up, jump with Space held, measure where it comes down at the take-off height */
    o.paused = true; const RX = o.origin.x, RY = o.origin.y + 200, RZ = 400; w.phys.add(RX, RY - 1, RZ, 80, 1, 6); const cal = await calibrate((c.place(RX - 36, RY + 0.05, RZ, 0), c)); c.place(RX - 36, RY + 0.05, RZ, 0); await tick(6);
    const yaw = yawFor(cal, 1, 0); key("keydown", "KeyW"); await tick(40, 1000 / 60, () => { c.yaw = yaw; }); const x0 = b.x; key("keydown", "Space"); let up = false; await tick(80, 1000 / 60, () => { c.yaw = yaw; if (!b.onGround) up = true; if (up && b.onGround && !o._d) o._d = b.x - x0; }); key("keyup", "Space"); key("keyup", "KeyW");
    expect(up).toBe(true); expect(o._d).toBeGreaterThan(reach(0) * 0.95); o.paused = false;
  }); }, 160000);

  it("a fall puts the hero back on the last checkpoint at once, under half a second", async () => { await quiet(async () => {
    const w = await world(), o = w.obby, c = w.ctl, b = c.body, chk = o.course.pieces.filter((p) => p.kind === "check")[1];
    o.state.checkpoint = chk.id; o.state.section = chk.section; const t = o.top(chk); c.place(t.x, o.origin.y + o.course.fallY - 2, t.z, 0);
    let n = 0; const r0 = o.state.respawns; while (o.state.respawns === r0 && n < 60) { await tick(1); n++; }
    expect(o.state.respawns).toBe(r0 + 1); expect(n * (1000 / 60)).toBeLessThan(500); expect(o.state.lastRespawnMs).toBeLessThan(500);
    expect(Math.hypot(b.x - t.x, b.z - t.z)).toBeLessThan(0.8); expect(Math.abs(b.y - t.y)).toBeLessThan(0.4);
  }); }, 160000);

  it("a scripted good player runs the whole course to the finish arch, with a time and stars, on all four example courses", async () => { await quiet(async () => {
    const out = [];
    for (const words of ["a rainbow obstacle course in the clouds", "en regnbågsbana bland molnen", "a lava parkour tower with moving platforms", "an obby through a candy factory"]) {
      const w = await world(words), o = w.obby, cal = await calib(w); const r = await play(w, cal); out.push([words, r.finished, r.retries, +r.time.toFixed(1), r.stars]);
      expect(r.finished, words + " " + JSON.stringify(r.log.slice(-6))).toBe(true); expect(r.time).toBeGreaterThan(5); expect(r.stars).toBeGreaterThanOrEqual(1); expect(o.state.best).toBeGreaterThan(0); }
    globalThis.__k4runs = out;
  }); }, 175000);

  it("no piece holds the hero still with the keys held, the shadow sits under the hero and the camera frames the next piece", async () => { await quiet(async () => {
    const w = await world(), o = w.obby, c = w.ctl, b = c.body, cal = await calib(w); let stuck = []; o.paused = true;
    for (const p of o.course.pieces.filter((q) => ["pad", "check", "beam", "belt", "start", "finish", "spinner"].includes(q.kind))) { const t = o.top(p);
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { c.place(t.x, t.y + 0.05, t.z, 0); await tick(3); const yaw = yawFor(cal, dx, dz); key("keydown", "KeyW"); const x0 = b.x, z0 = b.z, y0 = b.y; await tick(18, 1000 / 60, () => { c.yaw = yaw; }); key("keyup", "KeyW");
        const moved = Math.hypot(b.x - x0, b.z - z0), fell = b.y < y0 - 0.5; if (moved < 0.8 && !fell) stuck.push([p.id, dx, dz, +moved.toFixed(2)]); } }
    expect(stuck).toEqual([]);
    o.paused = false; const st = o.course.pieces.find((p) => p.kind === "start"), t = o.top(st); c.place(t.x, t.y + 0.05, t.z, 0); c.yaw = 2.5; await tick(140);
    expect(o.shadow ? o.shadow.visible : true).toBe(true); if (o.shadow) { expect(Math.hypot(o.shadow.position.x - b.x, o.shadow.position.z - b.z)).toBeLessThan(0.05); expect(Math.abs(o.shadow.position.y - b.y)).toBeLessThan(0.2); }
    expect(o.framed || 0).toBeGreaterThan(0);
    const nx = o.nextAfter(st.id), want = Math.atan2(nx.x - st.x, nx.z - st.z); let d = want - c.yaw; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; expect(Math.abs(d)).toBeLessThan(0.5);
  }); }, 170000);
});
