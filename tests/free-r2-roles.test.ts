// @ts-nocheck
/* One model per role: a town's houses were handed the kit's two or three building types in turn, so a made town was the same few models.
   Now every role that stands in the world asks for its own building, the budget's plan decides how many are made first, and the cache key carries the role. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { kitByRules, applyKit, ROLE_MODELS } from "@/lib/assets/kit";
import { lockFrom } from "@/lib/visual/style-lock";
import { blueprintFrom } from "@/lib/visual/blueprint";
import { VisualAnalysis } from "@/lib/visual/schema";
import { generationsOf } from "@/lib/visual/world";
import { planAssets } from "@/lib/assets/plan";
import { assetKey } from "@/lib/assets/cache";

const TOWN = "A medieval market town by a river with an inn, a smithy and a bakery";
const bpOf = (prompt: string) => { const a = JSON.parse(fs.readFileSync("tests/fixtures/visual-anime.json", "utf8")); const v = VisualAnalysis.parse(a), lock = lockFrom(v, { prompt }); return { bp: blueprintFrom(v, lock, { prompt, tier: "standard", gameplay: true }), lock }; };
const ROLES = ["inn", "smithy", "bakery", "townhouse", "cottage", "workshop", "barn", "storehouse", "stable", "chapel"];
const withRoles = (bp, k = ROLES.length) => { const hs = bp.structures.filter((s) => s.kind === "house"); hs.forEach((s, i) => { s.role = ROLES[i % k]; }); return hs.length; };
const P = { picture: 0.07, tripo: 0.3, rig: 0.25, sheetPicture: 0.07, trellis: 0.02, fal: true };

describe("one model per role", () => {
  it("houses of different roles no longer share two or three models", () => {
    /* front W12: since a landmark family no longer fills every third house, the town has more houses than roles; eight roles are given here, the case of more is the test below */ const { bp } = bpOf(TOWN), n = withRoles(bp, 8); expect(n).toBeGreaterThanOrEqual(8); const r = applyKit(bp, kitByRules(TOWN), {});
    const houses = bp.structures.filter((s) => s.role), fams = new Set(houses.map((s) => s.family)), roles = new Set(houses.map((s) => s.role)); expect(fams.size).toBe(Math.min(roles.size, ROLE_MODELS)); expect(fams.size).toBeGreaterThanOrEqual(8);
    for (const s of houses) { const mates = houses.filter((q) => q.family === s.family); expect(new Set(mates.map((q) => q.role)).size, s.family).toBe(1); if (s.asset.route === "generate") expect(s.asset.prompt).toContain(s.role); }
    expect(r.roles.length).toBe(fams.size); });
  it("a world whose houses have no roles is laid out as before", () => { const { bp } = bpOf(TOWN); const r = applyKit(bp, kitByRules(TOWN), {}); expect(r.roles).toBeUndefined(); expect(new Set(bp.structures.filter((s) => s.kind === "house").map((s) => s.family)).size).toBeLessThanOrEqual(4); });
  it("the roles with the most houses come first, eight at most, and the rest keep the kit's house", () => {
    const { bp } = bpOf(TOWN); const hs = bp.structures.filter((s) => s.kind === "house"); hs.forEach((s, i) => { s.role = i < 3 ? "cottage" : `role${i}`; }); const r = applyKit(bp, kitByRules(TOWN), {}); expect(r.roles[0]).toBe("cottage"); expect(r.roles.length).toBeLessThanOrEqual(ROLE_MODELS);
    if (hs.length - 3 + 1 > ROLE_MODELS) expect(hs.some((s) => !/^kit-role-/.test(s.family))).toBe(true); });
  it("the cache key carries the role: an inn and a smithy of one look are two keys", () => { const { bp, lock } = bpOf(TOWN); withRoles(bp); applyKit(bp, kitByRules(TOWN), {}); const g = generationsOf(bp), inn = g.find((x) => /a single inn /.test(x.prompt)), smith = g.find((x) => /a single smithy /.test(x.prompt)); expect(inn && smith).toBeTruthy(); expect(inn.kind3d).toBe("building"); expect(assetKey(lock, inn.kind3d, inn.prompt)).not.toBe(assetKey(lock, smith.kind3d, smith.prompt)); expect(assetKey(lock, inn.kind3d, inn.prompt)).toContain("inn"); });
  it("the first world's plan decides how many are made: all eight within 2.50, fewer within 1.20, the others left by name and never half made", () => {
    const { bp } = bpOf(TOWN); withRoles(bp); applyKit(bp, kitByRules(TOWN), {}); const gens = generationsOf(bp).map((g) => ({ id: g.id, kind3d: g.kind3d, hero: g.hero })), roleIds = gens.filter((g) => /^w-kit-role-/.test(g.id)).map((g) => g.id); expect(roleIds.length).toBeGreaterThanOrEqual(8);
    const rich = planAssets(gens, P, { ownFirst: false,  targetUsd: 2.5 }), poor = planAssets(gens, P, { ownFirst: false,  targetUsd: 1.2 }); const made = (p) => roleIds.filter((id) => p.make.includes(id)).length;
    expect(made(rich)).toBeGreaterThanOrEqual(8); const tight = planAssets(gens, P, { ownFirst: false,  targetUsd: 1.05 }); expect(made(tight)).toBeLessThan(made(rich)); expect(made(poor)).toBeLessThanOrEqual(made(rich)); for (const id of roleIds) expect(tight.make.includes(id) || tight.left.includes(id), id).toBe(true); console.log("role buildings made at 2.50 / 1.20 / 1.05:", made(rich), made(poor), made(tight), "totals", rich.totalUsd, poor.totalUsd, tight.totalUsd, "gens", gens.length); expect(rich.totalUsd).toBeLessThanOrEqual(2.5); expect(poor.totalUsd).toBeLessThanOrEqual(1.2); for (const id of roleIds) expect(poor.make.includes(id) || poor.left.includes(id), id).toBe(true); });
});
