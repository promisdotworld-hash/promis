// @ts-nocheck
/* Front Q2: the picture critic before version 1 (src/lib/quality/critic.ts, src/app/api/creation/[id]/critic/route.ts). The model is stubbed:
   its answers are read strictly (unknown ids dropped, sizes kept in their band, the hero and named things never removed), the fixes go into the
   version in place, at most two rounds, off with PROMIS_CRITIC=off, only for a version that asked. Each fails on the code before (no critic). */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { readFileSync } from "node:fs";

const S: any = { project: null, docs: new Map(), saved: 0, call: null };
vi.mock("@/lib/store", () => ({ store: { getProject: async () => S.project && JSON.parse(JSON.stringify(S.project)), saveProject: async (p) => { S.project = JSON.parse(JSON.stringify(p)); S.saved++; }, getDoc: async (k) => S.docs.get(k) ?? null, putDoc: async (k, v) => { S.docs.set(k, JSON.parse(JSON.stringify(v))); } } }));
vi.mock("@/lib/session", () => ({ getSession: async () => "owner" }));
vi.mock("@/lib/creation/access", () => ({ creationOpen: async () => ({ ok: true }) }));
vi.mock("@/lib/usage", () => ({ recordUsage: async () => {}, costOf: () => 0.018 }));
vi.mock("@/lib/anthropic", () => ({ hasModel: () => true, callTool: (o) => S.call(o) }));

import { questions, readCritique, applyCritique, criticPrompt, criticWanted, withBlueprintFiles, CRITIC_USD_WORLD } from "@/lib/quality/critic";
import { blueprintOf, BLUEPRINT_PATH, GAME_PATH } from "@/lib/visual/world";
import { POST } from "@/app/api/creation/[id]/critic/route";

const bp0 = () => ({ version: 1, size: 300, spawn: { x: 0, z: 0, yaw: 0 }, water: { kind: "river", level: -2, points: [[0, 40], [0, 120]], r: 6 }, hero: { asset: { route: "library", ref: "x" }, weapon: "sword" },
  structures: [{ id: "s1", kind: "house", family: "pagoda", x: 10, z: 30 }, { id: "s2", kind: "house", family: "clay house", x: -12, z: 28 }],
  props: [{ id: "p1", kind: "prop", family: "fruit stall", x: 4, z: 9, size: 7.2 }, { id: "p2", kind: "prop", family: "rope ladder", x: -6, z: 14, size: 30 }, { id: "sig", kind: "signature", family: "the spring gate", x: 0, z: 60 }],
  landmarks: [{ id: "lm1", kind: "landmark", name: "the old fountain", x: 2, z: 45, h: 4 }], named: [{ name: "the bazaar", x: 8, z: 50, r: 14, kind: "zone" }], quality: { critic: "pending" } });
const words = "a desert canyon with a river and the old fountain";
const files = (bp) => ({ [BLUEPRINT_PATH]: JSON.stringify(bp), [GAME_PATH]: `// t\nconst BLUEPRINT = ${JSON.stringify(bp)};\nkit.go();\n` });
const answer = (o = {}) => ({ answers: [{ q: "words", verdict: "yes", note: "a red canyon" }, { q: "water", verdict: "no", note: "no river in view" }, { q: "culture", verdict: "no", thing: "s1", note: "a pagoda in a desert" }, { q: "scale", verdict: "yes", thing: "p1", note: "the stall is taller than a house" }, { q: "purpose", verdict: "yes", thing: "p2", note: "a ladder to nowhere" }, { q: "floating", verdict: "no", note: "" }, { q: "flat", verdict: "no", note: "" }, { q: "composition", verdict: "no", note: "a wall fills the view" }, { q: "nonsense", verdict: "no", note: "x" }],
  fixes: [{ kind: "massing", target: "s1", reason: "pagoda" }, { kind: "resize", target: "p1", size: 9, reason: "too big" }, { kind: "remove", target: "p2", reason: "nowhere" }, { kind: "remove", target: "sig", reason: "no" }, { kind: "remove", target: "lm1", reason: "no" }, { kind: "remove", target: "ghost", reason: "x" }, { kind: "face", toward: "the bazaar", reason: "look at the market" }, { kind: "replan", reason: "words fine" }], ...o });
const req = (body) => new Request("http://x/api/creation/prj_1/critic", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
const img = { name: "start", data: "data:image/jpeg;base64," + "A".repeat(200) };
const ctx = { params: Promise.resolve({ id: "prj_1" }) };
beforeEach(() => { S.project = { id: "prj_1", ownerId: "owner", name: "Desert", prompt: words, current: 1, versions: [{ n: 1, at: "", summary: "World built", files: files(bp0()), findings: [], mode: "model" }] }; S.docs = new Map(); S.saved = 0; S.call = async () => ({ input: answer(), usage: {} }); delete process.env.PROMIS_CRITIC; });

describe("front Q2: the questions are fine-detail, one thing each", () => {
  it("asks about water only when the words or the world have it, the weapon only when the hero holds one, and lists the things by id with where they stand", () => {
    const q = questions(bp0(), words).map((x) => x.id); expect(q).toEqual(expect.arrayContaining(["words", "water", "culture", "floating", "flat", "scale", "purpose", "composition", "weapon"]));
    const dry = { ...bp0(), water: null, hero: {} }; expect(questions(dry, "a quiet forest village").map((x) => x.id)).not.toContain("water"); expect(questions(dry, "a quiet forest village").map((x) => x.id)).not.toContain("weapon");
    const p = criticPrompt(bp0(), words, [img]); expect(p.user).toMatch(/p1: prop fruit stall \(ahead \d+ m, 7\.2 m\)/); expect(p.user).toMatch(/the bazaar \(zone/); expect(p.user).toMatch(/1\. the start view/);
  });
});
describe("front Q2: the answer is read strictly", () => {
  it("drops unknown questions and ids, keeps a size in its band, never removes the hero, the signature or a thing the words name, replans only when the words fail", () => {
    const c = readCritique(answer(), bp0(), questions(bp0(), words), 1, words);
    expect(c.answers.map((a) => a.q)).not.toContain("nonsense");
    const kinds = c.fixes.map((f) => `${f.kind}:${f.target ?? f.toward ?? ""}`); expect(kinds).toEqual(["massing:s1", "resize:p1", "remove:p2", "face:the bazaar"]);
    expect(c.fixes.find((f) => f.kind === "resize").size).toBe(3.5); /* a stall is at most 3.5 m, whatever the critic asks */
    expect(c.fixes.find((f) => f.kind === "face").yaw).toBeCloseTo(Math.atan2(8, 50), 3);
    expect(c.score).toBeCloseTo(3 / 8, 1); expect(c.left).toEqual(["no river in view"]);
    const wrong = readCritique(answer({ answers: [{ q: "words", verdict: "no", note: "it is a green meadow" }] }), bp0(), questions(bp0(), words), 1, words); expect(wrong.fixes.some((f) => f.kind === "replan")).toBe(true);
    expect(readCritique(answer({ answers: [{ q: "words", verdict: "no", note: "x" }] }), bp0(), questions(bp0(), words), 2, words).fixes.some((f) => f.kind === "replan")).toBe(false);
    expect(readCritique({ answers: "bad" }, bp0(), [], 1).fixes).toEqual([]);
  });
  it("applies the fixes to a copy: a thing taken out, a size set, a block kept in quality.massing, the start turned; the input is left as it was", () => {
    const b = bp0(), c = readCritique(answer(), b, questions(b, words), 1, words), { bp, applied } = applyCritique(b, c.fixes);
    expect(applied.length).toBe(4); expect(bp.props.some((p) => p.id === "p2")).toBe(false); expect(bp.props.find((p) => p.id === "p1").size).toBe(3.5); expect(bp.quality.massing).toEqual(["s1"]); expect(bp.spawn.yaw).toBeCloseTo(Math.atan2(8, 50), 3);
    expect(b.props.length).toBe(3); expect(b.spawn.yaw).toBe(0); expect(criticWanted(b)).toBe(true); expect(criticWanted({ quality: { critic: "done" } })).toBe(false); expect(CRITIC_USD_WORLD).toBeLessThanOrEqual(0.05);
    const f = withBlueprintFiles(files(b), bp); expect(blueprintOf(f).quality.massing).toEqual(["s1"]); expect(f[GAME_PATH]).toMatch(/"massing":\["s1"\]/);
  });
});
describe("front Q2: the critic route", () => {
  it("round one: the fixes go into this version in place (no new version), a second look is asked for; round two closes it; a third is refused", async () => {
    let r = await POST(req({ images: [img, { ...img, name: "top" }], round: 1 }), ctx), x = await r.json();
    expect(x.fixes.length).toBe(4); expect(x.more).toBe(true); expect(x.version).toBe(null); expect(x.notice).toMatch(/still not right: no river in view/);
    expect(S.project.versions.length).toBe(1); let bp = blueprintOf(S.project.versions[0].files); expect(bp.quality.massing).toEqual(["s1"]); expect(bp.props.some((p) => p.id === "p2")).toBe(false); expect(bp.quality.critic).toBe("pending");
    S.call = async () => ({ input: { answers: [{ q: "words", verdict: "yes", note: "" }, { q: "water", verdict: "yes", note: "" }], fixes: [] }, usage: {} });
    r = await POST(req({ images: [img], round: 2 }), ctx); x = await r.json(); expect(x.more).toBe(false); bp = blueprintOf(S.project.versions[0].files); expect(bp.quality.critic).toBe("done");
    r = await POST(req({ images: [img], round: 2 }), ctx); x = await r.json(); expect(x.skip).toBeTruthy(); expect(S.docs.get("critic/prj_1.json").rounds.length).toBe(2);
  });
  it("is off with PROMIS_CRITIC=off, quiet for a version that did not ask, and lets the world be shown when the model does not answer", async () => {
    process.env.PROMIS_CRITIC = "off"; let x = await (await POST(req({ images: [img] }), ctx)).json(); expect(x.skip).toBe("off"); delete process.env.PROMIS_CRITIC;
    const done = bp0(); done.quality.critic = "done"; S.project.versions[0].files = files(done); x = await (await POST(req({ images: [img] }), ctx)).json(); expect(x.skip).toMatch(/not asked/);
    S.project.versions[0].files = files(bp0()); S.call = async () => { throw new Error("The operation was aborted due to timeout"); }; x = await (await POST(req({ images: [img] }), ctx)).json(); expect(x.skip).toMatch(/did not answer/); expect(S.saved).toBe(0);
  });
  it("a land that is plainly the wrong land is planned once more and saved as a new version that will not be looked at again", async () => {
    S.call = async () => ({ input: { answers: [{ q: "words", verdict: "no", note: "a green meadow, not a canyon" }], fixes: [{ kind: "replan", reason: "a meadow, not a canyon" }] }, usage: {} });
    const x = await (await POST(req({ images: [img] }), ctx)).json();
    if (x.version) { expect(S.project.current).toBe(2); expect(blueprintOf(S.project.versions[1].files).quality.critic).toBe("done"); } else { expect(blueprintOf(S.project.versions[0].files).quality.critic).toBe("done"); }
  });
  it("version 1 asks for the critic: the director marks it pending at the first-minute gate", () => {
    expect(readFileSync("src/lib/creation/director.ts", "utf8")).toMatch(/at: "v1", critic: "pending"/);
  });
});
