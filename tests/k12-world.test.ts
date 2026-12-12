// @ts-nocheck
/* Front K12: kit 12, co-op horror, in a real world in the node engine. The kit is asked for by horror-game words (never by a place noun
   alone), the building stands off the day-lit land as a closed box, the hero starts inside it at the entry, the dark fog is the interior's
   (set inside, the land's own fog back outside), the floor holds him, E picks up a relic and E at the exit hands it in, C hides at a spot,
   F turns the flashlight off and on and the battery drains while it is on, the threat moves, lamps change only by the script, and R starts
   again after the end. Fails on the code before it: there was no horror kit and the world had no horror hook. */
import { describe, it, expect } from "vitest";
import { loadEngine } from "./harness/engine-env.mjs";
import { planFor } from "./harness/see-world";
import { tick, key } from "./harness/torture-walker.mjs";
import { HORROR } from "@/lib/kits/horror";
import { pickKit } from "@/lib/kits";

const quiet = async (f) => { const w0 = console.warn, e0 = console.error; console.warn = () => {}; console.error = () => {}; try { return await f(); } finally { console.warn = w0; console.error = e0; } };
const WORDS = "a haunted mansion where we collect relics before it finds us";
async function world(words = WORDS) { const bp = HORROR.apply(planFor(words).bp, words); const E = await loadEngine(); const w = await E.kit.blueprintWorld(bp, {}); await tick(10); return w; }
const press = async (c) => { key("keydown", c); key("keyup", c); await tick(2); };

describe("front K12: the horror kit in the world", () => {
  it("is picked by horror-game words and the brief, never by a place noun alone", () => {
    for (const w of [WORDS, "ett spökhus där vi samlar reliker innan det hittar oss", "escape the abandoned lab before the creature hears you", "a co-op horror game in a hospital"]) expect(pickKit(w)?.id, w).toBe("horror");
    for (const w of ["a haunted graveyard at the edge of town", "ett spökhus", "an old hospital on a hill", "a mansion with a big garden"]) expect(pickKit(w)?.id, w).not.toBe("horror");
    expect(pickKit("a quiet house", { brief: { kit: "horror" } })?.id).toBe("horror");
    expect(pickKit("a quiet house", { brief: { kit: "co-op-horror" } })?.id).toBe("horror");
  });

  it("stands the building off the land, starts the hero inside at the entry, fog only inside, and the floor holds him", async () => { await quiet(async () => {
    const w = await world(), K = w.horror; expect(K).toBeTruthy(); expect(w.bp.kit).toBe("horror"); const c = w.ctl, O = K.origin, H = K.horror, e = H.cells[H.entry];
    expect(Math.hypot(c.body.x - (O.x + e.x), c.body.z - (O.z + e.z))).toBeLessThan(1.5); expect(K.inBuilding()).toBe(true); expect(K.inside).toBe(true);
    expect(w.scene.fog && w.scene.fog.density).toBe(0.07);
    await tick(90); expect(c.body.y).toBeGreaterThan(O.y - 0.5); expect(K.inBuilding()).toBe(true); /* stood on the floor, not fell through */
    /* out on the land, the land's own fog is back and it is day */
    const sp = w.bp.spawn; c.place(sp.x, w.land.heightAt(sp.x, sp.z) + 0.5, sp.z, c.yaw); await tick(4); expect(K.inBuilding()).toBe(false); expect(K.inside).toBe(false); expect(w.scene.fog && w.scene.fog.density).not.toBe(0.07);
    expect(K.lamps.length).toBeGreaterThan(0); expect(K.light).toBeTruthy();
  }); }, 160000);

  it("E picks up a relic and hands it in at the exit; C hides; F and the battery; the threat moves; flicker is the script's; R starts again", async () => { await quiet(async () => {
    const w = await world(), K = w.horror, c = w.ctl, O = K.origin, S = () => K.sim, me = () => S().players[0];
    S().threats.forEach((t) => { t.x += 200; }); /* keep the threat away while the hands are tested */
    const q = S().items.find((i) => !i.key && i.weight === 1 && K.horror.cells[i.cell].y === 0);
    expect(q).toBeTruthy(); c.place(O.x + q.x, O.y + 0.05, O.z + q.z, c.yaw); await tick(3); await press("KeyE"); expect(me().carry).toBe(q.k);
    const x = K.horror.cells[K.horror.exit]; c.place(O.x + x.x, O.y + x.y + 0.05, O.z + x.z, c.yaw); await tick(3); const n0 = S().collected; await press("KeyE"); expect(S().collected).toBe(n0 + q.value); expect(me().carry).toBe(null);
    /* hide at a spot on this floor */ const h = K.horror.hides.find((i) => K.horror.cells[i.cell].y === 0); c.place(O.x + h.x + 0.5, O.y + 0.05, O.z + h.z, c.yaw); await tick(3); await press("KeyC"); expect(me().hidden).toBe(h.id); await tick(10); expect(Math.hypot(c.body.x - (O.x + h.x), c.body.z - (O.z + h.z))).toBeLessThan(0.3); await press("KeyC"); expect(me().hidden).toBe(null);
    /* the flashlight */ const b0 = me().battery; await tick(60); expect(me().battery).toBeLessThan(b0); await press("KeyF"); expect(me().light).toBe(false); const b1 = me().battery; await tick(60); expect(me().battery).toBe(b1); await press("KeyF"); expect(me().light).toBe(true);
    /* the threat walks */ S().threats.forEach((t) => { t.x -= 200; }); const t = S().threats[0], t0 = [t.x, t.z]; await tick(180); expect(Math.hypot(t.x - t0[0], t.z - t0[1])).toBeGreaterThan(1);
    /* lamps: with no flicker scripted every lit lamp is full */ S().threats.forEach((t) => { t.x += 200; t.state = "patrol"; }); S().flicker = []; await tick(2); for (const L of K.lamps) expect(L.light.intensity).toBe(1.2);
    expect(K.hudText()).toMatch(/of \d+/); expect(K.hudText()).toMatch(/left/); expect(K.hudText()).toMatch(/light/);
    S().over = true; const s0 = S(); await press("KeyR"); expect(S()).not.toBe(s0); expect(S().over).toBeFalsy();
  }); }, 160000);
});
