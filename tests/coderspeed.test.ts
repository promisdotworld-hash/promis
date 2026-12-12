/* CODERSPEED (2026-12-03): live on checkpoint 38 the coder failed four rounds in a row with "This operation was aborted". Measured on a kart cup
   GDD: the model's default thinking spent all 13000 output tokens and never called the tool (112 s, then our 110 s abort). Fixed: the coder
   streams with thinking off, a timeout gives one smaller job (never four long rounds), and a world never ends without a game: the design's own
   stand-in loop plays until the AI's code is written again. Mocks only, no model calls. */
import { describe, it, expect, vi, afterEach } from "vitest";
import { coderRound, coderUser, fallbackGame, SMALL_LINE, type CoderState } from "@/lib/creation/coder";
import { callToolStream } from "@/lib/anthropic";
import { dryRun } from "@/lib/creation/play-api";
import fs from "node:fs";

const brief = { words: "katter som rånar en bank i en neonstad", goal: "Spräck valvet och ta dig till flyktbilen med mest byte" }, facts = { size: 100, spawn: { x: 0, z: 0 }, places: [{ name: "Valvet", x: 20, z: 10 }, { name: "Bakgränden", x: -18, z: -12 }, { name: "Takterrassen", x: 5, z: 25 }], things: [] };
const GOOD = `G.hud.text("g","Mål","tc"); let n=0; G.every(()=>{ n++; G.hud.bar("p",n/100,"tl","x"); if(n>3000) G.win("ok"); }); G.after(200,()=>G.lose("slut"));`;
const run = async (write: (s: string, u: string) => Promise<{ title: string; design: string; controls: string[]; code: string }>) => { let s: CoderState | null = null; const users: string[] = []; for (let i = 0; i < 6 && !(s && s.done); i++) s = await coderRound(s, brief, facts, { sink: [], write: async (sy, u) => { users.push(u); return write(sy, u); } }); return { s: s!, users }; };
afterEach(() => vi.unstubAllGlobals());

describe("CODERSPEED: a timeout is retried once with a smaller job, never four long rounds", () => {
  it("after an abort the next writing is the smaller job, and two timeouts end the coder", async () => {
    const { s, users } = await run(async () => { throw new Error("This operation was aborted"); });
    expect(s.done).toBe(true); expect(s.round).toBe(2); expect(users.length).toBe(2);
    expect(users[0]).not.toContain("SMALLER JOB"); expect(users[1]).toContain("SMALLER JOB");
  });
  it("the smaller job that works is kept", async () => {
    let k = 0; const { s } = await run(async () => { if (k++ === 0) throw new Error("Model ran out of output tokens before producing structured output"); return { title: "Valvet", design: "d", controls: ["W"], code: GOOD }; });
    expect(s.ok).toBe(true); expect(s.round).toBe(2); expect(s.code).toBe(GOOD);
  });
  it("the small line is only in the user prompt when asked", () => { expect(coderUser(brief, facts)).not.toContain(SMALL_LINE.trim()); expect(coderUser(brief, facts, { small: true })).toContain(SMALL_LINE.trim()); });
});

describe("CODERSPEED: the coder streams with thinking off", () => {
  it("callToolStream asks for thinking off and reads the streamed tool answer", async () => {
    const bodies: any[] = []; const sse = (o: unknown) => `data: ${JSON.stringify(o)}\n\n`;
    const stream = [sse({ type: "message_start", message: { usage: { input_tokens: 9000 } } }), sse({ type: "content_block_start", index: 0, content_block: { type: "tool_use", name: "game_code" } }), sse({ type: "content_block_delta", index: 0, delta: { type: "input_json_delta", partial_json: '{"title":"T","design":"d",' } }), sse({ type: "content_block_delta", index: 0, delta: { type: "input_json_delta", partial_json: '"controls":["W"],"code":"G.win()"}' } }), sse({ type: "content_block_stop", index: 0 }), sse({ type: "message_delta", delta: { stop_reason: "tool_use" }, usage: { output_tokens: 40 } })].join("");
    vi.stubGlobal("fetch", async (_u: string, init: { body: string }) => { bodies.push(JSON.parse(init.body)); return new Response(stream, { status: 200 }); });
    process.env.ANTHROPIC_API_KEY ||= "test";
    const r = await callToolStream<{ code: string }>({ system: "s", user: "u", tool: { name: "game_code", description: "d", input_schema: { type: "object", properties: { code: { type: "string" } } } } });
    expect(r.input.code).toBe("G.win()"); expect(bodies[0].stream).toBe(true); expect(bodies[0].thinking).toEqual({ type: "between_tools" });
  });
  it("the coder's writer uses the streamed call, not the plain one", () => { const src = fs.readFileSync("src/lib/creation/coder.ts", "utf8"); expect(src).toMatch(/const writerOf[^\n]*callToolStream/); });
});

describe("CODERSPEED: never a world without a game", () => {
  it("the stand-in game from the design passes the dry run, in the player's language, with the design's places", async () => {
    const code = fallbackGame(brief, facts); const dr = await dryRun(code, { space: null });
    expect(dr.ok).toBe(true); expect(code).toContain("Valvet"); expect(code).toContain("Spräck valvet"); expect(code).toContain("reservspel");
  });
  it("it stays inside a space's bounds and uses its rooms", async () => {
    const space = { bounds: { x0: -10, x1: 10, z0: -10, z1: 10, floors: [0] }, rooms: [{ name: "Mintsalen", x0: -10, x1: 0, z0: -10, z1: 0, y: 0 }, { name: "Kassaluckan", x0: 0, x1: 10, z0: 0, z1: 10, y: 0 }] } as any;
    const code = fallbackGame({ words: "a frog factory game" }, { ...facts, space }); const dr = await dryRun(code, { space });
    expect(dr.ok).toBe(true); expect(code).toContain("Mintsalen"); expect(code).not.toContain("Valvet");
  });
  it("the director ships the stand-in when the coder did not come, and holds the job lock for a long round", () => {
    const src = fs.readFileSync("src/lib/creation/director.ts", "utf8");
    expect(src).toMatch(/fallbackGame\(brief, facts\)/); expect(src).toMatch(/JOB_LOCKS\.get\(j\.id\)/); expect(src).not.toMatch(/setTimeout\(\(\) => ac\.abort\(\), 110000\)/);
  });
  it("the long creation routes may run 800 s", () => {
    for (const f of ["src/app/api/creation/[id]/route.ts", "src/app/api/creation/[id]/jobs/[job]/route.ts", "src/app/api/creation/[id]/code-fix/route.ts"]) expect(fs.readFileSync(f, "utf8")).toMatch(/maxDuration = 800/);
  });
});
