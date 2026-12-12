export default {
  title: "Blockfall", tagline: "Dig, build and survive on an island of blocks.", style: "voxel", multiplayer: { room: "blockfall", signal: "/api/room" }, seed: 90210,
  theme: { accent: "#8ee35a", panel: "#1b1f1a", text: "#f2f6ee", hud: "pixel", font: "ui-monospace, Menlo, monospace" },
  world: { map: { shape: "round", relief: "rolling", rivers: 0 }, size: 128, relief: 1, time: "cycle", sky: ["#5aa9f0", "#d6efff"],
    biomes: [
      { id: "plains", name: "Green Plains", ground: "#6dbb4a", accent: "#3e8f34", cliff: "#8a8d92", trees: "oak", density: 0.7, rocks: 0.3 },
      { id: "taiga", name: "Pine Hills", ground: "#4f9a5b", accent: "#2b6a45", cliff: "#7c838c", trees: "pine", density: 1.1, rocks: 0.5 },
      { id: "dunes", name: "Cactus Dunes", ground: "#e2cf8f", accent: "#4f9a4a", cliff: "#c2a56a", trees: "cactus", density: 0.4, rocks: 0.6 } ],
    landmarks: [ { id: "camp", type: "village", name: "Base Camp" }, { id: "spire", type: "tower", name: "Old Spire", biome: "taiga" }, { id: "ruin", type: "ruins", name: "Sunken Ruin", biome: "dunes" }, { id: "nest", type: "arena", name: "The Nest", biome: "dunes" } ] },
  player: { name: "Digger", colors: { skin: "#d9a67c", body: "#2fa7a0", legs: "#3b3f8f", hair: "#5a3a22" }, hp: 100, mp: 40, weapon: "pick", skills: ["smash", "dash"], items: { apple: 4 } },
  weapons: {
    pick: { name: "Stone pick", kind: "axe", damage: 9, speed: 1.8, color: "#9aa0a8" },
    blade: { name: "Iron blade", kind: "sword", damage: 16, speed: 1.6 },
    bow: { name: "Hunter's bow", kind: "bow", damage: 14, speed: 1.3 } },
  skills: { smash: { name: "Ground smash", kind: "nova", power: 1.8, cost: 12, cooldown: 8, radius: 5, color: "#c9a56a", effect: "stun" }, dash: { name: "Dash", kind: "dash", cost: 6, cooldown: 4, color: "#8ee35a" } },
  items: { apple: { name: "Apple", kind: "food", heal: 30, color: "#e2473d", value: 3 }, bone: { name: "Bone", kind: "material", color: "#e8e4d6", value: 4 }, silk: { name: "Silk", kind: "material", color: "#f0f0f0", value: 6 }, helm: { name: "Iron helm", kind: "armor", defense: 5, hp: 20, color: "#aeb6c2", value: 60 } },
  monsters: {
    slime: { name: "Green slime", shape: "slime", colors: { body: "#6fd64f", accent: "#b9f5a0" }, hp: 24, damage: 4, speed: 2.4, xp: 10, level: 1, biome: "plains", count: 10, loot: [{ item: "apple", chance: 0.3 }] },
    spider: { name: "Cave spider", shape: "spider", colors: { body: "#2c2a33", accent: "#4a3f55", eyes: "#ff3b3b" }, hp: 45, damage: 8, speed: 4.2, xp: 24, level: 2, biome: "taiga", count: 10, effect: "poison", loot: [{ item: "silk", chance: 0.6 }] },
    walker: { name: "Bone walker", shape: "humanoid", colors: { skin: "#e8e4d6", body: "#d6d1c0", accent: "#bdb7a4", eyes: "#101010" }, features: ["bald"], weapon: "blade", hp: 70, damage: 11, speed: 3.2, xp: 40, level: 3, biome: "dunes", count: 10, loot: [{ item: "bone", chance: 0.7 }, { item: "blade", chance: 0.08 }, { item: "helm", chance: 0.06 }] },
    bat: { name: "Dusk bat", shape: "bat", colors: { body: "#3a3147", accent: "#5a4a6e", eyes: "#ffd23b" }, hp: 30, damage: 7, speed: 5, xp: 18, level: 2, count: 8 },
    queen: { name: "Brood Queen", shape: "spider", colors: { body: "#3b1d3f", accent: "#7a2f8a", eyes: "#ff3bd0" }, scale: 2.6, hp: 700, damage: 22, speed: 3.4, aggro: 18, xp: 600, level: 8, boss: true, effect: "poison", loot: [{ item: "bow", chance: 1 }] } },
  npcs: [ { name: "Mara", role: "Quartermaster", at: "camp", colors: { body: "#b5653a", hair: "#2a1c14" }, features: ["longhair"], lines: ["Everything here is made of blocks. Take what you need and build what you want."], quests: ["slimes", "silk"], sells: [{ item: "apple", price: 6 }, { item: "blade", price: 60 }, { item: "helm", price: 90 }] } ],
  quests: { slimes: { title: "Clear the plains", text: "Slimes keep eating the crops.", kill: { monster: "slime", count: 4 }, reward: { xp: 60, gold: 20, item: "blade" }, next: "silk" }, silk: { title: "Rope for the camp", text: "Spiders in the Pine Hills carry silk.", collect: { item: "silk", count: 3 }, reward: { xp: 150, gold: 40, item: "helm" } } },
  goal: { text: "Find The Nest and defeat the Brood Queen.", boss: "queen" },
};
