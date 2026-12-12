export default {
  title: "Sunny Acres", tagline: "Sow, water, harvest, sell. Grow the farm.", style: "adventure", seed: 90311,
  theme: { accent: "#ffcf3a", panel: "#2a2216", text: "#fff8e6", hud: "modern" },
  world: { size: 96, relief: 0.35, sea: 0.2, time: "day", sky: ["#6cc0ff", "#fff1d6"], kit: "planks", map: { shape: "round", relief: "rolling", rivers: 0 },
    biomes: [{ id: "meadow", name: "Sunny Acres", ground: "#7cc35a", accent: "#ffd65a", cliff: "#9a7b55", trees: "oak", density: 0.35, rocks: 2 }],
    landmarks: [{ id: "home", type: "village", name: "The Farmhouse", biome: "meadow", plaza: "round", size: 7 }] },
  player: { name: "Farmer", colors: { skin: "#e7b98f", body: "#4f7fd0", legs: "#3a3a52", hair: "#6b3f1f" }, features: ["hat"], hp: 100, mp: 40, speed: 5.8, skills: [] },
  skills: {},
  farm: { preset: "farmville", at: "home", x: 9, z: -6, plots: 9, max: 36, cols: 6, landCost: 60, binName: "Market crate", goal: { gold: 1500, title: "A thriving farm", text: "You earned 1500 coins from your fields." },
    crops: {
      carrot: { name: "Carrot", color: "#ff8a1e", grow: 20, seed: 4, sell: 3, xp: 4 },
      wheat: { name: "Wheat", color: "#f2d16b", grow: 35, seed: 6, sell: 4, xp: 6 },
      strawberry: { name: "Strawberry", color: "#e8343c", grow: 50, seed: 10, sell: 6, xp: 8, level: 2 },
      corn: { name: "Corn", color: "#ffd23a", grow: 80, seed: 15, sell: 9, xp: 12, level: 3 },
      pumpkin: { name: "Pumpkin", color: "#ff7b1a", grow: 140, seed: 30, sell: 18, xp: 22, level: 4 } } },
  monsters: {
    hen: { name: "Hen", shape: "quadruped", colors: { body: "#f4efe6", accent: "#e23b3b", eyes: "#111111" }, scale: 0.45, hp: 20, damage: 0, speed: 1.6, aggro: 0, xp: 0, count: 5 },
    cow: { name: "Cow", shape: "quadruped", colors: { body: "#f2f0ea", accent: "#2a2a2a", eyes: "#111111" }, scale: 1.1, hp: 60, damage: 0, speed: 1.2, aggro: 0, xp: 0, count: 3 } },
  goal: { text: "Grow the farm to 1500 coins." },
};
