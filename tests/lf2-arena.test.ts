// @ts-nocheck: the page is a stand-in (tests/harness/engine-env.mjs); the engine is the real bundle
/* LF2: live faults in the anime arena (play-test on promis.world, test tier, "an anime fighting game where two martial artists with energy
   blasts duel in a ruined arena on a floating rock above the clouds"): the title was only "Anime", the fight ran while the world was still
   building, the hero stood on the rival's head, the arena was grey city blocks instead of a floating rock, and the world's hearts showed
   beside the fight's own health bars. */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { planFor } from "./harness/see-world";
import { loadEngine, advance, now, FakeRenderer } from "./harness/engine-env.mjs";
import { ARENA, arenaKind, makeArena } from "@/lib/kits/anime-arena";
import { cleanVision, placeTitle } from "@/lib/creation/vision";

const LIVE = "an anime fighting game where two martial artists with energy blasts duel in a ruined arena on a floating rock above the clouds";
const quiet = () => { const w = console.warn, e = console.error; console.warn = () => {}; console.error = () => {}; return () => { console.warn = w; console.error = e; }; };
const flush = () => new Promise((r) => setTimeout(r, 0));
const tick = async (n, dt = 33) => { const R = FakeRenderer.last; for (let i = 0; i < n; i++) { advance(dt); R.loopFn(now()); if (i % 10 === 9) await flush(); } };
const key = (code, down = true) => globalThis.dispatchEvent({ type: down ? "keydown" : "keyup", code, target: {}, preventDefault() {} });
const world = async (words) => { const E = await loadEngine(), { bp: base } = planFor("a quiet valley"), bp = ARENA.apply(base, words); const w = await E.kit.blueprintWorld(bp, {}); await tick(4); await flush(); return w; };

describe("LF2: the anime arena from the live play-test", () => {
  it("the live words are a sky arena: a floating rock with broken pillars and rubble, no city walls or crates", () => {
    expect(arenaKind(LIVE)).toBe("sky");
    expect(arenaKind("a ruined city street brawl")).toBe("city");
    const A = makeArena(LIVE);
    expect(A.props.some((p) => p.kind === "wall" || p.kind === "crate"), "no grey city blocks").toBe(false);
    expect(A.props.filter((p) => p.kind === "pillar").length).toBeGreaterThanOrEqual(5);
    expect(A.props.some((p) => p.broken), "some pillars are broken").toBe(true);
    expect(A.look.ground).toMatch(/floating rock/);
    expect(ARENA.words.test(LIVE)).toBe(true);
  });

  it("a title that is only a genre names the place", () => {
    expect(placeTitle("Anime", [{ name: "The Cracked Ring" }])).toBe("The Cracked Ring"); /* LF6: the place only, never a genre prefix */
    expect(placeTitle("Kart: Candy Mountain", [{ name: "Sugar Peak Start" }])).toBe("Candy Mountain");
    expect(placeTitle("Skyfall Duel", [{ name: "The Cracked Ring" }])).toBe("Skyfall Duel");
    const v = cleanVision({ title: "Anime", places: [{ name: "The Cracked Ring", what: "a round arena" }, { name: "Pillar Row", what: "broken pillars" }] } as never, "model");
    expect(v.title).toBe("The Cracked Ring");
  });

  it("the match waits for the player: no time runs and nobody moves before the first key; then the round starts", async () => { const done = quiet();
    try { const w = await world(LIVE), F = w.arenaFight; expect(!!F).toBe(true);
      const a0 = { x: F.a.x, z: F.a.z }, b0 = { x: F.b.x, z: F.b.z };
      await tick(120);
      expect(F.ready, "not started by itself").toBe(false); expect(F.match.t, "no round time runs").toBe(0);
      expect(Math.hypot(F.a.x - a0.x, F.a.z - a0.z) + Math.hypot(F.b.x - b0.x, F.b.z - b0.z), "nobody moves").toBeLessThan(0.01);
      expect(F.a.hp).toBe(F.a.maxHp);
      const hud = [...(globalThis.document?.body?.children || [])].find((e) => e.className === "pk-arena-hud"); if (hud) expect(String(hud.innerHTML)).toMatch(/to fight/);
      key("KeyJ"); await tick(2); key("KeyJ", false); await tick(30);
      expect(F.ready).toBe(true); expect(F.match.t).toBeGreaterThan(0.5);
    } finally { done(); } }, 120000);

  it("two fighters never share a place: one cannot stand on the other's head", async () => { const done = quiet();
    try { const w = await world(LIVE), F = w.arenaFight; F.ready = true; F.rival.wait = 99;
      F.a.x = 0; F.a.z = 0; F.a.y = 1.7; F.a.vy = 0; F.a.grounded = false; F.b.x = 0.05; F.b.z = 0; F.b.y = 0;
      await tick(40);
      const d = Math.hypot(F.a.x - F.b.x, F.a.z - F.b.z);
      expect(d, "pushed apart sideways").toBeGreaterThan(1.2);
      F.a.x = 3; F.a.z = 3; F.a.y = 0; F.b.x = 3.1; F.b.z = 3; F.b.y = 0; await tick(4);
      expect(Math.hypot(F.a.x - F.b.x, F.a.z - F.b.z)).toBeGreaterThan(1.2);
    } finally { done(); } }, 120000);

  it("the sky arena draws a floating rock over a sea of clouds; the world's hearts stand down for the fight's own bars", async () => { const done = quiet();
    try { const w = await world(LIVE), F = w.arenaFight;
      expect(!!F.meshes.rock, "the floating rock under the ring").toBe(true);
      expect(F.meshes.clouds && F.meshes.clouds.children.length, "a sea of clouds").toBeGreaterThan(20);
      expect(F.meshes.clouds.children.every((c) => c.position.y < F.origin.y - 30), "the clouds are below").toBe(true);
      expect(F.meshes.cracks.length).toBeGreaterThan(4);
      expect(globalThis.__pkKitHealth, "the fighter owns the health").toBe(true);
      const pillar = [...F.meshes.props.entries()].find(([id]) => /^pillar/.test(id)); expect(pillar && pillar[1].children.length, "a pillar has a plinth and a top, not a bare cylinder").toBeGreaterThanOrEqual(2);
      const src = readFileSync("engine/src/99991-first-play.js", "utf8"); expect(src).toMatch(/__pkKitHealth[^;]*q\("\.hearts"\)\.style\.display = "none"/);
    } finally { done(); } }, 120000);

  it("once the world is built the Lab's notice no longer says it is still being made", () => {
    const src = readFileSync("src/components/lab/Creator.tsx", "utf8");
    expect(src).toMatch(/readiness\.complete \? "The world is ready\. Play it now\."/);
  });
});
