// @ts-nocheck
/* Front K, round 1: the owner's example sentences end to end: the kit is picked, laid into the planned world, and the world builds and
   plays with it (places to find, solvable rooms, crags on land that has ground). Fails on the code before it: no kit existed. */
import { describe, it, expect } from "vitest";
import { loadEngine } from "./harness/engine-env.mjs";
import { planFor } from "./harness/see-world";
import { tick } from "./harness/torture-walker.mjs";
import { pickKit, applyKit, roomsSolvable } from "@/lib/kits";

const quiet = async (f) => { const w0 = console.warn, e0 = console.error; console.warn = () => {}; console.error = () => {}; try { return await f(); } finally { console.warn = w0; console.error = e0; } };
const SENTENCES = ["a floating island kingdom where I climb, glide and solve shrines", "ett svävande ö-rike där jag klättrar, glidflyger och löser helgedomar", "an adventure in a green valley with ruins to explore"];

describe("front K: the adventure kit from the owner's sentences", () => {
  for (const words of SENTENCES) it(words, async () => { await quiet(async () => {
    expect(pickKit(words)?.id).toBe("adventure");
    const bp = applyKit(planFor(words).bp, words); expect(bp.kit).toBe("adventure"); expect(bp.adventure.pois.length).toBeGreaterThan(1); expect(roomsSolvable(bp.adventure)).toBe(true);
    const sp = bp.spawn; for (const c of bp.adventure.crags || []) expect(Math.hypot(c.x - sp.x, c.z - sp.z)).toBeGreaterThan(c.r + 10);
    const E = await loadEngine(), w = await E.kit.blueprintWorld(bp, {}); await tick(20); expect(w.adventure).toBeTruthy(); expect(w.adventure.rooms.length).toBe(bp.adventure.rooms.length);
    const v = w.validate(); expect(v.ok, JSON.stringify(v).slice(0, 200)).toBe(true); expect(v.problems.length).toBe(0); }); }, 120000);
});
