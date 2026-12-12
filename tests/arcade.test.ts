import { homeStub } from "@/lib/validate";
import { ProjectDNA } from "@/lib/dna";
// Promis Arcade, the typed 2D engine: the spec, the QA pass, the typed changes, the offline generator and the files a game ships with.
import { describe, expect, it } from "vitest";
import { parseSpec, baseSpec, GameSpec } from "@/game/spec";
import { runQA } from "@/game/qa";
import { applyOps } from "@/game/ops";
import { gameJs, readSpec, arcadeFiles, offlineSpec, offlineChange, ARCADE_PATH, ARCADE_RUNTIME } from "@/lib/arcade";
import { validateFiles, composePreview } from "@/lib/validate";
import { fallbackDna, fallbackFiles } from "@/lib/fallback";

describe("game spec", () => {
  it("never fails on a sloppy answer: clamps numbers, drops unknown values, fills what is missing", () => {
    const s = parseSpec({ mode: "isometric", player: { speed: 99999, health: -3, shape: { kind: "dragon", color: "red" } }, world: { width: "wide", motif: "mars" }, entities: [{ id: "Big Boss!!", role: "boss", count: 500 }, "nonsense", { role: "ufo" }] });
    expect(s.mode).toBe("topdown"); expect(s.player.speed).toBe(900); expect(s.player.health).toBe(1); expect(s.player.shape).toMatchObject({ kind: "circle", color: "#7c5cff" });
    expect(s.world.width).toBe(2400); expect(s.world.motif).toBe("grass");
    expect(s.entities[0]).toMatchObject({ id: "big_boss", role: "boss", count: 120 }); expect(s.entities[1].role).toBe("collectible"); expect(s.entities).toHaveLength(2);
    expect(GameSpec.safeParse({}).success).toBe(true);
  });
  it("round trips through game.js, and a broken file reads as no spec", () => {
    const s = offlineSpec("A pirate arena with treasure and a boss", "Saltfang");
    expect(readSpec(gameJs(s))).toEqual(s);
    expect(readSpec("console.log(1)")).toBeNull(); expect(readSpec(gameJs(s).replace('"mode"', '"mode": oops'))).toBeNull();
  });
});

describe("QA and playtest checks", () => {
  it("repairs a goal that cannot be reached and says what it did", () => {
    const { spec, report } = runQA(parseSpec({ rules: { goal: "defeat_boss" }, entities: [] }));
    expect(spec.entities.some((e) => e.role === "boss")).toBe(true); expect(spec.player.abilities.some((a) => a.kind === "shoot" || a.kind === "dash")).toBe(true);
    expect(report.findings.map((f) => f.code)).toContain("boss-missing"); expect(report.playable).toBe(true);
    const c = runQA(parseSpec({ rules: { goal: "collect_all" }, entities: [{ id: "gem", role: "collectible", spawn: "interval", count: 5 }] }));
    expect(c.spec.entities[0].spawn).toBe("start"); // "collect all" must be able to end
    const sc = runQA(parseSpec({ rules: { goal: "score", target: 500 }, entities: [{ id: "gem", role: "collectible", spawn: "start", count: 10, value: 2 }] }));
    expect(sc.spec.rules.target).toBe(20);
  });
  it("keeps chasers escapable, jumps reachable and the body count inside a phone's budget", () => {
    const q = runQA(parseSpec({ mode: "platformer", world: { gravity: 1500 }, player: { speed: 200, jump: 200 }, entities: [{ id: "wolf", role: "enemy", behavior: "chase", speed: 600 }, { id: "a", count: 120 }, { id: "b", count: 120 }, { id: "c", count: 120 }] }));
    expect(q.spec.entities[0].speed).toBeLessThan(200); expect((q.spec.player.jump ** 2) / (2 * q.spec.world.gravity)).toBeGreaterThanOrEqual(110);
    expect(q.report.bodies).toBeLessThanOrEqual(260); expect(q.report.findings.map((f) => f.code)).toEqual(expect.arrayContaining(["unfair-speed", "jump-too-low", "perf-budget"]));
  });
});

describe("typed changes", () => {
  it("applies each operation on its own and keeps only the valid ones", () => {
    const base = runQA(baseSpec()).spec;
    const { spec, applied } = applyOps(base, [
      { op: "set", path: "player.speed", value: 300 }, { op: "set", path: "player.__proto__", value: 1 }, { op: "set", path: "meta.seed", value: base.meta.seed },
      { op: "add_entity", entity: { id: "gem", name: "Second gem", role: "collectible" } }, { op: "update_entity", id: "nope", changes: {} }, { op: "remove_ability", kind: "dash" }, "garbage",
    ]);
    expect(applied.map((a) => a.ok)).toEqual([true, false, false, true, false, true, false]);
    expect(spec.player.speed).toBe(300); expect(spec.entities.map((e) => e.id)).toEqual(["gem", "gem_2"]); expect(spec.player.abilities).toEqual([]);
    expect(spec.world).toEqual(base.world); // nothing else moved
  });
  it("offline changes use the same operations", () => {
    const s = offlineSpec("a maze chase", "Maze");
    const r = offlineChange(s, "make it harder and add a boss");
    expect(r.spec.rules.difficultyRamp).toBeGreaterThan(s.rules.difficultyRamp); expect(r.spec.entities.some((e) => e.role === "boss")).toBe(true);
    expect(offlineChange(s, "write me a poem").applied).toEqual([]);
  });
});

describe("offline generator", () => {
  it("assembles different, playable games from the words of the idea", () => {
    const kinds = ["A platform game with a fox jumping between clouds", "An endless runner in a neon city", "A multiplayer pirate game where ships fight for treasure", "Survive zombie waves in a maze"].map((p) => offlineSpec(p, "X"));
    expect(kinds.map((k) => k.mode)).toEqual(["platformer", "runner", "topdown", "topdown"]);
    expect(kinds[2].world.motif).toBe("ocean"); expect(kinds[2].player.shape.kind).toBe("ship"); expect(kinds[2].multiplayer.mode).toBe("online");
    expect(kinds[3].world.layout).toBe("maze"); expect(kinds[3].rules.goal).toBe("survive");
    for (const k of kinds) expect(runQA(k).report.playable).toBe(true);
  });
  it("ships a page set that passes the static checks and opens in the sandboxed preview", () => {
    const dna = ProjectDNA.parse({ ...fallbackDna("A cozy snow arena"), technical: { ...fallbackDna("A cozy snow arena").technical, kind: "game", gameStyle: "arcade2d" } }), files: Record<string, string> = { "index.html": homeStub(dna.identity.name), ...arcadeFiles(dna.identity.name, offlineSpec("A cozy snow arena", dna.identity.name)) }; // a lean game: the home page sends players straight to play.html
    expect(files[ARCADE_PATH]).toBe(ARCADE_RUNTIME); expect(ARCADE_RUNTIME).toContain("export async function createArcade"); expect(ARCADE_RUNTIME).not.toContain("—");
    // attract mode for previews: plays itself, never saves a best score, and starts over on its own
    expect(ARCADE_RUNTIME).toContain("opts.demo === true"); expect(ARCADE_RUNTIME).toContain("function autopilot");
    expect(validateFiles(files, dna).filter((f) => f.severity === "error")).toEqual([]);
    const doc = composePreview(files, undefined, "play.html");
    expect(doc).toContain("URL.createObjectURL(new Blob"); expect(doc).not.toContain("data:text/javascript"); expect(doc).not.toContain('src="assets/js/game.js"'); // the runtime import resolves inside the frame
  });
});
