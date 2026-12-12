/* Front R, round 2, item 6: four views reach every place a key thing is made. A landmark or a vehicle is drawn alone when the money allows,
   the second maker takes the four views when the first will not, and a game's own model steps go the same way. No provider is called. */
import { describe, it, expect } from "vitest";
import sharp from "sharp";
import { planAssets } from "@/lib/assets/plan";
import { viaViews, viewsFirst, hunyuanViewsBody, HUNYUAN_VIEWS_EXTRA_USD, VIEWS_PICTURE_USD, TRELLIS_MULTI_USD } from "@/lib/assets/views";
import { pricesOf, aloneOf } from "@/lib/visual/produce";

const ENV = { OPENAI_API_KEY: "x", TRIPO_API_KEY: "x", FAL_KEY: "x" }, BG = "#e9e9e9";
const box = async (w: number, h: number, c: string) => sharp({ create: { width: w, height: h, channels: 3, background: c } }).png().toBuffer();
const side = async (w: number, h: number, c: string, right: boolean) => { const nose = Math.round(w * 0.45), body = w - nose; return sharp({ create: { width: w, height: h, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite([{ input: await box(body, h, c), left: right ? 0 : nose, top: 0 }, { input: await box(nose, Math.round(h * 0.2), c), left: right ? body : 0, top: Math.round(h * 0.1) }]).png().toBuffer(); };
async function turnaround(row: boolean) { const W = row ? 1536 : 1024, H = 1024, cols = row ? 4 : 2, cw = W / cols, ch = H / (4 / cols), cells = [{ i: await box(150, 360, "#a03020"), w: 150 }, { i: await side(100, 360, "#2040a0", true), w: 100 }, { i: await box(150, 360, "#208040"), w: 150 }, { i: await side(100, 360, "#806020", false), w: 100 }];
  return sharp({ create: { width: W, height: H, channels: 3, background: BG } }).composite(cells.map((c, k) => ({ input: c.i, left: Math.round((k % cols) * cw + (cw - c.w) / 2), top: Math.round(Math.floor(k / cols) * ch + (ch - 360) / 2) }))).png().toBuffer(); }
const gens = () => [{ id: "w-hero", kind3d: "character", hero: true }, { id: "w-kit-lm-lighthouse", kind3d: "building" }, { id: "w-kit-house-a", kind3d: "building" }, { id: "w-kit-house-b", kind3d: "building" }, { id: "w-kit-house-c", kind3d: "building" }, { id: "w-kit-barrel", kind3d: "prop" }, { id: "w-kit-crate", kind3d: "prop" }, { id: "w-kit-cart", kind3d: "prop" }];

describe("four views for what is worth its own drawing", () => {
  it("a named landmark and a cart leave their sheets and are drawn alone when the money allows; the sheets keep two or more", () => {
    const g = gens(), p = pricesOf(ENV), alone = aloneOf(g, ENV); expect(p.soloPicture).toBe(VIEWS_PICTURE_USD); expect(p.soloModel).toBe(TRELLIS_MULTI_USD); expect([...alone].sort()).toEqual(["w-kit-cart", "w-kit-lm-lighthouse"]);
    const plan = planAssets(g, p, { targetUsd: 2.5, alone }); expect(plan.alone?.sort()).toEqual(["w-kit-cart", "w-kit-lm-lighthouse"]); for (const id of plan.alone!) { expect(plan.sheet).not.toContain(id); const l = plan.lines.find((x) => x.id === id)!; expect(l.how).toBe("views"); expect(l.usd).toBeCloseTo(VIEWS_PICTURE_USD + TRELLIS_MULTI_USD, 3); }
    for (const s of plan.sheets ?? []) { expect(s.length).toBeGreaterThanOrEqual(2); for (const id of plan.alone!) expect(s).not.toContain(id); } expect(plan.totalUsd).toBeLessThanOrEqual(2.5); expect(+plan.lines.reduce((a, l) => a + l.usd, 0).toFixed(2)).toBeCloseTo(plan.totalUsd, 1); expect(plan.make).toContain("w-kit-lm-lighthouse"); });

  it("never at the cost of anything else: with a tight budget, or the tier set to one view, they ride the sheet as before", () => {
    const g = gens(), p = pricesOf(ENV), open = planAssets(g, p, { ownFirst: false,  targetUsd: 2.5 }); expect(open.alone).toBeUndefined(); /* nobody named what may be drawn alone: the plan of before */
    const base = planAssets(g, p, { ownFirst: false,  targetUsd: 2.5 }), tight = planAssets(g, p, { ownFirst: false,  targetUsd: base.totalUsd + 0.01, alone: aloneOf(g, ENV) }); expect(tight.alone).toBeUndefined(); expect(tight.left).toEqual(base.left); expect(tight.sheet).toEqual(base.sheet);
    const one = { ...ENV, PROMIS_VIEWS: "one" }; expect(aloneOf(g, one).size).toBe(0); expect(pricesOf(one).soloPicture).toBeUndefined(); expect(planAssets(g, pricesOf(one), { ownFirst: false,  targetUsd: 2.5, alone: aloneOf(g, one) }).alone).toBeUndefined();
    expect(aloneOf(g, { TRIPO_API_KEY: "x", FAL_KEY: "x" }).size).toBe(0); /* no artist for a whole sheet: one view */ });

  it("when the first maker will not take the views, the second is given the same four, and the price says so", async () => {
    const sheet = await turnaround(true), calls: { url: string; body?: string }[] = [];
    const f = (async (url: string, init?: RequestInit) => { calls.push({ url: String(url), body: typeof init?.body === "string" ? init.body : undefined }); if (/\/files$/.test(String(url))) return new Response(JSON.stringify({ code: 0, data: { file_token: "tok" } })); if (/multiview-to-model$/.test(String(url))) return new Response(JSON.stringify({ code: 1004, message: "views not supported" }), { status: 400 }); return new Response(JSON.stringify({ request_id: "q1", status_url: "https://s", response_url: "https://r" })); }) as unknown as typeof fetch;
    const v = await viewsFirst({ id: "w-hero", kind3d: "character", hero: true, provider: "tripoV31", prompt: "a ranger" }, "storybook", "a ranger", { ...ENV, PROMIS_VIEWS: "four" } /* CHAR-Q: four views for a figure only when asked */, f, { draw: async () => sheet });
    expect(v.views).toBe(4); expect(v.m?.provider).toBe("hunyuan3d"); expect(v.m?.job).toMatch(/^falmodel\|x\|https:\/\/s\|https:\/\/r\|/); expect(v.m?.note).toMatch(/did not take four views/); expect(v.m?.note).toMatch(/second maker/); expect(v.usd).toBeCloseTo(VIEWS_PICTURE_USD + HUNYUAN_VIEWS_EXTRA_USD, 4);
    const post = calls.find((c) => /queue\.fal\.run/.test(c.url))!; expect(post.url).toMatch(/hunyuan3d/); const b = JSON.parse(post.body!); expect(Object.keys(b).sort()).toEqual(Object.keys(hunyuanViewsBody({ front: "f", right: "r", back: "b", left: "l" })).sort()); for (const k of Object.keys(b)) expect(b[k]).toMatch(/^data:image\/png;base64,/);
    /* without fal the front view alone goes to the first maker: a picture still, never words */
    calls.length = 0; const f2 = (async (url: string) => { calls.push({ url: String(url) }); if (/\/files$/.test(String(url)) || /\/upload/.test(String(url))) return new Response(JSON.stringify({ code: 0, data: { file_token: "tok", image_token: "tok" } })); if (/multiview-to-model$/.test(String(url))) return new Response(JSON.stringify({ code: 1004, message: "no" }), { status: 400 }); return new Response(JSON.stringify({ code: 0, data: { task_id: "t1" } })); }) as unknown as typeof fetch;
    const w = await viewsFirst({ id: "w-hero", kind3d: "character", hero: true, provider: "tripoV31", prompt: "a ranger" }, "storybook", "a ranger", { OPENAI_API_KEY: "x", TRIPO_API_KEY: "x", PROMIS_FAL: "off" }, f2, { draw: async () => sheet }); expect(w.views).toBe(1); expect(calls.some((c) => /queue\.fal\.run/.test(c.url))).toBe(false); if (w.m) expect(w.m.note).toMatch(/front view alone/); });

  it("one way in for a game's model steps: four views when they are to be had, and the old way, with what was spent, when they are not", async () => {
    const sheet = await turnaround(true); let old = 0;
    const f = (async (url: string) => { if (/\/files$/.test(String(url))) return new Response(JSON.stringify({ code: 0, data: { file_token: "tok" } })); if (/multiview-to-model$/.test(String(url))) return new Response(JSON.stringify({ code: 0, data: { task_id: "task4" } })); return new Response("{}"); }) as unknown as typeof fetch;
    const four = await viaViews({ id: "w-hero", kind3d: "character", hero: true, provider: "tripoV31", prompt: "a ranger" }, "storybook", "a ranger", { ...ENV, PROMIS_VIEWS: "four" }, f, async () => { old++; return { job: "old", provider: "tripoV31" }; }, { draw: async () => sheet }); expect(four.views).toBe(4); expect(four.job).toBe("tripo|task4"); expect(old).toBe(0); expect(four.usd).toBeCloseTo(VIEWS_PICTURE_USD, 4);
    const one = await viaViews({ id: "w-hero", kind3d: "character", hero: true, provider: "tripoV31", prompt: "a ranger" }, "storybook", "a ranger", { ...ENV, PROMIS_VIEWS: "one" }, f, async () => { old++; return { job: "old", provider: "tripoV31", usd: 0.07 }; }); expect(one.views).toBe(1); expect(one.job).toBe("old"); expect(old).toBe(1); expect(one.usd).toBeCloseTo(0.07, 4);
    /* the drawing fails: the old way runs and nothing is charged for a sheet that was never drawn */
    const fail = await viaViews({ id: "w-prop", kind3d: "prop", provider: "tripoV31", prompt: "a sword" } as never, "storybook", "a sword", { ...ENV, PROMIS_VIEWS: "four" }, f, async () => ({ job: "old2", provider: "tripoV31" }), { draw: async () => { throw new Error("artist away"); } }); expect(fail.views).toBe(1); expect(fail.job).toBe("old2"); expect(fail.usd ?? 0).toBe(0); expect(fail.note).toMatch(/four views not drawn/); });
});
