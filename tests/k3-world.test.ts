// @ts-nocheck: the page is a stand-in (tests/harness/engine-env.mjs); the engine is the real bundle
/* Front K3: the anime arena fighter in a real world. Before it, a world with kit "anime-arena" had no arena, no rival and no match. */
import { describe, it, expect } from "vitest";
import { planFor } from "./harness/see-world";
import { loadEngine, advance, now, FakeRenderer } from "./harness/engine-env.mjs";
import { ARENA } from "@/lib/kits/anime-arena";
const quiet = () => { const w = console.warn, e = console.error; console.warn = () => {}; console.error = () => {}; return () => { console.warn = w; console.error = e; }; };
const flush = () => new Promise((r) => setTimeout(r, 0));
const tick = async (n, dt = 33) => { const R = FakeRenderer.last; for (let i = 0; i < n; i++) { advance(dt); R.loopFn(now()); if (i % 10 === 9) await flush(); } };
const key = (code, down = true) => globalThis.dispatchEvent({ type: down ? "keydown" : "keyup", code, target: {}, preventDefault() {} });

describe("the anime arena fighter in a real world", () => {
  it("the arena stands, the rival fights back, keys swing, the camera is the arena's, and props break", async () => { const done = quiet();
    try { const E = await loadEngine(), { bp: base } = planFor("a quiet valley"), bp = ARENA.apply(base, "an anime fight between two rival warriors on a shattered moon");
      const w = await E.kit.blueprintWorld(bp, {}); await tick(20); await flush();
      const F = w.arenaFight; expect(!!F, "the arena world runs").toBe(true); expect(F.match.props.list.length).toBeGreaterThan(5); expect(w.ctl.camOwned).toBe(true);
      const M = F.match, a = F.a, b = F.b; a.x = 0; a.z = -1.2; b.x = 0; b.z = 0.3; F.rival.wait = 9; /* hold the rival a moment */
      for (let i = 0; i < 3; i++) { key("KeyJ"); await tick(2); key("KeyJ", false); await tick(6); }
      expect(a.stats.hits, "J swings and lands").toBeGreaterThanOrEqual(2); expect(b.hp).toBeLessThan(b.maxHp);
      F.rival.wait = 0; const hp0 = a.hp; await tick(240); expect(a.hp, "the rival fights back").toBeLessThan(hp0);
      const cam = w.camera.position, dA = Math.hypot(cam.x - (F.origin.x + a.x), cam.z - (F.origin.z + a.z)); expect(dA).toBeLessThan(14);
      const p = M.props.list[0]; M.props.hit(p.id, 9999); await tick(2); expect(F.meshes.props.get(p.id).visible).toBe(false);
    } finally { done(); } }, 120000);
});
