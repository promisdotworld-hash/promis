// @ts-nocheck
/* Loop round 2, front W: every world its own. Each test fails on the round 1 code. */
import { describe, it, expect } from "vitest";
import { scriptByRules, recipeOf, landUse, lookFor } from "@/lib/visual/worldscript-plan";
import { wantedMarks, sitesOf, alikeScripts } from "@/lib/visual/worldscript-traits";
import { unreached, walkableOf, lotsOf, evalScript } from "@/lib/visual/worldscript";
import { planFor, firstView } from "./harness/see-world";

const names = (s) => s.zones.map((q) => q.name);
describe("the whole sentence bends the land", () => {
  it("a samurai castle town is a keep over terraces behind a wet moat, with cherry trees: not the medieval town's map", () => { for (const seed of [2, 8]) { const j = scriptByRules("a samurai castle town on terraces", seed), m = scriptByRules("a medieval walled town", seed);
      expect(j.settle.map((t) => t.kind).slice(0, 2)).toEqual(["walled", "terraces"]); expect(j.water.some((w) => w.kind === "river")).toBe(true); expect(j.look.plants).toBe("blossom"); expect(names(j)).toContain("the tenshu keep"); expect(j.marks.map((q) => q.name)).toContain("the torii gate");
      expect(m.settle[0].kind).toBe("walled"); expect(names(m)).toContain("the river gate"); expect(m.marks.map((q) => q.name)).toContain("the church"); expect(m.look.plants).toBe("round"); expect(unreached(j)).toEqual([]); expect(unreached(m)).toEqual([]);
      const ev = evalScript(j), keep = j.zones.find((q) => q.id === "keep"), town = j.zones.find((q) => q.id === "town"); expect(ev.height(keep.x, keep.z)).toBeGreaterThan(ev.height(town.x, town.z) + 6); } });
  it("a moon base is modules in rows with tubes among small craters; a crater colony digs a pit inside one great crater", () => { const moon = scriptByRules("a moon base", 3), col = scriptByRules("a crater colony", 3);
    expect(moon.settle.map((t) => t.kind)).toEqual(expect.arrayContaining(["grid", "ribbon"])); expect(moon.ops.filter((o) => o.op === "crater").length).toBeGreaterThanOrEqual(6); expect(names(moon)).toContain("the landing pad"); expect(lotsOf(moon, 60).lots.length).toBeGreaterThanOrEqual(16);
    expect(names(col)).toContain("the mining pit"); expect(col.settle.some((t) => t.kind === "ribbon")).toBe(true); expect(col.ops.filter((o) => o.op === "crater").length).toBe(2); });
  it("vikings build longhouses up the fjord bank under pines; pirates a fort over a sand harbour; the haunted place is fogged, its trees bare", () => { const v = scriptByRules("a viking fjord", 5), p = scriptByRules("a pirate harbour", 5), h = scriptByRules("a haunted swamp", 5);
    expect(v.settle.map((t) => t.kind).slice(0, 2)).toEqual(["harbour", "ribbon"]); expect(v.look.plants).toBe("pine"); expect(names(v)).toContain("the mead hall"); expect(v.ops.some((o) => o.op === "cut")).toBe(true);
    expect(p.settle.some((t) => t.kind === "walled")).toBe(true); expect(["sand", "shell"]).toContain(p.look.ground); expect(names(p)).toContain("the fort"); expect(h.look.plants).toBe("dead"); expect(h.look.weather).toBe("fog"); });
  it("two kinds of land in one sentence are laid together: a harbour below a castle hill, a farm valley with a pond, a village town by a river", () => { const a = scriptByRules("a harbour below a castle hill", 4), ev = evalScript(a), hb = a.settle[0], cs = a.settle.find((t) => t.kind === "walled");
    expect(hb.kind).toBe("harbour"); expect(cs).toBeTruthy(); expect(ev.height(cs.x, cs.z)).toBeGreaterThan(ev.height(hb.x, hb.z) + 12); expect(unreached(a)).toEqual([]);
    expect(scriptByRules("a farm valley with a pond", 4).water.map((w) => w.kind)).toEqual(expect.arrayContaining(["river", "lake"])); expect(scriptByRules("a ninja village by a river", 4).water.some((w) => w.kind === "river")).toBe(true); });
  it("the stronger word decides the kind of land: a crashed starship is a wreck, a dwarven mine under a mountain is a cave, a medieval market town by a river is a town", () => { expect(recipeOf("a crashed starship in the dunes")).toBe("wreck"); expect(recipeOf("a dwarven mine under a mountain")).toBe("cave"); expect(recipeOf("a medieval market town by a river")).toBe("castle"); expect(recipeOf("a space station")).toBe("station"); expect(recipeOf("a mountain monastery")).toBe("mountain"); });
});
describe("landmarks and outlying places stand where the land puts them", () => {
  it("the words name landmarks, the land sets them: a lighthouse by the sea, a watchtower on high ground, never inside a house or off the land", () => { const s = scriptByRules("a pirate cove with a lighthouse", 6), ok = walkableOf(s), site = sitesOf(s), lh = s.marks.find((m) => m.name === "the lighthouse"); expect(lh).toBeTruthy();
    const near = site.filter((q) => Math.hypot(q.x - lh.x, q.z - lh.z) < 16); expect(Math.min(...near.map((q) => q.shore))).toBeLessThanOrEqual(32); for (const m of s.marks) expect(ok(m.x, m.z), m.name).toBe(true);
    const t = scriptByRules("a farm valley with a watchtower", 6), tw = t.marks.find((m) => m.name === "the tower"), ev = evalScript(t), hs = sitesOf(t).map((q) => q.h).sort((a, b) => a - b); expect(ev.height(tw.x, tw.z)).toBeGreaterThan(hs[hs.length >> 1]);
    expect(wantedMarks("a quiet meadow")).toEqual([]); });
  it("in the planned world a landmark is a building of its own with its name, clear of every other, and the start faces the most of the place", () => { const { bp, script } = planFor("a samurai castle town on terraces"), lm = bp.structures.filter((q) => /^lm-/.test(q.id)); expect(lm.length).toBeGreaterThanOrEqual(2); expect(lm.map((q) => q.note)).toContain("the pagoda");
    for (const m of lm) for (const q of bp.structures) if (q !== m && q.kind !== "bridge") expect(Math.hypot(q.x - m.x, q.z - m.z), `${m.note} / ${q.id}`).toBeGreaterThan(((q.size || 6) + m.size) * 0.4);
    for (const w of ["a samurai castle town on terraces", "a frozen lake town", "a harbour below a castle hill", "a viking fjord", "an archipelago of fishing villages"]) { const v = firstView(planFor(w).bp); expect(v.builds + v.marks * 3, w).toBeGreaterThanOrEqual(5); expect(v.crowd, w + ": a building on the start").toBe(0); expect(v.plantsAtStart, w + ": plants on the start").toBe(0); } /* the start faces the place, never away from it */
    expect(script.marks.length).toBe(lm.length); });
  it("outlying places are named by the people of the place and none stands out in a corner", () => { const s = scriptByRules("a haunted graveyard village", 9), out = s.zones.filter((q) => /^out/.test(q.id)); expect(out.length).toBeGreaterThanOrEqual(1); expect(out.some((q) => /hanging tree|witch|graves|bell|crows/.test(q.name))).toBe(true);
    for (const w of ["a medieval walled town", "a wild west main street", "a jungle temple", "a frozen lake town"]) { const k = scriptByRules(w, 12); for (const q of k.zones.filter((z) => /^out/.test(z.id))) expect(Math.min(...k.settle.filter((t) => Math.hypot(t.x - q.x, t.z - q.z) > 1).map((t) => Math.hypot(t.x - q.x, t.z - q.z) - t.r), ...k.zones.filter((z) => z !== q).map((z) => Math.hypot(z.x - q.x, z.z - q.z) - z.r)), `${w}: ${q.name}`).toBeLessThan(150); } }); /* C15: where nobody asked for people ("a jungle temple") an outlying place is a named place with no hamlet, so its neighbour may be another named place */
  it("open land is cut to what stands on it: no town in a field four times its size, and at least half the land is near something", () => { for (const w of ["a medieval walled town", "a wild west main street", "a frozen lake town", "a haunted graveyard village", "a candy kingdom"]) { const s = scriptByRules(w, 21); expect(s.size, w).toBeLessThanOrEqual(340); expect(landUse(s), w).toBeGreaterThanOrEqual(0.5); expect(unreached(s), w).toEqual([]); }
    expect(scriptByRules("a medieval walled town", 21, { sizeM: 400 }).size).toBe(400); /* a size the creator asked for is kept */ });
  it("a village is built along its lane: 18 houses or more, still loose", () => { const { bp } = planFor("a wild west main street"), n = bp.structures.filter((q) => q.kind !== "bridge").length; expect(n).toBeGreaterThanOrEqual(18); expect(n).toBeLessThan(26); });
});

describe("a creator never gets the same map twice", () => {
  it("the same words again are laid as another place when the first is given as an earlier world; and the reviewer says so when a world is a copy", async () => { const { eyeVerdicts, ownWorld } = await import("@/lib/review/eyes");
    const w = "a medieval walled town", a = scriptByRules(w, 31), same = scriptByRules(w, 31), again = scriptByRules(w, 31, { avoid: [a] }); expect(alikeScripts(a, same)).toBe(1); expect(alikeScripts(a, again)).toBeLessThan(alikeScripts(a, same)); expect(JSON.stringify(again.settle)).not.toBe(JSON.stringify(a.settle));
    expect(alikeScripts(scriptByRules("a moon base", 3), scriptByRules("a pirate harbour", 3))).toBeLessThan(0.4);
    const one = planFor(w, 31).bp, copy = planFor(w, 31).bp, other = planFor("a viking fjord", 31).bp; expect(ownWorld(copy, [other, one])).toEqual({ alike: 1, index: 1 });
    const bad = eyeVerdicts(w, copy, { earlier: [one] }).find((v) => /its own place/.test(v.claim.text)), good = eyeVerdicts(w, copy, { earlier: [other] }).find((v) => /its own place/.test(v.claim.text)); expect(bad.state).toBe("missing"); expect(bad.evidence).toMatch(/100% alike to your earlier world 1/); expect(good.state).toBe("met"); expect(eyeVerdicts(w, copy).some((v) => /its own place/.test(v.claim.text))).toBe(false); });
});
