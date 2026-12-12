// @ts-nocheck
/* A place reads as the place at first glance: a city is a dense district round the player with streets that show against the ground, never a
   handful of small buildings on an empty field (the first neon city). Villages stay loose. The words' own game (a race) is in the first world. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { lockFrom } from "@/lib/visual/style-lock";
import { VisualAnalysis } from "@/lib/visual/schema";
import { scriptByRules, streetContrast } from "@/lib/visual/worldscript-plan";
import { planWithScript } from "@/lib/visual/world";
import { opsByRules } from "@/lib/creation/world-agent";
import { withFirstLife } from "@/lib/creation/director";

const ana = () => VisualAnalysis.parse(JSON.parse(fs.readFileSync("tests/fixtures/visual-anime.json", "utf8")));
const plan = (words: string, seed = 7) => { const a = ana(), lock = lockFrom(a, { prompt: words }); return planWithScript(a, lock, { prompt: words, tier: "standard", gameplay: true }, scriptByRules(words, seed)); };
const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), dist = (a: string, b: string) => Math.hypot(...rgb(a).map((v, i) => v - rgb(b)[i]));
const NEON = "A neon city in the rain: a street grid of glowing noodle bars, arcades and tall signs, wet streets, a courier hero on a hoverboard, street gangs of robots to fight, a race round the blocks with three laps";

describe("a place that reads as the place", () => {
  it("a city is a dense district: its lots are filled, many buildings stand within 60 m of the start, each type is used many times", () => {
    for (const seed of [3, 7, 11]) { const bp = plan(NEON, seed), b = bp.structures.filter((q) => q.kind !== "bridge"), near = b.filter((q) => Math.hypot(q.x - bp.spawn.x, q.z - bp.spawn.z) < 60).length;
      expect(b.length, "buildings").toBeGreaterThanOrEqual(36); expect(near, "within 60 m of the start").toBeGreaterThanOrEqual(14);
      for (let i = 0; i < b.length; i++) for (let k = i + 1; k < b.length; k++) expect(Math.hypot(b[i].x - b[k].x, b[i].z - b[k].z), "no two on one lot").toBeGreaterThan(8);
      expect(new Set(b.map((q) => q.size)).size, "varied in size").toBeGreaterThan(6); }
  });
  it("a walled town is built up too; a valley village stays loose", () => {
    expect(plan("a medieval walled town with a castle keep and a market").structures.filter((q) => q.kind !== "bridge").length).toBeGreaterThanOrEqual(20);
    expect(plan("a quiet farming village in a green valley").structures.filter((q) => q.kind !== "bridge").length).toBeLessThan(26);
  });
  it("streets show: a city's carriageway is wide and its colour stands clear of the ground, wet or dry", () => {
    const bp = plan(NEON); expect(bp.paths.filter((p) => /^p-st/.test(p.id) && p.kind !== "lane").every((p) => p.width >= 8)).toBe(true); expect(bp.paths.filter((p) => p.kind === "main").length).toBeGreaterThanOrEqual(6); /* the tracks out to the outlying places are lanes */ expect(dist(bp.terrain.colors.low, bp.terrain.colors.path)).toBeGreaterThanOrEqual(80);
    const same = { paths: [{ id: "p-st1" }], terrain: { colors: { low: "#2e3138", high: "#383c45", path: "#2a2c33" } } }; streetContrast(same as never); expect(dist(same.terrain.colors.low, same.terrain.colors.path)).toBeGreaterThanOrEqual(80);
  });
  it("the game the words ask for is in the first world: a race with three laps as a rules script", () => {
    const bp = withFirstLife(plan(NEON), opsByRules(NEON)), sc = bp.life?.rules?.script; expect(sc, "a rules script").toBeTruthy(); expect(JSON.stringify(sc)).toMatch(/lap/i); expect(JSON.stringify(sc)).toMatch(/3/);
  });
  it("a glowing place lights every made thing from its own texture and throws a light pool before each building, never recolouring", () => {
    const e = fs.readFileSync("engine/src/99999-blueprint-world.js", "utf8"), i = e.indexOf("m.userData.glowAll = true"); expect(i).toBeGreaterThan(0); const part = e.slice(i, i + 1600);
    expect(part).toMatch(/mt\.emissiveMap = mt\.map; mt\.emissiveIntensity = 0\.42/); expect(part).toMatch(/pool\.userData\.noSolid = true/); expect(part).toMatch(/AdditiveBlending/); expect(part).not.toMatch(/mt\.color\.set/);
  });
});

describe("the review sees an empty city", () => {
  it("a city with a few houses round the start is not passed; a built-up one is", async () => { const { placeVerdicts } = await import("@/lib/review");
    const bp = plan(NEON), ok = placeVerdicts(NEON, bp).find((v) => /built up/.test(v.claim.text)); expect(ok?.state).toBe("met");
    const thin = { ...bp, structures: bp.structures.slice(0, 5) }, bad = placeVerdicts(NEON, thin as never).find((v) => /built up/.test(v.claim.text)); expect(bad?.state).toBe("missing"); expect(bad?.evidence).toMatch(/buildings within 60 m/);
  });
});
