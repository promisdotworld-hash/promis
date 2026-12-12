import { describe, it, expect } from "vitest";
import { research, cleanResearch, researchLines } from "@/lib/creation/research";
import { checkGdd, writeGdd, gddLines, gddUser, protectedFaults } from "@/lib/creation/gdd";
import { coderUser } from "@/lib/creation/coder";
import { designerUser } from "@/lib/creation/designer";

/* A stand-in GDD: generic shape only, the content is whatever a model would write; nothing here encodes an expected answer for a prompt. */
export const fakeGdd = (title: string, framing = "open", extra: Record<string, unknown> = {}) => ({
  title, pitch: `${title} in one line`, fantasy: "be the one the idea makes you", coreLoop: ["do the thing", "get the reward", "raise the stakes"], verbs: ["move", "act", "dodge"], progression: ["harder rounds"],
  engagement: { first10s: "act at once", firstMinute: "first win", first5Minutes: "a twist", keepsPlaying: ["beat the best"] }, camera: "third", controls: ["WASD move", "E act"],
  world: { framing, spaces: [{ name: "Start", purpose: "learn", look: "bright" }, { name: "Heart", purpose: "the main play", look: "busy" }, { name: "Finale", purpose: "the end", look: "loud" }], layout: "start to heart to finale", landmarks: ["a tall sign"], scale: "human", size: framing === "interior" ? 60 : 400, time: "night", weather: "clear" },
  hero: { role: "the hero", look: "an original character a picture model can draw", behaviour: "brave" }, characters: [{ role: "helper", look: "ordinary", behaviour: "helps" }], enemies: [{ role: "rival", look: "sharp", behaviour: "chases" }],
  art: { palette: ["#112233", "#ff0066", "#ffee00"], materials: ["plastic"], shapes: "chunky", lighting: "neon", reference: "bold cartoon" },
  ui: "big chunky HUD", audio: "punchy synth", win: "reach the goal", lose: "run out of time", players: "solo", never: [], tools: [], ...extra });

describe("CORE research", () => {
  it("returns notes, keeps third-party names on the never-list and logs the originals (generic, from the model's own answer)", async () => {
    const call = (async () => ({ input: { feel: ["silly"], visual: ["flat colours"], mechanics: ["launch"], pacing: ["fast"], engaging: ["chaos"], never: ["Brand X"], originals: [{ third_party: "Mascot Y", our_original: "an original mascot of our own" }], refs: ["a busy game"] }, usage: {}, searches: 2, sources: ["https://example.com"] })) as never;
    const r = await research("any idea at all", { sink: [], call, env: { ANTHROPIC_API_KEY: "x" } });
    expect(r.never).toEqual(expect.arrayContaining(["Brand X", "Mascot Y"]));
    expect(r.note).toMatch(/Mascot Y/);
    expect(r.searches).toBe(2);
    expect(researchLines(r).join("\n")).toMatch(/Original stand-ins/);
  });
  it("never throws: a slow or failing model gives empty notes with the reason", async () => {
    const slow = (() => new Promise(() => {})) as never;
    const r = await research("x", { sink: [], call: slow, timeoutMs: 1000, env: { ANTHROPIC_API_KEY: "x" } });
    expect(r.feel).toEqual([]); expect(r.note).toMatch(/no research/);
  });
  it("cleans long dashes", () => { expect(cleanResearch({ feel: ["a \u2014 b"] }).feel[0]).toBe("a, b"); });
});

describe("CORE game design document", () => {
  it("checks shape only and repairs once", async () => {
    let calls = 0; const write = async (_s: string, u: string) => { calls++; return calls === 1 ? { title: "Half" } : (expect(u).toMatch(/faults/), fakeGdd("Whole")); };
    const out = await writeGdd("an idea", null, { sink: [], write });
    expect(calls).toBe(2); expect(out.gdd?.title).toBe("Whole"); expect(out.faults).toEqual([]);
  });
  it("adds the research never-list to the design", async () => {
    const r = cleanResearch({ never: ["Brand X"] });
    const out = await writeGdd("an idea", r, { sink: [], write: async () => fakeGdd("T") });
    expect(out.gdd?.never).toContain("Brand X");
  });
  it("a protected name from the research is a fault anywhere in the design but its never field (generic, from the research)", async () => {
    const r = cleanResearch({ originals: [{ third_party: "Mascot Y", our_original: "Blip, an original mascot" }] });
    expect(protectedFaults(checkGdd(fakeGdd("Mascot Y Tycoon")).gdd, r)[0]).toMatch(/Blip/);
    expect(protectedFaults(checkGdd(fakeGdd("Blip Tycoon", "open", { never: ["Mascot Y"] })).gdd, r)).toEqual([]);
    let n = 0; const out = await writeGdd("an idea", r, { sink: [], write: async () => (++n === 1 ? fakeGdd("Mascot Y Tycoon") : fakeGdd("Blip Tycoon")) });
    expect(n).toBe(2); expect(out.gdd?.title).toBe("Blip Tycoon");
  });
  it("reads the flat tool answer (spaces and people split from their lines)", () => {
    const { gdd, faults } = checkGdd({ title: "T", pitch: "p", fantasy: "f", hero_role: "a hero", hero_look: "round and green", hero_behaviour: "bouncy", world_framing: "interior", world_size: 60, world_spaces: ["Basement: start here. Looks: concrete and neon", "Roof: the end. Looks: glass"], world_layout: "stacked", world_landmarks: ["a screen"], world_scale: "small", world_time: "night", world_weather: "clear",
      art_palette: ["lime", "pink", "navy"], art_materials: ["plastic"], art_shapes: "chunky", art_lighting: "neon", art_reference: "cartoon", camera: "iso", move: "walk", core_loop: ["make", "launch"], verbs: ["make", "launch"], first_10_seconds: "a", first_minute: "b", first_5_minutes: "c", keeps_playing: ["d"], win: "w", lose: "l", controls: ["E"],
      characters: ["coder: hoodie and glasses; types fast"], enemies: ["inspector: trench coat; patrols"], ui: "u", audio: "a", players: "solo", progression: [], never: [], tools: [] });
    expect(faults).toEqual([]); expect(gdd.world.framing).toBe("interior"); expect(gdd.world.spaces[0]).toEqual({ name: "Basement", purpose: "start here", look: "concrete and neon" });
    expect(gdd.characters[0]).toEqual({ role: "coder", look: "hoodie and glasses", behaviour: "types fast" }); expect(gdd.hero.look).toBe("round and green");
  });
  it("reports faults of an empty answer", () => { expect(checkGdd({}).faults.length).toBeGreaterThan(3); });
  it("the research reaches the writer", () => { expect(gddUser("idea", cleanResearch({ feel: ["absurd"] }))).toMatch(/absurd/); });
  it("the coder and the world designer receive the whole GDD", () => {
    const lines = gddLines(checkGdd(fakeGdd("Glow Run", "interior")).gdd);
    expect(lines.join("\n")).toMatch(/First 10 s/);
    expect(coderUser({ words: "w", gdd: lines }, { size: 60, spawn: { x: 0, z: 0 }, places: [], things: [] } as never)).toMatch(/THE GAME DESIGN DOCUMENT[\s\S]*Glow Run/);
    expect(designerUser({ words: "w", size: 60, gdd: lines })).toMatch(/THE GAME DESIGN DOCUMENT[\s\S]*interior/);
  });
});
