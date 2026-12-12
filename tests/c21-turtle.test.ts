// @ts-nocheck
/* C21: LF9's leftovers. The walking turtle's legs read as four islets beside the shell, and the forest below only appeared after the made
   models had loaded (never, when their links failed). The legs and head now sit under the shell rim, just below it, and the drifting forest is
   made with the land, before any made model is awaited. */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { scriptByRules } from "@/lib/visual/worldscript-plan";

const WORDS = "a cozy cooking game where you run a tiny noodle cart on the back of a giant walking turtle and serve forest spirits before sunset";

describe("C21: the walking turtle is one body over a forest", () => {
  it("legs and head sit under the shell rim, just below it", () => {
    const s = scriptByRules(WORDS, 7), [shell, head, ...rest] = s.masses, legs = rest.slice(0, 4);
    expect(s.walking).toBeTruthy();
    const rx = shell.rx ?? shell.r, rz = shell.rz ?? shell.r, a = -(shell.rot ?? 0);
    for (const m of [head, ...legs]) { const lim = 1.2; /* head and legs reach a little past the rim, as a turtle's do, but their bodies overlap the shell */
      const dx = m.x - shell.x, dz = m.z - shell.z, lx = dx * Math.cos(a) - dz * Math.sin(a), lz = dx * Math.sin(a) + dz * Math.cos(a);
      expect(Math.hypot(lx / rx, lz / rz)).toBeLessThan(lim); /* the part's centre lies within (the head: just past) the shell's outline */
      expect(m.y).toBeGreaterThan(shell.y - 6); expect(m.y).toBeLessThan(shell.y);
    }
  });
  it("the forest below is made before the first made model is awaited", () => {
    const src = readFileSync("engine/src/99999-blueprint-world.js", "utf8"), early = src.indexOf("walkEarly = ww"), firstModel = src.indexOf("m = await kit.model(asset.ref"); /* the world's own things, placed after the land */
    expect(early).toBeGreaterThan(0); expect(firstModel).toBeGreaterThan(0); expect(early).toBeLessThan(firstModel);
  });
});
