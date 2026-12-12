export default {
  title: "Rookmoor", tagline: "Step by step, tile by tile. Die and you lose it all.", style: "retro", multiplayer: { room: "rookmoor", signal: "/api/room" }, pvp: true, seed: 1997, fullLoot: true,
  theme: { accent: "#f0c040", panel: "#20242b", text: "#e8e8e8", hud: "pixel", font: "Verdana, Geneva, sans-serif" },
  world: { map: { shape: "round", relief: "rolling", rivers: 0 }, size: 128, time: "day", wall: "#8a8f98", roof: "#7a3b2e", water: "#2e62c9",
    biomes: [
      { id: "green", name: "Rookmoor Greens", ground: "#4e9a3a", accent: "#2f6f2a", cliff: "#7a7a7a", trees: "oak", density: 0.9, rocks: 0.5 },
      { id: "marsh", name: "Rotworm Marsh", ground: "#5f7a3a", accent: "#7a5a9a", cliff: "#5a5a4a", trees: "mushroom", density: 0.7, rocks: 0.5 },
      { id: "barrens", name: "Orc Barrens", ground: "#b89a5a", accent: "#4a4030", cliff: "#8a6a3a", trees: "dead", density: 0.5, rocks: 1.2 } ],
    landmarks: [ { id: "town", type: "village", name: "Rookmoor" }, { id: "crypt", type: "ruins", name: "Old Crypt", biome: "marsh" }, { id: "fort", type: "tower", name: "Orc Fort", biome: "barrens" }, { id: "lair", type: "arena", name: "Dragon Lair", biome: "barrens" } ] },
  player: { name: "Knight", colors: { skin: "#e8b88a", body: "#a82020", legs: "#3a3a8a", hair: "#3a2a1c" }, features: ["helmet", "shield"], hp: 150, mp: 55, weapon: "sabre", skills: ["exori", "exura", "flam"], items: { hp: 3, ham: 3 } },
  weapons: {
    sabre: { name: "Sabre", kind: "sword", damage: 12, speed: 1.2 },
    battleaxe: { name: "Battle axe", kind: "axe", damage: 24, speed: 1 },
    spear: { name: "Hunting spear", kind: "spear", damage: 17, speed: 1.2 },
    wand: { name: "Wand of vortex", kind: "wand", damage: 14, speed: 1, cost: 2, color: "#b46bff" } },
  skills: {
    exori: { name: "Whirlwind", kind: "nova", power: 1.7, cost: 14, cooldown: 4, radius: 3, color: "#e8e8e8" },
    exura: { name: "Light healing", kind: "heal", power: 40, cost: 12, cooldown: 2, color: "#7ab8ff" },
    flam: { name: "Fire wave", kind: "volley", power: 2.2, cost: 20, cooldown: 8, color: "#ff6a2b", effect: "burn", level: 3 } },
  items: { hp: { name: "Health flask", kind: "potion", heal: 70, color: "#d8304a", value: 15 }, ham: { name: "Ham", kind: "food", heal: 25, color: "#c97a6a", value: 4 }, cheese: { name: "Cheese", kind: "food", heal: 15, color: "#f0d050", value: 2 }, wormslime: { name: "Worm slime", kind: "material", color: "#9aa84a", value: 5 }, plate: { name: "Plate armor", kind: "armor", defense: 9, hp: 40, color: "#b8c0cc", value: 240 }, ring: { name: "Sword ring", kind: "trinket", damage: 4, color: "#f0c040", value: 100 } },
  monsters: {
    rat: { name: "Rat", shape: "quadruped", colors: { body: "#7a6a5a", accent: "#5a4a3c" }, scale: 0.55, hp: 20, damage: 4, speed: 3.4, xp: 8, level: 1, biome: "green", count: 12, gold: [0, 4], loot: [{ item: "cheese", chance: 0.4 }] },
    wolf: { name: "Wolf", shape: "quadruped", colors: { body: "#8a8a8a", accent: "#5a5a5a" }, scale: 0.9, hp: 35, damage: 7, speed: 4.4, xp: 18, level: 2, biome: "green", count: 8, loot: [{ item: "ham", chance: 0.4 }] },
    rotworm: { name: "Rotworm", shape: "serpent", colors: { body: "#b88a7a", accent: "#8a5a4a" }, hp: 65, damage: 10, speed: 2.6, xp: 40, level: 4, biome: "marsh", count: 12, gold: [5, 20], loot: [{ item: "wormslime", chance: 0.5 }] },
    skeleton: { name: "Skeleton", shape: "humanoid", colors: { skin: "#e8e4d6", body: "#d8d2c0", accent: "#c0b8a4", eyes: "#101010" }, features: ["bald"], weapon: "sabre", hp: 50, damage: 9, speed: 3, xp: 35, level: 3, biome: "marsh", count: 8, effect: "leech" },
    orc: { name: "Orc warrior", shape: "brute", colors: { skin: "#5a8a3a", body: "#5a4a3a", accent: "#3a2c20", eyes: "#ff3b3b" }, features: ["bald"], weapon: "battleaxe", scale: 0.85, hp: 125, damage: 17, speed: 3.2, xp: 50, level: 6, biome: "barrens", count: 10, gold: [10, 35], loot: [{ item: "battleaxe", chance: 0.08 }, { item: "plate", chance: 0.03 }] },
    shaman: { name: "Orc shaman", shape: "humanoid", colors: { skin: "#5a8a3a", body: "#7a2f8a", accent: "#3a2c20", eyes: "#ffe14a" }, features: ["robe", "bald", "horns"], weapon: "wand", hp: 115, damage: 14, speed: 2.6, attack: "ranged", projectile: "#ff6a2b", effect: "burn", xp: 110, level: 7, biome: "barrens", count: 6, loot: [{ item: "wand", chance: 0.1 }, { item: "ring", chance: 0.05 }] },
    dragon: { name: "Dragon", shape: "dragon", colors: { body: "#2f8a3a", accent: "#c9a53a", eyes: "#ff3b3b" }, scale: 1.7, hp: 1000, damage: 34, speed: 3, aggro: 14, xp: 700, level: 15, boss: true, effect: "burn", gold: [100, 200], loot: [{ item: "plate", chance: 1 }] } },
  npcs: [
    { name: "Seymour", role: "Academy master", at: "town", colors: { body: "#3a5a9a", hair: "#d8d8d8" }, features: ["beard"], lines: ["Welcome, young adventurer. Start with the rats, they are everywhere.", "If you fall, you lose everything you carry. Step carefully."], quests: ["rats", "crypt", "dragon"] },
    { name: "Obi", role: "Weapons and armor", at: "town", colors: { body: "#6a4a2a", hair: "#2a1c14" }, features: ["pauldrons"], lines: ["Hello hello. Looking for a trade?"], sells: [{ item: "spear", price: 60 }, { item: "battleaxe", price: 180 }, { item: "plate", price: 400 }, { item: "wand", price: 150 }] },
    { name: "Willie", role: "Farmer", at: "town", colors: { body: "#8a7a3a", hair: "#c98a3a" }, features: ["hat"], lines: ["Buy food or get lost."], sells: [{ item: "ham", price: 8 }, { item: "cheese", price: 4 }, { item: "hp", price: 30 }] } ],
  quests: {
    rats: { title: "Rat plague", text: "Kill rats around Rookmoor.", kill: { monster: "rat", count: 6 }, reward: { xp: 80, gold: 30, item: "spear" }, next: "crypt" },
    crypt: { title: "Into the marsh", text: "Find the Old Crypt in Rotworm Marsh.", reach: "crypt", reward: { xp: 150, gold: 50, item: "hp" }, next: "dragon" },
    dragon: { title: "Dragon slayer", text: "Slay the dragon in its lair.", kill: { monster: "dragon", count: 1 }, reward: { xp: 2000, gold: 800 } } },
  goal: { text: "Slay the dragon of the Orc Barrens.", boss: "dragon" },
};
