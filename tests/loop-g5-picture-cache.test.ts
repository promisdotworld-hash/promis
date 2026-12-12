/* Loop round 5, front G: the figure's picture is kept by style and subject, so the same hero made again in the same style is not drawn (or
   paid for) twice. No provider is called: the network is a stand-in that counts what was asked of it. */
import { describe, it, expect } from "vitest";
import sharp from "sharp";
import { figurePictures, pictureKey } from "@/lib/assets/picture-cache";
import { startFigure } from "@/lib/creation/fal3d";
import type { CacheEntry } from "@/lib/assets/cache";

const pic = async (box: [number, number, number, number]) => sharp({ create: { width: 400, height: 600, channels: 3, background: "#f4f4f4" } }).composite([{ input: await sharp({ create: { width: box[2] - box[0], height: box[3] - box[1], channels: 3, background: "#3a2a20" } }).png().toBuffer(), left: box[0], top: box[1] }]).png().toBuffer();
const mem = () => { const index: Record<string, CacheEntry[]> = {}, docs = new Map<string, unknown>(); return { docs, io: { read: async () => index, note: async (e: CacheEntry) => { (index[e.key] ||= []).push(e); }, getDoc: async (k: string) => (docs.get(k) as { base64?: string }) ?? null, putDoc: async (k: string, d: unknown) => { docs.set(k, d); } } }; };
const net = (png: Buffer) => { const asked = { openai: 0, tripo: 0 }; const f = (async (u: string) => { const url = String(u); if (/api\.openai\.com/.test(url)) { asked.openai++; return new Response(JSON.stringify({ data: [{ b64_json: png.toString("base64") }] }), { status: 200 }); } if (/\/files$/.test(url)) return new Response(JSON.stringify({ data: { file_token: "tok" } }), { status: 200 }); asked.tripo++; return new Response(JSON.stringify({ code: 0, data: { task_id: "t" + asked.tripo } }), { status: 200 }); }) as unknown as typeof fetch; return { f, asked }; };
const lock = { styleId: "anime", engineArt: "toon" }, env = { OPENAI_API_KEY: "test", TRIPO_API_KEY: "test", PROMIS_FAL: "off" };

describe("the figure's picture is kept by style and subject", () => {
  it("the same hero in the same style is drawn once: the second making models from the kept picture and costs no drawing", async () => {
    const good = await pic([130, 60, 270, 560]), M = mem(), N = net(good), words = "a fox knight with a blue cape";
    const a = await startFigure({ provider: "tripoV31", hero: true }, "prompt", "", env, N.f, { pictures: figurePictures(lock, "character", words, "ada", env, { io: M.io }) });
    expect(N.asked.openai).toBe(1); expect(a.usd).toBeGreaterThan(0); expect(M.docs.size, "the picture that passed is kept").toBe(1);
    const b = await startFigure({ provider: "tripoV31", hero: true }, "prompt", "", env, N.f, { pictures: figurePictures(lock, "character", "A fox knight, with a blue cape!", "ada", env, { io: M.io }) });
    expect(N.asked.openai, "not drawn again").toBe(1); expect(b.usd).toBe(0); expect(b.note).toMatch(/cache/); expect(N.asked.tripo, "but modelled again").toBe(2); });

  it("another style, another subject or another creator is drawn anew; a refused picture is not kept; fresh and off draw anew", async () => {
    const good = await pic([130, 60, 270, 560]), lying = await pic([20, 250, 380, 330]), M = mem(), N = net(good), words = "a fox knight with a blue cape";
    const go = (l: typeof lock, w: string, who: string, e: Record<string, string> = env, o: { fresh?: boolean } = {}) => startFigure({ provider: "tripoV31", hero: true }, "prompt", "", e, N.f, { pictures: figurePictures(l, "character", w, who, e, { io: M.io, ...o }) });
    await go(lock, words, "ada"); expect(N.asked.openai).toBe(1);
    await go({ styleId: "pixel", engineArt: "toon" }, words, "ada"); expect(N.asked.openai, "another style").toBe(2);
    await go(lock, "a wolf mage with a red hood", "ada"); expect(N.asked.openai, "another subject").toBe(3);
    await go(lock, words, "bo"); expect(N.asked.openai, "another creator's hero is never taken").toBe(4);
    await go(lock, words, "ada", env, { fresh: true }); expect(N.asked.openai, "asked for another look").toBe(5);
    await go(lock, words, "ada", { ...env, PROMIS_PICTURE_CACHE: "off" }); expect(N.asked.openai, "switched off").toBe(6);
    expect(pictureKey(lock, "character", words)).not.toBe(pictureKey(lock, "creature", words));
    const M2 = mem(), N2 = net(lying); await startFigure({ provider: "tripoV31", hero: true }, "prompt", "", env, N2.f, { pictures: figurePictures(lock, "character", words, "ada", env, { io: M2.io }) }); expect(N2.asked.openai, "drawn twice by the gate").toBe(2); expect(M2.docs.size, "a refused picture is not kept").toBe(0); });
});
