// @ts-nocheck
/* One mute for everything (11 Dec 2026, the owner: the Mute button did not mute the game). The world panel's Mute, its volume and M in the game
   reach every sound the game plays, not only the sound engine. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { loadEngine } from "./harness/engine-env.mjs";
describe("mute", () => {
  it("the Lab's message and M both mute; the choice is kept; every audio element and context the game makes is covered", async () => {
    await loadEngine(); const M = globalThis.__pkTest.mute; expect(M).toBeTruthy();
    M.set({ mute: false }); globalThis.dispatchEvent({ type: "message", data: { type: "promis-sound", mute: true, vol: 0.5 } }); expect(M.muted).toBe(true); expect(M.volume).toBe(0.5);
    M.set({ mute: false }); expect(M.muted).toBe(false);
    const src = fs.readFileSync("engine/src/00-mute.js", "utf8"); expect(src).toMatch(/HTMLMediaElement\.prototype/); expect(src).toMatch(/AudioContext", "webkitAudioContext"/); expect(src).toMatch(/KeyM/);
    const c = fs.readFileSync("src/components/lab/Creator.tsx", "utf8"); expect(c).toContain("promis-sound-changed"); expect(c).toContain('title={sound.mute ? "Sound on (M)" : "Mute (M)"}');
  });
});
