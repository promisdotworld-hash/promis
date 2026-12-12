import { describe, it, expect } from "vitest";
import { sharpArt } from "../src/lib/engine";

describe("sharpArt", () => {
  it("keeps games sharp unless a pixel game was asked for", () => {
    expect(sharpArt('createGame({ art: "psx", title: "A" })', "a fortnite like shooter")).toContain('art: "toon"');
    expect(sharpArt("kit.stage({ art: 'pixel' })", "en mysig farm")).toContain("art: 'toon'");
    expect(sharpArt('createGame({ art: "pixel" })', "a retro pixel art dungeon")).toContain('art: "pixel"');
    expect(sharpArt('createGame({ art: "painted" })', "a storybook shooter")).toContain('art: "painted"');
  });
});
