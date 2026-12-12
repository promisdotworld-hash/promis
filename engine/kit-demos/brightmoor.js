// Brightmoor: a creature-collector meadow. Wild creatures roam the long grass; walk into one and the battle opens on its own stage, turn by turn,
// with moves coloured by type, catching with an orb and a party of up to six. Written with the Promis Kit: kit.creatures for the rules,
// kit.battle for the battle scene, kit.controller and the cinematic look for the meadow. Every creature here is original.
import { kit } from "./promis-game.js";
const { THREE } = kit;
const stage = kit.stage({ mount: "#game", art: "cinematic", time: "day", sunDir: [0.5, 0.55, -0.6], far: 1400, fogDensity: 0.0018, fov: 58, bloom: 0.5, birds: true, clouds: 0.5 });
const { scene, camera } = stage, input = kit.input({ el: stage.el, lock: true });
const ui = kit.hud(stage, { font: "'Nunito', system-ui, sans-serif", accent: "#38d39f", panel: "rgba(10,20,24,.62)" });
{ const l = document.createElement("link"); l.rel = "stylesheet"; l.href = "https://fonts.googleapis.com/css2?family=Nunito:wght@600;800&display=swap"; document.head.appendChild(l); }
let seed = 4411; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const land = kit.ground({ size: 520, segments: 160, relief: 5, seed: 9, flatShading: false, grain: true, cloudShadows: 0.3, paint: (x, z, y, sl) => (sl > 0.6 ? "#7a8a5a" : y > 6 ? "#7fbf4a" : "#5aae3a") });
scene.add(land); const H = land.heightAt, phys = kit.physics({ gravity: 26 }); phys.add(land); stage.daylight(0.85);
stage.clouds({ count: 26, height: 140, band: 70, spread: 700 });
stage.grass({ heightAt: H, allow: () => true, radius: 26 });
{ const spots = [[], []]; for (let i = 0; i < 260; i++) { const a = rnd() * 6.283, r = 60 + Math.sqrt(rnd()) * 190, x = Math.cos(a) * r, z = Math.sin(a) * r; spots[i % 2].push({ x, y: H(x, z) - 0.2, z, ry: rnd() * 6.28, s: 0.7 + rnd() * 0.7, tint: new THREE.Color(0.8 + rnd() * 0.25, 0.9 + rnd() * 0.2, 0.7 + rnd() * 0.3) }); } for (const m of await Promise.all([kit.scatter("lib:nature/CommonTree_1_LOD", spots[0], { height: 11 }), kit.scatter("lib:nature/Pine_2_LOD", spots[1], { height: 14 })])) scene.add(m); }
/* the creatures: invented, each with a type and four moves */
const dex = kit.creatures({ seed: 7, species: {
  sproutle: { name: "Sproutle", type: "leaf", hp: 46, atk: 11, def: 11, spd: 10, catchRate: 0.5, moves: [{ name: "Vine Snap", type: "leaf", power: 45 }, { name: "Tackle", type: "plain", power: 40 }, { name: "Seed Burst", type: "leaf", power: 60 }, { name: "Pebble Toss", type: "stone", power: 40 }] },
  voltclaw: { name: "Voltclaw", type: "spark", hp: 40, atk: 13, def: 9, spd: 14, catchRate: 0.45, moves: [{ name: "Static Rake", type: "spark", power: 45 }, { name: "Quick Bite", type: "plain", power: 40 }, { name: "Arc Lash", type: "spark", power: 65 }, { name: "Scratch", type: "plain", power: 35 }] },
  tuskling: { name: "Tuskling", type: "stone", hp: 52, atk: 12, def: 14, spd: 7, catchRate: 0.45, moves: [{ name: "Rock Charge", type: "stone", power: 50 }, { name: "Stomp", type: "plain", power: 40 }, { name: "Gravel Spray", type: "stone", power: 35 }, { name: "Headbutt", type: "plain", power: 45 }] },
  emberkit: { name: "Emberkit", type: "flame", hp: 40, atk: 13, def: 9, spd: 12, catchRate: 0.5, moves: [{ name: "Cinder", type: "flame", power: 45 }, { name: "Pounce", type: "plain", power: 40 }, { name: "Flare Spin", type: "flame", power: 60 }, { name: "Smoke Puff", type: "plain", power: 20 }] },
  drizzlet: { name: "Drizzlet", type: "tide", hp: 44, atk: 10, def: 12, spd: 11, catchRate: 0.55, moves: [{ name: "Splash Jet", type: "tide", power: 45 }, { name: "Bubble Ring", type: "tide", power: 35 }, { name: "Tackle", type: "plain", power: 40 }, { name: "Tidal Slap", type: "tide", power: 60 }] },
  frisp: { name: "Frisp", type: "frost", hp: 38, atk: 12, def: 10, spd: 13, catchRate: 0.5, moves: [{ name: "Ice Needle", type: "frost", power: 45 }, { name: "Chill Gust", type: "frost", power: 35 }, { name: "Nip", type: "plain", power: 40 }, { name: "Hail Drop", type: "frost", power: 60 }] } } });
const MODEL = { voltclaw: ["./spirebreak/raptor.glb", 1.7], tuskling: ["./spirebreak/boar.glb", 1.3] };
dex.add(dex.make("sproutle", 6));
const hero = await kit.character({ model: "./nextlevel/tide.glb", height: 1.5 }); scene.add(hero.group);
const ctl = kit.controller({ camera, physics: phys, input, character: hero, x: 0, y: H(0, 0) + 1, z: 0, view: "third", dist: 6, pitch: 0.3, speed: 5, sprint: 1.5 });
/* wild ones roam: the two with models walk the meadow; the rest wait in the long grass as glowing marks */
const wild = []; for (let i = 0; i < 10; i++) { const id = ["voltclaw", "tuskling", "emberkit", "drizzlet", "frisp", "voltclaw", "tuskling", "drizzlet", "emberkit", "frisp"][i], a = rnd() * 6.283, r = 18 + rnd() * 70, x = Math.cos(a) * r, z = Math.sin(a) * r;
  let ch = null; if (MODEL[id]) { ch = await kit.character({ model: MODEL[id][0], height: MODEL[id][1] }); scene.add(ch.group); } else { const s = new THREE.Mesh(new THREE.SphereGeometry(0.5, 20, 14), new THREE.MeshStandardMaterial({ color: { emberkit: "#ff7a2a", drizzlet: "#2a86ff", frisp: "#7fe0ff" }[id], emissive: { emberkit: "#ff5a1a", drizzlet: "#2a66ff", frisp: "#5fd0ff" }[id], emissiveIntensity: 0.6 })); ch = { group: new THREE.Group(), animate() {} }; ch.group.add(s); s.position.y = 0.7; scene.add(ch.group); }
  wild.push({ id, ch, x, z, yaw: rnd() * 6.28, t: rnd() * 4, alive: true }); }
let busy = false, started = false, caught = 0;
const meet = async (w) => { busy = true; w.alive = false; w.ch.group.visible = false; const foe = dex.make(w.id, 3 + ((rnd() * 4) | 0)); const b = dex.battle(foe, { wild: true });
  const result = await kit.battle({ stage, dex, battle: b, theme: "meadow", sfx: kit.sfx, font: "'Nunito', system-ui, sans-serif", model: (c) => (MODEL[c.species] ? MODEL[c.species][0] : null), height: (c) => (MODEL[c.species] ? MODEL[c.species][1] : 1.4) });
  if (result === "caught") { caught++; ui.feed(`<b>${foe.name}</b> joined your party`); } if (result === "lost") { for (const c of dex.party) c.hp = c.maxHp; ui.feed("Your creatures rest and recover"); }
  if (result === "ran" || result === "lost") { w.alive = true; w.ch.group.visible = true; w.x += 6; } busy = false; };
ui.menu({ title: "Brightmoor", sub: "Wild creatures roam the long grass", text: "Walk into a creature to battle it. Weaken it, then throw an orb.", items: [{ id: "play", label: "Set out" }], controls: [["W A S D", "Walk"], ["Mouse", "Look"], ["1 to 4", "Moves in battle"], ["C", "Throw an orb"], ["R", "Run"]], options: true, stage, controller: ctl }).then(() => { started = true; ui.objective("Brightmoor", "Catch three creatures", { progress: [0, 3] }); });
stage.loop((dt) => { stage.focus(hero.group.position); ctl.update(dt, { frozen: !started || busy });
  for (const w of wild) { if (!w.alive) continue; w.t += dt; if (w.t > 3) { w.t = 0; w.yaw += (rnd() - 0.5) * 2; } const sp = MODEL[w.id] ? 1.2 : 0; w.x += Math.sin(w.yaw) * sp * dt; w.z += Math.cos(w.yaw) * sp * dt; w.ch.group.position.set(w.x, H(w.x, w.z), w.z); w.ch.group.rotation.y = w.yaw; w.ch.animate(dt, sp ? 0.4 : 0, 0, 0, { speed: sp });
    if (started && !busy && Math.hypot(w.x - ctl.body.x, w.z - ctl.body.z) < 1.8) meet(w); }
  if (started) { ui.objective("Brightmoor", caught >= 3 ? "Your party is ready" : "Catch three creatures", { progress: [Math.min(3, caught), 3] }); ui.stat("party", "Party", `${dex.party.length} / 6`); }
});
window.__tm = { kit, stage, dex, wild, meet, ctl, ui, THREE, get busy() { return busy; }, start: () => { document.querySelector(".pkw-menu")?.remove(); started = true; } };
