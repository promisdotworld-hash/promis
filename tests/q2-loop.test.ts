// @ts-nocheck
/* Front Q2: the Lab's critic loop (src/components/lab/world-critic.ts, criticLoop). At most two rounds, the fixes sent to the world, the reveal
   inside the deadline whatever happens (no views, a critic that never answers, a skip), and a land planned again ends the look. Fails before
   (no loop). The hook's veil is checked in the source: it stands only while the critic looks and the Lab shows its notice. */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { criticLoop } from "@/components/lab/world-critic";
const shots = [{ name: "start", data: "x".repeat(200) }];
describe("front Q2: the critic loop before the reveal", () => {
  it("looks, fixes, looks once more when asked, and stops at two rounds", async () => {
    const posted = [], fixed = []; const r = await criticLoop({ views: async () => shots, post: async (_i, round) => { posted.push(round); return { fixes: [{ kind: "remove", target: "p" + round }], more: true, notice: round === 2 ? "still not right: x" : "" }; }, fix: async (f) => { fixed.push(...f); return f; } }, 8000);
    expect(posted).toEqual([1, 2]); expect(r.rounds).toBe(2); expect(r.fixed).toBe(2); expect(fixed.map((f) => f.target)).toEqual(["p1", "p2"]); expect(r.notice).toMatch(/still not right/);
  });
  it("one round when the critic is content; a skip reveals at once; no views reveal at once", async () => {
    expect((await criticLoop({ views: async () => shots, post: async () => ({ fixes: [], more: false }), fix: async (f) => f }, 8000)).rounds).toBe(1);
    expect((await criticLoop({ views: async () => shots, post: async () => ({ fixes: [], more: false, skip: "off" }), fix: async (f) => f }, 8000)).why).toBe("off");
    const t0 = Date.now(), r = await criticLoop({ views: async () => [], post: async () => { throw new Error("never asked"); }, fix: async (f) => f }, 8000); expect(r.why).toBe("no views"); expect(Date.now() - t0).toBeLessThan(500);
  });
  it("a critic that never answers is let go inside the deadline and the world is shown", async () => {
    const t0 = Date.now(), r = await criticLoop({ views: async () => shots, post: (_i, _r, signal) => new Promise((_, rej) => signal.addEventListener("abort", () => rej(new Error("aborted")))), fix: async (f) => f }, 2500);
    expect(r.rounds).toBe(0); expect(["time", "no answer"]).toContain(r.why); expect(Date.now() - t0).toBeLessThan(2700);
  });
  it("a land planned again ends the look and hands the version to the Lab", async () => {
    const r = await criticLoop({ views: async () => shots, post: async () => ({ fixes: [], more: true, version: 2, notice: "" }), fix: async (f) => f }, 8000); expect(r.version).toBe(2); expect(r.rounds).toBe(1);
  });
  it("the Lab holds a new world behind a short veil while the critic looks, and says what is left in one notice", () => {
    const c = readFileSync("src/components/lab/Creator.tsx", "utf8"); expect(c).toMatch(/useWorldCritic\(projectId, criticJob, onChanged\)/); expect(c).toMatch(/critic\.settling && !frameErr && <div[^>]*data-critic-veil/); expect(c).toMatch(/critic\.notice && <Notice/);
    expect(readFileSync("src/components/lab/world-critic.ts", "utf8")).toMatch(/CRITIC_WAIT_MS \+ 6000/);
  });
});
