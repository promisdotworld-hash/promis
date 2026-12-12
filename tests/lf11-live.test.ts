// @ts-nocheck
/* LF11 + LF11b (2026-12-02): live, "a cozy cooking game where you run a tiny noodle cart on the back of a giant walking turtle ..." had
   (1) the made turtle as a statue on the grass, (2) the built-in rules quest card, the walk hint and the world's own clock running under the
   game's own code, (3) a critic that still said "the sunset deadline and the noodle cook are missing" and offered to pay for them. */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { loadEngine } from "./harness/engine-env.mjs";
import { matchClaims, factsOf } from "@/lib/review/index";

describe("LF11: a made creature carries the land", () => {
  it("the body's back sits under the walkable ground, its feet on the floor below, its rim out past the land's edge", async () => {
    await loadEngine(); const fit = globalThis.pkCarryFit;
    const script = { walking: { dir: 3.91, speed: 1.4 }, masses: [{ shape: "ellipse", x: 0, z: 0, rx: 104, rz: 90, y: 22 }, { shape: "blob", x: 57, z: 64, r: 39 }, { shape: "blob", x: -57, z: -64, r: 39 }] };
    const box = { len: 34, wid: 20.6, top: 13.5, bottom: -0.5 }; /* a turtle model: as long as two widths with its head and tail, about 14 tall */
    const topY = 27.5, floorY = 0, f = fit(script, box, topY, floorY);
    expect(f).toBeTruthy();
    expect(f.back).toBeLessThanOrEqual(topY); /* never above the ground the player stands on */
    expect(f.back).toBeGreaterThan(topY - 1.5); /* right under it: the body carries the land */
    expect(Math.abs(f.feet - floorY)).toBeLessThan(1.5); /* feet on the forest floor, never sunk through it (before: some 60 m) */
    const ext = Math.max(...script.masses.map((q) => Math.hypot(q.x, q.z) + Math.max(q.r || 0, q.rx || 0, q.rz || 0)));
    expect(f.scale * box.wid / 2).toBeGreaterThan(ext); /* the shell's rim shows past every part of the land */
    expect(f.scaleY).toBeLessThanOrEqual(f.scale); /* flattened to the height over the floor, never stretched */
  }, 120000);
  it("an old three-number fit (no floor) is never used: the carrier asks for the floor", () => {
    const src = readFileSync("engine/src/99997a7-walking.js", "utf8");
    expect(src).toMatch(/function pkCarryFit\(script, box, topY, floorY\)/);
    expect(src).toMatch(/pkCarryFit\(s, box, topY, floorY\)/);
    expect(src).toMatch(/m\.scale\.set\(fit\.scale, fit\.scaleY, fit\.scale\)/);
  });
});

describe("LF11: the game's own code owns the screen and the clock", () => {
  it("the rules quest card and the walk hint are among what steps aside", () => {
    const src = readFileSync("engine/src/99999k-play-api.js", "utf8"), hides = (src.match(/const PK_PLAY_HIDES = "([^;]*)";/) || [])[1] || "";
    expect(hides).toContain(".pk-rules");
    expect(hides).toContain('[data-k=\\"hint\\"]');
  });
  it("the world's rules game and its clock wait while the code runs", () => {
    expect(readFileSync("engine/src/99999g-rules.js", "utf8")).toMatch(/update\(dt, play\) \{[^}]*if \(globalThis\.__pkPlayHud\) return;/);
    expect(readFileSync("engine/src/99999b-world-life.js", "utf8")).toMatch(/st\.left != null && play && !globalThis\.__pkPlayHud/);
  });
});

describe("LF11: the critic counts what the game's code does", () => {
  it("a sunset deadline and who the player is are met by the code", () => {
    const bp = { size: 300, structures: [], props: [], landmarks: [], vegetation: [], regions: [], paths: [], terrain: { form: "hills", relief: 0.2 }, style: { time: "day", art: "toon", sky: ["#8ab", "#fda"] }, palette: {}, water: null, spawn: { x: 0, z: 0 }, effects: {}, codeSays: "noodle cart cook cooking chop boil serve spirits sunset deadline sun bar before the sun touches the trees" };
    const claims = [{ id: "c1", kind: "time", text: "sunset deadline", weight: 2, words: ["sunset", "deadline"] }, { id: "c2", kind: "hero", text: "the player is a noodle cart cook", weight: 2, words: ["noodle", "cart", "cook"] }];
    const vs = matchClaims(claims, factsOf(bp));
    expect(vs.map((v) => v.state)).toEqual(["met", "met"]);
  });
  it("a world whose code came after the last look is looked at again", () => {
    const src = readFileSync("src/lib/review/service.ts", "utf8");
    expect(src).toMatch(/codeNow && doc\.code !== codeNow\) doc = \{/);
    expect(src).toMatch(/!codeNow[\s\S]{0,200}?\/\* LF11/); /* C26: FIX-HERO added a design check between the two */
  });
});
