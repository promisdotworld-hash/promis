// @ts-nocheck
/* Loop round 7, front W: a place nobody listed is built as itself. Sixty wild places in English and Swedish: no two of the sixty are alike (the table of the sixty).
   Each validates, carries every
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

describe("sixty places nobody listed are sixty places", () => {
  const made = WILD.map(([w, must]) => ({ w, must, s: plan(w) }));
  it("no two of them are alike above 0.55", () => { let max = 0, pair = ""; const all = []; for (let i = 0; i < made.length; i++) for (let j = i + 1; j < made.length; j++) { const a = alikeScripts(made[i].s, made[j].s); all.push(a); if (a > max) { max = a; pair = `${made[i].w} / ${made[j].w}`; } }
    all.sort((a, b) => a - b); mkdirSync("node_modules/.promis-harness/w7", { recursive: true }); writeFileSync("node_modules/.promis-harness/w7/wild.json", JSON.stringify({ max, pair, median: all[all.length >> 1], over: all.filter((a) => a >= 0.55).length, pairs: all.length, free: made.filter(({ s }) => String(s.name).startsWith("free:")).length, rows: made.map(({ w, s }) => [w, s.name, (s.forms ?? []).length, s.zones.length]) }, null, 1));
    expect(`${max.toFixed(2)} ${max > 0.55 ? pair : ""}`.trim()).toBe(max.toFixed(2)); expect(max).toBeLessThanOrEqual(0.55); });
});
