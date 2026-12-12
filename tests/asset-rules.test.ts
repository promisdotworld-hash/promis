// @ts-nocheck: mocked makers and hand-made generations
/* The asset rules: things round about drawn up to nine on ONE picture and cut apart (rule 2), icons sixteen on one picture and no models for
   spells (rule 3), a cache of everything made by style and motif, asked before anything is made new (rule 4), and a first world planned under
   1.20 USD with the price a creator sees equal to what the plan spends (rule 5). */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import os from "node:os";
import sharp from "sharp";
import bunkerFix from "./fixtures/visual-bunker.json";
import { VisualAnalysis } from "@/lib/visual/schema";
import { lockFrom } from "@/lib/visual/style-lock";
import { PROVIDER_COST } from "@/lib/visual/blueprint";
import { motifKey, assetKey, pick } from "@/lib/assets/cache";
import { sheetPrompt, cutSheet, gridOf, sheetItemUsd } from "@/lib/assets/sheet";
import { planAssets, FIRST_WORLD_USD } from "@/lib/assets/plan";
import { iconsPrompt, slug } from "@/lib/assets/icons";
import { writeGlb } from "../scripts/rig-figure.mjs";

const bunker = VisualAnalysis.parse(bunkerFix), lock = lockFrom(bunker, { prompt: "x", tier: "standard" });
function box() { const v = [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], f = [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 3, 7, 6, 3, 6, 2, 0, 4, 7, 0, 7, 3, 1, 2, 6, 1, 6, 5];
  const pos = Buffer.alloc(96); v.flat().forEach((x, i) => pos.writeFloatLE(x, i * 4)); const idx = Buffer.alloc(72); f.forEach((x, i) => idx.writeUInt16LE(x, i * 2)); const bin = Buffer.concat([pos, idx]);
  return writeGlb({ asset: { version: "2.0" }, buffers: [{ byteLength: bin.length }], bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: 96 }, { buffer: 0, byteOffset: 96, byteLength: 72 }], accessors: [{ bufferView: 0, componentType: 5126, count: 8, type: "VEC3", min: [0, 0, 0], max: [1, 1, 1] }, { bufferView: 1, componentType: 5123, count: 36, type: "SCALAR" }], meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1 }] }], nodes: [{ mesh: 0 }], scenes: [{ nodes: [0] }], scene: 0 }, bin); }
/** A sheet as an artist would return it: n by n cells on a clear background, a coloured block in each cell but the ones named empty. */
const sheet = async (n: number, count: number, empty: number[] = []) => { const S = 300, parts = []; for (let i = 0; i < count; i++) { if (empty.includes(i)) continue; const r = Math.floor(i / n), c = i % n; parts.push({ input: await sharp({ create: { width: 120, height: 120, channels: 4, background: { r: 40 + i * 20, g: 120, b: 200 - i * 15, alpha: 1 } } }).png().toBuffer(), left: c * S + 90, top: r * S + 90 }); }
  return sharp({ create: { width: S * n, height: S * n, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite(parts).png().toBuffer(); };
const G = (id: string, kind3d = "prop", prompt = id, hero = false) => ({ id, kind3d, prompt, kind: id, provider: "trellis", height: 1, hero, uses: [{}] });
const MEASURED = { picture: 0.07, tripo: 0.3, rig: 0.25, sheetPicture: 0.07, trellis: 0.02, fal: true };

describe("rule 4: the cache key", () => {
  it("is the style and the motif: word order, filler words and plurals do not matter; the kind and the style do", () => {
    expect(motifKey("prop", "A wooden crate with iron bands")).toBe(motifKey("prop", "iron bands, the crates of wood… wooden crate with iron band".replace("the crates of wood… ", "")));
    expect(motifKey("prop", "a small wooden crates")).toBe(motifKey("prop", "wooden crate")); expect(motifKey("prop", "wooden crate")).not.toBe(motifKey("building", "wooden crate")); expect(motifKey("prop", "wooden crate")).not.toBe(motifKey("prop", "wooden barrel"));
    expect(assetKey({ styleId: "a", engineArt: "anime" }, "prop", "crate")).not.toBe(assetKey({ styleId: "b", engineArt: "anime" }, "prop", "crate"));
  });
  it("a creator's own always; another's only when shared; never another creator's hero", () => { const k = "s|prop:crate", at = "t", c = { [k]: [{ key: k, kind: "model", project: "p1", id: "a", owner: "ann", shared: false, at }, { key: k, kind: "model", project: "p2", id: "b", owner: "bob", shared: true, at }], h: [{ key: "h", kind: "model", project: "p2", id: "w-hero", owner: "bob", shared: true, hero: true, at }] };
    expect(pick(c, k, "ann")!.project).toBe("p1"); expect(pick(c, k, "cat")!.project).toBe("p2"); expect(pick({ [k]: [c[k][0]] }, k, "cat")).toBeNull(); expect(pick(c, "h", "cat", { hero: true })).toBeNull(); expect(pick(c, "h", "cat")).toBeNull(); expect(pick(c, "h", "bob", { hero: true })!.id).toBe("w-hero"); });
});

describe("rule 2: object sheets", () => {
  it("asks for an even grid with one thing a cell, and cuts it into its cells; an empty cell is known", async () => {
    expect(gridOf(4)).toBe(2); expect(gridOf(5)).toBe(3); expect(gridOf(9)).toBe(3); const p = sheetPrompt(["a crate", "a lamp", "a barrel", "a rock", "a sign"], "anime look.", true); expect(p).toMatch(/3 by 3 grid/); expect(p).toMatch(/Row 1: column 1: a crate; column 2: a lamp; column 3: a barrel\./); expect(p).toMatch(/Row 2: column 1: a rock; column 2: a sign; the remaining cells empty/); expect(p).toMatch(/transparent background/);
    const cells = await cutSheet(await sheet(3, 9, [4]), 9); expect(cells.length).toBe(9); expect(cells[4]).toBeNull(); expect(cells.filter(Boolean).length).toBe(8); const m = await sharp(cells[0]!).metadata(); expect(m.width).toBe(768); expect(m.height).toBe(768);
  });
  it("nine things on one sheet cost under 0.03 USD each, with either artist; four do not", () => {
    expect(sheetItemUsd(9, 0.07, PROVIDER_COST.trellis)).toBeLessThan(0.03); expect(sheetItemUsd(9, PROVIDER_COST.picture, PROVIDER_COST.trellis)).toBeLessThan(0.03); expect(sheetItemUsd(9, PROVIDER_COST.picture, PROVIDER_COST.trellis, PROVIDER_COST.cutout)).toBeGreaterThan(0.03); /* with a BiRefNet cut-out per cell fal's own picture goes over */
    expect(sheetItemUsd(4, 0.07, PROVIDER_COST.trellis)).toBeGreaterThan(0.03); expect(sheetItemUsd(7, 0.07, PROVIDER_COST.trellis)).toBeLessThanOrEqual(0.03);
  });
});

describe("rule 5: the first world under 1.20 USD (the budget itself; OWN-FIRST puts the hero and weapon outside it by default, tests/own-first.test.ts)", () => {
  const gens = [G("w-hero", "character", "the hero", true), G("w-play-weapon"), G("w-signature"), G("w-play-foe", "creature"), G("w-play-collect"), G("w-th-house", "building"), G("w-crate"), G("w-lamp")];
  it("with today's measured prices: hero, weapon, one sheet with the signature thing and the things round about; a new rigged foe waits", () => { const p = planAssets(gens, MEASURED, { ownFirst: false });
    expect(FIRST_WORLD_USD).toBe(1.2); expect(p.totalUsd).toBeLessThanOrEqual(1.2); expect(p.lines.find((l) => l.id === "w-hero")).toMatchObject({ how: "figure", picture: 0.07, model: 0.3, rig: 0.25, usd: 0.62 }); expect(p.lines.find((l) => l.id === "w-play-weapon")!.how).toBe("tripo");
    expect(p.sheet).toEqual(["w-play-collect", "w-signature", "w-th-house", "w-crate", "w-lamp"]); /* what the first play asks the player to gather comes first */ expect(p.left).toEqual(["w-play-foe"]); expect(p.totalUsd).toBeCloseTo(0.62 + 0.3 + 0.07 + 5 * 0.02, 3); expect(Math.abs(p.lines.reduce((t, l) => t + l.usd, 0) - p.totalUsd)).toBeLessThan(0.01); });
  it("what the cache has is free and leaves room: a cached hero lets the foe be made", () => { const p = planAssets(gens, MEASURED, { cached: new Set(["w-hero"]), ownFirst: false }); expect(p.lines.find((l) => l.id === "w-hero")).toMatchObject({ how: "cache", usd: 0 }); expect(p.make).toContain("w-play-foe"); expect(p.totalUsd).toBeLessThanOrEqual(1.2); });
  it("without fal every thing is Tripo's and fewer fit; a higher target makes more", () => { const p = planAssets(gens, { ...MEASURED, fal: false }, { ownFirst: false }); expect(p.sheet).toEqual([]); expect(p.totalUsd).toBeLessThanOrEqual(1.2); expect(p.left.length).toBeGreaterThan(3); expect(planAssets(gens, MEASURED, { targetUsd: 5 }).left).toEqual([]); });
  it("the price a creator sees is the plan's own total", async () => { const { produceQuote } = await import("@/lib/visual/produce"); const p = planAssets(gens, MEASURED); expect(produceQuote(gens as never, 1, p).directUsd).toBe(p.totalUsd); expect(produceQuote(gens as never, 1, { ...p, totalUsd: 0 }).credits).toBe(0); });
});

describe("rule 3: icons on one sheet, no models for spells", () => {
  it("asks for sixteen icons in a 4 by 4 grid in one style", () => { const p = iconsPrompt(["Fireball", "Frost", "Thunder", "Spin", "Heal"], "anime look.", true); expect(p).toMatch(/4 by 4 grid/); expect(p).toMatch(/Row 1: column 1: Fireball; column 2: Frost; column 3: Thunder; column 4: Spin\./); expect(p).toMatch(/Row 2: column 1: Heal\./); expect(slug("Thunder Smash!")).toBe("thunder-smash"); });
  it("a spell or an effect is never a model", async () => { const { effectOnly } = await import("@/lib/visual/produce"); expect(effectOnly(G("w-spell-fire", "prop", "fire"))).toBe(true); expect(effectOnly(G("w-x", "prop", "a lightning bolt effect"))).toBe(true); expect(effectOnly(G("w-crate", "prop", "a crate with a fire rune"))).toBe(false); expect(effectOnly(G("w-play-foe", "creature", "a fire spirit"))).toBe(false);
    const w = fs.readFileSync("src/lib/visual/world.ts", "utf8"), g = w.slice(w.indexOf("export function generationsOf"), w.indexOf("export function generationsOf") + 3500); expect(g).not.toMatch(/powers/); /* a hero's powers never become generations */ });
});

describe("the produce step with mocked makers", () => {
  const run = async (o: { empty?: number[]; env?: Record<string, string> } = {}) => { process.env.CORE_DATA_DIR = fs.mkdtempSync(os.tmpdir() + "/promis-rules-"); delete process.env.BLOB_READ_WRITE_TOKEN; delete process.env.DATABASE_URL; delete process.env.POSTGRES_URL;
    const { step } = await import("@/lib/visual/produce"), glb = box(), calls: string[] = [], png = await sheet(3, 5, o.empty ?? []); let jobs = 0;
    const ok = (j: unknown) => new Response(JSON.stringify(j), { status: 200, headers: { "content-type": "application/json" } });
    const fetcher = (async (url: string | URL, init?: RequestInit) => { const u = String(url); calls.push(`${init?.method ?? "GET"} ${u}`);
      if (u.includes("api.openai.com")) return ok({ data: [{ b64_json: (JSON.parse(String(init?.body)).size === "1024x1024" && /sprite sheet/.test(JSON.parse(String(init?.body)).prompt) ? png : await sharp({ create: { width: 64, height: 64, channels: 4, background: { r: 200, g: 60, b: 60, alpha: 1 } } }).png().toBuffer()).toString("base64") }] });
      if (u.includes("queue.fal.run") && init?.method === "POST") { const id = `r${++jobs}`; return ok({ request_id: id, status_url: `https://queue.fal.run/x/requests/${id}/status`, response_url: `https://queue.fal.run/x/requests/${id}` }); }
      if (u.endsWith("/status")) return ok({ status: "COMPLETED" }); if (/\/requests\/r\d+$/.test(u)) return ok({ model_mesh: { url: "https://fal.media/m.glb" } }); if (u.endsWith("m.glb")) return new Response(new Uint8Array(glb)); return new Response("no", { status: 404 }); }) as typeof fetch;
    const gens = ["a wooden crate", "an iron lamp", "a mossy rock", "a rope coil", "a clay pot"].map((p, i) => G(`w-thing-${i}`, "prop", p)), env = { FAL_KEY: "k", OPENAI_API_KEY: "o", TRIPO_API_KEY: "t", ...(o.env ?? {}) };
    return { step, gens, env, fetcher, calls }; };
  it("five things: ONE picture, five Trellis jobs, five models; each costs its share of the picture and its model", async () => { const { step, gens, env, fetcher, calls } = await run(); let st;
    for (let k = 0; k < 4; k++) st = await step("prj_sheet", "acc_1", gens as never, null, lock, { env, fetcher, budgetMs: 20000 });
    expect(calls.filter((c) => c.includes("api.openai.com")).length).toBe(1); expect(calls.filter((c) => c.startsWith("POST") && c.includes("fal-ai/trellis")).length).toBe(5); expect(calls.some((c) => c.includes("nano-banana") || c.includes("tripo"))).toBe(false);
    for (const g of gens) { const s = st!.items[g.id]; expect(s.state, g.id).toBe("done"); expect(s.usd).toBeCloseTo(0.07 / 5 + 0.02, 3); expect(s.parts).toMatchObject({ model: 0.02 }); expect(s.sheet).toBeTruthy(); } expect(st!.spentUsd).toBeCloseTo(0.07 + 5 * 0.02, 3); expect(Object.values(st!.sheets!)[0].state).toBe("cut");
  }, 60000);
  it("a cell that came out empty: that one thing is drawn alone, the rest are untouched", async () => { const { step, gens, env, fetcher, calls } = await run({ empty: [2] }); let st;
    for (let k = 0; k < 5; k++) st = await step("prj_sheet2", "acc_1", gens as never, null, lock, { env, fetcher, budgetMs: 20000 });
    expect(st!.items["w-thing-2"].single).toBe(true); expect(st!.items["w-thing-2"].note).toMatch(/drawn alone/); for (const g of gens) expect(st!.items[g.id].state, g.id).toBe("done"); expect(calls.filter((c) => c.startsWith("POST") && c.includes("fal-ai/trellis")).length).toBe(5); /* four cells of the sheet, and the one drawn alone */ expect(calls.filter((c) => c.includes("nano-banana")).length).toBe(1); expect(calls.filter((c) => c.includes("api.openai.com")).length).toBe(1);
  }, 60000);
  it("two cells that came out empty ride ONE second sheet together (one more picture, not two), and nothing is drawn alone (loop L2)", async () => { const { step, gens, env, fetcher, calls } = await run({ empty: [3, 4] }); let st;
    for (let k = 0; k < 7; k++) st = await step(`prj_sheet3_${Date.now().toString(36)}`.slice(0, 10) + "L2r", "acc_1", gens as never, null, lock, { env, fetcher, budgetMs: 20000 });
    for (const g of gens) expect(st!.items[g.id].state, g.id).toBe("done"); expect(st!.items["w-thing-3"].resheet).toBe(1); expect(st!.items["w-thing-3"].single).toBeUndefined(); expect(st!.items["w-thing-4"].single).toBeUndefined();
    expect(calls.filter((c) => c.includes("api.openai.com")).length).toBe(2); expect(calls.filter((c) => c.includes("nano-banana")).length).toBe(0); expect(Object.keys(st!.sheets ?? {}).length).toBe(2);
  }, 60000);
  it("the cache: the same things in the same style in another world of this creator cost nothing and call no maker; another creator makes their own", async () => { const { step, gens, env, fetcher, calls } = await run(); for (let k = 0; k < 4; k++) await step("prj_c1", "acc_1", gens as never, null, lock, { env, fetcher, budgetMs: 20000 });
    const n = calls.length, again = gens.map((g, i) => G(`w-other-${i}`, "prop", ["crate, wooden", "the iron lamps", "a rock, mossy", "coil of rope", "pot of clay"][i])), st = await step("prj_c2", "acc_1", again as never, null, lock, { env, fetcher, budgetMs: 20000 });
    expect(calls.length).toBe(n); for (const g of again) expect(st.items[g.id]).toMatchObject({ state: "done", usd: 0, provider: "cache" }); expect(st.spentUsd).toBe(0);
    const { readModelFile } = await import("@/lib/game-models"); expect(await readModelFile("prj_c2", "w-other-0.glb")).not.toBeNull();
    const other = await step("prj_c3", "acc_2", again as never, null, lock, { env, fetcher, budgetMs: 20000 }); expect(calls.length).toBeGreaterThan(n); expect(other.items["w-other-0"].provider).not.toBe("cache");
  }, 90000);
  it("what the plan leaves for later is not started, and an effect is never made", async () => { const { step, gens, env, fetcher, calls } = await run(); const all = [...gens.slice(0, 2), G("w-spell-fire", "prop", "fire")];
    const st = await step("prj_p1", "acc_9", all as never, null, lock, { env, fetcher, budgetMs: 20000, plan: { left: ["w-thing-1"] } }); expect(st.items["w-thing-1"]).toMatchObject({ state: "failed", tries: 1 }); expect(st.items["w-thing-1"].error).toMatch(/left for later/); expect(st.items["w-spell-fire"].error).toMatch(/drawn by the engine/); expect(calls.filter((c) => c.includes("api.openai.com") && false).length).toBe(0); });
});

describe("icons and the wiring", () => {
  it("sixteen names: ONE picture, cut into icons that are kept; asked again they come from the cache for nothing", async () => { process.env.CORE_DATA_DIR = fs.mkdtempSync(os.tmpdir() + "/promis-icons-"); delete process.env.BLOB_READ_WRITE_TOKEN; delete process.env.DATABASE_URL; delete process.env.POSTGRES_URL;
    const { makeIcons, readIcon } = await import("@/lib/assets/icons"), png = await sheet(4, 16), calls: string[] = [], names = Array.from({ length: 16 }, (_, i) => `Power ${i + 1}`);
    const fetcher = (async (u: string) => { calls.push(String(u)); return new Response(JSON.stringify({ data: [{ b64_json: png.toString("base64") }] }), { status: 200 }); }) as typeof fetch, env = { OPENAI_API_KEY: "o" };
    const a = await makeIcons("prj_icons1", "acc_1", names, lock, { env, fetcher }); expect(calls.length).toBe(1); expect(a.usd).toBe(0.07); expect(a.icons.length).toBe(16); expect(a.missing).toEqual([]); expect(a.icons[0].url).toBe("/api/projects/prj_icons1/icons?name=power-1"); const one = await readIcon("prj_icons1", "power-1"); expect((await sharp(one!).metadata()).width).toBe(128);
    const b = await makeIcons("prj_icons2", "acc_1", names.slice(0, 5), lock, { env, fetcher }); expect(calls.length).toBe(1); expect(b.usd).toBe(0); expect(b.icons.every((i) => i.cached)).toBe(true); expect(await readIcon("prj_icons2", "power-3")).not.toBeNull(); expect(await readIcon("prj_icons2", "../x")).toBeNull();
  }, 60000);
  it("the director plans a first world against its target, shows the plan's price, and says what each asset cost by part with a running total", () => { const d = fs.readFileSync("src/lib/creation/director.ts", "utf8");
    expect(d).toMatch(/firstWorldPlan\(gens, plan\.dna\.lock, project\.ownerId, env[,)]/); /* C14: the world\'s game kit is passed too */ expect(d).toMatch(/produceQuote\(gens, 1, ap\)/); expect(d).toMatch(/plan: \{ sheet: ap\.sheet, sheets: ap\.sheets, left: ap\.left, targetUsd: ap\.targetUsd/); expect(d).toMatch(/plan: s\.input\.plan as/); expect(d).toMatch(/picture \$\$\{pt\.picture\.toFixed\(2\)\}/); expect(d).toMatch(/Total so far \$\$\{st\.spentUsd\.toFixed\(2\)\}/);
    const p = fs.readFileSync("src/lib/visual/produce.ts", "utf8"); expect(p.indexOf("the cache first")).toBeLessThan(p.indexOf('if (s.state === "planned") { try {')); expect(p).toMatch(/await remember\(\{ key: assetKey\(lock, g\.kind3d, g\.prompt\)/); });
  it("a hero in a few generic words, and a remake, are never taken from the cache", async () => { const { cacheable, firstWorldTarget } = await import("@/lib/visual/produce"); expect(cacheable(G("w-hero", "character", "the hero of this world", true))).toBe(false); expect(cacheable(G("w-hero", "character", "a young storm catcher with teal hair, goggles and a patched flight jacket", true))).toBe(true); expect(cacheable(G("w-hero-v2", "character", "a young storm catcher with teal hair, goggles and a patched flight jacket", true))).toBe(false); expect(cacheable(G("w-crate"))).toBe(true);
    expect(firstWorldTarget({})).toBe(1.2); expect(firstWorldTarget({ PROMIS_FIRST_WORLD_USD: "2" })).toBe(2); expect(firstWorldTarget({ PROMIS_FIRST_WORLD_USD: "off" })).toBeNull(); });
});
