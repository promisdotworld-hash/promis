// @ts-nocheck
/* Loop round 7, front W: a place nobody listed is built as itself. Sixty wild places in English and Swedish: each validates, carries every
   thing its sentence names by name, can be walked (on the ground and up onto its raised forms), and no two are alike. On the round 6 code
   (PROMIS_FREE=off) most of them were the nearest recipe with none of the named things in the land. */
import { describe, it, expect } from "vitest";
import { writeFileSync, mkdirSync } from "node:fs";
import { scriptByRules, recipeOf } from "@/lib/visual/worldscript-plan";
import { WorldScript, unwalked, walkableOf } from "@/lib/visual/worldscript";
import { missingParts, unwalked3d, reach3d, walks, fixForms, freeWanted, partsOf } from "@/lib/visual/worldscript-free";
import { alikeScripts } from "@/lib/visual/worldscript-traits";
import { WILD } from "./harness/wild-places";
import { seedOf } from "./harness/see-world";

const names = (s) => [...s.zones.map((q) => q.name), ...(s.marks ?? []).map((m) => m.name), ...(s.forms ?? []).map((f) => f.name ?? ""), s.name ?? ""].join(" | ").toLowerCase();
const has = (s, must) => must.every((m) => names(s).includes(m));
const plan = (w, off = false) => { const p = process.env.PROMIS_FREE; if (off) process.env.PROMIS_FREE = "off"; else delete process.env.PROMIS_FREE; try { return scriptByRules(w, seedOf(w)); } finally { if (p == null) delete process.env.PROMIS_FREE; else process.env.PROMIS_FREE = p; } };

describe("sixty places nobody listed", () => {
  const made = WILD.map(([w, must]) => ({ w, must, s: plan(w) }));
  it("the round 6 code built most of them as the nearest recipe without the things the words name", () => { const half = WILD.filter((_, i) => i % 2 === 0), before = half.filter(([w, must]) => !has(plan(w, true), must)).length; expect(before).toBeGreaterThan(24); });
  it("each is a valid script that carries what its sentence names", () => { const bad = made.filter(({ s, must }) => !WorldScript.safeParse(s).success || !has(s, must)).map((m) => m.w); expect(bad).toEqual([]); });
  it("the free ones name every content word of their sentence", () => { const bad = made.filter(({ s, w }) => String(s.name).startsWith("free:") && missingParts(s, w).length).map((m) => `${m.w}: ${missingParts(m.s, m.w)}`); expect(bad).toEqual([]); expect(made.filter(({ s }) => String(s.name).startsWith("free:")).length).toBeGreaterThanOrEqual(50); });
  it("every one starts on walkable ground, every named place is walked to, and every raised form is got onto", () => { const bad = [];
    for (const { w, s } of made) { if (!s.spawn || !walkableOf(s)(s.spawn.x, s.spawn.z)) bad.push(`${w}: start`); const u = unwalked(s), u3 = unwalked3d(s); if (u.length) bad.push(`${w}: ${u}`); if (u3.length) bad.push(`${w}: forms ${u3}`); }
    expect(bad).toEqual([]); expect(made.filter(({ s }) => (s.forms ?? []).some((f) => walks(f) && f.lift)).length).toBeGreaterThanOrEqual(30); });
});

describe("the walk in three dimensions", () => {
  it("a raised plate with no way up is unreached, the repair stands a lift at its edge on walked ground, and a plate joined to it at the same height is reached through it", () => {
    const s = WorldScript.parse({ size: 200, masses: [{ shape: "ellipse", x: 0, z: 0, rx: 60, rz: 60, y: 4 }], void: true, spawn: { x: 0, z: -20 }, forms: [{ id: "a", name: "the high deck", kind: "plate", x: 20, z: 0, w: 12, d: 12, y: 12 }, { id: "b", name: "the far deck", kind: "plate", x: 40, z: 0, w: 12, d: 12, y: 12 }, { id: "c", kind: "span", x: 25, z: 0, to: [35, 0], w: 3, y: 12 }, { id: "d", name: "the lost deck", kind: "plate", x: 0, z: 90, w: 8, d: 8, y: 12 }] });
    expect(unwalked3d(s).sort()).toEqual(["c", "the far deck", "the high deck", "the lost deck"]);
    const f = fixForms(s); expect(f.forms.find((q) => q.id === "a").lift ?? f.forms.find((q) => q.id === "b").lift).toBeTruthy(); const ok = reach3d(f); expect(ok.has("a") && ok.has("b") && ok.has("c")).toBe(true);
    /* the deck over the void has no ground to stand a lift on: it stays unreached and is said so */ expect(unwalked3d(f)).toEqual(["the lost deck"]); });
  it("a recipe still serves a sentence it knows, and a word of setting one thing inside another takes over", () => { expect(freeWanted("a medieval walled town", recipeOf("a medieval walled town"))).toBe(null); expect(freeWanted("a town with a clock tower", recipeOf("a town with a clock tower"))).toBe(null); expect(freeWanted("a city inside a clock", recipeOf("a city inside a clock"))?.[0]?.id).toBe("clock"); expect(partsOf("ett bibliotek vars hyllor är gator")).toEqual(["bibliotek", "hyllor", "gator"]); });
});

describe("a house the words name is walked into", () => {
  it("a workshop inside a pocket watch has a hall called the workshop with its role, a school inside a kaleidoscope a school", () => { for (const [w, n] of [["a workshop inside a pocket watch", "workshop"], ["a school inside a kaleidoscope", "school"], ["ett tempel på en omöjlig trappa", "tempel"]]) { const s = plan(w), h = (s.forms ?? []).find((f) => f.kind === "hall"); expect(h, w).toBeTruthy(); expect(h.name.toLowerCase()).toContain(n); expect(h.role).toBe(n); expect(unwalked(s)).toEqual([]); } });
});

describe("the reviewer reads a free place", () => {
  it("says so when a named thing is missing or a level cannot be reached, and passes the place that has them all", async () => { const { eyeVerdicts } = await import("@/lib/review/eyes"); const { planFor } = await import("./harness/see-world");
    const good = planFor("a city inside a clock").bp, line = (bp, w) => eyeVerdicts(w, bp).find((q) => /every thing your words name/.test(JSON.stringify(q)));
    const ok = line(good, "a city inside a clock"); expect(ok).toBeTruthy(); expect(JSON.stringify(ok)).toMatch(/all named things present/); expect(ok.state).toBe("met");
    const bad = JSON.parse(JSON.stringify(good)); bad.terrain.format.script.forms.push({ id: "lost", name: "the lost deck", kind: "plate", x: 0, z: 0, w: 6, d: 6, y: 90, mat: "stone" });
    const no = line(bad, "a city inside a clock with a submarine"); expect(JSON.stringify(no)).toMatch(/submarine/); expect(JSON.stringify(no)).toMatch(/the lost deck/); expect(no.state).toBe("missing"); });
});
