// @ts-nocheck
/* FEEL-C2, horror: the lift is one car per building, owned by the play. In co-op the host's play moves it for everyone (any player's E moves
   it, the guest's car follows the host's), threats wait at its door, call it, step on and ride it (no jump between floors), and the lift has
   its own sound: a clunk at the start, a hum while it rides, a ding at the stop, the doors. Fails on the code before it: the car lived only
   in each player's own world and threats changed floors in one jump. */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import fs from "node:fs";
import { makeHorror } from "@/lib/kits/horror";
import { loadEngine } from "./harness/engine-env.mjs";
import { planFor } from "./harness/see-world";
import { tick } from "./harness/torture-walker.mjs";
import { HORROR } from "@/lib/kits/horror";
import { kitSound } from "./harness/sound-kit";

const K = () => new Function(fs.readFileSync("engine/src/99990h-horror.js", "utf8") + "; return { pkHorrorSim, pkHorrorBot, pkHorrorNet, PK_HZ };")();
const SESSION = () => new Function("performance", "crypto", "console", `${fs.readFileSync("engine/src/99999f-session.js", "utf8")}\nreturn { pkSessionCore };`)({ now: () => 0 }, globalThis.crypto, console);
const hub = () => { const nodes = new Map(), q = []; return { transport() { let me = null; return { start(m, cb) { me = m; cb.onRoom(m.room); for (const [id, n] of [...nodes]) { n.onPeer(m.id); cb.onPeer(id); } nodes.set(m.id, cb); }, send(to, msg) { const s = JSON.stringify(msg), from = me.id; q.push(() => { const n = nodes.get(to); if (n && nodes.has(from)) n.onMessage(from, JSON.parse(s)); }); }, stop() { nodes.delete(me.id); for (const n of nodes.values()) n.onLeave(me.id); } }; }, flush() { while (q.length) q.shift()(); } }; };
const LAB = "an abandoned research lab on two floors where we collect samples before it finds us";
const quiet = async (f) => { const w0 = console.warn, e0 = console.error; console.warn = () => {}; console.error = () => {}; try { return await f(); } finally { console.warn = w0; console.error = e0; } };

describe("FEEL-C2: the shared horror lift", () => {
  it("a threat waits at the door, calls the car, rides it up (no jump), and the car is the play's own", () => {
    const E = K();
    for (const seed of [1, 2, 3]) { const H = makeHorror({}, LAB, { seed }), S = E.pkHorrorSim({ horror: H, seed, players: ["a"] }), FH = H.floorH;
      expect(S.lift).toBeTruthy(); const L = S.lift;
      /* the car goes up first, so the threat below must call it down */
      expect(S.callLift(1)).toBe(true); for (let i = 0; i < 200 && (L.moving || L.at !== 1); i++) S.step(0.05); expect(L.at).toBe(1);
      const p = S.players[0]; p.hidden = "x"; /* out of the way */
      const th = S.threats[0]; th.P = { ...th.P, sight: 0, hear: 0 };
      const low = H.cells[L.cells[0]], nb = H.cells.find((c) => c.f === 0 && c.kind !== "stair" && Math.abs(c.cx - low.cx) + Math.abs(c.cz - low.cz) === 1 && H.edges.some((e) => !e.vent && ((e.a === c.id && e.b === low.id) || (e.b === c.id && e.a === low.id))));
      expect(nb).toBeTruthy(); const up = H.cells.find((c) => c.f === 1 && c.kind === "hall");
      th.x = nb.x; th.z = nb.z; th.y = 0; th.state = "hunt"; th.target = { x: up.x, y: up.y, z: up.z }; th.path = [];
      let worst = 0, last = th.y, rode = false, rides0 = L.rides, waited = 0;
      for (let i = 0; i < 1200 && th.y < FH - 0.01; i++) { if (th.state !== "hunt") { th.state = "hunt"; th.target = { x: up.x, y: up.y, z: up.z }; } S.step(0.05); worst = Math.max(worst, Math.abs(th.y - last)); last = th.y; if (th.ride) rode = true; if (L.at !== 0 && th.y === 0) waited++; }
      expect(th.y).toBeCloseTo(FH, 2); expect(rode).toBe(true); expect(worst).toBeLessThan(0.2); expect(L.rides - rides0).toBeGreaterThanOrEqual(2); expect(waited).toBeGreaterThan(0);
      expect(S.maxStill).toBeLessThan(3); }
  });

  it("co-op: a guest's E moves the one car on the host, and the guest's car follows the host's", () => {
    const E = K(), C = SESSION(), Hb = hub(); const hs = C.pkSessionCore({ transport: Hb.transport(), id: "aaaaaaaaaaaa", name: "Host" }), gs = C.pkSessionCore({ transport: Hb.transport(), id: "bbbbbbbbbbbb", name: "Guest" });
    hs.join("world"); gs.join("world"); Hb.flush(); expect(hs.host).toBe(true);
    const H = makeHorror({}, LAB, { seed: 9 }), hostSim = E.pkHorrorSim({ horror: H, seed: 9, players: ["aaaaaaaaaaaa"] }), guestSim = E.pkHorrorSim({ horror: H, seed: 9, players: ["bbbbbbbbbbbb"], mirror: true });
    for (const s of [hostSim, guestSim]) s.threats.length = 0; /* only the players call the car here */
    const hn = E.pkHorrorNet(hostSim, hs, "aaaaaaaaaaaa"), gn = E.pkHorrorNet(guestSim, gs, "bbbbbbbbbbbb"); hn.join("bbbbbbbbbbbb");
    const run = (n) => { for (let i = 0; i < n; i++) { hostSim.step(0.05); guestSim.step(0.05); hn.update(0.05); gn.update(0.05); Hb.flush(); } };
    expect(gn.act("lift", { to: 1, a: 1 })).toBe(true); Hb.flush(); expect(hostSim.lift.moving).toBe(true); expect(hostSim.lift.to).toBe(1);
    run(10); expect(Math.abs(guestSim.lift.y - hostSim.lift.y)).toBeLessThan(0.4); expect(guestSim.lift.moving).toBe(true);
    run(120); expect(hostSim.lift.at).toBe(1); expect(guestSim.lift.at).toBe(1); expect(guestSim.over).toBe(false); expect(guestSim.left).toBeGreaterThan(100); expect(guestSim.lift.y).toBeCloseTo(hostSim.lift.y, 2);
    /* the host calls it down: the guest's car goes down too, with no call of its own */
    expect(hn.act("lift", { to: 0, a: 1 })).toBe(true); run(140); expect(hostSim.lift.at).toBe(0); expect(guestSim.lift.at).toBe(0); expect(guestSim.lift.y).toBeCloseTo(0, 2);
  });

  it("in a world: the car drawn and stood on follows the play's lift, and a guest's E goes to the host", async () => { await quiet(async () => {
    const bp = HORROR.apply(planFor(LAB).bp, LAB); const E = await loadEngine(); const w = await E.kit.blueprintWorld(bp, {}); await tick(10);
    const W = w.horror, O = W.origin, H = W.horror, L = W.lift, c = H.cells[L.low], b = w.ctl.body; expect(W.sim.lift).toBeTruthy();
    /* the play moves the car (as the host's word would): the drawn car and the hero on it follow */
    w.ctl.place(O.x + c.x, O.y + 0.05, O.z + c.z, 0); await tick(20); W.sim.callLift(1, true); await tick(60 * 6);
    expect(L.at).toBe(1); expect(L.y).toBeCloseTo(H.floorH, 2); expect(b.y - O.y).toBeGreaterThan(H.floorH - 0.3);
    expect(L.doors.filter((d) => d.f === 1).every((d) => d.open)).toBe(true); expect(L.doors.filter((d) => d.f === 0).every((d) => !d.open)).toBe(true);
    /* as a guest: E on the car sends the call to the host as well */
    const calls = []; W.net = { host: false, act: (k, d) => { calls.push([k, d]); return true; }, update() {} };
    expect(W.useStair()).toBe(true); expect(calls).toEqual([["lift", { to: 0, a: 1 }]]); W.net = null;
  }); }, 160000);

  it("sound: a clunk at the start, a hum while it rides, a ding at the stop, the doors", async () => {
    const w0 = console.warn; console.warn = () => {}; try { const E = await loadEngine(); const S = await kitSound(E, "horror"); const s = S.w.horror.sim; S.step();
      s.lift = { cells: [], ys: [0, 4.5], x: 0, z: 0, at: 0, to: 1, y: 1, moving: true, next: null, dwell: 0, started: true, speed: 1.6, rides: 0, calls: 0 };
      s.events.push({ k: "lift-start", x: 0, y: 0, z: 0, t: 1 }, { k: "lift-door", open: false, x: 0, y: 0, z: 0, t: 1 });
      let h = S.step(); expect(h).toEqual(expect.arrayContaining(["click", "door", "hold:hum"])); expect(S.w.sound.held.lift).toBeTruthy();
      s.lift.moving = false; s.events.push({ k: "lift-stop", x: 0, y: 4.5, z: 0, t: 3 }); h = S.step(); expect(h).toContain("bell"); expect(S.w.sound.held.lift).toBeFalsy();
    } finally { console.warn = w0; }
  }, 60000);
});
