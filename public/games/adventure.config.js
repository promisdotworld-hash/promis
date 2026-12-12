export default {
  title: "Emberreach", tagline: "An open world of ash, ice and old magic.", style: "adventure", multiplayer: { room: "emberreach", signal: "/api/room" }, seed: 7341,
  theme: { accent: "#ffb347", panel: "#141018", text: "#f6efe6", hud: "modern" },
  world: { map: { shape: "round", relief: "rolling", rivers: 0 }, size: 192, relief: 1, time: "day", sky: ["#3f7fd6", "#f3d9b8"], particles: "embers", roof: "#8f3b2e",
    biomes: [
      { id: "vale", name: "Sunlit Vale", ground: "#7dbb55", accent: "#3f8f3d", cliff: "#8a8478", trees: "oak", density: 0.7, rocks: 0.3 },
      { id: "pines", name: "Frostpine Reach", ground: "#dfe8ee", accent: "#2f5f4a", cliff: "#9aa7b4", trees: "pine", density: 1.3, rocks: 0.5 },
      { id: "ashlands", name: "The Ashlands", ground: "#5b4a44", accent: "#ff6a2b", cliff: "#2e2624", trees: "dead", density: 0.5, rocks: 1.2 } ],
    landmarks: [ { id: "haven", type: "village", name: "Haven" }, { id: "watch", type: "tower", name: "Frostwatch", biome: "pines" }, { id: "oldstones", type: "ruins", name: "The Old Stones", biome: "vale" }, { id: "warcamp", type: "camp", name: "Cinder Camp", biome: "ashlands" }, { id: "gate", type: "portal", name: "Ember Gate", biome: "ashlands" }, { id: "pit", type: "arena", name: "The Molten Pit", biome: "ashlands" } ] },
  player: { name: "Warden", colors: { skin: "#e3b08a", body: "#3d5fa8", legs: "#2a2f3d", hair: "#4a2f1c" }, features: ["cape", "pauldrons"], hp: 120, mp: 60, weapon: "longsword", skills: ["cleave", "firebolt", "frostnova", "meteor", "mend", "ward"], items: { tonic: 3, elixir: 2 } },
  weapons: {
    longsword: { name: "Warden's longsword", kind: "sword", damage: 14, speed: 1.6 },
    waraxe: { name: "Cinder axe", kind: "axe", damage: 22, speed: 1.1, color: "#ff8a4a", effect: "burn" },
    frostbow: { name: "Frostpine bow", kind: "bow", damage: 16, speed: 1.3, effect: "freeze", color: "#bfe6ff" },
    emberstaff: { name: "Ember staff", kind: "staff", damage: 20, speed: 1.1, cost: 5, color: "#ff7a2b", effect: "burn" } },
  skills: {
    cleave: { name: "Cleave", kind: "strike", power: 2.2, cost: 8, cooldown: 5, color: "#ffd9a0" },
    firebolt: { name: "Firebolt", kind: "bolt", power: 2.4, cost: 10, cooldown: 3, color: "#ff6a2b", effect: "burn" },
    frostnova: { name: "Frost nova", kind: "nova", power: 1.6, cost: 16, cooldown: 10, radius: 7, color: "#9fdcff", effect: "freeze", level: 2 },
    meteor: { name: "Meteor", kind: "meteor", power: 4.5, cost: 28, cooldown: 18, radius: 9, color: "#ff8a3d", effect: "burn", level: 4 },
    mend: { name: "Mend", kind: "heal", power: 45, cost: 14, cooldown: 12, color: "#8df0a4" },
    ward: { name: "Ward", kind: "shield", power: 0.6, duration: 8, cost: 12, cooldown: 20, color: "#b9a7ff", level: 3 } },
  items: {
    tonic: { name: "Health tonic", kind: "potion", heal: 60, color: "#e2475b", value: 10 }, elixir: { name: "Mana elixir", kind: "potion", mana: 40, color: "#4f8dff", value: 12 },
    pelt: { name: "Wolf pelt", kind: "material", color: "#9aa0a8", value: 6 }, core: { name: "Ember core", kind: "material", color: "#ff7a2b", value: 18 },
    mail: { name: "Chain mail", kind: "armor", defense: 6, hp: 30, color: "#aeb6c2", value: 80 }, charm: { name: "Cinder charm", kind: "trinket", damage: 4, color: "#ffb347", value: 120 } },
  monsters: {
    boar: { name: "Vale boar", shape: "quadruped", colors: { body: "#7a5a44", accent: "#4a372b" }, hp: 40, damage: 6, speed: 3.4, xp: 16, level: 1, biome: "vale", count: 12, loot: [{ item: "tonic", chance: 0.2 }] },
    slime: { name: "Meadow slime", shape: "slime", colors: { body: "#7fd66b", accent: "#c8f7b8" }, hp: 28, damage: 4, speed: 2.2, xp: 10, level: 1, biome: "vale", count: 10 },
    wolf: { name: "Frost wolf", shape: "quadruped", colors: { body: "#cfd8e2", accent: "#8c98a6", eyes: "#7fd0ff" }, hp: 80, damage: 12, speed: 5, xp: 40, level: 3, biome: "pines", count: 12, effect: "freeze", loot: [{ item: "pelt", chance: 0.6 }] },
    raider: { name: "Frost raider", shape: "humanoid", colors: { skin: "#b8c4d0", body: "#4a5d75", accent: "#2c3644", hair: "#e8eef5" }, features: ["helmet"], weapon: "waraxe", hp: 110, damage: 15, speed: 3.6, xp: 55, level: 4, biome: "pines", count: 8, loot: [{ item: "mail", chance: 0.08 }, { item: "frostbow", chance: 0.06 }] },
    imp: { name: "Ash imp", shape: "imp", colors: { skin: "#c8452c", body: "#7a2416", accent: "#3a1410", eyes: "#ffe14a" }, features: ["horns", "tail", "bald"], hp: 90, damage: 14, speed: 4.4, attack: "ranged", projectile: "#ff6a2b", effect: "burn", xp: 60, level: 5, biome: "ashlands", count: 12, loot: [{ item: "core", chance: 0.5 }] },
    wisp: { name: "Cinder wisp", shape: "wisp", colors: { body: "#ffb347", accent: "#ff6a2b" }, hp: 60, damage: 18, speed: 3, attack: "ranged", projectile: "#ffb347", xp: 50, level: 5, biome: "ashlands", count: 8, loot: [{ item: "elixir", chance: 0.3 }] },
    golem: { name: "Slag golem", shape: "brute", colors: { skin: "#4a4040", body: "#2e2828", accent: "#ff6a2b", eyes: "#ff6a2b" }, features: ["bald"], hp: 260, damage: 26, speed: 2.6, xp: 150, level: 7, biome: "ashlands", count: 4, loot: [{ item: "charm", chance: 0.2 }, { item: "core", chance: 1 }] },
    drake: { name: "Vorgath the Molten", shape: "dragon", colors: { body: "#8a2b1c", accent: "#ff8a3d", eyes: "#ffe14a" }, scale: 2.2, hp: 1400, damage: 38, speed: 3.6, aggro: 20, xp: 1200, level: 10, boss: true, gold: [200, 300], loot: [{ item: "emberstaff", chance: 1 }] } },
  npcs: [
    { name: "Captain Maren", role: "Warden captain", at: "haven", colors: { body: "#7a2f2f", legs: "#2b2b33", hair: "#c9a56a" }, features: ["pauldrons", "longhair"], lines: ["The boars are tearing up the vale. Thin them out and we will talk about real work.", "Vorgath stirs in the Molten Pit. One day somebody has to end it."], quests: ["boars", "wolves", "vorgath"] },
    { name: "Old Tobin", role: "Trader", at: "haven", colors: { body: "#5a7a4a", hair: "#d8d8d8" }, features: ["beard", "hat"], lines: ["Pelts, cores, anything the wilds give you. I pay fair."], sells: [{ item: "tonic", price: 20 }, { item: "elixir", price: 24 }, { item: "mail", price: 160 }, { item: "frostbow", price: 140 }] },
    { name: "Sister Elow", role: "Lorekeeper", at: "haven", colors: { body: "#e8e2d0", hair: "#3a2a1c" }, features: ["robe", "hood"], lines: ["The Old Stones remember what we forgot. Go and see them."], quests: ["stones", "cores"] } ],
  quests: {
    boars: { title: "Trouble in the vale", text: "Thin out the boars around Haven.", kill: { monster: "boar", count: 5 }, reward: { xp: 80, gold: 25, item: "tonic" }, next: "wolves" },
    wolves: { title: "Teeth in the snow", text: "Frost wolves hunt the road to Frostwatch.", kill: { monster: "wolf", count: 6 }, reward: { xp: 260, gold: 60, item: "mail" }, next: "vorgath" },
    vorgath: { title: "The Molten Pit", text: "End Vorgath.", kill: { monster: "drake", count: 1 }, reward: { xp: 2000, gold: 500 } },
    stones: { title: "What the stones remember", text: "Find the Old Stones in the vale.", reach: "oldstones", reward: { xp: 60, gold: 10 }, next: "cores" },
    cores: { title: "Embers for the archive", text: "Bring ember cores from the Ashlands.", collect: { item: "core", count: 4 }, reward: { xp: 400, gold: 120, item: "charm" } } },
  goal: { text: "Defeat Vorgath the Molten in the Molten Pit.", boss: "drake" },
};
