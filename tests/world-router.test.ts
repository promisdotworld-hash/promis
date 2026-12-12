import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { WorldDNA, worldFromProject } from "../src/lib/world-dna";
import { routeWorld } from "../src/lib/world-router";
import { CAPABILITIES, RUNTIMES } from "../src/lib/engine-registry";

const authored = (n: string) => WorldDNA.parse(JSON.parse(fs.readFileSync(`docs/universal-engine/worlds/${n}.world.json`, "utf8")));
const game = (f: string) => ({ "assets/js/game.js": fs.readFileSync(f, "utf8") });

describe("Universal World DNA", () => {
  it("the two proof worlds are valid World DNA", () => { expect(authored("shattermoon").v).toBe(1); expect(authored("labs").economy.kind).toBe("simulated-token"); });
  it("is derived from a template game's own config", () => {
    const w = worldFromProject(null, game("public/games/shattermoon.config.js"));
    expect(w.production.runtime).toBe("template3d"); expect(w.production.template).toBe("adventure"); expect(w.world.form).toBe("isles"); expect(w.play.systems).toEqual(expect.arrayContaining(["combat", "quests"]));
  });
  it("is derived from a kit game's code", () => {
    const w = worldFromProject(null, game("engine/kit-demos/labs.js"));
    expect(w.production.runtime).toBe("kit3d"); expect(w.play.systems).toContain("sim"); expect(w.economy.kind).toBe("simulated-token"); expect(w.rendering.art).toBe("cinematic");
  });
  it("never fails on odd input", () => { const w = worldFromProject(undefined, {}); expect(w.v).toBe(1); expect(WorldDNA.parse({ identity: {}, world: {}, play: {}, rendering: {}, assets: {}, economy: {}, production: {} }).world.dimension).toBe("3d"); });
});

describe("engine router", () => {
  it("routes the two proofs to two different runtimes", () => {
    const a = routeWorld(authored("shattermoon")), b = routeWorld(authored("labs"));
    expect(a.runtime).toBe("template3d"); expect(a.template).toBe("adventure"); expect(b.runtime).toBe("kit3d"); expect(b.gaps).toEqual([]);
  });
  it("routes by what the game needs", () => {
    const w = authored("shattermoon");
    expect(routeWorld({ ...w, play: { ...w.play, systems: ["fighters"] } }).runtime).toBe("kit3d");
    expect(routeWorld({ ...w, play: { ...w.play, systems: [], genre: "shooter" } }).template).toBe("shooter");
    expect(routeWorld({ ...w, world: { ...w.world, dimension: "2d" }, play: { ...w.play, genre: "puzzle" } }).runtime).toBe("canvas");
    expect(routeWorld({ ...w, world: { ...w.world, dimension: "2d" }, play: { ...w.play, genre: "runner" } }).runtime).toBe("arcade2d");
    expect(routeWorld({ ...w, play: { ...w.play, signature: "gravity flips" } }).runtime).toBe("kit3d");
  });
  it("names what cannot be done instead of pretending", () => {
    const w = authored("shattermoon");
    const native = routeWorld({ ...w, rendering: { ...w.rendering, fidelity: "native" } }); expect(native.gaps.join(" ")).toMatch(/planned, not built/); expect(["template3d", "kit3d"]).toContain(native.runtime);
    expect(routeWorld({ ...w, economy: { kind: "onchain", resources: [] } }).gaps.join(" ")).toMatch(/not offered/);
    expect(routeWorld({ ...w, play: { ...w.play, systems: ["dedicated-servers"] } }).gaps.length).toBeGreaterThan(0);
  });
});

describe("capability registry", () => {
  it("has unique ids, and every runtime a capability names exists", () => {
    const ids = CAPABILITIES.map((c) => c.id); expect(new Set(ids).size).toBe(ids.length);
    for (const c of CAPABILITIES) for (const r of c.runtimes) expect(RUNTIMES.map((x) => x.id)).toContain(r);
  });
  it("backs everything it offers with tests that exist, and offers nothing planned", () => {
    for (const x of [...RUNTIMES, ...CAPABILITIES]) {
      if (x.status === "planned") expect(x.evidence).toEqual([]);
      else { expect(x.evidence.length).toBeGreaterThan(0); for (const f of x.evidence) expect(fs.existsSync(f), `${x.id}: ${f}`).toBe(true); }
    }
  });
});
