// Shattermoon 64: Emberroot Hollow, the second world, reached through the orange portal at the Moon Shrine once the Moonbell rings.
// It shares the saga with Lunavale: level, gold, the bag and every quest travel through the portals.
import base from "./shattermoon.config.js";
const S = "/games/shattermoon/", C = S + "chars/";
export default {
  ...base,
  music: { explore: "dark", town: "town", fight: "action", dungeon: "dungeon" },
  title: "Shattermoon 64", tagline: "Emberroot Hollow: forges, lava rivers and a tyrant made of the moon's burning heart.", seed: 640271,
  theme: { ...base.theme, accent: "#ff9a3c" },
  world: { name: "Emberroot Hollow", climate: "volcano", dress: true, size: 144, relief: 0.95, time: "day", particles: "embers", path: "#5a4038",
    biomes: [
      { id: "forge", name: "Forge Camp", trees: "none", density: 0, rocks: 0.5 },
      { id: "flows", name: "Cinder Flows", trees: "dead", density: 0.35, rocks: 1.1 },
      { id: "caldera", name: "The Caldera", trees: "none", density: 0, rocks: 1.3 } ],
    landmarks: [
      { id: "forge", type: "village", name: "Forge Camp", biome: "forge", empty: true, at: [-0.46, -0.42], plaza: "square", size: 10 },
      { id: "steps", type: "ruins", name: "The Cinder Steps", biome: "flows", empty: true, at: [0.38, -0.36], rise: 2 },
      { id: "vents", type: "camp", name: "Glow Vents", biome: "flows", empty: true, at: [-0.34, 0.42] },
      { id: "caldera", type: "arena", name: "Tyrant's Caldera", biome: "caldera", empty: true, at: [0.46, 0.46], rise: 5, plaza: "round", size: 12 } ],
    map: { shape: "round", relief: "highlands", rivers: 0 },
    paths: [{ from: "forge", to: "steps", bend: 0.15 }, { from: "forge", to: "vents", bend: -0.1 }, { from: "steps", to: "caldera" }, { from: "vents", to: "caldera", bend: 0.2 }],
    features: [{ type: "hill", at: [0.5, 0.5], r: 16, h: 9 }, { type: "pit", at: [0, 0.05], r: 10, h: 4 }, { type: "hill", at: [0.62, -0.62], r: 10, h: 6 }],
    rooms: [], gates: [],
    portals: [
      { at: "forge", x: -8, z: -6, to: "shattermoon.html", name: "Lunavale", color: "#8a6cff" },
      { at: "caldera", x: 0, z: -11, to: "shattermoon-reef.html", name: "Glimmerdeep Reef", color: "#2fd8c8", need: "tyrant", hint: "The tide portal opens when the Cinder Tyrant falls." } ],
    scenery: [
      { model: S + "blacksmith.glb", at: "forge", x: -4, z: 4.5, yaw: 3.1, height: 5.2 },
      { model: S + "market-stall.glb", at: "forge", x: 5.5, z: 3, yaw: -2.3, height: 3 },
      { model: S + "market-stall.glb", at: "forge", x: 6, z: -3.5, yaw: -1.2, height: 3 },
      { model: S + "barrels.glb", at: "forge", x: -1.5, z: 6.5, yaw: 0.4, height: 1.2 },
      { model: S + "barrels.glb", at: "forge", x: 2.5, z: 6.8, yaw: 2.4, height: 1.1 },
      { model: S + "lantern.glb", at: "forge", x: -6, z: -1, yaw: 0, height: 2.4 },
      { model: S + "lantern.glb", at: "forge", x: 3, z: -6.5, yaw: 0, height: 2.4 },
      { model: S + "signpost.glb", at: "forge", x: 0, z: -8.5, yaw: 0.5, height: 2 },
      { model: S + "fence.glb", at: "forge", x: -9, z: 2, yaw: 1.57, height: 1.1 },
      { model: S + "fence.glb", at: "forge", x: -9, z: 5.5, yaw: 1.57, height: 1.1 },
      { model: S + "rock.glb", at: "steps", x: -4, z: 2, yaw: 1, height: 2.6 },
      { model: S + "rock.glb", at: "steps", x: 4.5, z: -1, yaw: 2.2, height: 3.4 },
      { model: S + "rock.glb", at: "steps", x: 1, z: 5, yaw: 0.3, height: 1.8 },
      { model: S + "stone-arch.glb", at: "steps", x: 0, z: -5, yaw: 0, height: 5.5 },
      { model: S + "crystals-lite.glb", at: "vents", x: 3, z: 2, yaw: 0.6, height: 1.8, glow: "#ff7a2a" },
      { model: S + "crystals-lite.glb", at: "vents", x: -3.5, z: -2, yaw: 2.1, height: 1.4, glow: "#ff7a2a" },
      { model: S + "rock.glb", at: "vents", x: -1, z: 4.5, yaw: 1.4, height: 2.2 },
      { model: S + "stone-arch.glb", at: "caldera", x: 0, z: 13, yaw: 3.14, height: 6 },
      { model: S + "rock.glb", at: "caldera", x: -10, z: 4, yaw: 0.8, height: 3.8 },
      { model: S + "rock.glb", at: "caldera", x: 10, z: -3, yaw: 2.6, height: 4.2 },
      { model: S + "crystals.glb", at: "caldera", x: 7, z: 8, yaw: 1.1, height: 2.6, glow: "#ff9a3c" },
      { model: S + "crystals.glb", at: "caldera", x: -8, z: -7, yaw: 2.5, height: 2.2, glow: "#ff9a3c" } ],
    /* under the old steps: three hot halls, a plate puzzle, and the Cinder Warden that the Tyrant left to guard its hoard */
    dungeons: [{ id: "vaults", name: "The Ashen Vaults", at: "steps", x: -8, z: 6, rooms: 3, size: 18, perRoom: 4, floor: "#3a2a26", wall: "#5a3a30", light: "#ff8a3c", monsters: ["newt", "golem", "bat"], boss: "warden", puzzle: "plates", reward: { item: "elixir", count: 2, gold: 260, xp: 900 } }],
    pickups: [
      { model: S + "chest.glb", kind: "chest", at: "steps", x: 3, z: 3, yaw: -0.7, item: "cinderore", count: 3, gold: 60, xp: 40, height: 0.95 },
      { model: S + "chest.glb", kind: "chest", at: "vents", x: -2.5, z: 2, yaw: 1.1, item: "tonic", count: 3, gold: 50, xp: 40, height: 0.95 },
      { model: S + "chest.glb", kind: "chest", at: "caldera", x: 9, z: 9, yaw: -2.4, item: "elixir", count: 2, gold: 120, xp: 60, height: 0.95 },
      { model: S + "moonshard.glb", at: "steps", x: -6, z: -3, item: "shard", height: 0.75 },
      { model: S + "moonshard.glb", at: "vents", x: 5, z: -4, item: "shard", height: 0.75 },
      { model: S + "moonshard.glb", x: 14, z: 10, item: "shard", height: 0.75 } ] },
  monsters: {
    newt: { name: "Magma newt", model: { url: C + "newt.glb", height: 0.9 }, shape: "quadruped", colors: { body: "#2a2224", accent: "#ff7a2a", eyes: "#ffb03a" }, hp: 90, damage: 12, speed: 4.2, xp: 40, level: 4, biome: "flows", count: 14, loot: [{ item: "cinderore", chance: 0.5 }, { item: "tonic", chance: 0.15 }] },
    warden: { ...base.monsters.golem, name: "The Cinder Warden", model: { url: C + "golem.glb", height: 4.4 }, colors: { skin: "#3a2a26", body: "#2a1e1a", accent: "#ff5a1a", eyes: "#ffcf3a" }, hp: 1800, damage: 34, speed: 2.6, xp: 1600, level: 8, boss: true, biome: "caldera", count: 0, loot: [{ item: "cinderore", chance: 1 }, { item: "elixir", chance: 1 }] },
    golem: { ...base.monsters.golem, name: "Cinder golem", colors: { skin: "#4a3a36", body: "#3a2e2a", accent: "#ff7a2a", eyes: "#ffb03a" }, hp: 300, xp: 90, level: 6, biome: "caldera", count: 4, loot: [{ item: "cinderore", chance: 0.8 }, { item: "elixir", chance: 0.3 }] },
    bat: { ...base.monsters.bat, name: "Ash bat", colors: { body: "#3a2a2a", accent: "#ff7a2a", eyes: "#ffd27a" }, hp: 50, damage: 9, xp: 24, level: 4, biome: "flows", count: 10, loot: [{ item: "dust", chance: 0.4 }] },
    tyrant: { name: "The Cinder Tyrant", model: { url: C + "tyrant.glb", height: 4.6 }, shape: "brute", colors: { skin: "#2a2224", body: "#3a2a26", accent: "#ff6a1a", eyes: "#ffd23a" }, features: ["bald"], hp: 2400, damage: 34, speed: 3.4, xp: 2500, level: 10, boss: true, biome: "caldera", at: "caldera", count: 1, loot: [{ item: "emberplate", chance: 1 }] } },
  npcs: [
    { name: "Pyra", model: { url: C + "pyra.glb", height: 1.75 }, role: "Forge-keeper of Emberroot", at: "forge", colors: { body: "#6a3a2a", legs: "#2a2224", hair: "#e8501a" }, features: ["longhair"], lines: ["A portal from Lunavale? Then the Moonbell rang. Good. We have been waiting for someone stubborn.", "The newts drink the lava and spit out cinder ore. Bring me some and I will forge you something that bites back.", "The Tyrant sits on our Starlit Shard like a hen on an egg. A very hot hen."], quests: ["newts", "tyrant"], sells: [{ item: "cinderbrand", price: 420 }, { item: "emberplate", price: 520 }, { item: "tonic", price: 18 }] } ],
  quests: {
    newts: { title: "Hot Little Thieves", text: "Magma newts are stealing Pyra's ore. Thin out six of them on the Cinder Flows.", kill: { monster: "newt", count: 6 }, reward: { xp: 600, gold: 140, item: "tonic" }, next: "tyrant" },
    tyrant: { title: "The Burning Heart", text: "Climb to Tyrant's Caldera and take the Starlit Shard from the Cinder Tyrant.", kill: { monster: "tyrant", count: 1 }, reward: { xp: 2000, gold: 400, item: "starshard" } },
    ore: { title: "Ore for the Anvil", text: "Bring Pyra five pieces of cinder ore.", collect: { item: "cinderore", count: 5 }, reward: { xp: 400, gold: 200, item: "elixir" } } },
  goal: { text: "Take the Starlit Shard of Emberroot from the Cinder Tyrant, then step back through the portal to Lunavale." },
};
