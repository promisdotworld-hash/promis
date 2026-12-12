// @ts-nocheck
/* LIVE-FIX 5: every kit's world stands on the land its kit needs. Live test worlds were all the same island village with a harbour, stone
   lanterns and shrines (a haunted hospital in 45 houses by a harbour, a farm of 17 houses, a MOBA map with a village); a kart race "on a candy
   mountain" hung over a void because the free composer lays every land over one; and a building still waiting for its model stood as a bare
   grey box. Fails on the files before LIVE-FIX 5. */
import { describe, it, expect } from "vitest";
import * as THREE from "three";
import { planFor } from "./harness/see-world";
import { applyFrame } from "@/lib/visual/framing";
import { applyKit, pickKit } from "@/lib/kits";
import { kitLand } from "@/lib/kits/land";
import { loadEngine } from "./harness/engine-env.mjs";
import { tick } from "./harness/torture-walker.mjs";

const P = {
  kart: "a kart racing game on a candy mountain track with drifting, boost pads and item boxes, cartoon style",
  adventure: "a zelda-like adventure across a green valley with a sword hero, a village and an old ruined temple",
  anime: "an anime fighting game where two martial artists with energy blasts duel in a ruined arena on a floating rock above the clouds",
  obby: "a colourful obby parkour game in the sky with jumping platforms, moving blocks, lava floors and checkpoints",
  horde: "a zombie horde survival game where you hold out against waves in an abandoned gas station in the desert",
  western: "a wild west game in a frontier town with a saloon, a sheriff, outlaws and horses",
  farm: "a cosy farm game where you plant crops, raise chickens and cows and fix up an old barn",
  towers: "a tower defense game where goblins march down a winding road to attack a castle",
  royale: "a battle royale on a jungle island with a shrinking storm and loot crates",
  moba: "a moba with three lanes, towers, jungle camps and heroes with abilities",
  dungeon: "a dungeon crawler with traps, loot chests and a dragon boss deep underground",
  horror: "a horror game where you escape a haunted hospital at night while a monster hunts you",
};
const run = (w) => { const { bp } = planFor(w); const k = applyKit(applyFrame(bp, w), w); return { k, l: kitLand(k, w) }; };
const things = (bp) => [...(bp.structures ?? []), ...(bp.props ?? []), ...(bp.landmarks ?? [])];
const count = (bp, re) => things(bp).filter((t) => re.test(String(t.kind))).length;
const HOMES = /^(house|home|cottage|hut|inn|tavern)$/, SETTLED = /house|home|cottage|hut|inn|tavern|shop|stall|warehouse|pier|dock|jetty|quay|harbou?r|market|shrine|temple|pagoda|torii|lantern|banner/, FOREIGN = /shrine|temple|pagoda|torii/, WATER = /pier|dock|jetty|quay|harbou?r/;
const settleOf = (bp) => (bp.terrain?.format?.script?.settle ?? []).map((s) => s.kind);

describe("LIVE-FIX 5: every kit stands on its own land", () => {
  it("the kits that are their own place (kart, arena, obby, MOBA, tower defence) keep no village, harbour, lanterns or shrines", () => {
    for (const n of ["kart", "anime", "obby", "moba", "towers"]) { const { l } = run(P[n]); expect(l.kit, n).toBeTruthy(); expect(things(l).filter((t) => SETTLED.test(String(t.kind))).map((t) => t.kind), n).toEqual([]); expect(settleOf(l), n).toEqual([]); }
  });
  it("the western keeps its frontier town, and royale its places to loot, with no shrine or pier their words do not ask for", () => {
    for (const n of ["western", "royale"]) { const { k, l } = run(P[n]); expect(count(l, HOMES), n).toBe(count(k, HOMES)); expect(count(l, HOMES), n).toBeGreaterThan(5); expect(count(l, FOREIGN), n).toBe(0); expect(count(l, WATER), n).toBe(0); expect(settleOf(l), n).not.toContain("harbour"); }
  });
  it("the farm is a farmstead: its barn and a few homes, not a village of houses", () => {
    const { k, l } = run(P.farm); expect(count(k, HOMES)).toBeGreaterThan(5); expect(count(l, HOMES)).toBeLessThanOrEqual(3); expect(count(l, /barn/)).toBeGreaterThanOrEqual(1); expect(settleOf(l).every((s) => s === "farms")).toBe(true);
  });
  it("the haunted hospital stands alone: no village or harbour round it", () => {
    const { k, l } = run(P.horror); expect(l.kit).toBe("horror"); expect(count(k, HOMES)).toBeGreaterThan(5); expect(count(l, HOMES)).toBe(0); expect(count(l, WATER)).toBe(0); expect(settleOf(l)).toEqual([]); expect((l.paths ?? []).filter((p) => p.kind === "quay")).toEqual([]);
  });
  it("words that ask keep: a farm village keeps its houses, a western harbour its piers, a samurai town its shrine", () => {
    const fv = "a cosy farm game in a busy village with a market"; expect(count(run(fv).l, HOMES)).toBe(count(run(fv).k, HOMES));
    expect(kitLand({ kit: "western", mode: "outdoor", structures: [{ kind: "pier", family: "pier" }, { kind: "shrine", family: "shrine" }], props: [], landmarks: [], families: [], paths: [], terrain: {} }, "a wild west port town with docks and a samurai shrine").structures.map((t) => t.kind)).toEqual(["pier", "shrine"]);
  });
  it("an inside (the gas station, the dungeon) and the open adventure are left as planned; a dungeon crawler is the dungeon kit", () => {
    for (const n of ["horde", "dungeon", "adventure"]) { const { k, l } = run(P[n]); expect(l, n).toBe(k); }
    expect(pickKit(P.dungeon)?.id ?? run(P.dungeon).k.kit).toBe("dungeon");
  });
  it("a kart track on a candy mountain stands on ground; a sky course, a floating rock and a hollow tree still hang over the void", () => {
    const { l } = run(P.kart); expect(l.frame.edge).not.toBe("void"); expect(l.terrain.format.script.void).toBe(false); expect(l.terrain.format.kind).not.toBe("sky");
    expect(run(P.obby).l.frame.edge).toBe("void"); expect(run(P.anime).l.frame.edge).toBe("void");
    const tree = "a village inside a giant hollow tree"; expect(applyFrame(planFor(tree).bp, tree).frame.edge).toBe("void");
  });
});

describe("LIVE-FIX 5: a building still waiting for its model is never a bare grey box", () => {
  it("a waiting building stands as the world's own style's building or a block in the world's colours", async () => {
    const w0 = console.warn, e0 = console.error; console.warn = () => {}; console.error = () => {};
    try {
      const E = await loadEngine(), { bp } = planFor("a sci-fi research outpost on a desert plain"); const b = JSON.parse(JSON.stringify(bp));
      b.terrain.surface = { ...(b.terrain.surface ?? {}), standIn: "massing" }; let n = 0;
      for (const s of b.structures) if (/^(house|hall|tower|warehouse)$/.test(s.kind)) { s.asset = { route: "generate", prompt: s.kind, provider: "trellis", ref: `https://promis.world/none/${s.id}.glb`, status: "planned" }; n++; }
      expect(n).toBeGreaterThan(0);
      const w = await E.kit.blueprintWorld(b, {}); await tick(5); let grey = 0, seen = 0, stand = 0;
      for (const s of b.structures) { const o = w.objects.get(s.id); if (!o || !/^(house|hall|tower|warehouse)$/.test(s.kind)) continue; seen++; if (o.userData.standIn || o.userData.massing || o.userData.styleBuilding) stand++; o.traverse((q) => { if (q.isMesh && q.material && q.material.color && q.material.color.getHex() === 0x8d939c) grey++; }); }
      expect(seen).toBeGreaterThan(0); expect(stand).toBeGreaterThan(0); expect(grey).toBe(0);
    } finally { console.warn = w0; console.error = e0; }
  }, 60000);
});
