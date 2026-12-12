import puppeteer from "puppeteer-core";
import fs from "node:fs"; import http from "node:http"; import path from "node:path";
const root = path.join(path.dirname(new URL(import.meta.url).pathname), ".."), three = fs.readFileSync(path.join(root, "../node_modules/three/build/three.module.js")), outDir = process.env.PG_OUT || "/tmp/pgt"; fs.mkdirSync(outDir, { recursive: true });
const [, , demo, script = "", w = "1280", hgt = "720"] = process.argv;
// Usage: node engine/test/run.mjs <demo> [./script.mjs]   (PROMIS_CHROME_PATH points at Chrome; screenshots go to PG_OUT or /tmp/pgt)
const html = `<!doctype html><html><head><style>html,body{margin:0;height:100%;background:#000}#game{width:100vw;height:100vh}</style></head><body><div id="game"></div><script type="module">
import { createGame } from "/promis-game.js"; import cfg from "/demos/${demo}.js"; window.errors = [];
const OV = window.OVERRIDE || {}, WP = OV.worldPatch; delete OV.worldPatch; const ONLY = OV.only; delete OV.only; if (ONLY) for (const k of Object.keys(cfg)) if (!ONLY.includes(k)) delete cfg[k]; if (WP) cfg.world = Object.assign({}, cfg.world, WP, WP.landmarksAdd ? { landmarks: [...(cfg.world.landmarks || []), ...WP.landmarksAdd] } : {});
window.game = createGame(Object.assign({}, cfg, { mount: "#game", autostart: false, multiplayer: null }, OV)); </script></body></html>`;
const srv = http.createServer((q, r) => { const u = q.url.split("?")[0]; if (u === "/") { r.setHeader("content-type", "text/html"); return r.end(html); } const f = path.join(root, u); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.setHeader("content-type", "text/javascript"); r.end(fs.readFileSync(f)); }).listen(0);
const port = srv.address().port;
const b = await puppeteer.launch({ executablePath: process.env.PROMIS_CHROME_PATH || "/usr/bin/google-chrome", headless: true, args: ["--no-sandbox", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", `--window-size=${w},${hgt}`] });
const p = await b.newPage(); await p.setViewport({ width: +w, height: +hgt });
const errs = []; p.on("response", (r) => { if (r.status() === 404 && !/favicon/.test(r.url())) errs.push("404 " + r.url()); }); p.on("pageerror", (e) => errs.push("PAGEERROR " + e.message + "\n" + (e.stack || "").split("\n").slice(0, 4).join("\n"))); p.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") { const t = m.text(); if (!/GPU stall|WebGL: INVALID|swiftshader|Automatic fallback/i.test(t)) errs.push(m.type() + ": " + t.slice(0, 600)); } });
await p.setRequestInterception(true); p.on("request", (q) => { const u = q.url(), H = { "access-control-allow-origin": "*" };
  if (u.includes("unpkg.com/three") || /^https:\/\/esm\.sh\/three@0\.170\.0\/?$/.test(u)) return q.respond({ status: 200, contentType: "text/javascript", headers: H, body: three });
  const ex = /^https:\/\/esm\.sh\/three@0\.170\.0\/examples\/(jsm\/[^?]+)/.exec(u); // the addons, as esm.sh serves them: sharing one copy of three
  if (ex) { const f = path.join(root, "../node_modules/three/examples", ex[1]); return fs.existsSync(f) ? q.respond({ status: 200, contentType: "text/javascript", headers: H, body: fs.readFileSync(f, "utf8").replace(/from\s*['"]three['"]/g, 'from "https://esm.sh/three@0.170.0"') }) : q.respond({ status: 404, headers: H, body: "" }); }
  const snd = /^https:\/\/promis\.world\/library\/sound\/([a-z0-9_.]+)$/.exec(u); if (snd) { const f = path.join(root, "../public/library/sound", snd[1]); return fs.existsSync(f) ? q.respond({ status: 200, contentType: snd[1].endsWith(".json") ? "application/json" : "audio/mpeg", headers: H, body: fs.readFileSync(f) }) : q.respond({ status: 404, headers: H, body: "" }); }
  const fx = /^https:\/\/models\.test\/(.+)$/.exec(u); if (fx) { const f = fx[1].startsWith("lib/") ? path.join(root, "../public/library", fx[1].slice(4)) : path.join(root, "test/fixtures", fx[1]); return fs.existsSync(f) ? q.respond({ status: 200, contentType: "model/gltf-binary", headers: H, body: fs.readFileSync(f) }) : q.respond({ status: 404, headers: H, body: "" }); }
  q.continue(); });
if (process.env.PG_OVERRIDE) await p.evaluateOnNewDocument((o) => { window.OVERRIDE = JSON.parse(o); }, process.env.PG_OVERRIDE);
await p.goto(`http://127.0.0.1:${port}/`, { waitUntil: "load" });
await new Promise((r) => setTimeout(r, 2500));
const shot = async (n) => { await p.screenshot({ path: `${outDir}/${demo}-${n}.png` }); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
if (script) { const fn = (await import(script)).default; await fn({ p, shot, sleep, demo }); } else { await shot("title"); await p.evaluate(() => { document.querySelector(".pg-over button")?.click(); }); await sleep(2500); await shot("play"); }
const info = await p.evaluate(() => !!(window.game && window.game.monsters)) ? await p.evaluate(() => window.game ? { frames: game.frames, started: game.started, monsters: game.monsters.length, warnings: game.warnings, pos: [game.player.x, game.player.y, game.player.z].map((v) => +v.toFixed(1)), tris: game.renderer.info.render.triangles, calls: game.renderer.info.render.calls } : { failed: document.querySelector(".pg-err")?.textContent }) : { failed: true };
console.log(JSON.stringify(info)); if (errs.length) console.log("ERRORS:\n" + [...new Set(errs)].slice(0, 12).join("\n"));
await b.close(); srv.close();
