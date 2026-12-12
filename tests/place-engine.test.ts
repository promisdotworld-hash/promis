// @ts-nocheck: the page is a stand-in (tests/harness/engine-env.mjs); the engine is the real bundle
/* In the real engine bundle, each kind of place is dressed with its own forms, without a warning, and what was added is counted. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { scriptByRules } from "@/lib/visual/worldscript-plan";
import { planWithScript } from "@/lib/visual/world";
import { lockFrom } from "@/lib/visual/style-lock";
import { VisualAnalysis } from "@/lib/visual/schema";
import { loadEngine, advance, now, FakeRenderer } from "./harness/engine-env.mjs";

const ana = () => VisualAnalysis.parse(JSON.parse(fs.readFileSync("tests/fixtures/visual-anime.json", "utf8")));
const plan = (words, seed = 5) => { const s = scriptByRules(words, seed), a = ana(), lock = lockFrom(a, { prompt: words }); return planWithScript(a, lock, { prompt: words, tier: "standard", gameplay: true, seed }, s); };
const tick = async (n) => { const R = FakeRenderer.last; for (let i = 0; i < n; i++) { advance(50); R.loopFn(now()); if (i % 20 === 19) await new Promise((r) => setTimeout(r, 0)); } };
const forget = () => { for (const k in globalThis.__pkListeners) globalThis.__pkListeners[k].length = 0; };
const WANT = { "a neon city in the rain": ["streets"], "a medieval walled town": ["streets", "walls"], "a pirate harbour": ["streets", "harbour"], "an underwater dome city": ["streets", "dome"], "a haunted swamp": ["boardwalks"], "a volcano island with lava": ["lava", "harbour"], "a mountain monastery": ["terraces"], "a cyber slum under a highway": ["streets", "decks"], "a crystal cave": ["roof"] };

describe("the engine dresses each place with its own forms", () => {
  it("nine places, each with what it is known by, no warning from the dress, and the cost written out", async () => { const E = await loadEngine(), warns = [], w0 = console.warn, e0 = console.error; console.warn = (...a) => warns.push(a.map(String).join(" ")); console.error = () => {};
    const rows = []; try { for (const words of Object.keys(WANT)) { const bp = plan(words), w = await E.kit.blueprintWorld(bp, {}); await tick(10); const d = (globalThis.window && globalThis.window.__bp && globalThis.window.__bp.dress) || w.dress; expect(d, words).toBeTruthy();
        for (const k of WANT[words]) expect(d[k], words + ": " + k).toBeTruthy(); let draws = 0, tris = 0; for (const k of ["streets", "lava", "walls", "harbour", "dome", "boardwalks", "terraces", "decks", "roof", "plazas", "puddles"]) if (d[k]) d[k].traverse((q) => { if (q.isMesh) { draws++; const g = q.geometry, n = g.index ? g.index.count : g.attributes.position.count; tris += (n / 3) * (q.isInstancedMesh ? q.count : 1); } });
        expect(draws, words + " draws").toBeLessThanOrEqual(14); expect(tris, words + " triangles").toBeLessThan(160000); rows.push({ words, has: Object.keys(d).filter((k) => d[k] && k !== "tick"), draws, tris: Math.round(tris) }); forget(); } } finally { console.warn = w0; console.error = e0; }
    expect(warns.filter((m) => /streets|lava|walls|harbour|dome|boardwalks|terraces|decks|roof|plazas/.test(m) && /promis-game/.test(m))).toEqual([]);
    fs.mkdirSync("node_modules/.promis-harness", { recursive: true }); fs.writeFileSync("node_modules/.promis-harness/place-dress.json", JSON.stringify(rows, null, 1)); }, 170000);
  it("land reshaped live: the streets are laid again on the new ground; and every other copy of a building stands mirrored, never recoloured", async () => { const E = await loadEngine(), w0 = console.warn, e0 = console.error; console.warn = () => {}; console.error = () => {};
    try { const bp = plan("a medieval walled town"), clones = bp.structures.filter((q) => /-n\d+$/.test(q.id)); expect(clones.some((q) => q.mirror)).toBe(true); expect(clones.some((q) => !q.mirror)).toBe(true); let pairs = 0; for (const q of clones) { const src = bp.structures.find((o) => o.id === q.id.replace(/-n\d+$/, "")); if (!src) continue; /* W10b: a copy may outlive the house it was copied from (a house with no lot of its own is left out) */ pairs++; expect(q.colors).toEqual(src.colors); } expect(pairs).toBeGreaterThan(4);
      const w = await E.kit.blueprintWorld(bp, {}); await tick(10); const api = globalThis.window.__bp, st = api.dress.streets, p = bp.paths.find((q) => /^p-st/.test(q.id)).points[0], top = (m) => { const a = m.children[0].geometry.attributes.position; let y = -1e9; for (let i = 0; i < a.count; i++) if (Math.hypot(a.getX(i) - p[0], a.getZ(i) - p[1]) < 6) y = Math.max(y, a.getY(i)); return y; }, y0 = top(st);
      const r = await api.applyOps([{ op: "land", kind: "hill", x: p[0], z: p[1], r: 14, h: 5 }]); expect(JSON.stringify(r)).not.toMatch(/cannot|no land/); expect(api.dress.streets).not.toBe(st); expect(st.parent).toBeNull(); expect(top(api.dress.streets)).toBeGreaterThan(y0 + 2); let mirrored = 0; w.scene.traverse((q) => { if (q.userData && q.userData.mirrored) mirrored++; }); expect(mirrored).toBeGreaterThan(3); forget(); } finally { console.warn = w0; console.error = e0; } }, 120000);
});
