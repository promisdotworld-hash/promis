/* A drawn sheet is never exact. The first live sheets had cells "cut off at the edge" that were drawn again alone, which tripled the price
   of a thing. A cell is now read from a window wider than itself: a thing leaning over its line is kept whole, a neighbour's part is cleared,
   and only a thing that runs along the edge of what can be cut is drawn again. */
import { describe, it, expect } from "vitest";
import sharp from "sharp";
import { cutSheet, cellVerdict, sheetPrompt, sheetItemUsd } from "@/lib/assets/sheet";

const sheet = async () => sharp({ create: { width: 1024, height: 1024, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite([{ input: Buffer.from(`<svg width="1024" height="1024" xmlns="http://www.w3.org/2000/svg">
  <circle cx="256" cy="256" r="150" fill="#2255ff"/>
  <rect x="492" y="150" width="420" height="220" fill="#ff2222"/>
  <rect x="0" y="560" width="330" height="464" fill="#22aa22"/>
</svg>`), top: 0, left: 0 }]).png().toBuffer();
const reds = async (b: Buffer) => { const raw = await sharp(b).ensureAlpha().raw().toBuffer(); let n = 0; for (let i = 0; i < raw.length; i += 4) if (raw[i + 3] > 60 && raw[i] > 200 && raw[i + 2] < 90) n++; return n; };
const bounds = async (b: Buffer) => { const { data, info } = await sharp(b).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); let x0 = info.width, x1 = 0; for (let y = 0; y < info.height; y++) for (let x = 0; x < info.width; x++) if (data[(y * info.width + x) * 4 + 3] > 60) { if (x < x0) x0 = x; if (x > x1) x1 = x; } return { x0, x1, w: info.width }; };

describe("cutting a sheet", () => {
  it("keeps a thing that leans over its cell's line whole, clears it from the neighbour, and calls only real clipping clipped", async () => {
    const cells = await cutSheet(await sheet(), 4, { grid: 2 });
    expect(cells[3], "an empty cell").toBeNull();
    expect(await cellVerdict(cells[0]!)).toBe("ok"); expect(await reds(cells[0]!), "the neighbour's part is cleared from the first cell").toBe(0);
    expect(await cellVerdict(cells[1]!), "it crossed the line by 20 px: still whole, not drawn again").toBe("ok"); expect(await reds(cells[1]!)).toBeGreaterThan(20000);
    expect(await cellVerdict(cells[2]!), "cut by the picture's own edge").toBe("clipped");
    const b = await bounds(cells[1]!); expect(b.w).toBe(768); expect(b.x0).toBeGreaterThan(40); expect(b.x1).toBeLessThan(728); /* trimmed to the thing and set with a margin */
  });
  it("asks for room round every thing, and a full sheet is the cheap one", () => {
    expect(sheetPrompt(["a crate", "a lamp"], "toon", true)).toMatch(/about two thirds of the cell/); expect(sheetPrompt(["a"], "x", true)).toMatch(/nothing cut off by the picture's edge/);
    const per = (n: number, redraws = 0) => +(((0.07 + n * 0.02) + redraws * (0.07 + 0.02)) / n).toFixed(3);
    expect(sheetItemUsd(9, 0.07, 0.02)).toBeLessThan(0.03); expect([per(4), per(6), per(9)]).toEqual([0.038, 0.032, 0.028]); expect([per(4, 1), per(6, 1), per(9, 1)]).toEqual([0.06, 0.047, 0.038]);
  });
});
