// @ts-nocheck
/* Front K10: kit 10, the mini MOBA, headless: the match as plain arithmetic in the engine file alone. The feel checks: skillshots hit what
   they show (every hit lies on the drawn line, within its width and range, and what the line crosses is hit), minion waves come every 30 s on
   every lane, a 3v3 bot match ends in 10 to 15 minutes with a winner, a scripted good player beats easy bots in 1v1. Also: four abilities
   with mana and cooldowns, levels to 12 with ability points, last-hit gold, towers that turn on a hero who hits a hero under them, jungle camps
   with buffs, a shop of twelve items bought only in the base, and a match shared through the session core (a guest takes a bot's hero, his
   moves and casts reach the host, the host's word reaches him). Fails on the code before it: there was no MOBA kit. */
import { describe, it, expect } from "vitest";
import fs from "fs";
import { planFor } from "./harness/see-world";
import { makeMoba } from "@/lib/kits/moba";

const K = () => new Function(`${fs.readFileSync("engine/src/99990m-moba.js", "utf8")}\nreturn { pkMobaSim, pkMobaBot, pkMobaPlay, pkMobaNet, pkMobaSeg, PK_MOBA, PK_MOBA_HEROES, PK_MOBA_ITEMS, PK_MOBA_HERO_IDS };`)();
const SESSION = () => new Function("performance", "crypto", "console", `${fs.readFileSync("engine/src/99999f-session.js", "utf8")}\nreturn { pkSessionCore };`)({ now: () => 0 }, globalThis.crypto, console);
const hub = () => { const nodes = new Map(), q = []; return { transport() { let me = null; return { start(m, cb) { me = m; cb.onRoom(m.room); for (const [id, n] of [...nodes]) { n.onPeer(m.id); cb.onPeer(id); } nodes.set(m.id, cb); }, send(to, msg) { const s = JSON.stringify(msg), from = me.id; q.push(() => { const n = nodes.get(to); if (n && nodes.has(from)) n.onMessage(from, JSON.parse(s)); }); }, stop() { nodes.delete(me.id); for (const n of nodes.values()) n.onLeave(me.id); } }; }, flush() { for (let i = 0; i < 20 && q.length; i++) for (const f of q.splice(0)) f(); } }; };
const SENT3 = ["a three-lane battle of mages in a jungle temple", "en trefilig magikerstrid i ett djungeltempel", "a moba in a neon arena"], SENT1 = "a 1v1 lane duel in a sky citadel";
const cfgOf = (w, o = {}) => { const M = makeMoba(planFor(w).bp, w).moba; return { lanes: M.lanes, bases: M.bases, towers: M.towers, camps: M.camps, team: M.team, seed: M.seed, difficulty: M.difficulty, ...o }; };
const quiet = (S) => { for (const h of S.heroes) { h.x = S.founts[h.team].x; h.z = S.founts[h.team].z; } };

describe("front K10: the MOBA, headless", () => {
  it("six original heroes, four abilities each (a line skillshot, an area, a target, a long ultimate among them), twelve items in tiers", () => {
    const E = K(); expect(E.PK_MOBA_HERO_IDS.length).toBe(6);
    const kinds = new Set(); for (const id of E.PK_MOBA_HERO_IDS) { const B = E.PK_MOBA_HEROES[id]; expect(B.ab.map((a) => a.key)).toEqual(["Q", "W", "E", "R"]);
      for (const a of B.ab) { expect(a.cd).toBeGreaterThan(0); expect(a.mana).toBeGreaterThan(0); kinds.add(a.kind); } expect(B.ab[3].cd).toBeGreaterThanOrEqual(Math.max(...B.ab.slice(0, 3).map((a) => a.cd)) * 4); }
    for (const k of ["line", "area", "target", "self", "dash"]) expect(kinds.has(k), k).toBe(true);
    expect(E.PK_MOBA_ITEMS.length).toBe(12); expect(new Set(E.PK_MOBA_ITEMS.map((i) => i.id)).size).toBe(12); const costs = E.PK_MOBA_ITEMS.map((i) => i.cost); expect(Math.min(...costs)).toBeLessThan(500); expect(Math.max(...costs)).toBeGreaterThan(1900);
  });

  it("skillshots hit what they show: every hit lies on the drawn line within its width and range; what it crosses is hit, what it misses is not", () => {
    const E = K(), S = E.pkMobaSim(cfgOf(SENT1, { picks: ["ember", "warden"] })); quiet(S); const [me, foe] = S.heroes; S.minions.forEach((m) => (m.alive = false)); S.towers.forEach((t) => (t.alive = false)); S.nextWave = 1e9;
    me.ranks[0] = 1; me.x = 0; me.z = 0; foe.x = 8; foe.z = 0.9; foe.hp = foe.maxHp; const before = foe.hp;
    expect(S.cast(me, 0, 10, 0)).toBeTruthy(); for (let i = 0; i < 20; i++) S.step(0.05); expect(foe.hp).toBeLessThan(before); /* 0.9 m off the line: inside half the width (0.65) plus the body (0.6) */
    me.cd[0] = 0; me.mp = me.maxMp; foe.x = 8; foe.z = 1.4; foe.hp = foe.maxHp; S.cast(me, 0, 10, 0); for (let i = 0; i < 20; i++) S.step(0.05); expect(foe.hp).toBe(foe.maxHp); /* 1.4 m off: shown as a miss, is a miss */
    me.cd[0] = 0; me.mp = me.maxMp; foe.x = 12.5; foe.z = 0; S.cast(me, 0, 10, 0); for (let i = 0; i < 20; i++) S.step(0.05); expect(foe.hp).toBe(foe.maxHp); /* past its range: no hit */
    me.cd[0] = 0; me.mp = me.maxMp; foe.x = -6; foe.z = 6; S.cast(me, 0, -1, 1); for (let i = 0; i < 20; i++) S.step(0.05); expect(foe.hp).toBeLessThan(foe.maxHp); /* any direction */
    /* every hit in whole bot matches lies on its line */
    let shots = 0, hits = 0; for (const w of [SENT3[0], SENT1]) { const P = E.pkMobaPlay(cfgOf(w), { max: 600 });
      for (const s of P.log.shots) { shots++; for (const h of s.hits) { hits++; const [d] = E.pkMobaSeg(s.x0, s.z0, s.x0 + s.dx * s.range, s.z0 + s.dz * s.range, h.x, h.z), on = (h.x - s.x0) * s.dx + (h.z - s.z0) * s.dz; expect(d).toBeLessThanOrEqual(s.w / 2 + h.r + 1e-6); expect(on).toBeLessThanOrEqual(s.range + s.w / 2 + h.r + 1e-6); expect(on).toBeGreaterThanOrEqual(-(s.w / 2 + h.r) - 1e-6); } } }
    expect(shots).toBeGreaterThan(20); expect(hits).toBeGreaterThan(5);
  }, 60000);

  it("minion waves come every 30 s on every lane, five a side, and walk toward the other base", () => {
    const E = K(), S = E.pkMobaSim(cfgOf(SENT3[0])); quiet(S); const per = [];
    for (let i = 0; i < 1300; i++) { S.step(0.1); for (const h of S.heroes) { h.x = S.founts[h.team].x; h.z = S.founts[h.team].z; } }
    expect(S.log.waves.length).toBeGreaterThanOrEqual(4); for (let i = 1; i < S.log.waves.length; i++) expect(S.log.waves[i].t - S.log.waves[i - 1].t).toBeCloseTo(30, 0);
    const T = E.pkMobaSim(cfgOf(SENT3[0])); T.spawnWave(); for (let L = 0; L < 3; L++) for (const t of [0, 1]) per.push(T.minions.filter((m) => m.alive && m.lane === L && m.team === t).length); expect(per).toEqual([5, 5, 5, 5, 5, 5]);
    const m = T.minions.find((q) => q.alive && q.team === 0), s0 = m.s; T.step(0.5); expect(m.s).toBeGreaterThan(s0);
  });

  it("a 3v3 bot match ends in 10 to 15 minutes with a winner", () => {
    const E = K(); for (const w of SENT3) for (const seed of [1, 2, 3]) { const S = E.pkMobaPlay(cfgOf(w, { seed }), { max: 1200 });
      expect(S.over, `${w} ${seed}`).toBe(true); expect([0, 1]).toContain(S.winner); expect(S.t, `${w} ${seed}`).toBeGreaterThanOrEqual(600); expect(S.t, `${w} ${seed}`).toBeLessThanOrEqual(900);
      expect(S.cores[1 - S.winner].alive).toBe(false); const sm = S.summary(); expect(sm.heroes.length).toBe(6); expect(Math.max(...sm.heroes.map((h) => h.lvl))).toBeGreaterThanOrEqual(5); expect(sm.heroes.some((h) => h.items.length > 0)).toBe(true); }
  }, 120000);

  it("a scripted good player beats easy bots in 1v1", () => {
    const E = K(); let wins = 0;
    for (const seed of [1, 2, 3, 4]) { const S = E.pkMobaSim(cfgOf(SENT1, { seed, difficulty: "easy", humans: ["me"], picks: ["ember", "ember"] })), me = S.byId("me"), foe = S.heroes[1], bot = E.pkMobaBot(S, foe, "easy"); expect(me.human).toBe(true);
      const play = player(E, S, me); while (!S.over && S.t < 1200) { play(0.1); bot(0.1); S.step(0.1); }
      expect(S.over).toBe(true); if (S.winner === me.team) wins++; }
    expect(wins).toBe(4);
  }, 120000);

  it("levels to 12 with points (R at 6, 9, 12), mana and cooldowns, last-hit gold, buying only in the base", () => {
    const E = K(), S = E.pkMobaSim(cfgOf(SENT1, { picks: ["gale", "warden"] })); quiet(S); const h = S.heroes[0];
    expect(h.lvl).toBe(1); expect(h.pts).toBe(1); expect(S.learn(h, 3)).toBe(false); expect(S.learn(h, 0)).toBe(true); expect(S.learn(h, 0)).toBe(false);
    const foe = S.heroes[1], hp1 = h.maxHp; foe.hp = 1; foe.shield = 0; S._heroHit(foe, 10, h); expect(foe.alive).toBe(false); expect(h.kills).toBe(1); expect(h.xp).toBeGreaterThan(0); /* a kill pays xp */
    S.addXp(h, 1e6); expect(h.maxHp).toBeGreaterThan(hp1);
    expect(h.lvl).toBe(12); expect(h.pts).toBe(11); S.autoLearn(h); expect(h.ranks[3]).toBe(3); expect(h.ranks.reduce((a, b) => a + b, 0)).toBe(12); expect(h.pts).toBe(0);
    h.alive = true; h.hp = h.maxHp; h.mp = 30; h.cd = [0, 0, 0, 0]; expect(S.canCast(h, 0)).toBe(false); h.mp = h.maxMp; expect(S.cast(h, 0, h.x + 5, h.z)).toBeTruthy(); expect(h.cd[0]).toBeGreaterThan(0); expect(S.canCast(h, 0)).toBe(false);
    /* last hit: the killing blow pays, a hit that does not kill does not */
    S.spawnWave(); const m = S.minions.find((q) => q.alive && q.team === 1); h.x = m.x - 1; h.z = m.z; h.atkCd = 0; m.hp = 9999; const g0 = h.gold; S.attack(h, { k: "m", o: m }); expect(h.gold).toBe(g0); m.hp = 5; h.atkCd = 0; S.attack(h, { k: "m", o: m }); expect(m.alive).toBe(false); expect(h.gold).toBeGreaterThanOrEqual(g0 + 15); expect(h.cs).toBe(1);
    /* the shop: only in the base */
    h.gold = 5000; expect(S.buy(h, "boots")).toBe(false); h.x = S.founts[0].x; h.z = S.founts[0].z; const sp = S.stat(h).speed; expect(S.buy(h, "boots")).toBe(true); expect(S.stat(h).speed).toBeGreaterThan(sp); expect(S.buy(h, "boots")).toBe(false); expect(h.gold).toBe(4700);
  });

  it("towers hit minions first, but turn on a hero who hits a hero under them; inner towers and the core are guarded", () => {
    const E = K(), S = E.pkMobaSim(cfgOf(SENT1, { picks: ["gale", "warden"] })), [a, b] = S.heroes; quiet(S);
    const tw = S.towers.find((t) => t.team === 1 && t.tier === 1), inner = S.towers.find((t) => t.team === 1 && t.tier === 2);
    S.spawnWave(); const m = S.minions.find((q) => q.alive && q.team === 0); m.x = tw.x - 3; m.z = tw.z; m.s = S.laneS(0, m.x, m.z);
    a.x = tw.x - 6; a.z = tw.z; a.hp = a.maxHp; b.x = tw.x - 2; b.z = tw.z + 1; tw.atkCd = 0;
    for (const q of S.minions) if (q.alive && q !== m) q.alive = false; S.step(0.05); expect(a.hp).toBe(a.maxHp); /* the minion is the target */
    S._heroHit(b, 10, a); tw.atkCd = 0; const hp = a.hp; S.step(0.05); expect(a.hp).toBeLessThan(hp); /* he hit a hero under the tower: it turns on him */
    expect(S.open(inner)).toBe(false); expect(S.open(S.cores[1])).toBe(false); tw.hp = 1; a.atkCd = 0; a.x = tw.x - 20; expect(S.attack(a, { k: "b", o: tw })).toBe(false); /* out of reach */
    a.atkCd = 0; a.x = tw.x - 2; a.z = tw.z; a.stunT = 0; expect(S.attack(a, { k: "b", o: tw })).toBe(true); expect(tw.alive).toBe(false); expect(S.open(inner)).toBe(true); expect(S.open(S.cores[1])).toBe(false);
  });

  it("jungle camps fight back, pay, give a buff, and come back after a while", () => {
    const E = K(), S = E.pkMobaSim(cfgOf(SENT3[0], { picks: ["grove", "warden", "gale", "tide", "shade", "ember"] })); quiet(S); const h = S.heroes[0], c = S.camps.find((q) => q.kind === "red");
    h.x = c.x - 1.5; h.z = c.z; S.attack(h, { k: "c", o: c }); expect(c.aggro).toBe(0); const hp = h.hp; for (let i = 0; i < 30; i++) { S.step(0.05); h.x = c.x - 1.5; h.z = c.z; } expect(h.hp).toBeLessThan(hp);
    c.hp = 1; h.atkCd = 0; const g = h.gold; S.attack(h, { k: "c", o: c }); expect(c.alive).toBe(false); expect(h.gold).toBeGreaterThan(g + 70); expect(h.red).toBeGreaterThan(0); const ad = S.stat(h).ad; h.red = 0; expect(S.stat(h).ad).toBeLessThan(ad);
    for (let i = 0; i < 950; i++) S.step(0.1); expect(c.alive).toBe(true);
  }, 60000);

  it("a match is shared through the session: a guest takes a bot's hero, his moves and casts reach the host, the host's word reaches him", () => {
    const E = K(), C = SESSION(), H = hub(); const hs = C.pkSessionCore({ transport: H.transport(), id: "aaaaaaaaaaaa", name: "Host" }), gs = C.pkSessionCore({ transport: H.transport(), id: "bbbbbbbbbbbb", name: "Guest" });
    hs.join("world"); gs.join("world"); H.flush(); expect(hs.host).toBe(true); expect(gs.host).toBe(false);
    const cfg = cfgOf(SENT3[0], { seed: 5 }), hostSim = E.pkMobaSim({ ...cfg, humans: ["aaaaaaaaaaaa"] }), guestSim = E.pkMobaSim({ ...cfg, humans: ["bbbbbbbbbbbb"], mirror: true });
    const hn = E.pkMobaNet(hostSim, hs, "aaaaaaaaaaaa"), gn = E.pkMobaNet(guestSim, gs, "bbbbbbbbbbbb"); hn.join("bbbbbbbbbbbb");
    const onHost = hostSim.byId("bbbbbbbbbbbb"); expect(onHost).toBeTruthy(); expect(onHost.team).toBe(1); expect(onHost.human).toBe(true); /* the side with fewer humans */
    const mine = guestSim.heroes[onHost.i]; mine.id = "bbbbbbbbbbbb"; guestSim.heroes[0].id = "bot0"; mine.x = 3; mine.z = 4;
    for (let i = 0; i < 4; i++) { hostSim.step(0.05); hn.update(0.05); gn.update(0.05); H.flush(); }
    expect(onHost.x).toBeCloseTo(3, 1); expect(onHost.z).toBeCloseTo(4, 1);
    onHost.ranks[0] = 1; onHost.mp = onHost.maxMp; onHost.cd[0] = 0; gn.act("cast", { s: 0, x: 3, z: 10 }); H.flush(); expect(onHost.cd[0]).toBeGreaterThan(0);
    for (let i = 0; i < 6; i++) { hostSim.step(0.05); hn.update(0.05); gn.update(0.05); H.flush(); }
    expect(mine.cd[0]).toBeGreaterThan(0); expect(guestSim.heroes[0].x).toBeCloseTo(hostSim.heroes[0].x, 1); expect(guestSim.t).toBeCloseTo(hostSim.t, 1);
    hostSim.spawnWave(); for (let i = 0; i < 4; i++) { hostSim.step(0.05); hn.update(0.05); gn.update(0.05); H.flush(); } expect(guestSim.minions.filter((m) => m.alive).length).toBe(hostSim.minions.filter((m) => m.alive).length);
    hn.leave("bbbbbbbbbbbb"); expect(onHost.human).toBe(false); /* back to a bot */
  });
});

/** A scripted good player: plays the hero only through what a player has (moving the body, Q at the foe, attacking, buying in the base,
    spending points): last-hits behind the wave, trades with Q when the foe is in range, backs off from a foe tower with no minions under it,
    goes home low, pushes a tower his minions are hitting. */
function player(E, S, me) { const dir = me.team === 0 ? 1 : -1, F = S.founts[me.team], BUILD = ["shard", "boots", "vial", "glass", "prism", "greaves"]; let home = false;
  const walk = (x, z, dt) => { const dx = x - me.x, dz = z - me.z, d = Math.hypot(dx, dz), sp = S.stat(me).speed * (1 - me.slowK) * dt; if (d > 0.2 && me.stunT <= 0 && me.rootT <= 0) { const k = Math.min(d, sp); me.x += dx / d * k; me.z += dz / d * k; } };
  return (dt) => { if (!me.alive || S.over) { home = false; return; } if (me.pts) S.autoLearn(me); const st = S.stat(me);
    if (me.hp < me.maxHp * 0.35) home = true;
    if (home || S.inBase(me)) { for (const id of BUILD) if (!me.items.includes(id)) { if (!S.buy(me, id)) break; } }
    if (home) { walk(F.x, F.z, dt); if (me.hp > me.maxHp * 0.95) home = false; return; }
    const foe = S.heroes.find((h) => h.team !== me.team), fd = Math.hypot(foe.x - me.x, foe.z - me.z);
    let front = null; for (const m of S.minions) if (m.alive && m.team === me.team && (front === null || (m.s - front) * dir > 0)) front = m.s;
    const tower = [...S.towers, ...S.cores].filter((b) => b.alive && b.team !== me.team && S.open(b)).sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z))[0];
    const tanked = tower && S.minions.some((m) => m.alive && m.team === me.team && Math.hypot(m.x - tower.x, m.z - tower.z) < 8);
    const inTower = (x, z) => tower && !tanked && Math.hypot(tower.x - x, tower.z - z) < 9;
    if (foe.alive && fd < 11 && !inTower(foe.x, foe.z)) { for (const s of [3, 0, 1]) { const A = E.PK_MOBA_HEROES[me.kind].ab[s]; if (!S.canCast(me, s)) continue; const t = A.kind === "line" ? fd / A.spd : A.delay || 0; S.cast(me, s, foe.x + (foe.vx || 0) * t, foe.z + (foe.vz || 0) * t); break; }
      if (foe.hp < foe.maxHp * 0.4 || me.hp > foe.hp * 1.3) { if (fd > st.range) walk(foe.x, foe.z, dt); else S.attack(me, { k: "h", o: foe }); return; } }
    let lh = null; for (const m of S.minions) if (m.alive && m.team !== me.team && m.hp <= st.ad && Math.hypot(m.x - me.x, m.z - me.z) < st.range + 3) lh = m;
    if (lh && !inTower(lh.x, lh.z)) { if (Math.hypot(lh.x - me.x, lh.z - me.z) <= st.range + 0.3) S.attack(me, { k: "m", o: lh }); else walk(lh.x, lh.z, dt); return; }
    if (tower && tanked && Math.hypot(tower.x - me.x, tower.z - me.z) < 14) { if (Math.hypot(tower.x - me.x, tower.z - me.z) <= st.range + 1.4) S.attack(me, { k: "b", o: tower }); else walk(tower.x, tower.z, dt); return; }
    const s = front !== null ? front - dir * 4 : (me.team === 0 ? 10 : S.lanes[0].len - 10), p = S.laneAt(0, s); if (!inTower(p[0], p[1])) walk(p[0], p[1], dt); S.attack(me);
  }; }
