import { describe, it, expect } from "vitest";
import { claimsByRules, claimsFromGdd, reviewWorld } from "@/lib/review";
import { agentOps } from "@/lib/creation/world-agent";
import { styleFromDesign } from "@/lib/visual/style";
import { surfaceScore } from "@/lib/assets/surfaces";
import { LIBRARY } from "@/lib/assets/library";
import { frameOf } from "@/lib/visual/framing";
import { pickKit } from "@/lib/kits";
import anime0 from "./fixtures/visual-anime.json";
import { VisualAnalysis } from "@/lib/visual/schema";
import { lockFrom } from "@/lib/visual/style-lock";
import { blueprintFrom } from "@/lib/visual/blueprint";

/* DETEMPLATE (docs/loop/DETEMPLATE.md): content comes from the design and the model's reading, never from word lists. */
const ANALYSIS = VisualAnalysis.parse(anime0);

describe("DETEMPLATE: the critic judges a designed world by its design only", () => {
  it("the hardcoded hammer claim is gone", () => {
    expect(claimsByRules("a hammer game where you smash rocks").some((c) => /smash, shift and restore/.test(c.text))).toBe(false);
  });
  it("a design's claims come from its own lines: spaces, landmarks, enemies, the hero and its own weather", () => {
    const lines = ["Title: Puff", "World: floating, about 300 m, sunset, clear. Cloud islands joined by bridges", "Space Sun Isle: rescue a sunbeam. Looks: soft cloud", "Space Storm Peak: the boss. Looks: dark cloud", "Landmarks: rainbow bridge; windmill", "Hero Puff: a small fluffy cloud", "Enemy Storm cloud: dark; throws lightning"];
    const c = claimsFromGdd(lines);
    expect(c.filter((x) => x.kind === "place").map((x) => x.text)).toEqual(["Sun Isle", "Storm Peak"]);
    expect(c.some((x) => x.kind === "weather")).toBe(false); /* a clear sunset asks for no weather; "rain on things" in the player's words never becomes one */
    expect(c.some((x) => x.kind === "foe" && /storm/.test(x.words.join(" ")))).toBe(true);
  });
  it("a designed city is not told it lacks a district by word rules", async () => {
    const bp = blueprintFrom(ANALYSIS, lockFrom(ANALYSIS, { prompt: "x" }), { prompt: "x", tier: "standard" }) as unknown as Record<string, unknown>;
    bp.gdd = { title: "Neon heist", lines: ["World: open, about 300 m, night, rain. A neon city block", "Space Bank Hall: crack the vault. Looks: marble"] };
    const { review } = await reviewWorld({ words: "cats rob a bank in a neon megacity in the rain", bp: bp as never, model: false });
    expect(review.verdicts.some((v) => /district|paved or decked|lights glow/.test(v.claim.text))).toBe(false);
  });
});

describe("DETEMPLATE: the chat is understood by the model, never by word rules", () => {
  const bp = blueprintFrom(ANALYSIS, lockFrom(ANALYSIS, { prompt: "x" }), { prompt: "x", tier: "standard" });
  it("without a model nothing is guessed and the creator is told to retry", async () => {
    const r = await agentOps("make it cuter and add lots of vehicles", bp, [], null, { sink: [], env: {} });
    expect(r.ops).toEqual([]); expect(r.answer).toMatch(/try again/i);
  });
  it("in Swedish too", async () => { const r = await agentOps("gör det gulligare och lägg till massa fordon", bp, [], null, { sink: [], env: {} }); expect(r.answer).toMatch(/Försök igen/); });
  it("what the model chose is kept as it is (no word rule swaps it)", async () => {
    const r = await agentOps("add vehicles", bp, [], null, { sink: [], call: (async () => ({ input: { ops: [{ op: "vehicle_add", kind: "jeep", count: 2 }], answer: "Two jeeps." } })) as never });
    expect(r.ops[0]).toMatchObject({ op: "vehicle_add", kind: "jeep", count: 2 });
  });
});

describe("DETEMPLATE: a designed world's look is its design's, not its genre's", () => {
  it("the renderer the design picked is used", () => { expect(styleFromDesign("realistic", "fast karts")).toBe("realistic"); });
  it("no genre map: a kart cup with no named technique is not forced to toon or clay", () => {
    expect(styleFromDesign(undefined, "fast kart racing cup through a volcano world and an ice world, glossy paint, warm rim light")).toBe("painted");
    expect(styleFromDesign(undefined, "a neon city block at night, wet asphalt")).toBe("cyberpunk"); /* "neon" names a technique outright */
  });
});

describe("DETEMPLATE: surfaces come from the design's materials, not from place words", () => {
  const tile = LIBRARY.find((x) => x.id === "tiles-b")!;
  it("'bank' and 'lobby' no longer pick a patterned floor for a design", () => {
    expect(surfaceScore(tile, "floor", "bank lobby", [], false)).toBeGreaterThan(surfaceScore(tile, "floor", "bank lobby", [], true));
  });
  it("a design that names tiles gets tiles", () => { expect(surfaceScore(tile, "floor", "patterned floor tiles", [], true)).toBeGreaterThan(2); });
});

describe("DETEMPLATE: framing and the fallback", () => {
  const bp = blueprintFrom(ANALYSIS, lockFrom(ANALYSIS, { prompt: "x" }), { prompt: "x", tier: "standard" });
  it("a designed world is framed by its design's framing, never by a candy or city keyword", () => {
    expect(frameOf("a candy land", bp as never, { framing: "floating" }).kind).toBe("void");
    expect(frameOf("a candy city", bp as never, { framing: "open" }).kind).not.toMatch(/candy|city/);
  });
  it("the fallback never turns one word into a genre game", () => {
    expect(pickKit("odla grönsaker i en dal", { wordsOff: true })).toBeNull();
    expect(pickKit("", { brief: { kit: "farm" }, wordsOff: true })?.id).toBe("farm");
  });
});
