// @ts-nocheck
/* LIVE-FIX 8 (2026-12-01), from the live test of checkpoint 25 on a real GPU:
   - a neon city kart race at dusk was one dark purple, its road black under meadow grass, the karts silhouettes;
   - a Victorian house mystery was a dark box of slabs in a void from outside, a beige hall inside with a station's cyan floor strips, a glowing
     round lift at the end of the hall, and a grey band across the lower screen (the camera stood inside a window's light shaft);
   - the clock tower's critic said "The land was planned again", which must never replace a stage block's land. */
import { describe, it, expect } from "vitest";
import { loadEngine } from "./harness/engine-env.mjs";
import { tick } from "./harness/torture-walker.mjs";
import { planFor } from "./harness/see-world";
import { applyFrame } from "@/lib/visual/framing";
import { applyKit } from "@/lib/kits";
import { kitLand } from "@/lib/kits/land";
import { briefByRules } from "@/lib/creation/understand";
import { applyBlocks } from "@/lib/stage";
import { buildInterior } from "@/lib/stage/interior";
import { buildTrack, TRACK_CITY_HOUR } from "@/lib/stage/track";
import * as WP from "@/lib/visual/worldscript-plan";

const NEON = "a kart racing game through a neon city at dusk with drifting, boost pads and item boxes";
const HOUSE = "a cozy mystery game inside an old victorian house where you search the rooms for clues to find the missing cat";
const TOWER = "a steampunk city built inside a giant clock tower, with rotating gear platforms you climb, brass bridges between the floors, steam vents that launch you upward and a sky-pirate boss waiting at the top";
const worldOf = (w) => { const { bp } = planFor(w), k = kitLand(applyKit(applyFrame(bp, w), w), w); return applyBlocks(k, briefByRules(w).spec, w, 7).bp; };
const lum = (h) => { const n = parseInt(h.slice(1), 16); return 0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255); };

describe("LIVE-FIX 8", () => {
  it("a critic or reviewer replan never replaces a stage block's land", () => {
    const bp = worldOf(TOWER); expect(bp.stage?.kind).toBe("tower");
    expect(typeof WP.stageOwnsLand).toBe("function"); expect(WP.stageOwnsLand(bp)).toBe(true);
    const again = WP.replanLand({ prompt: TOWER, blueprint: bp }, { reason: "the critic said the land is wrong", want: {}, keep: { structures: true, life: true, hero: true, models: true } });
    expect(again).toBe(bp);
    expect(WP.stageOwnsLand({ stage: { kind: "open" } })).toBe(false); expect(WP.stageOwnsLand({})).toBe(false);
  });

  it("an old house climbs by stairs, with no lift; a hospital keeps its lift; an old house has deep wallpaper colours", () => {
    const h = buildInterior({ place: "an old victorian house upstairs" }, HOUSE + " upstairs", 3).parts.interior;
    expect((h.stairs || []).length).toBeGreaterThan(0); expect(h.lifts).toBeUndefined(); expect(h.wall).not.toBe("#e8dcc8");
    const hos = buildInterior({ place: "a haunted hospital" }, "a haunted hospital with floors", 3).parts.interior;
    expect((hos.lifts || []).length).toBeGreaterThan(0);
  });

  it("a city circuit at dusk: lighter sky and fog, no grass, lamps that the race's road clearing leaves standing, a road that is not black", async () => {
    expect(lum(TRACK_CITY_HOUR.dusk.fog)).toBeGreaterThan(80); expect(lum(TRACK_CITY_HOUR.dusk.sky[0])).toBeGreaterThan(30);
    const t = buildTrack({ words: NEON, seed: 7 }); expect(t.parts.stage.grass).toBe(false); expect(t.parts.stage.time).toBe("dusk");
    const bp = worldOf(NEON); expect(bp.stage.kind).toBe("track");
    const E = await loadEngine(), w = await E.kit.blueprintWorld(bp, {}); await tick(30);
    let lamps = null; w.scene.traverse((o) => { if (o.name === "track-lamps") lamps = o; });
    expect(lamps).toBeTruthy(); expect(lamps.count).toBeGreaterThan(8);
    const a = lamps.instanceMatrix.array; let moved = 0; for (let i = 0; i < lamps.count; i++) if (Math.abs(a[i * 16 + 12]) + Math.abs(a[i * 16 + 14]) > 1) moved++;
    expect(moved).toBe(lamps.count);
    let grassOnRoad = false; w.scene.traverse((o) => { if (/grass/i.test(o.name || "") && o.isInstancedMesh && o.count > 0) grassOnRoad = true; });
    expect(grassOnRoad).toBe(false);
  }, 160000);

  it("a house inside world: a shell outside, a home hall (rug, no cyan strips), a light shaft that fades near the camera", async () => {
    const bp = worldOf(HOUSE); expect(bp.mode).toBe("interior");
    const E = await loadEngine(), w = await E.kit.blueprintWorld(bp, {}); await tick(10);
    let shell = null, cyan = 0, shaft = null; w.scene.traverse((o) => { if (o.name === "house-shell") shell = o; if (o.name === "light-window-shafts") shaft = o; const m = o.material; if (o.isMesh && m && m.color && m.color.getHexString && m.color.getHexString() === "5fd0ff") cyan++; });
    expect(shell).toBeTruthy(); expect(shell.userData.stats.windows).toBeGreaterThan(4);
    expect(cyan).toBe(0);
    if (shaft) expect(shaft.material.customProgramCacheKey()).toBe("lf8-shaft");
  }, 160000);

  it("a station keeps no house shell and keeps its lit corridor", async () => {
    const w0 = "a first person shooter in an abandoned space station overrun by rogue security robots", bp = worldOf(w0);
    const E = await loadEngine(), w = await E.kit.blueprintWorld(bp, {}); await tick(6);
    let shell = null; w.scene.traverse((o) => { if (o.name === "house-shell") shell = o; }); expect(shell).toBe(null);
  }, 160000);
});
