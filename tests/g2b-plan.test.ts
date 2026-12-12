// Front G2b: one game owner. A new world's game is planned once, before the land, from the creator's sentence; the land holds the places it
// needs; the game laid, its people and their lines all read that one plan; a chat-asked game replaces the old one unless both are asked for.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { planGame, bindPlan, lifeOps, gamesIn, oneGame, SIZE_M, preferred } from "@/lib/creation/game-plan";
import { ensureNeeds, holderOf } from "@/lib/visual/place-needs";
import { withFirstLife, layGame, castLooks, withFirstShape } from "@/lib/creation/director";
import { playByRules, playForBlueprint } from "@/lib/creation/firstplay";
import { worldBrief } from "@/lib/creation/vision";
import { namedPlaces } from "@/lib/visual/coherence";
import { scriptByRules } from "@/lib/visual/worldscript-plan";
import { planWithScript } from "@/lib/visual/world";
import { VisualAnalysis } from "@/lib/visual/schema";
import { lockFrom } from "@/lib/visual/style-lock";

type AnyBp = Record<string, any>;
const seedOf = (w: string) => { let h = 7; for (let i = 0; i < w.length; i++) h = (h * 31 + w.charCodeAt(i)) >>> 0; return h % 100000; };
const A = VisualAnalysis.parse(JSON.parse(fs.readFileSync("tests/fixtures/visual-anime.json", "utf8")));
/** The new order, by rules: plan the game, lay the land with its needs, bind, people, the one game. */
function world(words: string, vision?: AnyBp) {
  const fp = playByRules(words), plan0 = planGame(words, { vision: vision as never, play: fp });
  const raw = scriptByRules(words, seedOf(words)), held = ensureNeeds(raw, plan0.needs);
  let bp = planWithScript(A, lockFrom(A, { prompt: words }), { prompt: words, tier: "standard", gameplay: true } as never, held.script) as AnyBp;
  bp.play = playForBlueprint(fp, "trellis");
  const plan = bindPlan(plan0, namedPlaces(bp as never));
  bp = withFirstLife(bp as never, { ops: lifeOps(plan) as never }) as AnyBp; bp = castLooks(bp as never, words) as AnyBp;
  bp = layGame(bp as never, words, plan) as AnyBp;
  return { bp, plan, held };
}
const dist = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

const TWENTY = [
  "a desert canyon with a river", "a pirate harbour with a lighthouse", "a medieval walled town", "a samurai castle town on terraces",
  "a neon city in the rain", "a viking village by a fjord", "a frozen lake town", "a space station: repair the broken reactor",
  "a jungle temple full of traps", "a quiet fishing village where you sell your catch at the market", "a haunted swamp at the edge of a forest",
  "an oasis town where a caravan must reach the bazaar", "a mountain monastery above the clouds", "a candy kingdom with a gingerbread castle",
  "a crashed starship in the dunes", "a cozy farm valley", "a dwarven mine under a mountain", "a coral reef village by the sea",
  "a cyber slum under a highway", "a bandit camp in the hills where captives must be freed",
];

describe("one game plan, written before the land", () => {
  it("is written by the rules from the words alone, with one goal, its stages, its places and the sizes of its things", () => {
    for (const w of TWENTY) {
      const p = planGame(w); expect(p.goal.length, w).toBeGreaterThan(5); expect(p.stages.length, w).toBeGreaterThan(0); expect(p.hud).toBe("objective");
      for (const t of p.things) { const b = SIZE_M[t.size]; expect(t.height, `${w}: ${t.name}`).toBeGreaterThanOrEqual(b.min); expect(t.height, `${w}: ${t.name}`).toBeLessThanOrEqual(b.max); }
      expect(p.goal).not.toMatch(/\u2014/);
    }
  });
  it("names a place the sentence names by the sentence's own word, and the rest by the place's culture", () => {
    expect(planGame("a space station: repair the broken reactor").needs.map((n) => n.name)).toContain("the reactor");
    expect(planGame("a quiet fishing village where you sell your catch at the market").needs.map((n) => n.name).join(" ")).toMatch(/market/);
    const desert = planGame("an oasis town where a caravan must reach the bazaar"); expect(desert.shape).toBe("escort"); expect(desert.needs.map((n) => n.name)).toContain("the bazaar");
  });
  it("a world played from a seat or as a hand over the land sets no foe and no wild twist", () => {
    const p = planGame("a top-down kart racing game in a candy kingdom"); expect(p.calm).toBe(true); expect(p.foes).toEqual([]); expect(["none", "clock", "storm"]).toContain(p.twist);
  });
});

describe("the land holds the places the game needs", () => {
  it("a need the land already names is held there; one it lacks becomes a named zone inside a settlement (a town's place) or by the water", () => {
    const s = scriptByRules("a pirate harbour with a lighthouse", 11) as AnyBp, names = [...(s.zones ?? []).map((q: AnyBp) => q.name), ...(s.marks ?? []).map((m: AnyBp) => m.name)];
    const r = ensureNeeds(s as never, [{ name: "the fish market", kind: "civic", hint: ["market", "fish"] }, { name: names[0] ?? "the quay", kind: "civic", hint: [] }]);
    expect(r.held.length + r.added.length + r.left.length).toBe(2);
    if (names[0]) expect(r.held).toContain(names[0]);
    for (const n of r.added) { const z = (r.script as AnyBp).zones.find((q: AnyBp) => q.name === n); expect(z).toBeTruthy(); expect(z.r).toBe(8); }
    expect(holderOf(["The Old Bazaar", "the well"], { name: "the market", kind: "civic", hint: ["bazaar", "market"] })).toBe("The Old Bazaar");
  });
  it("inside a station the rooms are the places: no zone is added, the game binds to the rooms by name", () => {
    const s = scriptByRules("a space station", 5) as AnyBp; if (!(s.rooms ?? []).length) return; const r = ensureNeeds(s as never, [{ name: "the reactor", kind: "civic", hint: ["reactor"] }]);
    expect(r.added).toEqual([]); expect(r.left).toEqual(["the reactor"]);
  });
});

describe("one game in the world, at its places", () => {
  it("over twenty varied sentences: one game panel (a rules game, no quest), the first play gathers and beats nothing beside it, and the plan is kept", () => {
    for (const w of TWENTY) { const { bp } = world(w); const g = gamesIn(bp); expect(g.rules, w).toBe(true); expect(g.quests, w).toBe(0); expect(bp.play?.shaped, w).toBe(true); expect(bp.game?.v, w).toBe(1); expect(String(bp.game?.goal ?? "").length, w).toBeGreaterThan(5); }
  });
  it("every place the plan needs is bound to a named place of the land, and its people stand at their places with the plan's lines", () => {
    let bound = 0, needs = 0;
    for (const w of TWENTY) { const { bp, plan } = world(w); const places = namedPlaces(bp as never);
      needs += plan.needs.length; bound += Object.keys(plan.bound ?? {}).length;
      for (const p of plan.people) { const place = places.find((q) => q.name === p.at), npc = (bp.life?.npcs ?? []).find((n: AnyBp) => n.name === p.name); expect(npc, `${w}: ${p.name}`).toBeTruthy(); if (place && npc) expect(dist(npc, place), `${w}: ${p.name} at ${p.at}`).toBeLessThan(Math.max(28, place.r * 1.5)); }
      const giver = (bp.life?.npcs ?? [])[0]; expect(giver?.lines?.[0] ?? "", w).toMatch(/Good that you came/);
    }
    expect(bound / Math.max(1, needs)).toBeGreaterThanOrEqual(0.85);
  });
  it("the game stands at the plan's places: what the shape treats as the sentence's own places are the bound ones", () => {
    const { plan } = world("a space station: repair the broken reactor"); expect(preferred(plan).join(" ")).toMatch(/reactor/i);
    const { bp: b2, plan: p2 } = world("an oasis town where a caravan must reach the bazaar"); const where = preferred(p2)[0], place = namedPlaces(b2 as never).find((q) => q.name === where);
    expect(place).toBeTruthy(); const sc = b2.life.rules.script; const near = [...(sc.zones ?? []), ...(sc.things ?? [])].some((q: AnyBp) => Number.isFinite(q.x) && dist(q as { x: number; z: number }, place!) < 12); expect(near).toBe(true);
  });
});

describe("live fixture: the owner's canyon had a quest and a caravan game at once", () => {
  const canyon = JSON.parse(fs.readFileSync("tests/fixtures/live-canyon-vision.json", "utf8")), brief = worldBrief(canyon.message, canyon.vision);
  it("planned in the new order it has one game, its people at its places, and no quest beside it", () => {
    const { bp, plan } = world(brief, canyon.vision); const g = gamesIn(bp);
    expect(g.rules).toBe(true); expect(g.quests).toBe(0); expect(bp.play.shaped).toBe(true);
    expect(plan.needs.length).toBeGreaterThan(0); expect(Object.keys(plan.bound ?? {}).length).toBe(plan.needs.length);
  });
  it("the old way (a quest from the life call, then the shape) still yields one game when a quest is already there", () => {
    const { bp } = world(brief, canyon.vision); const withQuest = { ...bp, life: { ...bp.life, rules: {}, quests: [{ id: "quest-1", title: "The Dying River", steps: [{ kind: "collect", target: "Water Bead", count: 8 }] }] } };
    const out = withFirstShape(withQuest as never, brief) as AnyBp; const g = gamesIn(out); expect(g.rules && g.quests).toBeFalsy();
  });
});

describe("one game after a chat change", () => {
  const base = () => ({ play: { shaped: true }, life: { rules: { script: { title: "The caravan run", rules: [{ on: { t: "start" }, do: [{ a: "objective", text: "See the caravan through" }] }] } }, quests: [] as AnyBp[] } });
  it("a quest asked in the chat takes the place of the world's game, and says so", () => {
    const before = base(), after = JSON.parse(JSON.stringify(before)); after.life.quests.push({ id: "q", title: "The lost ring", steps: [{ kind: "find", target: "ring" }] });
    const r = oneGame(before, after, "give me a quest to find a lost ring"); expect(gamesIn(r.bp).rules).toBe(false); expect(gamesIn(r.bp).quests).toBe(1); expect(r.note).toMatch(/one goal at a time/);
    expect((r.bp as AnyBp).play.quest).toBe(true);
  });
  it("a rules game asked in the chat takes the place of a quest; asked with 'also' both stand, the new one marked", () => {
    const before = { play: {}, life: { quests: [{ id: "q", title: "The Dying River", steps: [{ kind: "talk", target: "Elder" }] }] } } as AnyBp, after = JSON.parse(JSON.stringify(before)); after.life.rules = { script: { title: "A race", rules: [] } };
    const r = oneGame(before, after, "make this a race with three laps"); expect(gamesIn(r.bp).quests).toBe(0); expect(gamesIn(r.bp).rules).toBe(true);
    const both = oneGame(before, after, "also add a race with three laps"); expect(gamesIn(both.bp).quests).toBe(1); expect((both.bp as AnyBp).life.rules.script.title).toMatch(/^Also: /);
  });
  it("a change that adds no game changes nothing", () => { const b = base(); expect(oneGame(b, JSON.parse(JSON.stringify(b)), "add a tree").note).toBeUndefined(); });
});
