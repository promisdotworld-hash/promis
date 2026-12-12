// @ts-nocheck
/* STAGE-A: the game decides the world. Live: a kart race, an anime duel and a clock-tower climb were all laid on the same open-world island
   with a village and a sea, and the game was put on top. Now the understand step writes a GameSpec (stage, camera, move, verbs), the words
   win where they are plain about the kind of game, and a racing game's world is its circuit only. Fails on the files before STAGE-A
   (no src/lib/stage, no spec on the brief, no track stage in the engine). */
import { describe, it, expect } from "vitest";
import { planFor } from "./harness/see-world";
import { applyFrame } from "@/lib/visual/framing";
import { applyKit } from "@/lib/kits";
import { kitLand } from "@/lib/kits/land";
import { briefByRules, cleanBrief, needsLookup, briefLine } from "@/lib/creation/understand";
import { applyStage, applyBlocks, STAGES, buildTrack } from "@/lib/stage";
import { specOf, blocksFromWords } from "@/lib/stage/spec";
import { trackLoop, toLoop } from "@/lib/stage/track";
import { kitSays } from "@/lib/review/eyes";
import { loadEngine } from "./harness/engine-env.mjs";
import { tick } from "./harness/torture-walker.mjs";

const KART = "a kart racing game on a candy mountain track with drifting, boost pads and item boxes, cartoon style";
const FPS = "a first person shooter in an abandoned space station";
const RDR = "a red dead style western";

describe("STAGE-A: the spec from the words", () => {
  it("a race is a track seen from behind the kart, a shooter a first person level, Red Dead an open world", () => {
    const k = briefByRules(KART).spec, f = briefByRules(FPS).spec, r = briefByRules(RDR).spec;
    expect([k.stage, k.camera, k.move, k.kit]).toEqual(["track", "chase", "drive", "kart"]);
    expect([f.stage, f.camera]).toEqual(["level", "first"]);
    expect(r.stage).toBe("open");
    expect(specOf("an anime fighting game like goku with energy blasts").stage).toBe("arena");
    expect(specOf("a haunted hospital you explore at night inside").stage).toBe("interior");
    expect(specOf("climb up inside a giant clock tower").stage).toBe("tower");
    expect(specOf("explore an alien planet").stage).toBe("planet");
    expect(specOf("a moba with three lanes").stage).toBe("map");
    expect(specOf("a colourful obby in the sky").stage).toBe("course");
  });
  it("the words win over a model that called a race an open world, and the brief line tells the next steps", () => {
    const b = cleanBrief({ intent: "build", kit: "open-world", stage: "open", genre: "driving", placeKind: "candy mountain", framing: "open", goal: "win", confidence: 0.9 }, KART);
    expect(b.spec.stage).toBe("track"); expect(b.kit).toBe("kart"); expect(briefLine(b)).toMatch(/stage track .*never an open island/);
    const m = cleanBrief({ intent: "build", kit: "other", stage: "planet", genre: "exploration", placeKind: "red dunes", framing: "open", goal: "find the beacon", confidence: 0.9 }, "a lonely walk across red dunes to a beacon");
    expect(m.spec.stage).toBe("planet"); /* the model's stage stands when the words say nothing plain */
  });
  it("a named work in lower case is looked up on the web", () => {
    for (const w of ["ett spel som goku", "something like red dead", "a mario kart race"]) expect(needsLookup(w), w).toBe(true);
  });
});

describe("STAGE-A: a racing game's world is the circuit only", () => {
  it("the loop never crosses itself and is round enough to race", () => {
    for (let s = 1; s < 40; s++) { const p = trackLoop(s); expect(p.length).toBe(12); const n = p.length; let crosses = 0; const side = (a, b, c) => Math.sign((b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x));
      for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) { if (i === 0 && j === n - 1) continue; const a = p[i], b = p[(i + 1) % n], c = p[j], d = p[(j + 1) % n]; if (side(a, b, c) !== side(a, b, d) && side(c, d, a) !== side(c, d, b)) crosses++; } expect(crosses, `seed ${s}`).toBe(0); }
  });
  it("the candy kart prompt: no island, no sea, no houses or village, a kart on the grid, the course in the play mode, scenery beyond the road", () => {
    const { bp } = planFor(KART), k = kitLand(applyKit(applyFrame(bp, KART), KART), KART), spec = briefByRules(KART).spec, { bp: out, result } = applyStage(k, spec, KART, 7);
    expect(result?.stage).toBe("track");
    const things = [...out.structures, ...out.props, ...out.landmarks];
    expect(things.filter((t) => /house|home|cottage|hut|stall|pier|lantern|shrine/.test(String(t.kind)))).toEqual([]);
    expect(out.water).toBeNull();
    const sc = out.terrain.format.script; expect(sc.masses).toEqual([]); expect(sc.void).toBe(false); expect(sc.sea).toBeNull(); expect(sc.settle).toEqual([]);
    expect(out.frame.edge).toBe("far"); expect(out.frame.kind).toBe("candy");
    expect(out.kit).toBe("kart"); expect(out.playMode.move).toBe("drive"); expect(out.playMode.vehicle.kind).toBe("kart"); expect(out.playMode.course.points.length).toBe(12);
    const pts = out.playMode.course.points; expect(toLoop(pts, out.spawn.x, out.spawn.z)).toBeLessThan(8); /* on the grid, at the line */
    for (const v of out.vegetation) for (const [x, z] of v.spots) expect(toLoop(pts, x, z)).toBeGreaterThan(16);
    expect(out.stage.kind).toBe("track"); expect(kitSays(out)).toMatch(/grandstands/); expect(kitSays(out)).toMatch(/boost pads/);
  });
  it("a stage with no builder yet leaves the world as it is (the open world without villages)", () => {
    const { bp } = planFor(RDR); expect(applyStage(bp, specOf(RDR), RDR, 3).result).toBeNull(); expect(STAGES.track).toBeTypeOf("function");
  });
  it("the engine draws grandstands with a crowd and the candy scenery beyond the barriers, and the race starts on the circuit", async () => {
    const { bp } = planFor(KART), k = kitLand(applyKit(applyFrame(bp, KART), KART), KART), { bp: out } = applyStage(k, briefByRules(KART).spec, KART, 7);
    globalThis.__pkRaceHud = false; const E = await loadEngine(); const w = await E.kit.blueprintWorld(out, {}); await tick(30);
    expect(globalThis.__pkRaceHud).toBe(true); /* the kart race is laid on the circuit */
    let stage = null; w.scene.traverse((o) => { if (o.name === "track-stage") stage = o; });
    expect(stage).toBeTruthy(); const st = stage.userData.stats; expect(st.stands).toBeGreaterThanOrEqual(2); expect(st.crowd).toBeGreaterThan(60); expect((st.scenery.lollipop ?? 0) + (st.scenery.gumdrop ?? 0)).toBeGreaterThan(40);
    const pts = out.playMode.course.points; w.scene.traverse((o) => { if (o.name && o.name.startsWith("track-") && o.isInstancedMesh && o.name !== "track-neon") { const m = new (o.matrix.constructor)(); for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); const x = m.elements[12], z = m.elements[14]; expect(toLoop(pts, x, z), o.name).toBeGreaterThan(16); } } });
  }, 120000);
});

describe("STAGE-A: blocks, not templates", () => {
  it("the words list the blocks they need, composed in order, and the open world is no block", () => {
    expect(blocksFromWords("a kart race inside a giant clock tower")).toEqual(["tower", "track"]);
    expect(blocksFromWords("a first person shooter on mars")).toEqual(["planet", "level"]);
    expect(specOf("a red dead style western").blocks).toEqual([]);
    const { bp } = planFor(KART), r = applyBlocks(bp, specOf("a kart race inside a giant clock tower"), "a kart race inside a giant clock tower", 5);
    expect(r.built.map((x) => x.stage).at(-1)).toBe("track"); /* composed in order; a block with no builder is skipped, the track is laid last */
  });
  it("buildTrack takes a game's own choices: an oval, a place in the world, its own points, no grandstands", () => {
    const o = buildTrack({ shape: "oval", at: { x: 40, z: -20 }, laps: 5, grandstands: 0, words: "neon city", seed: 3 });
    expect(o.parts.playMode.course.laps).toBe(5); expect(o.parts.stage.theme).toBe("city"); expect(o.provides).not.toContain("grandstands");
    const cx = o.parts.playMode.course.points.reduce((t, p) => t + p.x, 0) / 16; expect(Math.abs(cx - 40)).toBeLessThan(1);
    const mine = [{ x: 0, z: 0 }, { x: 60, z: 0 }, { x: 60, z: 60 }, { x: 0, z: 60 }], m = buildTrack({ shape: mine, theme: "snow" });
    expect(m.parts.playMode.course.points).toEqual(mine); expect(m.parts.frame.kind).toBe("snow");
  });
  it("a game's own code can call the block in the running game: Promis.track draws round its loop", async () => {
    const { bp } = planFor(RDR), E = await loadEngine(); await E.kit.blueprintWorld(bp, {}); await tick(10);
    expect(typeof globalThis.Promis?.track).toBe("function");
    const g = globalThis.Promis.track({ points: [{ x: -40, z: -40 }, { x: 40, z: -40 }, { x: 40, z: 40 }, { x: -40, z: 40 }], theme: "jungle", grandstands: 2 });
    expect(g.userData.stats.stands).toBe(2); expect(g.userData.stats.scenery.jungletree).toBeGreaterThan(50);
  }, 120000);
});
