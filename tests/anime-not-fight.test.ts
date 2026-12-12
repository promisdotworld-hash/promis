// @ts-nocheck
/* 12 Dec 2026, the owner, on a video of a made "shonen anime action adventure": it froze, it was a one on one fight scene, and the hero
   was a famous anime fighter. An anime adventure is a world to roam; hit-stops never pile up; a figure is always Promis's own. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { writeGdd } from "@/lib/creation/gdd";
import { originalLook, figurePicturePrompt } from "@/lib/creation/fal3d";
import { fakeGdd } from "./core-research-gdd.test";
describe("anime adventures, not fight scenes", () => {
  it("a design that framed an anime adventure as an arena is opened up; a fight game keeps its arena", async () => {
    const a = await writeGdd("A shonen anime action adventure", null, { sink: [], write: async () => fakeGdd("Storm Path", "arena", { tools: ["arena"] }) });
    expect(a.gdd.world.framing).toBe("open"); expect(a.gdd.tools).not.toContain("arena");
    const b = await writeGdd("an anime fighting game, two rivals 1v1", null, { sink: [], write: async () => fakeGdd("Clash", "arena", { tools: ["arena"] }) });
    expect(b.gdd.world.framing).toBe("arena");
  });
  it("hit-stops pass one gate: at most 55 ms, never two within 240 ms; a slow motion passes", () => {
    const src = fs.readFileSync("engine/src/06-stopgate.js", "utf8"); const G = new Function(src + "; return { pkStopGate, PK_STOP };")();
    expect(G.pkStopGate(0.08)).toBe(0.055); expect(G.pkStopGate(0.07)).toBe(0); expect(G.pkStopGate(0.4)).toBe(0.4);
    G.PK_STOP.last -= 300; expect(G.pkStopGate(0.06)).toBe(0.055);
    for (const f of ["engine/src/9-kit.js", "engine/src/99995a-anime.js", "engine/src/99995b-fighter.js"]) expect(fs.readFileSync(f, "utf8")).toContain("pkStopGate");
    expect(fs.readFileSync("engine/src/99995a-anime.js", "utf8")).not.toContain("mix-blend-mode:difference");
  });
  it("a figure never wears a famous character's outfit or name, and is told it is original", () => {
    const d = originalLook("a spiky haired young martial artist in an orange gi with a blue undershirt and blue wristbands, like Goku");
    expect(d).not.toMatch(/orange gi|blue undershirt|blue wristband|goku/i);
    expect(figurePicturePrompt("a hero in an orange martial arts gi")).toMatch(/original character/i);
  });
});
describe("a hero is drawn standing still", () => {
  it("what the hero does is left out of the picture; wings rest folded", async () => {
    const { stillPose, figurePicturePrompt } = await import("@/lib/creation/fal3d");
    const d = stillPose("a young sky courier with cloth wings, gliding between islands, arms outstretched in a dynamic pose");
    expect(d).not.toMatch(/gliding|outstretched|dynamic pose/i); expect(d).toMatch(/folded and resting behind the back/);
    expect(figurePicturePrompt("a fighter in a battle stance")).toMatch(/standing perfectly still and upright, legs straight/);
    expect(figurePicturePrompt("a fighter in a battle stance")).toMatch(/crouching, bent knees/);
  });
});
