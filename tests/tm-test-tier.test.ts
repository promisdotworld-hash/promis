// @ts-nocheck: hand-made generations and envs
/* TESTMODE: the test tier. Only an admin who asked gets it; it still makes the world's own models, but only by the cheapest makers
   (fal nano-banana pictures, Trellis from sheets, Tripo v3.1 for the hero), one view each, and under its own target. */
import { describe, it, expect } from "vitest";
import { testTierWanted, testEnv, adminAccount, TEST_WORLD_USD, TEST_FIGURE_DRAW } from "@/lib/assets/test-tier";
import { planAssets } from "@/lib/assets/plan";
import { pricesOf, firstWorldTarget } from "@/lib/visual/produce";
import { openaiPictures, figurePictureUsd, figureDraw, figureArtist, FIGURE_DRAW, falOn } from "@/lib/creation/fal3d";
import { viewsFor } from "@/lib/assets/views";
import { normalize } from "@/lib/settings";

const keys = { FAL_KEY: "x", OPENAI_API_KEY: "x", TRIPO_API_KEY: "x" };
const ADMIN = { ...keys, PROMIS_ADMIN_EMAILS: "owner@promis.world" };
const admin = { email: "owner@promis.world" }, user = { email: "someone@else.com" };
/* a full world's generations: hero, weapon, signature thing, six buildings, twelve things, two foes */
const gens = [{ id: "hero", kind3d: "character", hero: true }, { id: "w-play-weapon", kind3d: "prop" }, { id: "w-signature", kind3d: "prop" },
  ...Array.from({ length: 6 }, (_, i) => ({ id: `b${i}`, kind3d: "building" })), ...Array.from({ length: 12 }, (_, i) => ({ id: `t${i}`, kind3d: "prop" })),
  { id: "foe-1", kind3d: "character" }, { id: "foe-2", kind3d: "creature" }];

describe("TESTMODE: who gets the test tier", () => {
  it("a non-admin never gets it, whatever they send or the switch says", () => {
    for (const flag of [true, false, null, undefined]) for (const testTier of [true, false]) expect(testTierWanted({ account: user, flag, settings: { testTier }, env: ADMIN })).toBe(false);
    expect(testTierWanted({ account: null, flag: true, settings: { testTier: true }, env: ADMIN })).toBe(false);
    expect(testTierWanted({ account: admin, flag: true, settings: { testTier: true }, env: keys })).toBe(false); /* no admin list: nobody */
    expect(adminAccount({ email: "OWNER@promis.world" }, ADMIN)).toBe(true);
  });
  it("an admin gets it with the flag or the switch, and not when it is off", () => {
    expect(testTierWanted({ account: admin, flag: true, settings: { testTier: false }, env: ADMIN })).toBe(true);
    expect(testTierWanted({ account: admin, flag: null, settings: { testTier: true }, env: ADMIN })).toBe(true);
    expect(testTierWanted({ account: admin, flag: false, settings: { testTier: true }, env: ADMIN })).toBe(false);
    expect(testTierWanted({ account: admin, flag: null, settings: { testTier: false }, env: ADMIN })).toBe(false);
  });
  it("the switch is off unless set", () => { expect(normalize({}).testTier).toBe(false); expect(normalize({ testTier: true }).testTier).toBe(true); expect(normalize({ testTier: "yes" }).testTier).toBe(false); });
});

describe("TESTMODE: the cheapest makers", () => {
  const T = testEnv(ADMIN);
  it("pictures by fal nano-banana, never gpt-image or the pro artist; one view", () => {
    expect(openaiPictures(T)).toBe(false); expect(falOn(T)).toBe(true); expect(figureArtist(T)).toBe("banana");
    expect(figureDraw(T)).toBe(TEST_FIGURE_DRAW); expect(figurePictureUsd(T)).toBe(0.04);
    expect(viewsFor({ id: "hero", kind3d: "character", hero: true }, T)).toBe(1); expect(viewsFor({ id: "w-kit-lm-x", kind3d: "building" }, T)).toBe(1);
    expect(pricesOf(T).sheetPicture).toBe(0.04); expect(firstWorldTarget(T)).toBe(TEST_WORLD_USD);
  });
  it("only the plain nano-banana may stand in for the pro artist", () => { expect(figureDraw({ ...keys, PROMIS_FIGURE_DRAW: "some/other-model" })).toBe(FIGURE_DRAW); });
  it("the plan: the hero by Tripo, everything else Trellis from sheets, under the cap", () => {
    const p = planAssets(gens, pricesOf(T), { targetUsd: firstWorldTarget(T) });
    expect(p.totalUsd).toBeLessThanOrEqual(TEST_WORLD_USD);
    expect(p.lines.filter((l) => l.how === "tripo" || l.how === "views")).toEqual([]);
    expect(p.lines.filter((l) => l.how === "figure").map((l) => l.id)).toEqual(["hero"]);
    expect(p.sheet.length).toBeGreaterThanOrEqual(4); /* the world still gets its own buildings and things */
    expect(p.sheet).toContain("w-play-weapon");
    expect(p.sheet.some((id) => id.startsWith("b"))).toBe(true);
    for (const l of p.lines) if (l.how === "sheet") expect(l.model).toBe(0.02);
    expect(p.stand).toEqual(["foe-1", "foe-2"]); /* foes that do not fit stay Promis's own figures */
  });
  it("a foe (and, since FALFIG, the hero) rigged in house is priced without Tripo's rig", () => {
    const p = planAssets(gens, pricesOf(T), { targetUsd: 5 }), foe = p.lines.find((l) => l.id === "foe-1"), hero = p.lines.find((l) => l.id === "hero");
    expect(foe.rig).toBe(0); expect(hero.rig).toBe(0); /* FALFIG: a test world makes its figures at fal and rigs the hero in house too (Tripo is never asked) */ expect(hero.model).toBe(0.375);
  });
  it("everyone else's world is planned as before", () => {
    const n = pricesOf(ADMIN); expect(n.sheetOnly).toBeUndefined(); expect(n.foeRig).toBeUndefined(); expect(openaiPictures(ADMIN)).toBe(true);
    expect(firstWorldTarget(ADMIN)).toBe(1.2); expect(figureDraw(ADMIN)).toBe(FIGURE_DRAW);
  });
});
