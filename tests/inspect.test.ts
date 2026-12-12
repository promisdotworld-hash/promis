import { describe, it, expect } from "vitest";
import fs from "node:fs";
import type { Page } from "puppeteer-core";
import { inspectProject } from "@/lib/inspect";
import { ENGINE_PATH, ENGINE_RUNTIME } from "@/lib/engine";

// Runs only where a Chrome is available: PROMIS_CHROME_PATH=/path/to/chrome npx vitest run tests/inspect.test.ts
const chrome = !!process.env.PROMIS_CHROME_PATH;
const three = chrome ? fs.readFileSync("node_modules/three/build/three.module.js", "utf8") : "";
/* the web the game would reach, served from this machine: three and its add-ons as esm.sh serves them (one shared copy of three), and the sound library */
const local = async (p: Page) => { await p.setRequestInterception(true); p.on("request", (q) => { const u = q.url(), H = { "access-control-allow-origin": "*" };
  if (u.includes("unpkg.com/three") || /^https:\/\/esm\.sh\/three@0\.170\.0\/?$/.test(u)) return void q.respond({ status: 200, contentType: "text/javascript", headers: H, body: three });
  const ex = /^https:\/\/esm\.sh\/three@0\.170\.0\/examples\/(jsm\/[^?]+)/.exec(u); if (ex) { const f = "node_modules/three/examples/" + ex[1]; return void (fs.existsSync(f) ? q.respond({ status: 200, contentType: "text/javascript", headers: H, body: fs.readFileSync(f, "utf8").replace(/from\s*['"]three['"]/g, 'from "https://esm.sh/three@0.170.0"') }) : q.respond({ status: 404, headers: H, body: "" })); }
  const snd = /^https:\/\/promis\.world\/library\/sound\/([a-z0-9_.]+)$/.exec(u); if (snd) { const f = "public/library/sound/" + snd[1]; return void (fs.existsSync(f) ? q.respond({ status: 200, contentType: snd[1].endsWith(".json") ? "application/json" : "audio/mpeg", headers: H, body: fs.readFileSync(f) }) : q.respond({ status: 404, headers: H, body: "" })); }
  if (/^https?:/.test(u)) q.respond({ status: 404, headers: H, body: "" }); else q.continue(); }); };
const page = (body: string, extra = "") => `<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width, initial-scale=1"><title>T</title><style>body{margin:0;font:16px sans-serif}.reveal{opacity:0;transition:opacity .4s}.reveal.is-in{opacity:1}${extra}</style></head><body>${body}</body></html>`;
describe.skipIf(!chrome)("the inspector, in a real browser", () => {
  it("finds what is broken on a site", async () => {
    const files = { "index.html": page(`<main><h1>Hello</h1><p>Visible text that is fine to read.</p><section style="margin-top:1200px"><h2 class="reveal">This heading never shows up</h2><p class="reveal">Neither does this paragraph of text.</p></section><a href="pricing.html">Pricing</a><a href="about.html">About</a><img src="assets/missing.png" alt="x"><div style="width:2000px;height:10px"></div><script>document.querySelector("h1").onclick=null; undefinedFunction();</script></main>`), "about.html": page("<main><h1>About</h1><p>About us text here.</p></main>") };
    const r = await inspectProject(files, null, { prepare: local, budgetMs: 80000 });
    const all = r.problems.join("\n");
    expect(all).toContain("undefinedFunction"); expect(all).toContain("never becomes visible"); expect(all).toContain("This heading never shows up"); expect(all).toContain("scrolls sideways at 390px"); expect(all).toContain("links to pricing.html"); expect(all).not.toContain("links to about.html");
    expect(r.pages.map((p) => p.page)).toEqual(["index.html", "about.html"]);
  }, 120000);
  it("passes a clean site", async () => {
    const r = await inspectProject({ "index.html": page(`<main><h1>Clean</h1><p class="reveal is-in">Shown text that is visible.</p></main>`) }, null, { prepare: local, budgetMs: 60000 });
    expect(r.problems).toEqual([]);
  }, 90000);
  it("plays a game on the engine: it starts, the player walks, and a monster can be defeated", async () => {
    const cfg = fs.readFileSync("engine/demos/classic.js", "utf8").replace("export default", "const config =").replace(/multiplayer: \{[^}]*\},?/, "");
    const files = { "index.html": page(`<main><h1>Oakhollow</h1><p>A game you can play right now.</p><a href="play.html">Play</a></main>`), [ENGINE_PATH]: ENGINE_RUNTIME, "assets/css/game.css": "html,body,#game{margin:0;height:100%}",
      "play.html": `<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width"><title>Play</title><link rel="stylesheet" href="assets/css/game.css"></head><body><div id="game"></div><div data-start><h1>Oakhollow</h1><button data-play>Play</button></div><script type="module" src="assets/js/game.js"></script></body></html>`,
      "assets/js/game.js": `import { createGame } from "./promis-game.js";\n${cfg}\ncreateGame({ ...config, mount: "#game", quality: "low" });` };
    const r = await inspectProject(files, null, { prepare: local, budgetMs: 110000 });
    expect(r.game?.ran).toBe(true); expect(r.game?.started).toBe(true); expect(r.game?.moved).toBeGreaterThan(2); expect(r.game?.killed).toBe(true); expect(r.game?.monsters).toBeGreaterThan(10);
    expect(r.problems.filter((p) => p.startsWith("play.html"))).toEqual([]);
  }, 150000);
});
