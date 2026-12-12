import { describe, it, expect } from "vitest";
import { fakeGdd } from "./harness/core-fakes";
import { checkSpace, applySpace, cupWorlds, spaceByGdd } from "@/lib/creation/space";
import { checkGdd } from "@/lib/creation/gdd";
import { lookFromColours } from "@/lib/stage/track";
import { designColours } from "@/lib/visual/style";
import { lookFor } from "@/lib/assets/library";
import { artBible } from "@/lib/visual/art";
import { withoutBrief } from "@/lib/creation/core";
import { isQuestion } from "@/lib/creation/companion";
import { readFileSync } from "node:fs";
import { blueprintFrom } from "@/lib/visual/blueprint";
import { lockFrom } from "@/lib/visual/style-lock";
import anime0 from "./fixtures/visual-anime.json";
import { VisualAnalysis } from "@/lib/visual/schema";

/* DETEMPLATE-2 (docs/loop/DETEMPLATE2.md): the cup, cloud land, bridges, colours, library look, compiled style and art base come from
   the design's own fields, never from word lists over text. */
const A = VisualAnalysis.parse(anime0);
const base = () => blueprintFrom(A, lockFrom(A, { prompt: "x" }), { prompt: "x", tier: "standard" }) as never;
const SKY = { tools: ["terrain"], describe: "isles", size: 300, relief: 0.2, floating: true, islands: [{ x: 0, z: 0, r: 40, h: 10 }, { x: 110, z: 20, r: 28, h: 14 }, { x: -100, z: 60, r: 26, h: 18 }], ground: "rock", plants: "none", light_grade: "sunny" };

describe("DETEMPLATE-2: the design's structure fields decide, not words", () => {
  it("the GDD tool reads levels, land, links and their colours", () => {
    const { gdd } = checkGdd({ ...fakeGdd("T", "floating"), world_levels: undefined, world: { ...(fakeGdd("T", "floating") as { world: object }).world, levels: [{ name: "A", look: "x" }, { name: "B", look: "y" }], land: "cloud", links: [{ kind: "bridge", look: "striped" }], linkColours: ["#ff0000 red", "#00ff00", "#0000ff"] } });
    expect(gdd.world.levels?.map((l) => l.name)).toEqual(["A", "B"]); expect(gdd.world.land).toBe("cloud"); expect(gdd.world.linkColours).toEqual(["#ff0000", "#00ff00", "#0000ff"]);
  });
  it("a cup comes from the design's levels list: one level is no cup even when the pitch says 'worlds'", () => {
    const one = fakeGdd("Solo", "track", { pitch: "race through many worlds", world: { framing: "track", spaces: [{ name: "A", purpose: "race", look: "x" }, { name: "B", purpose: "race", look: "y" }], layout: "several worlds", landmarks: [], scale: "", size: 400, time: "day", weather: "clear", levels: [{ name: "Only Track", look: "one track" }] } });
    expect(cupWorlds(one as never)).toEqual([]);
    const two = fakeGdd("Duo", "track", { pitch: "a race", world: { framing: "track", spaces: [], layout: "a race", landmarks: [], scale: "", size: 400, time: "day", weather: "clear", levels: [{ name: "Glass Desert", look: "glass dunes #e0c080 #c09060 #806040" }, { name: "Deep Reef", look: "coral" }] } });
    const w = cupWorlds(two as never); expect(w.map((x) => x.name)).toEqual(["Glass Desert", "Deep Reef"]); expect(w[0].colours).toEqual(["#e0c080", "#c09060", "#806040"]);
  });
  it("cloud land is the design's land field: cloud words in text do not make rock islands cloud, and the bridges take the design's colours", () => {
    const rock = fakeGdd("Rock", "floating", { pitch: "floating rocks among the clouds", world: { framing: "floating", spaces: [{ name: "A", purpose: "start", look: "rock" }, { name: "B", purpose: "end", look: "rock" }], layout: "rock isles above a sea of clouds", landmarks: [], scale: "", size: 300, time: "day", weather: "clear", land: "rock" } });
    expect((applySpace(base(), checkSpace(SKY, rock as never).plan, rock as never, { seed: 1 }).bp as { cloudIsles?: unknown }).cloudIsles).toBeFalsy();
    const cloud = fakeGdd("Cloud", "floating", { pitch: "isles", world: { framing: "floating", spaces: [{ name: "A", purpose: "start", look: "soft" }, { name: "B", purpose: "end", look: "soft" }], layout: "isles", landmarks: [], scale: "", size: 300, time: "day", weather: "clear", land: "cloud", links: [{ kind: "bridge", look: "striped" }], linkColours: ["#111111", "#222222", "#333333", "#444444"] } });
    const ci = (applySpace(base(), checkSpace(SKY, cloud as never).plan, cloud as never, { seed: 1 }).bp as { cloudIsles?: { bands?: string[]; rainbow: boolean } }).cloudIsles;
    expect(ci?.bands).toEqual(["#111111", "#222222", "#333333", "#444444"]); expect(ci?.rainbow).toBe(true);
  });
  it("with no model, a city is the land field, not the word 'street' in the layout", () => {
    const g = fakeGdd("Market", "open", { world: { framing: "open", spaces: [{ name: "Street Market", purpose: "trade", look: "stalls" }, { name: "Dune", purpose: "x", look: "sand" }], layout: "a street market in the desert", landmarks: [], scale: "", size: 300, time: "day", weather: "clear", land: "sand" } });
    expect(spaceByGdd(g as never).tools).not.toContain("city");
  });
  it("a circuit and a designed world take the design's own colours, not a theme's fixed pair", () => {
    const L = lookFromColours(["#102030", "#405060", "#708090", "#a0b0c0"]); expect(L?.low).toBe("#405060"); expect(L?.fog).toBe("#a0b0c0");
    expect(designColours(["#0a0a0a warm", "#ffffff snow", "#888888 grey"])?.sky).toEqual(["#888888", "#ffffff"]);
  });
  it("the library look of a designed world comes from its renderer: meme or anime words in text do not pick it", () => {
    expect(lookFor("painted", "a silly meme anime world", true)).toBe("keep"); expect(lookFor("cyberpunk", "", true)).toBe("neon");
  });
  it("a designed world's art base is neutral: a desert word never brings the desert theme's sand and timber", () => {
    const a = artBible("desert canyon at noon", { design: { palette: ["#223344", "#556677", "#8899aa"], materials: [] } });
    expect(a.materials.ground).not.toBe("sand"); expect(a.light.sky).toEqual(["#556677", "#8899aa"]);
  });
  it("research and the design never see the understand step's genre label", () => {
    expect(withoutBrief("cats rob a bank\nVision: x\nBrief: game kart racing, stage track, kit kart")).toBe("cats rob a bank\nVision: x");
  });
  it("a question goes to the companion before the world agent, with or without a world standing", () => {
    expect(isQuestion("vart är bilarna?")).toBe(true);
    const src = readFileSync("src/app/api/creation/[id]/route.ts", "utf8"), q = src.indexOf("isQuestion(b.data.message)"), u = src.indexOf("await understand(");
    expect(q).toBeGreaterThan(0); expect(q).toBeLessThan(u); expect(src.slice(q - 40, q)).not.toMatch(/bpNow &&/);
  });
});
