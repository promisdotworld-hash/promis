export default {
  title: "Last Lantern", tagline: "Hold the square. Every wave is bigger.", style: "adventure", seed: 51207,
  theme: { accent: "#ffb347", panel: "#1a1420", text: "#fff3e6", hud: "modern" },
  world: { size: 96, climate: "volcano", sea: 0.12, map: { shape: "round", relief: "rolling", rivers: 0 },
    biomes: [{ id: "moor", name: "The Ash Moor", trees: "dead", density: 0.25, rocks: 1.5 }],
    landmarks: [{ id: "square", type: "ruins", name: "Lantern Square", biome: "moor", plaza: "round", size: 12 }] },
  player: { name: "Warden", colors: { skin: "#e0b48c", body: "#7a2f2f", legs: "#2a2630", hair: "#2a1a10" }, features: ["cape"], hp: 120, mp: 60, speed: 6.2, weapon: "blade", skills: ["cleave", "flare", "mend"] },
  weapons: { blade: { name: "Lantern Blade", kind: "sword", damage: 16, speed: 1.6, range: 2.6 } },
  skills: { cleave: { name: "Cleave", kind: "nova", power: 1.6, cost: 10, cooldown: 4, radius: 4.5, color: "#ffb347" }, flare: { name: "Flare", kind: "volley", power: 1.2, cost: 14, cooldown: 6, color: "#ff6a3a", level: 2 }, mend: { name: "Mend", kind: "heal", power: 40, cost: 20, cooldown: 14, color: "#7dff9a", level: 3 } },
  monsters: {
    husk: { name: "Ash Husk", shape: "humanoid", colors: { body: "#4a4038", accent: "#ff6a3a", eyes: "#ffb347" }, hp: 30, damage: 6, speed: 3.2, aggro: 12, xp: 6, count: 0 },
    hound: { name: "Cinder Hound", shape: "quadruped", colors: { body: "#3a2a24", accent: "#ff6a3a", eyes: "#ffd24a" }, hp: 22, damage: 5, speed: 5.4, aggro: 14, xp: 6, count: 0 },
    brute: { name: "Ember Brute", shape: "brute", colors: { body: "#5a3020", accent: "#ffb347", eyes: "#ffd24a" }, hp: 90, damage: 12, speed: 2.4, aggro: 12, xp: 20, count: 0 },
    tyrant: { name: "The Soot Tyrant", shape: "brute", scale: 1.6, colors: { body: "#2a1a14", accent: "#ff3a1a", eyes: "#ffd24a" }, hp: 500, damage: 20, speed: 2.6, aggro: 20, xp: 120, count: 0 } },
  waves: { monsters: ["husk", "hound", "brute"], boss: "tyrant", first: 6, grow: 3, rest: 5, count: 15, picks: true, title: "Dawn breaks", text: "You held the square through fifteen waves." },
  goal: { text: "Survive fifteen waves." },
};
