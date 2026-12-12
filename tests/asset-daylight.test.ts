/* Models are made in daylight with their true colours: the world's night, storm or colour grade is the game's light, never painted into a texture. */
import { describe, it, expect } from "vitest";
import { assetBrief, tripoPrompt } from "@/lib/visual/produce";

const lock = { engineArt: "anime", styleId: "x", palette: { roof: "#7fd8ff", wall: "#e8f4ff" }, brief: "", forbidden: [], exceptions: [], shape: {}, approvedAt: null, id: "l",
  rules: ["Style: Stylized-realistic painterly key art of a viking fjord kingdom in a night snowstorm: heavy carved wood, cold blue shadows, warm orange window glow, with frost-blue and lightning-white magic accents.", "Fidelity: stylized.", "Shapes: balanced, chunky, moderate detail, soft edges.", "Palette: roof #7fd8ff, wall #e8f4ff.", "Materials: soft white-blue drifts, wind-packed; dark weathered oak with dragon carvings; straw roofs under thick snow.", "Light: night, soft shadows, cold blue night grade with warm orange pools from windows and fires, snow-filled haze.", "Architecture: longhouses, carved prows."] } as never;

describe("models in daylight", () => {
  it("a model's look keeps the style, shapes and materials and drops the night, the storm, the grade and the palette", () => {
    const b = assetBrief(lock);
    expect(b).toMatch(/viking fjord kingdom/); expect(b).toMatch(/carved wood/); expect(b).toMatch(/dark weathered oak/); expect(b).toMatch(/longhouses/); expect(b).toMatch(/neutral daylight/);
    expect(b).not.toMatch(/\bnight\b|snowstorm|cold blue|grade|#7fd8ff|haze|Light:/i);
  });
  it("the Tripo prompt for a building carries that look", () => {
    const p = tripoPrompt({ id: "w-th-viking-house", kind3d: "building", prompt: "a viking turf-roofed timber house" } as never, lock);
    expect(p).toMatch(/neutral daylight/); expect(p).not.toMatch(/night|cold blue|#7fd8ff/i);
  });
});
