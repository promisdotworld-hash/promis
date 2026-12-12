// Shattermoon 64: Glimmerdeep Reef, the third world, reached through the teal portal once the Cinder Tyrant has fallen.
// Coral isles in a warm turquoise sea, a harbour of shell-roofed stalls, and the Coral King holding the last Starlit Shard.
import base from "./shattermoon.config.js";
const S = "/games/shattermoon/", C = S + "chars/";
export default {
  ...base,
  music: { explore: "crystal", town: "town", fight: "battle", dungeon: "dungeon" },
  title: "Shattermoon 64", tagline: "Glimmerdeep Reef: coral isles, glowing tides and a king who will not give back what fell from the moon.", seed: 640388,
  theme: { ...base.theme, accent: "#2fd8c8" },
  world: { name: "Glimmerdeep Reef", climate: "tropic", dress: true, size: 160, relief: 0.6, time: "day", particles: "fireflies", sea: 0.42, path: "#e8dcb0",
    biomes: [
      { id: "harbour", name: "Shellwick Harbour", trees: "palm", density: 0.5, rocks: 0.3 },
      { id: "isles", name: "Glimmer Isles", trees: "palm", density: 0.9, rocks: 0.5 },
      { id: "deep", name: "The Drowned Throne", trees: "none", density: 0, rocks: 0.9 } ],
    landmarks: [
      { id: "harbour", type: "village", name: "Shellwick Harbour", biome: "harbour", empty: true, at: [-0.44, -0.4], plaza: "square", size: 10 },
      { id: "light", type: "tower", name: "Glimmer Light", biome: "isles", empty: true, at: [0.42, -0.42], rise: 2 },
      { id: "grotto", type: "ruins", name: "Pearl Grotto", biome: "isles", empty: true, at: [-0.4, 0.44] },
      { id: "throne", type: "arena", name: "The Drowned Throne", biome: "deep", empty: true, at: [0.44, 0.44], rise: 3, plaza: "round", size: 12 } ],
    map: { shape: "archipelago", relief: "rolling", rivers: 0 },
    paths: [{ from: "harbour", to: "light", bend: 0.2 }, { from: "harbour", to: "grotto", bend: -0.2 }, { from: "light", to: "throne" }, { from: "grotto", to: "throne", bend: 0.15 }],
    features: [{ type: "lake", at: [0, 0], r: 12, h: 3 }, { type: "hill", at: [0.44, -0.44], r: 9, h: 5 }],
    rooms: [], gates: [],
    portals: [
      { at: "harbour", x: -8, z: -6, to: "shattermoon.html", name: "Lunavale", color: "#8a6cff" },
      { at: "harbour", x: 8, z: -6, to: "shattermoon-ember.html", name: "Emberroot Hollow", color: "#ff7a2a" } ],
    scenery: [
      { model: S + "market-stall.glb", at: "harbour", x: -5, z: 4, yaw: 2.6, height: 3 },
      { model: S + "market-stall.glb", at: "harbour", x: 5, z: 4.5, yaw: -2.6, height: 3 },
      { model: S + "tavern.glb", at: "harbour", x: 0, z: 8, yaw: 3.14, height: 6 },
      { model: S + "barrels.glb", at: "harbour", x: -7, z: 1, yaw: 1.2, height: 1.2 },
      { model: S + "lantern.glb", at: "harbour", x: 3, z: -3, yaw: 0, height: 2.4 },
      { model: S + "lantern.glb", at: "harbour", x: -3, z: -3, yaw: 0, height: 2.4 },
      { model: S + "signpost.glb", at: "harbour", x: 0, z: -9, yaw: 0.2, height: 2 },
      { model: S + "lighthouse.glb", at: "light", x: 0, z: 0, yaw: 0.4, height: 14 },
      { model: S + "rock.glb", at: "light", x: 5, z: 3, yaw: 1.4, height: 2.2 },
      { model: S + "crystals-lite.glb", at: "grotto", x: 2.5, z: 1.5, yaw: 0.4, height: 1.8, glow: "#2fd8c8" },
      { model: S + "crystals-lite.glb", at: "grotto", x: -3, z: -2.5, yaw: 1.9, height: 1.5, glow: "#2fd8c8" },
      { model: S + "stone-arch.glb", at: "grotto", x: 0, z: -5, yaw: 0, height: 5 },
      { model: S + "rock.glb", at: "grotto", x: 4.5, z: -4, yaw: 2.2, height: 2.6 },
      { model: S + "stone-arch.glb", at: "throne", x: 0, z: 13, yaw: 3.14, height: 6 },
      { model: S + "crystals.glb", at: "throne", x: 8, z: 6, yaw: 0.8, height: 2.6, glow: "#2fd8c8" },
      { model: S + "crystals.glb", at: "throne", x: -8, z: -6, yaw: 2.2, height: 2.4, glow: "#2fd8c8" },
      { model: S + "fountain.glb", at: "throne", x: 0, z: -8, yaw: 0, height: 3 } ],
    /* in the grotto: three drowned halls, a lever puzzle, and the Abyss Crab that keeps the Coral King's old treasury */
    dungeons: [{ id: "drowned", name: "The Drowned Vault", at: "grotto", x: 7, z: -5, rooms: 3, size: 18, perRoom: 4, floor: "#2a4a52", wall: "#3a6a72", light: "#2fd8c8", monsters: ["crab", "slime", "beetle"], boss: "abyss", puzzle: "levers", reward: { item: "pearl", count: 3, gold: 340, xp: 1200 } }],
    pickups: [
      { model: S + "chest.glb", kind: "chest", at: "light", x: 3, z: -3, yaw: 0.7, item: "pearl", count: 3, gold: 80, xp: 50, height: 0.95 },
      { model: S + "chest.glb", kind: "chest", at: "grotto", x: -2, z: 3, yaw: -1, item: "elixir", count: 3, gold: 90, xp: 50, height: 0.95 },
      { model: S + "chest.glb", kind: "chest", at: "throne", x: -9, z: 8, yaw: 2.3, item: "tonic", count: 4, gold: 160, xp: 80, height: 0.95 },
      { model: S + "moonshard.glb", at: "grotto", x: 5, z: 3, item: "shard", height: 0.75 },
      { model: S + "moonshard.glb", at: "light", x: -4, z: 4, item: "shard", height: 0.75 },
      { model: S + "moonshard.glb", x: -12, z: 14, item: "shard", height: 0.75 } ] },
  monsters: {
    abyss: { name: "The Abyss Crab", model: { url: C + "crab.glb", height: 3.6 }, shape: "spider", colors: { body: "#6a2a4a", accent: "#2fd8c8", eyes: "#ffffff" }, hp: 2600, damage: 38, speed: 3, xp: 2200, level: 10, boss: true, biome: "isles", count: 0, loot: [{ item: "pearl", chance: 1 }, { item: "elixir", chance: 1 }] },
    crab: { name: "Coral crab", model: { url: C + "crab.glb", height: 1.1 }, shape: "spider", colors: { body: "#e86a8a", accent: "#f2c8a0", eyes: "#2fd8c8" }, hp: 140, damage: 15, speed: 3.6, xp: 60, level: 7, biome: "isles", count: 14, loot: [{ item: "pearl", chance: 0.45 }, { item: "tonic", chance: 0.15 }] },
    slime: { ...base.monsters.slime, name: "Tide slime", colors: { body: "#5ae0d0", accent: "#e8fff8" }, hp: 90, damage: 11, xp: 40, level: 6, biome: "harbour", count: 8, loot: [{ item: "pearl", chance: 0.3 }] },
    beetle: { ...base.monsters.beetle, name: "Shell beetle", colors: { body: "#f2c8a0", accent: "#8a5a4a", eyes: "#2fd8c8" }, hp: 160, damage: 16, xp: 70, level: 8, biome: "deep", count: 8, loot: [{ item: "pearl", chance: 0.5 }] },
    king: { name: "The Coral King", model: { url: C + "leviathan.glb", height: 4.8 }, shape: "brute", colors: { skin: "#d84a5a", body: "#2a6a5a", accent: "#2fd8c8", eyes: "#9ffff0" }, features: ["horns"], hp: 3600, damage: 40, speed: 3.6, xp: 4000, level: 12, boss: true, biome: "deep", count: 1, loot: [{ item: "tidecharm", chance: 1 }] } },
  npcs: [
    { name: "Captain Marrow", model: { url: C + "marrow.glb", height: 1.8 }, role: "Harbour master of Shellwick", at: "harbour", colors: { body: "#2a8a8a", legs: "#3a2a1c", hair: "#f0f0f0" }, features: ["beard"], lines: ["Another one from the moon kingdom? Your portals keep dropping people into my nets.", "The crabs have gone coral-mad since the shard fell. Even the polite ones.", "The Coral King wears that Starlit Shard like a crown. Bring it here before he grows into it."], quests: ["crabs", "king"], sells: [{ item: "tidespear", price: 560 }, { item: "tidecharm", price: 600 }, { item: "elixir", price: 22 }] } ],
  quests: {
    crabs: { title: "Coral-Mad", text: "Eight coral crabs are blocking the isle paths. Clear them for Captain Marrow.", kill: { monster: "crab", count: 8 }, reward: { xp: 1200, gold: 220, item: "elixir" }, next: "king" },
    king: { title: "The Drowned Throne", text: "Take the last Starlit Shard from the Coral King, then carry both shards home to Old Noddy in Lunavale.", kill: { monster: "king", count: 1 }, reward: { xp: 3500, gold: 600, item: "starshard" } },
    pearls: { title: "Pearls for the Lantern", text: "Glimmer Light runs on pearls. Bring four.", collect: { item: "pearl", count: 4 }, reward: { xp: 500, gold: 260, item: "tonic" } } },
  goal: { text: "Take the last Starlit Shard from the Coral King, then go home through the portal to Lunavale and ring the Moonbell." },
};
