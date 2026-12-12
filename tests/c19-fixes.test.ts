// @ts-nocheck
/* C19 2026-12-01: three faults from LOOK-G's renders. The clock tower's pendulum hung from under the dial, which reaches below the top deck, so
   it swung in the floor beneath; house floors read deep red (a dark brown plank under warm lamps, craft grain and the style grade); and a
   cosy house mystery picked the farm kit, so the HUD showed turnips and planting keys. "Cosy" is a mood, not a farm. */
import { describe, it, expect, beforeAll } from "vitest";
import { loadEngine } from "./harness/engine-env.mjs";
import { planFor } from "./harness/see-world";
import { tick } from "./harness/torture-walker.mjs";
import { applyFrame } from "@/lib/visual/framing";
import { applyKit, pickKit } from "@/lib/kits";
import { kitLand } from "@/lib/kits/land";
import { briefByRules } from "@/lib/creation/understand";
import { applyBlocks } from "@/lib/stage";

const HOUSE = "explore inside a cosy old family house with a living room, kitchen and bedrooms, solve the mystery of the missing cat";
const TOWER = "a steampunk city built inside a giant clock tower, with rotating gear platforms you climb, brass bridges between the floors, steam vents that launch you upward and a sky-pirate boss waiting at the top";
const bpOf = (w) => { const { bp } = planFor(w), k = kitLand(applyKit(applyFrame(bp, w), w), w), spec = briefByRules(w).spec; return applyBlocks(k, spec, w, 7).bp; };
let E; beforeAll(async () => { E = await loadEngine(); }, 120000);

describe("C19", () => {
  it("cosy is a mood: a cosy house mystery is no farm, a cosy farm still is", () => {
    expect(pickKit(HOUSE)?.id).not.toBe("farm");
    expect(briefByRules(HOUSE).kit).not.toBe("cozy-farm");
    expect(bpOf(HOUSE).kit).not.toBe("farm");
    expect(pickKit("a cozy farm on a turtle's back")?.id).toBe("farm");
    expect(pickKit("en mysig gård på en sköldpaddas rygg")?.id).toBe("farm");
  });

  it("the pendulum swings in the clock room, its bob above the top deck", async () => {
    const w = await E.kit.blueprintWorld(bpOf(TOWER), {}); await tick(4);
    let p = null; w.scene.traverse((o) => { if (o.name === "tower-pendulum") p = o; });
    expect(p).toBeTruthy(); expect(p.userData.bobY).toBeGreaterThan(p.userData.deck + 1); expect(p.position.y).toBeGreaterThan(p.userData.deck + 3);
  }, 160000);

  it("a plank floor keeps a natural wood tone", async () => {
    const tone = globalThis.bpwFloorTone;
    const hsl = (hex) => { const n = parseInt(hex.slice(1), 16), r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn; if (!d) return { h: 0, s: 0, l };
      const s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn), h = mx === r ? ((g - b) / d + (g < b ? 6 : 0)) / 6 : mx === g ? ((b - r) / d + 2) / 6 : ((r - g) / d + 4) / 6; return { h, s, l }; };
    for (const hex of ["#8a5a36", "#7a2010", "#a88560"]) { const h = hsl(tone(hex, "planks")); expect(h.h * 360).toBeGreaterThanOrEqual(23); expect(h.h * 360).toBeLessThanOrEqual(43); expect(h.s).toBeLessThanOrEqual(0.43); expect(h.l).toBeGreaterThanOrEqual(0.41); }
    expect(tone("#6d6a64", "flags")).toBe("#6d6a64");
  }, 60000);
});
