import { describe, it, expect } from "vitest";
import { WEB3 } from "../src/lib/web3";
import { ProjectDNA, applyPatch, contrast } from "@/lib/dna";
import { append, balance, reserve, settle, refund, creditsFor, parsePricing, type LedgerEntry } from "@/lib/ledger";
import { fallbackDna, fallbackFiles, nameFrom } from "@/lib/fallback";
import { composePreview, pagesOf, validateFiles, isHomeStub } from "@/lib/validate";
import { runBuild } from "@/lib/pipeline";
import type { BuildEvent } from "@/lib/events";
import { KIT_RUNTIME, kitConfig } from "@/lib/kit";
import { filesFor, needsKit } from "@/lib/pipeline";
import { encodeFunctionData, decodeFunctionData, zeroAddress } from "viem";
import { ponsAbi } from "@/lib/chain";

const grant = (n: number): LedgerEntry[] => append([], { key: "grant:dev", type: "grant", amount: n, note: "dev" }).entries;

describe("ledger", () => {
  it("is idempotent by key", () => {
    const a = grant(100); const b = append(a, { key: "grant:dev", type: "grant", amount: 100, note: "dev" });
    expect(b.applied).toBe(false); expect(balance(b.entries)).toBe(100);
  });
  it("reserves, settles at real cost, releases the rest", () => {
    let l = grant(100); const r = reserve(l, "b1", 40, "p"); expect(r.ok).toBe(true); l = r.entries; expect(balance(l)).toBe(60);
    l = settle(l, "b1", 12.5, {}, "p"); expect(balance(l)).toBe(87.5);
    expect(balance(settle(l, "b1", 12.5, {}, "p"))).toBe(87.5); // settling twice changes nothing
  });
  it("never charges more than the reservation", () => { let l = reserve(grant(100), "b1", 10, "p").entries; l = settle(l, "b1", 999, {}, "p"); expect(balance(l)).toBe(90); });
  it("refuses to reserve beyond the balance", () => { expect(reserve(grant(5), "b1", 10, "p").ok).toBe(false); });
  it("refunds failed builds in full, once", () => { let l = reserve(grant(100), "b1", 30, "p").entries; l = refund(l, "b1", "p"); l = refund(l, "b1", "p"); expect(balance(l)).toBe(100); });
  it("prices from configuration only", () => {
    expect(parsePricing(undefined)).toBeNull(); expect(parsePricing("nope")).toBeNull();
    const p = parsePricing('{"inputPerMTok":3,"outputPerMTok":15,"creditsPerUsd":100,"margin":0}')!;
    expect(creditsFor(p, 1_000_000, 1_000_000)).toBe(1800);
  });
});

describe("project dna", () => {
  const dna = fallbackDna("Build a frog memecoin site called Ribbit");
  it("validates and names the project", () => { expect(ProjectDNA.safeParse(dna).success).toBe(true); expect(nameFrom("a site called Ribbit")).toBe("Ribbit"); });
  it("applies structured creative patches and records the decision", () => {
    const next = applyPatch(dna, { creative: { palette: { accent: "#FF0000" } as never, artDirection: "Japanese editorial studio" }, decision: { decision: "Change direction", rationale: "User asked" } });
    expect(next.revision).toBe(dna.revision + 1); expect(next.creative.palette.accent).toBe("#FF0000");
    expect(next.creative.palette.background).toBe(dna.creative.palette.background); expect(next.decisions.length).toBe(dna.decisions.length + 1);
  });
  it("rejects invalid patches", () => { expect(() => applyPatch(dna, { creative: { palette: { accent: "red" } as never } })).toThrow(); });
  it("computes contrast", () => { expect(contrast("#000000", "#FFFFFF")).toBeCloseTo(21, 0); });
  it("gives different prompts different directions", () => {
    const set = new Set(["a", "frog coin", "ceramics studio", "liquidity protocol", "pixel rpg", "law firm"].map((p) => fallbackDna(p).creative.artDirection));
    expect(set.size).toBeGreaterThan(1);
  });
});

describe("validation and preview", () => {
  const dna = fallbackDna("Ceramics studio portfolio"); const files = fallbackFiles(dna);
  it("fallback output passes every static check", () => { expect(validateFiles(files, dna).filter((f) => f.severity !== "info")).toEqual([]); });
  it("flags truncated and broken output", () => {
    const f = validateFiles({ ...files, "index.html": files["index.html"].slice(0, 400), "assets/js/script.js": "function(" }, dna).map((x) => x.message).join("|");
    expect(f).toMatch(/not closed/); expect(f).toMatch(/does not parse/);
  });
  it("flags missing referenced files", () => { const { ["assets/css/styles.css"]: _, ...rest } = files; expect(validateFiles(rest, dna).some((f) => /does not exist: assets\/css\/styles.css/.test(f.message))).toBe(true); });
  it("flags an empty generated file so the fix pass rewrites it", () => { expect(validateFiles({ ...files, "assets/js/script.js": "" }, dna).some((f) => f.message === "File is empty" && f.file === "assets/js/script.js")).toBe(true); });
  it("catches content that would stay hidden because script and stylesheet disagree on a class", () => {
    const broken = { ...files, "assets/css/styles.css": files["assets/css/styles.css"] + "\n.js [data-reveal].shown{opacity:1}", "assets/js/script.js": "document.querySelectorAll('[data-reveal]').forEach(function (e) { e.classList.add('visible'); });" };
    expect(validateFiles(broken, dna).some((f) => /stays hidden/.test(f.message))).toBe(true);
    expect(validateFiles(files, dna).some((f) => /stays hidden/.test(f.message))).toBe(false);
  });
  it("inlines local assets into one sandboxable document", () => {
    const doc = composePreview(files); expect(doc).toContain("<style>"); expect(doc).not.toContain('href="assets/css/styles.css"'); expect(doc).toContain("data:image/svg+xml");
  });
});

describe("pipeline without credentials", () => {
  it("runs the labeled fallback end to end and never claims a model", async () => {
    delete process.env.ANTHROPIC_API_KEY;
    const events: BuildEvent[] = [];
    const gen = runBuild({ prompt: "A launch page for a pixel art RPG", instruction: null, dna: null, files: {}, pricing: null, reserved: null, signal: new AbortController().signal });
    let step = await gen.next(); while (!step.done) { events.push(step.value); step = await gen.next(); }
    expect(events[0]).toEqual({ type: "mode", mode: "fallback" });
    expect(step.value.mode).toBe("fallback"); expect(Object.keys(step.value.files).sort()).toEqual(["assets/css/styles.css", "assets/img/logo.svg", "assets/js/script.js", "index.html"]);
    expect(step.value.usage).toEqual({ inputTokens: 0, outputTokens: 0 });
    expect(events.filter((e) => e.type === "task").every((e) => e.type === "task" && (e.agent === "core" || e.agent === "quality"))).toBe(true); // no specialist agent is ever claimed
    expect(events.some((e) => e.type === "message" && /dev fallback/.test(e.text))).toBe(true);
  });
  it("stops when canceled", async () => {
    const ac = new AbortController(); ac.abort();
    const gen = runBuild({ prompt: "x y z", instruction: null, dna: null, files: {}, pricing: null, reserved: null, signal: ac.signal });
    await expect((async () => { let s = await gen.next(); while (!s.done) s = await gen.next(); })()).rejects.toThrow(/canceled/);
  });
});

const sysText = (x: unknown) => (Array.isArray(x) ? x.map((b: { text: string }) => b.text).join("\n") : String(x));
describe("pipeline with a mocked model provider", () => {
  it("orchestrates DNA, streamed files and review, and meters real usage", async () => {
    process.env.ANTHROPIC_API_KEY = "test";
    const dna = fallbackDna("Emberfall RPG");
    const good = fallbackFiles(dna);
    const sse = (text: string) => new Response(new ReadableStream({ start(c) {
      const e = new TextEncoder(); const send = (o: object) => c.enqueue(e.encode(`event: x\ndata: ${JSON.stringify(o)}\n\n`));
      send({ type: "message_start", message: { usage: { input_tokens: 100 } } });
      for (let i = 0; i < text.length; i += 700) send({ type: "content_block_delta", delta: { type: "text_delta", text: text.slice(i, i + 700) } });
      send({ type: "message_delta", delta: { stop_reason: "end_turn" }, usage: { output_tokens: 50 } }); c.close();
    } }));
    const calls: string[] = [];
    const real = globalThis.fetch;
    globalThis.fetch = (async (_u: unknown, init: { body: string }) => {
      const body = JSON.parse(init.body);
      if (body.tools) { calls.push("tool"); const { schema, revision, decisions, ...rest } = dna; void schema; void revision;
        return Response.json({ content: [{ type: "tool_use", input: { ...rest, decisions: decisions.map(({ decision, rationale }) => ({ decision, rationale })) } }], usage: { input_tokens: 200, output_tokens: 300 } }); }
      const path = /write one file of a browser project: ([\w\/.-]+?)\.\n/.exec(sysText(body.system))![1]; calls.push(path);
      return sse("```\n" + (good[path] ?? "const scene = 1;") + "\n```");
    }) as unknown as typeof fetch;
    try {
      const events: BuildEvent[] = [];
      const gen = runBuild({ prompt: "Emberfall RPG", instruction: null, dna: null, files: {}, pricing: parsePricing('{"inputPerMTok":1,"outputPerMTok":1,"creditsPerUsd":1000000}'), reserved: 5000, signal: new AbortController().signal });
      let step = await gen.next(); while (!step.done) { events.push(step.value); step = await gen.next(); }
      expect(calls).toEqual(["tool", "assets/img/logo.svg", "index.html", "assets/css/styles.css", "assets/js/scene.js", "assets/js/script.js"]);
      expect(step.value.mode).toBe("model"); expect(step.value.files["index.html"]).toBe(good["index.html"]); // fences stripped
      expect(step.value.usage).toEqual({ inputTokens: 700, outputTokens: 550 });
      expect(events.some((e) => e.type === "dna")).toBe(true);
      expect(events.map((e) => (e.type === "phase" ? e.phase : null)).filter(Boolean)).toEqual(["understanding", "planning", "creating", "reviewing"]);
    } finally { globalThis.fetch = real; delete process.env.ANTHROPIC_API_KEY; }
  });
  it("builds a site with several pages when the plan calls for them, and adds a page on request", async () => {
    process.env.ANTHROPIC_API_KEY = "test";
    const base0 = fallbackDna("Frog Markets");
    const map = [{ file: "markets.html", title: "Markets", purpose: "Live prices of tokenized stocks.", sections: ["Table", "Chart"] }, { file: "INDEX.html", title: "x", purpose: "x", sections: [] }, { file: "Mint Page", title: "Mint", purpose: "Mint the collection.", sections: ["Mint"] }, { file: "markets.html", title: "dup", purpose: "dup", sections: [] }, { nonsense: true }];
    const page = (file: string, body: string, links: string[]) => `<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width"><title>Frog ${file}</title><link rel="stylesheet" href="assets/css/styles.css"></head><body><nav>${links.map((l) => `<a href="${l}">${l}</a>`).join("")}</nav><main><h1>${file}</h1>${body}</main><script src="assets/js/script.js"></script></body></html>`.padEnd(260, " ");
    const all = ["index.html", "markets.html", "mint-page.html"];
    const out: Record<string, string> = { "assets/img/logo.svg": "<svg xmlns='http://www.w3.org/2000/svg'/>", "index.html": page("index.html", '<div id="scene"></div>', all), "markets.html": page("markets.html", "<table></table>", all), "mint-page.html": page("mint-page.html", "<form></form>", all),
      "assets/css/styles.css": "body{margin:0}@media (max-width:600px){body{font-size:14px}}", "assets/js/scene.js": "const s = 1;", "assets/js/script.js": "var a = 1;" };
    const sse = (text: string) => new Response(new ReadableStream({ start(c) { const e = new TextEncoder(); const send = (o: object) => c.enqueue(e.encode(`event: x\ndata: ${JSON.stringify(o)}\n\n`)); send({ type: "message_start", message: { usage: { input_tokens: 100 } } }); send({ type: "content_block_delta", delta: { type: "text_delta", text } }); send({ type: "message_delta", delta: { stop_reason: "end_turn" }, usage: { output_tokens: 50 } }); c.close(); } }));
    const calls: string[] = [], systems: Record<string, string> = {}; let change: object | null = null, changeTool: any = null;
    const real = globalThis.fetch;
    globalThis.fetch = (async (_u: unknown, init: { body: string }) => {
      const body = JSON.parse(init.body);
      if (body.tools) {
        calls.push("tool");
        if (change) { changeTool = body.tools[0]; return Response.json({ content: [{ type: "tool_use", input: change }], usage: { input_tokens: 10, output_tokens: 10 } }); }
        const { schema, revision, decisions, ...rest } = base0; void schema; void revision;
        return Response.json({ content: [{ type: "tool_use", input: { ...rest, structure: { ...rest.structure, sitemap: map }, decisions: decisions.map(({ decision, rationale }) => ({ decision, rationale })) } }], usage: { input_tokens: 200, output_tokens: 300 } });
      }
      const path = /write one file of a browser project: ([\w\/.-]+?)\.\n/.exec(sysText(body.system))![1]; calls.push(path); systems[path] = sysText(body.system);
      return sse(out[path] ?? "x");
    }) as unknown as typeof fetch;
    try {
      const run = async (input: Parameters<typeof runBuild>[0]) => { const gen = runBuild(input); let step = await gen.next(); while (!step.done) step = await gen.next(); return step.value; };
      const opts = { pricing: parsePricing('{"inputPerMTok":1,"outputPerMTok":1,"creditsPerUsd":1000000}'), reserved: 5000, signal: new AbortController().signal };
      const built = await run({ prompt: "Frog Markets", instruction: null, dna: null, files: {}, ...opts });
      // The plan is cleaned: no second home page, no duplicate, no nonsense, and a sloppy name becomes a file name.
      expect(built.dna.structure.sitemap.map((p) => p.file)).toEqual(["markets.html", "mint-page.html"]);
      // The mark, then the home page, then the other pages together, then what styles and animates them.
      expect(calls.slice(0, 3)).toEqual(["tool", "assets/img/logo.svg", "index.html"]); expect(calls.slice(3, 5).sort()).toEqual(["markets.html", "mint-page.html"]);
      expect(calls.slice(5).sort()).toEqual(["assets/css/styles.css", "assets/js/scene.js", "assets/js/script.js"]);
      expect(Object.keys(built.files).filter((k) => k.endsWith(".html")).sort()).toEqual(all.slice().sort()); expect(built.findings.filter((f) => f.severity === "error")).toEqual([]);
      // Every writer knows the map. An inner page knows its own job and that the hero visual is not its business.
      expect(systems["index.html"]).toContain("markets.html (Markets): Live prices of tokenized stocks."); expect(systems["assets/css/styles.css"]).toContain("The stylesheet styles all pages");
      expect(systems["markets.html"]).toContain('You are writing the page markets.html ("Markets")'); expect(systems["markets.html"]).toContain("It has no element with id \"scene\""); expect(systems["index.html"]).not.toContain("You are writing the page");
      // A later request adds a page: it joins the map, and the home page and stylesheet are rewritten to carry it.
      calls.length = 0; out["claim.html"] = page("claim.html", "<button>Claim</button>", [...all, "claim.html"]); out["index.html"] = page("index.html", '<div id="scene"></div>', [...all, "claim.html"]);
      change = { reply: "Adding a claim page.", summary: "Claim page", files: ["markets.html"], fileInstructions: "Add the claim page and link it.", addPages: [{ file: "claim.html", title: "Claim", purpose: "Claim the airdrop.", sections: ["Claim"] }, { file: "markets.html", title: "again", purpose: "x", sections: [] }] };
      const changed = await run({ prompt: "Frog Markets", instruction: "Put the airdrop claim on its own page", dna: built.dna, files: { ...built.files }, ...opts });
      expect(changeTool.input_schema.properties.files.items.enum).toContain("markets.html"); expect(changeTool.input_schema.properties.addPages).toBeDefined();
      expect(changed.dna.structure.sitemap.map((p) => p.file)).toEqual(["markets.html", "mint-page.html", "claim.html"]);
      expect(calls.slice().sort()).toEqual(["assets/css/styles.css", "claim.html", "index.html", "markets.html", "tool"]);
      expect(changed.files["claim.html"]).toContain("Claim"); expect(changed.files["mint-page.html"]).toBe(built.files["mint-page.html"]); // untouched
      expect(changed.findings.filter((f) => f.severity === "error")).toEqual([]);
    } finally { globalThis.fetch = real; delete process.env.ANTHROPIC_API_KEY; }
  });
  it("builds a game alone first, then its site and docs on request, with split context and every call metered", async () => {
    process.env.ANTHROPIC_API_KEY = "test";
    const dna = { ...fallbackDna("Emberfall RPG"), technical: { ...fallbackDna("Emberfall RPG").technical, kind: "game" as const, wallet: true } };
    const page = (body: string, head = "") => `<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width"><title>Emberfall</title>${head}</head><body>${body}</body></html>`.padEnd(260, " ");
    const out: Record<string, string> = {
      "assets/img/logo.svg": "<svg xmlns='http://www.w3.org/2000/svg'/>",
      "index.html": page('<main><h1>Emberfall</h1><a href="play.html">Play now</a><a href="docs.html">Docs</a><div id="scene"></div></main>' + (WEB3 ? '<script src="assets/js/promis.config.js"></script><script src="assets/js/promis-chain.js"></script>' : '') + '<script src="assets/js/scene.js"></script><script src="assets/js/script.js"></script>', '<link rel="stylesheet" href="assets/css/styles.css">'),
      "play.html": page('<main><h1>Emberfall</h1><canvas id="game"></canvas></main><script src="assets/js/game.js"></script>', '<link rel="stylesheet" href="assets/css/game.css">'),
      "docs.html": page('<main><div class="doc-layout"><nav class="doc-nav"></nav><article class="doc-body"><h1>Docs</h1></article></div></main><script src="assets/js/script.js"></script>', '<link rel="stylesheet" href="assets/css/styles.css">'),
      "assets/css/styles.css": "body{margin:0}@media (max-width:600px){body{font-size:14px}}", "assets/css/game.css": "canvas{display:block}@media (max-width:600px){canvas{width:100%}}",
      "assets/js/scene.js": 'import * as THREE from "https://unpkg.com/three@0.170.0/build/three.module.js";\nconst s = new THREE.Scene();\n', "assets/js/script.js": "var a = 1;", "assets/js/game.js": "var g = 1;",
    };
    const seen: Record<string, string> = {}; const order: string[] = [];
    const sse = (text: string) => new Response(new ReadableStream({ start(c) { const e = new TextEncoder(); const send = (o: object) => c.enqueue(e.encode(`data: ${JSON.stringify(o)}\n\n`)); send({ type: "message_start", message: { usage: { input_tokens: 100 } } }); send({ type: "content_block_delta", delta: { type: "text_delta", text } }); send({ type: "message_delta", delta: { stop_reason: "end_turn" }, usage: { output_tokens: 50 } }); c.close(); } }));
    const real = globalThis.fetch;
    globalThis.fetch = (async (_u: unknown, init: { body: string }) => {
      const body = JSON.parse(init.body);
      if (body.tools) { const { schema, revision, decisions, ...rest } = dna; void schema; void revision; return Response.json({ content: [{ type: "tool_use", input: { ...rest, decisions: decisions.map(({ decision, rationale }) => ({ decision, rationale })) } }], usage: { input_tokens: 200, output_tokens: 300 } }); }
      const path = /write one file of a browser project: ([\w\/.-]+?)\.\n/.exec(sysText(body.system))![1]; order.push(path); seen[path] = sysText(body.system) + "\n@@USER@@\n" + body.messages[0].content;
      return sse(out[path]);
    }) as unknown as typeof fetch;
    try {
      const calls: { label: string; inputTokens: number; ok: boolean }[] = [];
      const gen = runBuild({ prompt: "Emberfall RPG", instruction: null, dna: null, files: {}, pricing: null, reserved: null, signal: new AbortController().signal, calls: calls as never });
      let step = await gen.next(); while (!step.done) step = await gen.next();
      // First build: the game alone. index.html is a fixed page that opens the game, nothing is generated for it.
      const lean = step.value.files, GAME = ["assets/img/logo.svg", "play.html", "assets/css/game.css", "assets/js/game.js"];
      expect(Object.keys(lean).sort()).toEqual([...GAME, "index.html", ...(WEB3 ? ["assets/js/promis-chain.js", "assets/js/promis.config.js"] : [])].sort());
      expect(isHomeStub(lean["index.html"])).toBe(true); expect(order.sort()).toEqual([...GAME].sort());
      expect(step.value.findings.filter((f) => f.severity === "error")).toEqual([]);
      expect(seen["play.html"]).toContain("no link to index.html or docs.html");
      expect(pagesOf(lean)).toEqual(["play.html"]); expect(composePreview(lean, undefined, "index.html", "n1")).toContain("var g = 1;");
      expect(calls.map((c) => c.label).sort()).toEqual(["Project DNA", ...GAME].sort());
      // On request: the marketing site, docs and whitepaper, and nothing of the game is written again.
      order.length = 0; calls.length = 0;
      const gen2 = runBuild({ prompt: "Emberfall RPG", instruction: "Create the marketing site, docs and whitepaper", marketing: true, dna: step.value.dna, files: lean, pricing: null, reserved: null, signal: new AbortController().signal, calls: calls as never });
      let s2 = await gen2.next(); while (!s2.done) s2 = await gen2.next();
      const files = s2.value.files;
      expect(order.sort()).toEqual(["index.html", "assets/css/styles.css", "assets/js/scene.js", "assets/js/script.js", "docs.html"].sort());
      expect(Object.keys(files).sort()).toEqual([...Object.keys(out), ...(WEB3 ? ["assets/js/promis-chain.js", "assets/js/promis.config.js"] : [])].sort());
      expect(files["assets/js/game.js"]).toBe(lean["assets/js/game.js"]); expect(files["play.html"]).toContain('href="index.html"');
      expect(files["index.html"]).toContain('<script type="module" src="assets/js/scene.js">'); // module repair on every page
      expect(s2.value.findings.filter((f) => f.severity === "error")).toEqual([]);
      // The site side is told it is a marketing site, the game side gets the game rules, the docs get the docs contract.
      expect(seen["index.html"]).toContain("index.html is NOT the game"); expect(seen["index.html"]).not.toContain("genuinely playable");
      expect(seen["assets/js/game.js"]).toContain("genuinely playable"); expect(seen["assets/js/game.js"]).not.toContain("Design bar");
      expect(seen["docs.html"]).toContain("documentation and whitepaper"); expect(seen["assets/css/styles.css"]).toContain("doc-layout");
      // Context split: the game never pays for the marketing page, the site never pays for the game page.
      const ctx = (p: string) => seen[p].split("@@USER@@")[1];
      expect(ctx("assets/js/game.js")).toContain("--- play.html ---"); expect(ctx("assets/js/game.js")).not.toContain("--- index.html ---");
      expect(ctx("assets/css/styles.css")).toContain("--- index.html ---"); expect(ctx("assets/css/styles.css")).not.toContain("--- play.html ---");
      // Metering: one entry per provider request, labelled by what it produced.
      expect(calls.map((c) => c.label).sort()).toEqual(["index.html", "assets/css/styles.css", "assets/js/scene.js", "assets/js/script.js", "docs.html"].sort());
      expect(calls.every((c) => c.ok && c.inputTokens > 0)).toBe(true);
      // The preview can open every page and reports links between them instead of navigating.
      expect(pagesOf(files)).toEqual(["index.html", "docs.html", "play.html"]);
      expect(composePreview(files, undefined, "play.html", "n1")).toContain("var g = 1;"); expect(composePreview(files, undefined, "play.html", "n1")).toContain('promisNav:"n1"');
    } finally { globalThis.fetch = real; delete process.env.ANTHROPIC_API_KEY; }
  });
  it("stops before exceeding the reserved budget", async () => {
    process.env.ANTHROPIC_API_KEY = "test";
    const real = globalThis.fetch; const dna = fallbackDna("x y z");
    globalThis.fetch = (async () => { const { schema, revision, ...rest } = dna; void schema; void revision; return Response.json({ content: [{ type: "tool_use", input: rest }], usage: { input_tokens: 900000, output_tokens: 900000 } }); }) as unknown as typeof fetch;
    try {
      const gen = runBuild({ prompt: "x y z", instruction: null, dna: null, files: {}, pricing: parsePricing('{"inputPerMTok":1,"outputPerMTok":1,"creditsPerUsd":1}'), reserved: 1, signal: new AbortController().signal });
      await expect((async () => { let s = await gen.next(); while (!s.done) s = await gen.next(); })()).rejects.toThrow(/Budget reached/);
    } finally { globalThis.fetch = real; delete process.env.ANTHROPIC_API_KEY; }
  });
});

describe("onchain kit", () => {
  const boot = (cfg: object, calls: Record<string, string>) => {
    const els: Record<string, { textContent: string; hidden: boolean; attrs: Record<string, string> }> = {};
    const el = (n: string) => (els[n] ??= { textContent: "", hidden: false, attrs: {} });
    const win: any = { PROMIS: cfg, addEventListener() {}, dispatchEvent() {} }; // eslint-disable-line @typescript-eslint/no-explicit-any
    const doc = { readyState: "complete", addEventListener() {}, querySelectorAll: (q: string) => { const n = /data-promis="([^"]+)"/.exec(q)![1]; const e = el(n); return [{ get textContent() { return e.textContent; }, set textContent(v: string) { e.textContent = v; }, set hidden(v: boolean) { e.hidden = v; }, getAttribute: () => null, setAttribute() {}, removeAttribute() {}, addEventListener() {}, querySelector: () => null, style: { setProperty() {} }, set href(_v: string) {} }]; } };
    const fetchMock = async (_u: string, init: { body: string }) => { const b = JSON.parse(init.body); const key = b.method === "eth_call" ? b.params[0].data.slice(0, 10) : b.method; return { json: async () => ({ result: calls[key] }) }; };
    new Function("window", "document", "fetch", "Event", KIT_RUNTIME)(win, doc, fetchMock, class {});
    return { P: win.Promis, els };
  };
  const str = (t: string) => "0x" + "20".padStart(64, "0") + t.length.toString(16).padStart(64, "0") + Buffer.from(t).toString("hex").padEnd(64, "0");
  it("parses and binds the not launched state truthfully", () => {
    expect(() => new Function(KIT_RUNTIME)).not.toThrow();
    const { els } = boot(JSON.parse(kitConfig(null).split("window.PROMIS = ")[1].replace(/;\s*$/, "")), {});
    expect(els["token-address"].textContent).toBe("Not launched yet"); expect(els["launched"].hidden).toBe(true); expect(els["not-launched"].hidden).toBe(false);
  });
  it("keeps staking honest before a contract exists and carries the verified address after", async () => {
    const { P, els } = boot(JSON.parse(kitConfig(null).split("window.PROMIS = ")[1].replace(/;\s*$/, "")), {});
    expect(els["staking-live"].hidden).toBe(true); expect(els["staking-not-live"].hidden).toBe(false);
    expect(els["staking-address"].textContent).toBe("Not deployed yet"); expect(els["total-staked"].textContent).toBe("–"); expect(els["staking-apr"].textContent).toBe("–");
    await expect(P.stake("1")).rejects.toThrow("not live");
    const ref = { address: "0x" + "ab".repeat(20), symbol: "RBT", decimals: 18 };
    const cfg = JSON.parse(kitConfig(null, { address: "0x" + "ef".repeat(20), owner: "0x" + "11".repeat(20), txHash: "0x", deployedAt: "", stakingToken: ref, rewardsToken: ref }).split("window.PROMIS = ")[1].replace(/;\s*$/, ""));
    expect(cfg.staking).toEqual({ address: "0x" + "ef".repeat(20), stakingToken: ref, rewardsToken: ref });
  });
  it("reads token data from chain and formats it", async () => {
    const token = { address: "0x" + "ab".repeat(20), curve: "0x" + "cd".repeat(20), deployer: "0x" + "11".repeat(20), txHash: "0x" + "22".repeat(32), name: "Ribbit", symbol: "RBT", launchedAt: "" };
    const { P, els } = boot(JSON.parse(kitConfig(token).split("window.PROMIS = ")[1].replace(/;\s*$/, "")), { "0x06fdde03": str("Ribbit"), "0x95d89b41": str("RBT"), "0x313ce567": "0x12", "0x18160ddd": "0x" + (10n ** 27n).toString(16), eth_getBalance: "0x" + (15n * 10n ** 17n).toString(16) });
    expect(els["token-address"].textContent).toBe(token.address);
    expect(await P.tokenInfo(token.address)).toEqual({ name: "Ribbit", symbol: "RBT", decimals: 18, totalSupply: "1,000,000,000" });
    expect(await P.ethBalance("0x" + "11".repeat(20))).toBe("1.5");
    expect(P.format("1234567", 6, 2)).toBe("1.23");
    expect(P.toWei("0.001")).toBe(10n ** 15n); expect(P.toWei("2")).toBe(2n * 10n ** 18n); expect(() => P.toWei("abc")).toThrow();
  });
});

describe("project kinds", () => {
  it("plans a game without script.js and a site without game.js", () => {
    expect(filesFor("game").map((f) => f.path)).toEqual(["assets/img/logo.svg", "index.html", "play.html", "assets/css/styles.css", "assets/js/scene.js", "assets/js/script.js", "docs.html", "assets/css/game.css", "assets/js/game.js"]);
    expect(filesFor("game", true).map((f) => f.path)).toEqual(["assets/img/logo.svg", "index.html", "assets/css/styles.css", "assets/js/game.js"]); // games built before the site layout
    expect(filesFor("memecoin").map((f) => f.path)).toEqual(["assets/img/logo.svg", "index.html", "assets/css/styles.css", "assets/js/scene.js", "assets/js/script.js"]);
  });
  it("installs no chain kit while Web3 is off (Promis is a Web2 game platform)", () => {
    const d = fallbackDna("x y z");
    expect(needsKit(d)).toBe(false);
    expect(needsKit({ ...d, technical: { ...d.technical, kind: "memecoin" } })).toBe(WEB3);
    expect(needsKit({ ...d, technical: { ...d.technical, kind: "game", wallet: true } })).toBe(WEB3);
  });
  it("keeps module scripts as modules in the preview and accepts them in validation", () => {
    const files = { "index.html": '<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width"><title>Game</title></head><body><main><h1>G</h1></main><script type="module" src="game.js"></script></body></html>'.padEnd(260, " "), "game.js": 'import * as THREE from "https://unpkg.com/three@0.170.0/build/three.module.js";\nconst s = new THREE.Scene();\n' };
    { const d = composePreview(files), j = JSON.parse(/<script type="application\/json" id="pk-mod-0">([\s\S]*?)<\/script>/.exec(d)![1]) as { entry: string; files: Record<string, string> }; /* a module runs from a blob: URL made in the frame */
      expect(j.entry).toBe("game.js"); expect(j.files["game.js"]).toMatch(/^import \* as THREE/); expect(d).toContain('URL.createObjectURL(new Blob([c],{type:"text/javascript"}))'); expect(d).not.toContain("data:text/javascript"); }
    expect(validateFiles(files, null).filter((f) => f.severity === "error")).toEqual([]);
  });
});

describe("pons launch encoding", () => {
  it("encodes launchToken with the documented struct", () => {
    const params = { name: "Ribbit", symbol: "RBT", logo: "", description: "frog", socials: { twitter: "", telegram: "", discord: "", website: "", farcaster: "" }, creatorFeeRecipient: zeroAddress, creatorTaxBps: 100, buybackEnabled: false, expectedEconomics: ("0x" + "aa".repeat(32)) as `0x${string}`, salt: ("0x" + "bb".repeat(32)) as `0x${string}` };
    const data = encodeFunctionData({ abi: ponsAbi, functionName: "launchToken", args: [params, 0n, zeroAddress] });
    const back = decodeFunctionData({ abi: ponsAbi, data });
    expect(back.functionName).toBe("launchToken"); expect((back.args as unknown as [typeof params])[0].symbol).toBe("RBT");
  });
});

describe("cost accounting", () => {
  it("stores one record per operation and prices it from real token counts", async () => {
    const { recordUsage, rateFor, usd } = await import("@/lib/usage"); const { store } = await import("@/lib/store");
    const os = await import("node:os"), fs = await import("node:fs");
    const prev = { dir: process.env.CORE_DATA_DIR, blob: process.env.BLOB_READ_WRITE_TOKEN, pricing: process.env.CORE_PRICING };
    process.env.CORE_DATA_DIR = fs.mkdtempSync(os.tmpdir() + "/promis-usage-"); delete process.env.BLOB_READ_WRITE_TOKEN; delete process.env.CORE_PRICING;
    try {
      const t = Date.now();
      await recordUsage({ kind: "build", ok: true, startedAt: t, projectId: "prj_abcdef", projectName: "Ribbit", calls: [{ label: "Project DNA", model: "claude-sonnet-5-5", inputTokens: 5000, outputTokens: 4000, ms: 30000, ok: true, at: "" }, { label: "index.html", model: "claude-sonnet-5-5", inputTokens: 7000, outputTokens: 6000, ms: 40000, ok: true, at: "" }] });
      await recordUsage({ kind: "change", ok: false, error: "Build canceled", startedAt: t + 5, calls: [] }); // nothing was sent to the provider, so nothing is recorded
      const rows = await store.listUsage<{ kind: string; inputTokens: number; outputTokens: number; calls: unknown[] }>(new Date(t).toISOString().slice(0, 7));
      expect(rows.length).toBe(1); expect(rows[0].inputTokens).toBe(12000); expect(rows[0].outputTokens).toBe(10000); expect(rows[0].calls.length).toBe(2);
      expect(usd(rateFor("claude-sonnet-5-5"), 12000, 10000)).toBeCloseTo(0.124, 6); // $2 in, $10 out per million
      expect(rateFor("some-unknown-model")).toBe(null); expect(usd(null, 1, 1)).toBe(null); // no price, no invented dollars
      process.env.CORE_PRICING = '{"inputPerMTok":3,"outputPerMTok":15,"creditsPerUsd":100}';
      expect(rateFor("some-unknown-model")).toMatchObject({ inputPerMTok: 3, outputPerMTok: 15, source: "env" });
    } finally { for (const [k, v] of [["CORE_DATA_DIR", prev.dir], ["BLOB_READ_WRITE_TOKEN", prev.blob], ["CORE_PRICING", prev.pricing]] as const) { if (v === undefined) delete process.env[k]; else process.env[k] = v; } }
  });
});

describe("repository scaffold", () => {
  it("turns a version into a full project tree from real state only", async () => {
    const { scaffold } = await import("@/lib/scaffold");
    const dna = fallbackDna("Ribbit frog coin"); const files: Record<string, string> = { ...fallbackFiles(dna), "assets/js/promis.config.js": "window.PROMIS={};", "assets/js/promis-chain.js": "/* kit */" };
    files["index.html"] = files["index.html"].replace("</body>", '<button data-promis="connect"></button><span data-promis="price"></span></body>');
    const base = { id: "prj_abcdef", ownerId: "o_abcdef", name: dna.identity.name, prompt: "Ribbit", createdAt: "2026-11-01T00:00:00Z", updatedAt: "2026-11-02T00:00:00Z", dna, messages: [], activity: [], current: 2,
      versions: [{ n: 1, at: "2026-11-01T00:00:00Z", summary: "Initial build", files, findings: [], mode: "model" as const }, { n: 2, at: "2026-11-02T00:00:00Z", summary: "Sharper hero", files, findings: [], mode: "model" as const }] };
    const bare = scaffold(base);
    for (const f of ["README.md", "package.json", "vercel.json", ".gitignore", "robots.txt", "site.webmanifest", "404.html", "brand/tokens.css", "brand/palette.json", "brand/BRAND.md", "brand/logo.svg", "docs/ARCHITECTURE.md", "docs/CHANGELOG.md", "docs/DEPLOY.md", "docs/ONCHAIN.md", "marketing/COPY.md", ".promis/project-dna.json", "index.html", "assets/css/styles.css"]) expect(Object.keys(bare), f).toContain(f);
    // Nothing that has no real data behind it.
    for (const f of ["token/token.json", "contracts/PromisStaking.sol", "marketing/LAUNCH_POSTS.md", "docs/ROADMAP.md", "sitemap.xml"]) expect(Object.keys(bare), f).not.toContain(f);
    expect(bare["docs/ONCHAIN.md"]).toContain("Not launched"); expect(bare["docs/ONCHAIN.md"]).toContain("`connect`, `price`");
    expect(bare["docs/CHANGELOG.md"]).toMatch(/v2 \(this export\)[\s\S]*Sharper hero[\s\S]*v1[\s\S]*Initial build/);
    expect(bare["brand/tokens.css"]).toContain(`--color-accent: ${dna.creative.palette.accent};`);
    expect(bare["index.html"]).toContain('<meta property="og:title"'); expect(bare["index.html"]).toContain('rel="icon"'); expect((bare["index.html"].match(/name="description"/g) || []).length).toBe(1);
    expect(JSON.parse(bare["package.json"]).version).toBe("0.2.0"); expect(JSON.parse(bare["vercel.json"]).cleanUrls).toBe(true);
    expect(Object.values(bare).join("")).not.toContain("\u2014");
    const ref = { address: "0x" + "ab".repeat(20), symbol: "RBT", decimals: 18 };
    const full = scaffold({ ...base, token: { address: ref.address, curve: "0x" + "cd".repeat(20), deployer: "0x" + "11".repeat(20), txHash: "0x" + "22".repeat(32), name: "Ribbit", symbol: "RBT", launchedAt: "2026-11-03T00:00:00Z" },
      contracts: { staking: { address: "0x" + "ef".repeat(20), owner: "0x" + "11".repeat(20), txHash: "0x" + "33".repeat(32), deployedAt: "2026-11-04T00:00:00Z", stakingToken: ref, rewardsToken: ref } },
      advice: { at: "2026-11-05T00:00:00Z", next: [{ title: "Add staking", why: "Holders want it", instruction: "Add a staking section" }], hype: { tagline: "Leap first", posts: [{ platform: "x", text: "Ribbit is live" }] } } });
    for (const f of ["token/token.json", "token/TOKEN.md", "contracts/PromisStaking.sol", "contracts/PromisStaking.abi.json", "contracts/deployment.json", "marketing/LAUNCH_POSTS.md", "docs/ROADMAP.md"]) expect(Object.keys(full), f).toContain(f);
    expect(full["contracts/PromisStaking.sol"]).toContain("contract PromisStaking"); expect(full["README.md"]).toContain(ref.address); expect(full["contracts/README.md"]).toContain("not been independently audited");
  });
});

describe("host routing for published sites", () => {
  it("never mistakes the app for a site or a site for the app", async () => {
    const { classifyHost, SLUG, isReserved } = await import("@/lib/hosts");
    const prev = { sd: process.env.PROMIS_SITES_DOMAIN, apps: process.env.PROMIS_APP_HOSTS };
    try {
      process.env.PROMIS_SITES_DOMAIN = "promis.site"; delete process.env.PROMIS_APP_HOSTS;
      expect(classifyHost("ribbit.promis.site")).toEqual({ type: "site", by: "s", key: "ribbit" });
      expect(classifyHost("Ribbit.Promis.Site:443")).toEqual({ type: "site", by: "s", key: "ribbit" });
      for (const h of ["promis.site", "www.promis.site", "a.b.promis.site", "-x.promis.site", "localhost:3000", "promis-five.vercel.app", "", null]) expect(classifyHost(h), String(h)).toEqual({ type: "app" });
      expect(classifyHost("example.com")).toEqual({ type: "app" }); // custom domains stay off until the app's own hosts are declared
      process.env.PROMIS_APP_HOSTS = "promis.xyz, www.promis.xyz";
      expect(classifyHost("promis.xyz")).toEqual({ type: "app" }); expect(classifyHost("www.promis.xyz")).toEqual({ type: "app" });
      expect(classifyHost("example.com")).toEqual({ type: "site", by: "d", key: "example.com" });
      expect(classifyHost("evilpromis.site")).toEqual({ type: "site", by: "d", key: "evilpromis.site" }); // not a subdomain of the sites domain
      expect(SLUG.test("ab")).toBe(false); expect(SLUG.test("a--b")).toBe(true); expect(SLUG.test("UPPER")).toBe(false); expect(SLUG.test("a_b")).toBe(false); expect(SLUG.test("a".repeat(33))).toBe(false);
      expect(isReserved("admin")).toBe(true); expect(isReserved("ribbit")).toBe(false);
    } finally { for (const [k, v] of [["PROMIS_SITES_DOMAIN", prev.sd], ["PROMIS_APP_HOSTS", prev.apps]] as const) { if (v === undefined) delete process.env[k]; else process.env[k] = v; } }
  });
  it("publishes pages and assets only", async () => {
    const { servable, slugProblem, domainProblem } = await import("@/lib/sites");
    const dna = fallbackDna("Ribbit frog coin");
    const files = servable({ id: "prj_abcdef", ownerId: "o_abcdef", name: "Ribbit", prompt: "x", createdAt: "", updatedAt: "", dna, messages: [], activity: [], current: 1, versions: [{ n: 1, at: "2026-11-11T00:00:00Z", summary: "Initial build", files: fallbackFiles(dna), findings: [], mode: "model" }] });
    expect(Object.keys(files).sort()).toEqual(["404.html", "assets/css/styles.css", "assets/img/logo.svg", "assets/js/script.js", "brand/tokens.css", "index.html", "robots.txt", "site.webmanifest"]);
    expect(slugProblem("ribbit")).toBe(null); expect(slugProblem("api")).toMatch(/reserved/); expect(slugProblem("xn--abc")).toMatch(/reserved/); expect(slugProblem("a")).toMatch(/3 to 32/);
    process.env.PROMIS_SITES_DOMAIN = "promis.site";
    try { expect(domainProblem("example.com")).toBe(null); expect(domainProblem("x.promis.site")).toMatch(/Promis address/); expect(domainProblem("foo.vercel.app")).toMatch(/cannot/); expect(domainProblem("https://example.com")).toMatch(/Enter a domain/); }
    finally { delete process.env.PROMIS_SITES_DOMAIN; }
  });
});

describe("accounts, settings and credits", () => {
  it("hashes passwords with a salt and verifies them", async () => {
    const { hashPassword, checkPassword, EMAIL } = await import("@/lib/accounts");
    const a = hashPassword("correct horse"), b = hashPassword("correct horse");
    expect(a).not.toBe(b); expect(a).not.toContain("correct"); expect(checkPassword("correct horse", a)).toBe(true); expect(checkPassword("wrong", a)).toBe(false); expect(checkPassword("x", undefined)).toBe(false);
    expect(EMAIL.test("a@b.co")).toBe(true); expect(EMAIL.test("nope")).toBe(false); expect(EMAIL.test("a b@c.com")).toBe(false);
  });
  it("clamps operator settings so a bad value can never break pricing or limits", async () => {
    const { normalize, DEFAULTS } = await import("@/lib/settings");
    expect(normalize(null)).toMatchObject({ signupCredits: 300, prices: { build: 200, change: 100, redesign: 200, advice: 0 }, maxAccountsPerIp: 3, maxConcurrentBuilds: 0, buildsEnabled: true, pay: { stable: null, promis: null } });
    const s = normalize({ signupCredits: -4, maxAccountsPerIp: 0, usdPerCredit: 0, prices: { build: NaN, change: -1, redesign: 5, advice: 0 }, packs: [0, 50, 50, 10, 1e9], buildsEnabled: false } as never);
    expect(s.signupCredits).toBe(0); expect(s.maxAccountsPerIp).toBe(1); expect(s.usdPerCredit).toBe(0.01); expect(s.prices).toEqual({ build: DEFAULTS.prices.build, change: 0, redesign: 5, advice: 0, contract: DEFAULTS.prices.contract, models: DEFAULTS.prices.models, marketing: DEFAULTS.prices.marketing }); expect(s.models3d).toBe("team"); expect(s.packs).toEqual([10, 50]); expect(s.buildsEnabled).toBe(false);
  });
  it("charges a flat price, returns it in full on failure and never twice", () => {
    let l = append([], { key: "grant:signup", type: "grant", amount: 5, note: "Welcome" }).entries;
    const r = reserve(l, "bld_1", 2, "prj_1"); expect(r.ok).toBe(true); l = r.entries; expect(balance(l)).toBe(3);
    l = settle(l, "bld_1", 2, undefined, "prj_1"); expect(balance(l)).toBe(3); l = settle(l, "bld_1", 2, undefined, "prj_1"); expect(balance(l)).toBe(3);
    const f = reserve(l, "bld_2", 2, "prj_1"); l = refund(f.entries, "bld_2", "prj_1"); expect(balance(l)).toBe(3); l = refund(l, "bld_2", "prj_1"); expect(balance(l)).toBe(3);
    expect(reserve(l, "bld_3", 4, "prj_1").ok).toBe(false);
  });
});

describe("model client under load", () => {
  const sse = (text: string, usage: object = { input_tokens: 10 }) => new Response(new ReadableStream({ start(c) { const e = new TextEncoder(); const send = (o: object) => c.enqueue(e.encode(`data: ${JSON.stringify(o)}\n\n`)); send({ type: "message_start", message: { usage } }); send({ type: "content_block_delta", delta: { type: "text_delta", text } }); send({ type: "message_delta", delta: { stop_reason: "end_turn" }, usage: { output_tokens: 5 } }); c.close(); } }));
  it("waits and retries when the provider says slow down, then succeeds", async () => {
    const { streamText, backoffMs } = await import("@/lib/anthropic");
    process.env.ANTHROPIC_API_KEY = "test"; const real = globalThis.fetch; let n = 0;
    globalThis.fetch = (async () => { n++; return n < 3 ? new Response('{"error":{"message":"rate limited"}}', { status: n === 1 ? 429 : 529, headers: { "retry-after": "0.01" } }) : sse("ok"); }) as unknown as typeof fetch;
    try {
      const calls: { retries?: number; ok: boolean }[] = [];
      const r = await streamText({ system: "s", user: "u", meter: { label: "x", sink: calls as never } });
      expect(r.text).toBe("ok"); expect(n).toBe(3); expect(calls[0]).toMatchObject({ ok: true, retries: 2 });
      expect(backoffMs(0, "2")).toBe(2000); expect(backoffMs(0, "600")).toBe(60000); expect(backoffMs(3, null)).toBeGreaterThan(4000); expect(backoffMs(10, null)).toBeLessThanOrEqual(42000);
    } finally { globalThis.fetch = real; delete process.env.ANTHROPIC_API_KEY; }
  });
  it("does not retry a request the provider rejected as invalid", async () => {
    const { callTool } = await import("@/lib/anthropic");
    process.env.ANTHROPIC_API_KEY = "test"; const real = globalThis.fetch; let n = 0;
    globalThis.fetch = (async () => { n++; return new Response('{"error":{"message":"bad"}}', { status: 401 }); }) as unknown as typeof fetch;
    try { await expect(callTool({ system: "s", user: "u", tool: { name: "t", description: "d", input_schema: {} } })).rejects.toMatchObject({ message: expect.stringMatching(/could not reach its AI model/), detail: expect.stringMatching(/401/), kind: "auth" }); /* FIX-CODER: never "being updated" */ expect(n).toBe(1); }
    finally { globalThis.fetch = real; delete process.env.ANTHROPIC_API_KEY; }
  });
  it("marks the shared prompt for caching, meters cached tokens, and falls back if the marker is refused", async () => {
    const { streamText } = await import("@/lib/anthropic"); const { usd, rateFor, callUsd, uncachedUsd } = await import("@/lib/usage");
    process.env.ANTHROPIC_API_KEY = "test"; const real = globalThis.fetch; const bodies: any[] = []; let refuse = false;
    globalThis.fetch = (async (_u: unknown, init: { body: string }) => { const b = JSON.parse(init.body); bodies.push(b); if (refuse && Array.isArray(b.system) && b.system[0].cache_control) return new Response('{"error":{"message":"no"}}', { status: 400 }); return sse("ok", { input_tokens: 200, cache_creation_input_tokens: 0, cache_read_input_tokens: 9000 }); }) as unknown as typeof fetch;
    try {
      const calls: any[] = []; let first = 0;
      await streamText({ system: "file rules", shared: "DNA and pages", user: "write it", onFirst: () => { first++; }, meter: { label: "styles.css", sink: calls } });
      expect(bodies[0].system).toEqual([{ type: "text", text: "DNA and pages", cache_control: { type: "ephemeral" } }, { type: "text", text: "file rules" }]);
      expect(first).toBeGreaterThan(0); expect(calls[0]).toMatchObject({ inputTokens: 200, cacheReadTokens: 9000, outputTokens: 5 });
      // 9000 cached tokens cost a tenth of normal input.
      const r = rateFor("claude-sonnet-5-5")!;
      expect(r.cacheReadPerMTok).toBeCloseTo(0.2); expect(r.cacheWritePerMTok).toBeCloseTo(2.5);
      expect(callUsd(calls[0])).toBeCloseTo((200 * 2 + 9000 * 0.2 + 5 * 10) / 1e6, 9); expect(uncachedUsd(calls[0])).toBeCloseTo(usd(r, 9200, 5)!, 9);
      refuse = true; bodies.length = 0;
      const out = await streamText({ system: "file rules", shared: "DNA and pages", user: "write it" });
      expect(out.text).toBe("ok"); expect(bodies.at(-1).system[0].cache_control).toBeUndefined(); expect(bodies.at(-1).system[0].text).toBe("DNA and pages"); // same prompt, no marker
    } finally { globalThis.fetch = real; delete process.env.ANTHROPIC_API_KEY; }
  });
});

describe("design intensity follows the request", () => {
  it("reads clean, wild and the default from the person's own words, in English and Swedish", async () => {
    const { intensityOf } = await import("@/lib/seed");
    expect(intensityOf("build me a clean liquidity protocol with great animations and all important pools")).toBe("product"); // something people use: the product level
    expect(intensityOf("a privacy wallet for autonomous agents")).toBe("product"); expect(intensityOf("a nintendo 64 style liquidity house")).toBe("modern"); expect(intensityOf("a portfolio for a ceramics studio in Kyoto")).toBe("modern"); // play and plain sites keep the show level
    expect(intensityOf("en stilren och proffsig sida för min token")).toBe("clean");
    expect(intensityOf("a memecoin site for a frog")).toBe("modern"); expect(intensityOf("build me a launchpad for robinhood chain")).toBe("product"); expect(intensityOf("launch site for $HALO, clean modern extremely high tech")).toBe("modern"); expect(intensityOf("extremely high tech with insane animations")).toBe("modern"); expect(intensityOf("a clean site for a law firm")).toBe("clean"); // no word about style: the house standard
    expect(intensityOf("make it completely insane and experimental")).toBe("wild");
    expect(intensityOf("en helt skitzad sida")).toBe("wild");
    expect(intensityOf("clean but a little weird")).toBe("clean"); // asking for clean wins
    expect(intensityOf("a cleaning company")).toBe("modern"); // whole words only
  });
  it("a clean draw never contains the strange pools, and still varies", async () => {
    const { drawSeed, seedBrief } = await import("@/lib/seed");
    const seen = new Set<string>();
    for (let i = 0; i < 60; i++) {
      const c = drawSeed([], "clean"); seen.add(c.movement + c.layout + c.color);
      expect(c.intensity).toBe("clean");
      expect(c.movement + c.layout + c.wildcards.join()).not.toMatch(/airport|signage|terminal|rave|glitch|tarot|arcade|horizontal scroll|sticky ledger|broken grid|upside down|overlaps/i);
      const b = drawSeed([], "bold");
      expect(b.layout).not.toMatch(/horizontal scroll|sticky ledger|single viewport dashboard|broken grid|terminal:|diagonal/); expect(b.wildcards.length).toBe(1); expect(b.wildcards[0]).not.toMatch(/overlaps images|upside down|navigation lives at the bottom/);
    }
    expect(seen.size).toBeGreaterThan(40); // clean is a family of looks, not one template
    const brief = seedBrief(drawSeed([], "clean"), false);
    expect(brief).toContain("CLEAN"); expect(brief).toContain("fixed side rails"); expect(brief).toContain("reachable by normal vertical scrolling");
    const modern = seedBrief(drawSeed(), false), all = Array.from({ length: 60 }, () => drawSeed());
    expect(all.every((x) => x.intensity === "modern")).toBe(true); expect(new Set(all.map((x) => x.movement + x.color)).size).toBeGreaterThan(20); // the standard still varies
    expect(all.map((x) => JSON.stringify(x)).join(" ")).not.toMatch(/picture book|cut paper|tarot|manuscript|zine|woodblock|seed packet/i); // no themes are drawn by default
    expect(modern).toContain("SIGNATURE IDENTITY"); expect(modern).not.toMatch(/pure white with/); expect(modern).toContain("The customer decides the style"); expect(modern).toContain("never from this reference"); expect(modern).toContain("60 frames per second");
    for (const level of ["modern", "bold", "wild"] as const) expect(seedBrief(drawSeed([], level), false)).toContain("old school 1994 computer"); // a style in the request always wins
    expect(seedBrief(drawSeed([], "wild"), false)).toContain("go all the way"); expect(seedBrief(drawSeed([], "bold"), false)).toContain("distinctive AND usable");
  });
});

describe("token index", () => {
  it("rebuilds holders, trades and price from raw chain logs", async () => {
    const { applyLogs, holdersView, tradesView, chartView } = await import("@/lib/indexer");
    const T = "0x" + "aa".repeat(20), C = "0x" + "cc".repeat(20), A = "0x" + "a1".repeat(20), B = "0x" + "b2".repeat(20);
    const pad = (a: string) => ("0x" + "0".repeat(24) + a.slice(2)) as `0x${string}`, w = (n: bigint) => n.toString(16).padStart(64, "0");
    const TR = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef", BUY = "0xec36bf571f136799e8dc0b0b8bea4b04d8bd3d43de838aab0d5fc21d4cbfc455", SELL = "0x8113d738abdcb6b38357e9d53a54a7157861a09031b453651f0fe7fe151f59df";
    const E = 10n ** 18n; let i = 0;
    const transfer = (b: number, from: string, to: string, n: bigint) => ({ address: T, topics: [TR, pad(from), pad(to)] as any, data: ("0x" + w(n)) as `0x${string}`, blockNumber: BigInt(b), transactionHash: ("0x" + String(b).padStart(64, "0")) as `0x${string}`, logIndex: i++ });
    const trade = (b: number, buy: boolean, who: string, eth: bigint, tok: bigint) => ({ address: C, topics: [buy ? BUY : SELL, pad(who), pad(who)] as any, data: ("0x" + (buy ? w(eth) + w(tok) : w(tok) + w(eth)) + w(0n) + w(0n)) as `0x${string}`, blockNumber: BigInt(b), transactionHash: ("0x" + String(b).padStart(64, "0")) as `0x${string}`, logIndex: i++ });
    const logs = [
      transfer(100, "0x" + "0".repeat(40), C, 1_000_000_000n * E), // mint to the curve
      transfer(110, C, A, 10_000_000n * E), trade(110, true, A, E / 100n, 10_000_000n * E), // A buys 10M for 0.01 ETH
      transfer(120, C, B, 5_000_000n * E), trade(120, true, B, E / 100n, 5_000_000n * E), // B buys 5M for 0.01 ETH: the price doubled
      transfer(9120, A, C, 10_000_000n * E), trade(9120, false, A, E / 200n, 10_000_000n * E), // A sells everything, much later
      { address: "0x" + "ee".repeat(20), topics: [TR, pad(A), pad(B)] as any, data: ("0x" + w(E)) as `0x${string}`, blockNumber: 130n, transactionHash: "0x00" as `0x${string}`, logIndex: i++ }, // another token: ignored
    ];
    const start = { token: T, curve: C, from: 100, cursor: 99, cursorTime: 0, updatedAt: 0, complete: false, trades: [], points: [], balances: {}, totals: { buys: 0, sells: 0, volume: "0" } };
    const ix = applyLogs(start, logs.reverse(), (b) => 1_000_000 + Number(b) - 100); // order of arrival must not matter
    expect(Object.values(ix.balances).reduce((s, v) => s + BigInt(v), 0n)).toBe(1_000_000_000n * E); // nothing created or lost
    expect(ix.balances[A]).toBeUndefined(); // sold out: no longer a holder
    const h = holdersView(ix, 5);
    expect(h.count).toBe(1); expect(h.top[0]).toMatchObject({ wallet: C, label: "Bonding curve", share: 99.5 }); expect(h.top[1]).toMatchObject({ wallet: B, balance: 5_000_000, share: 0.5 });
    expect(ix.totals).toEqual({ buys: 2, sells: 1, volume: (E / 100n + E / 100n + E / 200n).toString() });
    const tr = tradesView(ix, 10);
    expect(tr.map((t) => t.kind)).toEqual(["sell", "buy", "buy"]); expect(tr[1]).toMatchObject({ wallet: B, eth: 0.01, tokens: 5_000_000 }); expect(tr[1].price).toBeCloseTo(2e-9, 15);
    expect(ix.points.length).toBe(2); expect(ix.points[0]).toMatchObject({ n: 2, v: 0.02 }); expect(ix.points[0].o).toBeCloseTo(1e-9, 15); expect(ix.points[0].c).toBeCloseTo(2e-9, 15);
    const ch = chartView(ix, 1_000_000 + 9100);
    expect(ch.trades24h).toBe(3); expect(ch.changeSince).toBe("launch"); expect(ch.change).toBeCloseTo(-75, 5); // 2e-9 to 0.5e-9
    // Applying the next chunk continues from the stored state.
    const more = applyLogs(ix, [transfer(9200, C, A, 1n * E), trade(9200, true, A, 1n, 1n * E)], (b) => 1_000_000 + Number(b) - 100);
    expect(more.totals.buys).toBe(3); expect(more.balances[A]).toBe(E.toString());
  });
});

import { ENGINE_PATH, ENGINE_RUNTIME, ENGINE_DOCS, usesEngine } from "@/lib/engine";
import { composePreview as previewOf, validateFiles as checkFiles } from "@/lib/validate";
describe("game engine", () => {
  const page = (body: string) => `<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width"><title>Game</title></head><body><main><h1>T</h1>${body}</main></body></html>`;
  const site = { "index.html": page(`<a href="play.html">Play</a>${"x".repeat(200)}`), [ENGINE_PATH]: ENGINE_RUNTIME };
  it("is one file without em dashes, and the docs name only what it accepts", () => {
    expect(ENGINE_RUNTIME.length).toBeGreaterThan(80000); expect(ENGINE_RUNTIME).toContain("export function createGame"); expect(ENGINE_RUNTIME + ENGINE_DOCS).not.toContain("—");
    for (const list of [/"(strike|bolt|volley|nova|meteor|heal|shield|dash)"/g, /"(humanoid|brute|imp|quadruped|spider|slime|bat|wisp|serpent|dragon)"/g, /"(island|city|arena|deathmatch)"/g, /"(village|ruins|camp|tower|shrine|portal|arena)"/g, /"(burn|poison|freeze|stun|leech)"/g, /"(oak|pine|palm|dead|mushroom|crystal|cactus)"/g])
      for (const m of ENGINE_DOCS.matchAll(list)) expect(ENGINE_RUNTIME).toContain(`"${m[1]}"`);
    for (const m of ENGINE_DOCS.matchAll(/game\.(\w+)\(/g)) expect(ENGINE_RUNTIME).toMatch(new RegExp(`\\b${m[1]}\\b`)); // every documented call exists
    expect(usesEngine("voxel")).toBe(true); expect(usesEngine("custom")).toBe(false); expect(usesEngine(undefined)).toBe(false);
  });
  it("checks that the page and the game file really start the engine", () => {
    const good = { ...site, "play.html": page(`<div id="game"></div><div data-start><button data-play>Play</button></div><script type="module" src="assets/js/game.js"></script>${"x".repeat(200)}`), "assets/js/game.js": `import { createGame } from "./promis-game.js";\nconst game = createGame({ title: "T", style: "voxel" });` };
    expect(checkFiles(good, null).filter((f) => f.severity === "error")).toEqual([]);
    const bad = { ...good, "play.html": page(`<canvas></canvas><script src="assets/js/game.js"></script>${"x".repeat(200)}`), "assets/js/game.js": `import * as THREE from "https://unpkg.com/three";\nloop();` };
    const errs = checkFiles(bad, null).filter((f) => f.severity === "error").map((f) => f.message).join(" | ");
    expect(errs).toContain('id="game"'); expect(errs).toContain("data-play"); expect(errs).toContain("type=\"module\""); expect(errs).toContain("createGame"); expect(errs).toContain("other libraries");
  });
  it("lets the preview resolve the engine import", () => {
    const html = previewOf({ ...site, "play.html": page(`<div id="game"></div><script type="module" src="assets/js/game.js"></script>`), "assets/js/game.js": `import { createGame } from "./promis-game.js";\ncreateGame({});` }, undefined, "play.html");
    const j = JSON.parse(/<script type="application\/json" id="pk-mod-0">([\s\S]*?)<\/script>/.exec(html)![1]) as { entry: string; files: Record<string, string> }; /* the engine travels with the game and gets a short blob: address in the frame (a data: URL of 3.4 MB made every stack trace 3.4 MB) */
    expect(j.entry).toBe("assets/js/game.js"); expect(j.files["assets/js/promis-game.js"]).toBe(ENGINE_RUNTIME); expect(html).not.toContain("data:text/javascript");
  });
});

import { roomStep, roomCall } from "@/lib/rooms";
describe("game rooms", () => {
  const a = { id: "aaaaaaaaaaaa", name: "Ann" }, b = { id: "bbbbbbbbbbbb", name: "Bo" };
  it("introduces players and passes each message once", () => {
    let r = roomStep(null, a, [], 1000); expect(r.peers).toEqual([]);
    r = roomStep(r.doc, b, [{ to: a.id, d: "offer" }, { to: "cccccccccccc", d: "nobody" }], 2000); expect(r.peers).toEqual([{ id: a.id, name: "Ann" }]); expect(r.doc.msgs.length).toBe(1); // a message to someone who is not there is dropped
    r = roomStep(r.doc, a, [{ to: b.id, d: "answer" }], 3000); expect(r.msgs).toEqual([{ from: b.id, d: "offer" }]); expect(r.peers).toEqual([{ id: b.id, name: "Bo" }]);
    const again = roomStep(r.doc, a, [], 3500); expect(again.msgs).toEqual([]); // delivered once
    r = roomStep(r.doc, b, [], 4000); expect(r.msgs).toEqual([{ from: a.id, d: "answer" }]);
    expect(roomStep(r.doc, a, [], 4000 + 31000).peers).toEqual([]); // a player who stops answering is gone after half a minute
    expect(roomStep(r.doc, a, [], 4500, true).doc.peers[a.id]).toBeUndefined();
  });
  it("fills a room and continues in the next one", async () => {
    const pid = "test_rooms_" + Date.now(), id = (n: number) => n.toString(16).padStart(12, "0");
    const r1 = await roomCall(pid, { room: "world", id: id(1), name: "One", max: 2 }), r2 = await roomCall(pid, { room: "world", id: id(2), name: "Two", max: 2 }), r3 = await roomCall(pid, { room: "world", id: id(3), name: "Three", max: 2 });
    expect([r1.body.room, r2.body.room, r3.body.room]).toEqual(["world", "world", "world-2"]); expect(r2.body.peers).toEqual([{ id: id(1), name: "One" }]);
    expect((await roomCall(pid, { room: "world", id: id(1), name: "One", max: 2 })).body.room).toBe("world"); // whoever is inside stays inside
    expect((await roomCall(pid, { room: "World!", id: id(4) })).status).toBe(400); expect((await roomCall(pid, { room: "world", id: "nope" })).status).toBe(400);
    expect((await roomCall(pid, { room: "world", id: id(1), name: "<b>x</b>", send: [{ to: id(2), d: "x".repeat(13000) }] })).body.peers).toEqual([{ id: id(2), name: "Two" }]);
    expect((await roomCall(pid, { room: "world", id: id(2), name: "Two", max: 2 })).body.msgs).toEqual([]); // an oversized message is not carried
  });
});

it("every project is named on its own: obvious and taken names are sent back", async () => {
  const { namingBrief, nameProblem } = await import("../src/lib/seed");
  expect(namingBrief(["Tidepool", "Mirra"])).toContain("Tidepool");
  expect(nameProblem("Tidepool", "create a liquidity project", ["Tidepool"])).toMatch(/already used/);
  expect(nameProblem("FlowSwap", "create a liquidity project")).toMatch(/first word/);
  expect(nameProblem("Kaimana", "create a liquidity project", ["Tidepool"])).toBeNull();
  expect(nameProblem("Tidepool", "make a liquidity site called Tidepool")).toBeNull();
});

it("a revision can be answered with edits, and anything unclean falls back to a full write", async () => {
  const { applyEdits } = await import("../src/lib/pipeline");
  const file = "<h1>Tide</h1>\n<p class=\"a\">one</p>\n<p class=\"b\">two</p>\n";
  expect(applyEdits(file, "<<<<<<< SEARCH\n<h1>Tide</h1>\n=======\n<h1>Orla</h1>\n>>>>>>> REPLACE\n<<<<<<< SEARCH\n<p class=\"b\">two</p>\n=======\n>>>>>>> REPLACE")).toBe("<h1>Orla</h1>\n<p class=\"a\">one</p>\n\n");
  expect(applyEdits(file, "<h1>Orla</h1>")).toBeNull(); // a whole file, not edits
  expect(applyEdits(file, "<<<<<<< SEARCH\n<p\n=======\n<div\n>>>>>>> REPLACE")).toBeNull(); // matches twice
  expect(applyEdits(file, "<<<<<<< SEARCH\nmissing\n=======\nx\n>>>>>>> REPLACE")).toBeNull();
  expect(applyEdits(file, "Because the title changed:\n<<<<<<< SEARCH\n<h1>Tide</h1>\n=======\n<h1>Orla</h1>\n>>>>>>> REPLACE\nand some chatter")).toBe("<h1>Orla</h1>\n<p class=\"a\">one</p>\n<p class=\"b\">two</p>\n"); // words around the blocks are never part of the file
});

it("a game shows its world while the rest is still being written", async () => {
  const { growingGame, partsOf } = await import("../src/lib/growing");
  const head = 'import { createGame } from "./promis-game.js";\nconst game = createGame({ mount: "#game", title: "Orla {x}", style: "adventure", seed: 7,\n  world: { size: 160, look: "golden", biomes: { vale: { name: "The Vale", ground: "#5a8" } }, landmarks: [{ id: "v", type: "village", name: "A } village" }] },\n';
  expect(growingGame(head.slice(0, 200))).toBeNull(); // the world is not whole yet
  const one = growingGame(head + '  player: { name: "Wiz", hp: 1')!; expect(one.stage).toBe(1); expect(one.source).toContain('look: "golden"'); expect(one.source).toContain("showcase: true"); expect(one.source).not.toContain("Wiz");
  const two = growingGame(head + '  player: { name: "Wiz", hp: 100 },\n  weapons: { staff: { kind: "staff" } },\n  monsters: { boar: { name: "Bo')!; expect(two.stage).toBe(2); expect(two.source).toContain("Wiz"); expect(two.source).not.toContain("boar");
  const three = growingGame(head + '  player: { name: "Wiz" },\n  monsters: { boar: { name: "Boar" } },\n  npcs: [')!; expect(three.stage).toBe(3); expect(three.source).toContain("Boar");
  expect(partsOf(head).title).toBe('"Orla {x}"');
  expect(() => new Function(three.source.replace(/^import[^\n]*\n/, "const createGame = () => {};\n"))).not.toThrow(); // what it writes is valid code
});
