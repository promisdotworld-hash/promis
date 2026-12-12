// @ts-nocheck
/* Fixer 6, from the owner's recordings of 29 Nov 2026 ("a kart race through a candy kingdom"): "it flickers like crazy already before it even
   started; when the generation starts a black rectangular box appears in the left corner then disappears fast; it also flickers while everything
   generates". Frames 120 to 156 of the first recording: the bare staging stage (grey sky over green) and the Lab's dark backdrop took turns, once
   per new version of the world, because each version remounted the world's frame; and the hidden play-test frame (960 by 600, top left) showed
   over the backdrop whenever no world frame covered it. Fails on the code before the fix: there was no frame stack, the preview was remounted per
   version (key={vkey}), and the hidden frames were drawn at full opacity. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { stackDoc, stackReady, stackTick, saysReady, covered, FADE_MS, HOLD_MAX_MS } from "@/components/lab/frame-stack";

describe("the world never blinks while it is made", () => {
  it("a new version waits hidden on top until it has drawn, the old one stays; at no moment is nothing shown", () => {
    let L = stackDoc([], "a", "<doc a>", 0); expect(L).toHaveLength(1); expect(L[0].shown).toBe(true);
    const seen: boolean[] = [];
    L = stackDoc(L, "b", "<doc b>", 100); seen.push(covered(L)); expect(L.map((l) => [l.key, l.shown])).toEqual([["a", true], ["b", false]]);
    for (let t = 100; t < 1500; t += 50) { L = stackTick(L, t); seen.push(covered(L)); } expect(L.map((l) => l.key)).toEqual(["a", "b"]); /* still waiting: the old world is what is seen */
    L = stackReady(L, "b", 1500); seen.push(covered(L)); expect(L[1].shown).toBe(true);
    L = stackTick(L, 1500 + FADE_MS / 2); seen.push(covered(L)); expect(L).toHaveLength(2); /* both while it fades in */
    L = stackTick(L, 1500 + FADE_MS + 1); seen.push(covered(L)); expect(L.map((l) => l.key)).toEqual(["b"]);
    expect(seen.every(Boolean)).toBe(true);
  });
  it("a frame that never says it is ready is shown in time; a third version replaces the one still waiting; the same document is not reloaded", () => {
    let L = stackDoc(stackDoc([], "a", "x", 0), "b", "y", 0); L = stackDoc(L, "c", "z", 10); expect(L.map((l) => l.key)).toEqual(["a", "c"]);
    expect(stackDoc(L, "c", "z", 20)).toBe(L);
    L = stackTick(L, HOLD_MAX_MS + 20); expect(L.find((l) => l.key === "c").shown).toBe(true);
    expect(saysReady({ type: "promis-construct", event: "WORLD_INITIALIZED" })).toBe(true); expect(saysReady({ type: "promis-world-ready" })).toBe(true); expect(saysReady({ type: "promis-camera-mode" })).toBe(false); expect(saysReady(null)).toBe(false);
  });
  it("the Lab keeps one preview for the project and lets the stack swap versions; hidden test frames are never seen", () => {
    const lab = fs.readFileSync("src/components/lab/Lab.tsx", "utf8"), views = fs.readFileSync("src/components/lab/Views.tsx", "utf8");
    expect(lab).toContain("<Preview key={id} id={id}"); expect(lab).not.toContain("<Preview key={vkey}");
    expect(views).toContain("stackDoc(l, fkey, doc, Date.now())"); expect(views).toMatch(/opacity: l\.shown \? 1 : 0/); expect(views).not.toMatch(/<iframe ref=\{frame\} key=\{`\$\{current\}/);
    for (const f of ["src/components/lab/Playtest.tsx", "src/components/lab/Review.tsx"]) { const s = fs.readFileSync(f, "utf8"); expect(s).toContain("style={{ opacity: 0.01 }} data-hidden-frame"); }
  });
});
