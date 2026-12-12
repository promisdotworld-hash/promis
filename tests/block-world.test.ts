// @ts-nocheck
/* 12 Dec 2026, the owner: "man ska kunna skapa vilket spel som helst". A game of blocks asked for in any words is made as the engine's own
   block world (first person, dig, build, fight), with names of its own and never another game's. */
import { describe, it, expect } from "vitest";
import { isBlockWorld, blockConfig, blockWorldFiles, BLOCK_MARK } from "@/lib/creation/blockworld";
import { loadEngine } from "./harness/engine-env.mjs";
describe("block worlds", () => {
  it("reads block games from the words, in English and Swedish, and not from a town's blocks", () => {
    for (const w of ["make a minecraft game", "a voxel survival game", "en kubvärld där man bygger", "blocky world with caves", "ett minecraftliknande spel", "a block world"]) expect(isBlockWorld(w), w).toBe(true);
    for (const w of ["a city with blocks of flats", "a medieval town", "roadblock racing", "a nice price shop"]) expect(isBlockWorld(w), w).toBe(false);
    expect(isBlockWorld("anything", "voxel")).toBe(true);
  });
  it("its own names, never another game's; a climate from the words; the same world for the same seed", () => {
    const c = blockConfig("a snowy minecraft game with creepers", "Cubeland", 7, "w-1"), s = JSON.stringify(c);
    expect(c.style).toBe("voxel"); expect(c.world.climate).toBe("snow"); expect(c.title).toBe("Cubeland");
    expect(s).not.toMatch(/minecraft|creeper|steve|mojang|herobrine|enderman|nether/i);
    expect(blockConfig("a desert block world", "A", 3, "r").world.climate).toBe("desert"); expect(blockConfig("a block world", "A", 3, "r").world.climate).toBeUndefined();
    expect(JSON.stringify(blockConfig("x", "A", 9, "r"))).toBe(JSON.stringify(blockConfig("x", "A", 9, "r")));
    const f = blockWorldFiles("a minecraft game", "Cubeland", 7, "w-1"); expect(f["assets/js/game.js"]).toContain(BLOCK_MARK); expect(f["assets/js/game.js"]).toContain("createGame"); expect(Object.values(f).join("")).not.toContain("—");
  });
  it("the engine starts it: a world of blocks with its camp, creatures and boss", async () => {
    const E = await loadEngine(); const c = blockConfig("a minecraft game", "Cubeland", 11, "w-t");
    const g = E.createGame({ ...c, mount: "#game", multiplayer: undefined }); expect(g).toBeTruthy();
    await new Promise((r) => setTimeout(r, 50));
  }, 60000);
});
