// @ts-nocheck: the page is a stand-in (tests/harness/engine-env.mjs); the engine is the real bundle
/* Loop round 6, front G: the first game is the sentence's own. The foes, the things and the words come from the place (a reef crab on four
   legs and rum casks in a pirate harbour, a rogue drone in the air and circuit boards on a station), the shape comes from the sentence's verbs
   and nouns, a place the sentence speaks of is where the game is set, and one twist is laid over it. Each twist is played to the end by a
   scripted player in a real world. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { lockFrom } from "@/lib/visual/style-lock";
import { blueprintFrom } from "@/lib/visual/blueprint";
import { VisualAnalysis } from "@/lib/visual/schema";
import { SHAPES, shapeFor, shapeOf, placeSaid } from "@/lib/creation/shapes";
import { TWISTS, flavourOf, shapeByPlace, twistFor, many } from "@/lib/creation/play-flavour";
import { reachable } from "@/lib/creation/rules";
import { loadEngine, advance, now, FakeRenderer } from "./harness/engine-env.mjs";

const plan = (prompt, env = {}) => { const a = JSON.parse(fs.readFileSync("tests/fixtures/visual-anime.json", "utf8")); Object.assign(a.environment, env); const v = VisualAnalysis.parse(a), lock = lockFrom(v, { prompt }); return blueprintFrom(v, lock, { prompt, tier: "standard", gameplay: true }); };
const quiet = () => { const w = console.warn, e = console.error; console.warn = () => {}; console.error = () => {}; return () => { console.warn = w; console.error = e; }; };
const flush = () => new Promise((r) => setTimeout(r, 0));
const tick = async (n, dt = 50) => { const R = FakeRenderer.last; for (let i = 0; i < n; i++) { advance(dt); R.loopFn(now()); if (i % 10 === 9) await flush(); } };
const W = { spawn: { x: 0, z: 0 }, size: 400 };
const VERB = { delivery: "deliver parcels", escort: "escort the caravan", rescue: "rescue the captives", hunt: "hunt down the warlord", repair: "repair what is broken", beacons: "light the beacons", race: "a race", heist: "a heist: sneak in", defend: "defend against waves of foes", explore: "explore and map", trade: "run a trade route", ritual: "a puzzle with switches" };
const NOUN = ["reactor", "wall", "harbour", "market", "shrine", "tower", "bridge", "windmill", "gate", "dock"];

describe("the first game is the sentence's own", () => {
  it("the foes, the things and the words are the place's: another body, another cargo, another light in every kind of place", () => {
    const pirate = flavourOf("a pirate harbour"), station = flavourOf("a space station"), swamp = flavourOf("a haunted swamp"), cave = flavourOf("a cave of crystals");
    expect(new Set([pirate.foe, station.foe, swamp.foe, cave.foe]).size).toBe(4); expect(new Set([pirate.goods, station.goods, swamp.goods, cave.goods]).size).toBe(4); expect(new Set([pirate.form, station.form, swamp.form, cave.form]).size, "not every foe walks on two legs").toBeGreaterThanOrEqual(2);
    /* what the sentence itself names comes first */ expect(flavourOf("a space station: repair the broken reactor").machine).toBe("reactor"); expect(flavourOf("rescue the miners from the cave").captives).toBe("miners"); expect(many("road wolf")).toBe("road wolves"); expect(many("rune torch")).toBe("rune torches");
    const a = shapeFor("a pirate harbour", W).script, b = shapeFor("a space station", W).script; const foe = (s) => s.templates.find((t) => t.kind === "foe"); expect(foe(a).name).not.toBe(foe(b).name); expect(["biped", "quad", "flyer", "blob", "serpent"]).toContain(foe(a).form); expect(JSON.stringify(a)).not.toMatch(/Raider|Spare part|"Beacon"/); });
  it("the shape comes from the verbs, then from the sentence's own nouns, then from the place; and never two objectives", () => {
    for (const s of SHAPES) expect(shapeFor(`a quiet land: ${VERB[s]}`, W).shape, s).toBe(s);
    expect(["beacons"]).toContain(shapeFor("a rocky coast with a lighthouse", W).shape); expect(["ritual", "delivery"]).toContain(shapeFor("rice terraces with a shrine", W).shape); expect(shapeByPlace("a windmill on a hill", flavourOf("a windmill on a hill"))).toBe("repair");
    for (const words of ["a pirate harbour", "a moon base", "a candy kingdom", "an old forest", "a quiet valley"]) { const r = shapeFor(words, W); expect(SHAPES).toContain(r.shape); expect(r.script.rules.filter((q) => q.on.t === "start" && q.do.some((a) => a.a === "objective")).length, words).toBe(1); const win = r.script.rules.find((q) => q.do.some((a) => a.a === "win")); expect(win && reachable(r.script, win), words).toBe(true); } });
  it("a place the sentence speaks of is where the game is set, in all twelve shapes and ten sentences each", () => { let n = 0;
    for (const s of SHAPES) for (const noun of NOUN) { const words = `${VERB[s]} at the old ${noun}`, own = { name: `the old ${noun}`, x: 70, z: 35 }, places = [{ name: "the near field", x: 18, z: -6 }, { name: "the pond", x: -25, z: 12 }, own, { name: "the far side", x: -60, z: -50 }];
      expect(placeSaid(own.name, words)).toBe(true); expect(placeSaid("the near field", words)).toBe(false);
      const { script, shape } = shapeFor(words, W, places, 0, { twist: "none" }); expect(shape).toBe(s); const goal = script.rules.find((r) => r.on.t === "start").do.find((a) => a.a === "objective").text;
      const spots = [...script.zones, ...(script.things || []).filter((t) => typeof t.x === "number")], at = spots.some((q) => Math.hypot(q.x - own.x, q.z - own.z) < 8);
      expect(at, `${s} / ${noun}: something of the game stands at ${own.name}`).toBe(true); expect(goal.toLowerCase(), `${s} / ${noun}: the goal names it: ${goal}`).toContain(own.name); n++; }
    expect(n).toBe(120);
    /* and the subject's own word: the reactor room on a station whose words say reactor, not the first room in the list */
    const r = shapeFor("a space station: repair the broken reactor", W, [{ name: "the command deck", x: 14, z: 0 }, { name: "the crew quarters", x: -16, z: 8 }, { name: "the reactor room", x: 30, z: 22 }], 0, { twist: "none" }).script, m = r.zones.find((z) => z.id === "machine"); expect([m.x, m.z]).toEqual([30, 22]); expect(JSON.stringify(r.rules[0])).toContain("broken reactor at the reactor room");
    const b = shapeFor("light the beacons on the wall", W, [{ name: "the mill pond", x: 15, z: 5 }, { name: "the old wall", x: 60, z: -20 }], 0, { twist: "none" }).script.things.find((t) => t.id === "beacon1"); expect([b.x, b.z]).toEqual([60, -20]); });
  it("one twist per world from the sentence's hash, never one the shape already is, and every twist is used", () => {
    const ideas = ["a pirate harbour", "a moon base", "a candy kingdom", "an old forest", "a quiet valley", "a neon city", "a desert oasis", "a frozen lake", "a jungle temple", "a viking fjord", "a cave of crystals", "a haunted swamp", "floating ruins", "a wild west street", "a samurai castle", "a space station", "a volcano island", "a walled town", "an underwater dome", "a canyon", "a farm", "a mine", "a harbour town", "a ghost ship"], seen = new Set(ideas.map((w) => shapeFor(w, W).twist));
    for (const t of TWISTS) expect([...seen], t).toContain(t); expect(twistFor("a", "race")).not.toBe("clock"); for (let i = 0; i < 40; i++) { expect(["clock", "rival"]).not.toContain(twistFor("r" + i, "race")); expect(twistFor("h" + i, "heist")).not.toBe("watch"); }
    const r = shapeFor("a pirate harbour", W); expect(r.script.rules.some((q) => String(q.id || "").startsWith(`tw-${r.twist}`))).toBe(true); expect(shapeFor("a pirate harbour", W).twist, "the same sentence, the same twist").toBe(r.twist); });
  it("a scripted player finishes a game under every twist in a real world, and each twist is felt before the end", async () => { const E = await loadEngine(), done = quiet();
    try { const bp = plan("a quiet village in a green valley", { terrain: "valley", water: "lake" }), s0 = bp.spawn, w = await E.kit.blueprintWorld(bp, {}); await tick(20); const H = (x, z) => w.land.heightAt(x, z), WP = { spawn: { x: s0.x, z: s0.z }, size: bp.size };
      const go = async (x, z, n = 3) => { w.ctl.place(x, H(x, z) + 0.6, z, 0); await tick(n); }, ruleFoes = () => w.life.foes.filter((q) => q.rule && q.alive), until = async (ok, max = 4000) => { for (let i = 0; i < max && !ok(); i += 10) await tick(10, 100); return ok(); };
      for (const twist of TWISTS) { const { script } = shapeFor("a pirate harbour: light the beacons", WP, [], 0, { twist }); await go(s0.x, s0.z); await w.applyLife({ rules: { script } }); await tick(4); const g = w.life.game; expect(g, twist).toBeTruthy(); const weather = [], said = []; const hw = g.host.weather, hs = g.host.say; g.host.weather = (k) => { weather.push(k); return hw && hw(k); }; g.host.say = (a, b) => { said.push(String(a)); return hs && hs(a, b); };
        const ent = (id) => g.entities().find((e) => e.id === id);
        if (twist === "clock") { await tick(40); const before = ruleFoes().length; await until(() => ruleFoes().length > before); expect(ruleFoes().length, "when the time is out more foes come").toBeGreaterThan(before); expect(g.over, "and the game is not lost by it").toBeFalsy(); }
        if (twist === "storm") { await until(() => weather.includes("storm")); expect(weather, "the weather turns").toContain("storm"); expect(ruleFoes().length).toBeGreaterThan(0); }
        if (twist === "rival") { expect(g.state.rival).toBe(0); await until(() => g.state.rival >= 2, 1200); expect(g.state.rival, "the rival gains while you wait").toBeGreaterThanOrEqual(2); expect(g.over).toBeFalsy(); }
        if (twist === "watch") { const guard = ent("twwatch"); expect(guard, "a watcher stands in the way").toBeTruthy(); const x0 = guard.x, z0 = guard.z; await until(() => Math.hypot(guard.x - x0, guard.z - z0) > 1, 600); expect(Math.hypot(guard.x - x0, guard.z - z0), "and walks its round").toBeGreaterThan(1); const n0 = ruleFoes().length; await go(guard.x + 0.6, guard.z + 0.6, 6); await until(() => ruleFoes().length > n0, 300); expect(ruleFoes().length, "seen: foes are called").toBeGreaterThan(n0); expect(g.over, "being seen does not lose this game").toBeFalsy(); }
        if (twist === "prize") { const p = ent("twprize"); expect(p && p.alive !== false, "the prize is in the world").toBeTruthy(); const x0 = p.x, z0 = p.z; await until(() => Math.hypot(p.x - x0, p.z - z0) > 3, 1200); expect(Math.hypot(p.x - x0, p.z - z0), "the prize does not stay put").toBeGreaterThan(3); const coins0 = w.life.coins ? w.life.coins() : null; await go(p.x, p.z, 6); expect(ent("twprize") && ent("twprize").alive !== false, "and it can be caught").toBeFalsy(); expect(said.join("|")).toMatch(/You caught/); void coins0; }
        if (twist === "hunted") { await tick(10); const st = ruleFoes(); expect(st.length, "something is on the trail from the start").toBeGreaterThanOrEqual(1); for (const f of st) f.hurt(99999); await tick(6); expect(said.join("|")).toMatch(/is beaten/); }
        /* then the game itself is played to the end */
        for (let round = 0; round < 14 && !g.over; round++) { for (const f of ruleFoes()) f.hurt(99999); await tick(4);
          for (const e of g.entities().filter((q) => q.kind === "pickup" && q.alive !== false).slice()) { if (g.over) break; await go(e.x, e.z); }
          for (const e of g.entities().filter((q) => q.kind === "switch" && !q.open).slice()) { if (g.over) break; await go(e.x + 0.8, e.z); g.interact(); await tick(2); }
          for (const [, z] of g.core.zones) { if (g.over) break; await go(z.x, z.z); for (const f of ruleFoes()) f.hurt(99999); await tick(4); await go(s0.x + 60, s0.z + 60, 1); } }
        expect(g.over, `${twist}: the game is won`).toBe("won"); expect(ent("wayon").open, `${twist}: the way on stands open`).toBe(true); expect(weather[weather.length - 1], `${twist}: the weather is clear at the end`).toBe("clear"); for (const v of Object.values(g.state)) expect(Number.isFinite(v)).toBe(true);
        await w.applyLife({ rules: {} }); await tick(3); }
    } finally { done(); } }, 160000);
});
