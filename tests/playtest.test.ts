import { describe, expect, it } from "vitest";
import { cleanReport, playtestProblems, playtestScript, playtestText } from "@/lib/playtest";

const good = { engine: "template", started: true, loadMs: 2000, fps: 58, errors: [], models: { wanted: 25, failed: 0 }, sim: 90, explored: 78, landmarks: { total: 7, reached: 3 }, falls: 0, stuck: 1, sink: 0.08, enemies: { total: 50, bosses: 3, seen: 22, firstAt: 4 }, hpLost: 300, deaths: 0, quests: 11, npcs: 6 };

describe("play-test", () => {
  it("keeps only known fields and sane numbers", () => {
    const r = cleanReport({ ...good, fps: 99999, errors: ["x".repeat(400), 3], evil: "<script>", landmarks: { total: -5, reached: "2" } })!;
    expect(r.fps).toBe(500); expect(r.errors[0].length).toBe(160); expect(r.errors[1]).toBe("3");
    expect(r.landmarks).toEqual({ total: 0, reached: 2 }); expect("evil" in r).toBe(false); expect(r.engine).toBe("template");
    expect(cleanReport(null)).toBeNull(); expect(cleanReport("x")).toBeNull();
  });
  it("finds nothing wrong in a game that plays well", () => {
    expect(playtestProblems(cleanReport(good)!)).toEqual([]);
    expect(playtestText(cleanReport(good)!)).toContain("No problems found");
  });
  it("names what broke, errors first", () => {
    const r = cleanReport({ ...good, started: false, falls: 3, sink: 1.2, stuck: 5, fps: 12, models: { wanted: 10, failed: 2 }, errors: ["boom"] })!;
    const p = playtestProblems(r);
    expect(p[0]).toEqual({ severity: "error", text: "the game did not start when Play was pressed" });
    expect(p.map((x) => x.text).join(" ")).toMatch(/fell out of the world.*sank 1.2 m/);
    expect(p.filter((x) => x.severity === "warning").map((x) => x.text).join(" ")).toMatch(/stuck 5 times.*12 frames/);
  });
  it("turns what the engine dropped from the config into errors to fix", () => {
    const p = playtestProblems(cleanReport({ ...good, warnings: ['Dungeon "d" names unknown boss "x"'] })!);
    expect(p[0].severity).toBe("error"); expect(p[0].text).toMatch(/unknown boss "x"/);
  });
  it("says when there is no play-test", () => { expect(playtestText(null)).toBe("No play-test of this version yet."); });
  it("answers only with its own nonce", () => {
    const s = playtestScript("abc123");
    expect(s.startsWith("<script>")).toBe(true); expect(s).toContain('("abc123")'); expect(s).toContain("promisPlaytest: N");
    expect(s).not.toContain("${"); // nothing left of a template that was meant to be filled in
  });
});

import { cleanReport as clean2, playtestProblems as probs2 } from "@/lib/playtest";
describe("places the bot cannot reach", () => {
  const base = { engine: "template", started: true, sim: 90, explored: 40, landmarks: { total: 7, reached: 2, cut: 3, cutNames: ["Final Portal", "Warden's Pit", "x".repeat(90)] }, enemies: { total: 10, seen: 2, firstAt: 9 }, errors: [] };
  it("names cut-off places as a world problem and does not blame the walk for them", () => {
    const r = clean2(base)!; expect(r.landmarks.cut).toBe(3); expect(r.landmarks.cutNames![2].length).toBe(40);
    const t = probs2(r).map((p) => p.text).join(" | "); expect(t).toMatch(/3 of 7 places cannot be reached from the start/); expect(t).toMatch(/Final Portal/);
  });
  it("the walk script carries a walk map with gates, and gate travel is no fall", async () => {
    const { playtestScript } = await import("@/lib/playtest"); const s = playtestScript("n");
    expect(s).toContain("function field(l)"); expect(s).toContain("stepping through a gate is travel"); expect(() => new Function(s.replace(/^<script>|<\/script>$/g, ""))).not.toThrow();
  });
});

import { validateFiles as vf2 } from "@/lib/validate";
describe("a canvas stretched over the game", () => {
  it("the play-test names it as an error, so the automatic fix repairs it", () => {
    const r = clean2({ engine: "other", started: true, errors: [], covers: [{ what: "canvas#sk-mini", pct: 97, drawn: "130x130" }] })!;
    expect(probs2(r).filter((p) => p.severity === "error").map((p) => p.text).join(" ")).toMatch(/canvas#sk-mini \(drawn 130x130\) is stretched over 97% of the screen/);
  });
  it("the static checks catch a rule that sizes every canvas when the game makes canvases of its own", () => {
    const play = `<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width"><title>G</title><link rel="stylesheet" href="assets/css/game.css"></head><body><div id="game"></div><script type="module" src="assets/js/game.js"></script></body></html>`;
    const files = { "index.html": play.replace("assets/js/game.js", "x.js").padEnd(260, " "), "play.html": play, "assets/css/game.css": "#game canvas { display:block; width:100%; height:100%; }", "assets/js/game.js": `import { kit } from "./promis-game.js";\nconst m = document.createElement("canvas");`, "assets/js/promis-game.js": "export const kit = {};" };
    expect(vf2(files, null).some((f) => /sizes every canvas/.test(f.message))).toBe(true);
    expect(vf2({ ...files, "assets/css/game.css": "#game > canvas:first-child { width:100%; height:100% } .mini { width:130px }" }, null).some((f) => /sizes every canvas/.test(f.message))).toBe(false);
  });
});

describe("feet", () => {
  it("frozen legs are an error, a clean stride is not", async () => {
    const { cleanReport, playtestProblems: playtestFindings } = await import("@/lib/playtest");
    const bad = cleanReport({ ...good, feet: { moving: 40, frozen: 62, slide: 0.2 } })!, ok = cleanReport({ ...good, feet: { moving: 40, frozen: 0, slide: 0.3 } })!;
    expect(playtestFindings(bad).some((f) => f.severity === "error" && /legs did not move/.test(f.text))).toBe(true); expect(playtestFindings(ok).some((f) => /legs|feet/.test(f.text))).toBe(false);
  });
});
