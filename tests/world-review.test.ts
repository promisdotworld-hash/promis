/* The reviewer: a world is checked against the creator's own words. The case that started it: "a village on the back of a colossal sleeping
   sky-whale" came out as plain sky islands with the whale as a statue in the village, and nothing noticed. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { lockFrom } from "@/lib/visual/style-lock";
import { blueprintFrom, type Blueprint } from "@/lib/visual/blueprint";
import { VisualAnalysis } from "@/lib/visual/schema";
import { claimsByRules, claimsFromWords, factsOf, matchClaims, repairPlan, reviewWorld, lineOf, scoreWithPictures, MAX_ROUNDS } from "@/lib/review";
import { runReview, reviewView, type Deps, type ReviewDoc } from "@/lib/review/service";
import { Op } from "@/lib/creation/world-agent";

const WHALE = "A village built on the back of a colossal sleeping sky-whale drifting above the clouds: mossy floating islands joined by rope bridges, wind-chime towers, giant glowing barnacles. Barnacle crabs attack, and a thunder ray boss circles the far island. A glider to ride, wind-keeper villagers to talk to, and lightning and gravity powers. Co-op with friends.";
const plan = (prompt: string, env: Record<string, unknown> = { terrain: "hills", water: "none" }): Blueprint => { const a = JSON.parse(fs.readFileSync("tests/fixtures/visual-anime.json", "utf8")); Object.assign(a.environment, env); const v = VisualAnalysis.parse(a), lock = lockFrom(v, { prompt }); return blueprintFrom(v, lock, { prompt, tier: "standard", gameplay: true }); };
/* the world as it was built that night: plain sky islands, the whale a 7 m statue among the houses */
const asBuilt = () => { const bp = plan("floating sky islands with a village"); const f = bp.terrain.format as { layout?: unknown }; if (f) delete f.layout; const vil = bp.regions.find((r) => r.kind === "village")!; bp.play = { ...(bp.play ?? {}), signature: { name: "sleeping sky-whale", prompt: "a whale", height: 7, asset: { route: "generate", prompt: "a whale", provider: "tripoV31", status: "planned", ref: "assets/3d/w-signature.glb" } } } as never; bp.props.push({ id: "w-signature-1", kind: "landmark", family: "signature", x: vil.x + 2, z: vil.z + 2, s: 1, size: 7, yaw: 0, asset: { route: "generate", prompt: "a whale", provider: "tripoV31", status: "planned", ref: "assets/3d/w-signature.glb" }, provenance: "inferred" } as never); return bp; };
const state = (vs: ReturnType<typeof matchClaims>, kind: string, word?: string) => vs.find((v) => v.claim.kind === kind && (!word || v.claim.words.includes(word) || v.claim.on === word))?.state;

describe("the claims of a description", () => {
  it("reads the subject the world stands on, its things, foes, boss, ride, powers and rules, by rules alone", () => { const c = claimsByRules(WHALE), k = (kind: string) => c.filter((x) => x.kind === kind);
    expect(k("subject")[0]).toMatchObject({ on: "whale", weight: 3 }); expect(k("land")[0].words[0]).toBe("sky"); expect(k("thing").some((x) => x.words.includes("barnacle"))).toBe(true); expect(k("thing").some((x) => x.words.includes("tower"))).toBe(true);
    expect(k("foe").some((x) => x.words.includes("crab"))).toBe(true); expect(k("boss").length).toBe(1); expect(k("ride")[0].words[0]).toBe("glider"); expect(k("ability").map((x) => x.words[0]).sort()).toEqual(["gravity", "lightning"]); expect(k("rule").length).toBe(1); });
  it("a whale that is only in the world is not a world on a whale; a plain village claims no subject", () => { expect(claimsByRules("a harbour town where a whale swims by").some((c) => c.kind === "subject")).toBe(false); expect(claimsByRules("a quiet medieval village in a valley").some((c) => c.kind === "subject")).toBe(false); });
  it("the model's reading is used, with the rules' claims kept under it; a model that fails leaves the rules", async () => {
    const call = (async () => ({ input: { claims: [{ kind: "style", text: "mossy and dreamlike", weight: 1, words: ["mossy"] }] }, usage: { inputTokens: 1, outputTokens: 1 } })) as never, c = await claimsFromWords(WHALE, { call });
    expect(c.some((x) => x.kind === "style")).toBe(true); expect(c.some((x) => x.kind === "subject")).toBe(true); expect((await claimsFromWords(WHALE, { call: (async () => { throw new Error("down"); }) as never })).some((x) => x.kind === "subject")).toBe(true); });
});
describe("the whale case, caught from the blueprint alone", () => {
  it("plain islands with a statue: the subject is missing, the land must be planned again, and no model or picture was needed", async () => {
    const bp = asBuilt(), claims = claimsByRules(WHALE), vs = matchClaims(claims, factsOf(bp, ["w-signature", "w-hero"])); expect(state(vs, "subject")).toBe("missing"); expect(vs.find((v) => v.claim.kind === "subject")!.evidence).toMatch(/statue.*village/);
    let called = 0; const { review } = await reviewWorld({ words: WHALE, bp, made: ["w-signature", "w-hero"], call: (async () => { called++; throw new Error("no"); }) as never });
    expect(review.repair.replan).toMatchObject({ want: { subject: "whale" }, keep: { life: true, hero: true } }); expect(review.line).toMatch(/Missing: the whale as the land/); expect(review.met).toBeLessThan(review.of); expect(called).toBe(1); /* only the claims call; it failed and the rules stood */ expect(review.pictures).toBe(false); });
  it("the land has the whale's outline but the whale is a small statue in the village: partly, and the free fix makes it the centrepiece", () => {
    const bp = asBuilt(); (bp.terrain.format as { layout?: unknown }).layout = { arr: "satellites", shape: "whale", subject: "whale" }; const f = factsOf(bp, ["w-signature"]), vs = matchClaims(claimsByRules(WHALE), f); expect(state(vs, "subject")).toBe("partly");
    const r = repairPlan(vs, f); expect(r.replan).toBeUndefined(); expect(r.free.some((o) => o.op === "scene_edit" && (o as { scale: number }).scale > 1.5)).toBe(true); expect(r.free.some((o) => o.op === "move")).toBe(true); });
  it("what is missing becomes operations the world assistant takes: free ones are valid and make no model, things to be made are only offered with a price", () => {
    const f = factsOf(asBuilt(), []), r = repairPlan(matchClaims(claimsByRules(WHALE), f), f, { thing: 0.09, figure: 0.62 });
    for (const o of r.free) { expect(Op.safeParse(o).success, JSON.stringify(o)).toBe(true); expect((o as { make?: string }).make).toBeUndefined(); expect(["make", "remake", "structure_add", "land_add", "grow"]).not.toContain(o.op); }
    expect(r.free.some((o) => o.op === "ride_add")).toBe(true); expect(r.free.some((o) => o.op === "rules_set")).toBe(true); expect(r.free.some((o) => o.op === "hero_powers")).toBe(true);
    expect(r.paid.some((q) => /barnacle/.test(q.what) && q.usd === 0.09 && /^Add /.test(q.ask))).toBe(true); });
});
describe("a world that matches", () => {
  it("passes on structure alone: no picture call, nothing to repair", async () => { const words = "a pirate harbour on a tropical coast with houses", bp = plan(words, { terrain: "coast", water: "sea" }); let called = 0;
    const { review } = await reviewWorld({ words, bp, images: [{ mediaType: "image/jpeg", data: "AAAA" }], claims: claimsByRules(words), call: (async () => { called++; return { input: {}, usage: { inputTokens: 1, outputTokens: 1 } }; }) as never });
    expect(called).toBe(0); expect(review.pictures).toBe(false); /* what the words claim is all met; what is left is only what the eyes ask of every world (eyes.ts), which repairs nothing by itself */ expect(review.verdicts.filter((v) => v.state !== "met").every((v) => v.claim.id.startsWith("e"))).toBe(true); expect(review.repair.free).toEqual([]); expect(review.repair.paid).toEqual([]); expect(review.repair.replan).toBeUndefined(); });
  it("how the hero looks is the pictures' to say: one call, only for what structure left open", async () => { const words = "a coast village. My hero is a young storm-catcher with teal hair and goggles", bp = plan(words, { terrain: "coast", water: "sea" }); const seen: string[] = [];
    const call = (async (o: { user: string; images?: unknown[] }) => { seen.push(o.user); expect(o.images?.length).toBe(1); return { input: { verdicts: [{ n: 1, state: "met", evidence: "teal hair and goggles are clear" }] }, usage: { inputTokens: 1, outputTokens: 1 } }; }) as never;
    const vs = await scoreWithPictures(matchClaims(claimsByRules(words), factsOf(bp, ["w-hero"])), [{ mediaType: "image/jpeg", data: "AAAA" }], { call }); expect(seen.length).toBe(1); expect(seen[0]).toMatch(/^1\. .*storm-catcher/); expect(seen[0]).not.toMatch(/\n2\./); expect(vs.find((v) => v.claim.kind === "hero")).toMatchObject({ state: "met", by: "pictures" }); expect(lineOf(vs)).toMatch(/^Matches your description/); });
});
describe("the loop", () => {
  const deps = (over: Partial<Deps> = {}) => { const docs = new Map<string, unknown>(), applied: { ops: unknown[] }[] = []; let bp = asBuilt();
    const d: Deps = { getDoc: async (k) => (docs.get(k) as never) ?? null, putDoc: async (k, v) => { docs.set(k, JSON.parse(JSON.stringify(v))); }, world: async () => ({ bp, made: ["w-signature", "w-hero"] }), applyFree: async (_p, ops) => { applied.push({ ops }); return "cj_free"; }, model: false, usdOf: (calls) => calls.length * 0.01, ...over }; return { d, docs, applied, setBp: (b: Blueprint) => { bp = b; } }; };
  const project = { id: "prj_review1", prompt: WHALE, current: 1 } as never;
  it("round one puts the free fixes in once and offers the paid ones; round two only reports; a third never runs", async () => { const { d, applied } = deps();
    const a = await runReview(project, {}, d); expect(a.ran).toBe(true); expect(applied.length).toBe(1); for (const o of applied[0].ops) expect((o as { make?: string }).make).toBeUndefined(); const v1 = reviewView(a.doc)!; expect(v1.offered.length).toBeGreaterThan(0); expect(v1.more).toBe(true);
    const b = await runReview(project, {}, d); expect(b.ran).toBe(true); expect(applied.length).toBe(1); expect(b.doc.rounds.length).toBe(MAX_ROUNDS); expect(b.doc.rounds[1].repair.free).toEqual([]); expect(reviewView(b.doc)!.more).toBe(false);
    const c = await runReview(project, {}, d); expect(c.ran).toBe(false); expect(applied.length).toBe(1); expect(c.doc.rounds.length).toBe(MAX_ROUNDS); });
  it("asks the Lab for pictures only when something is left that structure cannot decide, and records what the calls cost", async () => { const words = "a coast village. My hero is a young storm-catcher with teal hair", p = { id: "prj_review2", prompt: words, current: 1 } as never; let n = 0;
    const call = (async (o: { images?: unknown[] }) => { n++; return o.images ? { input: { verdicts: [{ n: 1, state: "met", evidence: "seen" }] }, usage: { inputTokens: 1, outputTokens: 1 } } : { input: { claims: [] }, usage: { inputTokens: 1, outputTokens: 1 } }; }) as never;
    const { d } = deps({ model: true, call, world: async () => ({ bp: plan(words, { terrain: "coast", water: "sea" }), made: ["w-hero"] }) }), sink: never[] = [];
    const a = await runReview(p, {}, d, sink); expect(a.needsPictures).toBe(true); expect(a.ran).toBe(false); expect(a.doc.rounds.length).toBe(0);
    const s2 = [{ label: "x", model: "m", inputTokens: 1, outputTokens: 1, ms: 1, ok: true, at: "" }] as never[]; const b = await runReview(p, { images: [{ mediaType: "image/jpeg", data: "AAAA" }] }, { ...d, usdOf: () => 0.012 }, s2); expect(b.ran).toBe(true); expect(b.doc.rounds[0].pictures).toBe(true); expect(b.doc.spentUsd).toBeGreaterThan(0); expect(n).toBeGreaterThanOrEqual(2); });
  it("a creator who changes their words starts the review over", async () => { const { d } = deps(); await runReview(project, {}, d); await runReview(project, {}, d); const again = await runReview({ id: "prj_review1", prompt: WHALE + " And a lighthouse.", current: 2 } as never, {}, d); expect(again.ran).toBe(true); expect((again.doc as ReviewDoc).rounds.length).toBe(1); });
  it("the Lab shows the line, sends pictures only on request and offers paid fixes through the usual chat path; the route is the owner's", () => { const c = fs.readFileSync("src/components/lab/Creator.tsx", "utf8"), h = fs.readFileSync("src/components/lab/world-review.ts", "utf8"), r = fs.readFileSync("src/app/api/creation/[id]/review/route.ts", "utf8");
    expect(c).toMatch(/useWorldReview\(projectId, reviewKey/); expect(c).toMatch(/void send\(asks\.join/); expect(h).toMatch(/if \(r\?\.needsPictures\) r = await round\(true\)/); expect(h).toMatch(/fromWorld\(e\)/); expect(r).toMatch(/store\.getProject\(id, await getSession\(\)\)/); expect(r).toMatch(/max\(400_000\)/); expect(r).not.toMatch(/make:/); });
});
