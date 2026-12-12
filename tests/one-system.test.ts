/* The parts as one system: the first budget buys what a player meets first, the foe is never left out of the first play, the place is checked
   against its words on the server, and the kit is written from the planned place. From the first live world of the new system (a neon city that
   came out as a meadow, with its foe and its things to gather "left for later" while signs were made). */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { planAssets } from "@/lib/assets/plan";
import { placeVerdicts } from "@/lib/review/index";
import { structuralReview, reviewView, type ReviewDoc } from "@/lib/review/service";
import { kitWords, priceKind, STAND_FOE } from "@/lib/creation/director";
import { lockFrom } from "@/lib/visual/style-lock";
import { blueprintFrom } from "@/lib/visual/blueprint";
import { VisualAnalysis } from "@/lib/visual/schema";

const P = { picture: 0.07, tripo: 0.3, rig: 0.25, sheetPicture: 0.07, trellis: 0.02, fal: true };
const g = (id: string, kind3d: string, hero = false) => ({ id, kind3d, hero });
const city = [g("w-hero", "character", true), g("w-play-weapon", "prop"), g("w-play-foe", "creature"), g("w-play-collect", "prop"), ...["noodle-bar", "arcade", "tower", "shop", "hall"].map((n) => g("w-kit-" + n, "building")), ...["sign", "lamp", "crate", "machine", "bench", "bin"].map((n) => g("w-kit-" + n, "prop"))];
const plan = (prompt: string) => { const a = JSON.parse(fs.readFileSync("tests/fixtures/visual-anime.json", "utf8")); const v = VisualAnalysis.parse(a), lock = lockFrom(v, { prompt }); return blueprintFrom(v, lock, { prompt, tier: "standard", gameplay: true }); };

describe("one budget, in the order a player meets things", () => {
  it("hero and weapon, then ONE full sheet: what is gathered first, three buildings, then props; the foe is played by a Promis figure, not left out", () => {
    const p = planAssets(city, P, { ownFirst: false, targetUsd: 1.2 });
    expect(p.make.slice(0, 2)).toEqual(["w-hero", "w-play-weapon"]); expect(p.sheets!.length).toBe(1); const s = p.sheets![0];
    expect(s.length).toBe(9); expect(s[0]).toBe("w-play-collect"); expect(s.slice(1, 4).every((id) => /noodle-bar|arcade|tower/.test(id))).toBe(true); expect(s.slice(4).every((id) => /hall|sign|lamp|crate|machine|bench/.test(id))).toBe(true);
    expect(p.stand).toEqual(["w-play-foe"]); expect(p.left).toContain("w-play-foe"); expect(p.left).not.toContain("w-play-collect"); expect(p.totalUsd).toBeLessThanOrEqual(1.2); expect(p.totalUsd).toBeCloseTo(0.62 + 0.3 + 0.07 + 9 * 0.02, 2);
  });
  it("with room for both, buildings keep their own larger sheet", () => { const p = planAssets(city.filter((x) => !x.hero && x.id !== "w-play-weapon"), P, { targetUsd: 1.2 }); expect(p.sheets!.some((s) => s.length <= 4 && s.every((id) => /noodle-bar|arcade|tower|shop/.test(id)))).toBe(true); expect(p.sheets!.some((s) => s[0] === "w-play-collect")).toBe(true); });
  it("the director hands the unmade foe to a Promis figure and writes the kit from the planned place", () => { const d = fs.readFileSync("src/lib/creation/director.ts", "utf8");
    expect(d).toMatch(/fw\?\.stand\?\.includes\("w-play-foe"\)/); expect(d).toMatch(/route: "library", ref: standFor\(/); expect(STAND_FOE).toMatch(/spirebreak\/grimble\.glb$/); expect(d).toMatch(/kit: await kitFor\(kitWords\(/);
    expect(kitWords("a neon city", { terrain: { format: { script: { name: "city", settle: [{ kind: "grid" }], zones: [{ name: "the market" }, { name: "the docks" }] } } } })).toMatch(/Place: city; settled as: grid; its places: the market, the docks/); expect(kitWords("x", {})).toBe("x");
    expect(priceKind("tripoV31")).toMatch(/credit price/); expect(priceKind("trellis")).toBe("an estimate"); expect(priceKind("cache")).toBe("free"); });
});
describe("the place against its words, on the server", () => {
  it("a neon city in the rain built as a daylight meadow with trees fails on ground, plants, weather and glow", () => { const bp = plan("A neon city in the rain: a street grid of glowing noodle bars");
    const vs = placeVerdicts("A neon city in the rain: a street grid of glowing noodle bars", bp), by = (re: RegExp) => vs.find((v) => re.test(v.claim.text))!;
    expect(by(/paved/).state).toBe("missing"); expect(by(/weather is rain/).state).toBe("missing"); expect(by(/glow/).state).toBe("partly"); expect(["partly", "missing"]).toContain(by(/no trees/).state);
    const ok = { ...bp, effects: { ...bp.effects, grass: false }, vegetation: [], life: { env: { weather: "rain" } }, style: { ...bp.style, time: "night" } } as never; expect(placeVerdicts("A neon city in the rain", ok).filter((v) => !/built up/.test(v.claim.text)).every((v) => v.state === "met")).toBe(true); /* how built up it is has its own check (tests/place-reads.test.ts) */
    expect(placeVerdicts("a quiet village in a green valley", bp)).toEqual([]); });
  it("is stored when the models are done and shown by the review view with no model call", async () => { const docs = new Map<string, unknown>(), io = { getDoc: async <T,>(k: string) => (docs.get(k) as T) ?? null, putDoc: async (k: string, v: unknown) => { docs.set(k, v); } };
    const pre = await structuralReview({ id: "prj_x", prompt: "A neon city in the rain", current: 1 }, plan("A neon city in the rain"), [], io); expect(pre.of).toBeGreaterThan(0); expect(pre.missing.join(" ")).toMatch(/paved/); expect(pre.line).toMatch(/Matches your description/);
    const view = reviewView([...docs.values()][0] as ReviewDoc)!; expect(view.round).toBe(0); expect(view.line).toBe(pre.line); expect(fs.readFileSync("src/lib/creation/director.ts", "utf8")).toMatch(/structuralReview\(project, bp, done\.map/); });
});
