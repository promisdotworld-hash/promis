/* Worlds take the form the idea asks for (a valley, a coast, islands, sky islands, a canyon, a mountain to climb, plains), never always one round island. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { lockFrom } from "@/lib/visual/style-lock";
import { blueprintFrom } from "@/lib/visual/blueprint";
import { VisualAnalysis } from "@/lib/visual/schema";
import { formatKindOf, landAt } from "@/lib/visual/format";

const plan = (prompt: string, terrain?: string) => { const a = JSON.parse(fs.readFileSync("tests/fixtures/visual-anime.json", "utf8")); if (terrain) a.environment.terrain = terrain; const v = VisualAnalysis.parse(a), lock = lockFrom(v, { prompt }); return blueprintFrom(v, lock, { prompt, tier: "standard", gameplay: true }); };

describe("world formats", () => {
  it("reads the form from the idea", () => {
    expect(formatKindOf("a pirate harbour with ships", "hills")).toBe("coast"); expect(formatKindOf("floating sky islands", "hills")).toBe("sky");
    expect(formatKindOf("a tropical archipelago", "hills")).toBe("archipelago"); expect(formatKindOf("a wild west desert town", "hills")).toBe("canyon");
    expect(formatKindOf("climb to the summit of the mountain", "hills")).toBe("climb"); expect(formatKindOf("a neon cyber city", "hills")).toBe("plains"); expect(formatKindOf("a quiet village", "hills")).toBe("valley");
  });
  for (const [prompt, kind] of [["a quiet village", "valley"], ["a pirate harbour with ships", "coast"], ["a tropical archipelago", "archipelago"], ["floating sky islands", "sky"], ["a wild west desert town", "canyon"], ["climb to the summit", "climb"]] as const)
    it(`${kind}: large, and every building, plant and place stands on its land`, () => { const bp = plan(prompt), f = bp.terrain.format!, half = bp.size / 2; expect(f.kind).toBe(kind); expect(bp.size).toBeGreaterThanOrEqual(500);
      for (const s of bp.structures.filter((q) => q.kind !== "bridge")) expect(landAt(f, half, s.x, s.z), `${s.id} at ${s.x},${s.z}`).toBe(true);
      for (const v of bp.vegetation) for (const [x, z] of v.spots) expect(landAt(f, half, x, z)).toBe(true);
      expect(bp.vegetation.reduce((n, v) => n + v.spots.length, 0)).toBeGreaterThan(150); expect(bp.landmarks.some((l) => l.family === "skyline")).toBe(false); });
  it("islands are joined by bridges and no path runs over the water", () => { const bp = plan("a tropical archipelago"), f = bp.terrain.format!; const br = bp.structures.filter((s) => s.id.startsWith("fb")); expect(br.length).toBe(f.islands!.length - 1);
    for (const p of bp.paths) for (const [x, z] of p.points) expect(landAt(f, bp.size / 2, x, z)).toBe(true); expect(bp.water?.kind).toBe("sea"); });
  it("sky islands float over cloud, not sea", () => { expect(plan("floating sky islands").water).toBeNull(); });
  it("the engine shapes the land from the form: ridged mountains, snow, a cloud sea, no ring of placed cliffs", () => { const src = fs.readFileSync("engine/src/99999-blueprint-world.js", "utf8");
    expect(src).toMatch(/function bpwFormatHeight/); expect(src).toMatch(/ridge/); expect(src).toMatch(/FMT\.snow/); expect(src).toMatch(/cloud sea/); expect(src).toMatch(/!FMT && bp\.skyline/); });
});
describe("the creator's words decide the form", () => {
  it("a pirate harbour is a coast even when what was read mentions clouds", () => { expect(formatKindOf("a pirate harbour town | floating clouds sea", "hills")).toBe("coast"); expect(formatKindOf("a pirate harbour with floating lanterns and clouds over the bay", "hills")).toBe("coast"); expect(formatKindOf("a village with lanterns floating in the clouds", "hills")).toBe("valley"); expect(formatKindOf("a quiet village | sky islands above the clouds", "hills")).toBe("sky"); expect(formatKindOf("a village in a valley | sky islands", "hills")).toBe("valley"); });
  it("a place given as [x, z] never puts the camera at NaN (a black screen)", () => { const c = fs.readFileSync("engine/src/99998-composer.js", "utf8"); expect(c).toMatch(/a\.length === 2 \? \[\+a\[0\], 0, \+a\[1\]\]/); expect(c).toMatch(/a camera never goes NaN/); });
});
describe("what the creator saw", () => {
  it("a long bridge is a plank-and-rope bridge laid to its length, a short library bridge is fitted to its crossing, never blown up in height", () => { const src = fs.readFileSync("engine/src/99999-blueprint-world.js", "utf8"); expect(src).toMatch(/longBridge = kind === "bridge" && \(t\.span \|\| 0\) > 20/); expect(src).toMatch(/\(t\.span \* 1\.04\) \/ len/); expect(src).toMatch(/arch = long \? -Math\.min/); expect(src).toMatch(/function bpwDeckOn/); });
  it("the hero counts as ready however many things a large world places after it", () => { const c = fs.readFileSync("src/components/lab/Creator.tsx", "utf8"); expect(c).toMatch(/MILESTONES = new Set\(\[[^\]]*"PLAYER_POSSESSION_READY"/); expect(c).toMatch(/keep = was\.filter/); });
  it("an engine world offers the next place, not code chapters it would refuse", () => { const c = fs.readFileSync("src/components/lab/Creator.tsx", "utf8"); expect(c).toMatch(/engineWorld = jobs\.some/); });
});
import { unarmed } from "@/lib/visual/produce";
describe("a hero made with empty hands, standing as a swordsman", () => {
  it("drops the weapon from the hero's own words (it is made and held on its own)", () => { expect(unarmed("quick, wiry silhouette with a flared coat and a short blade, faded red long coat, borrowed cutlass at the hip, rolled trousers")).toBe("quick, wiry silhouette with a flared coat, faded red long coat, rolled trousers"); expect(unarmed("faded red long coat, borrowed cutlass at the hip, rolled trousers")).toBe("faded red long coat, rolled trousers"); });
  it("never stands in a pistol pose when it has a plain idle", () => { const c = fs.readFileSync("engine/src/3-characters.js", "utf8"); expect(c).toMatch(/idle: \["Idle_Loop", "Idle"\]/); expect(c).toMatch(/pistol\|rifle\|gun\|bow_/); });
});
import { pickModel, themeOf } from "@/lib/visual/library";
describe("the library picks what belongs to the idea", () => {
  it("a pirate harbour gets the plain timber village, never the wizard hats, the haunted houses, the mushrooms or a dojo", () => { const th = themeOf("a pirate harbour town on a tropical coast"), id = (k: string) => pickModel(k, "anime", "s1", { theme: th, lite: k.startsWith("plant") })?.id ?? "";
    expect(id("building:house")).toBe("games/kaizen/house"); expect(id("building:stall")).toBe("games/kaizen/stall"); for (const k of ["building:house", "building:hall", "building:tower", "building:warehouse", "plant:round", "plant:bush"]) expect(id(k)).not.toMatch(/promis3d\/|shattermoon|mushroom|dojo/); });
  it("a samurai village keeps Kaizen's set; the fairy village's mushroom houses only come with a fairy tale", () => { expect(pickModel("building:house", "anime", "s1", { theme: themeOf("a samurai village") })?.id).toBe("games/kaizen/house"); expect(pickModel("building:house", "anime", "s1", { theme: themeOf("a quiet place") })?.id).not.toMatch(/promis3d\/village\//); });
});
describe("calm building camera, palms where it is tropical", () => {
  it("the building camera only turns to large things, slowly", () => { const c = fs.readFileSync("engine/src/99998-composer.js", "utf8"); expect(c).toMatch(/function pkBigEvent/); expect(c).toMatch(/this\.yaw \+= dt \* 0\.035/); expect(c).toMatch(/performance\.now\(\) - lastFocus > 6000/); });
  it("the picture fills its frame when the frame changes size", () => { expect(fs.readFileSync("engine/src/9-kit.js", "utf8")).toMatch(/new ResizeObserver/); });
});
import { firstGeneration as fg2 } from "@/lib/visual/library";
import { generationsOf as gens2 } from "@/lib/visual/world";
describe("a first world that makes a creator say wow, and grows the library for the next", () => {
  const pirate = () => { const p = "a pirate harbour town on a tropical coast"; const v = VisualAnalysis.parse(JSON.parse(fs.readFileSync("tests/fixtures/visual-anime.json", "utf8"))); v.environment.architecture = ["house", "tavern", "lighthouse"]; const lock = lockFrom(v, { prompt: p }); const bp = blueprintFrom(v, lock, { prompt: p, tier: "standard", gameplay: true });
    bp.play = { collect: { name: "c", count: 8, color: "#fff", height: 1, asset: { route: "generate", prompt: "a doubloon", provider: "tripoV31", status: "planned" } }, foe: { name: "f", count: 3, color: "#fff", height: 1, hp: 2, moves: "walk", asset: { route: "generate", prompt: "a crab", provider: "tripoV31", status: "planned" } }, goal: "g", next: { name: "n", ask: "a" } } as never; return { bp, p }; };
  it("for an admin or a paying creator (no cap), a pirate harbour gets its own harbour houses and tavern, and real palms, all made", () => { const { bp, p } = pirate(); fg2(bp, "tripoV31", Infinity, { words: p }); const ids = gens2(bp).map((g) => g.id);
    expect(ids.some((i) => /th-pirate-house/.test(i))).toBe(true); expect(ids).toContain("w-palms"); expect(bp.structures.filter((s) => s.kind === "house").every((s) => s.family === "th-pirate-house")).toBe(true); });
  it("the next pirate world reuses what the first one made, free, even on a free first world", () => { const { bp, p } = pirate(); fg2(bp, "tripoV31", 1.5, { words: p, library: [{ id: "a", ref: "https://promis.world/api/models/x/w-palms.glb", name: "palm", kind: "nature", tags: ["palms"], height: 9, shared: true }, { id: "b", ref: "https://promis.world/api/models/x/w-th-pirate-house.glb", name: "house", kind: "building", tags: ["th-pirate-house"], height: 9, shared: true }] });
    const ids = gens2(bp).map((g) => g.id); expect(ids).not.toContain("w-palms"); expect(ids.some((i) => /th-pirate-house/.test(i))).toBe(false); expect(bp.structures.find((s) => s.kind === "house")?.asset).toMatchObject({ route: "library", ref: "https://promis.world/api/models/x/w-th-pirate-house.glb" }); });
  it("what was made for one world is shared by tag", () => { expect(fs.readFileSync("src/lib/visual/produce.ts", "utf8")).toMatch(/shared: !!o\.share \|\| \/\^w-\(palms\|th-\)\//); });
});
import { capFor } from "@/lib/visual/budget";
describe("who has a cap on the first world", () => {
  it("a new creator's free world is capped; an admin and a creator who bought credits and has some left are not", () => { const env = { PROMIS_ADMIN_EMAILS: "boss@x.se" };
    expect(capFor({ email: "new@x.se", ledger: [{ type: "grant", amount: 50 }] }, env)).toBe(1.5); expect(capFor({ email: "boss@x.se", ledger: [] }, env)).toBe(Infinity);
    expect(capFor({ email: "pay@x.se", ledger: [{ type: "purchase", amount: 500 }, { type: "settle", amount: -20 }] }, env)).toBe(Infinity); expect(capFor({ email: "pay@x.se", ledger: [{ type: "purchase", amount: 100 }, { type: "settle", amount: -100 }] }, env)).toBe(1.5); });
  it("a free first world stays in its budget: the made buildings and palm go first, the library's stand in", () => { const { bp, p } = (() => { const p = "a pirate harbour town on a tropical coast"; const v = VisualAnalysis.parse(JSON.parse(fs.readFileSync("tests/fixtures/visual-anime.json", "utf8"))); v.environment.architecture = ["house", "tavern"]; const lock = lockFrom(v, { prompt: p }); return { bp: blueprintFrom(v, lock, { prompt: p, tier: "standard", gameplay: true }), p }; })();
    const r = fg2(bp, "tripoV31", 1.5, { words: p }); expect(r.usd).toBeLessThanOrEqual(1.5); expect(gens2(bp).some((g) => /th-pirate/.test(g.id))).toBe(false); });
});
describe("models made while the world is still building", () => {
  it("are sent again once it stands, so they replace their stand-ins without a reload", () => { const c = fs.readFileSync("src/components/lab/Creator.tsx", "utf8"); expect(c).toMatch(/CONSTRUCTION_DONE"\) \{ done\.current = d;[^]*post\(\{ type: "promis-models-ready", refs: made \}\)/); });
});
import { forEngineWorld } from "@/lib/creation/director";
describe("anything asked of an engine world is done in it, never refused", () => {
  const base = { mode: "build" as const, subject: "x", kind: "prop" as const, size: null, massive: false, where: { kind: "none" as const } };
  it("a vehicle the understanding asked for is placed by the player and E gets into it; no vehicle word list decides it (DETEMPLATE)", () => { const i = forEngineWorld({ ...(base as object), kind: "vehicle" } as never, "lägg till fordon som jag kan köra"); expect(i.mode).toBe("place"); expect(i.kind).toBe("vehicle"); expect(i.drive).toBe(true); expect(forEngineWorld({ ...(base as object), kind: "vehicle", subject: "a small sailing boat" } as never, "add a boat to sail").subject).toMatch(/boat/); expect(forEngineWorld(base as never, "add a car").drive).toBeUndefined(); });
  it("any other build ask is made and placed instead of an error", () => { const i = forEngineWorld(base as never, "a big statue of the captain"); expect(i.mode).toBe("place"); expect(i.where.kind).toBe("near-player"); expect(fs.readFileSync("src/app/api/creation/[id]/route.ts", "utf8")).not.toMatch(/code: "engine-world" \}, \{ status: 409/); });
  it("the engine drives a placed vehicle with E", () => { const c = fs.readFileSync("engine/src/99998-composer.js", "utf8"); expect(c).toMatch(/PKC_BEHAVIORS\.drive = /); expect(c).toMatch(/kit\.car\(\{ vehicle: veh/); });
});
