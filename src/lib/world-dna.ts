import { z } from "zod";
import type { ProjectDNA } from "./dna";
import { readManifest } from "./game-models";

/**
 * Universal World DNA, version 1: one description of any world, whatever runtime ends up playing it.
 * It sits beside Project DNA and Game DNA and does not replace them: it is derived from what a project already has
 * (worldFromProject), so every existing project gets one without a migration, and a new runtime reads this instead of
 * each template's own config. Versioned: a change that breaks readers bumps `v`.
 */
export const WORLD_DNA_VERSION = 1 as const;
const s = (n: number, d = "") => z.string().catch(d).transform((v) => v.trim().slice(0, n));
const ids = z.array(z.string()).catch([]).transform((a) => [...new Set(a.map((x) => x.trim()).filter(Boolean))].slice(0, 40));

export const WorldDNA = z.object({
  v: z.literal(WORLD_DNA_VERSION).default(WORLD_DNA_VERSION),
  identity: z.object({ name: s(80), pitch: s(400), mood: s(200), audience: s(200), references: ids, ip: z.enum(["original", "licensed", "partner"]).catch("original") }),
  world: z.object({
    dimension: z.enum(["2d", "2.5d", "3d"]).catch("3d"),
    scale: z.enum(["room", "arena", "level", "region", "open"]).catch("region"),
    form: s(40, "custom"), climate: s(40, "custom"), time: s(20, "day"),
    places: ids, // landmarks, levels or rooms by name
  }),
  play: z.object({
    genre: s(40, "other"), camera: s(40, "third-person"), loop: s(400),
    systems: ids, // ids from the capability registry: combat, quests, sim, fighters, creatures ...
    signature: s(300), // the one mechanic the game is remembered for
    players: z.number().int().min(1).max(100).catch(1), online: z.boolean().catch(false),
  }),
  rendering: z.object({ art: s(30, "toon"), palette: ids, fidelity: z.enum(["prototype", "stylized", "high", "native"]).catch("stylized"), devices: ids }),
  assets: z.object({ models: z.number().int().min(0).catch(0), generated: z.boolean().catch(false), library: z.boolean().catch(true) }),
  economy: z.object({ kind: z.enum(["none", "game", "simulated-token", "onchain"]).catch("none"), resources: ids }),
  production: z.object({ runtime: s(40), template: s(40), source: z.enum(["derived", "authored"]).catch("derived") }),
});
export type WorldDNA = z.infer<typeof WorldDNA>;

/** Which engine systems a game's code uses, read from the code itself. */
const SYSTEM_SIGNS: [string, RegExp][] = [
  ["sim", /\bkit\.sim\(/], ["actors", /\bkit\.actors\(/], ["flight", /\bkit\.flyer\(/], ["driving", /\bkit\.car\(/], ["viewmodel", /\bkit\.viewmodel\(/], ["melee", /\bkit\.(melee|boss)\(/], ["powers", /\bkit\.powers\(/], ["mount", /\bkit\.mount\(/], ["landscape", /\bkit\.scatter\(|stage\.daylight\(/], ["fighters", /\bkit\.fighters\(/], ["creatures", /\bkit\.creatures\(/], ["platformer", /feel:\s*["']platformer["']/],
  ["controller", /\bkit\.controller\(/], ["physics", /\bkit\.physics\(/], ["vehicles", /\bkit\.vehicle\(|vehicles\s*:/], ["multiplayer", /multiplayer\s*:\s*(true|\{)|\bkit\.room\(/],
  ["quests", /quests\s*:/], ["combat", /monsters\s*:|weapons\s*:|skills\s*:/], ["farm", /farm\s*:/], ["race", /race\s*:/], ["waves", /waves\s*:/], ["zone", /zone\s*:/], ["capture", /capture\s*:/],
  ["dungeon", /dungeons\s*:/], ["shops", /shops?\s*:/], ["platforms", /platforms\s*:/],
];
const KNOWN: Record<string, string[]> = {
  shape: ["round", "crescent", "ring", "twin", "ridge", "isles", "lagoon", "peninsula", "archipelago", "spiral", "stairway", "halo"],
  climate: ["meadow", "desert", "snow", "volcano", "swamp", "candy", "alien", "cloud", "neon", "ruins", "tropic", "autumn"],
  art: ["toon", "clean", "ink", "pixel", "psx", "noir", "synth", "painted", "anime", "cinematic"], style: ["voxel", "adventure", "classic", "retro", "shooter", "city"], time: ["day", "dusk", "night", "dawn"],
};
/** The first value of key in the code that the engine knows for it (a monster's shape is not the world's shape). */
const pickStr = (code: string, key: string) => { const re = new RegExp(`\\b${key}\\s*:\\s*["']([a-z0-9-]+)["']`, "g"); for (const m of code.matchAll(re)) if (!KNOWN[key] || KNOWN[key].includes(m[1])) return m[1]; return undefined; };

/** A World DNA for a project as it is now, from its Project DNA and its current files. Nothing is written back. */
export function worldFromProject(dna: ProjectDNA | null | undefined, files: Record<string, string>): WorldDNA {
  const stored = (dna as { world?: unknown } | null | undefined)?.world ? WorldDNA.safeParse((dna as { world?: unknown }).world) : null, derived = deriveWorld(dna, files);
  if (!stored?.success) return derived;
  /* what the game's code now does wins over what was planned; the plan keeps identity, signature and economy */
  return WorldDNA.parse({ ...stored.data, world: { ...stored.data.world, form: derived.world.form !== "custom" ? derived.world.form : stored.data.world.form, climate: derived.world.climate !== "custom" ? derived.world.climate : stored.data.world.climate }, play: { ...stored.data.play, systems: [...new Set([...stored.data.play.systems, ...derived.play.systems])], signature: derived.play.signature || stored.data.play.signature }, rendering: { ...stored.data.rendering, art: Object.keys(files).length ? derived.rendering.art : stored.data.rendering.art }, assets: derived.assets, production: { ...stored.data.production, runtime: derived.production.runtime || stored.data.production.runtime, template: derived.production.template || stored.data.production.template } });
}

function deriveWorld(dna: ProjectDNA | null | undefined, files: Record<string, string>): WorldDNA {
  const key = Object.keys(files).find((k) => /(^|\/)game\.js$/.test(k)), code = key ? files[key] : "", g = dna?.game;
  const style = dna?.technical.gameStyle || pickStr(code, "style") || "", manifest = readManifest(code || null), seedWorld = (dna?.creative.seed as { world?: { form: string; climate: string; look: string; signature: string } } | undefined)?.world;
  const systems = SYSTEM_SIGNS.filter(([, re]) => re.test(code)).map(([id]) => id);
  const kit = /\bkit\.(stage|controller|physics|sim)\(/.test(code), signature = (g?.rules || []).find((r) => /^signature:/i.test(r))?.replace(/^signature:\s*/i, "") || seedWorld?.signature || "";
  const dimension = style === "arcade2d" || (!kit && /getContext\(["']2d["']\)/.test(code) && !/three/i.test(code)) ? "2d" : "3d";
  const economy = systems.includes("sim") ? (/simulated/i.test(code) && /token|coin/i.test(code) ? "simulated-token" : "game") : /\bPromis\.(buy|swap|stake)|data-promis="(buy|swap)"/.test(code) ? "onchain" : /gold|coins|credits/i.test(code) ? "game" : "none";
  return WorldDNA.parse({
    identity: { name: dna?.identity.name || "", pitch: g?.concept || dna?.identity.description || "", mood: dna?.creative.toneOfVoice || "", audience: g?.audience || "", references: [], ip: "original" },
    world: { dimension, scale: systems.includes("fighters") ? "arena" : systems.includes("sim") ? "room" : style === "arcade2d" ? "level" : "region", form: pickStr(code, "shape") || seedWorld?.form || "custom", climate: pickStr(code, "climate") || seedWorld?.climate || "custom", time: pickStr(code, "time") || "day", places: [] },
    play: { genre: g?.genre || "other", camera: g?.camera || "third-person", loop: g?.coreLoop || "", systems, signature, players: g?.multiplayer.players || 1, online: !!g?.multiplayer.enabled },
    rendering: { art: pickStr(code, "art") || seedWorld?.look || "toon", palette: dna ? Object.values(dna.creative.palette) : [], fidelity: "stylized", devices: g?.devices || ["desktop", "mobile"] },
    assets: { models: manifest?.models.length || 0, generated: !!manifest, library: /lib:/.test(code) },
    economy: { kind: economy, resources: [] },
    production: { runtime: style === "arcade2d" ? "arcade2d" : kit || style === "free" ? "kit3d" : style && style !== "custom" ? "template3d" : code ? "canvas" : "", template: style, source: "derived" },
  });
}

/** Engine systems a request asks for in its own words (any language the creators write in is matched by the game names). */
const WORD_SIGNS: [string, RegExp][] = [
  ["actors", /\b(squad shooter|cover shooter|tactical shooter|halo|gears of war|battlefield|call of duty|soldiers? (that|who) take cover)\b/i],
  ["flight", /\b(dragon rider|ride a dragon|flying game|flight|glider|broom rac\w*|fly (a|over|through)|drakryttare|flyg\w*)\b/i],
  ["driving", /\b(racing game|street rac\w*|road rac\w*|car (game|chase|race)|driving (game|sim\w*)|drift\w*|forza|need for speed|gran turismo|supercars?|sports cars?|hypercars?|bilspel|racingspel|biljakt)\b/i],
  ["viewmodel", /\b(fps|first[- ]person( shooter)?|arena shooter|doom|counter[- ]strike|förstapersons?\w*)\b/i],
  ["powers", /\b(anime|shonen|sh\u014dnen|manga|naruto|dragon ?ball|dbz|saiyan|ninja|shinobi|jutsu|chakra|ki blasts?|kamehameha|rasengan|one piece|bleach|jujutsu|demon slayer|hero academia|superpowers?|superhero(es)?|energy beams?|spells? and powers|magiska krafter|superkrafter|ninjaspel)\b/i],
  ["melee", /\b(souls[- ]?like|dark souls|elden ring|boss (rush|duel|arena)|sword (fight\w*|duel|combat)|duel(l)?ing game|bossfight|bosstrid|svärdsstrid)\b/i],
  ["mount", /\b(ride (a|my|the|your) (horse|wolf|boar|mount|beast|steed)|horse ?riding|horseback|on horseback|mounted combat|rida|ridspel|häst\w*)\b/i],
  ["fighters", /\b(smash ?bros|smash|brawlhalla|platform fighter|brawl(er)?|fighting game|fightingspel)\b/i],
  ["creatures", /\b(pok[eé]mon|palworld|temtem|monster (tamer|catcher|collector)|catch (and train )?(creatures|monsters)|fånga (varelser|monster))\b/i],
  ["platformer", /\b(mario( 64| odyssey)?|3d platformer|platformer|jump and run|plattformsspel|plattformare)\b/i],
  ["sim", /\b(tycoon|management (game|sim)|business sim\w*|idle factory|mining (lab|farm|rig|tycoon)|crypto mining|gruv\w*|fabrik\w*|simulator)\b/i],
  ["farm", /\b(farmville|hay day|stardew|farm(ing)?|bondgård|odla)\b/i], ["race", /\b(kart|racing|race|formula|rally|racingspel)\b/i],
  ["waves", /\b(survivors|horde|tower defen[cs]e|waves?)\b/i], ["zone", /\b(battle ?royale|fortnite|pubg|last one standing)\b/i], ["vehicles", /\b(gta|grand theft|drive cars|bilar)\b/i],
];
export const systemsFromText = (t: string) => WORD_SIGNS.filter(([, re]) => re.test(t)).map(([id]) => id);

/** A World DNA for a game that is still being designed: from its Project DNA and the request, before any file exists. */
export function worldForDesign(dna: ProjectDNA, prompt: string): WorldDNA {
  const base = worldFromProject(dna, {}), style = dna.technical.gameStyle || "", twoD = style === "arcade2d" || style === "custom" || dna.game?.camera === "side-view" && /\b2d\b/i.test(prompt);
  const systems = [...new Set([...systemsFromText(`${prompt} ${dna.game?.concept || ""} ${dna.game?.coreLoop || ""}`), ...(dna.game?.genre === "tycoon" || dna.game?.genre === "idle" && !twoD ? ["sim"] : [])])];
  return WorldDNA.parse({ ...base, world: { ...base.world, dimension: twoD ? "2d" : "3d" }, play: { ...base.play, systems }, production: { ...base.production, source: "authored" } });
}
