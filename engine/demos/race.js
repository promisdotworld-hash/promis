export default {
  title: "Pepper Cup", tagline: "Drift, grab a box, zap the leader. Three laps.", style: "city", seed: 71523,
  theme: { accent: "#ff4fa0", panel: "#1a1030", text: "#fff6fb", hud: "modern" },
  world: { size: 128, climate: "tropic", layout: "island", landmarks: [{ id: "pits", type: "village", name: "Pepper Plaza", plaza: "square", size: 8 }] },
  player: { name: "Racer", colors: { skin: "#d9a67c", body: "#ff4fa0", legs: "#20242c", hair: "#2a1a10" }, hp: 100, mp: 20, speed: 6, skills: [] },
  vehicles: { kart: { name: "Kart", color: "#ff4fa0", speed: 30, count: 1 } },
  race: { preset: "kart", vehicle: "kart", laps: 3, count: 10 },
  goal: { text: "Win the Pepper Cup." },
};
