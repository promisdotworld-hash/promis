// @ts-nocheck
/* Front K3: the arena from the words, things that break, the kit registered and picked, and the anime layer other kits can switch on.
   Fails on the code before it: makeArena, the "anime-arena" kit, pkArenaProps and pkAnimeLayer did not exist. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { makeArena, arenaKind, ARENA } from "@/lib/kits/anime-arena";
import { KITS, pickKit } from "@/lib/kits";

const K = () => new Function(fs.readFileSync("engine/src/99995a-anime.js", "utf8") + fs.readFileSync("engine/src/99995b-fighter.js", "utf8") + "; return { pkArenaProps, pkMatch, pkFighter, pkAnimeLayer, pkPanels, pkNameCard };")();

describe("front K3: the arena and the anime layer", () => {
  it("the arena kind follows the words in English and Swedish", () => {
    expect(arenaKind("an anime fight between two rival warriors on a shattered moon")).toBe("moon");
    expect(arenaKind("en animefight mellan två rivaler på en söndersprängd måne")).toBe("moon");
    expect(arenaKind("a ninja duel in a temple courtyard with wall running")).toBe("temple");
    expect(arenaKind("a street fight in a ruined city")).toBe("city");
    expect(arenaKind("two warriors fight")).toBe("plateau");
  });
  it("props stand clear of both starts and of each other, inside the floor; walls exist where the place has them; names are made, not borrowed", () => {
    for (const w of ["an anime fight on a shattered moon", "a ninja duel in a temple courtyard with wall running", "a street fight in a ruined city", "two rivals on a rocky plateau"]) {
      const A = makeArena(w); expect(A.props.length).toBeGreaterThan(5);
      for (const p of A.props) { expect(Math.hypot(p.x, p.z)).toBeLessThan(A.r); expect(Math.hypot(p.x - A.hero.x, p.z - A.hero.z)).toBeGreaterThan(p.r + 4); expect(Math.hypot(p.x - A.rival.x, p.z - A.rival.z)).toBeGreaterThan(p.r + 4); }
      for (let i = 0; i < A.props.length; i++) for (let j = i + 1; j < A.props.length; j++) expect(Math.hypot(A.props[i].x - A.props[j].x, A.props[i].z - A.props[j].z)).toBeGreaterThan(A.props[i].r + A.props[j].r);
      if (/temple|city/.test(w)) expect(A.walls.length).toBeGreaterThan(0);
      expect(A.hero.name).not.toBe(A.rival.name); expect(/goku|vegeta|naruto|sasuke/i.test(A.hero.name + A.rival.name)).toBe(false);
    }
    expect(makeArena("a hard fight on the moon").difficulty).toBe("hard"); expect(makeArena("a fight on the moon").difficulty).toBe("normal");
  });
  it("things break: a heavy smash into a pillar breaks it into debris, a heavy hit leaves a crater, a broken prop no longer blocks", () => {
    const { pkArenaProps, pkMatch, pkFighter } = K(), P = pkArenaProps([{ id: "pillar-0", kind: "pillar", x: 0, z: 2, r: 0.8, h: 6, hp: 150 }]);
    P.hit("pillar-0", 100); expect(P.list[0].broken).toBe(false); P.hit("pillar-0", 60); expect(P.list[0].broken).toBe(true); expect(P.list[0].debris).toBeGreaterThan(5); expect(P.near(0, 2, 1).length).toBe(0);
    const a = pkFighter({ id: "a", z: -1.2 }), b = pkFighter({ id: "b", z: 0.3, face: Math.PI }), M = pkMatch({ a, b }); a.cmd("heavy"); for (let i = 0; i < 40; i++) M.step(1 / 60);
    expect(M.props.craters.length).toBeGreaterThan(0);
    const c = pkFighter({ id: "a", z: -2 }), d = pkFighter({ id: "b", z: 30, face: Math.PI }), N = pkMatch({ a: c, b: d, props: [{ id: "rock-0", kind: "rock", x: 0, z: -0.2, r: 0.8, h: 2, hp: 30 }] }); c.cmd("L"); for (let i = 0; i < 30; i++) N.step(1 / 60);
    expect(N.props.list[0].broken, "a swing that misses the foe hits the rock in front").toBe(true);
  });
  it("the rim is soft: a fighter knocked past the floor's edge is pushed back in", () => {
    const { pkMatch, pkFighter } = K(), a = pkFighter({ id: "a", z: 33.5 }), b = pkFighter({ id: "b", z: -20, face: Math.PI }), M = pkMatch({ a, b, r: 34 }); a.vz = 30; for (let i = 0; i < 120; i++) M.step(1 / 60);
    expect(Math.hypot(a.x, a.z)).toBeLessThan(35.5);
  });
  it("kit 3 is registered and picked: by the brief's kit, and by words that ask for a fight, never by a place noun", () => {
    expect(KITS["anime-arena"]).toBe(ARENA); expect(ARENA.n).toBe(3);
    expect(pickKit("", { brief: { kit: "anime-arena" } })?.id).toBe("anime-arena");
    expect(pickKit("an anime fight between two rival warriors on a shattered moon")?.id).toBe("anime-arena");
    expect(pickKit("en animefight mellan två rivaler på en söndersprängd måne")?.id).toBe("anime-arena");
    expect(pickKit("a ninja duel in a temple courtyard with wall running")?.id).toBe("anime-arena");
    expect(pickKit("a temple on a moon")).toBe(null);
    const bp = ARENA.apply({ spawn: { x: 0, z: 0 } }, "an anime fight on a shattered moon"); expect(bp.kit).toBe("anime-arena"); expect(bp.arena.kind).toBe("moon");
  });
  it("the anime layer can be switched on by any kit: hit-stop holds the world, slow motion scales it, an ultimate runs, name cards and story panels show", () => {
    const { pkAnimeLayer, pkPanels } = K(), L = pkAnimeLayer({}); const h = L.hit("heavy", 1.5); expect(L.step(1 / 60)).toBe(0); for (let i = 0; i < 6; i++) L.step(1 / 60); expect(L.step(1 / 60)).toBeCloseTo(1 / 60, 5);
    L.slowmo(0.35, 1); expect(L.step(0.1)).toBeCloseTo(0.035, 5);
    const u = L.ultimate({}); expect(u.phase).toBe("cutin"); expect(L.card("Kazenri", "the Storm Fist").name).toBe("Kazenri");
    const P = L.storyBeats(["The sky cracked.", { line: "He came back.", mood: "tense" }]); expect(P.now().line).toBe("The sky cracked."); for (let i = 0; i < 140; i++) L.step(1 / 60); expect(P.now().line).toBe("He came back.");
    const off = pkAnimeLayer({}, { impact: false, presentation: false }); expect(off.hit("heavy").stop).toBe(0); expect(off.card("a", "b")).toBe(null);
    expect(h.stop).toBeGreaterThanOrEqual(0.06);
  });
});
describe("12 Dec 2026: an anime adventure is never a fight scene", () => {
  it("the arena fighter is picked only when the words ask for a fight, even when the brief names it", () => {
    expect(pickKit("A shonen anime action adventure", { brief: { kit: "anime-arena" } })).toBeNull();
    expect(pickKit("ett unikt roligt animespel", { brief: { kit: "anime-arena" } })).toBeNull();
    expect(pickKit("an anime fighting game, 1v1", { brief: { kit: "anime-arena" } })?.id).toBe("anime-arena");
  });
});
