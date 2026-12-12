import { describe, it, expect } from "vitest";
import { ProjectDNA, applyPatch, dnaImpact, GameSection } from "@/lib/dna";
import { fallbackDna } from "@/lib/fallback";

const game = { genre: "rpg", concept: "Islands and treasure", coreLoop: "Sail, explore, fight, upgrade", camera: "third-person", controls: { desktop: "WASD", touch: "Stick" }, rules: ["Ships sink at 0 hull"], objectives: ["Find the crown"], progression: "Ship tiers", rewards: "Gold", difficulty: "Gentle start", multiplayer: { enabled: true, players: 12, notes: "Rooms" }, audience: "Teens", devices: ["desktop", "mobile"], monetization: "Cosmetic sails", performance: "60 fps on a mid phone" };

describe("Game DNA", () => {
  it("keeps older projects without a game section loading", () => {
    const d = fallbackDna("A frog site");
    expect(ProjectDNA.parse(d).game).toBeUndefined();
  });
  it("is lenient: odd model answers fall back to defaults instead of failing a build", () => {
    const g = GameSection.parse({ ...game, genre: "space opera", camera: "sideways", devices: ["phone", "desktop", "desktop"], multiplayer: { enabled: "yes", players: 500 } });
    expect(g.genre).toBe("other"); expect(g.camera).toBe("third-person"); expect(g.devices).toEqual(["desktop"]); expect(g.multiplayer.players).toBe(1);
  });
  it("patches only the changed fields and reports what the change touches", () => {
    const d = ProjectDNA.parse({ ...fallbackDna("Pirates"), game });
    const next = applyPatch(d, { game: { difficulty: "Hard from the first island", multiplayer: { enabled: true, players: 20, notes: "Rooms of 20" } } });
    expect(next.game?.concept).toBe("Islands and treasure");
    expect(next.game?.multiplayer.players).toBe(20);
    expect(next.revision).toBe(d.revision + 1);
    expect(dnaImpact(d, next).map((x) => x.field).sort()).toEqual(["Difficulty", "Multiplayer"]);
  });
});
