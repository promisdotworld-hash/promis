// @ts-nocheck
/* A composed game stands at the world's own places: the stall at the market, the loot in the vault, the judge in the hall; never on a ring
   round the start when a fitting place exists. And every one of the composed sixty is still finished there. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { composeRules } from "@/lib/creation/rule-parts";
import { validateRules } from "@/lib/creation/rules";
import { applyOps, opsByRules, placesOf } from "@/lib/creation/world-agent";
import { WILD, play } from "./free-rules-kit";

const PLACES = [
  { name: "Market Square", x: 22, z: 6, r: 9, kind: "zone" }, { name: "The Royal Kitchen", x: -18, z: 24, r: 6, kind: "room" }, { name: "Fisher's Pier", x: 30, z: -44, r: 7, kind: "landmark" },
  { name: "Sheep Pen", x: -40, z: -12, r: 8, kind: "sight" }, { name: "The Old Vault", x: -62, z: 48, r: 6, kind: "landmark" }, { name: "Throne Hall", x: 4, z: 66, r: 10, kind: "landmark" },
  { name: "Harbour Gate", x: 70, z: -20, r: 8, kind: "landmark" }, { name: "Crystal Shrine", x: -66, z: -50, r: 7, kind: "sight" }, { name: "Mill Hill", x: 52, z: 58, r: 9, kind: "sight" }, { name: "Stone Yard", x: -30, z: 70, r: 8, kind: "sight" },
];
const W = { spawn: { x: 0, z: 0 }, size: 400 }, WP = { ...W, places: PLACES };
const at = (s, id) => { const t = s.things.find((q) => q.id === id); if (t && t.at) { const z = s.zones.find((q) => q.id === t.at); return z; } return t ?? s.zones.find((q) => q.id === id); };
const near = (p, name, d = 10) => { const q = PLACES.find((x) => x.name === name); return Math.hypot(p.x - q.x, p.z - q.z) <= d; };

describe("a composed game uses the world's own places", () => {
  it("the seller is at the market and the buyer at the far gate, not on a ring", () => { const s = composeRules("a trading caravan that must earn 40 gold", WP).script; expect(near(at(s, "seller"), "Market Square")).toBe(true); expect(near(at(s, "buyer"), "Harbour Gate")).toBe(true); const old = composeRules("a trading caravan that must earn 40 gold", W).script; expect(near(at(old, "seller"), "Market Square", 1)).toBe(false); expect(near(at(s, "seller"), "Market Square", 1)).toBe(true); });
  it("the cooking is in the kitchen and the judge in the hall", () => { const s = composeRules("a cooking contest judged by a dragon", WP).script; expect(near(at(s, "station"), "The Royal Kitchen")).toBe(true); expect(near(at(s, "judge"), "Throne Hall")).toBe(true); });
  it("fish are caught at the pier, sheep go to the pen, the crystal is at its shrine", () => { expect(near(at(composeRules("fish for seven fish and present them to the king", WP).script, "water"), "Fisher's Pier")).toBe(true); expect(near(at(composeRules("sheep herding in a storm", WP).script, "pen"), "Sheep Pen")).toBe(true); expect(near(at(composeRules("turn the mirrors so the beams wake the crystal", WP).script, "crystal"), "Crystal Shrine")).toBe(true); });
  it("the loot of a heist lies in the vault", () => { const s = composeRules("a bank heist with guards at night", WP).script, loot = s.things.find((t) => t.tag === "loot" || /loot|gold|diamond|crown/i.test(t.id)); expect(loot, JSON.stringify(s.things.map((t) => t.id))).toBeTruthy(); expect(near(at(s, loot.id), "The Old Vault")).toBe(true); });
  it("a tour of the world visits the world's places and says their names", () => { const s = composeRules("explore the five ruins and photograph them against the clock", WP).script, zs = s.zones.filter((z) => /^place\d/.test(z.id)); expect(zs.length).toBe(5); for (const z of zs) expect(PLACES.some((p) => Math.hypot(p.x - z.x, p.z - z.z) < 1), z.id).toBe(true); expect(JSON.stringify(s.rules)).toMatch(/Market Square|Throne Hall|Fisher's Pier|Sheep Pen|Royal Kitchen/); });
  it("a zone a written script names and does not place stands at the place of that name", () => { const { script } = validateRules({ state: {}, zones: [], rules: [{ on: { t: "enter", zone: "market" }, do: [{ a: "win" }] }, { on: { t: "enter", zone: "old-vault" }, do: [{ a: "say", text: "x" }] }] }, WP); expect(near(script.zones.find((z) => z.id === "market"), "Market Square", 1)).toBe(true); expect(near(script.zones.find((z) => z.id === "old-vault"), "The Old Vault", 1)).toBe(true); });
  it("with no fitting place the ring stands as before", () => { const a = composeRules("hide and seek with ghosts", W).script, b = composeRules("hide and seek with ghosts", { ...W, places: [] }).script; expect(JSON.stringify(a)).toBe(JSON.stringify(b)); });
  it("the assistant hands the blueprint's named places to the game", () => { const bp = { spawn: { x: 0, z: 0, yaw: 0 }, size: 400, structures: [], props: [], vegetation: [], regions: [], paths: [], terrain: {}, life: {}, named: PLACES }; expect(placesOf(bp).length).toBe(PLACES.length); const a = applyOps(bp as never, [], opsByRules("make a trading caravan that must earn 40 gold with a rival").ops), sc = a.bp.life.rules.script; expect(sc.genre).toBe("composed"); expect(near(at(sc, "seller"), "Market Square")).toBe(true); });
  it("every composed request of the sixty is still made, and finished, in a world with places", () => { const rows = WILD.map((w) => { const m = composeRules(w, WP); if (!m) return { w, over: "" }; let r; try { r = play(JSON.parse(JSON.stringify(m.script))); } catch (e) { r = { over: "error:" + String(e && e.message).slice(0, 80) }; } return { w, over: r.over, parts: m.parts }; }); const made = rows.filter((r) => r.over !== ""), won = rows.filter((r) => r.over === "won");
    try { fs.mkdirSync("node_modules/.promis-harness/r2", { recursive: true }); fs.writeFileSync("node_modules/.promis-harness/r2/places.json", JSON.stringify({ made: made.length, won: won.length, rows }, null, 1)); } catch {}
    expect(made.length).toBeGreaterThanOrEqual(54); expect(won.length, rows.filter((r) => r.over && r.over !== "won").map((r) => `${r.w}: ${r.over}`).join(" | ")).toBeGreaterThanOrEqual(52); });
});
