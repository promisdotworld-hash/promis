// @ts-nocheck
/* front LOOK2: a game kit asks the asset pipeline for its own cast as made models, in the world's style. Fails on the code before it: there
   was no kit cast, so a MOBA's six heroes, a dungeon's party and a horde's foes were always the engine's block figures. */
import { describe, it, expect } from "vitest";
import { planFor } from "./harness/see-world";
import { applyKit } from "../src/lib/kits/index";
import { applyStyle } from "../src/lib/visual/style";
import { kitCast, withKitCast, promoteKitCast, planKitCast, settingOf } from "../src/lib/kits/cast";
import { generationsOf } from "../src/lib/visual/world";
import { planAssets, FIRST_WORLD_USD } from "../src/lib/assets/plan";
import { viewsFor } from "../src/lib/assets/views";
import { assetKey } from "../src/lib/assets/cache";

const KITS = [
  ["moba", "a three-lane battle of mages in a jungle temple", "toon"],
  ["dungeon", "a dwarven dungeon raid with a healer and a tank", "gothic"],
  ["horde", "survive the zombie night in a neon city", "candy"],
  ["towers", "defend the crystal from goblins in a canyon", "gothic"],
  ["royale", "a 12-player battle royale on a toy island", "cyberpunk"],
  ["western", "a frontier town in the wild west with my horse", "lowpoly"],
  ["farm", "a cozy farm on a turtle's back", "toon"],
];
const world = (words, style) => { let bp = applyKit(planFor(words).bp, words); if (style) bp = applyStyle(bp, style, words); return withKitCast(bp, words); };
const ENV = { OPENAI_API_KEY: "stub", TRIPO_API_KEY: "stub", FAL_KEY: "stub" }; /* stubbed makers: nothing is called, only the choice is checked */
const OTHER_GAMES = /league of legends|zelda|mario|naruto|fortnite|warcraft|dragon ball|red dead|minecraft|roblox/i;
const PRICES = { picture: 0.07, turnaround: 0.07, tripo: 0.3, rig: 0.25, sheetPicture: 0.07, trellis: 0.05 };

describe("front LOOK2: each kit declares its cast", () => {
  for (const [kit, words, style] of KITS) it(`${kit}: right method per entry, prompt in the world's setting and ${style} style, own names only`, () => {
    const bp = world(words, style); expect(bp.kit, words).toBe(kit);
    const all = [...(bp.kitCast || []), ...(bp.kitCastLater || [])]; expect(all.length, kit).toBeGreaterThan(0); expect((bp.kitCast || []).length, `${kit} has a first-world entry`).toBeGreaterThan(0);
    for (const c of all) {
      expect(c.method, c.id).toBe(c.kind3d === "character" ? "figure-views" : c.kind3d === "creature" ? "creature-views" : c.kind3d === "vehicle" ? "views" : "sheet");
      expect(c.rig, c.id).toBe(c.kind3d === "character");
      expect(c.prompt, c.id).toContain(settingOf(words)); expect(c.prompt, c.id).toContain(`${style} style`); expect(c.prompt).not.toMatch(OTHER_GAMES);
      expect(c.asset).toMatchObject({ route: "generate", prompt: c.prompt }); expect(c.asset.provider, c.id).toBe(c.kind3d === "character" || c.kind3d === "creature" ? "tripo" : "trellis");
      expect(c.dress.length, `${c.id} replaces a stand-in the engine draws`).toBeGreaterThan(0);
    }
  });

  it("the MOBA asks for six distinct heroes, each worn by one hero stand-in kind, all drawn alone and rigged", () => {
    const bp = world(KITS[0][1], "toon"), heroes = [...bp.kitCast, ...(bp.kitCastLater || [])].filter((c) => c.kind3d === "character" && c.dress.some((d) => d.startsWith("figure-")));
    expect(heroes.length).toBe(6); expect(new Set(heroes.map((h) => h.dress[0])).size).toBe(6); expect(new Set(heroes.map((h) => h.prompt)).size).toBe(6);
    for (const h of heroes) { expect(h.rig).toBe(true); expect(viewsFor({ id: "w-kit-" + h.id, kind3d: h.kind3d }, ENV)).toBe(1); } /* CHAR-Q: each hero is drawn alone on the whole picture, as the showcase heroes were */
  });

  it("a kit's cast becomes ordinary assets: generationsOf lists the first-world ones as w-kit-<id>, the rest only after 'make the models'", () => {
    const bp = world(KITS[1][1], "gothic"), ids = generationsOf(bp).map((g) => g.id);
    for (const c of bp.kitCast) expect(ids).toContain("w-kit-" + c.id);
    for (const c of bp.kitCastLater || []) expect(ids).not.toContain("w-kit-" + c.id);
    const all = structuredClone(bp); promoteKitCast(all); const ids2 = generationsOf(all).map((g) => g.id);
    for (const c of [...bp.kitCast, ...(bp.kitCastLater || [])]) expect(ids2).toContain("w-kit-" + c.id);
    expect(all.kitCastLater || []).toHaveLength(0);
  });

  it("the first-world budget holds: the hero first, the kit cast after, what does not fit is played by its stand-in", () => {
    for (const [kit, words, style] of KITS) { const bp = world(words, style), gens = generationsOf(bp), plan = planAssets(gens, { ...PRICES, fal: true }, { ownFirst: false });
      const total = plan.lines.reduce((s, l) => s + l.usd, 0); expect(total, kit).toBeLessThanOrEqual(FIRST_WORLD_USD + 1e-9);
      for (const g of gens.filter((q) => q.id.startsWith("w-kit-") && (q.kind3d === "character" || q.kind3d === "creature"))) expect(plan.make.includes(g.id) || (plan.stand || []).includes(g.id) || plan.lines.some((l) => l.id === g.id), `${kit}: ${g.id} is made or stands in`).toBe(true); }
  });

  it("planKitCast: first entries until the budget, the rest later; a spent budget leaves all later", () => {
    const cast = kitCast("moba", applyStyle(applyKit(planFor(KITS[0][1]).bp, KITS[0][1]), "toon", KITS[0][1]), KITS[0][1]).map((c) => ({ ...c, first: true }));
    const p = planKitCast(cast, PRICES, 1.2); expect(p.firstUsd).toBeLessThanOrEqual(1.2); expect(p.lines.filter((l) => l.when === "first").length).toBe(Math.floor(1.2 / 0.62));
    const q = planKitCast(cast, PRICES, 1.2, 1.2); expect(q.firstUsd).toBe(0); expect(q.lines.every((l) => l.when === "later")).toBe(true);
    expect(+(p.firstUsd + p.laterUsd).toFixed(3)).toBe(+(q.laterUsd).toFixed(3));
  });

  it("cache: two MOBA worlds of one style and setting ask for the same heroes (one paid make); another style asks anew", () => {
    const lock = { styleId: "toon" }, keys = (bp) => [...bp.kitCast, ...(bp.kitCastLater || [])].map((c) => assetKey(lock, c.kind3d, c.prompt)).sort();
    const a = world("a three-lane battle of mages in a jungle temple", "toon"), b = world("a mini moba with heroes in a jungle temple", "toon");
    expect(b.kit).toBe("moba"); expect(keys(b)).toEqual(keys(a));
    const c = world("a three-lane battle of mages in a jungle temple", "gothic"); expect(keys(c).filter((k) => keys(a).includes(k))).toHaveLength(0);
  });
});
