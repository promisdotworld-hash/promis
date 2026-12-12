import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { drawWorld, worldBrief, FORMS, CLIMATES, LOOKS } from "../src/lib/game-draw";

const config = fs.readFileSync("engine/src/1-config.js", "utf8");
describe("world draw for games", () => {
  it("only draws forms, climates and looks the engine can build", () => {
    for (const f of FORMS) expect(config).toContain(`"${f}"`);
    for (const c of CLIMATES) expect(config).toMatch(new RegExp(`\\n\\s{4}${c}:`));
    for (const l of LOOKS) expect(config + fs.readFileSync("engine/src/68-look.js", "utf8")).toContain(l);
  });
  it("never repeats what the creator's last games used while there is something fresh", () => {
    const recent = Array.from({ length: 4 }, () => drawWorld());
    for (let i = 0; i < 50; i++) { const w = drawWorld(recent); for (const r of recent) { expect(w.form).not.toBe(r.form); expect(w.signature).not.toBe(r.signature); expect(w.look).not.toBe(r.look); } }
  });
  it("puts the signature mechanic first in the game's rules, and the request wins", () => {
    const b = worldBrief(drawWorld()); expect(b).toContain('starting "Signature: "'); expect(b).toContain("the request outranks it");
  });
  it("is drawn for every new game and kept in the seed", () => {
    const p = fs.readFileSync("src/lib/pipeline.ts", "utf8"); expect(p).toContain("seed.world = drawWorld("); expect(p).toContain("worldBrief(seed.world)");
    expect(fs.readFileSync("src/lib/dna.ts", "utf8")).toContain("world: z.object({ form");
  });
});
