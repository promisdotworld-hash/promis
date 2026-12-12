// @ts-nocheck: the page is a stand-in (tests/harness/engine-env.mjs); the engine is the real bundle
/* POLISH-A, kit 3 (the anime arena fighter): the ultimate's cut-in shows the hero's own portrait (rendered once off the screen), the
   rival's strikes play through MOTION, touch and a gamepad can fight, and the arena is dressed by the world's style. Fails on the code
   before it: the cut-in was only speed lines, no portrait was ever drawn, the rival never played a motion, the arena read only the
   keyboard (on a phone its Hit button flew and the stick did not move the fighter; a pad's X and Y did nothing), and the arena had no
   style dressing beyond a tint. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { planFor } from "./harness/see-world";
import { loadEngine, advance, now, FakeRenderer } from "./harness/engine-env.mjs";
import { ARENA } from "@/lib/kits/anime-arena";
const quiet = () => { const w = console.warn, e = console.error; console.warn = () => {}; console.error = () => {}; return () => { console.warn = w; console.error = e; }; };
const flush = () => new Promise((r) => setTimeout(r, 0));
const tick = async (n, dt = 33) => { const R = FakeRenderer.last; for (let i = 0; i < n; i++) { advance(dt); R.loopFn(now()); if (i % 10 === 9) await flush(); } };
const key = (code, down = true) => globalThis.dispatchEvent({ type: down ? "keydown" : "keyup", code, target: {}, preventDefault() {} });
const src = fs.readFileSync("engine/src/99995c-arena-world.js", "utf8");

describe("POLISH-A: arena", () => {
  it("the hero's portrait is rendered at load and the ultimate's cut-in carries it; the rival strikes through MOTION; the arena is dressed", async () => { const done = quiet();
    try { const E = await loadEngine(), { bp: base } = planFor("a quiet valley"), bp = ARENA.apply(base, "an anime fight between two rival warriors on a shattered moon");
      const w = await E.kit.blueprintWorld(bp, {}); await tick(20); await flush(); const F = w.arenaFight; expect(!!F).toBe(true);
      expect(F.portrait && F.portrait.from).toBe("render"); expect(String(F.portrait.src)).toMatch(/^data:image\//);
      F.a.energy = F.a.maxEnergy; F.rival.wait = 9; key("KeyT"); await tick(2); key("KeyT", false); await tick(4);
      const cut = F.layer.events.find((e) => e.kind === "cutin"); expect(cut, "the ultimate shows a cut-in").toBeTruthy(); expect(cut.portrait).toBe(F.portrait.src); expect(cut.name).toBe(F.a.name);
      key("KeyT"); await tick(2); key("KeyT", false); await tick(120); /* skip it, let the match run */
      F.rival.wait = 0; F.a.x = 0; F.a.z = -1.2; F.b.x = 0; F.b.z = 0.3; await tick(200);
      const log = (F.rivalCtl && F.rivalCtl.motionLog) || []; expect(log.length, "the rival played motions").toBeGreaterThan(0); expect(log.some(([, a, n]) => /strike|heavy|launcher|airStrike|cast/.test(n)), JSON.stringify(log.slice(-6))).toBe(true);
      expect(F.dress.rim).toBe("pylons"); expect(F.meshes.dress.length).toBeGreaterThanOrEqual(8 * 2 + 4);
    } finally { done(); } }, 120000);
  it("the dressing follows the style: candy and gothic differ, low poly is flat shaded", async () => {
    const lib = new Function("THREE", fs.readFileSync("engine/src/9999s-dress.js", "utf8") + "\n" + src + "; return { pkArenaDressPlan };"), E = await loadEngine(), { pkArenaDressPlan } = lib(E.THREE || globalThis.THREE);
    const A = { kind: "temple" }, c = pkArenaDressPlan(A, { render: { style: "candy" } }), g = pkArenaDressPlan(A, { render: { style: "gothic" } }), lp = pkArenaDressPlan(A, { render: { style: "lowpoly" } }), plain = pkArenaDressPlan(A, {});
    expect(c.accent).not.toBe(g.accent); expect(lp.flat).toBe(true); expect(c.flat).toBe(false); expect(plain.accent).toBe("#d4382c"); expect(plain.rim).toBe("banners");
  });
  it("on a phone the arena has its own stick and fight buttons; a gamepad's X and Y are light and heavy", async () => { const done = quiet(), mm = globalThis.matchMedia;
    try { globalThis.matchMedia = (q) => ({ matches: /coarse/.test(q), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
      const E = await loadEngine(), { bp: base } = planFor("a quiet valley"), bp = ARENA.apply(base, "an anime fight between two rival warriors in a mountain temple");
      const w = await E.kit.blueprintWorld(bp, {}); await tick(20); await flush(); const F = w.arenaFight; expect(F.touch.on).toBe(true); expect(globalThis.__pkKitTouch).toBe(true);
      F.rival.wait = 99; F.a.x = 0; F.a.z = -1.2; F.b.x = 0; F.b.z = 0.3; const h0 = F.a.stats.hits;
      for (let i = 0; i < 3; i++) { F.touch.keys.add("KeyJ"); await tick(2); F.touch.keys.delete("KeyJ"); await tick(6); } expect(F.a.stats.hits, "the Light button lands").toBeGreaterThan(h0);
      F.b.x = 30; F.b.z = 30; await tick(30); const x0 = F.a.x, z0 = F.a.z; F.touch.stick.x = 1; await tick(20); F.touch.stick.x = 0; expect(Math.hypot(F.a.x - x0, F.a.z - z0), "the stick walks").toBeGreaterThan(1);
      const pm = (new Function(src + "; return PKF3_PADMAP;"))(); expect(pm[2]).toBe("KeyJ"); expect(pm[3]).toBe("KeyK"); expect(pm[0]).toBe("Space"); expect(pm[10]).toBeUndefined();
      for (const k of ["KeyJ", "KeyK", "ShiftLeft", "Space", "KeyL", "KeyU", "KeyT", "KeyI", "KeyO"]) expect(Object.values(pm), k).toContain(k);
      expect(fs.readFileSync("engine/src/99999-blueprint-world.js", "utf8")).toMatch(/padMap: PKF3_PADMAP/);
      F.remove(); expect(globalThis.__pkKitTouch).toBe(false);
    } finally { globalThis.matchMedia = mm; done(); } }, 120000);
});
