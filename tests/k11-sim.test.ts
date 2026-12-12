// @ts-nocheck
/* Front K11: kit 11, the dungeon RPG / MMO-lite, headless: the run as plain arithmetic in the engine file alone, played by a scripted party.
   The feel checks: a bot tank holds threat on every boss for the whole fight; the bot healer keeps the party alive on normal (and without him
   the party falls); the final boss changes phase at 66 and 33 percent, each with an attack it did not use before; a scripted party clears the
   dungeon in 10 to 20 minutes of game time; loot drops by rarity from the bosses. Also: four original classes by role with seven abilities,
   cooldowns, a global cooldown and a resource each; tab-target; threat and taunt; levels to 10 with a talent choice every second level; gear
   slots that change stats and a vendor; quests of four kinds with rewards; the run shared through the session core (a guest takes a bot's
   place, his casts reach the host, the host's word reaches him). Fails on the code before it: there was no dungeon kit. */
import { describe, it, expect } from "vitest";
import fs from "fs";
import { planFor } from "./harness/see-world";
import { makeDungeon } from "@/lib/kits/dungeon";

const K = () => new Function(`${fs.readFileSync("engine/src/99990d-dungeon.js", "utf8")}\nreturn { pkDunSim, pkDunBot, pkDunPlay, pkDunRoute, pkDunNet, PK_DUN, PK_DUN_CLASSES, PK_DUN_TALENTS, PK_DUN_RARITY, PK_DUN_SLOTS };`)();
const SESSION = () => new Function("performance", "crypto", "console", `${fs.readFileSync("engine/src/99999f-session.js", "utf8")}\nreturn { pkSessionCore };`)({ now: () => 0 }, globalThis.crypto, console);
const hub = () => { const nodes = new Map(), q = []; return { transport() { let me = null; return { start(m, cb) { me = m; cb.onRoom(m.room); for (const [id, n] of [...nodes]) { n.onPeer(m.id); cb.onPeer(id); } nodes.set(m.id, cb); }, send(to, msg) { const s = JSON.stringify(msg), from = me.id; q.push(() => { const n = nodes.get(to); if (n && nodes.has(from)) n.onMessage(from, JSON.parse(s)); }); }, stop() { nodes.delete(me.id); for (const n of nodes.values()) n.onLeave(me.id); } }; }, flush() { for (let i = 0; i < 20 && q.length; i++) for (const f of q.splice(0)) f(); } }; };
const SENT = ["a dwarven dungeon raid with a healer and a tank", "en dvärgräd i en grotta med helare och tank", "a quest hub town at the edge of a cursed forest"];
const plans = new Map(); const cfgOf = (w, o = {}) => { if (!plans.has(w)) plans.set(w, makeDungeon(planFor(w).bp, w).dungeon); return { ...plans.get(w), humans: [], ...o }; };
const runs = new Map(); const run = (w, seed, o = {}) => { const k = `${w}|${seed}|${JSON.stringify(o)}`; if (!runs.has(k)) runs.set(k, K().pkDunPlay(cfgOf(w, { seed, ...o.cfg }), { max: 2400, idle: o.idle })); return runs.get(k); };
/** a quiet sim: the party in the start room, one foe brought next to it */
const quiet = (E, w = SENT[0]) => { const S = E.pkDunSim(cfgOf(w, { seed: 3 })), r = S.rooms[0]; for (const m of S.mobs) { m.x += 5000; m.hx += 5000; } const m = S.mobs.find((q) => !q.boss); m.x = r.x; m.z = r.z + 2.5; m.hx = m.x; m.hz = m.z; m.hp = m.maxHp = 1e6; return { S, m }; };

describe("front K11: the dungeon run, headless", () => {
  it("four original classes, one per role: seven abilities each with cooldowns and costs, a resource of their own", () => {
    const E = K(), C = E.PK_DUN_CLASSES, ids = Object.keys(C); expect(ids.length).toBe(4);
    expect(ids.map((k) => C[k].role).sort()).toEqual(["healer", "melee", "ranged", "tank"]);
    const res = ids.map((k) => C[k].res); expect(new Set(res).size).toBe(4); for (const r of res) expect(r).not.toMatch(/^(rage|mana|energy|focus|runic power)$/i);
    for (const k of ids) { expect(C[k].ab.length).toBeGreaterThanOrEqual(6); expect(C[k].ab.length).toBeLessThanOrEqual(8); expect(C[k].ab.some((a) => a.cd >= 30)).toBe(true); expect(C[k].ab.some((a) => a.cost > 0)).toBe(true); }
    const names = ids.flatMap((k) => [C[k].name, ...C[k].ab.map((a) => a.name)]).join(" "); expect(names).not.toMatch(/\b(warrior|paladin|priest|rogue|mage|shaman|druid|warlock|hunter|fireball|frostbolt|sinister strike|flash heal|heroic strike)\b/i);
  });

  it("tab-target, a global cooldown, cooldowns and the resource are honoured", () => {
    const E = K(), { S, m } = quiet(E), me = S.heroes[2]; /* the duskblade */ me.x = m.x; me.z = m.z - 2;
    const m2 = S.mobs.find((q) => !q.boss && q !== m); m2.x = m.x + 6; m2.z = m.z; m2.hx = m2.x; m2.hz = m2.z;
    expect(S.tab(me).id).toBe(m.id); expect(S.tab(me).id).toBe(m2.id); expect(S.tab(me).id).toBe(m.id); /* nearest first, then cycles */
    const hp0 = m.hp, r0 = me.res; expect(S.cast(me, 0)).toBe(true); expect(m.hp).toBeLessThan(hp0); expect(me.res).toBe(r0 - E.PK_DUN_CLASSES.duskblade.ab[0].cost);
    expect(S.cast(me, 3)).toBe(false); /* the global cooldown */ for (let i = 0; i < 11; i++) S.step(0.1); expect(S.cast(me, 3)).toBe(true); for (let i = 0; i < 11; i++) S.step(0.1); expect(S.cast(me, 3)).toBe(false); /* its own 6 s cooldown */
    me.res = 0; for (let i = 0; i < 11; i++) S.step(0.1); expect(S.cast(me, 0)).toBe(false); /* no Edge, no cut */
    me.target = null; me.res = 100; for (let i = 0; i < 11; i++) S.step(0.1); expect(S.cast(me, 0)).toBe(false); /* nothing targeted */
  });

  it("threat: damage builds it (the tank's counts three times), healing spreads it, a taunt takes the foe at once", () => {
    const E = K(), { S, m } = quiet(E), [tank, heal, dps] = S.heroes; for (const h of S.heroes) { h.x = m.x; h.z = m.z - 2; } heal.z -= 8;
    S.target(dps, m); S.cast(dps, 3); expect(S.topOf(m)).toBe(dps);
    S.target(tank, m); for (let i = 0; i < 12; i++) S.step(0.1); expect(S.cast(tank, 1)).toBe(true); expect(S.topOf(m)).toBe(tank); expect(m.threat[0]).toBeGreaterThan(m.threat[2]);
    tank.hp -= 400; for (let i = 0; i < 12; i++) S.step(0.1); const h0 = m.threat[1] || 0; S.cast(heal, 0, tank); expect(m.threat[1]).toBeGreaterThan(h0);
    for (let i = 0; i < 30; i++) S.step(0.1); expect(m.target).toBe(0);
  });

  it("feel: a bot tank holds threat on every boss for the whole fight", () => {
    for (const w of SENT) for (const seed of [1, 2]) { const S = run(w, seed); expect(S.cleared, w).toBe(true);
      for (const id of ["mini0", "mini1", "boss"]) { const F = S.log.bossFight[id]; expect(F, id).toBeTruthy(); expect(F.onTank / F.samples, `${w} ${id}`).toBeGreaterThanOrEqual(0.98); expect(F.maxOff, `${w} ${id}`).toBeLessThan(1.5); } }
  });

  it("feel: the bot healer keeps the party alive on normal; without him the party falls", () => {
    for (const w of SENT) for (const seed of [1, 2, 3]) { const S = run(w, seed); expect(S.log.deaths, `${w} ${seed}`).toBe(0); expect(S.log.wipes).toBe(0); expect(S.log.low).toBeLessThan(0.9); }
    const S = run(SENT[0], 1, { idle: [1] }); expect(S.cleared).toBe(false); expect(S.log.wipes).toBeGreaterThan(0);
  });

  it("feel: the final boss changes phase at 66 and 33 percent, each with an attack it did not use before", () => {
    for (const w of SENT) { const S = run(w, 2), P = S.log.phases; expect(P.map((p) => p.phase)).toEqual([2, 3]); expect(P[0].pct).toBeLessThanOrEqual(66); expect(P[0].pct).toBeGreaterThan(55); expect(P[1].pct).toBeLessThanOrEqual(33); expect(P[1].pct).toBeGreaterThan(22);
      const A = S.log.attacks.filter((a) => a.m === "boss"), before = (k, t) => A.filter((a) => a.kind === k && a.t < t).length;
      expect(A.some((a) => a.kind === "slam" && a.phase === 1)).toBe(true);
      expect(before("stones", P[0].t)).toBe(0); expect(A.filter((a) => a.kind === "stones").length).toBeGreaterThan(0);
      expect(before("whirl", P[1].t)).toBe(0); expect(A.filter((a) => a.kind === "whirl").length).toBeGreaterThan(0);
      expect(A.every((a) => a.kind !== "stones" || a.phase >= 2)).toBe(true); expect(A.every((a) => a.kind !== "whirl" || a.phase >= 3)).toBe(true); }
  });

  it("telegraphs land after their warning on whoever stands in them, and a kick cancels a lesser boss's slam", () => {
    const E = K(), S = E.pkDunSim(cfgOf(SENT[0], { seed: 4 })), b = S.mob("mini0"), h = S.heroes[3]; h.x = b.x + 20; h.z = b.z;
    S.tele.push({ by: b.id, x: h.x, z: h.z, r: 4, at: S.t + 1, dmg: 300, kind: "slam", warn: 1, kicked: true }); const hp0 = h.hp; S.step(0.5); expect(h.hp).toBe(hp0); S.step(0.6); expect(h.hp).toBeLessThan(hp0);
    const d = S.heroes[2]; d.x = b.x; d.z = b.z - 2; S.target(d, b); S.tele.push({ by: b.id, x: d.x, z: d.z, r: 4, at: S.t + 2, dmg: 300, kind: "slam", warn: 2, kicked: true }); expect(S.cast(d, 4)).toBe(true); expect(S.tele.length).toBe(0);
  });

  it("feel: a scripted party clears the dungeon in 10 to 20 minutes of game time", () => {
    for (const w of SENT) for (const seed of [1, 2, 3]) { const S = run(w, seed); expect(S.cleared, `${w} ${seed}`).toBe(true); expect(S.log.clearedAt).toBeGreaterThanOrEqual(600); expect(S.log.clearedAt).toBeLessThanOrEqual(1200); expect(S.mobs.filter((m) => m.alive).length).toBe(0); }
  });

  it("feel: loot drops by rarity from the bosses (one uncommon or better from a lesser boss, two rare or better from the last)", () => {
    const E = K(), rank = Object.fromEntries(E.PK_DUN_RARITY.map((r, i) => [r.id, i]));
    for (const w of SENT) { const S = run(w, 1), from = (id) => S.log.drops.filter((d) => d.from === id).map((d) => d.item);
      for (const id of ["mini0", "mini1"]) { const it = from(id); expect(it.length, id).toBe(1); expect(rank[it[0].rarity]).toBeGreaterThanOrEqual(1); expect(E.PK_DUN_SLOTS).toContain(it[0].slot); }
      const it = from("boss"); expect(it.length).toBe(2); for (const x of it) expect(rank[x.rarity]).toBeGreaterThanOrEqual(2);
      expect(S.heroes.some((h) => Object.keys(h.gear).length > 0)).toBe(true); }
    const S = E.pkDunSim(cfgOf(SENT[0], { seed: 9 })), n = {}; for (let i = 0; i < 4000; i++) { const r = S.roll(0).rarity; n[r] = (n[r] || 0) + 1; }
    expect(n.common).toBeGreaterThan(n.uncommon); expect(n.uncommon).toBeGreaterThan(n.rare); expect(n.rare).toBeGreaterThan(n.epic); expect(n.epic).toBeGreaterThan(80);
  });

  it("gear slots change stats; the vendor buys what the bag holds and sells healing draughts", () => {
    const E = K(), S = E.pkDunSim(cfgOf(SENT[0], { seed: 2 })), t = S.heroes[0], d = S.heroes[2];
    const hp0 = t.maxHp, p0 = S.power(d); S.equip(t, { id: "x", name: "runed helm", slot: "head", rarity: "rare", stam: 22, power: 0, spirit: 0, value: 30 }); expect(t.maxHp).toBe(hp0 + 220);
    S.equip(d, { id: "y", name: "runed blade", slot: "weapon", rarity: "rare", stam: 0, power: 22, spirit: 0, value: 30 }); expect(S.power(d)).toBeGreaterThan(p0);
    S.bag.push({ id: "j", name: "a bent spoon", slot: null, rarity: "junk", value: 7 }, { id: "k", name: "worn hood", slot: "head", rarity: "common", value: 8 }); const me = S.heroes[2];
    expect(S.sellAll(me)).toBe(15); expect(S.bag.length).toBe(0); me.gold = 30; const p = me.potions; expect(S.buy(me, "draught")).toBe(true); expect(me.potions).toBe(p + 1); expect(me.gold).toBe(5); expect(S.buy(me, "draught")).toBe(false);
  });

  it("levels to 10 with a talent choice every second level, and talents change stats", () => {
    const E = K(), S = E.pkDunSim(cfgOf(SENT[0], { seed: 2 })), h = S.heroes[0]; S.gainXp(h, 1e6); expect(h.lvl).toBe(10); expect(h.pending).toBe(5);
    const hp0 = h.maxHp; S.pickTalent(h, 0); S.pickTalent(h, 0); expect(S.pickTalent(h, 1)).toBe(true); expect(h.talents.map((t) => t.name)).toEqual(["Stone Skin", "Broad Shoulders", "Quick Recovery"]); expect(h.maxHp).toBeGreaterThan(hp0);
    S.pickTalent(h, 0); S.pickTalent(h, 0); expect(h.pending).toBe(0); expect(S.pickTalent(h, 0)).toBe(false); S.gainXp(h, 1e6); expect(h.lvl).toBe(10);
    for (const k of Object.keys(E.PK_DUN_TALENTS)) { expect(E.PK_DUN_TALENTS[k].length).toBe(5); for (const tier of E.PK_DUN_TALENTS[k]) expect(tier.length).toBe(2); }
    const R = run(SENT[0], 1); expect(Math.min(...R.heroes.map((q) => q.lvl))).toBeGreaterThanOrEqual(6); expect(R.log.talents.length).toBeGreaterThanOrEqual(8);
  });

  it("quests of four kinds: kill, collect, talk and escort complete in a run and pay XP, gold and gear; the captive must live", () => {
    const S = run(SENT[0], 1); expect(new Set(S.quests.map((q) => q.verb))).toEqual(new Set(["kill", "collect", "escort", "talk"]));
    for (const q of S.quests) { expect(q.done, q.id).toBe(true); expect(q.turned, q.id).toBe(true); }
    expect(S.relics.every((r) => r.taken)).toBe(true); expect(S.captive.safe).toBe(true); expect(S.me().gold).toBeGreaterThan(0);
    const E = K(), T = E.pkDunSim(cfgOf(SENT[0], { seed: 1 })), q = T.quests.find((x) => x.verb === "talk"); expect(T.turnIn(q.id)).toBe(false); T.accept(q.id); T.talk(q.target); expect(q.done).toBe(true);
    const x0 = T.heroes[0].xp, lv = T.heroes[0].lvl, g0 = T.me().gold; expect(T.turnIn(q.id)).toBe(true); expect(T.heroes[0].xp + T.heroes[0].lvl * 1000).toBeGreaterThan(x0 + lv * 1000); expect(T.me().gold).toBe(g0 + q.reward.gold); expect(T.turnIn(q.id)).toBe(false);
    const U = E.pkDunSim(cfgOf(SENT[0], { seed: 1 })), eq = U.quests.find((x) => x.verb === "escort"); U.accept(eq.id); U.captive.found = true; U.captive.alive = false; const b = U.mob("boss"); U.kill(b, U.heroes[2]); expect(eq.done).toBe(false);
  });

  it("the run is shared through the session: a guest takes a bot's place, his casts reach the host, the host's word reaches him", () => {
    const E = K(), C = SESSION(), H = hub(); const hs = C.pkSessionCore({ transport: H.transport(), id: "aaaaaaaaaaaa", name: "Host" }), gs = C.pkSessionCore({ transport: H.transport(), id: "bbbbbbbbbbbb", name: "Guest" });
    hs.join("world"); gs.join("world"); H.flush(); expect(hs.host).toBe(true); expect(gs.host).toBe(false);
    const cfg = cfgOf(SENT[0], { seed: 5 }), hostSim = E.pkDunSim({ ...cfg, humans: ["aaaaaaaaaaaa"] }), guestSim = E.pkDunSim({ ...cfg, humans: ["bbbbbbbbbbbb"], mirror: true });
    const hn = E.pkDunNet(hostSim, hs, "aaaaaaaaaaaa"), gn = E.pkDunNet(guestSim, gs, "bbbbbbbbbbbb"); expect(hostSim.heroes.filter((h) => h.human).length).toBe(1); hn.join("bbbbbbbbbbbb");
    const onHost = hostSim.byId("bbbbbbbbbbbb"); expect(onHost).toBeTruthy(); expect(onHost.human).toBe(true); expect(onHost.role).toBe("ranged"); /* the free damage dealer's place; the host plays the other */
    const bots = hostSim.heroes.filter((h) => !h.human); expect(bots.map((h) => h.role).sort()).toEqual(["healer", "tank"]);
    for (let i = 0; i < 3; i++) { hostSim.step(0.05); hn.update(0.05); gn.update(0.05); H.flush(); }
    const mine = guestSim.byId("bbbbbbbbbbbb"); expect(mine && mine.i).toBe(onHost.i); mine.x = 7; mine.z = 3; for (let i = 0; i < 4; i++) { hostSim.step(0.05); hn.update(0.05); gn.update(0.05); H.flush(); } expect(onHost.x).toBeCloseTo(7, 1);
    const m = hostSim.mobs.find((q) => !q.boss); m.x = onHost.x; m.z = onHost.z + 10; for (let i = 0; i < 25; i++) { hostSim.step(0.05); hn.update(0.05); H.flush(); } const hp0 = m.hp;
    gn.act("cast", { s: 0, m: m.id }); H.flush(); expect(m.hp).toBeLessThan(hp0); expect(onHost.cd.length).toBe(7);
    for (let i = 0; i < 4; i++) { hostSim.step(0.05); hn.update(0.05); gn.update(0.05); H.flush(); } expect(guestSim.mobs[hostSim.mobs.indexOf(m)].hp).toBe(Math.round(m.hp));
    hn.leave("bbbbbbbbbbbb"); expect(onHost.human).toBe(false); expect(onHost.id).toBe("bot" + onHost.i); /* the bot takes the place back */
  });
});
