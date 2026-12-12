import { callTool, hasModel, type ModelCall } from "@/lib/anthropic";
import type { Env } from "./providers";

/**
 * The first play of a world: what makes the first generation a small game and not only a place. One thing to gather, one kind of foe to beat,
 * a goal that joins them, and the way on to the next place (which is built when the creator asks for it, and paid for then).
 * Read from the world itself (the creator's words or picture, its vision): the gathered thing and the foe belong to that world, and both
 * are made as the world's own models (until they are, the engine shows a glowing stand-in in their colour).
 */
export interface FirstPlay {
  collect: { name: string; count: number; color: string; prompt: string; height: number };
  foe: { name: string; count: number; color: string; prompt: string; height: number; hp: number; moves: "hop" | "walk" | "float" };
  /** the hero's own weapon, made for this world and carried in the hand */
  weapon: { name: string; kind: WeaponKind; prompt: string; height: number };
  /** the one landmark that makes this world its own, made for it and stood where the hero first looks */
  signature: { name: string; prompt: string; height: number };
  goal: string;
  next: { name: string; ask: string };
}
export const WEAPON_KINDS = ["sword", "axe", "hammer", "dagger", "spear", "staff", "wand"] as const;
export type WeaponKind = (typeof WEAPON_KINDS)[number];
const hex = (s: unknown, d: string) => (typeof s === "string" && /^#[0-9a-f]{6}$/i.test(s.trim()) ? s.trim().toLowerCase() : d);
const line = (s: unknown, d: string, n = 80) => { const t = typeof s === "string" ? s.replace(/\s+/g, " ").replace(/—/g, ",").trim() : ""; return (t || d).slice(0, n); };
const num = (v: unknown, d: number, a: number, b: number) => { const n = Number(v); return Number.isFinite(n) ? Math.max(a, Math.min(b, Math.round(n * 100) / 100)) : d; };

/** By rules, when no model can be asked: crystals and a slime-like creature, in the colours the words suggest. */
export function playByRules(text: string): FirstPlay {
  const t = text.toLowerCase(), pick = <T,>(pairs: [RegExp, T][], d: T) => pairs.find(([re]) => re.test(t))?.[1] ?? d;
  const collect = pick<[string, string]>([[/coin|gold|treasure|pirate/, ["gold coins", "#f2c230"]], [/crystal|gem|emerald|magic/, ["crystals", "#3ee08a"]], [/star|space|sky/, ["star shards", "#ffe27a"]], [/flower|garden|spring|blossom/, ["glow blossoms", "#ff8fc8"]], [/snow|ice|frost|winter/, ["frost shards", "#8fd8ff"]], [/ember|fire|lava|volcan/, ["embers", "#ff7a2e"]]], ["light motes", "#7fe7ff"]);
  const foe = pick<[string, "hop" | "walk" | "float"]>([[/ghost|spirit|haunt|night/, ["wisps", "float"]], [/robot|cyber|neon|city/, ["drones", "float"]], [/skeleton|undead|tomb|crypt/, ["skeletons", "walk"]], [/goblin|orc|bandit/, ["goblins", "walk"]], [/ice|snow|frost/, ["frost slimes", "hop"]]], ["slimes", "hop"]);
  return { collect: { name: collect[0], count: 8, color: collect[1], prompt: `a single ${collect[0].replace(/s$/, "")}, a small collectible game pickup`, height: 0.6 },
    foe: { name: foe[0], count: 3, color: foe[0].includes("frost") ? "#8fd8ff" : "#7ad35a", prompt: `a single small ${foe[0].replace(/s$/, "")} enemy creature for a game, cute but mischievous`, height: 0.9, hp: 3, moves: foe[1] },
    weapon: (() => { const k = pick<WeaponKind>([[/magic|wizard|witch|arcane|spell|fairy|dream/, "staff"], [/pirate|sea|ship/, "dagger"], [/viking|north|frost|snow/, "axe"], [/forge|dwarf|mine|stone/, "hammer"], [/hunt|jungle|tribe/, "spear"], [/candy|rainbow|toy|cute/, "wand"]], "sword"); return { name: `the hero's ${k}`, kind: k, prompt: `a single ${k}, the hero's own weapon, fitting this world: ${t.slice(0, 80)}`, height: k === "staff" || k === "spear" ? 1.7 : k === "dagger" || k === "wand" ? 0.5 : 1.1 }; })(),
    signature: { name: "the heart of this place", prompt: `one great landmark that makes this place its own, a 3D game asset: ${t.slice(0, 120)}`, height: 7 },
    goal: `Gather the ${collect[0]} and drive off the ${foe[0]}`, next: { name: "the lands beyond", ask: "Build the next place of this world, joined to this one, with new things to find and new foes." } };
}

const TOOL = { name: "first_play", description: "The first play of this world: one thing to gather, one kind of foe, the hero's own weapon, the landmark that makes the place its own, the goal, and the next place.", input_schema: { type: "object", required: ["collect", "foe", "weapon", "signature", "goal", "next"], properties: {
  collect: { type: "object", required: ["name", "color", "prompt"], properties: { name: { type: "string", description: "plural, 1 to 3 words, a thing this world really has (coins, crystals, relic shards, spirit lanterns...)" }, count: { type: "number", description: "6 to 10" }, color: { type: "string", description: "#rrggbb, its main glowing colour" }, prompt: { type: "string", description: "one of it as a 3D game asset, what it looks like, under 25 words" }, height: { type: "number", description: "metres, 0.3 to 1.2" } } },
  foe: { type: "object", required: ["name", "color", "prompt", "moves"], properties: { name: { type: "string", description: "plural, 1 to 3 words, a foe that belongs in this world (slimes, wisps, sand crabs, rust drones...)" }, count: { type: "number", description: "2 to 4" }, color: { type: "string", description: "#rrggbb" }, prompt: { type: "string", description: "one of it as a 3D game creature, what it looks like, under 25 words, no weapons held, no text" }, height: { type: "number", description: "metres, 0.5 to 1.8" }, hp: { type: "number", description: "hits to beat one, 2 to 4" }, moves: { type: "string", enum: ["hop", "walk", "float"] } } },
  weapon: { type: "object", required: ["name", "kind", "prompt"], properties: { name: { type: "string", description: "the hero's own weapon, 1 to 4 words, original, named from this world's own materials and look, never a generic example" }, kind: { type: "string", enum: [...WEAPON_KINDS] }, prompt: { type: "string", description: "the weapon alone as a 3D game asset, what it looks like in this world's style, under 25 words, no hands, no text" } } },
  signature: { type: "object", required: ["name", "prompt"], properties: { name: { type: "string", description: "the one landmark that makes this place its own, 1 to 4 words (a rainbow bridge, a sleeping stone giant, a clock tower of roots...)" }, prompt: { type: "string", description: "it alone as a 3D game asset, what it looks like, under 30 words, no text" }, height: { type: "number", description: "metres, 3 to 14" } } },
  goal: { type: "string", description: "the goal said to the player, one short line, no em dashes" },
  next: { type: "object", required: ["name", "ask"], properties: { name: { type: "string", description: "the next place's name, 1 to 4 words" }, ask: { type: "string", description: "what to build there, said as a request to Promis, one or two sentences" } } } } } };
const SYSTEM = "You design the first few minutes of play for a game world that Promis has just made. The player stands in one open place of the world. Give them one thing to gather, one kind of foe to beat, their own weapon to beat it with, the one landmark that makes this place unlike any other, a goal joining them, and the next place the way leads to. Everything must belong to this world: its look, its story, what its picture or words show. Original things only: no characters, names or items from existing games, films or brands. Never use em dashes.";

/** Asks the model (with the creator's picture when there is one) and keeps the answer within bounds; by rules when it cannot. */
export async function designPlay(input: { brief: string; look?: string; places?: { name: string; what: string }[]; chapters?: { title: string; ask: string }[]; image?: { mediaType: "image/jpeg" | "image/png"; data: string } }, o: { sink: ModelCall[]; env?: Env; call?: typeof callTool }): Promise<FirstPlay> {
  const rules = playByRules(`${input.brief} ${input.look ?? ""}`);
  if (!(o.env ? !!o.env.ANTHROPIC_API_KEY : hasModel())) return rules;
  const user = [`The world: ${input.brief.slice(0, 2500)}`, input.look ? `Its look: ${input.look.slice(0, 600)}` : "", input.places?.length ? `Its places: ${input.places.map((p) => `${p.name}: ${p.what}`).join("; ").slice(0, 800)}` : "", input.chapters?.length ? `What comes later: ${input.chapters.map((c) => c.title).join("; ").slice(0, 400)}` : "", input.image ? "The picture is the creator's: what it shows (its creatures, its treasures) comes first." : ""].filter(Boolean).join("\n");
  try { const r = await (o.call ?? callTool)<Record<string, Record<string, unknown> | string>>({ system: SYSTEM, user, images: input.image ? [input.image] : undefined, tool: TOOL, maxTokens: 1200, meter: { label: "Design the first play", sink: o.sink } });
    const c = (r.input.collect ?? {}) as Record<string, unknown>, f = (r.input.foe ?? {}) as Record<string, unknown>, n = (r.input.next ?? {}) as Record<string, unknown>, w = (r.input.weapon ?? {}) as Record<string, unknown>, g = (r.input.signature ?? {}) as Record<string, unknown>, wk = WEAPON_KINDS.find((k) => k === w.kind) ?? rules.weapon.kind;
    return { collect: { name: line(c.name, rules.collect.name, 30), count: num(c.count, 8, 6, 10), color: hex(c.color, rules.collect.color), prompt: line(c.prompt, rules.collect.prompt, 220), height: num(c.height, 0.6, 0.3, 1.2) },
      foe: { name: line(f.name, rules.foe.name, 30), count: num(f.count, 3, 2, 4), color: hex(f.color, rules.foe.color), prompt: line(f.prompt, rules.foe.prompt, 220), height: num(f.height, 0.9, 0.5, 1.8), hp: num(f.hp, 3, 2, 4), moves: (["hop", "walk", "float"] as const).find((m) => m === f.moves) ?? rules.foe.moves },
      weapon: { name: line(w.name, rules.weapon.name, 40), kind: wk, prompt: line(w.prompt, rules.weapon.prompt, 220), height: wk === "staff" || wk === "spear" ? 1.7 : wk === "dagger" || wk === "wand" ? 0.5 : 1.1 },
      signature: { name: line(g.name, rules.signature.name, 40), prompt: line(g.prompt, rules.signature.prompt, 260), height: num(g.height, rules.signature.height, 3, 14) },
      goal: line(r.input.goal, rules.goal, 120), next: { name: line(n.name, rules.next.name, 40), ask: line(n.ask, rules.next.ask, 400) } };
  } catch { return rules; }
}

/** The first play as the blueprint keeps it: the thing and the foe each with the asset the world's models step makes. */
export function playForBlueprint(fp: FirstPlay, provider: string, by: Partial<Record<"collect" | "foe" | "weapon" | "signature", string>> = {}) {
  const gen = (prompt: string, p = provider) => ({ route: "generate" as const, prompt, provider: p, status: "planned" as const });
  return { ...fp, collect: { ...fp.collect, asset: gen(fp.collect.prompt, by.collect) }, foe: { ...fp.foe, asset: gen(fp.foe.prompt, by.foe) }, weapon: { ...fp.weapon, asset: gen(fp.weapon.prompt, by.weapon) }, signature: { ...fp.signature, asset: gen(fp.signature.prompt, by.signature) } };
}
