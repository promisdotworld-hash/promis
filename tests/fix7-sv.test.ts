/* Fixer F7 (third start): Swedish place words read as their recipe words. "ett godisrike med pepparkakshus" was handed to the free
   composer and hung in a void; "en by på ryggen av en jättelik val" was not a whale. Both now build the place the words name. */
import { describe, it, expect } from "vitest";
import { scriptByRules, againstWords, glossSv } from "@/lib/visual/worldscript-plan";

describe("fixer F7, Swedish places", () => {
  it("a Swedish candy kingdom is the candy kingdom, on ground, not a free shape in a void", () => {
    const s = scriptByRules("ett godisrike med pepparkakshus", 7);
    expect(s.void).toBeFalsy(); expect(s.look?.ground).toMatch(/^(sugar|biscuit)$/); expect(String(s.name)).not.toMatch(/^free:/);
    expect(againstWords(s, "ett godisrike med pepparkakshus")).toEqual([]);
  });
  it("a Swedish whale village is the back of a whale in the sea", () => {
    const w = "en by på ryggen av en jättelik val"; const s = scriptByRules(w, 3);
    expect(s.name).toBe("back"); expect(s.void).toBeFalsy(); expect(s.sea).toBe(0); expect(againstWords(s, w)).toEqual([]);
  });
  it("a Swedish desert canyon has its cut and river, on dry ground", () => {
    const w = "en ökenkanjon med en flod"; const s = scriptByRules(w, 5); expect(againstWords(s, w)).toEqual([]); expect(s.name).toMatch(/canyon/);
  });
  it("English sentences are left exactly as written", () => {
    for (const w of ["a village on the back of a giant whale", "a kart race through a candy kingdom", "a desert canyon with a river"]) expect(glossSv(w)).toBe(w);
  });
});
