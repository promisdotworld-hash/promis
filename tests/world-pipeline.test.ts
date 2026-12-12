import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { ProjectDNA, applyPatch } from "@/lib/dna";
import { fallbackDna } from "@/lib/fallback";
import { systemsFromText, worldForDesign, worldFromProject } from "@/lib/world-dna";
import { routeWorld } from "@/lib/world-router";

const game = { genre: "adventure", concept: "", coreLoop: "", camera: "third-person", controls: { desktop: "WASD", touch: "Stick" }, rules: [], objectives: [], progression: "", rewards: "", difficulty: "", multiplayer: { enabled: false, players: 1, notes: "" }, audience: "", devices: ["desktop"], monetization: "", performance: "" };
const dnaFor = (style: string, g: Partial<typeof game> = {}) => { const d = ProjectDNA.parse({ ...fallbackDna("A game"), game: { ...game, ...g } }); return { ...d, technical: { ...d.technical, kind: "game" as const, gameStyle: style as "adventure" } }; };

describe("requests name their systems", () => {
  it("in English and Swedish", () => {
    expect(systemsFromText("a fighting game like Smash Bros")).toContain("fighters");
    expect(systemsFromText("ett spel som Pokémon där man fångar varelser")).toContain("creatures");
    expect(systemsFromText("a crypto mining lab tycoon")).toContain("sim");
    expect(systemsFromText("en 3D-plattformare som Mario 64")).toContain("platformer");
    expect(systemsFromText("a cozy fishing game")).toEqual([]);
  });
});

describe("new games are routed by what they need", () => {
  const route = (style: string, prompt: string, g = {}) => { const w = worldForDesign(dnaFor(style, g), prompt); return routeWorld({ ...w, play: { ...w.play, signature: "" } }); };
  it("a Smash, Pokemon, Mario or tycoon request goes to the kit even if the model named a template", () => {
    for (const p of ["a Smash Bros brawl on floating islands", "catch creatures like Pokemon", "a Mario 64 style 3D platformer", "a crypto mining lab tycoon"]) expect(route("adventure", p).runtime, p).toBe("kit3d");
    expect(route("adventure", "an island", { genre: "tycoon" }).runtime).toBe("kit3d");
  });
  it("a road race with sports cars and a first-person shooter go to the kit, where the car, the road and the weapon in hand are; a kart race keeps its template", () => {
    for (const p of ["a street racing game with supercars at sunset", "ett racingspel med sportbilar runt en sjö", "a first-person shooter on an alien moon", "an fps arena"]) expect(route("adventure", p).runtime, p).toBe("kit3d");
    expect(route("adventure", "a kart race round an island").runtime).toBe("template3d");
  });
  it("a soulslike duel and a game about riding go to the kit, where the sword, the boss and the mount are", () => {
    for (const p of ["a soulslike duel against a stone giant", "a boss rush with a sword and a dodge roll", "ride a horse across the plains to a ruined tower", "ett spel där man kan rida över en äng"]) expect(route("adventure", p).runtime, p).toBe("kit3d");
  });
  it("a plain adventure keeps its template, and 2D stays 2D", () => {
    expect(route("adventure", "explore a haunted forest and fight its witch").runtime).toBe("template3d");
    expect(route("arcade2d", "a Mario-like 2D platformer").runtime).toBe("arcade2d");
  });
  it("the planned world is stored in Project DNA, survives a patch, and the game's code wins where it differs", () => {
    const d = dnaFor("free"), w = worldForDesign(d, "a crypto mining lab tycoon"), stored = ProjectDNA.parse({ ...d, world: w });
    expect((stored.world as { play: { systems: string[] } }).play.systems).toContain("sim");
    expect(applyPatch(stored, { game: { difficulty: "hard" } }).world).toBeTruthy();
    const now = worldFromProject(stored, { "assets/js/game.js": fs.readFileSync("engine/kit-demos/labs.js", "utf8") });
    expect(now.rendering.art).toBe("cinematic"); expect(now.play.systems).toContain("sim"); expect(now.production.runtime).toBe("kit3d");
  });
  it("the pipeline does it for every new game and tells the builder the systems", () => {
    const p = fs.readFileSync("src/lib/pipeline.ts", "utf8");
    expect(p).toContain("const world = worldForDesign(dna, input.prompt), route = routeWorld("); expect(p).toContain("FREE_RULES(kit, site) + systemsLine(dna.world)"); expect(p).toContain("Built with the Promis Kit (free) instead of the");
  });
});
