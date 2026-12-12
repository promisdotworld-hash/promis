// @ts-nocheck
/* LIVE-FIX 10: live, "a cozy cooking game where you run a tiny noodle cart on the back of a giant walking turtle and serve forest spirits
   before sunset" became a green island by the sea with about twenty houses: the word "turtle" asked the frame for a sea (which then laid sea
   water round the land), the creature recipe always built a village ribbon along its spine, the picture's look added plain homes, and a
   first world could be planned from the intent model's paraphrase instead of the creator's words. The reviewer then judged the world on the
   blueprint alone and offered paid models for the cooking, the cart and the spirits the world's own game code already made. */
import { describe, it, expect } from "vitest";
import { planWorldFromText } from "@/lib/visual/world";
import { scriptByRules, recipeOf } from "@/lib/visual/worldscript-plan";
import { firstAsWorld } from "@/lib/creation/director";
import { codeSaysOf, withCodeSays } from "@/lib/creation/coder";
import { factsOf, matchClaims, claimsByRules } from "@/lib/review";
import anime0 from "./fixtures/visual-anime.json";
import { VisualAnalysis } from "@/lib/visual/schema";
const A = VisualAnalysis.parse(anime0);
const P = "a cozy cooking game where you run a tiny noodle cart on the back of a giant walking turtle and serve forest spirits before sunset";
/* what a planner model typically answers for these words: an island with a village round its middle */
const ISLAND = { size: 440, sea: 0, base: -8, masses: [{ shape: "ellipse", x: 0, z: 0, rx: 120, rz: 100, y: 4 }], ops: [{ op: "peak", x: 0, z: 0, r: 120, h: 30 }], water: [], links: [], settle: [{ kind: "radial", x: 0, z: 0, r: 60 }], zones: [{ id: "cart", name: "the noodle cart", x: 0, z: 0, r: 12 }, { id: "grove", name: "the shell grove", x: 40, z: 10, r: 20 }], spawn: { x: 0, z: 0 }, look: { ground: "grass", plants: "pine" } };

describe("LIVE-FIX 10: a world on a walking creature is that creature on every path", () => {
  it("the model path keeps the walking turtle: no sea frame, no sea water, no houses, the walk on", async () => {
    const plan = await planWorldFromText(P, { prompt: P, tier: "standard", gameplay: true }, { sink: [], analyze: async () => A, env: { ANTHROPIC_API_KEY: "x" }, scriptCall: async () => ({ input: ISLAND }) });
    const bp = plan.blueprint, s = bp.terrain.format.script;
    expect(s.name).toBe("back"); expect(s.walking).toBeTruthy();
    expect(bp.frame.kind).toBe("forest"); expect(bp.frame.edge).not.toBe("sea");
    expect(bp.water?.kind ?? null).not.toBe("sea");
    expect(s.settle.length).toBe(0);
    expect(bp.structures.filter((q) => /^(house|home|cottage|hut)$/.test(q.kind)).length).toBe(0);
  }, 120000);
  it("a village asked for on the creature stays", () => {
    const s = scriptByRules("a village on the back of a giant walking turtle in a forest", 3); expect(s.settle.length).toBeGreaterThan(0);
  });
  it("other ways of saying it pick the creature too", () => {
    expect(recipeOf("a noodle cart on the shell of a giant walking turtle")).toBe("back");
    expect(recipeOf("a market riding a giant turtle through the forest")).toBe("back");
  });
  it("a first world is planned from the creator's own words, not the intent model's paraphrase", () => {
    const i = firstAsWorld({ mode: "world", subject: "a cooking game in a forest", kind: "environment", size: null, massive: false, where: { kind: "none" }, reason: "x" }, P, { current: 0 } as never);
    expect(i.subject).toBe(P);
  });
});

describe("LIVE-FIX 10: the reviewer counts what the world's own code makes", () => {
  it("cooking, the noodle cart and the spirits made by the code are met, not missing", async () => {
    const plan = await planWorldFromText(P, { prompt: P, tier: "standard", gameplay: true }, { sink: [], analyze: async () => A, env: {} });
    const bp0 = plan.blueprint, claims = [...claimsByRules(P), { id: "c1", kind: "thing", text: "A tiny noodle cart where the player cooks and serves", weight: 2, words: ["noodle", "cart"] }, { id: "c2", kind: "rule", text: "Cooking and serving noodles to customers", weight: 2, words: ["cooking", "serving", "noodles"] }, { id: "c3", kind: "place", text: "Forest spirits as customers to be served", weight: 1, words: ["forest", "spirits"] }] /* the claims the live reviewer wrote for this world */;
    const before = matchClaims(claims, factsOf(bp0)).filter((v) => v.state === "met").length;
    const code = `const names = ["pepper", "leaf", "mushroom"]; G.hud.text("goal", "Serve 10 forest spirits before the last light!"); G.spawn("noodle cart"); G.spawn("forest spirit"); G.hud.text("k", "Hold E at crates: chop | E pot: noodles | E spirit: serve");`;
    const says = codeSaysOf({ title: "Shellback Noodles", design: "Cook noodles at a tiny cart on a turtle and serve hungry forest spirits before sunset.", controls: ["E: cook", "E: serve"], code });
    const files = withCodeSays({ "world/blueprint.json": JSON.stringify(bp0), "assets/js/game.js": `const BLUEPRINT = ${JSON.stringify(bp0)};\n` }, says, { blueprint: "world/blueprint.json", game: "assets/js/game.js" });
    const bp1 = JSON.parse(files["world/blueprint.json"]); expect(bp1.codeSays).toContain("noodle");
    expect(/const BLUEPRINT = (\{[\s\S]*?\});\n/.exec(files["assets/js/game.js"])[1]).toContain("codeSays");
    const after = matchClaims(claims, factsOf(bp1)), met = after.filter((v) => v.state === "met").length;
    expect(met).toBeGreaterThan(before);
    for (const id of ["c1", "c2", "c3"]) expect(after.find((v) => v.claim.id === id).state, id).toBe("met");
    expect(matchClaims(claims, factsOf(bp0)).find((v) => v.claim.id === "c1").state).not.toBe("met");
  }, 120000);
});
