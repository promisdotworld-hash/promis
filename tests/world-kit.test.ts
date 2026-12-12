// @ts-nocheck: builds small GLBs and reads engine source by hand
/* A kit of its own for every world: three different ideas get three different kits (their own buildings, props and plants, hardly anything
   from the shared library), made on sheets within the first world's money, with the rest offered at its price. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import sharp from "sharp";
import { kitByRules, kitFor, applyKit, libraryFit, libraryShare, namedThings, KIT_MIN, KIT_MAX } from "@/lib/assets/kit";
import { planAssets, BUILDING_SHEET, FIRST_WORLD_USD, type Prices } from "@/lib/assets/plan";
import { cellVerdict } from "@/lib/assets/sheet";
import { standReport } from "@/lib/assets/stand";
import { lockFrom } from "@/lib/visual/style-lock";
import { blueprintFrom } from "@/lib/visual/blueprint";
import { VisualAnalysis } from "@/lib/visual/schema";
import { buildKit } from "@/lib/visual/kit";
import { firstGeneration } from "@/lib/visual/library";
import { generationsOf } from "@/lib/visual/world";
import { playByRules, playForBlueprint } from "@/lib/creation/firstplay";

const IDEAS = { whale: "A village built on the back of a colossal sleeping sky-whale: mossy floating islands, wind-chime towers, giant glowing barnacles and rope bridges", neon: "A rainy neon city at night with noodle bars, holo billboards, vending machines and a maglev station", valley: "A medieval valley village with a stone mill, thatched cottages, a market hall and an old watch tower by the river" };
const P: Prices = { picture: 0.07, tripo: 0.3, rig: 0.25, sheetPicture: 0.07, trellis: 0.02, fal: true };
const jac = (a: string[], b: string[]) => { const A = new Set(a), B = new Set(b); return [...A].filter((x) => B.has(x)).length / Math.max(1, new Set([...a, ...b]).size); };
const world = (prompt: string, env: Record<string, unknown>) => { const a = JSON.parse(fs.readFileSync("tests/fixtures/visual-anime.json", "utf8")); Object.assign(a.environment, env); const v = VisualAnalysis.parse(a), lock = lockFrom(v, { prompt }), bp = blueprintFrom(v, lock, { prompt, tier: "standard", gameplay: true }); buildKit(bp, "tripoV31", { lock, words: prompt, env: { PROMIS_KIT: "library" } }); bp.play = playForBlueprint(playByRules(prompt), "tripoV31"); return { bp, lock }; };

describe("a kit of its own for every world", () => {
  it("reads the things an idea names, and fills every role with things named by the idea's own words", () => {
    expect(namedThings(IDEAS.whale).map((t) => t.name)).toEqual(expect.arrayContaining(["wind-chime tower", "glowing barnacle"]));
    for (const idea of Object.values(IDEAS)) { const k = kitByRules(idea); expect(k.things.length).toBeGreaterThanOrEqual(KIT_MIN); expect(k.things.length).toBeLessThanOrEqual(KIT_MAX); for (const kind of ["house", "hall", "tower"]) expect(k.things.some((t) => t.role === "building" && t.kind === kind), kind).toBe(true); expect(k.things.filter((t) => t.role === "prop").length).toBeGreaterThanOrEqual(4); expect(k.things.some((t) => t.role === "landmark")).toBe(true); }
  });
  it("three ideas, three kits: names and prompts overlap by less than a fifth, and almost nothing is the library's", () => {
    const ks = Object.values(IDEAS).map((i) => kitByRules(i)); for (let a = 0; a < 3; a++) for (let b = a + 1; b < 3; b++) { expect(jac(ks[a].things.map((t) => t.name), ks[b].things.map((t) => t.name))).toBeLessThan(0.2); expect(jac(ks[a].things.map((t) => t.prompt), ks[b].things.map((t) => t.prompt))).toBeLessThan(0.2); }
    for (const k of ks) expect(libraryShare(k)).toBeLessThan(0.25); expect(libraryFit("wind-chime tower")).toBeNull(); expect(libraryFit("sky-whale house")).toBeNull();
  });
  it("the model writes the kit when it is connected; a thin or broken answer falls back to the words", async () => {
    const things = Array.from({ length: 14 }, (_, i) => ({ role: i < 3 ? "building" : i < 10 ? "prop" : i < 13 ? "plant" : "landmark", name: ["reef house", "tide hall", "pearl tower"][i] ?? `coral thing ${i}`, prompt: "a coral object, rounded, pink and teal" }));
    const k = await kitFor("a coral reef town", "soft toon", { call: (async () => ({ input: { style: "soft rounded coral", things }, usage: { inputTokens: 1, outputTokens: 1 } })) as never }); expect(k.by).toBe("model"); expect(k.things.length).toBe(14); expect(k.things.find((t) => t.name === "pearl tower")!.kind).toBe("tower");
    const bad = await kitFor(IDEAS.neon, "x", { call: (async () => { throw new Error("down"); }) as never }); expect(bad.by).toBe("rules"); expect((await kitFor(IDEAS.neon, "x", { env: {} })).by).toBe("rules");
  });
  it("a first world wears its kit: no structure keeps the shared default, and two worlds share no building", () => {
    const made = (idea: string, env: Record<string, unknown>) => { const { bp } = world(idea, env); const r = firstGeneration(bp, "tripoV31", Infinity, { words: idea, library: [] }); return { bp, r }; };
    const A = made(IDEAS.whale, { terrain: "hills", water: "none" }), B = made(IDEAS.valley, { terrain: "valley", water: "river" });
    for (const { bp, r } of [A, B]) { const st = bp.structures.filter((s) => s.kind !== "bridge" && ["house", "hall", "tower"].includes(s.kind)); expect(st.length).toBeGreaterThan(0); for (const s of st) { expect(s.family, s.kind).toMatch(/^kit-/); expect(s.asset.route === "generate" || s.asset.route === "library").toBe(true); if (s.asset.route === "generate") expect(s.asset.prompt).not.toMatch(/tower-blue|kaizen/); else expect(s.asset.ref).not.toMatch(/tower-blue|kaizen\/house/); } expect(r.kit!.assigned.length).toBeGreaterThan(2); }
    const fam = (bp: typeof A.bp) => [...new Set(bp.structures.map((s) => s.family).filter((f) => /^kit-/.test(f)))]; expect(jac(fam(A.bp), fam(B.bp))).toBe(0);
    expect(generationsOf(A.bp).filter((g) => /^w-kit-/.test(g.id)).every((g) => g.provider === "trellis")).toBe(true);
    const off = world(IDEAS.whale, { terrain: "hills", water: "none" }); firstGeneration(off.bp, "tripoV31", Infinity, { words: IDEAS.whale, library: [], kit: false }); expect(off.bp.structures.some((s) => /^kit-/.test(s.family))).toBe(false);
  });
  it("the money: buildings four to a sheet, things nine, all inside the first world's target; the quote is the plan and the rest is offered at its price", () => {
    const { bp } = world(IDEAS.whale, { terrain: "hills", water: "none" }); firstGeneration(bp, "tripoV31", Infinity, { words: IDEAS.whale, library: [] }); const gens = generationsOf(bp), plan = planAssets(gens, P, { ownFirst: false });
    expect(plan.totalUsd).toBeLessThanOrEqual(FIRST_WORLD_USD + 1e-9); expect(+plan.lines.reduce((t, l) => t + l.usd, 0).toFixed(2)).toBeCloseTo(plan.totalUsd, 1);
    expect(plan.sheets!.length).toBeGreaterThan(0); for (const ids of plan.sheets!) { const b = ids.filter((id) => gens.find((g) => g.id === id)!.kind3d === "building").length; if (b === ids.length) expect(ids.length).toBeLessThanOrEqual(BUILDING_SHEET); else { expect(b, "a lone building rides with the things; when the money holds one sheet it is mixed with the three most visible buildings").toBeLessThanOrEqual(3); expect(ids.length).toBeLessThanOrEqual(9); } }
    expect(plan.make).toContain("w-hero"); if (plan.left.length) { expect(plan.rest!.things).toBe(plan.left.length); expect(plan.rest!.usd).toBeGreaterThan(0); }
    const cached = new Set(gens.filter((g) => /^w-kit-/.test(g.id)).map((g) => g.id)), again = planAssets(gens, P, { ownFirst: false, cached }); expect(again.lines.filter((l) => cached.has(l.id)).every((l) => l.how === "cache" && l.usd === 0)).toBe(true); expect(again.totalUsd).toBeLessThanOrEqual(plan.totalUsd);
  });
  it("a cell is judged without a human: one thing with room round it passes; cut off at the edge or two things in a cell do not", async () => {
    const cell = async (shapes: { left: number; top: number; w: number; h: number }[]) => sharp({ create: { width: 256, height: 256, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite(await Promise.all(shapes.map(async (q) => ({ input: await sharp({ create: { width: q.w, height: q.h, channels: 4, background: { r: 200, g: 80, b: 40, alpha: 1 } } }).png().toBuffer(), left: q.left, top: q.top })))).png().toBuffer();
    expect(await cellVerdict(await cell([{ left: 70, top: 60, w: 110, h: 130 }]))).toBe("ok"); expect(await cellVerdict(await cell([{ left: 0, top: 40, w: 150, h: 216 }]))).toBe("clipped"); expect(await cellVerdict(await cell([{ left: 30, top: 80, w: 70, h: 90 }, { left: 150, top: 80, w: 70, h: 90 }]))).toBe("many");
    const src = fs.readFileSync("src/lib/visual/produce.ts", "utf8"); expect(src).toMatch(/cellVerdict\(cells\[i\]!\)/); expect(src).toMatch(/"held more than one thing"/);
  });
  it("a building that lies on its side or has no flat base is told from one that stands", async () => { const { writeGlb } = await import("../scripts/rig-figure.mjs");
    const glb = (pts: number[]) => { const b = Buffer.alloc(pts.length * 4); pts.forEach((v, i) => b.writeFloatLE(v, i * 4)); return writeGlb({ asset: { version: "2.0" }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }], meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }], buffers: [{ byteLength: b.length }], bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: b.length }], accessors: [{ bufferView: 0, componentType: 5126, count: pts.length / 3, type: "VEC3" }] }, b); };
    const boxPts = (w: number, h: number, d: number) => { const o: number[] = []; for (const x of [0, w]) for (const y of [0, h]) for (const z of [0, d]) o.push(x, y, z); return o; };
    expect(standReport(glb(boxPts(4, 6, 4)), { tall: true })!.ok).toBe(true); expect(standReport(glb(boxPts(6, 1, 4)))!.why).toMatch(/lie on its side/); expect(standReport(glb(boxPts(6, 3, 2)), { tall: true })!.why).toMatch(/tower/);
    expect(standReport(glb([0, 4, 0, 4, 4, 0, 0, 4, 4, 4, 4, 4, 2, 0, 2]))!.why).toMatch(/flat base/); /* a point down: it stands on one corner */
  });
  it("the power bar draws a power's icon picture by its name, and falls back to its sign", () => { const src = fs.readFileSync("engine/src/99999d-hero-powers.js", "utf8"), a = src.indexOf("function pkhpIconUrl"), b = src.indexOf("function pkHeroPowers"), f = new Function(`${src.slice(a, b)}; return { pkhpIconUrl, pkhpIcon };`)();
    (globalThis as { __PROMIS_3D_BASE?: string }).__PROMIS_3D_BASE = "https://promis.world/api/models/prj_abc123/"; expect(f.pkhpIconUrl({ name: "Frost Shard" })).toBe("https://promis.world/api/projects/prj_abc123/icons?name=frost-shard"); const html = f.pkhpIcon({ name: "Frost Shard", icon: "*" }); expect(html).toMatch(/<img src="https:\/\/promis\.world\/api\/projects\/prj_abc123\/icons\?name=frost-shard"/); expect(html).toMatch(/onerror="this\.remove\(\)"/); expect(html).toMatch(/<span>\*<\/span>/);
    expect(f.pkhpIcon({ name: "x", icon: "*", iconUrl: "/i.png" })).toMatch(/src="\/i\.png"/); delete (globalThis as { __PROMIS_3D_BASE?: string }).__PROMIS_3D_BASE; expect(f.pkhpIcon({ name: "Frost", icon: "*" })).toBe("<span>*</span>");
    const d = fs.readFileSync("src/lib/creation/director.ts", "utf8"); expect(d).toMatch(/makeIcons\(project\.id, project\.ownerId, names, lock/); expect(d).toMatch(/Make the rest of this world's kit/);
  });
});
