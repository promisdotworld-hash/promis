// @ts-nocheck
/* 12 Dec 2026: worlds that look like their words. A degen world gets candle charts and coins, a japanese one bamboo, gates and a shrine,
   a volcanic one a smoking cone, lava you can see and charred leaves, autumn turns the leaves, and a night is lit enough to see.
   Fails on the code before it: none of these existed (moodOf had no theme, the engine had no dress for one). */
import { describe, it, expect } from "vitest";
import { loadEngine } from "./harness/engine-env.mjs";
import { planFor } from "./harness/see-world";
import { tick } from "./harness/torture-walker.mjs";
import { moodOf, climateOf } from "@/lib/creation/space";

const quiet = async (f) => { const w0 = console.warn, e0 = console.error; console.warn = () => {}; console.error = () => {}; try { return await f(); } finally { console.warn = w0; console.error = e0; } };
const world = async (words, extra) => { const bp = { ...planFor(words).bp, ...extra }, E = await loadEngine(); const w = await quiet(() => E.kit.blueprintWorld(bp, {})); await tick(10); return { w, bp }; };

describe("world themes from the words", () => {
  it("moodOf names the theme, the sky and the leaves", () => {
    expect(moodOf("a degen crypto city of meme coins").theme).toBe("crypto");
    expect(moodOf("a misty japanese bamboo forest with shrines").theme).toBe("japan");
    expect(moodOf("A fire mage adventure through a volcanic hellscape with lava rivers").theme).toBe("volcano");
    const v = moodOf("a volcanic hellscape with lava rivers and ash falling from a red sky"); expect(v.time).toBe("dusk"); expect(v.sky?.[1]).toBe("#ff4a1a"); expect(v.foliage?.[0]).toBe("#4a3a30");
    expect(moodOf("an autumn forest at harvest").foliage?.[0]).toBe("#d9762e");
    expect(moodOf("a quiet meadow").theme).toBeUndefined();
    expect(climateOf("lava fields").ground).toBe("lavarock");
  });
  it("a crypto world is dressed in candle charts, coins and neon rings on the land, never on the start", async () => {
    const { w, bp } = await world("a degen crypto world at night", { theme: "crypto" }); const d = w.themeDress; expect(d && d.root).toBeTruthy(); expect(d.coins).toBeGreaterThan(10);
    const sp = bp.spawn || { x: 0, z: 0 }; let near = 0; d.root.traverse((m) => { if (m.isMesh && Math.hypot(m.position.x - sp.x, m.position.z - sp.z) < 7) near++; }); expect(near).toBe(0);
  });
  it("a japanese world has bamboo groves, red gates and a shrine", async () => {
    const { w } = await world("a misty japanese bamboo forest with shrines", { theme: "japan" }); const d = w.themeDress; expect(d && d.root).toBeTruthy(); expect(d.bamboo).toBeGreaterThan(40);
    let inst = 0; d.root.traverse((m) => { if (m.isInstancedMesh) inst++; }); expect(inst).toBeGreaterThanOrEqual(2);
  });
  it("a volcanic world has a cone with a lit crater beyond the land, ahead of the hero", async () => {
    const { w, bp } = await world("a volcanic hellscape with lava rivers", { theme: "volcano" }); const d = w.themeDress; expect(d && d.cone).toBeTruthy();
    const sp = bp.spawn || { x: 0, z: 0, yaw: 0 }, [cx, cz] = d.cone; expect(Math.hypot(cx - sp.x, cz - sp.z)).toBeGreaterThan((bp.size || 240) / 2);
    const fwd = Math.sin(+sp.yaw || 0) * (cx - sp.x) + Math.cos(+sp.yaw || 0) * (cz - sp.z); expect(fwd).toBeGreaterThan(0);
  });
  it("leaves turn to the season's colour and a night gets its moonlight", async () => {
    const { w } = await world("an autumn forest", { leafTint: ["#d9762e", "#a8461f"] }); expect(w.leafTint).toBeTruthy(); w.leafTint.pass(); expect(w.leafTint.tinted).toBeGreaterThan(0);
    const g = globalThis.__pkTest; expect(typeof g.nightFill).toBe("function");
  });
});
