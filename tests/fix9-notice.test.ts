// @ts-nocheck: the page is a stand-in (tests/harness/engine-env.mjs); the engine is the real bundle
/* Fixer 9. Notices are plain words, without internal ids, never the same line twice; what the watch sees over the first seconds is the engine's
   fault, logged, not put in front of the creator; and an animal lives from the first frame, stand-in or made model.
   Live: "Checked as it opened, still not right: 8 of 8 animals stand still: f-sand-skitter-7, f-sand-skitter-6, f-sand-skitter-1." */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { plainLine, noticeLines } from "@/components/lab/notice-text";
import { planFor } from "./harness/see-world";
import { loadEngine, advance, now, FakeRenderer } from "./harness/engine-env.mjs";

const quiet = () => { const w = console.warn, e = console.error; console.warn = () => {}; console.error = () => {}; return () => { console.warn = w; console.error = e; }; };
const flush = () => new Promise((r) => setTimeout(r, 0));
const tick = async (n, dt = 50) => { const R = FakeRenderer.last; for (let i = 0; i < n; i++) { advance(dt); R.loopFn(now()); if (i % 10 === 9) await flush(); } };

describe("fixer 9: notices and living things", () => {
  it("a fault line loses its ids and keeps its meaning", () => {
    expect(plainLine("8 of 8 animals stand still: f-sand-skitter-7, f-sand-skitter-6, f-sand-skitter-1")).toBe("8 of 8 animals stand still");
    expect(plainLine("8 of 8 animals stand still (f-sand-skitter-7, f-sand-skitter-6)")).toBe("8 of 8 animals stand still");
    expect(plainLine("kl-1 brought from 7.2 m to 3.5 m")).toBe("a thing brought from 7.2 m to 3.5 m");
    expect(plainLine("a sci-fi dome stands in a well-lit square")).toBe("a sci-fi dome stands in a well-lit square");
    const shown = new Set(["the bridge is under water"]);
    expect(noticeLines(["the bridge is under water", "x-1 is too big: s3-n22", "x-1 is too big: s3-n22", 4], shown)).toEqual(["a thing is too big"]);
  });

  it("the watch keeps its faults to the engine log; the creator's list is unchanged by it", () => {
    const src = fs.readFileSync("engine/src/99998q-first-minute.js", "utf8");
    expect(src).toMatch(/rep\.engine = Object\.values\(rep\.checks\)/);
    expect(src).not.toMatch(/rep\.left = \[\.\.\.rep\.left, \.\.\.w\.left\]; send\(rep\); \}\s*\);/);
    const ui = fs.readFileSync("src/components/lab/Creator.tsx", "utf8"); expect(ui).toMatch(/noticeLines\(/);
  });

  it("a stand-in animal set down in the world moves from the first seconds, before any model is made", async () => { const done = quiet();
    try { const E = await loadEngine(), { bp } = planFor("a sci-fi mining colony on a red alien planet");
      bp.props = [...(bp.props || []), { id: "f-sand-skitter-1", kind: "sand skitter creature", x: bp.spawn.x + 6, z: bp.spawn.z + 6, size: 1.2, asset: { route: "generate", ref: "", status: "pending", prompt: "a sand skitter, a small desert creature" } }];
      const w = await E.kit.blueprintWorld(bp, {}); await tick(10);
      const B = (w.beasts || []).find((q) => q.id === "f-sand-skitter-1"); expect(B, "the stand-in animal has a life").toBeTruthy();
      const pr = new Promise((r) => w.firstMinuteWatch({ frames: 80 }, r)); await tick(120); /* the world keeps running while the watch looks, as on a page */ const rep = await pr; expect(rep.checks.alive.faults.filter((f) => /stand still/.test(f))).toEqual([]);
      expect(rep.left).toEqual([]);
    } finally { done(); } }, 120000);
});
