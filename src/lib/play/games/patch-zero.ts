import type { GameDef } from "../types";
/* PATCH//ZERO, as the authority sees it: numbers only. Changing balance is changing this file. */
export const PATCH_ZERO: GameDef = {
  id: "patch-zero", name: "PATCH//ZERO", currency: "scrap", points: "restoration", season: "s1",
  start: { currencies: { scrap: 40 }, items: {}, unlocked: ["smash", "shift", "restore"] },
  rift: { rooms: [4, 6], ttlSec: 3600, maxParty: 4, ticketsPerHour: 12, tolerance: 1,
    kinds: { fight: { w: 5, minSec: 25, foes: [3, 7], pay: [8, 16], points: 2 }, puzzle: { w: 2, minSec: 30, foes: [0, 2], pay: [6, 12], points: 3 }, cache: { w: 1, minSec: 10, foes: [0, 3], pay: [14, 24], points: 1 }, gauntlet: { w: 2, minSec: 35, foes: [5, 10], pay: [12, 20], points: 3 } },
    boss: { w: 0, minSec: 60, foes: [1, 1], pay: [40, 60], points: 10 },
    loot: [{ id: "core-shard", chance: 0.18 }, { id: "brass-gear", chance: 0.3 }, { id: "rift-crystal", chance: 0.1 }, { id: "colossus-heart", chance: 0.5, boss: true }] },
  recipes: {
    "module-gravity": { cost: { scrap: 120 }, uses: { "rift-crystal": 1 }, gives: { unlock: "module-gravity" }, max: 1 },
    "module-lightning": { cost: { scrap: 120 }, uses: { "core-shard": 2 }, gives: { unlock: "module-lightning" }, max: 1 },
    "module-fire": { cost: { scrap: 100 }, uses: { "brass-gear": 3 }, gives: { unlock: "module-fire" }, max: 1 },
    "module-ice": { cost: { scrap: 100 }, uses: { "core-shard": 1, "brass-gear": 1 }, gives: { unlock: "module-ice" }, max: 1 },
    "module-restoration": { cost: { scrap: 80 }, gives: { unlock: "module-restoration" }, max: 1 },
    "hammer-power": { cost: { scrap: 60 }, uses: { "brass-gear": 1 }, gives: { upgrade: "hammer-power" }, max: 5 },
    "hammer-reach": { cost: { scrap: 60 }, uses: { "core-shard": 1 }, gives: { upgrade: "hammer-reach" }, max: 3 },
    "double-jump": { cost: { scrap: 90 }, gives: { unlock: "double-jump" }, max: 1 },
    "air-dash": { cost: { scrap: 110 }, needs: ["double-jump"], gives: { unlock: "air-dash" }, max: 1 },
    "repair-kit": { cost: { scrap: 15 }, gives: { items: { "repair-kit": 1 } }, cooldownSec: 2 },
  },
  island: { half: 60, maxPlaced: 200, maxTrusted: 8,
    restorables: { "world-core": { cost: { scrap: 30 }, points: 10 }, "bridge-east": { cost: { scrap: 40 }, points: 6, needs: ["world-core"] }, "grove": { cost: { scrap: 25 }, points: 5, needs: ["world-core"] }, "workshop": { cost: { scrap: 60 }, points: 8, needs: ["world-core"] }, "east-land": { cost: { scrap: 90 }, points: 12, needs: ["bridge-east"] }, "waterfall": { cost: { scrap: 70 }, points: 8, needs: ["grove"] }, "old-gate": { cost: { scrap: 120 }, points: 15, needs: ["east-land"] } },
    structures: { house: { cost: { scrap: 50 }, max: 6 }, lantern: { cost: { scrap: 8 }, max: 40 }, tree: { cost: { scrap: 5 }, max: 80 }, trophy: { cost: { scrap: 30 }, max: 10 }, "foot-bridge": { cost: { scrap: 35 }, max: 6 } } },
  community: { id: "sky-city", name: "The Sky City", pointsPer: 0.1, maxPerGift: 500, milestones: [{ at: 2000, id: "bridges", name: "The bridges reconnect" }, { at: 8000, id: "market", name: "The market opens" }, { at: 20000, id: "portal", name: "The great portal wakes" }, { at: 50000, id: "spire", name: "The spire stands again" }] },
};
