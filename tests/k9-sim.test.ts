// @ts-nocheck
/* Front K9: kit 9, the mini battle royale, played headless on the engine's own core (engine/src/99990r-royale.js loaded alone): the storm
   closes on its schedule, each circle inside the one before; the loot's rarity spread matches the table; a build piece snaps to the grid at
   once (under 100 ms), costs material, is refused twice on one spot, and a wall stops a shot; a match of 12 bots ends with one winner inside
   15 minutes (most near the storm's end, about 9); 12 fighters step well inside the frame budget; a player who joins takes a bot's place; and
   the match is shared through the world's session core: the host runs it, a guest's moves, shots and builds reach the host, and the host's
   word reaches the guest. Fails on the code before it: the engine had no battle royale. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";

const K = () => new Function(fs.readFileSync("engine/src/99990r-royale.js", "utf8") + "; return { pkRoyaleSim, pkRoyaleStorm, pkRoyaleRoll, pkRoyaleRng, pkRoyaleRarity, pkRoyaleNet, PK_ROYALE, PK_ROYALE_TABLE, pkRoyaleWallEnds };")();
const SESSION = () => new Function("performance", "crypto", "console", `${fs.readFileSync("engine/src/99999f-session.js", "utf8")}\nreturn { pkSessionCore };`)({ now: () => 0 }, globalThis.crypto, console);
const hub = () => { const nodes = new Map(), q = []; return { transport() { let me = null; return { start(m, cb) { me = m; cb.onRoom(m.room); for (const [id, n] of [...nodes]) { n.onPeer(m.id); cb.onPeer(id); } nodes.set(m.id, cb); }, send(to, msg) { const s = JSON.stringify(msg), from = me.id; q.push(() => { const n = nodes.get(to); if (n && nodes.has(from)) n.onMessage(from, JSON.parse(s)); }); }, stop() { nodes.delete(me.id); for (const n of nodes.values()) n.onLeave(me.id); } }; }, flush() { for (let i = 0; i < 20 && q.length; i++) for (const f of q.splice(0)) f(); } }; };
const SCHED = [{ wait: 90, shrink: 60, r: 0.62, dmg: 1 }, { wait: 70, shrink: 50, r: 0.36, dmg: 2 }, { wait: 60, shrink: 45, r: 0.18, dmg: 4 }, { wait: 45, shrink: 40, r: 0.07, dmg: 7 }, { wait: 30, shrink: 40, r: 0, dmg: 12 }];
function field() { const pois = [], loot = [], props = []; for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.28; pois.push({ name: "p" + i, x: Math.cos(a) * 55, z: Math.sin(a) * 55, r: 9 }); }
  for (const p of pois) for (let k = 0; k < 4; k++) loot.push({ x: p.x + k, z: p.z, tier: 1 }); for (let k = 0; k < 14; k++) { const a = k * 0.45; loot.push({ x: Math.cos(a) * 30, z: Math.sin(a) * 30, tier: 0 }); }
  for (let k = 0; k < 60; k++) { const a = k * 0.7; props.push({ x: Math.cos(a) * (20 + k), z: Math.sin(a) * (20 + k), kind: "tree" }); } return { R: 90, pois, loot, props, storm: SCHED }; }
const landed = (S, a, x = 0, z = 0) => { a.landed = true; a.y = 0; a.x = x; a.z = z; return a; };

describe("front K9: the battle royale, headless", () => {
  it("the storm closes on its schedule, each circle inside the one before, hurting more each time", () => {
    const E = K(), S = E.pkRoyaleSim({ ...field(), seed: 3 }), at = (t) => { S.t = t; return S.storm(); };
    expect(at(0).r).toBeCloseTo(90, 5); expect(at(0).shrinking).toBe(false); expect(at(89).r).toBeCloseTo(90, 5);
    const mid = at(120); expect(mid.shrinking).toBe(true); expect(mid.r).toBeLessThan(90); expect(mid.r).toBeGreaterThan(0.62 * 90);
    expect(at(150).r).toBeCloseTo(0.62 * 90, 1); expect(at(270).r).toBeCloseTo(0.36 * 90, 1); expect(at(375).r).toBeCloseTo(0.18 * 90, 1); expect(at(460).r).toBeCloseTo(0.07 * 90, 1); expect(at(530).r).toBeCloseTo(0, 1);
    for (let i = 1; i < S.centers.length; i++) { const r0 = i === 1 ? 90 : SCHED[i - 2].r * 90, r1 = SCHED[i - 1].r * 90, d = Math.hypot(S.centers[i].x - S.centers[i - 1].x, S.centers[i].z - S.centers[i - 1].z); expect(d + r1).toBeLessThanOrEqual(r0 + 1e-6); }
    expect(at(100).dmg).toBe(1); expect(at(200).dmg).toBeLessThan(at(420).dmg);
    const a = landed(S, S.actors[0], 0, 0); S.t = 460; const st = S.storm(); a.x = st.x + st.r + 5; a.z = st.z; for (const b of S.actors) if (b !== a) landed(S, b, st.x, st.z); const hp = a.hp; S.step(0.1); expect(a.hp).toBeLessThan(hp);
  });

  it("the loot's rarity spread matches the table, rich spots richer than poor ones", () => {
    const E = K(), r = E.pkRoyaleRng(42), n = 40000;
    for (const tier of [0, 1]) { const c = [0, 0, 0, 0, 0]; for (let i = 0; i < n; i++) c[E.pkRoyaleRarity(r, tier)]++; c.forEach((v, k) => expect(Math.abs(v / n * 100 - E.PK_ROYALE_TABLE[tier][k])).toBeLessThan(1.2)); }
    let w = 0, it = 0, am = 0; for (let i = 0; i < n; i++) { const g = E.pkRoyaleRoll(r, 1); if (g.kind === "weapon") w++; else if (g.kind === "item") it++; else am++; } expect(w / n).toBeGreaterThan(0.5); expect(it / n).toBeGreaterThan(0.2); expect(am / n).toBeGreaterThan(0.1);
  });

  it("a build piece snaps to the grid at once (under 100 ms), costs material, is refused twice on one spot, and a wall stops a shot", () => {
    const E = K(), S = E.pkRoyaleSim({ ...field(), seed: 5, humans: ["me"] }), a = landed(S, S.byId("me"), 10.3, 10.3), G = E.PK_ROYALE.grid; a.mats = 50; a.face = 0;
    const t0 = performance.now(), p = S.build(a, "wall"), ms = performance.now() - t0; expect(ms).toBeLessThan(100); expect(p).toBeTruthy(); expect(S.builds).toContain(p);
    expect(p.i).toBe(Math.floor(10.3 / G)); expect(p.x).toBe((p.i + 0.5) * G); expect(a.mats).toBe(40); expect(S.build(a, "wall")).toBeNull(); expect(S.build(a, "ramp")).toBeTruthy(); expect(S.build(a, "floor")).toBeTruthy(); expect(a.mats).toBe(20);
    a.mats = 5; expect(S.build(a, "wall")).toBeNull();
    /* a foe behind the wall: the shot breaks into the wall, not the foe */
    const b = landed(S, S.actors[1], 10.3, 16); b.hp = 100; b.shield = 0; a.slots[0] = { kind: "weapon", id: "line", rarity: 0 }; a.sel = 0; a.ammo = 10;
    const e = E.pkRoyaleWallEnds(p); expect(e[1]).toBe(e[3]); const hp0 = p.hp; S.shoot(a, 0, 1); expect(b.hp).toBe(100); expect(p.hp).toBeLessThan(hp0);
    /* gathering gives material from a prop in reach */ const S2 = E.pkRoyaleSim({ ...field(), seed: 6, humans: ["me"] }), c = landed(S2, S2.byId("me"), S2.props[3].x + 1, S2.props[3].z); expect(S2.gather(c)).toBe(true); expect(c.mats).toBe(10);
  });

  it("a match of 12 bots ends with one winner inside 15 minutes, most near the storm's end", () => {
    const E = K(), times = [];
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) { const S = E.pkRoyaleSim({ ...field(), seed, players: 12 }); while (!S.over && S.t < 900) S.step(0.05);
      expect(S.over).toBe(true); expect(S.alive).toBe(1); expect(S.winner && S.winner.alive).toBe(true); const pl = S.summary().places.map((q) => q.place).sort((x, y) => x - y); expect(pl).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]); times.push(S.t);
      expect(S.stats.shots).toBeGreaterThan(50); expect(S.stats.built).toBeGreaterThan(0); }
    const sorted = times.slice().sort((x, y) => x - y), med = sorted[sorted.length >> 1]; expect(Math.max(...times)).toBeLessThan(900); expect(med).toBeGreaterThan(360); expect(med).toBeLessThan(720);
  }, 120000);

  it("12 fighters step well inside the frame budget", () => {
    const E = K(), S = E.pkRoyaleSim({ ...field(), seed: 9, players: 12 }); let steps = 0; const t0 = performance.now(); while (!S.over && S.t < 600) { S.step(1 / 60); steps++; } const per = (performance.now() - t0) / steps;
    expect(per).toBeLessThan(1); /* a 60 fps frame is 16.7 ms; the match takes well under 1 ms of it */
  }, 120000);

  it("a player who joins takes a bot's place; leaving gives it back", () => {
    const E = K(), S = E.pkRoyaleSim({ ...field(), seed: 4, players: 12, humans: ["host"] }); expect(S.actors.filter((a) => a.human).length).toBe(1);
    const g = S.claim("guest"); expect(g.human).toBe(true); expect(g.ext).toBe(true); expect(S.actors.filter((a) => a.human).length).toBe(2); expect(S.actors.length).toBe(12); expect(S.claim("guest")).toBe(g);
    S.release("guest"); expect(g.human).toBe(false); expect(S.byId("guest")).toBeNull();
  });

  it("is shared through the session: the guest's moves, shots and builds reach the host, and the host's word reaches the guest", () => {
    const E = K(), C = SESSION(), H = hub(); const hs = C.pkSessionCore({ transport: H.transport(), id: "aaaaaaaaaaaa", name: "Host" }), gs = C.pkSessionCore({ transport: H.transport(), id: "bbbbbbbbbbbb", name: "Guest" });
    hs.join("world"); gs.join("world"); H.flush(); expect(hs.host).toBe(true); expect(gs.host).toBe(false);
    const hostSim = E.pkRoyaleSim({ ...field(), seed: 11, humans: ["aaaaaaaaaaaa"] }), guestSim = E.pkRoyaleSim({ ...field(), seed: 11, humans: ["bbbbbbbbbbbb"], mirror: true });
    const hn = E.pkRoyaleNet(hostSim, hs, "aaaaaaaaaaaa"), gn = E.pkRoyaleNet(guestSim, gs, "bbbbbbbbbbbb"); hn.join("bbbbbbbbbbbb");
    const ga = guestSim.byId("bbbbbbbbbbbb"); landed(guestSim, ga, 20, 20); ga.face = 0;
    for (let i = 0; i < 4; i++) { hostSim.step(0.05); hn.update(0.05); gn.update(0.05); H.flush(); }
    const onHost = hostSim.byId("bbbbbbbbbbbb"); expect(onHost).toBeTruthy(); expect(onHost.x).toBeCloseTo(20, 1); expect(onHost.landed).toBe(true);
    onHost.mats = 30; gn.act("build", { b: "wall" }); H.flush(); expect(hostSim.builds.some((p) => p.by === onHost.i)).toBe(true);
    for (let i = 0; i < 4; i++) { hostSim.step(0.05); hn.update(0.05); gn.update(0.05); H.flush(); }
    expect(guestSim.builds.some((p) => p.by === onHost.i)).toBe(true); /* the host's word: the build is in the guest's match too */
    const bot = hostSim.actors.find((a) => !a.human && a.alive); bot.landed = true; bot.y = 0; bot.x = 30; bot.z = 20; bot.hp = 100; bot.shield = 0; onHost.slots[0] = { kind: "weapon", id: "line", rarity: 0 }; onHost.sel = 0; onHost.ammo = 10; onHost.cool = 0;
    const hp0 = bot.hp; gn.act("shoot", { dx: 1, dz: 0 }); H.flush(); expect(bot.hp).toBeLessThan(hp0);
    for (let i = 0; i < 4; i++) { hostSim.step(0.05); hn.update(0.05); gn.update(0.05); H.flush(); } expect(guestSim.actors[bot.i].hp).toBeLessThan(hp0); expect(guestSim.actors[bot.i].x).toBeCloseTo(hostSim.actors[bot.i].x, 0);
  });
});
