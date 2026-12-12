import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { visionByRules, envision, cleanVision, worldBrief } from "@/lib/creation/vision";
import { firstAsWorld, understandByRules } from "@/lib/creation/director";
import type { Project } from "@/lib/store";

const BRIEF = `Frostbinder: a 3D third person action adventure in a hand painted, anime inspired valley.
WORLD
A green river valley ringed by misty mountains. A wide winding river splits the valley into three banks, joined by old wooden arched bridges. A small village of timber houses sits on the middle bank. Pine forest on the slopes.
UI
Small and clean: health, frost meter, a counter of villagers saved.`;

describe("the vision: Promis says what it will create before it builds", () => {
  it("without a model it lays out the creator's own words, invents nothing, and says so", () => {
    const v = visionByRules(BRIEF);
    expect(v.title).toBe("Frostbinder"); expect(v.logline).toMatch(/third person action adventure/);
    expect(v.first).toEqual(expect.arrayContaining(["The land and its shape", "The water", "Bridges", "The buildings", "Forest and trees", "Your hero, ready to play"]));
    expect(v.places).toEqual([]); expect(v.chapters).toEqual([]); expect(v.by).toBe("rules");
  });
  it("with a model: the vision is asked once, from the whole brief, and cleaned (lengths, counts, empty parts dropped)", async () => {
    const seen: string[] = [];
    const call = (async (o: { user: string; tool: { name: string } }) => { seen.push(o.user); expect(o.tool.name).toBe("world_vision");
      return { input: { title: "Frostbinder", logline: "You are the last ice binder.", world: "x".repeat(2000), places: Array.from({ length: 9 }, (_, i) => ({ name: `P${i}`, what: "a place" })), hero: { name: "Yuki", who: "a young warrior" }, play: ["Explore by day", ""], look: "painterly", sound: "flutes", first: ["The land", "The river"], chapters: [{ title: "Ice paths", ask: "Add the Ice Path power" }, { title: "", ask: "nothing" }] }, usage: {} };
    }) as never;
    const v = await envision(BRIEF + "\n" + "detail ".repeat(900), { sink: [], env: { ANTHROPIC_API_KEY: "test" }, call });
    expect(seen[0]).toContain("UI\nSmall and clean"); expect(seen[0].length).toBeGreaterThan(6000);
    expect(v.by).toBe("model"); expect(v.world.length).toBeLessThanOrEqual(700); expect(v.places).toHaveLength(6); expect(v.play).toEqual(["Explore by day"]); expect(v.chapters).toEqual([{ title: "Ice paths", ask: "Add the Ice Path power" }]);
  });
  it("a change keeps the old vision in view and says what is different", async () => {
    let user = ""; const call = (async (o: { user: string }) => { user = o.user; return { input: { title: "Frostbinder at night" }, usage: {} }; }) as never;
    const before = cleanVision({ title: "Frostbinder", logline: "You are the last ice binder." }, "model");
    await envision(BRIEF, { sink: [], env: { ANTHROPIC_API_KEY: "test" }, call, before, change: "make it always night" });
    expect(user).toContain("Your vision so far"); expect(user).toContain("last ice binder"); expect(user).toContain("make it always night");
  });
  it("the world planner reads the whole brief and the vision said yes to, not a 300 character subject", () => {
    const v = cleanVision({ title: "Frostbinder", logline: "Save the valley.", places: [{ name: "Bell tower", what: "the village centre" }], hero: { name: "Yuki", who: "an ice binder" }, look: "painterly", first: ["The land"] }, "model");
    const b = worldBrief(BRIEF, v); expect(b).toContain("Pine forest on the slopes"); expect(b).toContain("Bell tower (the village centre)"); expect(b).toContain("Hero: Yuki an ice binder"); expect(b.length).toBeLessThanOrEqual(6000);
    expect(fs.readFileSync("src/lib/visual/analyze.ts", "utf8")).toContain("prompt.slice(0, 6000)");
  });
  it("a long first brief becomes a world even when it mentions a UI or a puzzle late on", () => {
    const project = { current: 0 } as Project, msg = BRIEF + "\nThe water is the puzzle.";
    expect(firstAsWorld(understandByRules(msg, []), msg, project).mode).toBe("world");
    const flat = "A 2D pixel platformer about a frog"; expect(firstAsWorld(understandByRules(flat, []), flat, project).mode).not.toBe("world");
  });
  it("a world job always waits for the creator's yes, even when it is free; briefs up to 8000 characters", () => {
    const route = fs.readFileSync("src/app/api/creation/[id]/route.ts", "utf8");
    expect(route).toMatch(/intent\.mode === "world"\) \{[\s\S]{0,2400}?j\.vision = (?:scrubDeep\()?await envision/); /* front AI: the request is understood first, then the vision */ expect(route).toMatch(/price > 0 \|\| j\.vision\) j\.state = "awaiting-approval"/); expect(route).toMatch(/max\(8000/);
    expect(fs.readFileSync("src/app/api/projects/route.ts", "utf8")).toMatch(/max\(8000/);
    const creator = fs.readFileSync("src/components/lab/Creator.tsx", "utf8"); expect(creator).toContain("<VisionReveal"); expect(creator).toMatch(/revise: vj\.id/); expect(creator).toContain("The world stands. Next:");
  });
});
describe("a vision the model wrote loosely", () => {
  it("lists given as text are still read as lists", () => {
    const v = cleanVision({ title: "T", places: '[{"name":"The Pier","what":"wooden piers"}]' as never, play: "- Explore the town\n- Light the lanterns" as never, first: "1. The cliffs\n2. The lagoon" as never, chapters: "Foam spirits: Add sea spirits that rise at dusk" as never }, "model");
    expect(v.places).toEqual([{ name: "The Pier", what: "wooden piers" }]); expect(v.play).toEqual(["Explore the town", "Light the lanterns"]); expect(v.first).toEqual(["The cliffs", "The lagoon"]); expect(v.chapters).toEqual([{ title: "Foam spirits", ask: "Add sea spirits that rise at dusk" }]);
  });
});
