/* front W12: the chat switches the look: the words alone name the style when the understand step gave none, and the running world is built again in it */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { styleFromChat } from "@/lib/visual/style";
describe("the chat's style requests", () => {
  it("the owner's four requests each name a style", () => {
    expect(styleFromChat("make it cel-shaded")).toBeTruthy();
    expect(styleFromChat("mer realistiskt")).toBe("realistic");
    expect(styleFromChat("gör det i pixelstil")).toBe("pixel");
    expect(styleFromChat("darker and gothic")).toBe("gothic");
  });
  it("the director restyles from the words when the brief has no style, and rebuilds the running world for a new look", () => {
    const d = fs.readFileSync("src/lib/creation/director.ts", "utf8");
    expect(d).toMatch(/const sid = styleFromChat\(msg\)/);
    expect(d).toMatch(/a\.changed\.includes\("style"\) \? null/);
  });
  it("pixel art reads as flat colour with only a faint dither", () => {
    const a = fs.readFileSync("engine/src/32-art.js", "utf8"); const m = a.match(/if \(art == 1\)[^}]*\}/)?.[0] ?? "";
    expect(m).not.toMatch(/aBayer\(gl_FragCoord\.xy \/ 4\.0\) \* 0\.9/); const lv = +(m.match(/lv = ([\d.]+)/)?.[1] ?? 0); expect(lv).toBeGreaterThanOrEqual(8);
  });
});
