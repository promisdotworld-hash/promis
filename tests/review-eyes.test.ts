/* The reviewer says what the eyes saw on the top-down sheets (docs/loop/L4.md): a fallback map is not "0 of 0", a small town in a huge empty land
   is not filled, a hamlet of three houses is not a place, and a place's own plants are not a fault. */
import { describe, it, expect } from "vitest";
import { planFor } from "./harness/see-world";
import { reviewWorld, claimsByRules, factsOf, matchClaims, placeVerdicts } from "@/lib/review";
import { eyeVerdicts, wordsShown, landUse, clashes, scriptOf } from "@/lib/review/eyes";
import { runReview, type Deps, type ReviewDoc } from "@/lib/review/service";
import type { Blueprint } from "@/lib/visual/blueprint";

const world = (words: string) => planFor(words).bp as Blueprint, by = (vs: { claim: { text: string }; state: string }[], re: RegExp) => vs.find((v) => re.test(v.claim.text))?.state;
describe("what every world is asked", () => {
  it("every idea gets claims: none reads 0 of 0", async () => { for (const words of ["a candy kingdom", "a crater colony", "a haunted swamp", "a cyber slum under a highway"]) { const { review } = await reviewWorld({ words, bp: world(words), claims: claimsByRules(words), model: false }); expect(review.of, words).toBeGreaterThanOrEqual(3); } });
  it("the idea's own words must show in the world: a word the world does not carry is said", () => { /* fixer F7: a candy kingdom now carries candy in its own place names (the cake palace, the candy cane gate), so it is no longer the example of a missing word */ const ws = wordsShown("a candy kingdom", world("a candy kingdom")); expect(ws.find((w) => w.word === "candy")?.shown).toBe(true); expect(ws.find((w) => w.word === "kingdom")?.shown).toBe(true); expect(by(eyeVerdicts("a cyber slum under a highway", world("a cyber slum under a highway")), /shows its own words/)).not.toBe("met"); });
  it("a world that carries its words passes them", () => { for (const words of ["a village on the back of a sky-whale", "the inside of a giant tree", "a neon city in the rain"]) expect(by(eyeVerdicts(words, world(words)), /shows its own words/), words).toBe("met"); });
  it("land use is measured: the share of walkable ground near something, between 0 and 1", () => { const u = landUse(world("a medieval walled town"))!; expect(u.walk).toBeGreaterThan(0); expect(u.share).toBeGreaterThanOrEqual(0); expect(u.share).toBeLessThanOrEqual(1); expect(landUse(world("a space station"))).toBeNull(); });
  it("clashes count overlapping buildings and crossing bridges", () => { const bp = world("a medieval walled town"), a = bp.structures.find((q) => q.kind !== "bridge")!; const c0 = clashes(bp).overlap; bp.structures.push({ ...a, id: "dup" }); expect(clashes(bp).overlap).toBeGreaterThan(c0); });
});
describe("faults the reviewer used to make", () => {
  it("a giant tree is a tree, not a giant", () => { const c = claimsByRules("the inside of a giant tree").find((x) => x.kind === "subject"); expect(c?.on).toBe("tree"); expect(claimsByRules("a town on the back of a sleeping giant").find((x) => x.kind === "subject")?.on).toBe("giant"); });
  it("a land written as a script is known by its name: the canyon is a canyon, the whale's back is the whale", () => { for (const [words, kind] of [["a desert canyon with a river", "land"], ["a village on the back of a sky-whale", "subject"], ["the inside of a giant tree", "subject"]] as const) { const bp = world(words); expect(scriptOf(bp)).toBeTruthy(); const vs = matchClaims(claimsByRules(words), factsOf(bp)); expect(vs.find((v) => v.claim.kind === kind)?.state, words).toBe("met"); } });
  it("the place's own plants are no fault: kelp in a dome, cacti in a desert", () => { for (const words of ["an underwater dome city", "a desert canyon with a river"]) expect(by(placeVerdicts(words, world(words)), /no trees and bushes/) ?? "met", words).toBe("met"); });
  it("a claim about the ground asks for no new land", async () => { const words = "a cyber slum under a highway", { review } = await reviewWorld({ words, bp: world(words), claims: claimsByRules(words), model: false }); expect(review.repair.replan).toBeUndefined(); });
});
describe("the land planned again", () => {
  const project = (prompt: string) => ({ id: "p1", ownerId: "u", name: "W", prompt, current: 1, versions: [] }) as never;
  const deps = (bp: Blueprint, saved: Blueprint[]): Deps => { const docs = new Map<string, unknown>(); return { getDoc: async (k) => (docs.get(k) as never) ?? null, putDoc: async (k, v) => { docs.set(k, JSON.parse(JSON.stringify(v))); }, world: async () => ({ bp, made: [] }), applyFree: async () => "j1", commitLand: async (_p, next) => { saved.push(next); return 2; }, model: false, usdOf: () => 0 }; };
  it("a whale world built on plain land is planned again once and kept, because the same claims score higher on it", async () => { const words = "a village on the back of a sky-whale", plain = world("a quiet village on a plain"), saved: Blueprint[] = [];
    const a = await runReview(project(words), {}, deps(plain, saved)); expect(a.ran).toBe(true); expect(saved.length).toBe(1); expect(scriptOf(saved[0])?.name).toBe("back"); expect((a.doc as ReviewDoc).applied.some((q) => q.land === 2)).toBe(true); });
  it("a world whose land already matches is left alone", async () => { const words = "a village on the back of a sky-whale", saved: Blueprint[] = []; await runReview(project(words), {}, deps(world(words), saved)); expect(saved.length).toBe(0); });
});
describe("free fixes on the server, once", () => {
  it("what the words ask for and the plan lacks becomes operations that make nothing; applied, the same words ask for nothing more", async () => { const { freeFixes } = await import("@/lib/review"), { withFirstLife } = await import("@/lib/creation/director");
    const words = "a pirate harbour where goblins attack, with a horse to ride and fire powers, in the rain", bp = world(words), fx = freeFixes(words, bp); expect(fx.ops.map((o) => o.op)).toEqual(expect.arrayContaining(["foe_add", "ride_add", "hero_powers"])); expect(fx.ops.some((o) => (o as { make?: string }).make)).toBe(false);
    const next = withFirstLife(bp, { ops: fx.ops }); expect(freeFixes(words, next).ops).toEqual([]); });
});
