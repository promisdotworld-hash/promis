import { describe, it, expect } from "vitest";
import fs from "node:fs";
import type { Page } from "puppeteer-core";
import { inspectProject } from "@/lib/inspect";
import { ENGINE_PATH, ENGINE_RUNTIME } from "@/lib/engine";

// A game written on the Kit is played by the server's robot as a program (press Play, drive, steer, fire), and a script error while it plays is reported.
// Runs only where a Chrome is available: PROMIS_CHROME_PATH=/path/to/chrome npx vitest run tests/inspect-kit.test.ts
const chrome = !!process.env.PROMIS_CHROME_PATH;
const three = chrome ? fs.readFileSync("node_modules/three/build/three.module.js", "utf8") : "";
/* the web the game would reach, served from this machine: three and its add-ons as esm.sh serves them (one shared copy of three), and the sound library */
const local = async (p: Page) => { await p.setRequestInterception(true); p.on("request", (q) => { const u = q.url(), H = { "access-control-allow-origin": "*" };
  if (u.includes("unpkg.com/three") || /^https:\/\/esm\.sh\/three@0\.170\.0\/?$/.test(u)) return void q.respond({ status: 200, contentType: "text/javascript", headers: H, body: three });
  const ex = /^https:\/\/esm\.sh\/three@0\.170\.0\/examples\/(jsm\/[^?]+)/.exec(u); if (ex) { const f = "node_modules/three/examples/" + ex[1]; return void (fs.existsSync(f) ? q.respond({ status: 200, contentType: "text/javascript", headers: H, body: fs.readFileSync(f, "utf8").replace(/from\s*['"]three['"]/g, 'from "https://esm.sh/three@0.170.0"') }) : q.respond({ status: 404, headers: H, body: "" })); }
  const snd = /^https:\/\/promis\.world\/library\/sound\/([a-z0-9_.]+)$/.exec(u); if (snd) { const f = "public/library/sound/" + snd[1]; return void (fs.existsSync(f) ? q.respond({ status: 200, contentType: snd[1].endsWith(".json") ? "application/json" : "audio/mpeg", headers: H, body: fs.readFileSync(f) }) : q.respond({ status: 404, headers: H, body: "" })); }
  if (/^https?:/.test(u)) q.respond({ status: 404, headers: H, body: "" }); else q.continue(); }); };
const page = (body: string) => `<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width, initial-scale=1"><title>T</title><style>html,body,#game{margin:0;height:100%}</style></head><body>${body}</body></html>`;
/* a small road race on the Kit: the crash planted in the broken one is the one a generated race game had (a field read from nothing, every frame while driving) */
const race = (broken: boolean) => `import { kit } from "./promis-game.js";
const stage = kit.stage({ mount: "#game" }), { scene, camera } = stage, input = kit.input({ el: stage.el });
const land = kit.ground({ size: 400, segments: 60, relief: 4 }); scene.add(land);
const pts = []; for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; pts.push([Math.cos(a) * 80, Math.sin(a) * 60]); }
const road = kit.road(pts, { closed: true, width: 10, heightAt: land.heightAt }); scene.add(road.group);
const car = kit.car({ vehicle: kit.vehicle("sport", "#c33"), camera, input, ground: (x, z) => road.near(x, z).y, road, scene, renderer: stage.renderer });
const p = road.at(0); car.place(p.x, p.z, p.yaw);
const ui = kit.hud(stage); let started = false; ui.menu({ title: "Race", items: [{ id: "go", label: "Drive" }], stage }).then(() => { started = true; });
stage.loop((dt) => { car.update(dt, { frozen: !started }); ${broken ? "if (started && car.speed > 0.5) { const far = null; ui.stat('off', 'Off the road', far.d.toFixed(1)); }" : "const q = road.near(car.x + 900, car.z + 900); ui.stat('off', 'Off the road', q.dist.toFixed(1));"} });`;
const files = (broken: boolean) => ({ "index.html": page(`<main><h1>Race</h1><p>A race on a hill road.</p><a href="play.html">Play</a></main>`), [ENGINE_PATH]: ENGINE_RUNTIME, "play.html": page('<div id="game"></div><script type="module" src="assets/js/game.js"></script>'), "assets/js/game.js": race(broken) });
describe.skipIf(!chrome)("the inspector plays a Kit game", () => {
  it("reports a game that breaks while it is played, and never asks a Kit game for createGame", async () => {
    const r = await inspectProject(files(true), null, { prepare: local, budgetMs: 110000, maxPages: 2 });
    const all = r.problems.join("\n"); console.log(JSON.stringify(r.game), "\n" + all);
    expect(r.game?.kit).toBe(true); expect(r.game?.started).toBe(true); expect(all).toMatch(/null|reading 'd'/); expect(all).not.toMatch(/createGame/);
  }, 160000);
  it("passes the same game when it does not break, and a road far away still answers", async () => {
    const r = await inspectProject(files(false), null, { prepare: local, budgetMs: 110000, maxPages: 2 });
    const all = r.problems.join("\n"); console.log(JSON.stringify(r.game), "\n" + all);
    expect(r.game?.kit).toBe(true); expect(r.game?.started).toBe(true); expect(r.game?.errors ?? []).toEqual([]); expect(all).not.toMatch(/play\.html/);
  }, 160000);
});
