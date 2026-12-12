// @ts-nocheck: the page is a stand-in (tests/harness/engine-env.mjs); the engine is the real bundle
/* Any rules, in a real world: a game put together from the creator's sentence stands in a world laid out from words, its people, stall,
   beds and beasts are there as things of the engine, and a scripted player finishes it with the world's own interact key. */
import { describe, it, expect } from "vitest";
import { planFor } from "./harness/see-world";
import { opsByRules, applyOps } from "@/lib/creation/world-agent";
import { loadEngine, advance, now, FakeRenderer } from "./harness/engine-env.mjs";

const quiet = () => { const w = console.warn, e = console.error; console.warn = () => {}; console.error = () => {}; return () => { console.warn = w; console.error = e; }; };
const flush = () => new Promise((r) => setTimeout(r, 0));
const tick = async (n, dt = 50) => { const R = FakeRenderer.last; for (let i = 0; i < n; i++) { advance(dt); R.loopFn(now()); if (i % 10 === 9) await flush(); } };
async function world(place, wish) { const E = await loadEngine(), { bp: bp0 } = planFor(place), a = applyOps(bp0, [], opsByRules(wish).ops), w = await E.kit.blueprintWorld(a.bp, {}); await tick(40); await flush(); const g = w.life && w.life.game, H = (x, z) => w.land.heightAt(x, z), go = async (x, z, n = 6) => { w.ctl.place(x, H(x, z) + 0.6, z, 0); await tick(n); }; return { w, g, go, script: a.bp.life.rules.script }; }

describe("a game from the creator's sentence, in a real world", () => {
  it("a cooking contest judged by a dragon: the ingredients, the fire and the judge stand in the world and the contest is won", async () => { const done = quiet(); try { const { g, go, script } = await world("a medieval walled town", "make a cooking contest judged by a dragon"); expect(script.genre).toBe("composed"); expect(g).toBeTruthy();
      const ents = () => g.core.entities(), by = (id) => ents().find((e) => e.id === id); expect(by("judge").kind).toBe("person"); expect(by("station").kind).toBe("stall"); expect(by("station").g).toBeTruthy(); expect(g.core.objective).toMatch(/Gather/);
      for (const id of ["ing1", "ing2", "ing3", "ing4"]) { const e = by(id); if (e) await go(e.x, e.z); } expect(g.core.state.gathered).toBe(4);
      { const s = by("station"); await go(s.x, s.z + 1.2); g.interact(); await tick(14); } expect(g.core.state.made).toBe(1); expect(g.core.state.stage).toBe(1);
      { const j = by("judge"); await go(j.x, j.z + 1.2); g.interact(); await tick(14); } expect(g.core.over).toBe("won"); } finally { done(); } }, 120000);
  it("herding: the sheep are beasts of the world, they come along, and the pen fills", async () => { const done = quiet(); try { const { g, go, script } = await world("a green valley with a village", "a game where I herd four sheep into the pen"); expect(script.genre).toBe("composed"); const herd = () => g.core.entities().filter((e) => e.tags.includes("herd")); expect(herd().length).toBe(4); expect(herd().every((e) => e.kind === "beast")).toBe(true);
      for (const e of herd()) { await go(e.x + 0.8, e.z, 4); g.interact(); await tick(4); } expect(herd().every((e) => !!e.follow)).toBe(true); const pen = g.core.zones.get("pen"); for (let k = 0; k < 45 && !g.core.over; k++) { await go(pen.x, pen.z, 20); } expect(g.core.over, JSON.stringify({ pen, hero: [g.core.zones.size, g.host.hero()], herd: herd().map((e) => [e.id, +e.x.toFixed(1), +e.z.toFixed(1), !!e.follow, e.alive]), st: g.core.state })).toBe("won"); } finally { done(); } }, 120000);
});
