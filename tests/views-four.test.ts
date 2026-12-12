/* Front A: a figure or a key thing is drawn once as a turnaround (front, right side, back, left side), cut into four views at one scale,
   judged, and its model made from all four. No provider is called: the artist and the makers are stand-ins. */
import { describe, it, expect } from "vitest";
import sharp from "sharp";
import fs from "node:fs";
import { turnaroundPrompt, cutViews, viewsGate, gatedTurnaround, multiviewBody, hunyuanViewsBody, trellisMultiBody, startMultiview, startTrellisMulti, viewsFor, viewsSuffix, viewsExtraUsd, viewsFirst, layoutFor, sheetSize, tripoKey, midKey, CELL_ORDER, TRIPO_ORDER, VIEWS_PICTURE_USD, TRELLIS_MULTI } from "@/lib/assets/views";
import { pictureNumbers } from "@/lib/assets/picture-gate";
import { planAssets } from "@/lib/assets/plan";

const BG = "#e9e9e9", ENV = { OPENAI_API_KEY: "x", TRIPO_API_KEY: "x", FAL_KEY: "x" };
const box = async (w: number, h: number, c: string) => sharp({ create: { width: w, height: h, channels: 3, background: c } }).png().toBuffer();
/* a side view: a body with a nose pointing right (or left when mirrored) */
const side = async (w: number, h: number, c: string, faceRight: boolean) => { const nose = Math.round(w * 0.45), body = w - nose; return sharp({ create: { width: w, height: h, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite([{ input: await box(body, h, c), left: faceRight ? 0 : nose, top: 0 }, { input: await box(nose, Math.round(h * 0.2), c), left: faceRight ? body : 0, top: Math.round(h * 0.1) }]).png().toBuffer(); };
type Cell = { input: Buffer; w: number; h: number } | null;
async function sheet(cells: Cell[], o: { row?: boolean; W?: number; H?: number; shift?: [number, number][] } = {}) { const W = o.W ?? (o.row ? 1536 : 1024), H = o.H ?? 1024, cols = o.row ? 4 : 2, cw = W / cols, ch = H / (4 / cols);
  return sharp({ create: { width: W, height: H, channels: 3, background: BG } }).composite(cells.flatMap((c, k) => (c ? [{ input: c.input, left: Math.round((k % cols) * cw + (cw - c.w) / 2 + (o.shift?.[k]?.[0] ?? 0)), top: Math.round(Math.floor(k / cols) * ch + (ch - c.h) / 2 + (o.shift?.[k]?.[1] ?? 0)) }] : []))).png().toBuffer(); }
const good = async (o: { row?: boolean } = {}) => sheet([{ input: await box(150, 360, "#a03020"), w: 150, h: 360 }, { input: await side(100, 360, "#2040a0", true), w: 100, h: 360 }, { input: await box(150, 360, "#208040"), w: 150, h: 360 }, { input: await side(100, 360, "#806020", false), w: 100, h: 360 }], o);

describe("four views from one drawing", () => {
  it("asks the artist for a turnaround by kind: a figure in a row in an A-pose, a thing in a 2 by 2 grid, the four sides named", () => {
    const hero = turnaroundPrompt("character", "a young ranger in a green cloak", "painted storybook look"), house = turnaroundPrompt("building", "a lighthouse of white stone", "low-poly look"), wolf = turnaroundPrompt("creature", "a grey wolf", "cel shaded anime");
    for (const p of [hero, house, wolf]) { expect(p).toMatch(/FRONT/); expect(p).toMatch(/RIGHT side/); expect(p).toMatch(/BACK/); expect(p).toMatch(/LEFT side/); expect(p).toMatch(/Orthographic/); expect(p).toMatch(/no text/); expect(p.includes(String.fromCharCode(0x2014))).toBe(false); expect(p.length).toBeLessThanOrEqual(2900); }
    expect(hero).toMatch(/One row of four/); expect(hero).toMatch(/A-pose/); expect(hero).toMatch(/never a T-pose/); expect(hero).toMatch(/no weapon/); expect(house).toMatch(/2 by 2 grid/); expect(house).not.toMatch(/A-pose/); expect(wolf).toMatch(/all its feet/); expect(house).toMatch(/low-poly/i);
    expect(layoutFor("character")).toBe("row"); expect(layoutFor("building")).toBe("grid"); expect(sheetSize("row")).toBe("1536x1024"); expect(sheetSize("grid")).toBe("1024x1024"); });

  it("cuts the sheet into front, right, back, left in that order, at one shared scale, from a grid and from a row", async () => {
    for (const row of [false, true]) { const c = await cutViews(await good({ row })); expect(Object.keys(c.views).sort()).toEqual([...CELL_ORDER].sort());
      const px = async (b: Buffer) => { const { data, info } = await sharp(b).raw().toBuffer({ resolveWithObject: true }), i = (Math.floor(info.height / 2) * info.width + Math.floor(info.width / 2)) * info.channels; return [data[i], data[i + 1], data[i + 2]]; };
      expect((await px(c.views.front))[0]).toBeGreaterThan(140); expect((await px(c.views.back))[1]).toBeGreaterThan(110); /* the red front and the green back, each in its own view */
      const n = { f: await pictureNumbers(c.views.front), r: await pictureNumbers(c.views.right) }, wf = n.f.box[2] - n.f.box[0], wr = n.r.box[2] - n.r.box[0], hf = n.f.box[3] - n.f.box[1], hr = n.r.box[3] - n.r.box[1];
      expect(Math.abs(hf - hr)).toBeLessThanOrEqual(2); expect(wf / wr).toBeGreaterThan(1.3); expect(wf / wr).toBeLessThan(1.7); /* 150 wide against 100 wide: the scale is shared, not each view stretched to fill */
      const m = await sharp(c.views.left).metadata(); expect(m.width).toBe(1024); expect(m.height).toBe(1024); } });

  it("the gate: four whole drawings of one size pass; a missing view, a cut one, another size, sides that face the same way do not", async () => {
    const F = { input: await box(150, 360, "#a03020"), w: 150, h: 360 }, R = { input: await side(100, 360, "#2040a0", true), w: 100, h: 360 }, L = { input: await side(100, 360, "#806020", false), w: 100, h: 360 };
    expect(viewsGate((await cutViews(await good())).numbers)).toEqual({ ok: true });
    expect(viewsGate((await cutViews(await sheet([F, R, null, L]))).numbers).why).toMatch(/back view is missing/);
    expect(viewsGate((await cutViews(await sheet([F, R, F, L], { shift: [[0, 0], [206, 0], [0, 0], [0, 0]] }))).numbers).why).toMatch(/cut by the edge/);
    expect(viewsGate((await cutViews(await sheet([F, R, { input: await box(75, 180, "#208040"), w: 75, h: 180 }, L]))).numbers).why).toMatch(/same size/);
    expect(viewsGate((await cutViews(await sheet([F, R, F, R]))).numbers).why).toMatch(/face the same way|do not match/);
    expect(viewsGate((await cutViews(await sheet([{ input: await box(400, 300, "#a03020"), w: 400, h: 300 }, { input: await side(100, 300, "#2040a0", true), w: 100, h: 300 }, { input: await box(400, 300, "#208040"), w: 400, h: 300 }, { input: await side(100, 300, "#806020", false), w: 100, h: 300 }]))).numbers, { figure: true }).why).toMatch(/wider than tall/); });

  it("a refused sheet is drawn once more with the reason said; two refused sheets are not modelled from as four", async () => {
    const ok = await good(), bad = await sheet([{ input: await box(150, 360, "#a03020"), w: 150, h: 360 }, null, null, null]); const prompts: string[] = [];
    const r = await gatedTurnaround(async (p) => { prompts.push(p); return prompts.length === 1 ? bad : ok; }, "a ranger", {}); expect(r.ok).toBe(true); expect(r.drawn).toBe(2); expect(r.sheet).toBe(ok); expect(prompts[1]).toMatch(/refused: the right view is missing/); expect(r.why).toMatch(/first sheet refused/);
    let n = 0; const one = await gatedTurnaround(async () => { n++; return ok; }, "a ranger", {}); expect(one.drawn).toBe(1); expect(n).toBe(1);
    const two = await gatedTurnaround(async () => bad, "a ranger", {}); expect(two.ok).toBe(false); expect(two.drawn).toBe(2); expect(two.why).toMatch(/two sheets refused/); });

  it("the request bodies are as the makers' documents write them", async () => {
    expect(TRIPO_ORDER).toEqual(["front", "left", "back", "right"]);
    expect(multiviewBody({ front: "tf", right: "tr", back: "tb", left: "tl" }, "v3.1-20260211", 30000)).toEqual({ inputs: [{ front: "tf" }, { left: "tl" }, { back: "tb" }, { right: "tr" }], model: "v3.1-20260211", texture: true, pbr: true, face_limit: 30000 });
    expect(multiviewBody({ front: "tf", back: "tb" }, "v3.1-20260211", 12000).inputs).toEqual([{ front: "tf" }, { back: "tb" }]); /* a view that is not there is left out, never an empty object */
    expect(multiviewBody({ front: "tf", right: "tr", back: "tb", left: "tl" }, "m", 1, { PROMIS_VIEWS_SWAP: "on" }).inputs).toEqual([{ front: "tf" }, { right: "tl" }, { back: "tb" }, { left: "tr" }]);
    expect(hunyuanViewsBody({ front: "f", right: "r", back: "b", left: "l" })).toEqual({ input_image_url: "f", back_image_url: "b", left_image_url: "l", right_image_url: "r" });
    expect(trellisMultiBody({ front: "f", right: "r", back: "b", left: "l" })).toEqual({ image_urls: ["f", "r", "b", "l"], multiimage_algo: "stochastic" });
    const calls: { url: string; body?: string }[] = []; const png = await box(8, 8, "#fff"), views = { front: png, right: png, back: png, left: png };
    const f = (async (url: string, init?: RequestInit) => { calls.push({ url: String(url), body: typeof init?.body === "string" ? init.body : undefined }); if (/\/files$/.test(String(url))) return new Response(JSON.stringify({ code: 0, data: { file_token: `tok${calls.length}` } })); if (/multiview-to-model$/.test(String(url))) return new Response(JSON.stringify({ code: 0, data: { task_id: "task9" } })); return new Response(JSON.stringify({ request_id: "q1", status_url: "https://s", response_url: "https://r" })); }) as unknown as typeof fetch;
    const m = await startMultiview({ provider: "tripoV31", hero: true }, views, ENV, f); expect(m).toEqual({ job: "tripo|task9", provider: "tripoV31" }); expect(calls.filter((c) => /\/files$/.test(c.url))).toHaveLength(4);
    const post = calls.find((c) => /multiview-to-model$/.test(c.url))!; expect(post.url).toBe("https://openapi.tripo3d.ai/v3/generation/multiview-to-model"); expect(JSON.parse(post.body!)).toEqual({ inputs: [{ front: "tok1" }, { left: "tok2" }, { back: "tok3" }, { right: "tok4" }], model: "v3.1-20260211", texture: true, pbr: true, face_limit: 60000 });
    calls.length = 0; const t = await startTrellisMulti({ provider: "trellis" }, views, "a lighthouse", ENV, f); expect(t.provider).toBe("trellis"); expect(t.job).toMatch(/^falmodel\|x\|https:\/\/s\|https:\/\/r\|/); expect(calls[0].url).toBe(`https://queue.fal.run/${TRELLIS_MULTI}`); const tb = JSON.parse(calls[0].body!); expect(tb.image_urls).toHaveLength(4); expect(tb.image_urls[0]).toMatch(/^data:image\/png;base64,/); expect(tb.multiimage_algo).toBe("stochastic"); });

  it("the tier: figures and key things four, small things one; PROMIS_VIEWS=one turns it off; a project's choice comes first; no artist, no four", () => {
    const hero = { id: "w-hero", hero: true, kind3d: "character" }, foe = { id: "w-foe-1", kind3d: "creature" }, wpn = { id: "w-play-weapon", kind3d: "prop" }, crate = { id: "w-kit-crate", kind3d: "prop" }, lm = { id: "w-kit-lm-lighthouse", kind3d: "building" };
    expect(tripoKey(hero) && tripoKey(foe) && tripoKey(wpn)).toBe(true); expect(tripoKey(crate)).toBe(false); expect(midKey(lm)).toBe(true); expect(midKey(crate)).toBe(false);
    expect([hero, foe, wpn, lm, crate].map((g) => viewsFor(g, ENV))).toEqual([1, 1, 4, 4, 1]); /* CHAR-Q: a figure is drawn alone on the whole picture; four views for a figure only when asked */ expect([hero, foe].map((g) => viewsFor(g, { ...ENV, PROMIS_VIEWS: "four" }))).toEqual([4, 4]); expect([hero, crate].map((g) => viewsFor(g, { ...ENV, PROMIS_VIEWS: "one" }))).toEqual([1, 1]); expect(viewsFor(crate, { ...ENV, PROMIS_VIEWS: "four" })).toBe(4);
    expect(viewsFor(hero, { ...ENV, PROMIS_VIEWS: "four" }, { project: "one" })).toBe(1); expect(viewsFor(hero, { TRIPO_API_KEY: "x" })).toBe(1); expect(viewsFor(lm, { OPENAI_API_KEY: "x", TRIPO_API_KEY: "x" })).toBe(1); /* a cheap thing's four views need fal */
    expect(viewsExtraUsd(hero, ENV)).toBe(0); expect(viewsExtraUsd(wpn, ENV)).toBe(VIEWS_PICTURE_USD); expect(viewsExtraUsd(wpn, { ...ENV, PROMIS_VIEWS: "one" })).toBe(0); expect(viewsSuffix(4)).toBe("|v4"); expect(viewsSuffix(1)).toBe(""); });

  it("the plan and the price honour it: a key thing made from four views costs its drawing more, a figure costs what it did", async () => {
    const P = { picture: 0.07, tripo: 0.3, rig: 0.25, sheetPicture: 0.07, trellis: 0.02, fal: true }, gens = [{ id: "w-hero", kind3d: "character", hero: true }, { id: "w-play-weapon", kind3d: "prop" }];
    const before = planAssets(gens, P, { targetUsd: 2.5 }), after = planAssets(gens, { ...P, keyPicture: 0.07 }, { targetUsd: 2.5 });
    expect(before.lines.find((l) => l.id === "w-play-weapon")!.usd).toBe(0.3); expect(after.lines.find((l) => l.id === "w-play-weapon")).toMatchObject({ picture: 0.07, model: 0.3, usd: 0.37 }); expect(after.lines.find((l) => l.id === "w-hero")!.usd).toBe(before.lines.find((l) => l.id === "w-hero")!.usd); expect(after.totalUsd).toBe(+(before.totalUsd + 0.07).toFixed(3));
    const tight = planAssets(gens, { ...P, keyPicture: 0.07 }, { targetUsd: 0.95, ownFirst: false }); expect(tight.totalUsd).toBeLessThanOrEqual(0.95); /* 0.62 + 0.37 does not fit 0.95: the weapon is not half made */
    const src = fs.readFileSync("src/lib/visual/produce.ts", "utf8"); expect(src).toMatch(/viewsExtraUsd\(\{ id, kind3d \}, env\)/); expect(src).toMatch(/keyPicture: viewsExtraUsd/);
    expect(src).toMatch(/assetKey\(lock, g\.kind3d, g\.prompt\) \+ viewsSuffix\(s\.views \?\? 1\)/); expect((src.match(/\+ viewsSuffix\(viewsFor\(g, env/g) ?? []).length).toBe(3); expect(src).toMatch(/figurePictures\(lock, `views4-\$\{g\.kind3d\}`/); expect(src.indexOf("viewsFirst({")).toBeLessThan(src.indexOf("await startFigure(g, figurePicturePrompt")); });

  it("the whole way with stand-ins: four views to Tripo; a kept sheet is not drawn again; refused or not taken, the front view alone; off, nothing is asked", async () => {
    const ENV4 = { ...ENV, PROMIS_VIEWS: "four" }; /* CHAR-Q: a figure is made from four views only when asked; by default it is drawn alone */ { const r0 = await viewsFirst({ id: "w-hero", hero: true, kind3d: "character", provider: "tripoV31", prompt: "a ranger" }, "painted", "words", ENV, (async () => new Response("{}")) as unknown as typeof fetch, { draw: async () => { throw new Error("never drawn"); } }); expect(r0).toEqual({ m: null, usd: 0, views: 1 }); }
    const ok = await good({ row: true }), bad = await sheet([{ input: await box(150, 360, "#a03020"), w: 150, h: 360 }, null, null, null], { row: true }), hero = { id: "w-hero", hero: true, kind3d: "character", provider: "tripoV31", prompt: "a ranger in a green cloak" };
    const mk = (o: { multi?: "ok" | "fail" | "busy" } = {}) => { const calls: string[] = []; const f = (async (url: string) => { const u = String(url); calls.push(u); if (/\/files$/.test(u)) return new Response(JSON.stringify({ code: 0, data: { file_token: "tok" } })); if (/multiview-to-model$/.test(u)) return new Response(JSON.stringify(o.multi === "fail" ? { code: 1004, message: "views not supported" } : o.multi === "busy" ? { code: 2000 } : { code: 0, data: { task_id: "mv1" } })); if (/image-to-model$/.test(u)) return new Response(JSON.stringify({ code: 0, data: { task_id: "one1" } })); throw new Error(`unexpected ${u}`); }) as unknown as typeof fetch; return { f, calls }; };
    let drawn = 0; const draw = async () => { drawn++; return ok; };
    { const { f, calls } = mk(); const r = await viewsFirst(hero, "painted", "words", ENV4, f, { draw }); expect(r.views).toBe(4); expect(r.m).toMatchObject({ job: "tripo|mv1", provider: "tripoV31" }); expect(r.m!.note).toMatch(/four views/); expect(r.usd).toBe(VIEWS_PICTURE_USD); expect(calls.filter((c) => /\/files$/.test(c))).toHaveLength(4); }
    { drawn = 0; const { f } = mk(); let put = 0; const r = await viewsFirst(hero, "painted", "words", ENV4, f, { draw, pictures: { get: async () => ok, put: async () => { put++; } } }); expect(drawn).toBe(0); expect(r.usd).toBe(0); expect(r.views).toBe(4); expect(r.m!.note).toMatch(/from the cache/); expect(put).toBe(0); }
    { const { f } = mk(); let kept: Buffer | null = null; await viewsFirst(hero, "painted", "words", ENV4, f, { draw, pictures: { get: async () => null, put: async (p) => { kept = p; } } }); expect(kept).toBe(ok); /* a sheet that passed is kept before the model is asked for */ }
    { const { f, calls } = mk(); const r = await viewsFirst(hero, "painted", "words", ENV4, f, { draw: async () => bad }); expect(r.views).toBe(1); expect(r.usd).toBe(+(VIEWS_PICTURE_USD * 2).toFixed(4)); expect(r.m).toMatchObject({ job: "tripo|one1" }); expect(r.m!.note).toMatch(/two sheets refused.*front view alone/); expect(calls.some((c) => /multiview/.test(c))).toBe(false); }
    { const { f } = mk({ multi: "fail" }); const r = await viewsFirst(hero, "painted", "words", ENV4, f, { draw }); expect(r.views).toBe(1); expect(r.m).toMatchObject({ job: "tripo|one1" }); expect(r.m!.note).toMatch(/did not take four views.*front view alone/); expect(r.usd).toBe(VIEWS_PICTURE_USD); }
    { const { f } = mk({ multi: "busy" }); await expect(viewsFirst(hero, "painted", "words", ENV4, f, { draw })).rejects.toThrow(/busy/); }
    { drawn = 0; const { f, calls } = mk(); const r = await viewsFirst(hero, "painted", "words", { ...ENV, PROMIS_VIEWS: "one" }, f, { draw }); expect(r).toEqual({ m: null, usd: 0, views: 1 }); expect(drawn).toBe(0); expect(calls).toHaveLength(0); }
    { const { f } = mk(); const r = await viewsFirst(hero, "painted", "words", ENV4, f, { draw: async () => { throw new Error("OpenAI gave no picture (500)"); } }); expect(r.m).toBeNull(); expect(r.usd).toBe(0); expect(r.note).toMatch(/four views not drawn.*one view/); } });
});
