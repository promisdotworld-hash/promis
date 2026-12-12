import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { composePreview, validateFiles } from "@/lib/validate";
import { ENGINE_PATH, ENGINE_RUNTIME } from "@/lib/engine";
import { launch } from "@/lib/shots";
import { isStory, drawSeed, intensityOf } from "@/lib/seed";

// A story site exactly as the pipeline asks the model to write it: a pinned stage, acts as plain text on the picture, and a scene file that only describes the world.
const files: Record<string, string> = {
  "index.html": `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Lantern</title><script>document.documentElement.classList.add("js")</script><link rel="stylesheet" href="assets/css/styles.css"></head><body>
<header class="top"><a href="index.html">Lantern</a></header>
<section class="story" data-story><div class="story-stage"><div id="scene" aria-hidden="true"></div>
<article class="act" data-act="0"><p class="act-no">I · Haven</p><h1>A light in the sand</h1><p>A traveller finds a lantern.</p></article>
<article class="act" data-act="1"><p class="act-no">II · Frostwatch</p><h2>The cold tower</h2><p>The light holds through the snow.</p></article>
<article class="act" data-act="2"><p class="act-no">III · The Old Stones</p><h2>What the stones keep</h2><p>Night falls, and the lantern answers.</p></article>
<div class="story-line"><i></i></div></div></section>
<main><section><h2>What this is</h2><p>A short story told in a world.</p></section></main>
<script type="module" src="assets/js/scene.js"></script><script src="assets/js/script.js"></script></body></html>`,
  "assets/css/styles.css": `html,body{margin:0;background:#0d0b14;color:#f4efe6;font:16px/1.5 sans-serif}.top{position:fixed;z-index:5;padding:20px}.story{height:calc(3 * 160vh)}.story-stage{position:sticky;top:0;height:100vh;overflow:hidden}#scene{position:absolute;inset:0}.act{position:absolute;left:6vw;bottom:14vh;max-width:34rem;opacity:0;transform:translateY(16px);transition:opacity .5s,transform .5s;text-shadow:0 2px 24px rgba(0,0,0,.6)}.act.is-on{opacity:1;transform:none}.act h1,.act h2{font-size:clamp(2.4rem,7vw,5.5rem);line-height:1;margin:.2em 0}.story-line{position:absolute;left:6vw;right:6vw;bottom:5vh;height:2px;background:rgba(255,255,255,.2)}.story-line i{display:block;height:100%;background:#fff;transform-origin:left;transform:scaleX(var(--story,0))}main{padding:20vh 6vw}`,
  "assets/js/scene.js": `import { createGame } from "./promis-game.js";
createGame({ mount: "#scene", showcase: true, autostart: true, bare: true, multiplayer: null, title: "Lantern", style: "adventure", seed: 4411,
  world: { size: 160, relief: 0.9, time: "day", sky: ["#6fa8dc", "#f6dcc0"], particles: "fireflies", dress: false,
    biomes: [{ id: "sand", name: "Dawn Sands", ground: "#e9c79a", accent: "#7a9a4a", cliff: "#b08a66", trees: "cactus", density: 0.4, rocks: 0.5 }, { id: "frost", name: "Frost", ground: "#e6eef2", accent: "#2f5f4a", cliff: "#9aa7b4", trees: "pine", density: 1.1, rocks: 0.4 }],
    landmarks: [{ id: "haven", type: "village", name: "Haven" }, { id: "watch", type: "tower", name: "Frostwatch", biome: "frost" }, { id: "stones", type: "ruins", name: "The Old Stones", biome: "sand" }] },
  player: { name: "Traveller", colors: { skin: "#f2f2f2", body: "#f5f5f5", legs: "#e8e8e8", hair: "#ffffff" }, features: ["hood"] },
  story: { acts: [{ at: "haven", light: 1 }, { at: "watch", light: 0.55, warm: 1 }, { at: "stones", light: 0.25 }] } });
`,
  "assets/js/script.js": `document.documentElement.classList.add("is-ready");`,
  [ENGINE_PATH]: ENGINE_RUNTIME,
};

describe("story sites: a world filmed by the engine", () => {
  it("a request for a story gets the film, and nothing else does", () => {
    const lantern = "An interactive story site called Lantern. A small white traveler carries a lantern through four worlds";
    expect(isStory(lantern)).toBe(true); expect(drawSeed([], intensityOf(lantern), lantern).technique).toBe("world-film");
    for (const p of ["A liquidity protocol with a story", "a memecoin for a frog", "a fantasy rpg game with a story", "a portfolio for a ceramics studio"]) expect([p, isStory(p)]).toEqual([p, false]);
  });
  it("the page the model is asked to write passes the static checks", () => {
    expect(validateFiles(files, null).filter((f) => f.severity === "error").map((f) => f.message)).toEqual([]);
  });
});

const chrome = !!process.env.PROMIS_CHROME_PATH;
describe.skipIf(!chrome)("story sites, in a real browser", () => {
  it("scrolling moves the camera from act to act and shows each act's words in turn", async () => {
    const three = fs.readFileSync("node_modules/three/build/three.module.js", "utf8");
    const b = await launch(); try {
      const p = await b.newPage(); await p.setViewport({ width: 1280, height: 720 });
      const errors: string[] = []; p.on("pageerror", (e) => errors.push(String((e as Error).message)));
      await p.setRequestInterception(true);
      p.on("request", (q) => { const u = q.url(); if (/three@[\d.]+\/?(build\/three\.module\.js)?$/.test(u)) q.respond({ status: 200, contentType: "text/javascript", headers: { "access-control-allow-origin": "*" }, body: three }); else if (/^https?:/.test(u)) q.respond({ status: 404, body: "" }); else q.continue(); });
      await p.setContent(composePreview(files), { waitUntil: "load" });
      await p.waitForFunction(() => !!document.querySelector("#scene canvas"), { timeout: 60000 });
      const state = () => p.evaluate(() => ({ on: [...document.querySelectorAll(".act.is-on")].map((e) => e.getAttribute("data-act")), story: parseFloat(getComputedStyle(document.querySelector("[data-story]")!).getPropertyValue("--story") || "0") }));
      const settle = (want: string, ms = 45000) => p.waitForFunction((w) => { const on = [...document.querySelectorAll(".act.is-on")].map((e) => e.getAttribute("data-act")); return on.length === 1 && on[0] === w; }, { timeout: ms, polling: 250 }, want);
      await settle("0"); const s0 = await state();
      await p.evaluate(() => { const s = document.querySelector<HTMLElement>("[data-story]")!; scrollTo(0, s.offsetTop + (s.offsetHeight - innerHeight) * 0.5); });
      await settle("1"); const s1 = await state();
      await p.evaluate(() => { const s = document.querySelector<HTMLElement>("[data-story]")!; scrollTo(0, s.offsetTop + (s.offsetHeight - innerHeight)); });
      await settle("2"); const s2 = await state();
      expect(s0.story).toBeLessThan(0.05); expect(s1.story).toBeCloseTo(0.5, 1); expect(s2.story).toBeGreaterThan(0.95);
      expect(errors).toEqual([]);
    } finally { await b.close(); }
  }, 240_000);
});
