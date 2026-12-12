/* Every figure Promis makes (hero, villager, foe) is drawn first and made from the picture, as Shattermoon's and Kaizen's were: a real face and
   legs, then Tripo's rig. Words alone gave Tripo a blank mannequin head. Nothing here calls a provider: fetch is a stand-in. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { lockFrom } from "@/lib/visual/style-lock";
import { blueprintFrom } from "@/lib/visual/blueprint";
import { VisualAnalysis } from "@/lib/visual/schema";
import { generationsOf } from "@/lib/visual/world";
import { startFigure, pollModel, figurePicturePrompt, isFigure, TRIPO_PICTURE_USD } from "@/lib/creation/fal3d";
import { makeUsd, TRIPO_USD, produceQuote } from "@/lib/visual/produce";
import { firstGenUsd, figureUsd } from "@/lib/visual/library";
import { applyOps, opsByRules } from "@/lib/creation/world-agent";
import { capModels } from "@/lib/creation/agent-plan";
import { MOTION_USD } from "@/lib/creation/tripo-motion";

const env = { TRIPO_API_KEY: "k" };
type Call = { url: string; method: string; body?: unknown };
/* a stand-in for Tripo: tasks by path, a picture to download, a model url */
const tripo = (o: { pictureFails?: boolean; postFails?: boolean } = {}) => { const calls: Call[] = []; let n = 0;
  const f = (async (url: string, init?: { method?: string; body?: unknown }) => { const u = String(url), method = init?.method ?? "GET"; let body: unknown = init?.body; try { body = typeof body === "string" ? JSON.parse(body) : body; } catch { /* form */ } calls.push({ url: u, method, body });
    const json = (x: unknown) => new Response(JSON.stringify(x));
    if (u.endsWith("/generation/text-to-image")) return o.postFails ? json({ code: 1, message: "nope" }) : json({ code: 0, data: { task_id: "img1" } });
    if (u.endsWith("/generation/text-to-model")) return json({ code: 0, data: { task_id: `words${++n}` } });
    if (u.endsWith("/generation/image-to-model")) return json({ code: 0, data: { task_id: "fromimg" } });
    if (u.endsWith("/files")) return json({ code: 0, data: { file_token: "ft" } });
    if (u.endsWith("/tasks/img1")) return json({ data: o.pictureFails ? { status: "failed" } : { status: "success", output: { generated_image_url: "https://img.example/hero.png" } } });
    if (u.endsWith("/tasks/fromimg")) return json({ data: { status: "success", output: { pbr_model: "https://m.example/hero.glb" } } });
    if (u === "https://img.example/hero.png") return new Response(new Uint8Array([137, 80, 78, 71]));
    return new Response("{}", { status: 404 }); }) as unknown as typeof fetch;
  return { f, calls }; };

describe("a figure is drawn first, then made from its picture", () => {
  it("words -> picture (A-pose figure, seedream) -> upload -> image to model -> model", async () => {
    const { f, calls } = tripo(), s = await startFigure({ provider: "tripoV31", hero: true }, figurePicturePrompt("a young pirate deckhand in a red coat", "stylised, painterly"), "fallback words", env, f);
    expect(s.picture).toBe(true); expect(s.job.startsWith("tripoimg|img1|tripoV31|")).toBe(true);
    const pic = calls.find((c) => c.url.endsWith("/text-to-image"))!.body as { prompt: string; model: string; template: string; output_format: string };
    expect(pic.model).toBe("seedream_v5"); expect(pic.template).toBe("figure"); expect(pic.prompt).toMatch(/A-pose/); expect(pic.prompt).toMatch(/never a T-pose/); expect(pic.output_format).toBe("png"); expect(pic.prompt).toMatch(/real face with eyes/); expect(pic.prompt).toMatch(/full body from head to feet, seen straight from the front/);
    const p1 = await pollModel(s.job, env, f); expect(p1.done).toBe(false); if (p1.done) return; expect(p1.job).toBe("tripo|fromimg"); expect(p1.picture).toBe("https://img.example/hero.png"); expect(p1.usd).toBe(TRIPO_PICTURE_USD);
    expect(calls.some((c) => c.url.endsWith("/files") && c.method === "POST")).toBe(true); expect((calls.find((c) => c.url.endsWith("/image-to-model"))!.body as { input: string }).input).toBe("ft");
    const p2 = await pollModel(p1.job!, env, f); expect(p2).toEqual({ done: true, url: "https://m.example/hero.glb" });
    expect(calls.some((c) => c.url.endsWith("/text-to-model"))).toBe(false);
  });
  it("a picture that fails fails the figure: never a model from words", async () => {
    const { f, calls } = tripo({ pictureFails: true }), s = await startFigure({ provider: "tripoV31" }, "pic", "a single game hero, fallback", env, f); await expect(pollModel(s.job, env, f)).rejects.toThrow(/could not be made/); expect(calls.some((c) => c.url.endsWith("/text-to-model"))).toBe(false);
  });
  it("a picture that cannot even be asked for fails the start: never words", async () => { const { f, calls } = tripo({ postFails: true }); await expect(startFigure({ provider: "tripoV31" }, "pic", "words", env, f)).rejects.toThrow(); expect(calls.some((c) => c.url.endsWith("/text-to-model"))).toBe(false); });
  it("a creature is drawn as a whole figure, not a T-pose", async () => { const { f, calls } = tripo(); await startFigure({ provider: "tripoV31" }, "pic", "w", env, f, { creature: true }); expect((calls[0].body as { template: string }).template).toBe("figure"); });
  it("figures only: buildings and props stay words to model", () => { expect(isFigure("character")).toBe(true); expect(isFigure("creature")).toBe(true); expect(isFigure("building")).toBe(false); expect(isFigure("prop")).toBe(false); });
  it("every producer starts figures picture first", () => { for (const [f, re] of [["src/lib/visual/produce.ts", /isFigure\(g\.kind3d\) \? await startFigure/], ["src/lib/game-models.ts", /figure\(m\) \? await startFigure/], ["src/lib/creation/director.ts", /isFigure\(String\(kind\)\) \? await startFigure/]] as const) expect(fs.readFileSync(f, "utf8")).toMatch(re); });
});

describe("one price for a figure everywhere", () => {
  const world = (p = "a pirate harbour town on a tropical coast") => { const v = VisualAnalysis.parse(JSON.parse(fs.readFileSync("tests/fixtures/visual-anime.json", "utf8"))), lock = lockFrom(v, { prompt: p }); return blueprintFrom(v, lock, { prompt: p, tier: "standard", gameplay: true }); };
  it("a figure costs its picture, the model and its rig; a prop only the model", () => { expect(makeUsd("character", env)).toBe(+(TRIPO_USD + TRIPO_PICTURE_USD + 0.1 /* CHAR-Q: Tripo's detailed texture */ + MOTION_USD).toFixed(3)); expect(makeUsd("character", { ...env, PROMIS_FIGURE_DETAIL: "off" })).toBe(+(TRIPO_USD + TRIPO_PICTURE_USD + MOTION_USD).toFixed(3)); expect(makeUsd("prop", env)).toBe(TRIPO_USD); expect(figureUsd("creature")).toBe(+(TRIPO_PICTURE_USD + 0.25).toFixed(3)); });
  it("the first generation and the quote count the picture of every figure", () => { const bp = world(), gens = generationsOf(bp), figs = gens.filter((g) => isFigure(g.kind3d)).length; expect(figs).toBeGreaterThan(0);
    expect(firstGenUsd(bp)).toBeCloseTo(0.25 + gens.length * 0.3 + figs * (TRIPO_PICTURE_USD + 0.25), 3); expect(produceQuote(gens).directUsd).toBeGreaterThanOrEqual(+(gens.length * TRIPO_USD + figs * TRIPO_PICTURE_USD).toFixed(3) - 1e-9); });
  it("a capped account keeps only the models its budget pays for at their real price", () => { const bp = world(), a = applyOps(bp, [], [{ op: "npc_add", name: "Mara", near: "village", make: "a fisherwoman" } as never, { op: "make", subject: "a barrel", kind: "prop" }]);
    capModels(a, makeUsd("prop", process.env) + 0.01); const made = generationsOf(a.bp).filter((g) => !g.uses.every((u) => u.ref)).map((g) => g.prompt); expect(made.length).toBeLessThanOrEqual(generationsOf(bp).length + 1); });
});

describe("remaking a figure from the chat", () => {
  const world = () => { const p = "a pirate harbour town on a tropical coast", v = VisualAnalysis.parse(JSON.parse(fs.readFileSync("tests/fixtures/visual-anime.json", "utf8"))), lock = lockFrom(v, { prompt: p }); return blueprintFrom(v, lock, { prompt: p, tier: "standard", gameplay: true }); };
  it("'give my hero a face' remakes the hero, drawn first, under a new name so it is made again", () => { const r = opsByRules("give my hero a face"); expect(r.ops.some((o) => o.op === "remake")).toBe(true);
    const bp = world(), a = applyOps(bp, [], r.ops); expect((a.bp.hero.asset as { v?: number; route: string }).v).toBe(2); expect(a.bp.hero.asset.route).toBe("generate"); const ids = generationsOf(a.bp).map((g) => g.id); expect(ids).toContain("w-hero-v2"); expect(ids).not.toContain("w-hero");
    const again = applyOps(a.bp, [], [{ op: "remake", target: "hero", look: "a tall captain with a beard" }]); expect(generationsOf(again.bp).map((g) => g.id)).toContain("w-hero-v3"); expect((again.bp.hero.asset as { prompt: string }).prompt).toMatch(/beard/); });
  it("'remake my character' and 'make my hero better' also remake the hero", () => { for (const m of ["remake my character", "make my hero better", "förbättra min karaktär"]) expect(opsByRules(m).ops.some((o) => o.op === "remake")).toBe(true); });
  it("a person by name is remade and stays a live change", () => { const bp = world(), a1 = applyOps(bp, [], [{ op: "npc_add", name: "Captain Redtide", role: "pirate captain", near: "village" } as never]), a2 = applyOps(a1.bp, [], [{ op: "remake", target: "Captain Redtide", look: "an old pirate captain with a grey beard and a tricorn hat" }]);
    const npc = a2.bp.life!.npcs![0]; expect(npc.asset?.route).toBe("generate"); expect(a2.lifeOnly).toBe(true); expect(generationsOf(a2.bp).some((g) => g.kind3d === "character" && /grey beard/.test(g.prompt))).toBe(true); });
});
