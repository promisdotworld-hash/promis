// @ts-nocheck
import { describe, it, expect } from "vitest"; import fs from "node:fs";
import { artBible, checkArt, withArt, timeOf, lumOf } from "@/lib/visual/art";
import { withoutHeroCopies, withGddHero } from "@/lib/creation/core";
import { codeSaysOf } from "@/lib/creation/coder";
import { eyeVerdicts, wordsShown } from "@/lib/review/eyes";
import { placeVerdicts, claimsFromWords } from "@/lib/review";
import { checkSpace, applySpace } from "@/lib/creation/space";
import { fakeGdd } from "./harness/core-fakes";

const city = () => JSON.parse(fs.readFileSync("tests/fixtures/fixlook-city.json", "utf8"));

describe("FIX-LOOK: a night is lit as a night", () => {
  it("reads a plain night (a rainy neo-noir night) as night, before the rain", () => { expect(timeOf("Rainy neo-noir night, wet asphalt")).toBe("night"); expect(timeOf("en regnig natt i staden")).toBe("night"); expect(timeOf("a sunny meadow")).toBe("day"); });
  it("a model that turns the hour to night brings the night's light, never an overcast day's grey sky", () => {
    const words = "heavy rain. a rainy city block. katter som rånar en bank";
    const base = artBible(words, {}); expect(base.time).toBe("overcast");
    const art = checkArt({ time: "night" }, base, "night. heavy rain. " + words);
    expect(art.time).toBe("night"); expect(lumOf(art.light.sky[0])).toBeLessThan(0.2); expect(lumOf(art.light.fog)).toBeLessThan(0.2);
  });
  it("a world its style drew dark keeps its dark sky when the bible's light is pale", () => {
    const bp = { style: { art: "cinematic", time: "dusk", sky: ["#1b1440", "#e0569a"], fog: "#5a3d7a", fogDensity: 0.003, sun: { az: 0, el: 30, color: "#ffffff", strength: 1.6 }, bloom: 0.8, exposure: 1, saturation: 1, outline: false } };
    const art = artBible("rainy overcast streets", {}); const out = withArt(bp, art);
    expect(out.style.sky[0]).toBe("#1b1440"); expect(out.style.fog).toBe("#5a3d7a"); expect(out.style.sun.strength).toBeLessThanOrEqual(0.6);
  });
  it("a night is never given a strong sun", () => { const bp = { style: { sky: ["#0b1024", "#232c52"], fog: "#141a2e", sun: { az: 0, el: 40, color: "#fff", strength: 1.44 } } }; const out = withArt(bp, checkArt({ time: "night" }, artBible("night", {}), "night")); expect(out.style.time).toBe("night"); expect(out.style.sun.strength).toBeLessThanOrEqual(0.6); });
});

describe("FIX-LOOK: one hero", () => {
  it("a character family that is the hero again is dropped with what places it", () => {
    const look = "Mizzy. Liten svart katt med cyanfärgade ögon och ett gammalt halsband av kretskort.";
    const bp = { hero: { asset: { route: "generate", prompt: "x" }, height: 1.8 }, families: [{ id: "f-mizzy", name: "Mizzy", kind: "character", look: "Mizzy: Small black cat, cyan eyes, circuit-board collar" }, { id: "f-biscuit", name: "Biscuit", kind: "character", look: "a round orange tabby with a gold chain" }], props: [{ family: "f-mizzy" }, { family: "f-biscuit" }], structures: [] };
    const out = withGddHero(bp, { look });
    expect(out.families.map((f) => f.id)).toEqual(["f-biscuit"]); expect(out.props.length).toBe(1);
  });
  it("a hero copy with no name is known by its look", () => {
    const look = "Small sleek black cat with glowing cyan eyes and a collar of green circuit boards";
    const out = withoutHeroCopies({ families: [{ id: "f-cat", kind: "character", look: "small black cat, glowing cyan eyes, circuit boards collar" }] }, look);
    expect(out.families.length).toBe(0);
  });
});

describe("FIX-LOOK: the critic reads every language and judges a designed world by its design", () => {
  it("the game code's words keep their letters (månen, säckar)", () => { const s = codeSaysOf({ title: "Till månen", code: 'G.hud.text("goal","Bära säckar till taket")' }); expect(s).toContain("månen"); expect(s).toContain("säckar"); expect(s.split(" ")).not.toContain("nen"); });
  it("a word with å is one word, not two", () => { const ws = wordsShown("Våghalsarnas Valv", city()); expect(ws.map((w) => w.word)).not.toContain("ghalsarna"); });
  it("a world built from its design gets no title-word or same-map lines", () => {
    const bp = city(); const vs = eyeVerdicts("Våghalsarnas Valv. A neon city", bp, { earlier: [bp] }).map((v) => v.claim.text).join(" | ");
    expect(vs).not.toMatch(/shows its own words/); expect(vs).not.toMatch(/its own place, not the map/); expect(vs).not.toMatch(/buildings round the start/);
  });
  it("a city's towers count as the district round the start", () => { const v = placeVerdicts("a neon city", city()).find((x) => /built up round the start/.test(x.claim.text)); expect(v?.state).toBe("met"); });
  it("a design is never cut into English rule things (no 'floor crystal')", async () => { const c = await claimsFromWords("Bankhallen: marmorgolv, kristallkronor och laserstrålar. Valvet med högar av bytessäckar.", { designed: true }); expect(c.filter((x) => x.kind === "thing")).toEqual([]); });
});

describe("FIX-LOOK: a city stands on level ground", () => {
  it("the planner's ridges under a city are taken away", () => {
    const g = fakeGdd("Vault Night", "open", { world: { framing: "open", spaces: [{ name: "Bank Tower", purpose: "vault", look: "dark tower" }], layout: "a city block", landmarks: [], scale: "city", size: 240, time: "night", weather: "rain" } });
    const { plan } = checkSpace({ tools: ["city"], describe: "rainy neon block", size: 240, city_blocks: 4, street_width: 14, building_min: 30, building_max: 120, neon_signs: true, wet_streets: true, city_ground: "asphalt", city_places: [{ name: "Bank Tower", x: 0, z: 0, r: 12, tall: true }] }, g);
    const base = city(); base.terrain = { ...base.terrain, form: "valley", relief: 0.4, format: { kind: "plains", script: { v: 1, size: 240, ground: 3, masses: [{ x: 0 }], ops: [{ op: "ridge", h: 60 }], water: [] } } };
    const { bp } = applySpace(base, plan, g, { seed: 5 });
    expect(bp.terrain.form).toBe("plains"); expect(bp.terrain.format.script.ops).toEqual([]); expect(bp.terrain.format.script.masses).toEqual([]);
  });
});
