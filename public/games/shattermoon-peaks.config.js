// Shattermoon 64: Glassfall Peaks, the fourth world, reached through the pale portal at the Moon Shrine once the Coral King has fallen.
// Where the moon's glass rained down: frozen peaks, crystal fields, sky islands that only the gravity wells reach, and a hall under the
// ice where the Glass Colossus keeps what is left of the moon's light. It shares the saga with the other worlds.
import base from "./shattermoon.config.js";
const S = "/games/shattermoon/", C = S + "chars/";
export default {
  ...base,
  music: { explore: "overworld", town: "town", fight: "battle", dungeon: "dungeon" },
  title: "Shattermoon 64", tagline: "Glassfall Peaks: frozen heights, falling glass and a colossus made of the moon's last light.", seed: 640517,
  theme: { ...base.theme, accent: "#9fe8ff" },
  world: { name: "Glassfall Peaks", climate: "snow", dress: true, size: 152, relief: 0.9, time: "day", particles: "snow", path: "#c8d4e4",
    biomes: [
      { id: "camp", name: "Frostwick Camp", trees: "pine", density: 0.4, rocks: 0.4 },
      { id: "fields", name: "The Glass Fields", trees: "pine", density: 0.6, rocks: 0.8 },
      { id: "summit", name: "The Shattered Summit", trees: "none", density: 0, rocks: 1 } ],
    landmarks: [
      { id: "camp", type: "village", name: "Frostwick Camp", biome: "camp", empty: true, at: [-0.44, -0.42], plaza: "square", size: 10 },
      { id: "fields", type: "ruins", name: "The Glass Fields", biome: "fields", empty: true, at: [0.4, -0.4] },
      { id: "watch", type: "tower", name: "Rimewatch", biome: "fields", empty: true, at: [-0.42, 0.42], rise: 2 },
      { id: "summit", type: "arena", name: "The Shattered Summit", biome: "summit", empty: true, at: [0.42, 0.44], rise: 3, plaza: "round", size: 12 } ],
    map: { shape: "island", relief: "peaks", rivers: 0 },
    paths: [{ from: "camp", to: "fields", bend: 0.2 }, { from: "camp", to: "watch", bend: -0.2 }, { from: "fields", to: "summit" }, { from: "watch", to: "summit", bend: 0.15 }],
    features: [{ type: "hill", at: [0.05, 0.05], r: 14, h: 7 }, { type: "lake", at: [-0.1, -0.05], r: 8, h: 2 }],
    rooms: [], gates: [],
    portals: [{ at: "camp", x: -8, z: -6, to: "shattermoon.html", name: "Lunavale", color: "#8a6cff" }],
    scenery: [
      { model: S + "cottage.glb", at: "camp", x: -5, z: 4, yaw: 2.6, height: 5 },
      { model: S + "market-stall.glb", at: "camp", x: 5, z: 4.5, yaw: -2.6, height: 3 },
      { model: S + "lantern.glb", at: "camp", x: 3, z: -3, yaw: 0, height: 2.4 },
      { model: S + "lantern.glb", at: "camp", x: -3, z: -3, yaw: 0, height: 2.4 },
      { model: S + "signpost.glb", at: "camp", x: 0, z: -9, yaw: 0.2, height: 2 },
      { model: S + "crystals.glb", at: "fields", x: 3, z: 2, yaw: 0.6, height: 3.2, glow: "#9fe8ff" },
      { model: S + "crystals.glb", at: "fields", x: -4, z: -3, yaw: 2.1, height: 2.6, glow: "#9fe8ff" },
      { model: S + "crystals-lite.glb", at: "fields", x: 6, z: -5, yaw: 1.3, height: 1.8, glow: "#c9a8ff" },
      { model: S + "crystals-lite.glb", at: "fields", x: -7, z: 5, yaw: 2.9, height: 2, glow: "#c9a8ff" },
      { model: S + "lighthouse.glb", at: "watch", x: 0, z: 0, yaw: 0.4, height: 12 },
      { model: S + "rock.glb", at: "watch", x: 5, z: 3, yaw: 1.4, height: 2.4 },
      { model: S + "stone-arch.glb", at: "summit", x: 0, z: 13, yaw: 3.14, height: 6 },
      { model: S + "crystals.glb", at: "summit", x: 8, z: 6, yaw: 0.8, height: 3, glow: "#9fe8ff" },
      { model: S + "crystals.glb", at: "summit", x: -8, z: -6, yaw: 2.2, height: 2.8, glow: "#9fe8ff" },
      /* sky islands of fallen glass, each above a gravity well */
      { model: S + "island.glb", at: "fields", x: 14, z: 10, yaw: 0.3, height: 10, lift: 14, solid: true },
      { model: S + "island.glb", at: "watch", x: 12, z: -10, yaw: 2.2, height: 9, lift: 17, solid: true },
      { model: S + "island.glb", x: -40, z: 18, yaw: 2.4, height: 17, lift: 34 },
      { model: S + "island.glb", x: 30, z: -34, yaw: 0.6, height: 22, lift: 28 } ],
    wells: [{ at: "fields", x: 14, z: 10, radius: 2.4, color: "#9fe8ff" }, { at: "watch", x: 12, z: -10, radius: 2.4, color: "#c9a8ff" }],
    dungeons: [{ id: "rime", name: "The Rime Halls", at: "summit", x: -10, z: -10, rooms: 3, size: 18, perRoom: 4, floor: "#a8b8cc", wall: "#7a8aa8", light: "#9fe8ff", monsters: ["wisp", "frostgolem", "glassbat"], boss: "colossus", puzzle: "levers", reward: { item: "starshard", count: 1, gold: 500, xp: 1500 } }],
    pickups: [
      { model: S + "chest.glb", kind: "chest", at: "watch", x: 3, z: -3, yaw: 0.7, item: "elixir", count: 3, gold: 120, xp: 80, height: 0.95 },
      { model: S + "chest.glb", kind: "chest", at: "fields", x: -2, z: 3, yaw: -1, item: "tonic", count: 4, gold: 110, xp: 60, height: 0.95 },
      { model: S + "moonshard.glb", at: "fields", x: 14.8, z: 10.6, item: "glass", height: 0.9, top: true },
      { model: S + "moonshard.glb", at: "watch", x: 12.8, z: -9.4, item: "glass", height: 0.9, top: true },
      { model: S + "moonshard.glb", at: "fields", x: 5, z: 3, item: "glass", height: 0.75 },
      { model: S + "moonshard.glb", at: "summit", x: -4, z: 4, item: "glass", height: 0.75 } ] },
  items: { ...base.items, glass: { name: "Moonglass", kind: "material", color: "#9fe8ff", value: 30 } },
  monsters: {
    glassbat: { ...base.monsters.bat, name: "Glass bat", colors: { body: "#9fb8e8", accent: "#ffffff", eyes: "#9fe8ff" }, hp: 160, damage: 18, xp: 80, level: 10, biome: "fields", count: 12, loot: [{ item: "glass", chance: 0.25 }] },
    frostgolem: { ...base.monsters.golem, name: "Frost golem", colors: { skin: "#d8e6f6", body: "#a8b8d8", accent: "#9fe8ff", eyes: "#9fe8ff" }, hp: 420, damage: 30, xp: 160, level: 12, biome: "summit", count: 8, loot: [{ item: "glass", chance: 0.5 }, { item: "elixir", chance: 0.3 }] },
    wisp: { ...base.monsters.slime, name: "Rime wisp", colors: { body: "#c8f0ff", accent: "#ffffff" }, hp: 140, damage: 15, xp: 70, level: 10, biome: "camp", count: 8, loot: [{ item: "tonic", chance: 0.3 }] },
    colossus: { ...base.monsters.golem, name: "The Glass Colossus", model: { url: C + "golem.glb", height: 5.6 }, colors: { skin: "#e8f4ff", body: "#9fb8e8", accent: "#9fe8ff", eyes: "#ffffff" }, hp: 4200, damage: 46, speed: 2.8, xp: 4500, level: 14, boss: true, biome: "summit", count: 0, loot: [{ item: "elixir", chance: 1 }] } },
  npcs: [
    { name: "Warden Hesk", model: { url: C + "captain.glb", height: 1.8 }, role: "Keeper of Frostwick Camp", at: "camp", colors: { body: "#5a7aa8", legs: "#2a2a3a", hair: "#e8e8e8" }, features: ["beard"],
      quests: ["glass", "rime"], lines: ["Glass fell for three nights when the moon broke. Most of it is still up there, on the islands.", "The wells by the fields and by Rimewatch will lift you. Coming down is the easy part: step back in.", "Something big walks the halls under the summit. It glows when it is angry, and it is always angry."], quest: "glass" } ],
  quests: {
    glass: { title: "Moonglass", text: "Warden Hesk needs four pieces of Moonglass to light the camp. Two of them are on the sky islands.", collect: { item: "glass", count: 4 }, reward: { xp: 1400, gold: 320, item: "elixir" }, next: "rime" },
    rime: { title: "The Rime Halls", text: "Go under the Shattered Summit, solve the halls and break the Glass Colossus.", kill: { monster: "colossus", count: 1 }, reward: { xp: 2500, gold: 500 } } },
  goal: { text: "Bring Warden Hesk four pieces of Moonglass, then go under the summit and break the Glass Colossus." },
};
