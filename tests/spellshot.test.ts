import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { inspectGlb } from "@/lib/promis3d";
import { allAssets, BASES, GUILDS, HEROES, MAPS, VEHICLES, WEAPONS } from "@/games/spellshot/design";
import { referencePrompt, STYLES } from "@/lib/promis3d-style";

describe("Spellshot design", () => {
  it("has a full first roster with unique ids", () => {
    expect(HEROES.length).toBeGreaterThanOrEqual(12); expect(WEAPONS.length).toBeGreaterThanOrEqual(12); expect(VEHICLES.length).toBeGreaterThanOrEqual(5); expect(MAPS.length).toBeGreaterThanOrEqual(4);
    const ids = allAssets().map((a) => a.id); expect(new Set(ids).size).toBe(ids.length);
  });
  it("spreads the heroes over every guild and gives each a move and an ability", () => {
    for (const g of Object.keys(GUILDS)) expect(HEROES.filter((h) => h.guild === g).length).toBeGreaterThanOrEqual(3);
    for (const h of HEROES) { expect(h.move.length).toBeGreaterThan(2); expect(h.ability.length).toBeGreaterThan(10); expect(h.subject).toMatch(/A-pose/); }
  });
  it("builds every map from pieces that are in the plan", () => { const have = new Set(BASES.map((b) => b.id)); for (const m of MAPS) for (const b of m.bases) expect(have.has(b)).toBe(true); });
  it("names nothing that belongs to another game", () => {
    const text = JSON.stringify({ HEROES, WEAPONS, VEHICLES, MAPS, BASES, style: STYLES.spellshot }).toLowerCase();
    for (const word of ["fortnite", "nintendo", "zelda", "mario", "hyrule", "luigi", "bowser", "pokemon", "kirby", "overwatch", "minecraft"]) expect(text.includes(word)).toBe(false);
  });
  it("draws every asset in the Spellshot style, and every model said to exist is a real file", () => {
    for (const a of allAssets()) { expect(referencePrompt(a.subject, a.kind, STYLES.spellshot)).toContain("storybook"); if (a.status !== "planned") { const f = "public/games/spellshot/" + a.file + ".glb"; expect(fs.existsSync(f), f).toBe(true); const r = inspectGlb(fs.readFileSync(f)); expect(r.valid, a.id).toBe(true); expect(r.skins, a.id).toBe(a.kind === "character" ? 1 : 0); } }
  });
  it("plays only with its own models", async () => {
    // @ts-expect-error the game's configuration is plain JavaScript, shared with the engine
    const game = (await import("../engine/demos/spellshot.js")).default as { world: { dress: boolean; landmarks: { empty?: boolean }[]; biomes: { trees: string }[]; scenery: { model: string }[] }; player: { model: { url: string } }; monsters: Record<string, { model: { url: string } }>; weapons: Record<string, { model: { url: string } }>; vehicles: Record<string, { model: { url: string } }> };
    expect(game.world.dress).toBe(false); for (const l of game.world.landmarks) expect(l.empty).toBe(true); for (const b of game.world.biomes) expect(b.trees).toBe("none");
    const urls = [game.player.model.url, ...Object.values(game.monsters).map((m) => m.model.url), ...Object.values(game.weapons).map((w) => w.model.url), ...Object.values(game.vehicles).map((v) => v.model.url), ...game.world.scenery.map((x) => x.model)];
    for (const u of urls) { expect(u.startsWith("/games/spellshot/"), u).toBe(true); expect(fs.existsSync("public" + u), u).toBe(true); }
  });
});
