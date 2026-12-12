// @ts-nocheck
/* Front K12: kit 12, co-op horror, played headless on the engine's own core (engine/src/99990h-horror.js loaded alone) in buildings the kit
   plans from the words. A running player is found by sound within 20 s, and a player who hides is lost and never caught; lights flicker only
   by script, each flicker with its reason (a threat near); a scripted pair meets the quota in 8 to 15 minutes on normal; the threat never
   stands still for long; keys open locks and are always reachable first; a heavy relic needs two carriers to move at walking pace; a downed
   player is revived; the play is shared through the session. Fails on the code before it: there was no horror kit. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { makeHorror, keysSolvable, horrorPlace, secondThreat, HORROR_WORDS } from "@/lib/kits/horror";

const K = () => new Function(fs.readFileSync("engine/src/99990h-horror.js", "utf8") + "; return { pkHorrorSim, pkHorrorBot, pkHorrorNet, PK_HZ };")();
const SESSION = () => new Function("performance", "crypto", "console", `${fs.readFileSync("engine/src/99999f-session.js", "utf8")}\nreturn { pkSessionCore };`)({ now: () => 0 }, globalThis.crypto, console);
const hub = () => { const nodes = new Map(), q = []; return { transport() { let me = null; return { start(m, cb) { me = m; cb.onRoom(m.room); for (const [id, n] of [...nodes]) { n.onPeer(m.id); cb.onPeer(id); } nodes.set(m.id, cb); }, send(to, msg) { const s = JSON.stringify(msg), from = me.id; q.push(() => { const n = nodes.get(to); if (n && nodes.has(from)) n.onMessage(from, JSON.parse(s)); }); }, stop() { nodes.delete(me.id); for (const n of nodes.values()) n.onLeave(me.id); } }; }, flush() { for (let i = 0; i < 20 && q.length; i++) for (const f of q.splice(0)) f(); } }; };
const SENTENCES = ["a haunted mansion where we collect relics before it finds us", "ett spökhus där vi samlar reliker innan det hittar oss", "escape the abandoned lab before the creature hears you"];
const plan = (w, seed) => makeHorror({}, w, seed != null ? { seed } : {});
const hall = (H, f = 0) => H.cells.filter((c) => c.kind === "hall" && c.f === f);

describe("front K12: co-op horror, headless", () => {
  it("plans a building by the words, with keys proved reachable before their locks", () => {
    expect(horrorPlace(SENTENCES[0])).toBe("mansion"); expect(horrorPlace(SENTENCES[2])).toBe("lab"); expect(horrorPlace("survive the night shift in an old hospital, horror game")).toBe("hospital");
    expect(secondThreat("hide from the thing that crawls in the vents")).toBe("crawler"); expect(secondThreat("something mimics our voices")).toBe("mimic"); expect(secondThreat(SENTENCES[0])).toBe(null);
    for (const w of SENTENCES) for (const seed of [1, 2, 3, 4, 5]) { const H = plan(w, seed);
      expect(H.cells.length).toBeGreaterThanOrEqual(18); expect(H.floors).toBe(2); expect(H.cells.some((c) => c.kind === "stair")).toBe(true);
      expect(H.edges.some((e) => e.door && e.door.locked)).toBe(true); expect(keysSolvable(H)).toBe(true);
      expect(H.hides.length).toBeGreaterThanOrEqual(H.cells.filter((c) => c.kind === "room").length / 2 - 1); expect(H.items.filter((q) => q.weight === 2).length).toBeGreaterThan(0);
      expect(H.quota).toBeGreaterThan(0); expect(H.quota).toBeLessThan(H.items.reduce((s, q) => s + q.value, 0)); expect(H.threats[0].kind).toBe("stalker"); }
    expect(plan("hide from the thing that crawls in the vents, horror game", 3).threats.map((t) => t.kind)).toEqual(["stalker", "crawler"]);
    expect(HORROR_WORDS.test("a haunted graveyard at the edge of town")).toBe(false); expect(HORROR_WORDS.test(SENTENCES[1])).toBe(true);
  });

  it("finds a running player by sound within 20 s, and loses one who hides (never caught while hidden)", () => {
    const E = K();
    for (const seed of [1, 2, 3, 4]) { const H = plan(SENTENCES[0], seed), S = E.pkHorrorSim({ horror: H, seed, players: ["a"] }), th = S.threats[0], p = S.players[0], hs = hall(H);
      th.x = hs[4].x; th.y = 0; th.z = hs[4].z; th.state = "patrol"; th.target = { x: hs[4].x + 0.5, y: 0, z: hs[4].z }; p.x = hs[1].x; p.z = hs[1].z; p.y = 0; /* 3 cells away, the threat walking away */
      let found = -1; for (let t = 0; t < 20 / 0.05 && found < 0; t++) { p.goal = { x: p.x < hs[0].x + 0.5 ? hs[2].x : hs[0].x, y: 0, z: hs[1].z }; p.run = true; S.step(0.05); if (th.state === "hunt" || th.state === "chase") found = S.t; }
      expect(found).toBeGreaterThan(0); expect(found).toBeLessThan(20);
      /* now hide: the hider is lost and the threat goes back to its rounds */
      const h = H.hides.find((q) => H.cells[q.cell].f === 0); p.goal = null; p.x = h.x; p.z = h.z; expect(S.hide(p)).toBe(true);
      th.state = "chase"; th.target = { x: h.x, y: 0, z: h.z, who: 0 }; th.seen = S.t; let lost = -1;
      for (let t = 0; t < 30 / 0.05; t++) { S.step(0.05); expect(p.downed).toBe(false); if (lost < 0 && th.state !== "chase") lost = S.t; } expect(lost).toBeGreaterThan(0); expect(["patrol", "search", "hunt"]).toContain(th.state); }
  });

  it("flickers lights only by script, each flicker with its reason, only when a threat is near", () => {
    const E = K(), H = plan(SENTENCES[2], 7), S = E.pkHorrorSim({ horror: H, seed: 7, players: ["a"] });
    const th = S.threats[0]; th.x = 999; th.z = 999; th.y = 99; th.P = { ...th.P, walk: 0, chase: 0 }; /* far away and held there */
    const level0 = H.cells.filter((c) => c.lamp === "on").map((c) => S.lampLevel(c.id));
    for (let t = 0; t < 60 / 0.1; t++) { S.step(0.1); th.x = 999; th.z = 999; th.y = 99; }
    expect(S.flicker.length).toBe(0); expect(H.cells.filter((c) => c.lamp === "on").map((c) => S.lampLevel(c.id))).toEqual(level0);
    const c = H.cells.find((q) => q.lamp === "on" && q.f === 0); th.x = c.x; th.z = c.z; th.y = 0; S.step(0.1);
    expect(S.flicker.length).toBeGreaterThan(0); expect(S.flicker.every((f) => f.reason === "threat")).toBe(true);
    const f = S.flicker[0]; expect(S.lampLevel(f.cell)).toBeLessThan(1); expect(H.cells.filter((q) => q.lamp === "dead").every((q) => S.lampLevel(q.id) === 0)).toBe(true);
  });

  it("a scripted pair meets the quota in 8 to 15 minutes on normal, and the threat never stands still for long", () => {
    const E = K(), times = [];
    for (const w of SENTENCES) for (const seed of [11, 12, 13]) { const H = plan(w, seed), S = E.pkHorrorSim({ horror: H, seed, players: ["a", "b"] }), bots = [E.pkHorrorBot(S, 0), E.pkHorrorBot(S, 1)];
      let met = -1; while (!S.over && S.t < 1200) { bots[0](0.1); bots[1](0.1); S.step(0.1); if (met < 0 && S.collected >= S.quota) met = S.t; }
      times.push({ w: w.slice(0, 12), seed, met: Math.round(met), won: S.won, still: +S.maxStill.toFixed(1) }); expect(S.maxStill).toBeLessThan(3); }
    console.log("K12 pair", JSON.stringify(times));
    const ok = times.filter((r) => r.met >= 480 && r.met <= 900).length; expect(ok).toBeGreaterThanOrEqual(Math.ceil(times.length * 0.7));
  }, 120000);

  it("a heavy relic moves at walking pace only with two carriers; a downed friend is revived", () => {
    const E = K(), H = plan(SENTENCES[0], 5), S = E.pkHorrorSim({ horror: H, seed: 5, players: ["a", "b"] }), [a, b] = S.players; S.threats.forEach((t) => { t.P = { ...t.P, walk: 0, chase: 0, hear: 0, sight: 0 }; });
    const q = S.items.find((x) => x.weight === 2); const c = H.cells[q.cell]; a.x = q.x; a.z = q.z; a.y = c.y; expect(S.pick(a)).toBe(true);
    const x0 = a.x, z0 = a.z; a.goal = { x: c.x + 3, y: c.y, z: c.z }; for (let i = 0; i < 10; i++) S.step(0.1); const solo = Math.hypot(a.x - x0, a.z - z0);
    b.x = q.x; b.z = q.z; b.y = c.y; expect(S.pick(b)).toBe(true); const x1 = a.x, z1 = a.z; a.goal = { x: c.x - 3, y: c.y, z: c.z }; for (let i = 0; i < 10; i++) S.step(0.1); const duo = Math.hypot(a.x - x1, a.z - z1);
    expect(solo).toBeLessThan(1.3); expect(duo).toBeGreaterThan(solo * 1.5);
    b.downed = true; a.goal = null; S.drop(a); S.drop(b); a.x = b.x + 0.5; a.z = b.z; expect(S.startRevive(a)).toBe(true); for (let i = 0; i < 32; i++) S.step(0.1); expect(b.downed).toBe(false);
  });

  it("is shared through the session: the guest's moves and pick-ups reach the host, the host's word reaches the guest", () => {
    const E = K(), C = SESSION(), Hb = hub(); const hs = C.pkSessionCore({ transport: Hb.transport(), id: "aaaaaaaaaaaa", name: "Host" }), gs = C.pkSessionCore({ transport: Hb.transport(), id: "bbbbbbbbbbbb", name: "Guest" });
    hs.join("world"); gs.join("world"); Hb.flush(); expect(hs.host).toBe(true);
    const H = plan(SENTENCES[0], 9), hostSim = E.pkHorrorSim({ horror: H, seed: 9, players: ["aaaaaaaaaaaa"] }), guestSim = E.pkHorrorSim({ horror: H, seed: 9, players: ["bbbbbbbbbbbb"], mirror: true });
    const hn = E.pkHorrorNet(hostSim, hs, "aaaaaaaaaaaa"), gn = E.pkHorrorNet(guestSim, gs, "bbbbbbbbbbbb"); hn.join("bbbbbbbbbbbb");
    const key = H.items.find((q) => q.key), kc = H.cells[key.cell], g = guestSim.byId("bbbbbbbbbbbb"); g.x = key.x; g.z = key.z; g.y = kc.y;
    for (let i = 0; i < 4; i++) { hostSim.step(0.05); hn.update(0.05); gn.update(0.05); Hb.flush(); }
    const onHost = hostSim.byId("bbbbbbbbbbbb"); expect(onHost).toBeTruthy(); expect(onHost.x).toBeCloseTo(key.x, 1);
    gn.act("pick"); Hb.flush(); expect(hostSim.keys.has(key.key)).toBe(true); gn.act("ping"); Hb.flush(); expect(hostSim.pings.length).toBe(1);
    for (let i = 0; i < 4; i++) { hostSim.step(0.05); hn.update(0.05); gn.update(0.05); Hb.flush(); }
    expect(guestSim.keys.has(key.key)).toBe(true); expect(guestSim.threats[0].x).toBeCloseTo(hostSim.threats[0].x, 1); expect(guestSim.pings.length).toBe(1);
  });
});
