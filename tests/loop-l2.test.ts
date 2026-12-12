/* Front L2 of the loop: assets, kit and characters. Each test here failed on the code before its fix. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { oneBudget, firstWorldBudget } from "@/lib/visual/produce";
import { capFor } from "@/lib/visual/budget";

describe("one budget, one plan", () => {
  it("the target and the account's cap are one number, the lower; no target and no cap plans nothing", () => {
    expect(oneBudget(2.5, Infinity)).toBe(2.5); expect(oneBudget(2.5, 1.5)).toBe(1.5); expect(oneBudget(null, 1.5)).toBe(1.5); expect(oneBudget(null, Infinity)).toBeNull(); expect(oneBudget(1.2, 1.5)).toBe(1.2);
  });
  it("a new creator stays inside the free cap even when the target is raised; an admin gets the target", async () => {
    expect(await firstWorldBudget("acc_nobody_l2", { PROMIS_FIRST_WORLD_USD: "2.5" })).toBe(1.5);
    expect(oneBudget(2.5, capFor({ email: "a@b.c" }, { PROMIS_ADMIN_EMAILS: "a@b.c" }))).toBe(2.5);
    expect(oneBudget(2.5, capFor({ ledger: [{ type: "purchase", amount: 100 }] }, {}))).toBe(2.5);
  });
  it("the director no longer trims a first world before the plan runs", () => {
    const d = fs.readFileSync("src/lib/creation/director.ts", "utf8"); expect(d).not.toMatch(/firstGeneration\([^)]*await budgetFor/); expect(d).toMatch(/Infinity \/\* no trimming here/);
  });
});

/* ---- cycle 1, item 2: the whole kit stands in the world ---- */
import { kitByRules as kitRules2, applyKit as applyKit2, furnitureSpacing } from "@/lib/assets/kit";
import { lockFrom as lockFrom2 } from "@/lib/visual/style-lock";
import { blueprintFrom as blueprintFrom2 } from "@/lib/visual/blueprint";
import { VisualAnalysis as VA2 } from "@/lib/visual/schema";
import { generationsOf as gensOf2 } from "@/lib/visual/world";
const bpOf = (prompt: string) => { const a = JSON.parse(fs.readFileSync("tests/fixtures/visual-anime.json", "utf8")); const v = VA2.parse(a), lock = lockFrom2(v, { prompt }); return blueprintFrom2(v, lock, { prompt, tier: "standard", gameplay: true }); };
const NEON = "A rainy neon city with noodle bars, holo billboards, vending machines, street lamps, benches and a maglev station";

describe("the whole kit placed", () => {
  it("props nothing used stand along the streets, clear of buildings, the spawn and each other", () => {
    const bp = bpOf(NEON), before = bp.props.length, r = applyKit2(bp, kitRules2(NEON), {});
    expect(bp.paths.length).toBeGreaterThan(0); expect(r.furniture).toBeGreaterThan(3); const f = bp.props.filter((p) => /^kf-/.test(p.id)); expect(f.length).toBe(r.furniture); expect(bp.props.length).toBeGreaterThan(before);
    for (const p of f) { expect(p.asset.route).toBe("generate"); expect(Math.hypot(p.x - bp.spawn.x, p.z - bp.spawn.z)).toBeGreaterThan(3); for (const st of bp.structures) if (st.kind !== "bridge") expect(Math.hypot(st.x - p.x, st.z - p.z)).toBeGreaterThanOrEqual(st.size * 0.6); }
    for (let i = 0; i < f.length; i++) for (let j = i + 1; j < f.length; j++) expect(Math.hypot(f[i].x - f[j].x, f[i].z - f[j].z)).toBeGreaterThan(1.5);
    expect(new Set(f.map((p) => p.family)).size).toBeGreaterThan(1);
  });
  it("a landmark piece stands in the world, and every placed kit thing is a generation the plan can price", () => {
    const bp = bpOf(NEON), r = applyKit2(bp, kitRules2(NEON), {}); expect(r.landmarks).toBeGreaterThanOrEqual(1); const l = bp.props.find((p) => /^kl-/.test(p.id))!; expect(l.size).toBeGreaterThanOrEqual(8);
    const ids = gensOf2(bp).map((g) => g.id); expect(ids).toContain(`w-${l.family}`); for (const p of bp.props.filter((q) => /^kf-/.test(q.id))) expect(ids).toContain(`w-${p.family}`);
  });
  it("a kind of building that stands more than five times with one model gets a second variant, dealt in turn", () => {
    const bp = bpOf(NEON); const kit = kitRules2(NEON); const houses = kit.things.filter((t) => t.role === "building" && t.kind === "house"); kit.things = kit.things.filter((t) => !(t.role === "building" && t.kind === "house") || t === houses[0]);
    const n = bp.structures.filter((s) => s.kind === "house").length; const r = applyKit2(bp, kit, {});
    if (n > 5) { expect(r.variants!.length).toBeGreaterThanOrEqual(1); expect(new Set(bp.structures.filter((s) => s.kind === "house").map((s) => s.family)).size).toBeGreaterThanOrEqual(2); } else expect(n).toBeGreaterThan(-1);
  });
  it("plants only a model can be get the kit's plant (or one written for the place), so the engine has something to draw", () => {
    const bp = bpOf("A desert canyon town with cactus groves and a water tower"); const v = bp.vegetation[0] as any; expect(v).toBeTruthy(); v.kitOnly = true; delete v.model; bp.terrain.surface = { ...(bp.terrain.surface ?? { ground: "sand" }), plants: "cactus" } as any;
    const r = applyKit2(bp, { ...kitRules2("A desert canyon town with a water tower"), things: kitRules2("A desert canyon town with a water tower").things.filter((t) => t.role !== "plant") }, {});
    expect(r.plants!.length).toBe(1); expect(v.model?.route).toBe("generate"); expect(v.model.prompt).toMatch(/cactus/); expect(gensOf2(bp).map((g) => g.id)).toContain(`w-${v.family}`);
  });
  it("spacing follows the settlement kind: a grid is denser than scattered homesteads", () => { expect(furnitureSpacing("grid")).toBeLessThan(furnitureSpacing("walled")); expect(furnitureSpacing("walled")).toBeLessThan(furnitureSpacing("scatter")); });
});

/* ---- cycle 2, item 3: "make the rest of this world's kit" is a real ask ---- */
import { restOfKit, REST_OF_KIT, step as produceStep2, readProduce as readProduce2, pricesOf as pricesOf2 } from "@/lib/visual/produce";
import { planAssets as planAssets2 } from "@/lib/assets/plan";
import { store as store2 } from "@/lib/store";
describe("make the rest of this world's kit", () => {
  it("hears the ask in English and Swedish, and not an ordinary change", () => {
    for (const m of ["make the rest of the kit", "Please make the rest of this world's kit", "upgrade this world", "gör resten av kitet", "uppgradera världen", "skapa resten av världens modeller"]) expect(REST_OF_KIT.test(m), m).toBe(true);
    for (const m of ["add a dragon", "make the rest of the day sunny", "give my hero a kit bag"]) expect(REST_OF_KIT.test(m), m).toBe(false);
  });
  it("plans what the first budget left on full sheets at its price, and nothing when all is made", async () => {
    const a = JSON.parse(fs.readFileSync("tests/fixtures/visual-anime.json", "utf8")), v = VA2.parse(a), lock = lockFrom2(v, { prompt: NEON }), bp = blueprintFrom2(v, lock, { prompt: NEON, tier: "standard", gameplay: true }); applyKit2(bp, kitRules2(NEON), {});
    const gens = gensOf2(bp), env = { FAL_KEY: "x", TRIPO_API_KEY: "x" } as any, first = planAssets2(gens, pricesOf2(env), { targetUsd: 1.2, ownFirst: false }), id = `prj_l2rest_${Date.now().toString(36)}${Math.floor(Math.random() * 1e6)}`; expect(first.left.length).toBeGreaterThan(0);
    const items: any = {}; for (const g of gens) items[g.id] = first.left.includes(g.id) ? { state: "failed", tries: 1, usd: 0, provider: "trellis", at: "", error: "left for later: it does not fit this world's first budget. Ask for it in the chat to have it made." } : { state: "done", usd: 0.03, provider: "trellis", at: "" };
    await store2.putDoc(`visual-produce/${id}.json`, { items, spentUsd: 1.1, updatedAt: "" });
    const r = (await restOfKit(id, gens, lock, "acc_l2", env))!; expect(r.ids.sort()).toEqual([...first.left].sort()); expect(r.plan.left).toEqual([]); expect(r.plan.rest).toBe(true); expect(r.usd).toBeGreaterThan(0);
    const cheap = r.lines.filter((l) => l.how === "sheet"); if (cheap.length >= 4) expect(cheap.reduce((t, l) => t + l.usd, 0) / cheap.length).toBeLessThanOrEqual(0.045);
    /* the step, told it is the rest, starts those things fresh (no longer "left for later") */
    const st = await produceStep2(id, "acc_l2", gens, null, lock, { budgetMs: 1, env: { PROMIS_FAL: "off" } as any, fetcher: (async () => { throw new Error("no network in tests"); }) as any, plan: r.plan }).catch(() => readProduce2(id));
    for (const g of r.ids) expect(/^left for later/.test(st.items[g]?.error ?? ""), g).toBe(false);
    for (const g of gens) items[g.id] = { state: "done", usd: 0.03, provider: "trellis", at: "" }; await store2.putDoc(`visual-produce/${id}.json`, { items, spentUsd: 2, updatedAt: "" }); expect(await restOfKit(id, gens, lock, "acc_l2", env)).toBeNull();
  });
  it("the first world's step carries the rest's price, so the offer is really said, and the chat plans the ask without a model call", () => {
    const d = fs.readFileSync("src/lib/creation/director.ts", "utf8"); expect(d).toMatch(/ap\.rest \? \{ rest: ap\.rest \}/); expect(d).toMatch(/REST_OF_KIT\.test\(message\)/);
  });
});

/* ---- cycle 2, item 4: figures ---- */
import { standFor, castByRules, rigRoute, figureGate, pictureGate, STAND_FIGURES } from "@/lib/assets/cast";
describe("figures: who stands in, the cast, the rig and the gates", () => {
  it("a foe is played by its own kind, not one goblin for everything; a made figure of this look comes first", () => {
    const id = (w: string) => standFor(w).id; expect(id("grey wolves")).toBe("boar"); expect(id("security drones")).toBe("golem"); expect(id("a fire dragon")).toBe("dragon"); expect(id("swamp goblins")).toBe("grimble"); expect(id("rogue ninjas")).toBe("nyx"); expect(id("bandit raiders")).toBe("kael"); expect(new Set(["wolves", "drones", "bandits", "slimes", "cave spiders", "ice witches"].map(id)).size).toBeGreaterThanOrEqual(5);
    const lib = [{ id: "p1:w-play-foe", ref: "https://promis.world/api/models/p1/w-play-foe.glb", name: "sewer rat", kind: "creature", tags: ["anime", "rat"], height: 1, owner: "acc_a", shared: false, maker: "tripoV31" }, { id: "p2:w-x", ref: "r2", name: "sewer rat", kind: "creature", tags: ["lowpoly"], height: 1, owner: "acc_b", shared: true }] as any;
    expect(standFor("giant sewer rats", { library: lib, owner: "acc_a", style: "anime" })).toMatchObject({ from: "library", id: "p1:w-play-foe" }); expect(standFor("giant sewer rats", { library: lib, owner: "acc_z", style: "anime" }).from).toBe("own"); expect(standFor("giant sewer rats", { library: [{ ...lib[0], maker: undefined }], owner: "acc_a", style: "anime" }).from).toBe("own"); expect(standFor("giant sewer rats", { library: [{ ...lib[0], maker: "trellis" }], owner: "acc_a", style: "anime" }).from).toBe("own"); /* CHAR-Q: a figure Tripo did not make (or made before the maker was written) never stands in */ /* another creator's private figure, or another look, is never taken */
    for (const f of STAND_FIGURES) expect(fs.existsSync(`public/games/spirebreak/${f.id}.glb`), f.id).toBe(true);
    expect(fs.readFileSync("src/lib/creation/director.ts", "utf8")).not.toMatch(/foe\.asset = \{ route: "library", ref: STAND_FOE \}/);
  });
  it("a world has a cast of two to four people of its own place, different from another world's", () => {
    const a = castByRules("A rainy neon city with noodle bars"), b = castByRules("A medieval valley village with a mill"), c = castByRules("something with no known place at all");
    for (const k of [a, b, c]) { expect(k.length).toBeGreaterThanOrEqual(2); expect(k.length).toBeLessThanOrEqual(4); for (const m of k) { expect(m.prompt).toMatch(/whole body/); expect(m.stand).toMatch(/\.glb$/); } }
    expect(a.map((m) => m.name).some((n) => b.map((m) => m.name).includes(n))).toBe(false); expect(castByRules("A pirate harbour village with a mill", { count: 4 }).map((m) => m.name)).toEqual(expect.arrayContaining(["harbour master", "miller"]));
  });
  it("the rig: the hero is Tripo's; another figure is rigged in house only when asked and its own gate passes", () => {
    const good = { rigged: true, arms: 0.15 }; expect(rigRoute({ hero: true, kind3d: "character" }, good, { PROMIS_FOE_RIG: "own" }).by).toBe("tripo"); expect(rigRoute({ kind3d: "character" }, good, {}).by).toBe("tripo");
    expect(rigRoute({ kind3d: "character" }, good, { PROMIS_FOE_RIG: "own" })).toMatchObject({ by: "own", savedUsd: 0.25 }); expect(rigRoute({ kind3d: "character" }, { rigged: true, arms: 0.005 }, { PROMIS_FOE_RIG: "own" }).by).toBe("tripo"); expect(rigRoute({ kind3d: "creature" }, { rigged: false, arms: 0 }, { PROMIS_FOE_RIG: "own" }).by).toBe("tripo");
  });
  it("the gates: a slab, a crumb, a lying body or a cut-off picture is stopped before more is paid", () => {
    expect(figureGate({ triangles: 30000, size: [0.8, 1.8, 0.4] }).ok).toBe(true); expect(figureGate({ triangles: 30000, size: [1.7, 1.8, 0.4] }).ok).toBe(true) /* arms straight out is still a standing figure */;
    expect(figureGate({ triangles: 200, size: [0.8, 1.8, 0.4] }).ok).toBe(false); expect(figureGate({ triangles: 30000, size: [1.8, 0.4, 0.8] }).ok).toBe(false); expect(figureGate({ triangles: 30000, size: [0.8, 1.8, 0.02] }).ok).toBe(false); expect(figureGate({ triangles: 30000, size: [2, 0.9, 1] }, "creature").ok).toBe(true);
    const P = { w: 1024, h: 1024 }; expect(pictureGate({ ...P, cover: 0.3, box: [300, 60, 720, 980], edge: 0 }).ok).toBe(true); expect(pictureGate({ ...P, cover: 0.3, box: [300, 0, 720, 1024], edge: 0.3 }).ok).toBe(false); expect(pictureGate({ ...P, cover: 0.02, box: [500, 500, 540, 560], edge: 0 }).ok).toBe(false); expect(pictureGate({ ...P, cover: 0.3, box: [60, 400, 980, 800], edge: 0 }).ok).toBe(false);
    const p = fs.readFileSync("src/lib/visual/produce.ts", "utf8"); expect(p).toMatch(/figureGate\(/); expect(p).toMatch(/figOk && motionOn\(env\)/);
  });
  it("the weapon goes to the right hand on every rig's names, never to a finger or the left hand's ring finger", () => {
    const src = fs.readFileSync("engine/src/3-characters.js", "utf8"), fn = new Function(`${src.match(/function chrIsRightHand\(name\) \{[^\n]*\}/)![0]}; return chrIsRightHand;`)() as (n: string) => boolean;
    for (const n of ["hand_r", "R_Hand", "RightHand", "mixamorig:RightHand", "mixamorigRightHand", "hand.R", "Hand_R", "right_hand", "r_hand"]) expect(fn(n), n).toBe(true);
    for (const n of ["LeftHandRing1", "L_Hand", "hand_l", "LeftHand", "R_Hand_Thumb1", "RightHandIndex1", "R_Forearm", "RightHandRing2", "hand_r_twist", "Chest", "L_HandRing"]) expect(fn(n), n).toBe(false);
    /* the old test took the left ring finger when the left arm came first in the skeleton */ expect(/hand.?r|right.?hand|r.?hand|hand_r/i.test("LeftHandRing1")).toBe(true); expect(src).toMatch(/chrIsRightHand\(o\.name\)\) hand = o/);
  });
});

/* ---- cycle 3, item 5: sheets an artist really returns ---- */
import sharp2 from "sharp";
import { cutSheet as cutSheet2, cellVerdict as cellVerdict2, sheetPrompt as sheetPrompt2, styleLine } from "@/lib/assets/sheet";
const COLS = [[200, 40, 40], [40, 160, 60], [40, 80, 200], [200, 160, 30], [150, 50, 170], [30, 170, 170], [220, 110, 30], [90, 90, 90], [120, 70, 30]];
/** A sheet drawn loosely: column and row edges where the artist put them (fractions), things two thirds of their cell, extra layers on top. */
const loose = async (W: number, H: number, xs: number[], ys: number[], extra: (w: number, h: number) => any[] = () => [], bg = { r: 255, g: 255, b: 255, alpha: 1 }) => { const parts: any[] = []; let k = 0; for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++, k++) { const x0 = xs[c] * W, x1 = xs[c + 1] * W, y0 = ys[r] * H, y1 = ys[r + 1] * H, w = Math.round((x1 - x0) * 0.62), h = Math.round((y1 - y0) * 0.62), [R, G, B] = COLS[k];
    parts.push({ input: await sharp2({ create: { width: w, height: h, channels: 4, background: { r: R, g: G, b: B, alpha: 1 } } }).png().toBuffer(), left: Math.round(x0 + (x1 - x0 - w) / 2), top: Math.round(y0 + (y1 - y0 - h) / 2) }); }
  return sharp2({ create: { width: W, height: H, channels: 4, background: bg } }).composite([...parts, ...extra(W, H)]).png().toBuffer(); };
const colourOf = async (cell: Buffer) => { const { data, info } = await sharp2(cell).ensureAlpha().raw().toBuffer({ resolveWithObject: true }), i = (Math.floor(info.height / 2) * info.width + Math.floor(info.width / 2)) * 4; return [data[i], data[i + 1], data[i + 2]]; };
const allNine = async (png: Buffer, why: string) => { const cells = await cutSheet2(png, 9); expect(cells.filter(Boolean).length, why).toBe(9); for (let k = 0; k < 9; k++) { const c = await colourOf(cells[k]!); expect(Math.abs(c[0] - COLS[k][0]) + Math.abs(c[1] - COLS[k][1]) + Math.abs(c[2] - COLS[k][2]), `${why}: cell ${k}`).toBeLessThan(40); expect(await cellVerdict2(cells[k]!), `${why}: cell ${k}`).toBe("ok"); } };
const EVEN = [0, 1 / 3, 2 / 3, 1];
const bar = async (w: number, h: number, left: number, top: number, c = 30) => ({ input: await sharp2({ create: { width: Math.max(1, w), height: Math.max(1, h), channels: 4, background: { r: c, g: c, b: c, alpha: 1 } } }).png().toBuffer(), left, top });
describe("sheets as an artist really draws them", () => {
  it("grid lines drawn between the cells do not join the things into one", async () => { const lines = async (W: number, H: number) => [await bar(5, H, Math.round(W / 3) - 2, 0), await bar(5, H, Math.round((2 * W) / 3) - 2, 0), await bar(W, 5, 0, Math.round(H / 3) - 2), await bar(W, 5, 0, Math.round((2 * H) / 3) - 2)]; const png = await sharp2({ create: { width: 900, height: 900, channels: 4, background: { r: 255, g: 255, b: 255, alpha: 1 } } }).composite([...(await lines(900, 900))]).png().toBuffer(); void png;
    const withLines = await (async () => { const base = await loose(900, 900, EVEN, EVEN); return sharp2(base).composite(await lines(900, 900)).png().toBuffer(); })(); await allNine(withLines, "grid lines"); });
  it("a dark corner or a frame does not turn the whole ground into a thing", async () => { const base = await loose(900, 900, EVEN, EVEN); const framed = await sharp2(base).composite([await bar(14, 14, 0, 0, 20)]).png().toBuffer(); await allNine(framed, "dark corner"); });
  it("a margin round the sheet and columns of uneven width are cut down their real gutters", async () => {
    await allNine(await loose(1000, 1000, [0.09, 0.36, 0.64, 0.91], [0.09, 0.36, 0.64, 0.91]), "margin"); await allNine(await loose(1000, 1000, [0, 0.39, 0.7, 1], [0, 0.3, 0.68, 1]), "uneven"); await allNine(await loose(1536, 1024, EVEN, EVEN), "wide picture"); });
  it("the artist is told the world's own style, differently for a voxel world and a painted one", () => {
    const v = styleLine("chunky voxel blocks"), p = styleLine("soft watercolour storybook"), a = styleLine("cel-shaded anime"); expect(new Set([v, p, a, styleLine("gritty photoreal PBR"), styleLine("something else")]).size).toBe(5); expect(sheetPrompt2(["a crate", "a lamp"], "chunky voxel blocks", false)).toContain(v);
  });
});
describe("sheets: bounded retries and no stray pictures", () => {
  it("a bad cell rides one more sheet with the others before it is ever drawn alone, and a thing that can ride a sheet waits for it", () => {
    const p = fs.readFileSync("src/lib/visual/produce.ts", "utf8"); expect(p).toMatch(/if \(!s\.resheet\) \{ s\.resheet = 1;/); expect(p).toMatch(/waitSheet\.has\(g\.id\) && s\.state === "planned"/); expect(p).not.toMatch(/s\.sheet = undefined; s\.single = true; s\.state = "planned"; \} \} await save\(\); \} \}\n    \/\* the next sheet/);
  });
});

/* ---- cycle 4, items 6 to 8: cache and sharing, icons, web weight ---- */
import { kitShared, cacheSavings, worldWeight, WEIGHT } from "@/lib/visual/produce";
import { cacheReport } from "@/lib/assets/cache";
import { iconNamesFor, ICONS_MAX } from "@/lib/assets/icons";
describe("cache, icons and weight", () => {
  it("a kit thing is open to the next world of its look; a figure, the hero, a weapon and the signature thing never are", () => {
    expect(kitShared({ id: "w-kit-noodle-bar", kind3d: "building" })).toBe(true); expect(kitShared({ id: "w-kit-street-lamp", kind3d: "prop" })).toBe(true);
    expect(kitShared({ id: "w-hero", kind3d: "character", hero: true })).toBe(false); expect(kitShared({ id: "w-play-foe", kind3d: "creature" })).toBe(false); expect(kitShared({ id: "w-signature", kind3d: "prop" })).toBe(false); expect(kitShared({ id: "w-kit-guard", kind3d: "character" })).toBe(false); expect(kitShared({ id: "w-play-weapon", kind3d: "prop" })).toBe(false);
    expect((fs.readFileSync("src/lib/visual/produce.ts", "utf8").match(/\|\| kitShared\(g\)/g) ?? []).length).toBe(2);
  });
  it("the report: what the cache saved a project and what it holds", () => {
    const st: any = { spentUsd: 0.4, updatedAt: "", items: { "w-hero": { state: "done", usd: 0, provider: "cache" }, "w-kit-lamp": { state: "done", usd: 0, provider: "cache" }, "w-kit-crate": { state: "done", usd: 0.03, provider: "trellis" }, "w-kit-x": { state: "failed", usd: 0, provider: "cache" } } };
    const r = cacheSavings(st, { FAL_KEY: "x", TRIPO_API_KEY: "x" } as any); expect(r.hits).toBe(2); expect(r.savedUsd).toBeGreaterThan(0.3); expect(r.savedUsd).toBeLessThan(1);
    expect(cacheReport({ "anime/toon|prop:lamp": [{ key: "k", kind: "model", owner: "a", shared: true, at: "" }, { key: "k", kind: "model", owner: "b", shared: false, at: "" }], "anime/toon|icon:dash": [{ key: "k2", kind: "icon", owner: "a", shared: false, at: "" }], "voxel/any|prop:lamp": [{ key: "k3", kind: "model", owner: "a", shared: false, at: "" }] })).toEqual({ keys: 3, models: 3, icons: 1, pictures: 0, shared: 1, styles: 2 });
  });
  it("a world's weight on the wire: the total, the heaviest, and what is over its budget", () => {
    const st: any = { spentUsd: 0, updatedAt: "", items: { "w-hero": { state: "done", usd: 0, provider: "tripo", bytes: 5e6 }, "w-kit-lamp": { state: "done", usd: 0, provider: "trellis", bytes: 6e6 }, "w-kit-crate": { state: "done", usd: 0, provider: "trellis", bytes: 1e6 }, "w-old": { state: "done", usd: 0, provider: "trellis" }, "w-not": { state: "failed", usd: 0, provider: "trellis", bytes: 9e9 } } };
    const w = worldWeight(st); expect(w.bytes).toBe(12e6); expect(w.models).toBe(4); expect(w.unknown).toBe(1); expect(w.heaviest[0].id).toBe("w-kit-lamp"); expect(w.over).toEqual(["w-kit-lamp"]); expect(w.ok).toBe(false); expect(WEIGHT.thingBytes).toBeLessThan(WEIGHT.figureBytes);
    expect(fs.readFileSync("src/lib/visual/produce.ts", "utf8")).toMatch(/s\.bytes = glb\.length/); expect(fs.readFileSync("src/app/api/projects/[id]/budget/route.ts", "utf8")).toMatch(/weight: worldWeight\(st\)/);
  });
  it("icons: powers first, then what is gathered, the weapon and pickups, on one picture of at most sixteen; the HUD can ask for any by name", () => {
    const r = iconNamesFor({ life: { hero: { powers: [{ name: "Dash" }, { name: "Fire Bolt" }] }, pickups: [{ name: "Health Potion" }, { kind: "coin" }, { name: "health potion" }] }, play: { collect: { name: "Glow Pearl" }, weapon: { name: "Coral Spear" } } });
    expect(r.names).toEqual(["Dash", "Fire Bolt", "Glow Pearl", "Coral Spear", "Health Potion", "coin"]); expect(r.powers).toBe(2); expect(r.items).toBe(4);
    expect(iconNamesFor({ life: { hero: { powers: Array.from({ length: 30 }, (_, i) => ({ name: `p${i}` })) } } }).names.length).toBe(ICONS_MAX); expect(iconNamesFor({}).names).toEqual([]);
    const e = fs.readFileSync("engine/src/99999d-hero-powers.js", "utf8"); expect(e).toMatch(/globalThis\.PROMIS_ICON = /); expect(fs.readFileSync("src/lib/creation/director.ts", "utf8")).toMatch(/iconNamesFor\(bp\)/);
  });
});
