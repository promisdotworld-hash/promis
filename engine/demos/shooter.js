export default {
  title: "Killhouse", tagline: "First to fifteen. Reload, peek, repeat.", style: "shooter", seed: 4477, multiplayer: { room: "killhouse", signal: "/api/room" }, pvp: true,
  mode: { type: "deathmatch", target: 15 },
  theme: { accent: "#ffb020", panel: "#101214", text: "#f2f2f2", hud: "minimal", font: "ui-monospace, Menlo, monospace" },
  world: { map: { shape: "round", relief: "rolling", rivers: 0 }, size: 96, time: "dusk", sky: ["#30384a", "#e8a56a"], wall: "#8c8f96", biomes: [{ id: "yard", name: "The Yard", ground: "#8a7a5c", accent: "#5a6b3a", cliff: "#6b6b6b", trees: "none" }], landmarks: [{ id: "spawn", type: "village", name: "Staging" }] },
  player: { name: "Operator", colors: { skin: "#d9a67c", body: "#3a4a3a", legs: "#2a2f2a", hair: "#1c1c1c" }, features: ["helmet"], hp: 100, mp: 30, speed: 6.5, weapon: "rifle", skills: ["dash", "nade"], items: { medkit: 2, pistol: 1, shotgun: 1, sniper: 1 } },
  weapons: {
    rifle: { name: "AR-9 rifle", kind: "rifle", damage: 18 }, pistol: { name: "Sidearm", kind: "pistol" }, shotgun: { name: "Breacher", kind: "shotgun" }, sniper: { name: "Longshot", kind: "sniper" }, smg: { name: "Vector", kind: "smg" } },
  skills: { dash: { name: "Slide", kind: "dash", cost: 5, cooldown: 4, color: "#ffffff" }, nade: { name: "Grenade", kind: "meteor", power: 4, cost: 15, cooldown: 12, radius: 8, color: "#ffb020" } },
  items: { medkit: { name: "Medkit", kind: "potion", heal: 60, color: "#e23b3b" } },
  monsters: {
    grunt: { name: "Grunt", shape: "humanoid", colors: { skin: "#c99a74", body: "#6b2f2f", accent: "#2a2020", hair: "#101010" }, features: ["hood"], weapon: "smg", attack: "ranged", range: 26, rate: 0.5, hp: 60, damage: 5, speed: 3.6, aggro: 30, xp: 20, level: 1, count: 7, loot: [{ item: "medkit", chance: 0.15 }] },
    heavy: { name: "Heavy", shape: "brute", colors: { skin: "#c99a74", body: "#3a3a44", accent: "#1c1c22", hair: "#101010" }, features: ["helmet", "pauldrons"], weapon: "shotgun", attack: "ranged", range: 14, rate: 1.4, hp: 180, damage: 16, speed: 2.6, aggro: 26, xp: 60, level: 3, count: 2 } },
};
