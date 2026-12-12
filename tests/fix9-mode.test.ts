/* Fixer 9. How a world is played comes from the creator's own sentence, never from the vision written from it and never from a place noun.
   Live: the owner's "a sci-fi mining colony on a red alien planet ..." opened on rails ("Played aiming as you go, carried along a path"):
   the vision's "Ore carts sit abandoned on rails" was read as a ride on rails, and the hero was carried along by itself. */
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { modeFromWords, modePieces, withPlayMode } from "@/lib/creation/modes";
import { worldBrief } from "@/lib/creation/vision";

const fx = JSON.parse(fs.readFileSync("tests/fixtures/live-scifi-vision.json", "utf8"));

describe("fixer 9: the way of playing", () => {
  it("the live sci-fi brief opens in third person on foot, not on rails", () => {
    const brief = worldBrief(fx.message, fx.vision);
    expect(brief).toMatch(/on rails/);
    expect(modeFromWords(brief)).toBeNull();
    expect((withPlayMode({} as object, brief) as { playMode?: unknown }).playMode).toBeUndefined();
  });

  const places = [
    "a sci-fi mining colony on a red alien planet",
    "a mining colony on mars with domes and pipes",
    "a colony on the moon",
    "an abandoned mine where ore carts sit on rails",
    "a wild west railway town",
    "a theme park on a cloud with a roller coaster",
    "a haunted fairground with a ghost train",
    "a space station orbiting a gas giant",
    "a pirate harbour with a lighthouse",
    "a medieval walled town",
    "a desert canyon with a river",
    "a candy kingdom",
    "a village on the back of a giant whale",
    "a haunted swamp",
    "a neon city in the rain",
    "an alchemist's tower full of formulas and potions",
    "a farm valley where the farmers drive the wolves away",
    "a harbour town where the flags fly over the quay",
    "a castle where knights race to the gate at dawn",
    "en gruvkoloni på mars med kupoler",
    "en vikingaby vid en fjord",
    "en spökstad i öknen",
    "a cyberpunk market under a highway",
    "a frozen lake town with fishing huts",
    "a jungle temple on a hill",
  ];
  it.each(places)("a place never chooses the way of playing: %s", (s) => {
    expect(modePieces(s)).toEqual({});
  });

  const asks: [string, (m: ReturnType<typeof modeFromWords>) => boolean][] = [
    ["a top-down shooter in a neon city", (m) => m!.camera === "top"],
    ["a city builder on a quiet island", (m) => m!.camera === "god" && m!.hero === "none"],
    ["a first-person mystery in a haunted lighthouse", (m) => m!.camera === "third"], /* 12 Dec 2026: no first person view */
    ["a side-scroller through a candy kingdom", (m) => m!.camera === "side" && m!.move === "plane"],
    ["a kart race through a candy kingdom", (m) => m!.move === "drive" && m!.vehicle?.kind === "kart"],
    ["a rail shooter through a haunted mine", (m) => m!.move === "rails"],
    ["ride a roller coaster through a candy kingdom", (m) => m!.move === "rails"],
    ["a game on rails through a ghost house", (m) => m!.move === "rails"],
    ["fly a dragon over the mountains", (m) => m!.move === "fly"],
    ["drive a truck across the desert", (m) => m!.move === "drive"],
    ["a formula one race in a city", (m) => m!.move === "drive"],
    ["ett plattformsspel i en godisvärld", (m) => m!.camera === "side"],
    ["ett förstapersonsspel på en rymdstation", (m) => m!.camera === "third"],
    ["ett tornförsvar i en borg", (m) => !!m && m.camera !== "third"],
    ["point and click adventure in a harbour town", (m) => m!.move === "click"],
  ];
  it.each(asks)("an explicit ask still chooses it: %s", (s, ok) => {
    const m = modeFromWords(s); expect(m).not.toBeNull(); expect(ok(m)).toBe(true);
  });
});
