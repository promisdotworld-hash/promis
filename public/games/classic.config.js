export default {
  title: "Oakhollow", tagline: "Click to walk. Click to fight. Take your time.", style: "classic", multiplayer: { room: "oakhollow", signal: "/api/room" }, seed: 2007,
  theme: { accent: "#f5c542", panel: "#3a2f1f", text: "#f5e9c8", hud: "parchment", font: "Georgia, 'Times New Roman', serif" },
  world: { map: { shape: "round", relief: "rolling", rivers: 0 }, size: 128, relief: 0.7, time: "day", sky: ["#6aa6e8", "#e8f2ff"], wall: "#cdbd98", roof: "#5f6f8a",
    biomes: [
      { id: "farm", name: "Oakhollow Fields", ground: "#86b85a", accent: "#4c8f3c", cliff: "#8f8a7c", trees: "oak", density: 0.5, rocks: 0.2 },
      { id: "swamp", name: "Mirewood", ground: "#56704a", accent: "#3c5a3a", cliff: "#4f5648", trees: "mushroom", density: 0.9, rocks: 0.4 },
      { id: "wild", name: "The Wilderness", ground: "#7a6a58", accent: "#3a3430", cliff: "#3f3a36", trees: "dead", density: 0.6, rocks: 1 } ],
    landmarks: [ { id: "town", type: "village", name: "Oakhollow" }, { id: "altar", type: "shrine", name: "Mire Altar", biome: "swamp" }, { id: "keep", type: "tower", name: "Fallen Keep", biome: "wild" }, { id: "camp", type: "camp", name: "Bandit Camp", biome: "wild" }, { id: "circle", type: "arena", name: "The Bone Circle", biome: "wild" } ] },
  player: { name: "Adventurer", colors: { skin: "#e0b48c", body: "#6a8f3a", legs: "#5a4632", hair: "#8a5a2c" }, hp: 100, mp: 50, weapon: "bronze", skills: ["windstrike", "entangle", "bonesto"], items: { bread: 4 } },
  weapons: {
    bronze: { name: "Bronze sword", kind: "sword", damage: 10, speed: 1.4, color: "#c98a4a" },
    steel: { name: "Steel sword", kind: "sword", damage: 18, speed: 1.4 },
    maul: { name: "Granite maul", kind: "hammer", damage: 30, speed: 0.8, color: "#8d9199", effect: "stun" },
    shortbow: { name: "Oak shortbow", kind: "bow", damage: 12, speed: 1.4 },
    airstaff: { name: "Staff of air", kind: "staff", damage: 15, speed: 1.2, cost: 3, color: "#dff3ff" } },
  skills: {
    windstrike: { name: "Wind strike", kind: "bolt", power: 2, cost: 6, cooldown: 3, color: "#dff3ff" },
    entangle: { name: "Entangle", kind: "nova", power: 0.8, cost: 12, cooldown: 12, radius: 6, color: "#6fbf5a", effect: "freeze", level: 2 },
    bonesto: { name: "Heal", kind: "heal", power: 35, cost: 10, cooldown: 10, color: "#fff2b0" } },
  items: { bread: { name: "Bread", kind: "food", heal: 25, color: "#d9a85a", value: 4 }, feather: { name: "Feather", kind: "material", color: "#f2f2f2", value: 2 }, hide: { name: "Cowhide", kind: "material", color: "#8a5a3c", value: 8 }, rune: { name: "Chaos rune", kind: "material", color: "#ff7a2b", value: 20 }, leather: { name: "Leather body", kind: "armor", defense: 4, hp: 15, color: "#8a5a3c", value: 50 }, amulet: { name: "Amulet of strength", kind: "trinket", damage: 5, color: "#e23b3b", value: 200 } },
  monsters: {
    chicken: { name: "Chicken", shape: "bat", colors: { body: "#f5f0e0", accent: "#e8dcc0", eyes: "#101010" }, scale: 0.8, hp: 8, damage: 1, speed: 2, aggro: 0, xp: 5, level: 1, biome: "farm", count: 10, loot: [{ item: "feather", chance: 1 }] },
    cow: { name: "Cow", shape: "quadruped", colors: { body: "#f0ece0", accent: "#3a2c20" }, scale: 1.2, hp: 30, damage: 2, speed: 1.6, aggro: 0, xp: 12, level: 2, biome: "farm", count: 8, loot: [{ item: "hide", chance: 1 }] },
    goblin: { name: "Goblin", shape: "imp", colors: { skin: "#7aa84a", body: "#6b4a2c", accent: "#3a2c20", eyes: "#ffe14a" }, features: ["bald"], hp: 28, damage: 5, speed: 3, xp: 18, level: 2, biome: "farm", count: 8 },
    snake: { name: "Mire snake", shape: "serpent", colors: { body: "#5a7a3a", accent: "#c9b04a" }, hp: 55, damage: 9, speed: 3.6, xp: 36, level: 5, biome: "swamp", count: 10, effect: "poison" },
    bandit: { name: "Bandit", shape: "humanoid", colors: { skin: "#d9a67c", body: "#3a3a44", accent: "#2a2420", hair: "#1c1c1c" }, features: ["hood"], weapon: "steel", hp: 90, damage: 13, speed: 3.4, xp: 60, level: 8, biome: "wild", count: 10, gold: [8, 30], loot: [{ item: "steel", chance: 0.1 }, { item: "leather", chance: 0.12 }] },
    mage: { name: "Dark wizard", shape: "humanoid", colors: { skin: "#c9b8a8", body: "#2a1f3a", accent: "#1a1426", hair: "#e8e8e8" }, features: ["robe", "hat", "beard"], weapon: "airstaff", hp: 70, damage: 16, speed: 2.8, attack: "ranged", projectile: "#ff7a2b", xp: 70, level: 9, biome: "wild", count: 6, loot: [{ item: "rune", chance: 0.8 }] },
    lich: { name: "The Bone King", shape: "brute", colors: { skin: "#e8e4d6", body: "#3a2f4a", accent: "#1c1626", eyes: "#7dffb0" }, features: ["crown", "cape", "bald"], weapon: "maul", hp: 900, damage: 28, speed: 2.8, aggro: 16, xp: 900, level: 20, boss: true, gold: [150, 250], loot: [{ item: "amulet", chance: 1 }, { item: "maul", chance: 1 }] } },
  npcs: [
    { name: "Farmer Ged", role: "Farmer", at: "town", colors: { body: "#8a6a3c", hair: "#c9a56a" }, features: ["hat"], lines: ["Goblins in my field again. I would pay to see them gone."], quests: ["goblins", "hides"] },
    { name: "Shopkeeper Ines", role: "General store", at: "town", colors: { body: "#7a3a5a", hair: "#2a1c14" }, features: ["longhair"], lines: ["Buying or selling?"], sells: [{ item: "bread", price: 8 }, { item: "shortbow", price: 70 }, { item: "steel", price: 150 }, { item: "leather", price: 90 }, { item: "airstaff", price: 180 }] },
    { name: "Wizard Aldo", role: "Tutor of magic", at: "town", colors: { body: "#3a4a9a", hair: "#f0f0f0" }, features: ["robe", "hat", "beard"], lines: ["Runes are power. The dark wizards in the Wilderness hoard them."], quests: ["runes", "king"] } ],
  quests: {
    goblins: { title: "Goblin trouble", text: "Drive the goblins off the farm.", kill: { monster: "goblin", count: 4 }, reward: { xp: 70, gold: 30 }, next: "hides" },
    hides: { title: "Leather for winter", text: "Bring cowhides for tanning.", collect: { item: "hide", count: 3 }, reward: { xp: 90, gold: 20, item: "leather" } },
    runes: { title: "Rune mysteries", text: "Take chaos runes from the dark wizards.", collect: { item: "rune", count: 3 }, reward: { xp: 400, gold: 100, item: "airstaff" }, next: "king" },
    king: { title: "The Bone King", text: "End the Bone King at the Bone Circle.", kill: { monster: "lich", count: 1 }, reward: { xp: 1500, gold: 400 } } },
  goal: { text: "Defeat the Bone King in the Wilderness.", boss: "lich" },
};
