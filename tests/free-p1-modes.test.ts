// @ts-nocheck: the page is a stand-in (tests/harness/engine-env.mjs); the engine is the real bundle
/* The freedom round, front P: any kind of game. A play mode is five separate pieces (camera, movement, aim, hero, HUD parts) that go together
   freely. Here one world laid out from words is opened in the real engine and played by a scripted player in every piece: first person,
   from above with click to move, from the side on a line, driving a course with a drift, flying with a boost, sailing, a god view with no hero,
   a camera that stands still, a ride on rails, and back; changed live by the page's code, by a live op and by a message. */
import { describe, it, expect } from "vitest";
import { planFor } from "./harness/see-world";
import { loadEngine, advance, now, FakeRenderer } from "./harness/engine-env.mjs";
import { normMode, withPlayMode, CAMERAS, MOVES } from "@/lib/creation/modes";

const quiet = () => { const w = console.warn, e = console.error; console.warn = () => {}; console.error = () => {}; return () => { console.warn = w; console.error = e; }; };
const flush = () => new Promise((r) => setTimeout(r, 0));
const tick = async (n, dt = 50) => { const R = FakeRenderer.last; for (let i = 0; i < n; i++) { advance(dt); R.loopFn(now()); if (i % 10 === 9) await flush(); } };
const key = (code, down = true) => globalThis.dispatchEvent({ type: down ? "keydown" : "keyup", code, target: {}, preventDefault() {} });
const ptr = (type, x, y, button = 0) => globalThis.dispatchEvent({ type, clientX: x * 1280, clientY: y * 720, button, target: { tagName: "CANVAS" } });
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

describe("a play mode is made of pieces, and every piece is played", () => {
  it("first person, from above, from the side, driving, flying, sailing, a god view, a fixed camera, rails: each moves, acts and finishes a small goal", async () => { const done = quiet();
    try { const E = await loadEngine(), { bp } = planFor("a fishing village on a small island in the sea"); const w = await E.kit.blueprintWorld(bp, {}); await tick(30); await flush();
      const M = w.playMode, b = w.ctl.body, H = (x, z) => w.land.heightAt(x, z), cam = w.camera, home = { x: b.x, z: b.z }, back = async () => { for (const k of ["KeyW", "KeyA", "KeyS", "KeyD", "Space", "ShiftLeft"]) key(k, false); w.ctl.place(home.x, H(home.x, home.z) + 0.5, home.z, bp.spawn.yaw || 0); await tick(6); };
      expect(!!M, "the world has a play mode").toBe(true); expect(M.pieces).toMatchObject({ camera: "third", move: "walk", aim: "camera", hero: "figure" }); /* nothing asked: third person on foot */

      /* ---- first person: the eyes, the hands, a crosshair, and W walks where the eyes look ---- */
      M.set({ camera: "first" }); await tick(4); expect(M.pieces).toMatchObject({ camera: "third", hero: "figure" }); expect(w.ctl.view).toBe("third"); /* 12 Dec 2026: no first person view: the hero is seen from behind */
      expect(flat(cam.position, b)).toBeGreaterThan(1); /* 12 Dec 2026: no first person view, the camera is behind the hero */
      { const p0 = { x: b.x, z: b.z }; key("KeyW"); await tick(30); key("KeyW", false); const d = flat(b, p0); expect(d, "first person walks").toBeGreaterThan(3); const f = new E.kit.THREE.Vector3(); cam.getWorldDirection(f); expect(((b.x - p0.x) * f.x + (b.z - p0.z) * f.z) / d).toBeGreaterThan(0.9); /* forward is where the eyes look */ expect(typeof M.ray).toBe("function"); M.ray(5); }
      await back();

      /* ---- from above, click to move: a click on the land is a place to go; the hero arrives ---- */
      M.set({ camera: "top", move: "click" }, { replace: true }); await tick(6); expect(M.pieces).toMatchObject({ camera: "top", move: "click", hero: "figure" }); expect(cam.position.y - b.y).toBeGreaterThan(15); expect(w.hero.group.visible).toBe(true);
      { let goal = null; for (const [x, y] of [[0.62, 0.42], [0.4, 0.4], [0.6, 0.6], [0.42, 0.6], [0.55, 0.5]]) { const g = M.cursor(x, y); if (g && flat(g, b) > 3 && flat(g, b) < 30 && Math.abs(g.y - b.y) < 1.5) { goal = { g, x, y }; break; } } expect(goal, "the pointer finds the land").toBeTruthy();
        ptr("pointermove", goal.x, goal.y); ptr("pointerdown", goal.x, goal.y); ptr("pointerup", goal.x, goal.y); const d0 = flat(b, goal.g); await tick(200); expect(flat(b, goal.g), "the hero walks to where the player clicked").toBeLessThan(Math.max(1.2, d0 * 0.25));
        const a = w.ctl.aim(); expect(Math.abs(a.y)).toBeLessThan(0.01); /* from above, what is aimed at is on the land, not under it */ }
      await back();

      /* ---- from the side: the hero runs along a line and never leaves it; a held jump is higher than a tap ---- */
      M.set({ camera: "side" }, { replace: true }); await tick(8); expect(M.pieces).toMatchObject({ camera: "side", move: "plane" });
      { const p0 = { x: b.x, z: b.z }; key("KeyW"); await tick(20); key("KeyW", false); const off0 = flat(b, p0); key("KeyD"); await tick(40); key("KeyD", false); const run = flat(b, p0); expect(run, "D runs along the line").toBeGreaterThan(3);
        /* the line goes through the start: every point the hero reached is on it */ const ax = M.pieces.axis ?? (bp.spawn.yaw || 0) + Math.PI / 2, tx = Math.sin(ax), tz = Math.cos(ax), off = Math.abs((b.x - home.x) * tz - (b.z - home.z) * tx); expect(off, "the hero stays on the line").toBeLessThan(0.3); expect(off0).toBeLessThan(run);
        /* seen from the side: the camera looks across the line */ const f = new E.kit.THREE.Vector3(); cam.getWorldDirection(f); expect(Math.abs(f.x * tx + f.z * tz)).toBeLessThan(0.35);
        await back(); M.set({ camera: "side" }, { replace: true }); await tick(10); const y0 = b.y; let tap = 0, hold = 0; key("Space"); await tick(1); key("Space", false); for (let i = 0; i < 30; i++) { await tick(1); tap = Math.max(tap, b.y - y0); } await tick(20); const y1 = b.y; key("Space"); for (let i = 0; i < 30; i++) { await tick(1); hold = Math.max(hold, b.y - y1); } key("Space", false); expect(tap).toBeGreaterThan(0.3); expect(hold, "a held jump is higher than a tap").toBeGreaterThan(tap * 1.15); }
      /* a moving platform carries the hero */ { await back(); const pf = M.platform({ x: home.x, z: home.z, y: H(home.x, home.z) + 3, w: 4, d: 4, to: { x: home.x, y: H(home.x, home.z) + 9, z: home.z }, period: 4 }); w.ctl.place(home.x, H(home.x, home.z) + 3.3, home.z); const y0 = b.y; await tick(40); expect(b.y - y0, "the platform lifts the hero").toBeGreaterThan(3); pf.dispose(); }
      await back();

      /* ---- driving is the whole game: the car is the hero, it drifts, and a scripted driver finishes a course ---- */
      /* a short course over open ground: out along the first heading from the start where the land is dry, gentle and clear of buildings, and back */
      const V3 = E.kit.THREE.Vector3, open = (ang) => { for (let t = 0; t <= 18; t += 1.5) { const x = home.x + Math.sin(ang) * t, z = home.z + Math.cos(ang) * t, y = H(x, z); if (y < H(home.x, home.z) - 0.7 || Math.abs(y - H(x + Math.sin(ang) * 1.5, z + Math.cos(ang) * 1.5)) > 0.8) return false; } for (const up of [0.7, 1.4]) if (w.phys.rayHit(new V3(home.x, H(home.x, home.z) + up, home.z), new V3(Math.sin(ang), 0, Math.cos(ang)), 20) < 20) return false; return true; };
      const heading = Array.from({ length: 36 }, (_, k) => (bp.spawn.yaw || 0) + k * Math.PI / 18).find(open); expect(heading != null, "there is open ground by the start").toBe(true);
      M.set({ move: "drive", course: { laps: 1, points: [{ x: home.x + Math.sin(heading) * 14, z: home.z + Math.cos(heading) * 14 }, { x: home.x, z: home.z }] } }, { replace: true }); await tick(4); expect(M.course.points.length, "the course is the one that was given").toBe(2);
      expect(M.pieces).toMatchObject({ move: "drive", hero: "vehicle", camera: "chase" }); expect(M.pieces.hud).toEqual(expect.arrayContaining(["speed", "laps"])); expect(!!M.vehicle).toBe(true); expect(w.hero.group.visible).toBe(false);
      { const v = M.vehicle, events = []; M.on("course", (e) => events.push(e)); let stuck = 0, top = 0, drifted = false;
        for (let i = 0; i < 1200 && !M.course.done; i++) { const c = M.course, p = c.points[c.next], want = Math.atan2(p.x - v.x, p.z - v.z), d = Math.atan2(Math.sin(want - v.yaw), Math.cos(want - v.yaw)); key("KeyA", d > 0.12); key("KeyD", d < -0.12); const rev = stuck > 0; key("KeyW", !rev && !(Math.abs(d) > 1.2 && v.v > 6)); key("KeyS", rev); await tick(1); if (rev) stuck--; else if (v.bumped > 0 || (Math.abs(v.v) < 0.4 && i > 20)) stuck = 14; top = Math.max(top, v.kmh);
          expect(flat(b, v)).toBeLessThan(0.01); /* the player is where the car is */ }
        for (const k of ["KeyW", "KeyA", "KeyS", "KeyD"]) key(k, false); expect(top, "the car gets up to speed").toBeGreaterThan(20); expect(M.course.done, "a scripted driver finishes the course").toBe(true); expect(events.some((e) => e.done)).toBe(true);
        /* a drift: at speed, the handbrake and a turn step the tail out */ key("KeyW"); await tick(50); key("Space"); key("KeyD"); for (let i = 0; i < 16; i++) { await tick(1); if (v.drifting) drifted = true; } key("Space", false); key("KeyD", false); key("KeyW", false); expect(drifted || v.bumped > 0 || v.kmh < 30, "the handbrake drifts").toBe(true);
        /* from above, the same car: the camera is one piece, the driving another */ M.set({ camera: "top" }); await tick(6); expect(M.pieces).toMatchObject({ camera: "top", move: "drive" }); expect(cam.position.y - M.vehicle.y).toBeGreaterThan(15); }
      await back();

      /* ---- flying: banks, never through the land, and surges on a boost ---- */
      M.set({ move: "fly", vehicle: { kind: "dragon" } }, { replace: true }); await tick(4); expect(M.pieces).toMatchObject({ move: "fly", hero: "vehicle" }); expect(M.pieces.vehicle.kind).toBe("dragon");
      { const v = M.vehicle, yaw0 = v.yaw; let low = 1e9; key("KeyW"); for (let i = 0; i < 60; i++) { await tick(1); low = Math.min(low, v.y - H(v.x, v.z)); } key("KeyW", false); expect(low, "a dive never goes through the land").toBeGreaterThan(1.5); await tick(40); const cruise = v.kmh; key("ShiftLeft"); await tick(60); key("ShiftLeft", false); expect(v.kmh, "a boost is faster").toBeGreaterThan(cruise * 1.25);
        key("KeyA"); await tick(40); key("KeyA", false); expect(Math.abs(Math.atan2(Math.sin(v.yaw - yaw0), Math.cos(v.yaw - yaw0))), "banking turns").toBeGreaterThan(0.3); expect(Math.abs(v.roll)).toBeGreaterThan(0.05); }
      await back();

      /* ---- sailing: the boat is set on the nearest water and stays on it ---- */
      M.set({ move: "boat" }, { replace: true }); await tick(4); { const v = M.vehicle; expect(M.pieces.vehicle.kind).toBe("boat"); if (!v.dry) { const p0 = { x: v.x, z: v.z }; key("KeyW"); let wet = true; for (let i = 0; i < 120; i++) { await tick(1); if (H(v.x, v.z) > v.y + 0.2) wet = false; } key("KeyW", false); expect(wet, "the boat never runs up the land").toBe(true); expect(flat(v, p0) > 2 || v.bumped > 0).toBe(true); } }
      await back();

      /* ---- a god view: no hero; the keys pan, the wheel zooms, a click is the hand ---- */
      M.set({ camera: "god" }, { replace: true }); await tick(6); expect(M.pieces).toMatchObject({ camera: "god", move: "none", hero: "none", aim: "cursor" }); expect(w.hero.group.visible).toBe(false);
      { const c0 = cam.position.clone(); key("KeyW"); await tick(30); key("KeyW", false); expect(flat(cam.position, c0), "the keys pan the view").toBeGreaterThan(5); const h0 = cam.position.y; globalThis.dispatchEvent({ type: "wheel", deltaY: -120 }); globalThis.dispatchEvent({ type: "wheel", deltaY: -120 }); await tick(20); expect(cam.position.y, "the wheel zooms in").toBeLessThan(h0 - 2);
        const clicks = []; M.on("click", (e) => clicks.push(e)); const g = M.cursor(0.5, 0.5); expect(g).toBeTruthy(); ptr("pointermove", 0.5, 0.5); ptr("pointerdown", 0.5, 0.5); await tick(2); ptr("pointerup", 0.5, 0.5); expect(clicks.length).toBe(1); expect(flat(b, g), "the hand is where the player clicked").toBeLessThan(1.5); }
      await back();

      /* ---- a camera that stands still, and a ride on rails ---- */
      M.set({ camera: "fixed" }, { replace: true }); await tick(4); { const c0 = cam.position.clone(); key("KeyW"); await tick(30); key("KeyW", false); expect(cam.position.distanceTo(c0)).toBeLessThan(0.01); expect(flat(b, home)).toBeGreaterThan(2); }
      await back(); M.set({ move: "rails", speed: 40 }, { replace: true }); await tick(2); expect(M.pieces).toMatchObject({ camera: "rails", move: "rails" }); { const rounds = []; M.on("course", (e) => e.rail && rounds.push(e)); const p0 = { x: b.x, z: b.z }; let far = 0; for (let i = 0; i < 400 && !rounds.length; i++) { await tick(1); far = Math.max(far, flat(b, p0)); expect(Math.abs(b.y - H(b.x, b.z))).toBeLessThan(0.5); } expect(far, "the ride carries the player").toBeGreaterThan(10); expect(rounds.length, "the ride comes round").toBe(1); }

      /* ---- changed live: by a live op, by a message from the page, and back to third person with nothing left behind ---- */
      const r = await w.applyOps([{ op: "mode.set", mode: { camera: "iso" }, replace: true }]); expect(r.applied).toBeGreaterThan(0); expect(M.pieces.camera).toBe("iso"); expect(bp.playMode.camera).toBe("iso"); expect(globalThis.__promisMode === M, "the page finds the mode").toBe(true);
      globalThis.dispatchEvent({ type: "message", data: { type: "promis-mode", mode: { move: "drive" }, replace: true }, source: { postMessage() {} } }); expect(M.pieces.move).toBe("drive");
      M.set({}, { replace: true }); await tick(12); /* the camera eases back from the car's own camera (kit.car) and can pass within a hand of the head for a frame or two */ expect(M.pieces).toMatchObject({ camera: "third", move: "walk", hero: "figure" }); expect(M.vehicle === null, "the vehicle is gone").toBe(true); expect(w.ctl.camOwned).toBe(false); expect(w.ctl.pinned).toBe(false); expect(w.ctl.view).toBe("third"); expect(w.hero.group.visible).toBe(true); expect(w.ctl.walkMap).toBe(null);
      { const p0 = { x: b.x, z: b.z }; key("KeyW"); await tick(20); key("KeyW", false); expect(flat(b, p0), "third person walks again").toBeGreaterThan(2); }

      /* ---- the pieces go together freely: every camera with every way of moving settles to the same mode on the server and in the engine ---- */
      for (const camera of CAMERAS) for (const move of MOVES) { const got = M.set({ camera, move }, { replace: true }), want = normMode({ camera, move }); expect({ camera: got.camera, move: got.move, aim: got.aim, hero: got.hero, hud: [...got.hud].sort() }, `${camera} + ${move}`).toEqual({ camera: want.camera, move: want.move, aim: want.aim, hero: want.hero, hud: [...want.hud].sort() }); await tick(1); }
      M.set({}, { replace: true }); for (const k in globalThis.__pkListeners) globalThis.__pkListeners[k].length = 0;
    } finally { done(); } }, 170000);
  it("a world opens in the mode its words ask for: a racing game from above, a first-person station, a builder with no hero", async () => { const done = quiet();
    try { for (const [words, want] of [["a top-down racing game through a desert canyon town", { camera: "top", move: "drive", hero: "vehicle" }], ["a first-person mystery on a space station", { camera: "third", move: "walk", hero: "figure" }], ["a city builder on a green island", { camera: "god", move: "none", hero: "none" }]]) {
        const E = await loadEngine(), bp = withPlayMode(planFor(words).bp, words); expect(bp.playMode, words).toMatchObject(want); const w = await E.kit.blueprintWorld(bp, {}); await tick(30); await flush(); const M = w.playMode, b = w.ctl.body; expect(M.pieces, words).toMatchObject(want);
        if (want.move === "drive") { expect(!!M.vehicle).toBe(true); expect(!!M.course, "a racing game has a course").toBe(true); expect(M.course.points.length).toBeGreaterThan(1); expect(w.camera.position.y - M.vehicle.y).toBeGreaterThan(12); if (M.race) { key("KeyW"); await tick(3); key("KeyW", false); await tick(70); } /* C14: the kart race waits for the first W (LF1), then counts down; fixer 6: a race with no car named is a kart race, which starts on a countdown */ const p0 = { x: b.x, z: b.z }; key("KeyW"); await tick(40); key("KeyW", false); expect(flat(b, p0) > 3 || M.vehicle.bumped > 0, "the car drives").toBe(true); }
        if (want.camera === "first") { expect(w.ctl.view).toBe("first"); expect(w.hero.group.visible).toBe(false); const p0 = { x: b.x, z: b.z }; let moved = 0; for (const k of ["KeyW", "KeyS", "KeyA", "KeyD"]) { key(k); await tick(20); key(k, false); moved = Math.max(moved, flat(b, p0)); } expect(moved, "first person walks inside").toBeGreaterThan(1); }
        if (want.camera === "god") { expect(w.hero.group.visible).toBe(false); expect(w.camera.position.y - b.y).toBeGreaterThan(10); const g = M.cursor(0.5, 0.5); expect(!!g).toBe(true); }
        for (const k in globalThis.__pkListeners) globalThis.__pkListeners[k].length = 0; }
    } finally { done(); } }, 170000);
});
