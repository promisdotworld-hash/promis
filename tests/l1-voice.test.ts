// Front L1: the world's voice. The vision call also writes who the hero meets (names, roles, wants, lines), the one hook and rumours and signs;
// the plan binds it: the hook is the plan's goal, people stand at places the plan holds, rumours at places that exist. Without a model the
// rules give people of the place's culture whose lines are the vision's own words. People keep a day of their own on walkable ground, and
// stand-ins fit the place: a figure plays only where it honestly fits, else the engine's plain figure dressed as people of the place dress.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { planGame, bindPlan, lifeOps, giveVoice, greetFor } from "@/lib/creation/game-plan";
import { cleanVoice, cleanVision } from "@/lib/creation/vision";
import { ensureNeeds } from "@/lib/visual/place-needs";
import { withFirstLife, layGame, castLooks } from "@/lib/creation/director";
import { playByRules, playForBlueprint } from "@/lib/creation/firstplay";
import { namedPlaces } from "@/lib/visual/coherence";
import { scriptByRules } from "@/lib/visual/worldscript-plan";
import { planWithScript } from "@/lib/visual/world";
import { VisualAnalysis } from "@/lib/visual/schema";
import { lockFrom } from "@/lib/visual/style-lock";
import { personLook, standFor, plainCulture } from "@/lib/assets/cast";

type AnyBp = Record<string, any>;
const seedOf = (w: string) => { let h = 7; for (let i = 0; i < w.length; i++) h = (h * 31 + w.charCodeAt(i)) >>> 0; return h % 100000; };
const A = VisualAnalysis.parse(JSON.parse(fs.readFileSync("tests/fixtures/visual-anime.json", "utf8")));
function world(words: string, vision?: AnyBp) {
  const fp = playByRules(words), plan0 = planGame(words, { vision: vision as never, play: fp });
  const raw = scriptByRules(words, seedOf(words)), held = ensureNeeds(raw, plan0.needs);
  let bp = planWithScript(A, lockFrom(A, { prompt: words }), { prompt: words, tier: "standard", gameplay: true } as never, held.script) as AnyBp;
  bp.play = playForBlueprint(fp, "trellis");
  const plan = bindPlan(plan0, namedPlaces(bp as never));
  bp = withFirstLife(bp as never, { ops: lifeOps(plan) as never }) as AnyBp; bp = castLooks(bp as never, words) as AnyBp;
  bp = layGame(bp as never, words, plan) as AnyBp;
  return { bp, plan };
}
/* the live canyon's vision as the model wrote it (recorded), with the voice a model writes in the same call (stubbed: the network is off) */
const LIVE = JSON.parse(fs.readFileSync("tests/fixtures/live-canyon-vision.json", "utf8"));
const CANYON_VOICE = cleanVoice({
  hook: "The river drops each day; find what chokes the Spring Gate before Low Bend goes dry.",
  people: [
    { name: "Elder Odra", role: "village elder", want: "water for the children of Low Bend", place: "Low Bend", gives: true, lines: ["The river was a hand deep at the reeds last moon. Now it is a finger.", "My grandmother said the water comes from the Spring Gate."] },
    { name: "Sefa", role: "water seller", want: "to sell her last skins before they spoil", place: "Low Bend", lines: ["Two coins a skin, and that is a kind price this week.", "Nobody crosses the Salt Flats without water. Nobody."] },
    { name: "Kesh", role: "rope-bridge keeper", want: "someone to help mend the planks", place: "The Rope Bridges", lines: ["Walk light. The ropes remember every foot.", "The wind talks louder up here than down there."] },
    { name: "Ghost", role: "a voice", want: "nothing", place: "The Moon Market", lines: ["You will never see me."] },
  ],
  rumours: [{ line: "They say a rock fell at the Spring Gate the night the river began to drop.", place: "The Spring Gate" }, { line: "Someone saw lights at the Glass Tower.", place: "The Glass Tower" }],
  signs: [{ text: "Low Bend. Water for all who share.", place: "Low Bend" }],
});
const VISION = { ...LIVE.vision, voice: CANYON_VOICE };

describe("the voice is written with the vision and kept honest", () => {
  it("cleanVoice keeps one giver, clips lines and turns long dashes into commas", () => {
    const v = cleanVoice({ hook: "Find the well — now", people: [{ name: "A", role: "r", place: "p", lines: ["one"], gives: true }, { name: "B", role: "r", place: "p", lines: ["two — three"], gives: true }, { name: "", role: "r", place: "p", lines: ["x"] }] })!;
    expect(v.people.map((p) => p.gives)).toEqual([true, false]);
    expect(v.people.length).toBe(2);
    expect(JSON.stringify(v)).not.toMatch(/[–—]/);
    expect(cleanVision({ title: "T", voice: v } as never, "model").voice?.people.length).toBe(2);
  });
  it("the tool schema asks for the voice in the same call, and the prompt stays small", async () => {
    const src = fs.readFileSync("src/lib/creation/vision.ts", "utf8");
    expect(src).toMatch(/voice: \{ type: "object", required: \["hook", "people"\]/);
    const sys = /const SYSTEM = `([\s\S]*?)`;/.exec(src)![1];
    expect(sys.length).toBeLessThan(3200); /* measured, see docs/loop/L1.md */
  });
});

describe("the live canyon with the model's voice: one game, named people, places that exist", () => {
  const { bp, plan } = world(LIVE.message, VISION);
  const npcs: AnyBp[] = bp.life?.npcs ?? [], places = namedPlaces(bp as never);
  it("the people are the voice's own, with their lines, and the one who gives the game says the plan's goal", () => {
    expect(npcs.map((n) => n.name)).toEqual(expect.arrayContaining(["Elder Odra", "Sefa", "Kesh"]));
    const giver = npcs.find((n) => n.gives)!; expect(giver.name).toBe("Elder Odra");
    expect(giver.lines.at(-1)).toBe(`${plan.goal}.`);
    expect(giver.lines[0]).toMatch(/finger/);
    expect(giver.stages.length).toBe(plan.stages.length); expect(giver.done).toMatch(/It is done/);
    expect(plan.voice?.by).toBe("model"); expect(plan.voice?.hook).toMatch(/Spring Gate/);
  });
  it("one game panel: no quest is added beside the plan's game", () => {
    const quests = (bp.life?.quests ?? []).filter((q: AnyBp) => (q?.steps?.length ?? 0) >= 1);
    expect(quests.length).toBe(0); expect(bp.game?.voice?.hook).toBeTruthy();
  });
  it("every person stands at a place the land holds; a place the land never had is not used", () => {
    for (const p of plan.people) expect(plan.needs.some((n) => (plan.bound?.[n.name] ?? n.name) === p.at) || p.at === plan.stages[0]?.at).toBe(true);
    expect(plan.needs.map((n) => n.name)).toEqual(expect.arrayContaining(["Low Bend"]));
    expect(JSON.stringify(plan)).not.toMatch(/Moon Market|Glass Tower/);
    expect(plan.voice!.rumours.map((r) => r.at)).not.toContain("");
    for (const n of npcs) { const at = plan.people.find((p) => p.name === n.name)!.at, pl = places.find((q: AnyBp) => q.name === at); if (pl) expect(Math.hypot(n.x - pl.x, n.z - pl.z)).toBeLessThan(26); }
  });
  it("a rumour that points to a held place is said by a local", () => {
    const all = npcs.filter((n) => !n.gives).flatMap((n) => n.lines); expect(all.join(" ")).toMatch(/rock fell at the Spring Gate/);
  });
  it("the day of a person who has one is two or more spots on land, inside the world", () => {
    const withDay = npcs.filter((n) => Array.isArray(n.routine)); expect(withDay.length).toBeGreaterThan(0);
    for (const n of withDay) for (const [x, z] of n.routine) { expect(Math.abs(x)).toBeLessThan(bp.size / 2); expect(Math.abs(z)).toBeLessThan(bp.size / 2); }
  });
  it("stand-ins fit the place: no anime hero or ninja for the canyon's people, they are drawn plain and dressed for the desert", () => {
    for (const n of npcs) { expect(n.asset?.route === "procedural" ? n.asset.builder : n.asset?.ref).not.toMatch(/nyx|seraphine|vesper|lyra|ren|tide|thorn|grimble/); }
    expect(npcs.filter((n) => n.asset?.route === "procedural").every((n) => n.asset.builder === "person:desert")).toBe(true);
  });
});

const TWENTY = [
  "a desert canyon with a river", "a pirate harbour with a lighthouse", "a medieval walled town", "a samurai castle town on terraces",
  "a neon city in the rain", "a viking village by a fjord", "a frozen lake town", "a space station: repair the broken reactor",
  "a jungle temple full of traps", "a quiet fishing village where you sell your catch at the market", "a haunted swamp at the edge of a forest",
  "an oasis town where a caravan must reach the bazaar", "a mountain monastery above the clouds", "a candy kingdom with a gingerbread castle",
  "a crashed starship in the dunes", "a cozy farm valley", "a dwarven mine under a mountain", "a coral reef village by the sea",
  "a cyber slum under a highway", "a bandit camp in the hills where captives must be freed",
];
describe("twenty first worlds without a model: people of the place, lines from its words, one goal", () => {
  for (const words of TWENTY) it(words, () => {
    const vision = { world: `The ${words.replace(/^an? /, "")} wakes to a hard morning.`, places: [] };
    const { bp, plan } = world(words, vision);
    const npcs: AnyBp[] = bp.life?.npcs ?? [];
    expect(npcs.length).toBeGreaterThanOrEqual(1);
    const giver = npcs.find((n) => n.gives) ?? npcs[0];
    expect(giver.lines.join(" ")).toContain(plan.goal);
    expect(giver.lines[0]).toMatch(/hard morning/); /* the vision's own words, not a stock line */
    for (const n of npcs) { expect(n.name).toBeTruthy(); expect(n.lines.length).toBeGreaterThan(0); expect(n.greet).toBeTruthy(); expect(JSON.stringify(n)).not.toMatch(/[–—]/); }
    expect((bp.life?.quests ?? []).filter((q: AnyBp) => (q?.steps?.length ?? 0) >= 1).length).toBe(0);
    for (const n of npcs) { const r = n.asset?.route === "procedural" ? n.asset.builder : String(n.asset?.ref ?? ""); expect(r).not.toMatch(/grimble|seraphine|vesper|lyra/); if (!/samurai|neon|cyber|temple/.test(words)) expect(r).not.toMatch(/nyx/); }
  });
});

describe("stand-ins by era and culture", () => {
  it("a person whose role no figure honestly plays here is drawn plain, dressed for the place", () => {
    expect(personLook("water seller", "a desert canyon with a river")).toEqual({ route: "procedural", builder: "person:desert" });
    expect(personLook("dock engineer", "a space station")).toEqual({ route: "procedural", builder: "person:space" });
    expect(personLook("noodle cook", "a neon city in the rain")).toEqual({ route: "procedural", builder: "person:city" });
  });
  it("a figure plays a role only where it fits the place", () => {
    expect((personLook("castle guard", "a medieval walled town") as { ref: string }).ref).toMatch(/kael/);
    expect(standFor("ninja assassin", { place: "a desert canyon with a river" }).id).not.toBe("nyx");
    expect(standFor("ninja assassin", { place: "a samurai castle town" }).id).toBe("nyx");
    expect(standFor("sand golem", { place: "a desert canyon" }).id).toBe("golem"); /* creatures fit anywhere */
    expect(standFor("goblin raider", { place: "a space station" }).id).not.toBe("grimble");
    expect(plainCulture("a pirate harbour")).toBe("harbour");
  });
  it("greetings follow the role", () => {
    expect(greetFor("water seller")).toMatch(/look/); expect(greetFor("castle guard")).toMatch(/Hold/); expect(greetFor("village elder")).toMatch(/Peace/);
  });
  it("giveVoice drops a place nobody holds and caps the places the land must make at five", () => {
    const plan = planGame("a medieval walled town");
    const v = { people: [1, 2, 3, 4].map((i) => ({ name: `P${i}`, role: "local", place: `Place ${i}`, lines: ["hi"] })), places: [1, 2, 3, 4, 5, 6].map((i) => ({ name: `Place ${i}`, what: "a place" })) };
    const out = giveVoice(plan, "a medieval walled town", { places: v.places, voice: { hook: "h", people: v.people } });
    expect(out.needs.length).toBeLessThanOrEqual(5);
  });
});
