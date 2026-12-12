// @ts-nocheck
/* 12 Dec 2026: CORE_MODEL=gpt-6-astra sends the pipeline's model calls to OpenAI's Responses API. Same functions, same answers, metered.
   Fails on the code before it: every call went to the other provider whatever CORE_MODEL said. */
import { describe, it, expect, afterEach } from "vitest";

const real = globalThis.fetch;
afterEach(() => { globalThis.fetch = real; delete process.env.CORE_MODEL; delete process.env.OPENAI_API_KEY; });
const reply = (output, usage = { input_tokens: 120, output_tokens: 40 }) => new Response(JSON.stringify({ status: "completed", output, usage }), { status: 200, headers: { "content-type": "application/json" } });

describe("the OpenAI path", () => {
  it("a tool call goes to the Responses API as a forced function and comes back parsed and metered", async () => {
    process.env.CORE_MODEL = "gpt-6-astra"; process.env.OPENAI_API_KEY = "test-key"; const seen = [];
    globalThis.fetch = async (url, init) => { seen.push({ url, body: JSON.parse(init.body), auth: init.headers.authorization }); return reply([{ type: "reasoning" }, { type: "function_call", name: "brief", arguments: JSON.stringify({ kit: "kart", things: ["a whale"] }) }]); };
    const { callTool, hasModel } = await import("@/lib/anthropic"); expect(hasModel()).toBe(true);
    const sink = [], r = await callTool({ system: "s", user: "a kart race", tool: { name: "brief", description: "d", input_schema: { type: "object", properties: { kit: { type: "string" }, things: { type: "array", items: { type: "string" } } } } }, meter: { label: "Understand", sink } });
    expect(r.input).toEqual({ kit: "kart", things: ["a whale"] }); expect(seen[0].url).toBe("https://api.openai.com/v1/responses"); expect(seen[0].auth).toBe("Bearer test-key");
    expect(seen[0].body.model).toBe("gpt-6-astra"); expect(seen[0].body.tool_choice).toEqual({ type: "function", name: "brief" }); expect(seen[0].body.tools[0]).toMatchObject({ type: "function", name: "brief" });
    expect(sink[0]).toMatchObject({ label: "Understand", model: "gpt-6-astra", inputTokens: 120, outputTokens: 40, ok: true });
  });
  it("search is OpenAI's own web search, and sources come from its citations; text comes back whole", async () => {
    process.env.CORE_MODEL = "gpt-6-astra"; process.env.OPENAI_API_KEY = "k"; let body;
    globalThis.fetch = async (url, init) => { body = JSON.parse(init.body); return reply(body.tools ? [{ type: "web_search_call" }, { type: "message", content: [{ type: "output_text", text: "x", annotations: [{ type: "url_citation", url: "https://example.com/a" }] }] }, { type: "function_call", name: "brief", arguments: "{\"kit\":\"stealth\"}" }] : [{ type: "message", content: [{ type: "output_text", text: "<html>game</html>" }] }]); };
    const { callToolSearch, streamText } = await import("@/lib/anthropic");
    const r = await callToolSearch({ system: "s", user: "u", tool: { name: "brief", description: "d", input_schema: { type: "object", properties: { kit: { type: "string" } } } }, search: { maxUses: 2 } });
    expect(r.input.kit).toBe("stealth"); expect(r.searches).toBe(1); expect(r.sources).toEqual(["https://example.com/a"]); expect(body.tools.some((t) => t.type === "web_search")).toBe(true);
    let last = ""; const t = await streamText({ system: "s", user: "u", onDelta: (x) => { last = x; } }); expect(t.text).toBe("<html>game</html>"); expect(last).toBe("<html>game</html>");
  });
  it("a claude model still goes where it went", async () => {
    process.env.CORE_MODEL = "claude-sonnet-5-5"; let url = ""; globalThis.fetch = async (u) => { url = String(u); return new Response(JSON.stringify({ content: [{ type: "tool_use", input: { kit: "farm" } }], usage: { input_tokens: 1, output_tokens: 1 } }), { status: 200 }); };
    const { callTool } = await import("@/lib/anthropic"); const r = await callTool({ system: "s", user: "u", tool: { name: "brief", description: "d", input_schema: { type: "object" } } }); expect(r.input.kit).toBe("farm"); expect(url).toBe("https://api.anthropic.com/v1/messages");
  });
});
