import { describe, it, expect } from "vitest";
import { fallbackDna } from "@/lib/fallback";
import { runBuild } from "@/lib/pipeline";

/* The Gravkoll failure: a large game, a broad change, answers cut off by the token limit. A cut-off answer must never become the
 * game, and a file too long to rewrite in one answer must never be rewritten whole. */
const sysText = (x: unknown) => (Array.isArray(x) ? x.map((b: { text: string }) => b.text).join("\n") : String(x));
const sse = (text: string, cut = false) => new Response(new ReadableStream({ start(c) {
  const e = new TextEncoder(); const send = (o: object) => c.enqueue(e.encode(`data: ${JSON.stringify(o)}\n\n`));
  send({ type: "message_start", message: { usage: { input_tokens: 100 } } });
  for (let i = 0; i < text.length; i += 4000) send({ type: "content_block_delta", delta: { type: "text_delta", text: text.slice(i, i + 4000) } });
  send({ type: "message_delta", delta: { stop_reason: cut ? "max_tokens" : "end_turn" }, usage: { output_tokens: 50 } }); c.close();
} }));
const dna = { ...fallbackDna("Gravkoll"), technical: { ...fallbackDna("Gravkoll").technical, kind: "game" as const } };
const big = `const hero = { hp: 100, x: 0 };\n` + Array.from({ length: 2600 }, (_, i) => `function room${i}(p) { if (p.x > ${i}) { p.hp -= 1; } return p.hp; }`).join("\n") + `\nconsole.log(hero.hp);\n`;
const files = { "play.html": `<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width"><title>G</title></head><body><canvas id="game"></canvas><script src="assets/js/game.js"></script></body></html>`, "assets/js/game.js": big };

async function change(answers: ((user: string, max: number) => Response)[]) {
  process.env.ANTHROPIC_API_KEY = "test";
  const real = globalThis.fetch; const asks: { user: string; max: number }[] = [];
  globalThis.fetch = (async (_u: unknown, init: { body: string }) => {
    const body = JSON.parse(init.body);
    if (body.tools) return Response.json({ content: [{ type: "tool_use", input: { reply: "ok", summary: "Realistic graphics", files: ["assets/js/game.js"], fileInstructions: "More realistic graphics." } }], usage: { input_tokens: 10, output_tokens: 10 } });
    const path = /write one file of a browser project: ([\w\/.-]+?)\.\n/.exec(sysText(body.system))?.[1];
    if (path !== "assets/js/game.js") return sse("x");
    const user = typeof body.messages[0].content === "string" ? body.messages[0].content : sysText(body.messages[0].content);
    asks.push({ user, max: body.max_tokens }); return answers[Math.min(asks.length - 1, answers.length - 1)](user, body.max_tokens);
  }) as unknown as typeof fetch;
  try {
    const gen = runBuild({ prompt: "Gravkoll", instruction: "Make the graphics more realistic", dna, files: { ...files }, pricing: null, reserved: null, signal: new AbortController().signal });
    let step = await gen.next(); while (!step.done) step = await gen.next();
    return { out: step.value, asks, error: null as Error | null };
  } catch (e) { return { out: null, asks, error: e as Error }; }
  finally { globalThis.fetch = real; delete process.env.ANTHROPIC_API_KEY; }
}

describe("a broad change to a large game", () => {
  it("is asked as edits only, with a smaller cap, and never as a full rewrite", async () => {
    const r = await change([() => sse(big.slice(0, 40000), true)]);
    expect(r.asks.length).toBe(2);
    expect(r.asks.every((a) => a.user.includes("too long to write out again") && a.max <= 16000)).toBe(true);
    expect(r.asks[1].max).toBeLessThan(r.asks[0].max);
    expect(r.error?.message).toMatch(/too large to make .* in one step, so nothing was changed/);
  });
  it("keeps edits that apply and parse", async () => {
    const edit = "<<<<<<< SEARCH\nconst hero = { hp: 100, x: 0 };\n=======\nconst hero = { hp: 120, x: 0, shine: true };\n>>>>>>> REPLACE";
    const r = await change([() => sse(edit)]);
    expect(r.error).toBeNull(); expect(r.out!.files["assets/js/game.js"]).toContain("hp: 120"); expect(r.asks.length).toBe(1);
  });
  it("throws away edits that break the script, and retries smaller", async () => {
    const broken = "<<<<<<< SEARCH\nconst hero = { hp: 100, x: 0 };\n=======\nconst hero = { hp: 100, x: 0 ;\n>>>>>>> REPLACE";
    const fine = "<<<<<<< SEARCH\nconsole.log(hero.hp);\n=======\nconsole.log(hero.hp, 'ok');\n>>>>>>> REPLACE";
    const r = await change([() => sse(broken), () => sse(fine)]);
    expect(r.error).toBeNull(); expect(r.asks.length).toBe(2); expect(r.asks[1].user).toContain("fewer, shorter blocks");
    const g = r.out!.files["assets/js/game.js"]; expect(g).toContain("'ok'"); expect(g).toContain("const hero = { hp: 100, x: 0 };");
  });
  it("a small file cut off on its full rewrite keeps the file as it was", async () => {
    const small = "const a = 1;\nconsole.log(a);\n";
    process.env.ANTHROPIC_API_KEY = "test";
    const real = globalThis.fetch; let n = 0;
    globalThis.fetch = (async (_u: unknown, init: { body: string }) => {
      const body = JSON.parse(init.body);
      if (body.tools) return Response.json({ content: [{ type: "tool_use", input: { reply: "ok", summary: "x", files: ["assets/js/game.js"], fileInstructions: "x" } }], usage: { input_tokens: 1, output_tokens: 1 } });
      n++; return sse("const a = 2;\nfunction f() {\n  if (a) {", true);
    }) as unknown as typeof fetch;
    try {
      const gen = runBuild({ prompt: "G", instruction: "change", dna, files: { ...files, "assets/js/game.js": small }, pricing: null, reserved: null, signal: new AbortController().signal });
      let step = await gen.next(); while (!step.done) step = await gen.next();
      expect(n).toBe(2); expect(step.value.files["assets/js/game.js"]).toBe(small);
    } finally { globalThis.fetch = real; delete process.env.ANTHROPIC_API_KEY; }
  });
});

describe("a large change runs in phases", () => {
  const run = async (tool: object, phase?: { goal: string; index: number; total: number }) => {
    process.env.ANTHROPIC_API_KEY = "test"; const real = globalThis.fetch; let director = "";
    globalThis.fetch = (async (_u: unknown, init: { body: string }) => {
      const body = JSON.parse(init.body);
      if (body.tools) { director = sysText(body.system); return Response.json({ content: [{ type: "tool_use", input: tool }], usage: { input_tokens: 1, output_tokens: 1 } }); }
      return sse("<<<<<<< SEARCH\nconsole.log(hero.hp);\n=======\nconsole.log(hero.hp, 'lit');\n>>>>>>> REPLACE");
    }) as unknown as typeof fetch;
    try { const gen = runBuild({ prompt: "Gravkoll", instruction: "Make everything realistic", phase, dna, files: { ...files }, pricing: null, reserved: null, signal: new AbortController().signal }); let s = await gen.next(); while (!s.done) s = await gen.next(); return { out: s.value, director }; }
    finally { globalThis.fetch = real; delete process.env.ANTHROPIC_API_KEY; }
  };
  it("the director splits a broad request, does phase 1 and hands back the rest", async () => {
    const { out, director } = await run({ reply: "Phase 1 of 3: lighting.", summary: "Realistic lighting", files: ["assets/js/game.js"], fileInstructions: "Lighting only.", phases: ["Realistic materials on the ground and rocks", "Weather and fog", "", 7] });
    expect(director).toContain("SIZE THE STEP"); expect(out.phases).toEqual(["Realistic materials on the ground and rocks", "Weather and fog"]);
    expect(out.summary).toBe("Phase 1/3: Realistic lighting"); expect(out.files["assets/js/game.js"]).toContain("'lit'");
  });
  it("a later phase knows the plan, does only itself and starts no new plan", async () => {
    const { out, director } = await run({ reply: "ok", summary: "Weather and fog", files: ["assets/js/game.js"], fileInstructions: "Fog.", phases: ["more"] }, { goal: "Make everything realistic", index: 3, total: 3 });
    expect(director).toContain("PHASE 3 OF 3"); expect(director).toContain("Make everything realistic"); expect(out.phases).toBeUndefined(); expect(out.summary).toBe("Phase 3/3: Weather and fog");
  });
});
