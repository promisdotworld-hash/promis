// @ts-nocheck: a measuring tool for the loop, reading blueprints loosely
/* The eyes of the loop for PLAY (front G, round 6): the first game of each of the 40 ideas of the eyes, as the director writes it from the
   words alone (rules only, no model call), and how alike those games are. Writes node_modules/.promis-harness/see/play.json;
   scripts/see-play.mjs makes docs/loop/play-similarity.md of it. What makes two first games the same game for a player: the same shape 0.25,
   the same verbs (what the rules wait for, what kinds of things stand there) 0.15, the same named things 0.15, the same foes (name and body)
   0.15, the same words in the goal 0.15, the same twist 0.10, the same ending line 0.05. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { IDEAS, planFor } from "./harness/see-world";
import { withFirstShape } from "@/lib/creation/director";

const STOP = new Set("the a an of to and in at on is it them they with for from by its your you all every first one two three four five 3 4 5 are back".split(" "));
const words = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter((w) => w && !STOP.has(w));
const jac = (a, b) => { const A = new Set(a), B = new Set(b); if (!A.size && !B.size) return 1; let i = 0; for (const x of A) if (B.has(x)) i++; return i / (A.size + B.size - i); };
export function rowOf(idea) { const { bp: bp0 } = planFor(idea), bp = withFirstShape(bp0, idea), s = bp.life && bp.life.rules && bp.life.rules.script; if (!s) return { words: idea, shape: "none", verbs: [], things: [], foes: [], goal: [], end: "", twist: "none", text: "" };
  const start = s.rules.find((r) => r.on.t === "start"), goal = (start && start.do.find((a) => a.a === "objective") || {}).text || "", tw = s.rules.find((r) => r.id && String(r.id).startsWith("tw-"));
  return { words: idea, shape: s.genre || "?", title: s.title, verbs: [...new Set([...s.rules.map((r) => "on:" + r.on.t), ...(s.things || []).map((t) => "thing:" + t.kind), ...s.rules.flatMap((r) => r.do.map((a) => a.a)).filter((a) => ["spawn", "carry", "patrol", "move", "timer", "place", "ask", "hurt", "teleport"].includes(a)).map((a) => "do:" + a)])],
    things: [...new Set([...(s.things || []).filter((t) => t.id !== "wayon").map((t) => String(t.name || t.tag || t.kind).toLowerCase()), ...(s.ui || []).map((u) => String(u.label || "").toLowerCase())])], foes: (s.templates || []).filter((t) => t.kind === "foe").map((t) => String(t.name || "").toLowerCase() + "/" + (t.form || "?")),
    goal: words(goal), text: goal, end: String(s.win || ""), twist: tw ? String(tw.id).split("-")[1] : "none" }; }
export const alike = (a, b) => 0.25 * (a.shape === b.shape ? 1 : 0) + 0.15 * jac(a.verbs, b.verbs) + 0.15 * jac(a.things, b.things) + 0.15 * jac(a.foes, b.foes) + 0.15 * jac(a.goal, b.goal) + 0.1 * (a.twist === b.twist ? 1 : 0) + 0.05 * (a.end === b.end ? 1 : 0);

describe("the first games of the forty ideas", () => {
  it("are measured against each other, and no two are the same game", () => { const rows = IDEAS.map(rowOf), n = rows.length, pairs = []; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) pairs.push([+alike(rows[i], rows[j]).toFixed(3), i, j]); pairs.sort((x, y) => y[0] - x[0]);
    const shapes = {}; for (const r of rows) shapes[r.shape] = (shapes[r.shape] || 0) + 1; const twists = {}; for (const r of rows) twists[r.twist] = (twists[r.twist] || 0) + 1;
    const sum = { n, max: pairs[0][0], median: pairs[pairs.length >> 1][0], over06: pairs.filter((p) => p[0] >= 0.6).length, pairs: pairs.length, shapes, twists, topShare: Math.max(...Object.values(shapes)) / n };
    fs.mkdirSync("node_modules/.promis-harness/see", { recursive: true }); fs.writeFileSync("node_modules/.promis-harness/see/play.json", JSON.stringify({ sum, rows, top: pairs.slice(0, 20).map(([s, i, j]) => [s, rows[i].words, rows[j].words]), nearest: rows.map((r, i) => { const m = pairs.filter((p) => p[1] === i || p[2] === i)[0]; return [r.words, rows[m[1] === i ? m[2] : m[1]].words, m[0]]; }) }, null, 1));
    console.log("PLAY", JSON.stringify(sum));
    expect(n).toBeGreaterThanOrEqual(40);
    if (process.env.PLAY_GATE !== "off") { expect(sum.max, `most alike: ${rows[pairs[0][1]].words} / ${rows[pairs[0][2]].words}`).toBeLessThan(0.6); expect(sum.topShare, "no shape is the first game of more than a fifth of the ideas").toBeLessThanOrEqual(0.2); expect(Object.keys(twists).filter((t) => t !== "none").length, "several twists are in use").toBeGreaterThanOrEqual(5); }
  }, 120000);
});
