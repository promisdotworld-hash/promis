// @ts-nocheck
/* Loop round 4, front W. Each test fails on the round 3 code. */
import { describe, it, expect } from "vitest";
import { scriptByRules } from "@/lib/visual/worldscript-plan";
import { themeOf } from "@/lib/visual/worldscript-traits";
import { runReview } from "@/lib/review/service";
import { planFor } from "./harness/see-world";
import { unreached } from "@/lib/visual/worldscript";
import { claimsByRules, factsOf, matchClaims } from "@/lib/review";

describe("a script carries the theme words of its sentence", () => {
  it("a neon city says neon and future, a medieval town says old, a plain meadow says now", () => {
    const n = scriptByRules("a neon city in the rain", 3); expect(n.theme[0]).toBe("future"); expect(n.theme).toContain("neon"); expect(n.theme).toContain("city");
    const m = scriptByRules("a medieval walled town", 3); expect(m.theme[0]).toBe("old"); expect(m.theme).toContain("medieval");
    expect(themeOf("a quiet meadow")).toEqual(["now"]); expect(scriptByRules("a pirate cove with a lighthouse", 2).theme).toEqual(expect.arrayContaining(["old", "pirate", "harbour"])); });
});
describe("the review knows the creator's other worlds", () => {
  it("the review round asks for the earlier worlds and judges 'its own place' against them", async () => { const w = "a medieval walled town", bp = planFor(w, 5).bp, docs = {}; let asked = 0;
    const deps = { getDoc: async (k) => docs[k] ?? null, putDoc: async (k, v) => { docs[k] = v; }, world: async () => ({ bp, made: [] }), applyFree: async () => null, earlier: async () => { asked++; return [JSON.parse(JSON.stringify(bp))]; }, model: false, usdOf: () => 0 };
    const r = await runReview({ id: "p1", prompt: w, current: 1 }, {}, deps); expect(asked).toBe(1); const own = r.doc.rounds[0].verdicts.find((v) => /its own place/.test(v.claim.text)); expect(own).toBeTruthy(); expect(own.state).toBe("missing"); });
});

describe("two ideas of one kind of land do not share a surface, their outlying places or their names", () => {
  const S = (w, seed = 4) => scriptByRules(w, seed), out = (s) => s.zones.filter((q) => /^out/.test(q.id)).map((q) => q.name);
  it("a cove is rock where the harbour is sand; a canyon is red earth; a gingerbread village has firs in icing snow; a ninja grove is misty on leaf litter", () => {
    expect(S("a pirate cove with a lighthouse").look.ground).toBe("rock"); expect(["sand", "shell"]).toContain(S("a pirate harbour").look.ground); /* round 6: white shell sand */ expect(S("a desert canyon with a river").look.ground).toBe("dirt");
    const g = S("a gingerbread village").look, c = S("a candy kingdom").look; expect(g.ground).toBe("biscuit"); expect(c.ground).toBe("sugar"); /* round 6: baked ground with icing paths, where the candy kingdom is pink sugar */ expect(g.weather).toBe("snow"); expect(c.plants).toBe("round");
    const n = S("a ninja village in a bamboo forest").look; expect(n).toMatchObject({ ground: "dirt", plants: "bamboo", weather: "fog" }); expect(S("a samurai castle town on terraces").look.ground).toBe("moss");
    expect(["sand", "dust"]).toContain(S("a crater colony").look.ground); expect(S("a moon base").look.ground).toBe("rock"); expect(S("a medieval market town by a river").look.plants).toBe("blossom"); expect(S("a medieval walled town").look.plants).toBe("round"); });
  it("outlying places are named by the sentence's own hash from a wide pool, and are not all farms", () => { const a = out(S("a farm valley with a windmill")), b = out(S("a canal town")), c = out(S("a medieval walled town"));
    const shared = (x, y) => x.filter((n) => y.includes(n)).length; expect(shared(a, b) + shared(a, c) + shared(b, c)).toBeLessThanOrEqual(1);
    const kinds = new Set(); for (const w of ["a farm valley with a windmill", "a canal town", "a medieval walled town", "a viking fjord", "a desert oasis town", "a jungle temple"]) { const s = S(w); s.settle.forEach((t, i) => { if (s.zones.some((q) => /^out/.test(q.id) && q.x === t.x && q.z === t.z)) kinds.add(t.kind); }); } expect([...kinds].sort()).toEqual(["farms", "radial"]); });
  it("a candy kingdom has no wall; a martian colony names its own ground", () => { expect(S("a candy kingdom").settle[0].kind).toBe("radial"); expect(S("a martian mining colony").zones.map((q) => q.name)).toContain("the ore pit"); expect(S("a crater colony").zones.map((q) => q.name)).toContain("the mining pit"); });
});

describe("a subject is lived on all over, and the reviewer sees it as the land", () => {
  it("a dragon carries 14 houses or more over several parts, every part reached", () => { for (const w of ["a village on the back of a giant dragon"]) { const { bp } = planFor(w), s = bp.terrain.format.script; expect(s.settle.length, w).toBeGreaterThanOrEqual(2); expect(bp.structures.filter((q) => q.kind !== "bridge").length, w).toBeGreaterThanOrEqual(14); expect(unreached(s)).toEqual([]); } });
  it("the claim 'the world is built on a dragon' is met by the dragon's outline", () => { const w = "a village on the back of a giant dragon", { bp } = planFor(w), v = matchClaims(claimsByRules(w), factsOf(bp)).find((x) => x.claim.kind === "subject"); expect(v).toBeTruthy(); expect(v.state).not.toBe("missing"); });
});
