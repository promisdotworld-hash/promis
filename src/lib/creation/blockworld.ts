import { ENGINE_PATH, ENGINE_RUNTIME } from "@/lib/engine";
import { GAME_PATH } from "@/lib/visual/world";

/**
 * A block world: when a creator asks for a game of blocks (mine, build, craft, survive), Promis makes one in its engine's own block style
 * (a world of cubes in first person, digging, building, fighting, a day and night cycle, a camp, places to find and a boss), with its own
 * name, places, people and creatures picked for this world and its climate read from the words. Never another game's names or characters.
 */
export const BLOCK_WORDS = /\b(minecraft|minecraftlik\w*|voxel\w*|block ?world|blocky|blockig\w*|cube ?world|kubv[äa]rld\w*|blockv[äa]rld\w*|kubig\w*|klossig\w*|mine ?and ?craft|mine, ?craft|craft and build|bygga med (block|kuber))\b/i;
export const isBlockWorld = (words: string, style?: string | null) => style === "voxel" || BLOCK_WORDS.test(words);
export const BLOCK_MARK = "PROMIS_BLOCK_WORLD";

const CLIMATE: [RegExp, string][] = [[/\b(snow\w*|ice|icy|winter\w*|frozen|arctic|tundra|vinter\w*)\b|snö/i, "snow"], [/\b(desert\w*|sand\w*|dunes?)\b|öken/i, "desert"], [/\b(volcan\w*|lava|nether|hell|vulkan\w*)\b/i, "volcano"], [/\b(swamp\w*|marsh\w*|bog)\b|träsk/i, "swamp"], [/\b(candy|sweets?|godis)\b/i, "candy"], [/\b(alien\w*|space|planet\w*|rymd\w*)\b/i, "alien"], [/\b(clouds?|sky ?islands?|floating)\b|moln/i, "cloud"], [/\b(tropic\w*|islands?|beach\w*|jungle|djungel)\b|strand/i, "tropic"], [/\b(autumn|fall)\b|höst/i, "autumn"], [/\bruins?\b/i, "ruins"]];
const pick = <T,>(xs: T[], r: () => number) => xs[Math.floor(r() * xs.length) % xs.length];
const rng = (seed: number) => { let s = (seed >>> 0) || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; };

export function blockConfig(words: string, title: string, seed: number, room: string) {
  const r = rng(seed), climate = CLIMATE.find(([re]) => re.test(words))?.[1] ?? null;
  const A = ["Amber", "Copper", "Mossy", "Hollow", "Windy", "Old", "Silver", "Deep", "Bright", "Quiet", "Red", "Frost", "Sunlit", "Stone"], N = ["Hills", "Fields", "Woods", "Flats", "Ridge", "Vale", "Steppe", "Reach", "Downs", "Basin"];
  const camp = pick(["Hearth Camp", "First Light", "Lantern Post", "Stonefold", "The Waystation", "Brickhome"], r), spire = pick(["Old Spire", "Watch Pillar", "Broken Tower", "Lookout Stack"], r), ruin = pick(["Sunken Ruin", "Buried Hall", "Lost Quarry", "Cracked Vault"], r), nest = pick(["The Nest", "The Hollow Pit", "Dark Burrow", "The Deep Den"], r);
  const b1 = `${pick(A, r)} ${pick(N, r)}`, b2 = `${pick(A, r)} ${pick(N, r)}`, b3 = `${pick(A, r)} ${pick(N, r)}`;
  const keeper = pick(["Mara", "Tove", "Iko", "Bram", "Selma", "Oren", "Nils", "Kaja"], r), hero = pick(["Digger", "Builder", "Wanderer", "Rookie", "Pathfinder"], r);
  const queen = pick([{ name: "Brood Queen", shape: "spider" }, { name: "Stone Warden", shape: "brute" }, { name: "Night Maw", shape: "quadruped" }], r);
  const hue = () => "#" + [0, 0, 0].map(() => Math.floor(60 + r() * 160).toString(16).padStart(2, "0")).join("");
  const world: Record<string, unknown> = { map: { shape: pick(["round", "round", "island"], r), relief: pick(["rolling", "rolling", "hilly"], r), rivers: Math.floor(r() * 2) }, size: 128, relief: 1, time: "cycle", sky: ["#5aa9f0", "#d6efff"],
    biomes: [{ id: "plains", name: b1, ground: "#6dbb4a", accent: "#3e8f34", cliff: "#8a8d92", trees: "oak", density: 0.7, rocks: 0.3 }, { id: "taiga", name: b2, ground: "#4f9a5b", accent: "#2b6a45", cliff: "#7c838c", trees: "pine", density: 1.1, rocks: 0.5 }, { id: "dunes", name: b3, ground: "#e2cf8f", accent: "#4f9a4a", cliff: "#c2a56a", trees: "cactus", density: 0.4, rocks: 0.6 }],
    landmarks: [{ id: "camp", type: "village", name: camp }, { id: "spire", type: "tower", name: spire, biome: "taiga" }, { id: "ruin", type: "ruins", name: ruin, biome: "dunes" }, { id: "nest", type: "arena", name: nest, biome: "dunes" }] };
  /* a climate read from the words: the engine dresses the land, plants, water and sky for it; the places keep their names */
  if (climate) Object.assign(world, { climate, biomes: (world.biomes as { id: string; name: string }[]).map((b) => ({ id: b.id, name: b.name })), sky: null, time: null });
  return {
    title, tagline: "Dig, build and survive in a world of blocks.", style: "voxel", seed, multiplayer: { room, signal: "/api/room" },
    theme: { accent: "#8ee35a", panel: "#1b1f1a", text: "#f2f6ee", hud: "pixel", font: "ui-monospace, Menlo, monospace" },
    world,
    player: { name: hero, colors: { skin: pick(["#d9a67c", "#c58c5c", "#8d5a3b", "#f0c8a0"], r), body: hue(), legs: hue(), hair: pick(["#5a3a22", "#1d1a18", "#c9a46a", "#7a2e1c"], r) }, hp: 100, mp: 40, weapon: "pick", skills: ["smash", "dash"], items: { apple: 4 } },
    weapons: { pick: { name: "Stone pick", kind: "axe", damage: 9, speed: 1.8, color: "#9aa0a8" }, blade: { name: "Iron blade", kind: "sword", damage: 16, speed: 1.6 }, bow: { name: "Hunter's bow", kind: "bow", damage: 14, speed: 1.3 } },
    skills: { smash: { name: "Ground smash", kind: "nova", power: 1.8, cost: 12, cooldown: 8, radius: 5, color: "#c9a56a", effect: "stun" }, dash: { name: "Dash", kind: "dash", cost: 6, cooldown: 4, color: "#8ee35a" } },
    items: { apple: { name: "Apple", kind: "food", heal: 30, color: "#e2473d", value: 3 }, bone: { name: "Bone", kind: "material", color: "#e8e4d6", value: 4 }, silk: { name: "Silk", kind: "material", color: "#f0f0f0", value: 6 }, helm: { name: "Iron helm", kind: "armor", defense: 5, hp: 20, color: "#aeb6c2", value: 60 } },
    monsters: {
      slime: { name: pick(["Green slime", "Moss blob", "Bog jelly"], r), shape: "slime", colors: { body: "#6fd64f", accent: "#b9f5a0" }, hp: 24, damage: 4, speed: 2.4, xp: 10, level: 1, biome: "plains", count: 10, loot: [{ item: "apple", chance: 0.3 }] },
      spider: { name: pick(["Cave spider", "Thread crawler", "Pine stalker"], r), shape: "spider", colors: { body: "#2c2a33", accent: "#4a3f55", eyes: "#ff3b3b" }, hp: 45, damage: 8, speed: 4.2, xp: 24, level: 2, biome: "taiga", count: 10, effect: "poison", loot: [{ item: "silk", chance: 0.6 }] },
      walker: { name: pick(["Bone walker", "Dust husk", "Hollow knight"], r), shape: "humanoid", colors: { skin: "#e8e4d6", body: "#d6d1c0", accent: "#bdb7a4", eyes: "#101010" }, features: ["bald"], weapon: "blade", hp: 70, damage: 11, speed: 3.2, xp: 40, level: 3, biome: "dunes", count: 10, loot: [{ item: "bone", chance: 0.7 }, { item: "blade", chance: 0.08 }, { item: "helm", chance: 0.06 }] },
      bat: { name: pick(["Dusk bat", "Night flitter"], r), shape: "bat", colors: { body: "#3a3147", accent: "#5a4a6e", eyes: "#ffd23b" }, hp: 30, damage: 7, speed: 5, xp: 18, level: 2, count: 8 },
      queen: { name: queen.name, shape: queen.shape, colors: { body: "#3b1d3f", accent: "#7a2f8a", eyes: "#ff3bd0" }, scale: 2.6, hp: 700, damage: 22, speed: 3.4, aggro: 18, xp: 600, level: 8, boss: true, loot: [{ item: "bow", chance: 1 }] } },
    npcs: [{ name: keeper, role: "Quartermaster", at: "camp", colors: { body: hue(), hair: "#2a1c14" }, lines: ["Everything here is made of blocks. Dig what you need and build what you want."], quests: ["slimes", "silk"], sells: [{ item: "apple", price: 6 }, { item: "blade", price: 60 }, { item: "helm", price: 90 }] }],
    quests: { slimes: { title: `Clear ${b1}`, text: "The slimes keep eating the crops.", kill: { monster: "slime", count: 4 }, reward: { xp: 60, gold: 20, item: "blade" }, next: "silk" }, silk: { title: "Rope for the camp", text: `The crawlers of ${b2} carry silk.`, collect: { item: "silk", count: 3 }, reward: { xp: 150, gold: 40, item: "helm" } } },
    goal: { text: `Find ${nest} and defeat the ${queen.name}.`, boss: "queen" },
  };
}

export function blockWorldFiles(words: string, title: string, seed: number, room: string): Record<string, string> {
  const safe = title.replace(/[<>&"\n\r]/g, "").slice(0, 80) || "A block world", cfg = blockConfig(words, safe, seed, room);
  return {
    "index.html": `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,viewport-fit=cover,user-scalable=no"><title>${safe}</title><style>html,body{margin:0;height:100%;background:#000;overflow:hidden}#game{position:fixed;inset:0}</style></head><body><div id="game"></div><script type="module" src="./${GAME_PATH}"></script></body></html>\n`,
    [GAME_PATH]: `// ${safe}: a world of blocks made by Promis (${BLOCK_MARK}). The config below is the game: its places, people, creatures and quests.\nimport { createGame } from "./promis-game.js";\nconst CONFIG = ${JSON.stringify(cfg, null, 1)};\nwindow.game = createGame({ ...CONFIG, mount: "#game" });\n`,
    [ENGINE_PATH]: ENGINE_RUNTIME,
  };
}
