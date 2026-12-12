/* Loop round 4, front G: the figure's picture is judged before the model is paid for. No provider is called: the artist is a stand-in. */
import { describe, it, expect } from "vitest";
import sharp from "sharp";
import fs from "node:fs";
import { gatedPicture, pictureNumbers, numbersFromPixels } from "@/lib/assets/picture-gate";
import { pictureGate } from "@/lib/assets/cast";

const pic = async (w: number, h: number, box: [number, number, number, number], bg = "#f4f4f4") => sharp({ create: { width: w, height: h, channels: 3, background: bg } }).composite([{ input: await sharp({ create: { width: box[2] - box[0], height: box[3] - box[1], channels: 3, background: "#3a2a20" } }).png().toBuffer(), left: box[0], top: box[1] }]).png().toBuffer();

describe("the figure's picture is judged before the model is paid for", () => {
  it("reads the picture: a standing figure on plain ground passes; one lying down, one cut by the edge and an empty picture do not", async () => {
    const good = await pic(400, 600, [130, 60, 270, 560]), lying = await pic(600, 400, [60, 150, 540, 260]), cut = await pic(400, 600, [0, 0, 400, 600], "#3a2a20"), empty = await pic(400, 600, [190, 290, 200, 300]);
    const g = await pictureNumbers(good); expect(g.cover).toBeGreaterThan(0.15); expect(g.edge).toBeLessThan(0.02); expect(pictureGate(g).ok).toBe(true);
    expect(pictureGate(await pictureNumbers(lying))).toMatchObject({ ok: false }); expect(pictureGate(await pictureNumbers(empty))).toMatchObject({ ok: false }); const c = await pictureNumbers(cut); expect(pictureGate(c).ok).toBe(false);
    /* a cut-out on a clear ground is read by what is not clear */
    const px = new Uint8Array(10 * 20 * 4); for (let y = 4; y < 18; y++) for (let x = 3; x < 7; x++) { const i = (y * 10 + x) * 4; px[i] = 200; px[i + 3] = 255; } const n = numbersFromPixels(px, 10, 20, 4); expect(n.box).toEqual([3, 4, 7, 18]); expect(n.edge).toBe(0); });

  it("a bad picture is drawn once more with the reason said, and the good second one is used; a good first one is drawn once", async () => {
    const good = await pic(400, 600, [130, 60, 270, 560]), lying = await pic(600, 400, [60, 150, 540, 260]); const prompts: string[] = [];
    const r = await gatedPicture(async (p) => { prompts.push(p); return prompts.length === 1 ? lying : good; }, "a knight", {}); expect(r.drawn).toBe(2); expect(r.ok).toBe(true); expect(r.png).toBe(good); expect(prompts[1]).toMatch(/refused: .*wider than tall|refused: .*height/); expect(prompts[1]).toMatch(/A-pose/);
    let n = 0; const one = await gatedPicture(async () => { n++; return good; }, "a knight", {}); expect(one.drawn).toBe(1); expect(n).toBe(1); expect(one.ok).toBe(true); });

  it("two bad pictures: the second is used and it is said; strict refuses before any model is paid for; off never looks", async () => {
    const lying = await pic(600, 400, [60, 150, 540, 260]); let n = 0; const draw = async () => { n++; return lying; };
    const r = await gatedPicture(draw, "a knight", {}); expect(r.ok).toBe(false); expect(r.drawn).toBe(2); expect(r.why).toMatch(/two pictures refused/);
    await expect(gatedPicture(draw, "a knight", { PROMIS_PICTURE_GATE: "strict" })).rejects.toThrow(/refused twice/); n = 0; const off = await gatedPicture(draw, "a knight", { PROMIS_PICTURE_GATE: "off" }); expect(off.drawn).toBe(1); expect(n).toBe(1); });

  it("the hero's picture goes through the gate before the model is started, and each drawing is counted in the cost", () => { const s = fs.readFileSync("src/lib/creation/fal3d.ts", "utf8");
    expect(s).toMatch(/gatedPicture\(\(p\) => openaiPicture\(p, env, f, \{ quality: pictureQ\(env, g\.hero\) \}[^)]*\), picturePrompt, env\)/); expect(s.indexOf("gatedPicture((p)")).toBeLessThan(s.indexOf("figureModel(fg, { png }, env, f)")); expect(s).toMatch(/usd: figurePictureUsd\(env, g\.hero\) \* drawn/); });
});
