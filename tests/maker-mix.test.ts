/* Who makes what: the hero, figures, the weapon and the signature thing by Tripo (a figure's picture by OpenAI when its key is set); the things
   round about by fal's quick maker, with Tripo as the way out when fal fails. */
import { describe, it, expect } from "vitest";
import { isKey, cheapFor, makeUsd } from "@/lib/visual/produce";
import { startFigure, startCheap, pollModel, falOn, CHEAP_USD, OPENAI_PICTURE_USD, figurePictureUsd } from "@/lib/creation/fal3d";

const json = (o: unknown, ok = true) => ({ ok, status: ok ? 200 : 500, json: async () => o, arrayBuffer: async () => new ArrayBuffer(8) }) as never;
describe("the makers", () => {
  it("key things are Tripo's, the rest fal's when fal is connected", () => {
    const fal = { FAL_KEY: "k", TRIPO_API_KEY: "t" }, none = { TRIPO_API_KEY: "t" };
    for (const g of [{ id: "w-hero", hero: true, kind3d: "character" }, { id: "w-play-foe", kind3d: "creature" }, { id: "w-play-weapon", kind3d: "prop" }, { id: "w-signature", kind3d: "prop" }]) { expect(isKey(g), g.id).toBe(true); expect(cheapFor(g, fal), g.id).toBe(false); }
    for (const g of [{ id: "w-th-viking-house", kind3d: "building" }, { id: "w-play-collect", kind3d: "prop" }, { id: "w-palms", kind3d: "nature" }]) { expect(cheapFor(g, fal), g.id).toBe(true); expect(cheapFor(g, none), g.id).toBe(false); expect(makeUsd(g.kind3d, fal, g.id)).toBe(CHEAP_USD); expect(makeUsd(g.kind3d, none, g.id)).toBe(0.3); }
    expect(falOn({ FAL_KEY: "k", PROMIS_FAL: "off" })).toBe(false);
  });
  it("a figure's picture comes from OpenAI when its key is set, then Tripo makes the model from it", async () => { const calls: string[] = [];
    const f = (async (u: string) => { calls.push(String(u)); if (/openai/.test(u)) return json({ data: [{ b64_json: Buffer.from("png").toString("base64") }] }); if (/\/files$/.test(u)) return json({ data: { file_token: "tok" } }); return json({ code: 0, data: { task_id: "task1" } }); }) as never;
    const m = await startFigure({ provider: "tripoV31", hero: true }, "a hero", "a hero", { OPENAI_API_KEY: "o", TRIPO_API_KEY: "t" }, f);
    expect(m.job).toBe("tripo|task1"); expect(m.picture).toBe(true); expect(m.usd).toBe(figurePictureUsd({ OPENAI_API_KEY: "o" }, true)); expect(figurePictureUsd({ OPENAI_API_KEY: "o" }, false)).toBe(OPENAI_PICTURE_USD); /* CHAR-Q: the hero's picture at high quality */ expect(calls[0]).toMatch(/api\.openai\.com\/v1\/images/); expect(calls.some((c) => /image-to-model/.test(c))).toBe(true); expect(calls.some((c) => /text-to-image/.test(c))).toBe(false);
  });
  it("without the OpenAI key, or when it fails, Tripo draws the picture as before", async () => {
    const f = (async (u: string) => (/openai/.test(u) ? json({ error: {} }, false) : json({ code: 0, data: { task_id: "pic1" } }))) as never;
    expect((await startFigure({ provider: "tripoV31" }, "x", "x", { TRIPO_API_KEY: "t" }, f)).job).toMatch(/^tripoimg\|pic1\|/); expect((await startFigure({ provider: "tripoV31" }, "x", "x", { OPENAI_API_KEY: "o", TRIPO_API_KEY: "t" }, f)).job).toMatch(/^tripoimg\|pic1\|/);
  });
  it("a cheap thing: fal draws, Trellis models, and the model comes out; a fal failure on the way goes to Tripo", async () => { const env = { FAL_KEY: "k", TRIPO_API_KEY: "t" }; let stage = "draw";
    const f = (async (u: string) => { if (/queue\.fal\.run/.test(u)) return json({ request_id: "r", status_url: `https://s/${stage}`, response_url: `https://r/${stage}` }); if (/^https:\/\/s\//.test(u)) return json({ status: "COMPLETED" }); if (u === "https://r/draw") return json({ images: [{ url: "https://img/1.png" }] }); if (u === "https://r/model") return json({ model_mesh: { url: "https://m/1.glb" } }); return json({ code: 0, data: { task_id: "tw" } }); }) as never;
    const a = await startCheap({ provider: "trellis" }, "a crate", "a crate", env, f); expect(a.provider).toBe("trellis"); expect(a.job).toMatch(/^falpic\|/); stage = "model";
    const b = await pollModel(a.job, env, f); expect(b.done).toBe(false); expect((b as { job: string }).job).toMatch(/^falmodel\|/); expect((b as { usd: number }).usd).toBe(0.04);
    const c = await pollModel((b as { job: string }).job, env, f); expect(c).toEqual({ done: true, url: "https://m/1.glb" });
    const bad = (async (u: string) => (/^https:\/\/s\//.test(u) ? json({ status: "FAILED" }) : json({ code: 0, data: { task_id: "tw" } }))) as never; const d = await pollModel(a.job, env, bad); expect(d).toMatchObject({ done: false, job: "tripo|tw", provider: "tripoV31" });
  });
  it("with fal and no OpenAI key a figure is drawn by nano-banana-pro, then Tripo makes it from that picture", async () => { const calls: string[] = []; const env = { FAL_KEY: "k", TRIPO_API_KEY: "t" };
    const f = (async (u: string) => { calls.push(String(u)); if (/queue\.fal\.run/.test(u)) return json({ request_id: "r", status_url: "https://s/fig", response_url: "https://r/fig" }); if (u === "https://s/fig") return json({ status: "COMPLETED" }); if (u === "https://r/fig") return json({ images: [{ url: "https://img/hero.png" }] }); if (/\/files$/.test(u)) return json({ data: { file_token: "tok" } }); return json({ code: 0, data: { task_id: "m1" } }); }) as never;
    const a = await startFigure({ provider: "tripoV31", hero: true }, "a hero", "a hero", env, f); expect(a.job).toMatch(/^falfig\|/); expect(calls[0]).toMatch(/nano-banana-pro$/);
    const b = await pollModel(a.job, env, f); expect(b).toMatchObject({ done: false, job: "tripo|m1", picture: "https://img/hero.png", usd: 0.15 }); expect(calls.some((c) => /text-to-model/.test(c))).toBe(false);
  });
  it("a figure is never made from words: a picture that fails fails the figure", async () => { const env = { FAL_KEY: "k", TRIPO_API_KEY: "t" }; const calls: string[] = [];
    const f = (async (u: string) => { calls.push(String(u)); if (u === "https://s/fig") return json({ status: "COMPLETED" }); if (u === "https://r/fig") return json({ images: [] }); return json({ code: 0, data: { task_id: "x" } }); }) as never;
    await expect(pollModel("falfig|x|https://s/fig|https://r/fig|tripoV31|20000", env, f)).rejects.toThrow(/not drawn/); expect(calls.some((c) => /text-to-model/.test(c))).toBe(false);
  });
  it("when Tripo will not take the picture, fal's Hunyuan3D makes the figure from the same picture", async () => { const env = { FAL_KEY: "k", TRIPO_API_KEY: "t" }; const calls: string[] = [];
    const f = (async (u: string) => { calls.push(String(u)); if (u === "https://s/fig") return json({ status: "COMPLETED" }); if (u === "https://r/fig") return json({ images: [{ url: "https://img/hero.png" }] }); if (/\/files$/.test(u)) return json({ data: {} }); if (/queue\.fal\.run/.test(u)) return json({ request_id: "r", status_url: "https://s/h", response_url: "https://r/h" }); return json({ code: 0, data: { task_id: "x" } }); }) as never;
    const b = await pollModel("falfig|x|https://s/fig|https://r/fig|tripoV31|20000", env, f); expect(b).toMatchObject({ done: false, provider: "hunyuan3d" }); expect((b as { job: string }).job).toMatch(/^falmodel\|/); expect(calls.some((c) => /hunyuan3d-v3/.test(c))).toBe(true);
  });
});

describe("asks in a world go to its assistant", () => {
  it("an ask classed as an asset (remake my hero) is the assistant's in an engine world, never a reuse", async () => { const fs = await import("node:fs"); expect(fs.readFileSync("src/app/api/creation/[id]/route.ts", "utf8")).toMatch(/\["build", "place", "gameplay", "edit", "asset"\]\.includes\(intent\.mode\)/); });
});
