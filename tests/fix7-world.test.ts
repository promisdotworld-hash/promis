// @ts-nocheck: the engine half runs the real bundle on the stand-in page (tests/harness/engine-env.mjs)
/* Fixer F7: two live worlds of the owner.
   "a kart race through a candy kingdom" (tests/fixtures/live-kart-world.json): the first game raced past "ice lanterns" (the word "frosting"
   matched frost), the places were "the keep" and "the gate", the houses were cottages, a chapel and a barn from the cache (made before the
   shape gate, one a picture card leaning 20 degrees), the first-minute gate took out the kit's own candy landmarks, and the review claimed
   "the candy as the land" and could never pass it.
   "a village on the back of a giant whale" (tests/fixtures/live-whale-script.json): a flat grass plateau with sheer cliffs in a white void,
   no sea, no head, tail or spout to see; the critic said so in a notice that never left the middle of the screen, and nothing was replanned. */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { flavourOf } from "@/lib/creation/play-flavour";
import { planGame } from "@/lib/creation/game-plan";
import { rolesFor } from "@/lib/visual/building-roles";
import { purposeFaults, withPurpose } from "@/lib/visual/purpose";
import { scriptByRules, againstWords } from "@/lib/visual/worldscript-plan";
import { claimsFromWords, matchClaims } from "@/lib/review/index";
import { questions, readCritique } from "@/lib/quality/critic";
import { principalOf, shapeRefusal } from "@/lib/assets/stand";
import { resolver } from "@/lib/creation/world-agent";
import { evalScript } from "@/lib/visual/worldscript";
import { planFor } from "./harness/see-world";
import { loadEngine } from "./harness/engine-env.mjs";

const kart = JSON.parse(readFileSync("tests/fixtures/live-kart-world.json", "utf8"));
const whale = JSON.parse(readFileSync("tests/fixtures/live-whale-script.json", "utf8"));
const quiet = () => { const w = console.warn, e = console.error; console.warn = () => {}; console.error = () => {}; return () => { console.warn = w; console.error = e; }; };

describe("fixer F7, the candy kingdom", () => {
  it("a candy place has its own first game: frosting is icing, never frost, and no ice lanterns", () => {
    const f = flavourOf(`${kart.prompt}. Great frosting keep gate, sugar-glass lollipop giant.`);
    expect(f.key).toBe("candy"); expect(`${f.light} ${f.goods} ${f.foe}`).not.toMatch(/\bice\b|snow|frozen/i);
    expect(flavourOf("a frozen lake town").key).toBe("ice");
  });
  it("its places and people have candy names, never the town gate of a cold place", () => {
    const p = planGame(kart.prompt); const all = JSON.stringify(p);
    expect(all).not.toMatch(/ice lantern|ice cave|frozen mill|jarl/i);
  });
  it("its houses are gingerbread, cake and sweet shops, never the inn, chapel and cottage of a northern village", () => {
    const roles = rolesFor(kart.prompt, kart.script.theme).map((r) => r.role);
    expect(roles).toContain("gingerbread house"); expect(roles).not.toContain("chapel"); expect(roles).not.toContain("cottage");
  });
  it("its castle places are named in candy: no keep, no gate", () => {
    const s = scriptByRules(kart.prompt, 786518), names = (s.zones ?? []).map((z) => z.name).join(" | ");
    expect(names).not.toMatch(/\bthe keep\b|\bthe gate\b/); expect(names).toMatch(/cake palace|candy cane gate|sweet market/);
  });
  it("the kit's own landmarks (kl-N) are the place's landmarks, never taken out as a prop worn by the wrong thing", () => {
    const bp = { structures: [], props: kart.kitLandmarks.map((p, i) => ({ ...p, x: i * 20, z: 10, yaw: 0, provenance: "expansion" })), terrain: {} };
    expect(purposeFaults(bp as never, null)).toEqual([]);
    expect(withPurpose(JSON.parse(JSON.stringify(bp)), null).props.length).toBe(3);
    /* a scripted landmark that took a kit prop by list order is still a fault (the canyon's spring gate as a rope ladder) */
    expect(purposeFaults({ structures: [], props: [{ id: "lm-2", kind: "landmark", family: "kit-rope-ladder", note: "rope ladder", x: 0, z: 0, yaw: 0 }], terrain: {} } as never, null).map((f) => f.why).join(" ")).toMatch(/wears the kit prop/);
  });
  it("what a place is made of is its look: \"the candy as the land\" is a style claim, never a land to replan in the shape of candy", async () => {
    const call = async () => ({ input: { claims: [{ kind: "subject", text: "the candy as the land", weight: 3, words: ["candy"], on: "candy" }, { kind: "subject", text: "the whale as the land", weight: 3, words: ["whale"], on: "whale" }] } });
    const cs = await claimsFromWords(kart.prompt, { call: call as never });
    expect(cs.find((c) => /candy/.test(c.text))?.kind).toBe("style");
    expect(cs.find((c) => /whale/.test(c.text))?.kind).toBe("subject");
  });
});

describe("fixer F7, a flat house leaning in its file", () => {
  /* a house drawn as a picture card 10 m wide, 8 m tall and a hand thick, leaning 20 degrees inside its own file: its box is deep, its body is not */
  const card = () => { const pts: number[][] = [], a = (20 * Math.PI) / 180; for (let i = 0; i <= 20; i++) for (let j = 0; j <= 16; j++) for (const d of [-0.1, 0.1]) { const x = -5 + i * 0.5, y = j * 0.5, z = d; pts.push([x, y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)]); } return pts; };
  const tower = () => { const pts: number[][] = []; for (let i = 0; i <= 8; i++) for (let j = 0; j <= 40; j++) for (let k = 0; k <= 8; k++) if (i === 0 || i === 8 || k === 0 || k === 8) pts.push([i * 0.5, j * 0.5, k * 0.5]); return pts; };
  it("its own axes say it is flat, and the gate refuses it; a tall tower is not flat", () => {
    const c = principalOf(card()), t = principalOf(tower());
    expect(c.flat).toBeLessThan(0.1); expect(t.flat).toBeGreaterThan(0.8);
    expect(shapeRefusal({ width: 10, height: 7.6, depth: 3, thin: 0.4, card: 0.5, sheet: 0.3, flat: c.flat }, "building", "kit-role-cottage")).toMatch(/no depth/);
    expect(shapeRefusal({ width: 4, height: 20, depth: 4, thin: 1, card: 0.5, sheet: 1, flat: t.flat }, "building", "tower")).toBeNull();
  });
  it("in the engine the leaning card stands as plain massing, and a house that leans in its file is stood upright", async () => { const done = quiet(); try {
      await loadEngine(); const T = globalThis.__pkTest;
      const g = new THREE.BufferGeometry().setFromPoints(card().map(([x, y, z]) => new THREE.Vector3(x, y, z))), idx: number[] = []; const n = card().length; for (let i = 0; i + 2 < n; i += 3) idx.push(i, i + 1, i + 2); g.setIndex(idx);
      const m = new THREE.Group(); m.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial()));
      expect(T.facade(m, "house", "kit-role-cottage")).toBeTruthy();
      /* a solid tall house 6 x 14 x 8 leaning 15 degrees: not a facade, stood upright */
      const box = new THREE.Mesh(new THREE.BoxGeometry(6, 14, 8, 4, 10, 4), new THREE.MeshBasicMaterial()); box.rotation.x = (15 * Math.PI) / 180; const h = new THREE.Group(); h.add(box);
      expect(T.facade(h, "house", "house")).toBeNull(); const sh = T.shapeOf(h); expect(sh.lean).toBeGreaterThan(10);
      expect(T.upright(h, sh)).toBe(true); expect(T.shapeOf(h).lean).toBeLessThan(2);
    } finally { done(); } });
});

describe("fixer F7, the whale", () => {
  it("the owner's live whale script is caught by the words check: no sea round a whale", () => {
    const why = againstWords(whale.script, whale.prompt); expect(why.join(" ")).toMatch(/whale has no sea/);
  });
  it("the back of a whale rises out of open sea as a long curved hill, with head, tail, fins and a blowhole named", () => {
    for (const seed of [1, 730811, 42]) { const s = scriptByRules(whale.prompt, seed); expect(s.name).toBe("back"); expect(s.void).toBeFalsy(); expect(s.sea).toBe(0);
      const names = (s.zones ?? []).map((z) => z.name); for (const n of ["the head", "the tail", "the fin", "the blowhole"]) expect(names).toContain(n);
      const spine = s.ops.find((o) => o.op === "ridge") as { h: number }; expect(spine.h).toBeGreaterThanOrEqual(12);
      expect(againstWords(s, whale.prompt)).toEqual([]);
      /* the sea is round it: the far corners are water, the middle of the back is high land */
      const ev = evalScript(s); expect(ev.wet(s.size / 2 - 10, s.size / 2 - 10)).toBe(true); expect(ev.height(0, 0)).toBeGreaterThan(8); }
    /* a whale in the sky still floats */
    expect(scriptByRules("a village on the back of a giant whale flying through the clouds", 3).void).toBe(true);
  });
  it("the review counts a land written as the whale as met, though a signature that is not a whale stands on it", () => {
    const claim = { id: "c1", kind: "subject", text: "the world is built on or in a whale", weight: 3, words: ["whale"], on: "whale" };
    const facts = { script: "back", land: "back", size: 420, time: "day", weather: "clear", names: [], npcs: 0, signature: { name: "The Crown Bell", height: 9, scale: 0.02, inVillage: true } };
    expect(matchClaims([claim as never], facts as never)[0].state).toBe("met");
  });
  it("the critic asks whether the land reads as the whale, and a no plans the land again on the first round", () => {
    const qs = questions({ structures: [], props: [], spawn: { x: 0, z: 0 } }, whale.prompt); const q = qs.find((x) => x.id === "subject");
    expect(q?.ask).toMatch(/whale/); expect(q?.ask).toMatch(/sea/); expect(q?.ask).toMatch(/spout|blowhole/);
    const c = readCritique({ answers: [{ q: "subject", verdict: "no", note: "a plain grass plateau, no whale" }], fixes: [] }, { structures: [], props: [] }, qs, 1, whale.prompt);
    expect(c.fixes.some((f) => f.kind === "replan")).toBe(true);
    const c2 = readCritique({ answers: [{ q: "subject", verdict: "no", note: "x" }], fixes: [] }, { structures: [], props: [] }, qs, 2, whale.prompt);
    expect(c2.fixes.some((f) => f.kind === "replan")).toBe(false);
  });
  it("people, foes and rides are never set on a cliff face", () => {
    const { bp } = planFor("a medieval walled town", 7); const s = scriptByRules("a desert canyon with a river", 104); bp.terrain.format = { kind: "plains", script: s };
    const ev = evalScript(s), R = resolver(bp, [], null), steep = (x: number, z: number) => Math.max(Math.abs(ev.height(x + 1, z) - ev.height(x - 1, z)), Math.abs(ev.height(x, z + 1) - ev.height(x, z - 1))) / 2 > 0.6;
    const pts = R.spots("edge", 8, 8, false, 3); expect(pts.length).toBeGreaterThan(0); expect(pts.filter(([x, z]) => steep(x, z))).toEqual([]);
  });
});
