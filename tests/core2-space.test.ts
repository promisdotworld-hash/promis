// @ts-nocheck
/* CORE-2: the space comes from the game design document, and self-play fix rounds can change the world.
   Stand-in models only (no paid calls, no key). The stand-ins answer generically from what they are given; nothing here encodes what a
   real model should design for a prompt (judged live: scripts/core2-live.ts). The words of each request are neutral on purpose, so a
   keyword reading of the words could not have produced what is checked: only the GDD and the architect's answer can. */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import fs from "node:fs";
import os from "node:os";
import anime0 from "./fixtures/visual-anime.json";
import { VisualAnalysis } from "@/lib/visual/schema";
import { blueprintOf } from "@/lib/visual/world";
import { evalScript } from "@/lib/visual/worldscript";
import { fakeGdd } from "./harness/core-fakes";
import { checkSpace, buildSpaceInterior, terrainScript, liftHex } from "@/lib/creation/space";
import { applyWorldOps, checkFix } from "@/lib/creation/fix";

const FACTORY = { words: "game idea number one", gdd: fakeGdd("Coin Mill", "interior", { world: { framing: "interior", spaces: [{ name: "Design Pit", purpose: "draw coins", look: "neon desks" }, { name: "Stamping Floor", purpose: "mint", look: "presses" }, { name: "Hype Room", purpose: "pump", look: "screens" }, { name: "Launch Ramp", purpose: "ship it", look: "rocket ramp" }], layout: "four storeys, one per stage", landmarks: ["a chart wall"], scale: "human", size: 60, time: "night", weather: "clear" } }) };
const FACTORY_SPACE = { tools: ["interior"], describe: "a four storey neon coin factory", size: 60, interior_kind: "lab", floors: 4, storey_height: 3.6, hall_name: "neon corridor", way_up: "both", floor_color: "#1a1a2e", wall_color: "#2a2a44", trim_color: "#ff00aa", light_color: "#88ffee", light_strips: true,
  rooms: [{ name: "Design Pit", role: "workshop", floor: 0, size: "l" }, { name: "Coffee Corner", role: "kitchen", floor: 0, size: "s" }, { name: "Stamping Floor", role: "workshop", floor: 1, size: "l" }, { name: "Coin Vault", role: "cargo", floor: 1, size: "m" }, { name: "Hype Room", role: "classroom", floor: 2, size: "l" }, { name: "Launch Ramp", role: "hangar", floor: 3, size: "l" }, { name: "Boss Office", role: "command", floor: 3, size: "m" }],
  things: [{ room: "Stamping Floor", name: "coin press", description: "a chunky neon coin press", count: 2, size: 2 }, { room: "Hype Room", name: "chart wall", description: "a wall of green candle charts", count: 1, size: 3 }] };
const SAMURAI = { words: "game idea number two", gdd: fakeGdd("Rain Duel", "open", { world: { framing: "open", spaces: [{ name: "Clearing", purpose: "the duel", look: "flat wet grass" }, { name: "Shrine Height", purpose: "the last stand", look: "a shrine on a hill" }], layout: "a valley between two ridges", landmarks: ["a shrine"], scale: "human", size: 240, time: "dusk", weather: "storm" } }) };
const SAMURAI_SPACE = { tools: ["terrain"], describe: "a storm valley of bamboo between ridges, a shrine on a height", size: 240, relief: 0.6, features: [{ kind: "ridge", x: -80, z: -60, r: 30, h: 28, to_x: 80, to_z: -70 }, { kind: "peak", x: 70, z: 60, r: 40, h: 34 }, { kind: "plateau", x: 0, z: 0, r: 22, h: 0.5 }],
  ground: "moss", plants: "bamboo", plant_density: 0.8, light_grade: "storm", weather: "storm", water: [{ kind: "river", x: -100, z: 20, r: 5, to_x: 100, to_z: 30 }] };

const GOOD = `G.state.score = 0; G.hud.text("goal", "Do it. E to act.", "tc"); G.every(() => { if (G.input.pressed("KeyE")) G.state.score++; if (G.state.score >= 5) G.win("Done!"); }); G.after(240, () => G.lose("Time"));`;
const seen = { space: [], fix: [], code: [] }; const prev = {};
beforeAll(() => {
  for (const k of ["CORE_DATA_DIR", "ANTHROPIC_API_KEY", "BLOB_READ_WRITE_TOKEN", "DATABASE_URL", "POSTGRES_URL"]) prev[k] = process.env[k];
  process.env.CORE_DATA_DIR = fs.mkdtempSync(os.tmpdir() + "/promis-core2-"); for (const k of ["ANTHROPIC_API_KEY", "BLOB_READ_WRITE_TOKEN", "DATABASE_URL", "POSTGRES_URL"]) delete process.env[k];
  globalThis.__PROMIS_RESEARCH_CALL = async () => ({ input: { feel: ["its feel"], visual: ["its look"], mechanics: ["its verbs"], pacing: ["rising"], engaging: ["again"], never: [], originals: [], refs: ["a game"] }, usage: {}, searches: 0, sources: [] });
  globalThis.__PROMIS_GDD_WRITE = async (_s, user) => (user.includes(FACTORY.words) ? FACTORY.gdd : SAMURAI.gdd);
  globalThis.__PROMIS_SPACE_WRITE = async (_s, user) => { seen.space.push(user); return user.includes("Coin Mill") ? FACTORY_SPACE : SAMURAI_SPACE; };
  globalThis.__PROMIS_DESIGN_WRITE = async () => ({ size: 240, time: "dusk", weather: "storm", light: "dim", ground: "moss", zones: [{ name: "Clearing", x: 0, z: 0, r: 20, kind: "area", description: "the duel" }, { name: "Shrine Height", x: 70, z: 60, r: 18, kind: "area", description: "the shrine" }, { name: "Edge", x: -60, z: 60, r: 14, kind: "edge", description: "edge" }], paths: [{ from: "Clearing", to: "Shrine Height", width: 4 }],
    buildings: [{ name: "Shrine", zone: "Shrine Height", x: 70, z: 60, w: 8, d: 8, h: 7, description: "a small wooden shrine with a curved roof and paper lanterns" }], dressing: [], hero: { name: "Hero", description: "a duelist" }, npcs: [], enemies: [], spawn: { x: 0, z: 0 } });
  globalThis.__PROMIS_CODER_WRITE = async (_s, user) => { seen.code.push(user); return { title: "T", design: "d", controls: ["E act"], code: GOOD }; };
  globalThis.__PROMIS_FIX_WRITE = async (_s, user) => { seen.fix.push(user); const press = (user.match(/Thing (space-t0-coin-press-\d)/) ?? [])[1];
    return user.includes("Fix round 1") ? { verdict: "the press blocks the way and the hype room lacks a screen", ops: [...(press ? [{ op: "move", id: press, x: 0, z: -9 }] : []), { op: "add", name: "hype screen", description: "a huge neon screen of rising charts", size: 2, count: 1, near: "Hype Room" }, { op: "room.add", name: "Rug Pull Exit", role: "airlock", floor: 3, room_size: "s" }, { op: "light", time: "night", exposure: 1.1 }], code_fixes: ["show the coin count in the top right"] }
      : { verdict: "it serves the design now", ops: [], code_fixes: [] }; };
});
afterAll(() => { for (const k of ["__PROMIS_RESEARCH_CALL", "__PROMIS_GDD_WRITE", "__PROMIS_SPACE_WRITE", "__PROMIS_DESIGN_WRITE", "__PROMIS_CODER_WRITE", "__PROMIS_FIX_WRITE"]) delete globalThis[k]; for (const [k, v] of Object.entries(prev)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; } });

async function build(words, stop) {
  const { store } = await import("@/lib/store"), D = await import("@/lib/creation/director"), anime = VisualAnalysis.parse(anime0), fetcher = (async () => new Response("no", { status: 404 })) as typeof fetch;
  const env = { PROMIS_PAINT: "0", PROMIS_KIT: "library", PROMIS_CORE: "on", PROMIS_ART: "off" };
  let project = { id: `prj_c2${Math.random().toString(36).slice(2, 8)}`, ownerId: "acc_c2", name: "World", prompt: words, createdAt: "", updatedAt: "", dna: null, messages: [], versions: [], current: 0, activity: [] };
  await store.saveProject(project); const intent = { mode: "world", subject: words, kind: "environment", size: null, massive: false, where: { kind: "none" }, reason: "" }, ctx = { project, env };
  let j = await D.newJob(words, intent, await D.plan(intent, ctx), ctx);
  for (let k = 0; k < 20; k++) { j.state = "running"; for (const s of j.steps) if (["world.models", "world.paint", "world.art", "qa.scene"].includes(s.cap)) s.state = "done";
    project = (await store.getProject(project.id, "acc_c2")) ?? project; j = await D.advance(j, project, { env, fetcher, budgetMs: 8000, analyze: async () => anime, tier: "standard" }); if (stop(j)) break; }
  project = await store.getProject(project.id, "acc_c2"); return { j, project, bp: blueprintOf(project.versions.find((v) => v.n === project.current).files) };
}
const st = (j, cap) => j.steps.filter((s) => s.cap === cap);

describe("CORE-2: the space comes from the GDD", () => {
  it("a four-storey neon factory GDD builds a four-storey interior with the design's rooms, not an island", async () => {
    const { j, bp } = await build(FACTORY.words, (j) => !!st(j, "world.fromText").find((s) => s.state === "applied"));
    expect(st(j, "world.space")[0]?.state).toBe("applied"); expect(st(j, "world.fromText")[0].needs).toContain(st(j, "world.space")[0].id);
    expect(seen.space.some((u) => u.includes("Coin Mill") && u.includes("Stamping Floor"))).toBe(true);
    expect(bp.mode).toBe("interior"); expect(bp.water).toBeFalsy(); expect(bp.vegetation ?? []).toEqual([]); expect(bp.structures).toEqual([]);
    const decks = new Set(bp.interior.rooms.map((r) => r.deck ?? 0)); expect([...decks].sort()).toEqual([0, 1, 2, 3]);
    const names = bp.interior.rooms.map((r) => r.name); for (const n of ["Design Pit", "Stamping Floor", "Hype Room", "Launch Ramp", "Coin Vault", "Boss Office"]) expect(names).toContain(n);
    expect(bp.interior.rooms.find((r) => r.name === "Launch Ramp").deck).toBe(3); expect(bp.interior.rooms.find((r) => r.name === "Stamping Floor").deck).toBe(1);
    expect(bp.interior.stairs.map((s) => [s.from, s.to])).toEqual([[0, 1], [1, 2], [2, 3]]); expect(bp.interior.lifts.length).toBe(3);
    expect(bp.interior.wall).toBe(liftHex("#2a2a44", 0.06)); /* FIXIN: the design's dark wall, lifted to readable */ expect(bp.interior.extras.strips).toBe(true);
    /* every room has a door into its hall, on its own floor */
    for (const r of bp.interior.rooms.filter((r) => !r.id.startsWith("hall-"))) expect(bp.interior.doors.some((d) => (d.deck ?? 0) === (r.deck ?? 0) && Math.abs(d.x - r.x) <= r.w / 2 + 0.01 && Math.abs(Math.abs(d.z) - (Math.abs(r.z) - r.d / 2)) < 0.05)).toBe(true);
    /* the room things stand in their rooms, on their floor */
    const presses = bp.props.filter((p) => p.family?.includes("coin-press")); expect(presses.length).toBe(2);
    const sf = bp.interior.rooms.find((r) => r.name === "Stamping Floor"); for (const p of presses) { expect(p.room).toBe(sf.id); expect(Math.abs(p.x - sf.x)).toBeLessThanOrEqual(sf.w / 2); expect(p.y).toBeCloseTo(1 * (3.6 + 0.4), 1); }
    expect(j.log.map((l) => l.msg).join("\n")).toMatch(/4 floors/);
  }, 170000);

  it("an open-biome GDD builds terrain with its relief, water, plants and weather from the architect", async () => {
    const { j, bp } = await build(SAMURAI.words, (j) => !!st(j, "world.fromText").find((s) => s.state === "applied"));
    expect(bp.mode).not.toBe("interior"); const sc = bp.terrain.format.script;
    expect(sc.ops.map((o) => o.op)).toEqual(expect.arrayContaining(["ridge", "peak", "plateau", "noise"]));
    expect(sc.look.plants).toBe("bamboo"); expect(sc.look.weather).toBe("storm"); expect(sc.look.grade).toBe("storm"); expect(sc.water.some((w) => w.kind === "river")).toBe(true); expect(sc.settle).toEqual([]);
    const ev = evalScript(sc); expect(ev.height(70, 60) - ev.height(0, 0)).toBeGreaterThan(20); /* the peak stands over the duel clearing */
    expect(j.log.map((l) => l.msg).join("\n")).toMatch(/relief 0\.60/);
  }, 170000);

  it("a fix round applies world ops and code repairs as new versions, at most two rounds", async () => {
    const { j, bp, project } = await build(FACTORY.words, (j) => st(j, "world.fix").length >= 2 && st(j, "world.fix").every((s) => ["applied", "skipped"].includes(s.state)) && st(j, "world.code").every((s) => ["applied", "skipped"].includes(s.state)));
    const fx = st(j, "world.fix"); expect(fx.length).toBe(2); expect(fx[0].state).toBe("applied"); expect(fx[0].output.applied.length).toBeGreaterThanOrEqual(4);
    expect(seen.fix.some((u) => u.includes("THE GAME DESIGN DOCUMENT") && u.includes("Room f") && u.includes("THE PLAY TEST OF THE CODE"))).toBe(true);
    expect(bp.interior.rooms.some((r) => r.name === "Rug Pull Exit" && r.deck === 3)).toBe(true);
    expect(bp.props.some((p) => p.family?.startsWith("fix-hype-screen") && p.room === bp.interior.rooms.find((r) => r.name === "Hype Room").id)).toBe(true);
    expect(bp.style.time).toBe("night");
    const codes = st(j, "world.code"); expect(codes.length).toBe(2); expect(codes[1].input.fixes).toEqual(["show the coin count in the top right"]);
    expect(seen.code.some((u) => u.includes("show the coin count in the top right"))).toBe(true);
    expect(project.versions.some((v) => /^Fix round 1/.test(v.summary))).toBe(true);
    expect(fx[1].output.applied).toEqual([]); expect(st(j, "world.fix").length).toBe(2); /* capped */
  }, 170000);
});

describe("CORE-2: space and fix units", () => {
  it("checkSpace asks for every indoor space of the design as a room", () => {
    const r = checkSpace({ ...FACTORY_SPACE, rooms: FACTORY_SPACE.rooms.slice(0, 2) }, FACTORY.gdd); expect(r.faults.join(" ")).toMatch(/Hype Room/);
    const I = buildSpaceInterior(checkSpace(FACTORY_SPACE, FACTORY.gdd).plan.interior, 3); expect(I.interior.rooms.filter((r) => r.name.startsWith("stairwell")).length).toBe(4);
  });
  it("terrainScript keeps the land walkable and the start on it", () => { const sc = terrainScript(checkSpace(SAMURAI_SPACE, SAMURAI.gdd).plan.terrain, 240, 5); expect(sc.spawn).toBeTruthy(); expect(Math.abs(sc.spawn.x)).toBeLessThan(120); });
  it("checkFix drops ops on things that do not exist; applyWorldOps keeps a moved thing inside its room", () => {
    const I = buildSpaceInterior(checkSpace(FACTORY_SPACE, FACTORY.gdd).plan.interior, 1).interior, room = I.rooms.find((r) => r.name === "Coin Vault");
    const bp = { size: 60, mode: "interior", interior: I, props: [{ id: "p1", kind: "prop", x: room.x, z: room.z, y: 4, size: 1, room: room.id }], structures: [], families: [], style: {}, effects: {} };
    const plan = checkFix({ verdict: "v", ops: [{ op: "move", id: "nope", x: 0, z: 0 }, { op: "move", id: "p1", x: 999, z: 999 }], code_fixes: [] }, bp); expect(plan.ops.length).toBe(1);
    const r = applyWorldOps(bp, plan.ops); const p = r.bp.props[0], into = r.bp.interior.rooms.find((q) => q.id === p.room); expect((into.deck ?? 0)).toBe(1); expect(Math.abs(p.x - into.x)).toBeLessThanOrEqual(into.w / 2); expect(Math.abs(p.z - into.z)).toBeLessThanOrEqual(into.d / 2);
  });
});
