import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { compileStyle, STYLE_IDS, WORLD_FEATURES, styleById } from "../src/lib/style-compiler";
import { contractFor, kindsOf, evaluate } from "../src/lib/quality-contract";
import { productionFor, productionBrief, ProductionDNA, movementFor } from "../src/lib/production-dna";
import { WorldDNA, worldFromProject } from "../src/lib/world-dna";
import { routeWorld } from "../src/lib/world-router";
import { RUNTIMES } from "../src/lib/engine-registry";
import { fallbackDna } from "../src/lib/fallback";

const authored = (n: string) => WorldDNA.parse(JSON.parse(fs.readFileSync(`docs/universal-engine/worlds/${n}.world.json`, "utf8")));

describe("style compiler", () => {
  it("a style never removes a world feature", () => { for (const id of STYLE_IDS) { const s = styleById(id); for (const f of WORLD_FEATURES) expect(s.world[f], `${id} ${f}`).toBe(true); } });
  it("knows at least twenty styles and says which are approximated", () => {
    expect(STYLE_IDS.length).toBeGreaterThanOrEqual(20);
    for (const id of STYLE_IDS) { const s = styleById(id); expect(["native", "approximated"]).toContain(s.support); if (s.support === "approximated") expect(s.gap.length).toBeGreaterThan(20); }
  });
  it("reads the look from the request", () => {
    expect(compileStyle("an anime action RPG with ninjas").engineArt).toBe("anime");
    expect(compileStyle("a photorealistic open-world city").support).toBe("approximated");
    expect(compileStyle("a Nintendo 64 style platformer").id).toBe("n64");
    expect(compileStyle("a crypto mining lab in a warehouse").id).toBe("industrial");
    expect(compileStyle("ett mysigt spel").id).toBe("cartoon");
  });
});

describe("quality contract", () => {
  it("an anime action RPG is checked as action and rpg", () => {
    const c = contractFor(kindsOf("action-rpg", ["melee", "powers", "quests"])).map((x) => x.id);
    for (const id of ["boots", "move", "hit", "telegraph", "defence", "missions", "quests", "dialogue"]) expect(c).toContain(id);
    expect(c).not.toContain("rates");
  });
  it("a mining simulation is checked as a simulation, not as a fighting game", () => {
    const c = contractFor(kindsOf("tycoon", ["sim"])).map((x) => x.id);
    for (const id of ["rates", "limits", "market", "upgrades", "persist"]) expect(c).toContain(id);
    expect(c).not.toContain("hit");
  });
  it("missing evidence is never a pass, and subjective checks need a person", () => {
    const c = contractFor(["simulation"]);
    expect(evaluate(c, []).level).toBe("playable foundation");
    const all = c.map((x) => ({ id: x.id, status: "pass" as const, source: "probe" }));
    const v = evaluate(c, all); expect(v.level).toBe("premium vertical slice"); expect(v.checks.find((x) => x.id === "feel")!.status).toBe("not measured");
    expect(evaluate(c, all.map((e) => (c.find((x) => x.id === e.id)!.kind === "subjective" ? { ...e, source: "person" } : e))).level).toBe("polished");
    expect(evaluate(c, [...all.filter((e) => e.id !== "rates"), { id: "rates", status: "fail", source: "sim test" }]).level).toBe("not playable");
  });
});

describe("engine adapters and the router", () => {
  it("every external engine is listed with its licence, platforms and what is missing, and none pretends to be built", () => {
    for (const id of ["phaser", "playcanvas", "babylon", "godot", "unity", "unreal"]) { const r = RUNTIMES.find((x) => x.id === id)!; expect(r.status).toBe("planned"); expect(r.adapter!.license.length).toBeGreaterThan(2); expect(r.adapter!.missing.length).toBeGreaterThan(0); expect(r.adapter!.buildOps).toEqual([]); }
  });
  it("a native-fidelity request gets a plan, not a silent fallback", () => {
    const w = authored("shattermoon"), r = routeWorld({ ...w, rendering: { ...w.rendering, fidelity: "native" } });
    expect(r.target).toBe("advanced production"); expect(r.plan!.join(" ")).toMatch(/Unreal Engine adapter: GPU runners/); expect(r.gaps.join(" ")).toMatch(/planned, not built/);
  });
});

describe("Project DNA v2", () => {
  it("composes Kaizen-like and Labs-like projects into different specs from the same code", () => {
    const anime = fallbackDna("an anime action RPG where a ninja fights raiders with ki blasts"), lab = fallbackDna("a blockchain mining lab tycoon with rigs, power and cooling");
    const wa = { ...worldFromProject(anime, {}), play: { ...worldFromProject(anime, {}).play, genre: "action-rpg", systems: ["melee", "powers", "quests"] } }, wl = authored("labs");
    const pa = productionFor(anime, wa, routeWorld(wa), "an anime action RPG where a ninja fights raiders"), pl = productionFor(lab, wl, routeWorld(wl), "a blockchain mining lab tycoon in a warehouse");
    expect(ProductionDNA.parse(pa).v).toBe(2);
    expect(pa.art.name).toMatch(/Anime/); expect(pl.art.name).toBe("Industrial");
    expect(pa.gameplay.movement).toBe("anime-fighter"); expect(pl.gameplay.movement).toBe("none");
    expect(pa.quality.contract).toContain("telegraph"); expect(pl.quality.contract).toContain("rates"); expect(pl.quality.contract).not.toContain("telegraph");
    expect(pa.world.features).toEqual(pl.world.features);
    expect(productionBrief(pa)).toMatch(/kit\.animeTrees/); expect(productionBrief(pl)).not.toMatch(/kit\.animeTrees/);
  });
  it("movement profiles follow the game", () => { expect(movementFor(["shooter"], [], "")).toBe("military-shooter"); expect(movementFor(["action"], [], "a heavy armoured knight")).toBe("heavy-knight"); expect(movementFor(["platformer"], [], "")).toBe("arcade-platformer"); });
});
