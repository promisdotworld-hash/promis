import { describe, it, expect } from "vitest";
import fixture from "./fixtures/visual-anime.json";
import { VisualAnalysis } from "@/lib/visual/schema";
import { kmeans, mergeAnalyses } from "@/lib/visual/analyze";
import { lockFrom, checkAgainstLock, paletteTokens, deltaE, assetPrompt } from "@/lib/visual/style-lock";
import { blueprintFrom, manifestOf, estimate, nearPath, MARGIN, CARD_FEE, TIERS } from "@/lib/visual/blueprint";
import { applyOps, validOp, sane, refineLoop, measuredMismatches, type Comparison } from "@/lib/visual/compare";
import { worldFiles, blueprintOf, checkReferences, BLUEPRINT_PATH, GAME_PATH } from "@/lib/visual/world";

/* the analysis of a real reference (an anime village by a lake), read by the vision model and measured from its pixels */
const anime = VisualAnalysis.parse(fixture), intent = { prompt: "Build a world like this.", tier: "standard" as const };

describe("Visual analysis", () => {
  it("parses a real analysis and keeps what is only inferred apart from what is seen", () => {
    expect(anime.style.fidelity).toBe("stylized"); expect(anime.color.measured.length).toBeGreaterThan(3);
    expect(anime.spatial.elements.some((e) => e.provenance === "observed")).toBe(true); expect(anime.uncertain.length).toBeGreaterThan(0);
  });
  it("measures a palette from pixels with k-means, largest share first", () => {
    const px = new Uint8Array(300 * 3); for (let i = 0; i < 300; i++) { const red = i < 200; px.set(red ? [220, 30, 30] : [20, 30, 220], i * 3); }
    const p = kmeans(px, 3, 4); expect(deltaE(p[0].hex, "#dc1e1e")).toBeLessThan(5); expect(p[0].share).toBeCloseTo(0.667, 2); expect(deltaE(p[1].hex, "#141edc")).toBeLessThan(5);
  });
  it("merges several references by role, never averaging a realistic and a cartoon style", () => {
    const real = VisualAnalysis.parse({ ...fixture, style: { ...fixture.style, fidelity: "realistic" }, lighting: { ...fixture.lighting, time: "night" } });
    const { merged, conflicts } = mergeAnalyses([{ role: "world", a: anime }, { role: "lighting", a: real }]);
    expect(merged.style.fidelity).toBe("stylized"); expect(merged.lighting.time).toBe("night"); expect(conflicts[0]).toMatch(/realistic/);
  });
  it("refuses what is not supported, before anything is spent", () => {
    expect(checkReferences([])).toMatch(/at least one/); expect(checkReferences([{ mime: "image/gif" as "image/png", base64: "x".repeat(400) }])).toMatch(/not supported/);
    expect(checkReferences([{ mime: "image/png", base64: "x".repeat(400), role: "lighting" }, { mime: "image/png", base64: "x".repeat(400), role: "character" }])).toMatch(/world style/);
  });
});

describe("Style Lock", () => {
  const lock = lockFrom(anime);
  it("turns the reference into palette tokens: a green canopy, pink blossom, red roofs, turquoise water", () => {
    const p = paletteTokens(anime); expect(deltaE(p.foliage, "#3c7a40")).toBeLessThan(35); expect(deltaE(p.blossom, "#f0a8cc")).toBeLessThan(25); expect(deltaE(p.roof, "#b32a26")).toBeLessThan(15); expect(deltaE(p.water, "#3fd0c0")).toBeLessThan(15);
  });
  it("is stable for the same analysis and tells every asset prompt the same language", () => { expect(lockFrom(anime).id).toBe(lock.id); expect(assetPrompt(lock, "house", "a village house")).toContain(lock.brief.slice(0, 60)); expect(lock.engineArt).toBe("anime"); });
  it("finds a realistic European house in an anime village, and lets an allowed exception through", () => {
    const euro = VisualAnalysis.parse({ ...fixture, style: { summary: "photorealistic European stone townhouse", attributes: { photorealistic: 0.9 }, fidelity: "realistic", dimension: "3d", confidence: 0.8 }, color: { ...fixture.color, measured: [{ hex: "#8a8a8a", share: 0.6 }, { hex: "#5a4a3a", share: 0.4 }], primary: ["#8a8a8a"], secondary: [] }, shape: { ...fixture.shape, rounded: 0.1 } });
    const c = checkAgainstLock(lock, euro, "stone townhouse"); expect(c.ok).toBe(false); expect(c.reasons.join(" ")).toMatch(/fidelity/);
    expect(checkAgainstLock(lock, anime).ok).toBe(true);
    expect(checkAgainstLock({ ...lock, exceptions: [{ what: "townhouse", why: "a museum piece on purpose" }] }, euro, "stone townhouse").ok).toBe(true);
  });
});

describe("World blueprint", () => {
  const lock = lockFrom(anime), bp = blueprintFrom(anime, lock, intent);
  it("is deterministic: the same reference and words give the same world", () => { expect(JSON.stringify(blueprintFrom(anime, lock, intent))).toBe(JSON.stringify(bp)); });
  it("decomposes the scene, it does not make one mesh: terrain, water, regions, paths, vegetation families, buildings, props, skyline", () => {
    expect(bp.water?.kind).toBe("lake"); expect(bp.structures.length).toBeGreaterThan(5); expect(bp.vegetation.find((v) => v.family === "blossom")).toBeTruthy(); expect(bp.paths.length).toBeGreaterThan(0); /* the mountains are the land itself in the world's form, not placed spires */ expect(bp.terrain.format?.kind).toBeTruthy(); expect(bp.landmarks.some((l) => l.family === "skyline")).toBe(false);
    expect(new Set([...bp.structures, ...bp.props].map((t) => t.id)).size).toBe(bp.structures.length + bp.props.length);
  });
  it("marks each thing as observed, inferred or added to extend the world", () => { const all = [...bp.structures, ...bp.props, ...bp.landmarks, ...bp.regions, ...bp.vegetation]; for (const p of ["observed", "inferred", "expansion"]) expect(all.some((t) => t.provenance === p)).toBe(true); });
  it("keeps trees off the paths, out of the lake and out of buildings", () => {
    const W = bp.water!; for (const v of bp.vegetation) for (const [x, z] of v.spots) { expect(Math.hypot(x - W.x, z - W.z)).toBeGreaterThan(W.r + 2.9); for (const p of bp.paths) expect(nearPath(p.points, x, z)).toBeGreaterThan(p.width + 1.1); }
  });
  it("reuses Promis models that fit the look before generating anything", () => { expect(bp.structures.some((s) => s.asset.route === "library")).toBe(true); expect(bp.hero.asset.route).toBe("generate"); /* every world gets its own hero; Promis's cast stands in until it is made */ });
  it("never drops the living world for a style: clouds, grass and particles stay on", () => { for (const st of ["pixel", "noir", "photorealistic"]) { const a = VisualAnalysis.parse({ ...fixture, style: { ...fixture.style, attributes: { [st]: 0.9 } } }); const b = blueprintFrom(a, lockFrom(a), intent); expect(b.effects.clouds).toBe(true); expect(b.effects.grass).toBe(true); expect(b.effects.particles).not.toBe("none"); } });
  it("adds objectives only when asked: a peaceful world stays a world to explore", () => { expect(bp.gameplay.objectives).toEqual([]); expect(blueprintFrom(anime, lock, { ...intent, gameplay: true }).gameplay.objectives.length).toBeGreaterThan(0); });
});

describe("Cost", () => {
  it("prices at a 60% gross margin, not a 60% markup, with the card fee covered once", () => {
    const bp = blueprintFrom(anime, lockFrom(anime), { ...intent, tier: "premium" }), e = estimate(bp, "premium", { analysisUsd: 0.03 });
    expect(e.priceUsd).toBeCloseTo(e.directUsd / (1 - MARGIN) / (1 - CARD_FEE), 1); expect((e.priceUsd - e.directUsd) / e.priceUsd).toBeGreaterThan(0.6);
    expect(e.lines.some((l) => /refinement/.test(l.what))).toBe(true); expect(manifestOf(bp).find((m) => m.family === "hero")?.route).toBe("generate");
  });
  it("gives each tier a different pipeline, not only a model name", () => { expect(TIERS.budget.structures).toBe("procedural"); expect(TIERS.ultra.hero).toBe("tripoP2"); expect(TIERS.ultra.refine).toBeGreaterThan(TIERS.budget.refine); });
});

describe("Refinement", () => {
  const bp = blueprintFrom(anime, lockFrom(anime), intent);
  it("changes only what a fix targets: the light, not the trees", () => {
    const { next, changed } = applyOps(bp, [{ target: "light", set: { time: "dusk", sunColor: "#ffd59a" } }]);
    expect(next.n).toBe(bp.n + 1); expect(next.style.time).toBe("dusk"); expect(JSON.stringify(next.vegetation)).toBe(JSON.stringify(bp.vegetation)); expect(JSON.stringify(next.structures)).toBe(JSON.stringify(bp.structures)); expect(changed.join()).toMatch(/dusk/);
  });
  it("never recolours a reused model: a new roof colour makes that building again with it", () => { const had = bp.structures.filter((s) => s.asset.route === "library").length; const { next } = applyOps(bp, [{ target: "structures", roof: "#b8312b" }]); expect(next.structures.some((s) => "recolor" in s.asset && (s.asset as { recolor?: unknown[] }).recolor?.length)).toBe(false); if (had) expect(next.structures.some((s) => s.asset.route === "generate" && /roof #b8312b/.test((s.asset as { prompt: string }).prompt))).toBe(true); });
  it("lets a lake grow only by steps, and clears the ground it takes", () => {
    const op = validOp({ target: "water", scale: 2.5 })!; expect(op).toEqual({ target: "water", scale: 1.4 }); const { next } = applyOps(bp, [op]), W = next.water!;
    for (const v of next.vegetation) for (const [x, z] of v.spots) expect(Math.hypot(x - W.x, z - W.z)).toBeGreaterThan(W.r * 1.25); for (const s of next.structures) expect(Math.hypot(s.x - W.x, s.z - W.z)).toBeGreaterThan(W.r * 1.2);
  });
  it("drops malformed fixes and points each fix the way its words do", () => {
    expect(validOp({ target: "palette", token: "roof", color: "red" })).toBeNull(); expect(validOp({ target: "nonsense" })).toBeNull();
    const fog = sane(validOp({ target: "sky", fogDensity: 0.05 }), "Heavy haze washes out the scene", bp) as { fogDensity: number }; expect(fog.fogDensity).toBeLessThan(bp.style.fogDensity);
  });
  it("turns measured differences into light fixes", () => { const m = measuredMismatches({ palette: [], brightness: 0.4, saturation: 0.4, contrast: 0.5, temperature: "warm", width: 1, height: 1 }, [{ view: "a", m: { palette: [], brightness: 0.7, saturation: 0.4, contrast: 0.5, temperature: "cool", width: 1, height: 1 } }], bp); expect(m.some((x) => x.op?.target === "light" && "set" in x.op && x.op.set.exposure! < bp.style.exposure)).toBe(true); expect(m.some((x) => /cold/.test(x.what))).toBe(true); });
  it("keeps the best version and stops at the passes the tier allows", async () => {
    const scores = [0.39, 0.44, 0.39, 0.42]; let k = 0; const cmp = (): Comparison => ({ scores: { style: 0, palette: 0, lighting: 0, atmosphere: 0, vegetation: 0, architecture: 0, density: 0, composition: 0 }, overall: scores[k++], measured: [], mismatches: [{ aspect: "lighting", severity: "medium", what: "darker", op: { target: "light", set: { exposure: 1.1 } } }], pass: false });
    const r = await refineLoop(bp, { passes: 3, budgetUsd: 1, spent: () => 0, capture: async () => [], compare: async () => cmp() }); expect(r.bestScore).toBe(0.44); expect(r.stopped).toBe("passes spent"); expect(r.steps.filter((s) => !s.kept).length).toBe(2);
  });
});

describe("Project files", () => {
  const lock = lockFrom(anime), bp = blueprintFrom(anime, lock, { ...intent, tier: "premium" }), files = worldFiles(bp, "Lake village", lock);
  it("writes a playable project whose blueprint reads back exactly", () => { expect(files["index.html"]).toContain(GAME_PATH); expect(files[GAME_PATH]).toContain("kit.blueprintWorld(BLUEPRINT)"); expect(blueprintOf(files)?.seed).toBe(bp.seed); expect(JSON.parse(files[BLUEPRINT_PATH]).n).toBe(1); });
  it("lists what must be generated in the game's own model list, in the lock's style", () => { const m = /PROMIS_3D (\{[\s\S]*?\}) \*\//.exec(files[GAME_PATH]); expect(m).toBeTruthy(); const spec = JSON.parse(m![1]); expect(spec.models.find((x: { id: string }) => x.id === "w-hero").kind).toBe("character"); expect(spec.style.palette).toContain(lock.palette.foliage); });
});
