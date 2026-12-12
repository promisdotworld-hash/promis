// @ts-nocheck
/* Front K5: kit 5, the horde, in a real world in the node engine: the kit lays out an arena at the start (plants and buildings cleared, blocks
   on clear ground, the world's own foes taken out), the world runs the horde: foes come from the edge toward the hero, the weapons fire on
   their own and kill, gems are taken, a level-up shows three cards and a key picks one, the hero is kept inside the soft bound, death ends the
   run with coins saved, and the foes are drawn instanced (draw calls do not grow with the horde). Also the kit's words, place and registry.
   Fails on the code before it: there was no horde kit. */
import { describe, it, expect } from "vitest";
import { loadEngine } from "./harness/engine-env.mjs";
import { planFor } from "./harness/see-world";
import { tick, key } from "./harness/torture-walker.mjs";
import { HORDE, hordePlace, makeHorde } from "@/lib/kits/horde";

const quiet = async (f) => { const w0 = console.warn, e0 = console.error; console.warn = () => {}; console.error = () => {}; try { return await f(); } finally { console.warn = w0; console.error = e0; } };
const WORDS = "survive the zombie night in a neon city";
async function world(words = WORDS) { const bp = HORDE.apply(planFor(words).bp, words); const E = await loadEngine(); const w = await E.kit.blueprintWorld(bp, {}); await tick(10); return w; }

describe("front K5: the horde kit", () => {
  it("is asked for by its words, never by a place noun, and takes its foes from the place", () => {
    for (const w of ["survive the zombie night in a neon city", "överlev zombienatten i en neonstad", "hold out against endless slime hordes in a crystal cave", "a wave survival game"]) expect(HORDE.words.test(w)).toBe(true);
    for (const w of ["a neon city in the rain", "a crystal cave deep underground", "a sci-fi mining colony", "a graveyard at the edge of town"]) expect(HORDE.words.test(w)).toBe(false);
    expect(hordePlace("hold out against endless slime hordes in a crystal cave")).toBe("cave"); expect(hordePlace("överlev zombienatten i en neonstad")).toBe("city"); expect(hordePlace("survive the drones on a space station")).toBe("scifi");
  });

  it("lays an arena at the start: plants and buildings cleared, blocks clear of the start and of each other, no other foes", () => {
    const p = planFor(WORDS).bp, { horde: H, bp } = makeHorde(p, WORDS), sp = bp.spawn;
    expect(H.R).toBeGreaterThanOrEqual(30); expect(H.blocks.length).toBeGreaterThan(4);
    for (const b of H.blocks) { expect(Math.hypot(b.x - sp.x, b.z - sp.z)).toBeGreaterThan(8); for (const c of H.blocks) if (c !== b) expect(Math.hypot(b.x - c.x, b.z - c.z)).toBeGreaterThan(b.r + c.r); }
    for (const v of bp.vegetation || []) for (const s of v.spots || []) expect(Math.hypot(s[0] - sp.x, s[1] - sp.z)).toBeGreaterThan(H.R);
    for (const q of bp.structures) expect(Math.hypot(q.x - sp.x, q.z - sp.z)).toBeGreaterThan(H.R);
    expect((bp.life?.foes || []).length).toBe(0); expect(H.foeWord).toBe("zombies");
  });

  it("runs in a world: foes close in, weapons fire on their own and kill, gems are taken, a level-up card is picked by key, foes drawn instanced", async () => { await quiet(async () => {
    const w = await world(), H = w.horde; expect(H).toBeTruthy(); expect(w.bp.kit).toBe("horde"); const S = () => H.sim, sp = w.bp.spawn;
    expect(Math.hypot(w.ctl.body.x - sp.x, w.ctl.body.z - sp.z)).toBeLessThan(1.5);
    let seenPending = false, picked = null; S().hero.hp = S().hero.maxHp = 1e6;
    for (let k = 0; k < 4800 && !picked; k++) { await tick(1, 1000 / 60); if (S().pending && !seenPending) { seenPending = true; const lvl = S().level; key("keydown", "Digit1"); key("keyup", "Digit1"); await tick(1); picked = !S().pending && S().level === lvl ? S().weapons.length + Object.keys(S().passives).length : null; } }
    expect(S().t).toBeGreaterThan(10); expect(S().kills).toBeGreaterThan(5); expect(seenPending).toBe(true); expect(picked).toBeGreaterThan(1);
    expect(S().alive).toBeGreaterThan(5); expect(H.drawn.foes).toBe(S().alive); expect(H.drawn.draws).toBeLessThan(12);
    expect(H.hudText()).toMatch(/zombies/);
  }); }, 160000);

  it("keeps the hero inside the soft bound, and a death ends the run with coins kept for the next", async () => { await quiet(async () => {
    const w = await world(), H = w.horde, sp = w.bp.spawn, c = w.ctl; c.place(sp.x + H.horde.R + 12, c.body.y + 2, sp.z, 0); await tick(3);
    expect(Math.hypot(c.body.x - sp.x, c.body.z - sp.z)).toBeLessThanOrEqual(H.horde.R + 0.5);
    const coins0 = H.meta.coins; H.sim.hero.hp = 0.5; H.sim.hero.inv = 0; for (let i = 0; i < 12; i++) H.sim._spawn(0, c.body.x + 0.3, c.body.z); let k = 0; while (!H.sim.over && k++ < 300) await tick(1);
    expect(H.sim.over).toBe(true); expect(H.meta.coins).toBeGreaterThanOrEqual(coins0); key("keydown", "KeyR"); key("keyup", "KeyR"); await tick(2); expect(H.sim.over).toBe(false); expect(H.sim.t).toBeLessThan(1);
  }); }, 160000);
});
