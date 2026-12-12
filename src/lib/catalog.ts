/**
 * The worlds Promis shows everywhere: the stage, the rows, search and the world sheet. Every entry is a game that really runs at
 * /games/<id>.html, with a picture taken inside it. `aura` is the colour the interface borrows while that world is in focus.
 * Community games published by creators are turned into the same shape by fromShowcase().
 */
import { isCopyable } from "@/lib/creation/copyable";
export interface World {
  id: string; name: string; genre: string; filter: Genre; tagline: string; text: string; cover: string; aura: string; tags: string[];
  /** where Play goes */ play: string; /** opens in its own tab: a published site on its own address */ external?: boolean;
  /** the prompt "Build one like this" starts from, and the demo whose format it keeps */ idea?: string; like?: string;
  /** the game can run as a silent film of itself (?film), shown on its card and on the stage */ film?: boolean;
  /** a creator's game from the showcase */ community?: { slug: string; remix: boolean; site: string };
}
export const GENRES = ["Shooter", "RPG", "Adventure", "Strategy", "Racing", "Survival", "Open world"] as const;
export type Genre = (typeof GENRES)[number] | "Community";

/** The demos built on the Promis game engine, which all know the silent film mode. */
const FILM = new Set(["spellshot", "shattermoon", "darkmagic", "adventure", "city", "voxel", "classic", "retro", "shooter"]);
const w = (id: string, name: string, genre: string, filter: Genre, aura: string, ext: "webp" | "jpg", tags: string[], tagline: string, text: string, idea: string, like = true): World =>
  ({ id, name, genre, filter, aura, cover: `/showcase/${id}.${ext}`, tags, tagline, text, idea, like: like || isCopyable(id) ? id : undefined /* 12 Dec 2026: every showcase game can be copied exactly, with the creator's own hero */, play: `/games/${id}.html`, film: FILM.has(id) });

export const WORLDS: World[] = [
  w("spellshot", "Spellshot", "Hero shooter", "Shooter", "#7cc4f2", "webp", ["Third person", "Multiplayer", "PvP"], "Eighteen spell-slinging heroes. Three ways to play. Four battlegrounds.",
    "Eighteen heroes to pick from, each with their own weapon and three spells. Three ways to play: first to twenty, Crown Rush over five keeps, and Storm Royale to the last hero standing. Four maps, from snowy Frostfang Pass to Lanternfall Harbor by night, with karts, brooms and a snail coach to drive. Every hero, weapon, vehicle and building was generated for this game.",
    "A bright storybook hero shooter with a roster of heroes to pick from, each with a spell-powered weapon and three abilities, modes like capture the keeps and a closing storm royale, and carts to drive"),
  w("shattermoon", "Shattermoon 64", "Adventure", "Adventure", "#a98bf5", "webp", ["Three worlds", "Quests", "Bosses"], "The moon broke. The pieces are going missing. Somebody should look into that.",
    "Take the Moonbell back in Lunavale and the old portals wake: Emberroot Hollow of forges and lava, then Glimmerdeep Reef of coral isles. Level, gold, gear and quests travel with you through every portal. Two Starlit Shards, two bosses, one bell to ring.",
    "A bright low-poly fantasy adventure across several worlds joined by portals, with villages, quest lines and a boss in every world"),
  w("spirebreak", "Spirebreak", "Lane battle", "Strategy", "#6fd3ee", "webp", ["Five against five", "Top down", "Ten champions"], "Three lanes, a jungle, and one Spire that has to fall.",
    "Pick one of ten champions and fight five against five on the Shattered Rift: three lanes of towers and crystal minions, a jungle of camps that hand out buffs, the Ember Drake in the river and the Moss Warden across from it. Buy items at home, break an inner tower, then their Spire. Every champion, beast and tower was generated for it.",
    "A five against five lane battle game like a MOBA: three lanes, a jungle with camps and buffs, a dragon boss in the river, ten champions with four abilities each, towers, a shop and a core to destroy", false),
  w("emberwake", "Emberwake", "Dragon flight", "Adventure", "#ff9a4a", "webp", ["Fly a dragon", "Open sky", "Day to night"], "Seven beacons have gone cold. Take the dragon up and light them all.",
    "Ride a dragon over the Vale of Emberwake: through the passes, over the lake and the floating isles, down to the village fire. Light the seven beacons before the dark, breathe fire on the way, land in a meadow and walk. Every beacon you light brings the night closer, until the whole valley glows under the stars.",
    "A dragon riding game: fly a dragon over a wide valley of forests, a lake, villages and floating islands, light beacons across the land before night falls, breathe fire, land and walk", false),
  w("vesper", "Vesper Pass", "Road racing", "Racing", "#ff8a3c", "webp", ["Two laps", "Three rivals", "Handbrake"], "Three drivers who know every bend, and one lap of daylight left.",
    "An evening race round a mountain lake. Two laps against three rivals who know the road, with grip you can lose and a handbrake to lose it on purpose. Speedometer, minimap and lap times, and the sun going down while you drive.",
    "A road racing game round a mountain lake at sunset: sports cars, rivals who race back, drifting with the handbrake, two laps, a speedometer and a minimap", false),
  w("kaizen", "Kaizen", "Anime action", "Adventure", "#5aa8ff", "webp", ["Five missions", "Ki and moves", "Boss in three phases"], "The storm in you woke last night. Half the valley felt it.",
    "Kaito, the last storm-born student of Ashgrove, learns his arts from Master Ren and drives the Hollow Moon raiders out of the valley. Five missions, a village to come home to, moves learned one by one, ki to gather, walls to run up and water to stand on, and a raider captain in three phases.",
    "A shonen anime action adventure: a young fighter trains with a master, learns ki moves, runs up walls and stands on water, and fights raiders in missions around a village, with a boss in three phases", false),
  w("darkmagic", "Hollowmere", "Dark fantasy RPG", "RPG", "#b384f0", "webp", ["Open world", "Six spells", "Quests"], "A cursed village, black woods and something old under the hill.",
    "A cursed village where every house, tree, villager and creature was generated by the Promis 3D engine from a few words. You are the Lamplighter. Eight kinds of creature, six spells, quests from the village to a wyrm under the hill.",
    "A dark magic open world RPG with a cursed village, black woods and a boss under a barrow"),
  w("adventure", "Emberreach", "Open world RPG", "Open world", "#f0703a", "webp", ["Third person", "Three regions", "Dragon boss"], "An open world of ash, ice and old magic.",
    "Three regions, eight kinds of creature, six spells that unlock as you level, and a quest line from the village to a dragon in a molten pit.",
    "An open world fantasy RPG in third person with spells on a hotbar, three regions, quests from a village and a dragon boss at the end"),
  w("city", "Neon Harbor", "Open city", "Open world", "#5fd6e8", "webp", ["Driving", "Night city", "Jobs"], "A whole city. Take a car and see how far it goes.",
    "A night city of streets and towers. Take any car, buy guns, work for the fixer in the square and take the pier from the man who owns it.",
    "An open city game in third person at night where I can drive cars, buy guns, do jobs for a fixer and take down a crime boss"),
  w("voxel", "Blockfall", "Voxel survival", "Survival", "#6fdc58", "webp", ["First person", "Mine and build", "Day and night"], "Dig, build and survive on an island of blocks.",
    "Every block can be mined and placed. Day turns to night, spiders come out, and a brood queen waits in her nest.",
    "A first person voxel survival game where I mine and build with blocks, fight monsters at night and hunt a boss"),
  w("classic", "Oakhollow", "Classic RPG", "RPG", "#e69a55", "jpg", ["Click to move", "Shops", "Quests"], "Click to walk. Click to fight. Take your time.",
    "Farms, a swamp and a wilderness. Talk to people, take quests, buy better gear, and work your way up to the Bone King.",
    "A click to move fantasy RPG with farms, goblins, shops, quests and a skeleton king boss, with a parchment style interface"),
  w("retro", "Rookmoor", "Hardcore RPG", "RPG", "#9bdc62", "jpg", ["Top down", "Full loot", "PvP"], "Step by step, tile by tile. Die and you lose it all.",
    "Stepped movement on a tile world, rats to orcs to a dragon, and full loot: die and you lose what you carry.",
    "A top down tile based hardcore RPG with stepped movement, full loot on death, a town with traders and a dragon to slay"),
  w("shooter", "Killhouse", "Arena shooter", "Shooter", "#f0a24a", "jpg", ["First person", "Multiplayer", "PvP"], "First to fifteen. Reload, peek, repeat.",
    "Rifle, sidearm, shotgun and sniper with magazines, reloads and headshots. Enemies shoot back from cover. First to fifteen wins the round, alone or against other players.",
    "A first person arena shooter with rifles, shotguns and snipers, enemies that shoot back, rounds to fifteen kills and multiplayer PvP"),
];
/** The worlds shown first, on the home stage: the strongest and the most different. */
export const TOP_IDS = ["spellshot", "shattermoon", "spirebreak", "emberwake", "vesper", "kaizen"];
export const TOP_WORLDS: World[] = TOP_IDS.map((id) => WORLDS.find((x) => x.id === id)).filter((x): x is World => !!x);
export const worldById = (id: string | null | undefined) => WORLDS.find((x) => x.id === id) ?? null;

/** A published game or site from the showcase, in the same shape as the worlds above. */
export function fromShowcase(p: { slug: string; name: string; url: string; description: string; tags: string[]; remix: boolean; cover: string | null }): World {
  const game = p.tags.some((t) => /game/i.test(t));
  let h = 0; for (const c of p.slug) h = (h * 31 + c.charCodeAt(0)) % 360;
  return { id: `c-${p.slug}`, name: p.name, genre: game ? "Community game" : p.tags[0] ?? "Community build", filter: "Community", tagline: p.description || "Published with Promis by its creator.", text: p.description || "Published with Promis by its creator.",
    cover: p.cover ?? "", aura: `hsl(${h} 70% 68%)`, tags: p.tags.filter((t) => !/^game$/i.test(t)).slice(0, 3), play: game ? `${p.url}/play` : p.url, external: true, community: { slug: p.slug, remix: p.remix, site: p.url } };
}

/** Starting points for the prompt box. `face` is a character Promis generated for one of its own games. */
export const IDEAS: { label: string; prompt: string; face?: string }[] = [
  { label: "Pirate adventure", prompt: "A multiplayer pirate adventure: sail between islands, find treasure, upgrade the ship", face: "/games/spellshot/portraits/bosun.webp" },
  { label: "Wizard duel arena", prompt: "A colourful magic shooter arena for eight players with jump pads and spell weapons", face: "/games/spellshot/portraits/dabble.webp" },
  { label: "Voxel survival", prompt: "A voxel survival game: gather, build a base, survive the nights" },
  { label: "Fantasy RPG", prompt: "A fantasy RPG with a village, quests, monsters in the forest and a dragon boss", face: "/games/spirebreak/portraits/dragon.webp" },
  { label: "Cosy farm", prompt: "A cosy farm game where you plant, harvest and sell at the market, with a haunted barn", face: "/games/spellshot/portraits/grizz.webp" },
  { label: "Kart racing", prompt: "A kart racing game on a frozen mountain track with boosts and drifting" },
  { label: "Forest guardian", prompt: "An adventure where I play a forest guardian healing a dying wood, with puzzles and a rot boss", face: "/games/spirebreak/portraits/bramble.webp" },
  { label: "Goblin workshop", prompt: "A tinkering game where a goblin engineer builds contraptions to defend a workshop from waves of rats", face: "/games/spirebreak/portraits/grimble.webp" },
  { label: "Ice queen siege", prompt: "A tower defence on a frozen pass where an ice queen holds the gate against a marching army", face: "/games/spirebreak/portraits/frostine.webp" },
  { label: "Fox archer", prompt: "A stealth archery game where a fox ranger sneaks through a guarded forest camp", face: "/games/spellshot/portraits/fennel.webp" },
  { label: "Zombie night", prompt: "A top down horde survival game: hold a town square against bigger and bigger waves" },
  { label: "Space colony", prompt: "A colony builder on a red planet: place domes, mine ore, survive dust storms" },
];
