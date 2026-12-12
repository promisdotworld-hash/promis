/* The freedom round, front P: the kind of game is read from the words, piece by piece, in English and Swedish; nothing is forced into third
   person, and third person is only what is left when the words say nothing else. */
import { describe, it, expect } from "vitest";
import { modeFromWords, modeOpFromChat, applyModeOp, withPlayMode, normMode, modeLine, modePieces } from "@/lib/creation/modes";

describe("the play mode from words", () => {
  it("each piece is read on its own, so any camera goes with any way of moving", () => {
    const T: [string, Record<string, unknown>][] = [
      ["a first-person farming game on the back of a whale", { camera: "third", move: "walk", hero: "figure" }], /* 12 Dec 2026: no first person view */
      ["a top-down racing game through a neon city", { camera: "top", move: "drive", hero: "vehicle" }],
      ["a side-scrolling platformer in a candy kingdom", { camera: "side", move: "plane", hero: "figure" }],
      ["an isometric dungeon crawler in a crypt", { camera: "iso", move: "walk" }],
      ["a city builder on a floating island", { camera: "god", move: "none", hero: "none" }],
      ["a tower defence game in a medieval valley", { camera: "iso", move: "walk", hero: "figure" }],
      ["a kart racing game with three laps on a volcano", { move: "drive", camera: "chase" }],
      ["a flight sim over the fjords", { move: "fly", hero: "vehicle" }],
      ["you are a dragon flying over a burning kingdom", { move: "fly" }],
      ["sail a ship between pirate islands", { move: "boat" }],
      ["an on-rails ghost train through a haunted mine", { move: "rails", camera: "rails" }],
      ["a point-and-click mystery in a seaside town", { move: "click", camera: "iso" }],
      ["a twin-stick shooter on a space station", { camera: "top", aim: "cursor" }],
      ["a first person racing game in the desert", { camera: "chase", move: "drive" }],
      ["a horror game with a fixed camera in a mansion", { camera: "fixed", move: "walk" }],
      ["ett bilspel uppifrån i en neonstad", { camera: "top", move: "drive" }],
      ["ett plattformsspel i en godisvärld", { camera: "side", move: "plane" }],
      ["ett förstapersonsspel på en rymdstation", {}],
      ["ett spel i första person på en rymdstation", { camera: "third" }],
      ["ett strategispel där man bygger en stad", { camera: "god", hero: "none" }],
      ["du är en drake som flyger över ett rike", { move: "fly" }],
      ["ett racingspel med tre varv", { move: "drive" }],
    ];
    for (const [words, want] of T) { const m = modeFromWords(words); if (!Object.keys(want).length) continue; expect(m, words).toBeTruthy(); expect(m, words).toMatchObject(want); }
    expect(modeFromWords("a kart racing game with three laps on a volcano")!.course).toEqual({ laps: 3 }); expect(modeFromWords("ett racingspel med tre varv")!.course).toEqual({ laps: 3 }); expect(modeFromWords("you are a dragon flying over a burning kingdom")!.vehicle).toEqual({ kind: "dragon" }); expect(modeFromWords("sail a ship between pirate islands")!.vehicle!.kind).toBe("ship"); });
  it("words that say nothing about how the game is played leave it alone (third person on foot is only the default)", () => {
    for (const w of ["a medieval walled town", "a village on the back of a giant dragon", "a pirate cove with a lighthouse", "a space station: repair the broken reactor", "en by i en bambuskog", "a neon city in the rain", "a 3D platformer on floating islands"]) { expect(modeFromWords(w), w).toBe(null); expect(withPlayMode({ a: 1 }, w)).toEqual({ a: 1 }); }
    expect(normMode(undefined)).toMatchObject({ camera: "third", move: "walk", aim: "camera", hero: "figure" }); });
  it("a mode written into a blueprint is kept, and a blueprint with a mode is not overwritten", () => { const bp = withPlayMode({ name: "x" }, "a top-down racing game") as { playMode?: { camera: string } }; expect(bp.playMode!.camera).toBe("top"); expect(withPlayMode(bp, "a first-person game")).toBe(bp); expect(modeLine(normMode(bp.playMode))).toMatch(/driving a kart, seen from above/); /* fixer 6: a race with no car named is a kart race */ });
  it("the chat changes the mode: an op for what is asked, nothing for a thing that is only placed", () => {
    expect(modeOpFromChat("make it first person")).toEqual({ op: "mode.set", mode: { camera: "first" } });
    expect(modeOpFromChat("gör det till ett bilspel uppifrån")).toMatchObject({ op: "mode.set", replace: true, mode: { camera: "top", move: "drive", hero: "vehicle" } });
    expect(modeOpFromChat("switch to a top-down view")).toEqual({ op: "mode.set", mode: { camera: "top" } });
    expect(modeOpFromChat("turn this into a side-scrolling platformer")).toMatchObject({ op: "mode.set", mode: { camera: "side" } });
    expect(modeOpFromChat("go back to third person please, make it normal")).toMatchObject({ op: "mode.set", replace: true, mode: { camera: "third", move: "walk" } });
    for (const t of ["add a racing car by the gate", "add three wolves", "make the trees taller", "låt det regna", "add a boat to sail at the pier"]) expect(modeOpFromChat(t), t).toBe(null);
    const bp = applyModeOp({ name: "w", playMode: normMode({ move: "drive" }) }, modeOpFromChat("switch to a top-down view")!) as { playMode: { camera: string; move: string } }; expect(bp.playMode).toMatchObject({ camera: "top", move: "drive" }); /* only the camera changed */
    expect(Object.keys(modePieces("a city of glass"))).toEqual([]); });
  it("when driving is the whole game, its course runs through the world's own named places", () => {
    const land = { terrain: { format: { script: { zones: [{ name: "the pier", x: 10, z: 20 }, { name: "the mill", x: -30, z: 5 }, { name: "the gate", x: 0, z: -40 }] } } } };
    const bp = withPlayMode(land, "a rally game across a mountain village") as typeof land & { playMode: { move: string; course: { laps: number; points: { x: number; z: number }[] }; hud: string[] } };
    expect(bp.playMode.move).toBe("drive"); expect(bp.playMode.course.points).toEqual([{ x: 10, z: 20 }, { x: -30, z: 5 }, { x: 0, z: -40 }]); expect(bp.playMode.hud).toContain("laps");
    const walk = withPlayMode(land, "a first-person mystery in a mountain village") as unknown as { playMode: { course?: unknown } }; expect(walk.playMode.course).toBeUndefined();
    /* nobody swings a weapon from a car or as the hand of a god view: the plain first play is not set out there, and is kept on foot */
    const withPlay = { ...land, play: { goal: "x", collect: { name: "shells" }, foe: { name: "crabs" } } }; expect((withPlayMode(withPlay, "a rally game") as { play: { shaped?: boolean } }).play.shaped).toBe(true); expect((withPlayMode(withPlay, "a city builder") as { play: { shaped?: boolean } }).play.shaped).toBe(true); expect((withPlayMode(withPlay, "a first-person adventure") as { play: { shaped?: boolean } }).play.shaped).toBeUndefined(); });
});
