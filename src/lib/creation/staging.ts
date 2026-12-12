/**
 * What the world view shows before the world exists (while the Creation Director plans it): a real, running engine stage, not a loading
 * screen. Sky, light and a horizon, a faint survey grid where the land will be, and the free spectator camera already working. It is
 * labelled as staging: nothing in it is the finished world, and it is replaced by the world the moment its first version exists.
 * The sky follows the look asked for when the words give it away (night, dusk, space, dungeon); otherwise a neutral morning.
 */
import { ENGINE_PATH, ENGINE_RUNTIME } from "@/lib/engine";
import { GAME_PATH } from "@/lib/visual/world";

export function stagingLook(prompt: string): { time: string; sky: [string, string]; grid: string; floor: boolean; ground?: string } {
  const t = prompt.slice(0, 400).toLowerCase(); /* the setting is said first; a long brief mentions night or a cave later on */
  if (/\b(space|orbit|galaxy|star ?ship|planet|asteroid)\b/.test(t)) return { time: "night", sky: ["#04060d", "#0b1226"], grid: "#2b3a66", floor: false };
  if (/\b(dungeon|bunker|cave|interior|underground|sewer|mine)\b/.test(t)) return { time: "night", sky: ["#111318", "#232730"], grid: "#454b57", floor: true, ground: "#26282d" };
  if (/\b(horror|haunted|night|dark|nightmare)\b/.test(t)) return { time: "night", sky: ["#0d1424", "#26324a"], grid: "#3b4760", floor: true, ground: "#1d2533" };
  if (/\b(dusk|sunset|golden hour|evening)\b/.test(t)) return { time: "dusk", sky: ["#3d4f7a", "#e8a07a"], grid: "#c9b49a", floor: true, ground: "#5d5a44" };
  if (/\b(desert|dune|sand)\b/.test(t)) return { time: "day", sky: ["#7fb0d8", "#f0dcb4"], grid: "#c8b087", floor: true, ground: "#c9ad7c" };
  if (/\b(snow|ice|winter|frozen|arctic)\b/.test(t)) return { time: "day", sky: ["#9db8d4", "#e9f1f8"], grid: "#a9bdd2", floor: true, ground: "#dfe7ee" };
  return { time: "day", sky: ["#6f9cc8", "#d6e6f2"], grid: "#5d7a4c", floor: true, ground: "#6f8f58" };
}

export function stagingFiles(prompt: string, title: string): Record<string, string> {
  const L = stagingLook(prompt), safe = title.replace(/[<>&"]/g, "").slice(0, 80) || "A world";
  return {
    "index.html": `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1"><title>${safe}</title><style>html,body{margin:0;height:100%;background:${L.sky[0]};overflow:hidden}#game{position:fixed;inset:0}</style></head><body><div id="game"></div><script type="module" src="./${GAME_PATH}"></script></body></html>`,
    [GAME_PATH]: `// Staging for "${safe}": shown while Promis plans the world. Not the world itself.
import { kit, THREE } from "./promis-game.js";
const stage = kit.stage({ mount: "#game", time: ${JSON.stringify(L.time)}, sky: ${JSON.stringify(L.sky)}, fov: 55, far: 2400, fogDensity: 0.0009, capture: false });
const T = THREE;
${L.ground ? `const ground = new T.Mesh(new T.PlaneGeometry(4000, 4000), new T.MeshStandardMaterial({ color: ${JSON.stringify(L.ground)}, roughness: 1 })); ground.rotation.x = -Math.PI / 2; ground.position.y = -0.05; stage.scene.add(ground);` : ""}
${L.floor ? `const grid = new T.GridHelper(600, 60, ${JSON.stringify(L.grid)}, ${JSON.stringify(L.grid)}); grid.material.transparent = true; grid.material.opacity = 0.35; stage.scene.add(grid);` : ""}
stage.camera.position.set(0, 26, 70); stage.camera.lookAt(0, 0, 0);
const build = kit.construction(stage, { live: true }); build.event("WORLD_INITIALIZED", "staging", { staging: true, look: ${JSON.stringify(L.time)} });
const cam = kit.creationCamera; if (cam) cam.set("spectator");
build.event("SPECTATOR_READY", "camera", { keys: "WASD to fly, mouse to look (click first), Space up, Shift down, wheel for speed" });
`,
    [ENGINE_PATH]: ENGINE_RUNTIME,
  };
}
