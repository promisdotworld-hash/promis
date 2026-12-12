import { it, expect } from "vitest";
import { validateFiles } from "@/lib/validate";
import { fallbackDna } from "@/lib/fallback";
import { ProjectDNA } from "@/lib/dna";
const page = (b: string) => `<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width"><title>x</title></head><body>${b}</body></html>`;
it("notes a Kit game that asks for its own models but never loads them, without calling it broken, and accepts models loaded through a helper", () => {
  const d = fallbackDna("Pirates"); const dna = ProjectDNA.parse({ ...d, technical: { ...d.technical, kind: "game", gameStyle: "free" } });
  const man = '/* PROMIS_3D {"style":{"world":"a stormy pirate sea at dusk"},"models":[{"id":"hero","kind":"character","subject":"a pirate deckhand with a red bandana"},{"id":"sloop","kind":"vehicle","subject":"a small chunky pirate sloop"}]} */\n';
  const base = { "index.html": page('<main><h1>X</h1><p>A pirate game on a stormy sea, with islands, forts and sea serpents to fight.</p><a href="play.html">Play</a></main>'), "play.html": page('<div id="game"></div><script type="module" src="assets/js/game.js"></script>'), "assets/js/promis-game.js": "export const kit = {};" };
  const bad = validateFiles({ ...base, "assets/js/game.js": man + 'import { kit } from "./promis-game.js";\nconst ship = new THREE.Mesh(new THREE.BoxGeometry(2, 1, 4));' }, dna);
  expect(bad.some((f) => f.severity === "warn" && /never loads any of them \(hero, sloop\)/.test(f.message))).toBe(true); expect(bad.some((f) => f.severity === "error" && /never loads/.test(f.message))).toBe(false);
  const good = validateFiles({ ...base, "assets/js/game.js": man + 'import { kit } from "./promis-game.js";\nconst hero = await kit.character({ model: "assets/3d/hero.glb" }); const ship = await kit.model("assets/3d/sloop.glb", { height: 4 });' }, dna);
  expect(good.some((f) => /never loads/.test(f.message))).toBe(false);
  const loop = validateFiles({ ...base, "assets/js/game.js": man + 'import { kit } from "./promis-game.js";\nconst M = {}; for (const id of ["hero", "sloop"]) M[id] = await kit.model(`assets/3d/${id}.glb`, { height: 2 });' }, dna);
  expect(loop.some((f) => /never loads/.test(f.message))).toBe(false);
  const helper = validateFiles({ ...base, "assets/js/game.js": man + 'import { kit } from "./promis-game.js";\nconst load = (id, h) => kit.model("assets/3d/" + id + ".glb", { height: h }); const a = await load("hero", 2); const b = await load("sloop", 4);' }, dna);
  expect(helper.some((f) => /never loads/.test(f.message))).toBe(false);
});
