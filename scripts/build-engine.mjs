// Joins the engine parts into one browser module and hands it to the app:
//   src/engine/engine.json     the source the build pipeline installs into every game project
//   public/games/              the engine and the four demo worlds shown on /games
import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), src = path.join(root, "engine/src");
const source = fs.readdirSync(src).filter((f) => f.endsWith(".js")).sort().map((f) => fs.readFileSync(path.join(src, f), "utf8")).join("");
const WAIT = `<style id="pl-wait">html.pl-wait,html.pl-wait body{background:#08070c!important}html.pl-wait body>*{visibility:hidden!important}</style><script>document.documentElement.classList.add("pl-wait");setTimeout(function(){document.documentElement.classList.remove("pl-wait")},9000)</script>`; // same as src/lib/loader-wait.ts
const version = /export const VERSION = "([^"]+)"/.exec(source)[1];
if (source.includes("—")) throw new Error("The engine contains an em dash");
fs.writeFileSync(path.join(root, "engine/promis-game.js"), source);
fs.mkdirSync(path.join(root, "src/engine"), { recursive: true });
fs.writeFileSync(path.join(root, "src/engine/engine.json"), JSON.stringify({ version, source }) + "\n");
// The typed 2D engine (Promis Arcade): one file, handed to the app the same way.
const arcade = fs.readFileSync(path.join(root, "engine2d/arcade.js"), "utf8"), arcadeVersion = /export const VERSION = "([^"]+)"/.exec(arcade)[1];
if (arcade.includes("\u2014")) throw new Error("The arcade engine contains an em dash");
fs.writeFileSync(path.join(root, "src/engine/arcade.json"), JSON.stringify({ version: arcadeVersion, source: arcade }) + "\n");
fs.mkdirSync(path.join(root, "public/engine"), { recursive: true }); fs.writeFileSync(path.join(root, "public/engine/promis-arcade.js"), arcade); // played by the Lab preview of 2D games
const pub = path.join(root, "public/games"); fs.mkdirSync(pub, { recursive: true });
fs.writeFileSync(path.join(pub, "promis-game.js"), source);
const demos = fs.readdirSync(path.join(root, "engine/demos")).filter((f) => f.endsWith(".js"));
for (const f of demos) {
  const name = f.replace(".js", ""), cfg = fs.readFileSync(path.join(root, "engine/demos", f), "utf8"), title = /title: "([^"]+)"/.exec(cfg)[1], tag = /tagline: "([^"]+)"/.exec(cfg)[1];
  fs.writeFileSync(path.join(pub, name + ".config.js"), cfg.replace(/from "\.\/([a-z0-9-]+)\.js"/g, 'from "./$1.config.js"')); /* a world of a saga builds on its first world's config */
  fs.writeFileSync(path.join(pub, name + ".html"), `<!doctype html>
<html lang="en"><head><meta charset="utf-8">${WAIT}<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, user-scalable=no">
<title>${title}: a Promis Games demo</title><meta name="description" content="${tag}">
<style>html,body{margin:0;height:100%;background:#000;overflow:hidden}#game{position:fixed;inset:0}
.start{position:fixed;inset:0;z-index:5;display:grid;place-items:center;text-align:center;color:#fff;font:16px/1.5 system-ui,sans-serif;background:radial-gradient(ellipse at center,#0008,#000d);padding:24px}
.start h1{font-size:clamp(40px,9vw,92px);line-height:1;margin:0 0 12px;letter-spacing:-.02em}.start p{margin:0 auto 26px;max-width:520px;opacity:.85}
.start button{font:inherit;font-weight:700;padding:14px 34px;border-radius:999px;border:0;background:#fff;color:#000;cursor:pointer}.start small{display:block;margin-top:22px;opacity:.6}.start a{color:inherit}</style></head>
<body><div id="game"></div>
<div class="start" data-start><div><h1>${title}</h1><p>${tag}</p><button data-play>Play</button><small>A demo world made with the Promis game engine. <a href="/games">All demos</a></small></div></div>
<script type="module">import { createGame } from "./promis-game.js"; import config from "./${name}.config.js"; const q = new URLSearchParams(location.search), cl = q.get("climate"), w = { ...(config.world || {}) }; if (cl) Object.assign(w, { climate: cl, biomes: (w.biomes || []).map((b) => ({ id: b.id, name: b.name })), sky: null, time: null, water: null, particles: null, kit: null }); if (q.get("seed")) config.seed = +q.get("seed") || config.seed; window.game = createGame({ ...config, world: w, mount: "#game" }); /* ?climate=desert tries the demo in another climate, ?seed=7 on another map */</script>
</body></html>
`);
}
console.log(`engine ${version}: ${(source.length / 1024).toFixed(0)} KB, ${demos.length} demos`);

/* Games written with the kit alone: their own page and their own code, nothing of the ready-made styles. */
for (const f of fs.existsSync(path.join(root, "engine/kit-demos")) ? fs.readdirSync(path.join(root, "engine/kit-demos")).filter((x) => x.endsWith(".js")) : []) {
  const name = f.replace(".js", ""), code = fs.readFileSync(path.join(root, "engine/kit-demos", f), "utf8"), title = (/^\/\/ ([^:]+):/.exec(code) || [, name])[1];
  if (code.includes("\u2014")) throw new Error(`The kit demo ${name} contains an em dash`);
  fs.writeFileSync(path.join(pub, name + ".game.js"), code);
  fs.writeFileSync(path.join(pub, name + ".html"), `<!doctype html><html lang="en"><head><meta charset="utf-8">${WAIT}<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1"><title>${title}</title><style>html,body{margin:0;height:100%;background:#000;overflow:hidden}#game{position:fixed;inset:0}</style></head><body><div id="game"></div><script type="module" src="./${name}.game.js"></script></body></html>\n`);
}

/* The format of every demo, for "build one like this": what kind of game it is and how much of each thing it has, without its names,
   text or models, so a new game can take the same shape on a new map. */
const kinds = (o, f) => Object.values(o || {}).map(f);
const refs = {};
for (const f of demos) {
  const name = f.replace(".js", ""), c = (await import(path.join(root, "engine/demos", f) + "?t=" + Date.now())).default, w = c.world || {};
  if (/^import base from/m.test(fs.readFileSync(path.join(root, "engine/demos", f), "utf8"))) continue; /* a further world of a saga is not a format of its own */
  refs[name] = {
    title: c.title, tagline: c.tagline, style: c.style, view: c.view || null, terrain: c.terrain || null, mode: c.mode || null, pvp: !!c.pvp, multiplayer: !!c.multiplayer, fullLoot: !!c.fullLoot,
    world: { size: w.size, layout: w.layout || "island", relief: w.relief, sea: w.sea, time: w.time, look: w.look || null, kit: w.kit || null, map: w.map ? { shape: w.map.shape, rivers: w.map.rivers } : null, dress: w.dress !== false,
      biomes: (w.biomes || []).length, landmarks: (w.landmarks || []).map((l) => ({ type: l.type, at: l.at || null, rise: l.rise || 0, plaza: l.plaza || null, size: l.size || null, empty: !!l.empty })),
      paths: (w.paths || []).length, gates: (w.gates || []).length, scenery: (w.scenery || []).length, scatter: (w.scatter || []).length, pickups: (w.pickups || []).length, rooms: (w.rooms || []).length, chance: (w.chance || []).map((t) => t.type) },
    player: c.player ? { hp: c.player.hp, speed: c.player.speed, moves: c.player.moves || [], skills: (c.player.skills || []).length, weapon: c.weapons && c.player.weapon && c.weapons[c.player.weapon] ? c.weapons[c.player.weapon].kind : null, hero3d: !!c.player.model } : null,
    weapons: kinds(c.weapons, (x) => ({ kind: x.kind, damage: x.damage, crate: !!x.crate })), skills: kinds(c.skills, (x) => x.kind),
    vehicles: kinds(c.vehicles, (x) => ({ speed: x.speed, count: x.count || 1, boat: !!x.boat })),
    monsters: kinds(c.monsters, (x) => ({ shape: x.shape, attack: x.attack || "melee", weapon: x.weapon ? (c.weapons && c.weapons[x.weapon] ? c.weapons[x.weapon].kind : "own") : null, count: x.count || null, boss: c.goal && c.goal.boss && c.monsters[c.goal.boss] === x })),
    npcs: (c.npcs || []).length, quests: Object.keys(c.quests || {}).length, items: kinds(c.items, (x) => x.kind), goal: c.goal ? (c.goal.boss ? "boss" : "text") : null,
  };
}
fs.writeFileSync(path.join(root, "src/engine/references.json"), JSON.stringify(refs) + "\n");
