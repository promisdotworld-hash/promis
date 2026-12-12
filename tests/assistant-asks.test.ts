/* A hundred things a creator asks the world assistant, in English and Swedish: with no model at hand the rules still do something for each,
   and the answer never says it cannot. */
import { describe, it, expect } from "vitest";
import { opsByRules } from "@/lib/creation/world-agent";

export const ASKS: [string, string?][] = [
  ["add a dragon boss on the hill", "foe_add"], ["lägg till en drake på kullen", "foe_add"], ["add five wolves near the forest", "foe_add"], ["fem vargar vid skogen", "foe_add"], ["put a merchant in the village", "npc_add"], ["en köpman i byn", "npc_add"],
  ["add a blacksmith who gives a quest"], ["give me a horse to ride"], ["jag vill ha en häst att rida på"], ["add a boat on the lake", "vehicle_add"], ["en båt på sjön", "vehicle_add"], ["add a sports car", "vehicle_add"], ["en sportbil", "vehicle_add"],
  ["make it rain", "env_set"], ["låt det regna", "env_set"], ["make it snow", "env_set"], ["låt det snöa", "env_set"], ["a thunderstorm", "env_set"], ["åskväder", "env_set"], ["clear the sky", "env_set"], ["make it night", "env_set"], ["gör det natt", "env_set"], ["sunset please", "env_set"], ["thick fog", "env_set"], ["tjock dimma", "env_set"],
  ["make the hero faster", "hero_set"], ["gör hjälten snabbare", "hero_set"], ["let me double jump", "hero_set"], ["dubbelhopp", "hero_set"], ["let me glide", "hero_set"], ["give me a dash", "hero_set"], ["more hearts", "hero_set"], ["fler hjärtan", "hero_set"], ["make me bigger", "hero_set"], ["jump higher", "hero_set"],
  ["make it a race", "rules_script"], ["gör det till ett lopp"], ["waves of enemies to hold off", "rules_script"], ["vågor av fiender", "rules_script"], ["a delivery game", "rules_script"], ["a stealth mission past guards", "rules_script"], ["capture the flag", "rules_script"], ["a farm where I harvest and sell", "rules_script"], ["survive for two minutes", "rules_script"], ["a lever puzzle", "rules_script"],
  ["make it king of the hill", "rules_script"], ["a game of tag", "rules_script"], ["defuse the bomb", "rules_script"], ["en hinderbana", "rules_script"], ["a dice game", "rules_script"], ["a boss fight", "rules_script"], ["a time trial", "rules_script"], ["stafett", "rules_script"], ["lights out", "rules_script"], ["a treasure hunt", "rules_script"],
  ["add coins to collect", "pickup_add"], ["lägg ut mynt att samla", "pickup_add"], ["add health potions", "pickup_add"], ["add gems around the lake", "pickup_add"], ["add a shop"], ["en butik"], ["add a quest to find the lost sword", "quest_add"], ["ett uppdrag att hitta svärdet", "quest_add"],
  ["add a tower", "structure_add"], ["lägg till ett torn", "structure_add"], ["add three houses", "structure_add"], ["tre hus", "structure_add"], ["add a bridge"], ["en bro"], ["add a castle on the hill"], ["ett slott på kullen"], ["add a windmill"],
  ["add a hill"], ["en ny ö"], ["add an island with a lighthouse"], ["add a lake"], ["en sjö"], ["add a river", "land_add"], ["add a mountain"], ["ett berg"], ["add a cave"], ["add a forest", "vegetation_add"], ["mer skog", "vegetation_add"], ["remove the trees by the beach", "vegetation_remove"], ["ta bort träden", "vegetation_remove"],
  ["add lava pools"], ["add spikes", "hazard_add"], ["a roller coaster"], ["en berg- och dalbana"], ["a ferris wheel"], ["add a trampoline"], ["give me a sword of fire", "hero_powers"], ["let me shoot fireballs", "hero_powers"], ["låt mig skjuta eldklot", "hero_powers"], ["let me fly"], ["låt mig flyga"],
  ["play with friends"], ["spela med vänner"], ["make it harder"], ["gör det svårare"], ["make it easier"], ["add music"], ["make it scarier"], ["make it more colourful"],
];

describe("the world assistant without a model", () => {
  it("has at least a hundred asks, in two languages", () => { expect(ASKS.length).toBeGreaterThanOrEqual(100); expect(ASKS.filter(([a]) => /[åäö]|\b(en|ett|gör|låt|lägg|fler|mer|spela|tre|fem)\b/i.test(a)).length).toBeGreaterThanOrEqual(30); });
  it("does something for every ask and never says it cannot", () => { const none: string[] = [], cannot: string[] = [], wrong: string[] = [];
    for (const [ask, op] of ASKS) { const r = opsByRules(ask); if (!r.ops.length) none.push(ask); if (/\b(cannot|can't|can not|unable|kan inte|går inte)\b/i.test(r.answer ?? "")) cannot.push(ask); if (op && r.ops.length && !r.ops.some((o) => o.op === op)) wrong.push(`${ask} -> ${r.ops.map((o) => o.op).join(",")} (wanted ${op})`); if (/\u2014/.test(r.answer ?? "")) cannot.push(`dash: ${ask}`); }
    expect({ none, cannot, wrong }).toEqual({ none: [], cannot: [], wrong: [] }); });
});
