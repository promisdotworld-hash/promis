export default {
  title: "Grand Circuit", tagline: "Pole position. Five laps. No mistakes.", style: "city", seed: 33071,
  theme: { accent: "#e23b3b", panel: "#101216", text: "#f4f6f8", hud: "minimal" },
  world: { size: 144, climate: "meadow", layout: "island", sea: 0.15, map: { shape: "round", relief: "rolling", rivers: 0 }, landmarks: [{ id: "paddock", type: "village", name: "The Paddock", plaza: "square", size: 8 }] },
  player: { name: "Driver", colors: { skin: "#e0b48c", body: "#e23b3b", legs: "#1a1a1a", hair: "#1a1a1a" }, hp: 100, mp: 20, speed: 6, skills: [] },
  vehicles: { car: { name: "Formula", color: "#e23b3b", speed: 40, count: 1 } },
  race: { preset: "formula", vehicle: "car", laps: 5, count: 12 },
  goal: { text: "Win the Grand Circuit." },
};
