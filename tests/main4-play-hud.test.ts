// @ts-nocheck
/* MAIN 2026-12-01: live test of the first game an AI wrote itself (a clock tower climb) showed its own HUD under the built-in panels: the
   world's hearts, the tower's floor line and a second score sat on top of the game's own "Hour Sand" bar and floor line. A game whose own
   code runs owns the screen: the built-in panels step aside, and a world without code keeps them. */
import { describe, it, expect } from "vitest";
import { loadEngine } from "./harness/engine-env.mjs";
import { planFor } from "./harness/see-world";
import { tick } from "./harness/torture-walker.mjs";

describe("MAIN: a game's own code owns the screen", () => {
  it("the built-in panels step aside once the code runs, and come back for a world without code", async () => {
    const E = await loadEngine(), w = await E.kit.blueprintWorld(planFor("a quiet meadow with a few trees").bp, {}); await tick(4);
    expect(globalThis.__pkPlayHud).toBe(false);
    expect(globalThis.pkKitOwnsGoal()).toBe(false);
    const r = await globalThis.pkRunPlay(E.kit, w, "G.hud.text('t', 'Hour Sand 150');"); expect(r.ok).toBe(true);
    expect(globalThis.__pkPlayHud).toBe(true);
    expect(globalThis.pkKitOwnsGoal()).toBe(true);
    const bad = await globalThis.pkRunPlay(E.kit, w, "throw new Error('boom');"); expect(bad.ok).toBe(false);
    expect(globalThis.__pkPlayHud).toBe(false); /* code that failed to start leaves the built-in panels in place */
    const w2 = await E.kit.blueprintWorld(planFor("a quiet meadow with a few trees").bp, {}); await tick(4);
    expect(globalThis.__pkPlayHud).toBe(false);
  }, 120000);
});
