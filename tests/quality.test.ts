import { describe, it, expect } from "vitest";
import type { Page } from "puppeteer-core";
import { assess, classify, merge, nextStep, outcome, prioritize, LIMITS, type QualityReport } from "@/lib/quality";
import { inspectProject } from "@/lib/inspect";
import type { Finding } from "@/lib/events";

const err = (message: string, file = "index.html"): Finding => ({ severity: "error", criterion: "Structure", message, file });
const JS = "index.html: JavaScript error while the page ran: x is not defined", SIDE = "index.html: the page scrolls sideways at 390px width", HID = 'index.html: text that never becomes visible, even when scrolled into view: "Hello"';

describe("quality engine: reading what the checks saw", () => {
  it("classifies problems by how much they hurt, and gives the same problem the same id", () => {
    expect(classify(JS)).toMatchObject({ severity: "blocker", about: "runs", where: "index.html", source: "browser" });
    expect(classify(SIDE)).toMatchObject({ severity: "major", about: "looks" });
    expect(classify("pool.html: links to about.html, which does not exist")).toMatchObject({ severity: "major", about: "usable", where: "pool.html" });
    expect(classify("play.html: the player cannot walk away from the start in any direction: something blocks the start point")).toMatchObject({ severity: "blocker", about: "usable", source: "game" });
    expect(classify("index.html (design): The hero is empty. Fill it.")).toMatchObject({ severity: "major", about: "looks", source: "design" });
    expect(classify("index.html: the page scrolls sideways at 1280px width").id).toBe(classify(SIDE).id); // the number may change, the problem is the same
    expect(prioritize([classify(SIDE), classify(JS), classify(SIDE)]).map((d) => d.severity)).toEqual(["blocker", "major"]);
  });
  it("keeps the four questions apart, and never passes what nobody tested", () => {
    const untested = assess({ version: 1, findings: [], problems: [], inspected: false });
    expect(Object.values(untested.criteria).map((c) => c.verdict)).toEqual(["unknown", "unknown", "unknown", "unknown"]); // files that merely exist prove nothing
    const clean = assess({ version: 1, findings: [], problems: [], inspected: true, pagesChecked: 3 });
    expect(Object.values(clean.criteria).map((c) => c.verdict)).toEqual(["pass", "pass", "pass", "pass"]);
    const overflow = assess({ version: 1, findings: [], problems: [SIDE], inspected: true, pagesChecked: 1 });
    expect(overflow.criteria.runs.verdict).toBe("pass"); expect(overflow.criteria.looks.verdict).toBe("fail"); expect(overflow.criteria.usable.verdict).toBe("pass"); expect(overflow.criteria.shippable.verdict).toBe("fail");
    expect(overflow.criteria.looks.evidence[0]).toContain("scrolls sideways"); // a verdict always carries what it rests on
    const broken = assess({ version: 1, findings: [err("script.js does not parse")], problems: [], inspected: true, pagesChecked: 1 });
    expect(broken.criteria.runs.verdict).toBe("fail"); expect(broken.measured.staticErrors).toBe(1);
  });
  it("keeps a judge's opinion apart from what was measured", () => {
    const low = assess({ version: 1, findings: [], problems: [], inspected: true, pagesChecked: 1, judged: { overall: 4.5, scores: { layout: 4 } } });
    expect(low.criteria.runs.verdict).toBe("pass"); expect(low.criteria.looks.verdict).toBe("fail"); expect(low.criteria.looks.evidence[0]).toContain("opinion");
    const none = assess({ version: 1, findings: [], problems: [], inspected: true, pagesChecked: 1 });
    expect(none.judged).toBeNull(); expect(none.criteria.looks.evidence.join(" ")).toContain("No design judge");
  });
  it("adds a later look to a report without losing the first", () => {
    const first = assess({ version: 2, round: 1, findings: [], problems: [SIDE], inspected: true, pagesChecked: 2, judged: { overall: 7, scores: {} } });
    const both = merge(first, [], ["JavaScript error while the page ran: boom"]);
    expect(both.defects.map((d) => d.severity)).toEqual(["blocker", "major"]); expect(both.round).toBe(1); expect(both.judged?.overall).toBe(7);
  });
});

describe("quality engine: the refinement loop always ends", () => {
  const rep = (round: number, problems: string[]): QualityReport => assess({ version: round + 1, round, findings: [], problems, inspected: true, pagesChecked: 1 });
  it("refines the serious defects first, then stops when they are gone", () => {
    const s0 = nextStep([rep(0, [SIDE, JS, "play.html: the game config has mistakes the engine had to ignore: x"])]);
    expect(s0.action).toBe("refine"); if (s0.action !== "refine") return;
    expect(s0.round).toBe(1); expect(s0.defects.map((d) => d.severity)).toEqual(["blocker", "major"]); expect(s0.instruction).toContain("x is not defined"); expect(s0.instruction.indexOf("x is not defined")).toBeLessThan(s0.instruction.indexOf("sideways"));
    const s1 = nextStep([rep(0, [SIDE, JS]), rep(1, ["play.html: the game config has mistakes the engine had to ignore: x"])]);
    expect(s1).toMatchObject({ action: "stop", reason: "clean" }); expect(outcome(s1)).toBe("Nothing serious is left.");
  });
  it("stops when the rounds are used up, and says what is left", () => {
    const s = nextStep([rep(0, [JS, SIDE]), rep(1, [JS, HID]), rep(2, [HID])]);
    expect(s).toMatchObject({ action: "stop", reason: "rounds" }); expect(LIMITS.maxRounds).toBe(2);
    expect(outcome(s)).toContain("1 problem remains"); expect(outcome(s)).toContain("keep refining");
    expect(nextStep([rep(0, [JS])], { limits: { maxRounds: 0 } })).toMatchObject({ action: "stop", reason: "rounds" }); // the limit is a setting
  });
  it("stops when a refinement fixed nothing, instead of paying for the same failure again", () => {
    expect(nextStep([rep(0, [JS, SIDE]), rep(1, [JS, SIDE])])).toMatchObject({ action: "stop", reason: "no progress" });
    expect(nextStep([rep(0, [JS, SIDE]), rep(1, [SIDE])]).action).toBe("refine"); // one of two fixed is progress
  });
  it("stops on budget and without a model", () => {
    expect(nextStep([rep(0, [JS])], { spentUsd: 5 })).toMatchObject({ action: "stop", reason: "budget" });
    expect(nextStep([rep(0, [JS])], { model: false })).toMatchObject({ action: "stop", reason: "no model" });
    expect(nextStep([])).toMatchObject({ action: "stop", reason: "clean" });
  });
});

// The whole workflow against a real browser: PROMIS_CHROME_PATH=/path/to/chrome npx vitest run tests/quality.test.ts
const chrome = !!process.env.PROMIS_CHROME_PATH;
const offline = async (p: Page) => { await p.setRequestInterception(true); p.on("request", (q) => (/^https?:/.test(q.url()) ? q.respond({ status: 404, body: "" }) : q.continue())); };
const page = (body: string) => `<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width, initial-scale=1"><title>T</title><style>body{margin:0;font:16px sans-serif}</style></head><body>${body}</body></html>`;
describe.skipIf(!chrome)("quality engine: build, run, observe, evaluate, refine, test again (real browser)", () => {
  it("finds the defects of a broken page with pictures as evidence, asks for a fix, and passes the repaired page", async () => {
    const broken = { "index.html": page(`<main><h1>Vault</h1><p>Stake and earn.</p><a href="pricing.html">Pricing</a><div style="width:2400px;height:8px"></div></main><script>undefinedFunction()</script>`) };
    const seen = await inspectProject(broken, null, { shots: true, prepare: offline });
    expect(seen.shots.length).toBeGreaterThan(0); expect(seen.shots[0].data.length).toBeGreaterThan(1000); // screenshots were taken
    const r0 = assess({ version: 1, round: 0, findings: [], problems: seen.problems, inspected: true, pagesChecked: seen.pages.length });
    expect(r0.criteria.runs.verdict).toBe("fail"); expect(r0.criteria.looks.verdict).toBe("fail"); expect(r0.criteria.usable.verdict).toBe("fail"); expect(r0.criteria.shippable.verdict).toBe("fail");
    expect(r0.defects[0].severity).toBe("blocker"); expect(r0.defects.map((d) => d.about).sort()).toEqual(["looks", "runs", "usable"]);
    const step = nextStep([r0]); expect(step.action).toBe("refine"); if (step.action !== "refine") return;
    expect(step.instruction).toMatch(/undefinedFunction/); expect(step.instruction).toMatch(/sideways/); expect(step.instruction).toMatch(/pricing\.html/);
    // What a refinement would hand back: the same page with the three defects repaired.
    const fixed = { "index.html": page(`<main><h1>Vault</h1><p>Stake and earn.</p><a href="pricing.html">Pricing</a></main>`), "pricing.html": page(`<main><h1>Pricing</h1><a href="index.html">Home</a></main>`) };
    const again = await inspectProject(fixed, null, { prepare: offline });
    const r1 = assess({ version: 2, round: 1, findings: [], problems: again.problems, inspected: true, pagesChecked: again.pages.length });
    expect(again.problems).toEqual([]); expect(Object.values(r1.criteria).map((c) => c.verdict)).toEqual(["pass", "pass", "pass", "pass"]);
    expect(nextStep([r0, r1])).toMatchObject({ action: "stop", reason: "clean" });
  }, 120_000);
});
