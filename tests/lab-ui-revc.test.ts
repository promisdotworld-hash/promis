/* The Lab over an engine world, review C: messages go to the running world only, a chain of live changes never reloads it, the price
   on the yes is the price charged, what the creator says shows at once, and nothing stays on screen once it is no longer true. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { keepRunning, worldFrames, postWorld, markLive, isLive, unmarkLive, askPrice } from "@/components/lab/live-versions";

const frame = (title: string, got: unknown[]) => ({ getAttribute: (k: string) => (k === "title" ? title : null), contentWindow: { postMessage: (m: unknown) => got.push([title, m]) } });
const doc = (...f: ReturnType<typeof frame>[]) => ({ querySelectorAll: () => f }) as unknown as Document;
const src = (p: string) => fs.readFileSync(p, "utf8");

describe("messages reach the running world only", () => {
  it("a play-test or review copy beside it gets no world ops, camera or questions", () => { const got: unknown[] = [];
    const d = doc(frame("Play-test", got), frame("Live preview of play.html", got), frame("Runtime review", got));
    expect(worldFrames(d).map((f) => f.getAttribute("title"))).toEqual(["Live preview of play.html"]);
    postWorld({ type: "promis-world-ops", id: "x", ops: [] }, d); expect(got).toEqual([["Live preview of play.html", { type: "promis-world-ops", id: "x", ops: [] }]]); });
  it("with no live preview it still reaches a world frame, never the hidden test frames", () => { const got: unknown[] = [];
    postWorld({ type: "promis-camera" }, doc(frame("Play-test", got), frame("Your world", got))); expect(got.map((g) => (g as string[])[0])).toEqual(["Your world"]); });
  it("every sender in the Lab goes through it", () => { for (const p of ["src/components/lab/Creator.tsx", "src/components/lab/WorldFrame.tsx", "src/components/lab/Lab.tsx"]) expect(src(p)).not.toMatch(/querySelectorAll\("iframe"\)/); });
});

describe("a chain of live changes keeps the world running", () => {
  const sceneOnly = (a: Record<string, string>, b: Record<string, string>) => Object.keys({ ...a, ...b }).every((k) => k === "promis-scene.js" || a[k] === b[k]);
  it("a scene-only version on top of a live one is weighed against the live one, not the files the frame opened", () => {
    const v1 = { "game.js": "a", "promis-scene.js": "1" }, v2 = { "game.js": "b", "promis-scene.js": "1" } /* went in live */, v3 = { "game.js": "b", "promis-scene.js": "2" };
    expect(keepRunning(v1, v2, sceneOnly, true)).toBe(true);
    expect(keepRunning(v2, v3, sceneOnly, false)).toBe(true); /* the old rule compared v1 with v3 and reloaded the world */
    expect(keepRunning(v1, v3, sceneOnly, false)).toBe(false);
    expect(keepRunning(null, v1, sceneOnly, true)).toBe(false); });
  it("the Lab uses it, and a version the world could not take is unmarked", () => { expect(src("src/components/lab/Lab.tsx")).toMatch(/keepRunning\(lastFiles\.current, files0/); markLive("p", 4); expect(isLive("p", 4)).toBe(true); unmarkLive("p", 4); expect(isLive("p", 4)).toBe(false); });
});

describe("the price on the yes is the price of the plan", () => {
  it("the planned price (its models included) wins over the first quote", () => { expect(askPrice({ quote: { credits: 1 }, price: 7 })).toBe(7); expect(askPrice({ quote: { credits: 3 }, price: null })).toBe(3); expect(askPrice({ quote: { credits: 3 } })).toBe(3); });
  it("the chat's Approve and the notice both show it, and the chat shows what will be done", () => { const h = src("src/components/lab/WorldHud.tsx"), c = src("src/components/lab/Creator.tsx");
    expect(h).toMatch(/askPrice\(j\)/); expect(h).not.toMatch(/"Approve"\}\$\{j\.quote\.credits/); expect(h).toMatch(/j\.summary && <p/);
    expect(c).not.toMatch(/ready to start"\}\$\{waiting\.quote\.credits/); });
});

describe("the chat never swallows what was said", () => {
  it("the words show at once, and stay with a way to send again when they could not be sent", () => { const c = src("src/components/lab/Creator.tsx"), h = src("src/components/lab/WorldHud.tsx");
    expect(c).toMatch(/setPending\(\{ text, failed: false \}\)/); expect(c).toMatch(/if \(!sent && !extra\.revise\) setPending\(\{ text, failed: true \}\)/); expect(c).toMatch(/pending=\{pending\}/);
    expect(h).toMatch(/Not sent\. <button/); expect(h).toMatch(/onSend\(pending\.text\)/); });
});

describe("nothing stuck, nothing stale, nothing left running", () => {
  it("a long job is followed while it runs, not given up after 120 rounds, and can be picked up again", () => { const c = src("src/components/lab/Creator.tsx");
    expect(c).not.toMatch(/k < 120 &&/); expect(c).toMatch(/alive\.current && \(j\.state/); expect(c).toMatch(/if \(j\.state === "running"\) resumed\.current\.delete\(j\.id\)/); });
  it("the camera is not asked about while the tab is hidden", () => { expect(src("src/components/lab/Creator.tsx")).toMatch(/if \(!document\.hidden\) post\(\{ type: "promis-camera" \}\)/); });
  it("'not ready yet' goes the moment the character is ready", () => { expect(src("src/components/lab/WorldFrame.tsx")).toMatch(/if \(ready\.character\) setNotice\(null\)/); });
  it("no dashes in what the creator reads", () => { for (const p of ["src/components/lab/Creator.tsx", "src/components/lab/WorldHud.tsx", "src/components/lab/WorldFrame.tsx", "src/components/lab/live-versions.ts"]) expect(src(p)).not.toMatch(/[–—]/); });
});
