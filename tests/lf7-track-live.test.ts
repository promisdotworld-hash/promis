// @ts-nocheck
/* LF7: the owner's live test of the track block, "a kart racing game on a candy mountain track with drifting, boost pads and item boxes,
   cartoon style" (test tier, 2026-12-01, project prj_f948e3f17459411704). A real circuit stood at last, but: the hearts panel showed in a
   race, the chase camera sat behind a rival kart (the player's kart was ahead of it on the grid), "candy mountain" was a flat beige plain
   under a beige sky with no horizon, the lollipops were thin sticks under floating heads, and an empty race panel and an empty minimap box
   showed before the race. Each case fails on the code before LF7. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { loadEngine } from "./harness/engine-env.mjs";
import { buildTrack, TRACK_LOOK } from "@/lib/stage/track";

const lib = (T) => new Function("THREE", fs.readFileSync("engine/src/98-car.js", "utf8") + "\n" + fs.readFileSync("engine/src/99998k-kart.js", "utf8") + "; return { pkKartRace, pkKartPhys };")(T);
const loop = (n = 10, R = 70) => Array.from({ length: n }, (_, i) => ({ x: Math.sin((i / n) * Math.PI * 2) * R, z: Math.cos((i / n) * Math.PI * 2) * R }));
const lum = (h) => { const n = parseInt(h.slice(1), 16), r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255; return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const hue = (h) => { const n = parseInt(h.slice(1), 16); let r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; if (!d) return 0; let x = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return (x * 60 + 360) % 360; };

describe("LF7: the live candy mountain circuit", () => {
  it("a candy MOUNTAIN rises in hills and a far range of peaks; a plain meadow circuit stays gentle", () => {
    const m = buildTrack({ words: "a kart racing game on a candy mountain track", seed: 4 }), flat = buildTrack({ words: "a kart race in a meadow", seed: 4 });
    const peaks = (r) => (r.parts.script.ops || []).filter((o) => o.op === "peak");
    expect(m.parts.stage.theme).toBe("candy"); expect(m.parts.stage.relief).toBe(true);
    expect(peaks(m).length).toBeGreaterThanOrEqual(18); expect(Math.max(...peaks(m).map((o) => o.h))).toBeGreaterThan(80);
    expect(flat.parts.stage.relief).toBe(false); expect(Math.max(...peaks(flat).map((o) => o.h))).toBeLessThan(40);
    /* nothing of the relief stands on the road: every peak's centre is well outside the loop */
    const pts = m.parts.stage.points, R = Math.max(...pts.map((p) => Math.hypot(p.x, p.z)));
    for (const o of peaks(m)) expect(Math.hypot(o.x, o.z)).toBeGreaterThan(R * 1.2);
  });
  it("every circuit names its own ground and sky, apart in tone, and a candy circuit is pastel ground under a blue sky", () => {
    const c = buildTrack({ words: "candy mountain", seed: 2 }).parts.stage;
    expect(c.terrainColors.low).toBe(TRACK_LOOK.candy.low); expect(c.sky).toEqual(TRACK_LOOK.candy.sky);
    expect(hue(c.sky[0])).toBeGreaterThan(190); expect(hue(c.sky[0])).toBeLessThan(240); /* blue */
    for (const [, L] of Object.entries(TRACK_LOOK)) { const d = Math.abs(lum(L.low) - lum(L.sky[1])) + Math.abs(hue(L.low) - hue(L.sky[1])) / 2; expect(d).toBeGreaterThan(25); }
    const bpw = fs.readFileSync("engine/src/99999-blueprint-world.js", "utf8"); expect(bpw).toContain("sg.terrainColors"); expect(bpw).toContain("sg.sky");
  });
  it("the player's kart starts at the back of the grid: no rival stands between the chase camera and the player", async () => {
    const E = await loadEngine(), T = E.THREE || globalThis.THREE, L = lib(T), scene = new T.Scene();
    const race = L.pkKartRace({ scene, ground: () => 0, points: loop(), rivals: 6, hud: false }), at = race.grid(0), line = race.road.at(0, 0);
    const back = (p) => Math.hypot(p.x - line.x, p.z - line.z), mine = back(at);
    for (const r of race.rivals) { const q = race.road.at(r.s, r.lane); expect(back(q)).toBeLessThan(mine - 2); }
    /* and the camera behind the player (looking along the grid) sees no rival kart in a 3 m wide lane between it and the player */
    const cam = { x: at.x - Math.sin(at.yaw) * 7, z: at.z - Math.cos(at.yaw) * 7 };
    for (const r of race.rivals) { const q = race.road.at(r.s, r.lane), dx = at.x - cam.x, dz = at.z - cam.z, L2 = dx * dx + dz * dz, t = ((q.x - cam.x) * dx + (q.z - cam.z) * dz) / L2; if (t > 0 && t < 1) expect(Math.hypot(cam.x + dx * t - q.x, cam.z + dz * t - q.z)).toBeGreaterThan(1.5); }
  });
  it("no empty boxes: the race panel and the minimap stay hidden until the race draws into them", async () => {
    const E = await loadEngine(), T = E.THREE || globalThis.THREE, L = lib(T), scene = new T.Scene(), body = globalThis.document.body, n0 = body.children.length;
    const race = L.pkKartRace({ scene, ground: () => 0, points: loop(), rivals: 2 }), made = body.children.slice(n0);
    const hud = made.find((e) => e.className === "pk-kart-hud"), mini = made.find((e) => e.tagName === "CANVAS");
    expect(hud).toBeTruthy(); expect(mini).toBeTruthy(); expect(hud.style.display).toBe("none"); expect(mini.style.display).toBe("none");
    const at = race.grid(0), K = L.pkKartPhys({ ground: () => 0, x: at.x, z: at.z, yaw: at.yaw }); race.step(1 / 60, K, {});
    expect(hud.style.display).toBe(""); expect(String(hud.innerHTML)).toMatch(/Lap/);
  });
  it("a race has no hearts panel, and a play card with every row hidden is not left as an empty box", () => {
    const ui = fs.readFileSync("engine/src/99990u-kit-ui.js", "utf8"), fp = fs.readFileSync("engine/src/99991-first-play.js", "utf8");
    const health = new Function(ui + "; return (kit) => { pkKitUi({ bp: { kit } }); return !!globalThis.__pkKitHealth; };")();
    expect(health("kart")).toBe(true); expect(health("anime-arena")).toBe(true); expect(health("adventure")).toBe(false);
    expect(fp).toMatch(/card\.style\.display = shown \? "" : "none"/);
  });
  it("candy scenery is chunky and grounded: the lollipop stem reaches into its head, gumdrops and canes stand on the ground", async () => {
    const E = await loadEngine(), T = E.THREE || globalThis.THREE; globalThis.THREE = T;
    const st = new Function("THREE", fs.readFileSync("engine/src/99998t-track-stage.js", "utf8") + "; return pkTrackStage;")(T);
    const scene = new T.Scene(), g = st({ scene, H: () => 0, bp: { seed: 3, palette: {}, stage: { kind: "track", theme: "candy", points: loop(12, 80), clear: 16, grandstands: 1 } } });
    const parts = g.children.filter((c) => c.name === "track-lollipop"); expect(parts.length).toBeGreaterThanOrEqual(2);
    const box = (m) => { m.geometry.computeBoundingBox(); return m.geometry.boundingBox; }, stem = box(parts[0]), head = box(parts[1]);
    expect(stem.max.y).toBeGreaterThanOrEqual(head.min.y); expect(stem.max.x - stem.min.x).toBeGreaterThan(0.7); /* thick */
    expect(g.children.some((c) => c.name === "track-cane")).toBe(true);
    const gum = box(g.children.find((c) => c.name === "track-gumdrop")); expect(gum.max.x - gum.min.x).toBeGreaterThan(5);
  });
});
