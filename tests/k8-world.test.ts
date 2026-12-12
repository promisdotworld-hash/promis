// @ts-nocheck
/* Front K8: kit 8, tower defence, in a real world in the node engine: the kit lays lanes, spots and the defended core, the world starts the
   hero beside the core under an angled camera, keys build on the nearest spot (1 to 5), upgrade (U), branch (B or N), aim (T), sell (X) and
   call the wave early (G), foes come down the lane and are drawn instanced (draw calls do not grow with the foes), a lost run ends with R to
   restart, and the HUD names the words' own foes. Fails on the code before it: there was no tower defence kit. */
import { describe, it, expect } from "vitest";
import { loadEngine } from "./harness/engine-env.mjs";
import { planFor } from "./harness/see-world";
import { tick, key } from "./harness/torture-walker.mjs";
import { TOWERS } from "@/lib/kits/towers";

const quiet = async (f) => { const w0 = console.warn, e0 = console.error; console.warn = () => {}; console.error = () => {}; try { return await f(); } finally { console.warn = w0; console.error = e0; } };
const WORDS = "defend the crystal from goblins in a canyon";
async function world(words = WORDS) { const bp = TOWERS.apply(planFor(words).bp, words); const E = await loadEngine(); const w = await E.kit.blueprintWorld(bp, {}); await tick(10); return w; }
const press = async (c) => { key("keydown", c); key("keyup", c); await tick(1); };

describe("front K8: the tower defence kit in a world", () => {
  it("builds, upgrades, branches, aims, sells and calls early by key; foes come and are drawn instanced", async () => { await quiet(async () => {
    const w = await world(), W = w.towers; expect(W).toBeTruthy(); expect(w.bp.kit).toBe("towers"); expect(w.bp.playMode.camera).toBe("iso");
    const S = () => W.sim, c = w.ctl, core = w.bp.towers.core;
    expect(Math.hypot(c.body.x - core.x, c.body.z - core.z)).toBeLessThan(8);
    const sp = S().spots[0]; c.place(sp.x, c.body.y + 0.5, sp.z, 0); await tick(2); W.selected = null;
    S().gold = 5000; await press("Digit1"); const tw = S().towers.find((t) => t.spot === sp.i && !t.gone); expect(tw).toBeTruthy(); expect(tw.kind).toBe("bolt");
    await press("KeyU"); expect(tw.tier).toBe(2); await press("KeyB"); expect(tw.tier).toBe(3); expect(tw.branch).toBe("a");
    const t0 = tw.target; await press("KeyT"); expect(tw.target).not.toBe(t0);
    expect(W.hudText()).toMatch(/goblins/);
    const w0 = S().wave; await press("KeyG"); expect(S().wave).toBeGreaterThan(w0);
    let most = 0, draws = new Set(); for (let k = 0; k < 900; k++) { await tick(1, 1000 / 60); most = Math.max(most, W.drawn.foes); if (W.drawn.foes > 0) draws.add(W.drawn.draws); }
    expect(most).toBeGreaterThan(0); expect(S().kills).toBeGreaterThan(0);
    const d0 = W.drawn.draws; for (let i = 0; i < 60; i++) S()._spawn(i % 4, 0, i * 0.5); await tick(2); expect(W.drawn.foes).toBeGreaterThan(40); expect(W.drawn.draws).toBe(d0); draws.add(W.drawn.draws); expect(draws.size).toBe(1);
    const g0 = S().gold; W.selected = { tower: tw.id }; await press("KeyX"); expect(tw.gone).toBe(true); expect(S().gold).toBeGreaterThan(g0);
  }); }, 170000);

  it("a lost run ends, and R starts it again", async () => { await quiet(async () => {
    const w = await world("hold the castle gate against waves of skeletons"), W = w.towers; expect(W.hudText()).toMatch(/skeletons/);
    W.sim.lives = 1; await press("KeyG"); let k = 0; while (!W.sim.over && k++ < 3000) await tick(1, 1000 / 30);
    expect(W.sim.over).toBe(true); expect(W.sim.summary().won).toBe(false);
    await press("KeyR"); await tick(2); expect(W.sim.over).toBe(false); expect(W.sim.wave).toBe(0); expect(W.sim.lives).toBe(20);
  }); }, 170000);
});
