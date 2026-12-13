import { repairList } from "@/lib/creation/tool-repair";
/** Thin provider client. The pipeline only depends on the two functions below, so the provider is replaceable. */
export interface ModelUsage { inputTokens: number; outputTokens: number; cacheWriteTokens?: number; cacheReadTokens?: number; /** server-side web searches (front AI): $0.01 each */ webSearches?: number }
/** One request to the provider. Every call is metered so cost can be traced to the exact step that caused it. */
export interface ModelCall { label: string; model: string; inputTokens: number; outputTokens: number; cacheWriteTokens?: number; cacheReadTokens?: number; retries?: number; ms: number; ok: boolean; at: string; estimated?: boolean; webSearches?: number }
export interface Meter { label: string; sink: ModelCall[] }
const record = (m: Meter | undefined, t0: number, u: ModelUsage, ok: boolean, estimated = false, retries = 0, model?: string) => { if (m) m.sink.push({ label: m.label, model: model ?? modelName(), inputTokens: u.inputTokens, outputTokens: u.outputTokens, ...(u.cacheWriteTokens ? { cacheWriteTokens: u.cacheWriteTokens } : {}), ...(u.cacheReadTokens ? { cacheReadTokens: u.cacheReadTokens } : {}), ...(retries ? { retries } : {}), ...(u.webSearches ? { webSearches: u.webSearches } : {}), ms: Date.now() - t0, ok, at: new Date(t0).toISOString(), ...(estimated ? { estimated } : {}) }); };
const URL = "https://api.anthropic.com/v1/messages";
export const modelName = () => process.env.CORE_MODEL || "claude-sonnet-5-5";
export const hasModel = () => !!process.env.ANTHROPIC_API_KEY || (/^gpt-|^o\d/.test(modelName()) && !!process.env.OPENAI_API_KEY);
/** The small, fast model for many short calls (people in a world talking back). */
export const talkModelName = () => process.env.TALK_MODEL || "claude-haiku-5-5";

const headers = () => ({ "content-type": "application/json", "x-api-key": process.env.ANTHROPIC_API_KEY!, "anthropic-version": "2023-06-01" });

// ---- staying inside the provider's limits ----
// A fixed number of requests in flight per instance, and patient retries when the provider says slow down or is briefly unavailable.
const MAX_INFLIGHT = Math.max(1, Number(process.env.PROMIS_MODEL_CONCURRENCY) || 8);
let inflight = 0; const waiting: (() => void)[] = [];
async function slot<T>(fn: () => Promise<T>): Promise<T> {
  if (inflight >= MAX_INFLIGHT) await new Promise<void>((r) => waiting.push(r));
  inflight++;
  try { return await fn(); } finally { inflight--; waiting.shift()?.(); }
}
const RETRYABLE = new Set([408, 409, 429, 500, 502, 503, 504, 529]);
const pause = (ms: number, signal?: AbortSignal) => new Promise<void>((resolve, reject) => { if (signal?.aborted) return reject(new Error("Build canceled")); const t = setTimeout(resolve, ms); signal?.addEventListener("abort", () => { clearTimeout(t); reject(new Error("Build canceled")); }, { once: true }); });
export const backoffMs = (attempt: number, retryAfter: string | null) => { const ra = Number(retryAfter); return ra > 0 ? Math.min(ra * 1000, 60000) : Math.min(30000, 1000 * 2 ** attempt) * (0.6 + Math.random() * 0.8); };
/** POST to the provider with retries. Returns the final response and how many retries it took. */
async function post(body: unknown, signal?: AbortSignal, to?: { url: string; headers: Record<string, string> }): Promise<{ res: Response; retries: number }> {
  const MAX = 5;
  for (let attempt = 0; ; attempt++) {
    let res: Response | null = null;
    try { res = await slot(() => fetch(to?.url ?? URL, { method: "POST", headers: to?.headers ?? headers(), signal, body: JSON.stringify(body) })); }
    catch (e) { if (signal?.aborted || attempt >= MAX) throw e; } // network error: retry
    if (res && (!RETRYABLE.has(res.status) || attempt >= MAX)) return { res, retries: attempt };
    try { await res?.body?.cancel(); } catch {}
    await pause(backoffMs(attempt, res?.headers.get("retry-after") ?? null), signal);
  }
}
/** The stable part of a prompt, marked so the provider can reuse it across the files of one build at a fraction of the price. */
const sys = (system: string, shared?: string, cache = true) => (shared ? [{ type: "text", text: shared, ...(cache ? { cache_control: { type: "ephemeral" } } : {}) }, { type: "text", text: system }] : system);
const readUsage = (u: any, usage: ModelUsage) => { // eslint-disable-line @typescript-eslint/no-explicit-any
  usage.inputTokens += u?.input_tokens ?? 0;
  if (u?.cache_creation_input_tokens) usage.cacheWriteTokens = (usage.cacheWriteTokens ?? 0) + u.cache_creation_input_tokens;
  if (u?.cache_read_input_tokens) usage.cacheReadTokens = (usage.cacheReadTokens ?? 0) + u.cache_read_input_tokens;
};


// ---- the OpenAI path (12 Dec 2026, the owner: "byt modell så vi testar göra världarna med den") ----
// CORE_MODEL (or a call's own model) starting with "gpt-" sends that call to OpenAI's Responses API with OPENAI_API_KEY. Same four functions,
// same answers, same metering: the pipeline does not know which provider answered. The tool is forced as a function call; web search is
// OpenAI's own tool. Reasoning effort is PROMIS_REASONING (low, medium, high; medium when unset); reasoning tokens share the output budget,
// so the budget is raised to leave room for them.
const OA_URL = "https://api.openai.com/v1/responses";
export const isOpenAI = (model: string | undefined) => /^gpt-|^o\d/.test(String(model ?? ""));
/** When OpenAI does not answer (down, refused, timed out, no usable answer), the same call goes to this model instead, if its key is set. */
export const fallbackModel = () => (process.env.ANTHROPIC_API_KEY ? process.env.PROMIS_FALLBACK_MODEL || "claude-opus-5-5" : null);
const canFallBack = (e: unknown, signal?: AbortSignal) => !signal?.aborted && !/canceled/i.test(String((e as Error)?.message ?? e)) && !!fallbackModel();
const fellBack = (e: unknown) => console.warn(`[model] OpenAI did not answer (${String((e as { detail?: string; message?: string })?.detail ?? (e as Error)?.message ?? e).slice(0, 160)}): using ${fallbackModel()}`);
const oaHeaders = () => ({ "content-type": "application/json", authorization: `Bearer ${process.env.OPENAI_API_KEY ?? ""}` });
const oaEffort = () => (["low", "medium", "high", "xhigh", "max"].includes(String(process.env.PROMIS_REASONING)) ? String(process.env.PROMIS_REASONING) : "medium");
const oaBudget = (n: number | undefined, base: number) => Math.max(16000, (n ?? base) * 3);
type OaItem = { type: string; name?: string; arguments?: string; content?: { type: string; text?: string; annotations?: { type: string; url?: string }[] }[]; status?: string };
async function oaSend(body: Record<string, unknown>, usage: ModelUsage, signal?: AbortSignal): Promise<{ j: { output?: OaItem[]; status?: string; incomplete_details?: { reason?: string } }; retries: number }> {
  if (!process.env.OPENAI_API_KEY) down("401 no OpenAI key set (OPENAI_API_KEY)");
  const sent = await post(body, signal, { url: OA_URL, headers: oaHeaders() }); if (!sent.res.ok) await fail(sent.res);
  const j = await sent.res.json(); const u = j?.usage ?? {}; usage.inputTokens += u.input_tokens ?? 0; usage.outputTokens += u.output_tokens ?? 0; const cached = u.input_tokens_details?.cached_tokens ?? 0; if (cached) usage.cacheReadTokens = (usage.cacheReadTokens ?? 0) + cached;
  return { j, retries: sent.retries };
}
const oaInput = (user: string, images?: { mediaType: string; data: string }[]) => [{ role: "user", content: [...(images ?? []).map((i) => ({ type: "input_image", image_url: `data:${i.mediaType};base64,${i.data}` })), { type: "input_text", text: user }] }];
const oaFn = (tool: { name: string; description: string; input_schema: object }) => ({ type: "function", name: tool.name, description: tool.description, parameters: tool.input_schema, strict: false });
const oaText = (out: OaItem[] | undefined) => (out ?? []).filter((o) => o.type === "message").flatMap((o) => (o.content ?? []).filter((c) => c.type === "output_text").map((c) => c.text ?? "")).join("");
const oaCut = (j: { status?: string; incomplete_details?: { reason?: string } }) => j.status === "incomplete" && /max_output_tokens/.test(String(j.incomplete_details?.reason));
async function oaCallTool<T>(opts: { system: string; user: string; images?: { mediaType: "image/jpeg" | "image/png"; data: string }[]; tool: { name: string; description: string; input_schema: object }; maxTokens?: number; signal?: AbortSignal; meter?: Meter; model?: string; search?: { maxUses: number } | null }): Promise<{ input: T; usage: ModelUsage; searches: number; sources: string[] }> {
  const usage: ModelUsage = { inputTokens: 0, outputTokens: 0 }, model = opts.model ?? modelName(), t0 = Date.now(), sources: string[] = []; let ok = false, retries = 0, searches = 0;
  try {
    const search = !!(opts.search && opts.search.maxUses > 0), tools: object[] = [oaFn(opts.tool), ...(search ? [{ type: "web_search" }] : [])];
    for (let attempt = 0; attempt < 2; attempt++) {
      const { j, retries: r } = await oaSend({ model, instructions: `${opts.system}\n\nAnswer only by calling the ${opts.tool.name} function.`, input: oaInput(attempt ? `${opts.user}\n\nCall the ${opts.tool.name} function now.` : opts.user, opts.images), tools, tool_choice: search ? "required" : { type: "function", name: opts.tool.name }, max_output_tokens: oaBudget(opts.maxTokens, 3000), reasoning: { effort: oaEffort() } }, usage, opts.signal); retries += r;
      const out = j.output ?? []; searches += out.filter((o) => o.type === "web_search_call").length; usage.webSearches = searches || undefined;
      for (const o of out) for (const c of o.content ?? []) for (const a of c.annotations ?? []) if (a.type === "url_citation" && a.url && !sources.includes(a.url)) sources.push(a.url);
      const call = out.find((o) => o.type === "function_call" && o.name === opts.tool.name);
      if (call) { let input: unknown; try { input = JSON.parse(call.arguments ?? "{}"); } catch { throw new Error(oaCut(j) ? "Model ran out of output tokens: the answer was cut off" : "Model returned broken structured output"); } ok = true; return { input: repair(input, opts.tool.input_schema) as T, usage, searches, sources }; }
      if (oaCut(j)) throw new Error("Model ran out of output tokens before producing structured output");
    }
    throw new Error("Model returned no structured output");
  } finally { record(opts.meter, t0, usage, ok, false, retries, model); }
}
async function oaStreamText(opts: { system: string; shared?: string; onFirst?: () => void; user: string; images?: { mediaType: "image/jpeg" | "image/png"; data: string }[]; maxTokens?: number; signal?: AbortSignal; onDelta?: (text: string) => void; meter?: Meter }): Promise<{ text: string; usage: ModelUsage; truncated: boolean }> {
  const usage: ModelUsage = { inputTokens: 0, outputTokens: 0 }, model = modelName(), t0 = Date.now(); let ok = false, retries = 0;
  try {
    const { j, retries: r } = await oaSend({ model, instructions: opts.shared ? `${opts.shared}\n\n${opts.system}` : opts.system, input: oaInput(opts.user, opts.images), max_output_tokens: oaBudget(opts.maxTokens, 12000), reasoning: { effort: oaEffort() } }, usage, opts.signal); retries = r;
    const text = oaText(j.output); opts.onFirst?.(); if (text) opts.onDelta?.(text); ok = true; return { text, usage, truncated: oaCut(j) };
  } finally { record(opts.meter, t0, usage, ok, false, retries, model); opts.onFirst?.(); }
}

/** What a person sees when the model provider fails. The real reason (billing, keys, limits) goes to the server log, never to a user. */
export const MODEL_DOWN = "Promis could not reach its AI model just now. Try again in a few minutes";
/** FIX-CODER: why the provider refused, read off its answer. credit and auth never get better by trying again; rate and outage may. */
export type ProviderKind = "credit" | "auth" | "rate" | "outage" | "other";
export function providerKind(detail: string): ProviderKind {
  const d = String(detail || "").toLowerCase();
  if (/credit balance|billing|insufficient.{0,12}(credit|fund|quota)|payment required|\b402\b/.test(d)) return "credit";
  if (/^40[13]\b|authentication|invalid.{0,6}(x-api-key|api key)|permission|not allowed to|unauthori[sz]ed|no api key/.test(d)) return "auth";
  if (/^429\b|rate.?limit|too many requests/.test(d)) return "rate";
  if (/^5\d\d\b|overloaded|unavailable|timed? ?out|econnreset|fetch failed|network/.test(d)) return "outage";
  return "other";
}
export const fatalProvider = (k: ProviderKind | undefined | null): boolean => k === "credit" || k === "auth";
/** The honest line a person sees, by kind; an admin also gets the provider's own words. Never "being updated". */
export function providerNote(kind: ProviderKind, detail: string, admin = false): string {
  /* a person only ever sees Promis: no word of a provider, a key or an account (an admin also gets the raw words, which only the admin sees) */
  const why = kind === "rate" ? "Promis is very busy right now" : kind === "outage" ? "a part of Promis is not answering right now" : "a part of Promis is down right now";
  return `Promis paused this step: ${why}. Nothing is charged for steps that did not run; try again in a few minutes.${admin ? ` (admin: ${kind}, ${String(detail).slice(0, 200)})` : ""}`;
}
export class ModelUnavailable extends Error { detail: string; kind: ProviderKind; constructor(detail: string) { super(MODEL_DOWN); this.name = "ModelUnavailable"; this.detail = detail; this.kind = providerKind(detail); } }
/** FIX-CODER: the last provider refusal in this process, so a step that swallows the error (and falls back) still lets the director stop the build */
let lastFault: { kind: ProviderKind; detail: string; at: number } | null = null;
export const providerFaultSince = (t: number) => (lastFault && lastFault.at >= t ? lastFault : null);
export const providerFaultOf = (e: unknown): { kind: ProviderKind; detail: string } | null => { const x = e as { name?: string; detail?: string; kind?: ProviderKind } | null; return x && (x.name === "ModelUnavailable" || (typeof x.detail === "string" && x.kind)) ? { kind: x.kind ?? providerKind(String(x.detail)), detail: String(x.detail ?? "") } : null; };
const down = (detail: string): never => { console.error(`[model] provider error: ${detail}`); lastFault = { kind: providerKind(detail), detail, at: Date.now() }; throw new ModelUnavailable(detail); };
async function fail(res: Response): Promise<never> {
  let msg = `${res.status}`;
  try { const j = await res.json(); msg = `${res.status} ${j?.error?.message ?? ""}`; } catch {}
  return down(msg.trim());
}

/**
 * Structured output through a tool call. Newer models reject a forced tool_choice, so the tool is offered
 * with tool_choice auto and an explicit instruction; if the model answers in prose we ask once more.
 */
type Schema = { type?: string; properties?: Record<string, Schema>; items?: Schema; required?: string[] };
/**
 * Models sometimes send a nested object or array as a JSON string, or pack the whole answer as a string under the first key,
 * which then fails validation for reasons that have nothing to do with the content. Undo exactly that, guided by the schema.
 */
export function repair(value: unknown, schema: object | undefined): unknown {
  const s = (schema ?? {}) as Schema;
  if (typeof value === "string" && (s.type === "object" || s.type === "array")) {
    const t = value.trim();
    if ((s.type === "object" && t.startsWith("{")) || (s.type === "array" && t.startsWith("["))) { try { return repair(JSON.parse(t), s); } catch { /* FIXPLAN below */ } }
    /* FIXPLAN: a list the model wrote as text with its own tool-call wrappers (<parameter name="0">...) or as JSON pieces */
    if (s.type === "array" && (/<parameter\b/.test(t) || /^[{"[]/.test(t))) { const items = repairList(t); if (items.length) return items.map((x) => repair(x, s.items)); }
    if (s.type === "object" && /<parameter\b/.test(t)) { const items = repairList(t); const o = items.find((x) => x && typeof x === "object" && !Array.isArray(x)); if (o) return repair(o, s); }
    return value;
  }
  if (s.type === "array" && Array.isArray(value)) return value.map((x) => repair(x, s.items));
  if (s.type === "object" && value && typeof value === "object" && !Array.isArray(value) && s.properties) {
    const out: Record<string, unknown> = { ...(value as Record<string, unknown>) };
    for (const [k, sub] of Object.entries(s.properties)) if (k in out) out[k] = repair(out[k], sub);
    // The whole answer nested under one key: lift it up when that is what the keys say.
    const keys = Object.keys(s.properties), missing = (s.required ?? []).filter((k) => !(k in out) || out[k] == null);
    if (missing.length) for (const k of keys) {
      const inner = out[k];
      if (inner && typeof inner === "object" && !Array.isArray(inner) && missing.every((m) => m in (inner as object)) && k in (inner as object)) return repair({ ...out, ...(inner as object) }, s);
    }
    return out;
  }
  return value;
}

export async function callTool<T>(opts: { system: string; user: string; images?: { mediaType: "image/jpeg" | "image/png"; data: string }[]; tool: { name: string; description: string; input_schema: object }; maxTokens?: number; signal?: AbortSignal; meter?: Meter; /** a cheaper model for small, many calls (a person talking) */ model?: string }): Promise<{ input: T; usage: ModelUsage }> {
  if (isOpenAI(opts.model ?? modelName())) { try { const r = await oaCallTool<T>(opts); return { input: r.input, usage: r.usage }; } catch (e) { if (!canFallBack(e, opts.signal)) throw e; fellBack(e); return callTool<T>({ ...opts, model: fallbackModel()! }); } }
  const usage: ModelUsage = { inputTokens: 0, outputTokens: 0 };
  const t0 = Date.now(); let ok = false, retries = 0;
  try {
  const system = `${opts.system}\n\nRespond only by calling the ${opts.tool.name} tool. Do not answer in prose.`;
  for (let attempt = 0; attempt < 2; attempt++) {
    const sent = await post({ model: opts.model ?? modelName(), max_tokens: opts.maxTokens ?? 3000, system, tools: [opts.tool], tool_choice: { type: "auto" }, messages: [{ role: "user", content: ((text: string) => (opts.images?.length ? [...opts.images.map((i) => ({ type: "image", source: { type: "base64", media_type: i.mediaType, data: i.data } })), { type: "text", text }] : text))(attempt ? `${opts.user}\n\nCall the ${opts.tool.name} tool now.` : opts.user) }] }, opts.signal);
    const res = sent.res; retries += sent.retries;
    if (!res.ok) await fail(res);
    const j = await res.json();
    readUsage(j.usage, usage); usage.outputTokens += j.usage?.output_tokens ?? 0;
    const block = (j.content ?? []).find((b: { type: string }) => b.type === "tool_use");
    if (block) { ok = true; return { input: repair(block.input, opts.tool.input_schema) as T, usage }; }
    if (j.stop_reason === "max_tokens") throw new Error("Model ran out of output tokens before producing structured output");
  }
  throw new Error("Model returned no structured output");
  } finally { record(opts.meter, t0, usage, ok, false, retries, opts.model); }
}

/** Streaming text completion. onDelta receives the accumulated text so far. */
export async function streamText(opts: { system: string; /** Identical across the files of a build: cached by the provider. */ shared?: string; /** Called when the first bytes arrive, which is when the cached prefix becomes usable by other requests. */ onFirst?: () => void; user: string; /** another model than CORE_MODEL (the fallback) */ model?: string; /** pictures sent before the words (free mode: the game as it ran) */ images?: { mediaType: "image/jpeg" | "image/png"; data: string }[]; maxTokens?: number; signal?: AbortSignal; onDelta?: (text: string) => void; meter?: Meter }): Promise<{ text: string; usage: ModelUsage; truncated: boolean }> {
  if (isOpenAI(opts.model ?? modelName())) { try { return await oaStreamText(opts); } catch (e) { if (!canFallBack(e, opts.signal)) throw e; fellBack(e); return streamText({ ...opts, model: fallbackModel()! }); } }
  const t0 = Date.now(); let ok = false, final = false, text = "", retries = 0;
  const usage: ModelUsage = { inputTokens: 0, outputTokens: 0 };
  try {
  // File writing follows a detailed brief, so extended thinking is switched off: it is faster and the whole token budget goes to the file.
  // Models that do not accept the option get the same request without it.
  const send = async (thinking: boolean, cache: boolean) => {
    const sent = await post({ model: opts.model ?? modelName(), max_tokens: opts.maxTokens ?? 12000, stream: true, ...(thinking ? {} : { thinking: { type: "between_tools" } }), system: sys(opts.system, opts.shared, cache), messages: [{ role: "user", content: opts.images?.length ? [...opts.images.map((i) => ({ type: "image", source: { type: "base64", media_type: i.mediaType, data: i.data } })), { type: "text", text: opts.user }] : opts.user }] }, opts.signal);
    retries += sent.retries; return sent.res;
  };
  let res = await send(false, true);
  if (res.status === 400) res = await send(true, true); // the thinking option is not accepted by every model
  if (res.status === 400 && opts.shared) res = await send(true, false); // nor is the cache marker: the same prompt works without it
  if (!res.ok || !res.body) await fail(res);
  const reader = res.body!.getReader();
  const dec = new TextDecoder();
  let buf = "", truncated = false;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    const lines = buf.split("\n");
    buf = lines.pop() ?? "";
    for (const line of lines) {
      if (!line.startsWith("data:")) continue;
      let ev: any; // eslint-disable-line @typescript-eslint/no-explicit-any
      try { ev = JSON.parse(line.slice(5)); } catch { continue; }
      if (ev.type === "message_start") { readUsage(ev.message?.usage, usage); opts.onFirst?.(); }
      else if (ev.type === "content_block_delta" && ev.delta?.type === "text_delta") { text += ev.delta.text; opts.onDelta?.(text); }
      else if (ev.type === "message_delta") { final = true; usage.outputTokens = ev.usage?.output_tokens ?? usage.outputTokens; if (ev.delta?.stop_reason === "max_tokens") truncated = true; }
      else if (ev.type === "error") down(ev.error?.message ?? "stream error");
    }
  }
  ok = true;
  return { text, usage, truncated };
  } finally {
    // A canceled or failed stream is still billed for what was produced. Without a final count, estimate it from the text.
    const est = !final && text.length > 0; if (est) usage.outputTokens = Math.ceil(text.length / 3.3);
    record(opts.meter, t0, usage, ok, est, retries, opts.model); opts.onFirst?.();
  }
}

/** CODERSPEED: a structured answer streamed, with the model's thinking turned off. Live on 37 the coder's model spent all 13000 output
    tokens thinking (no tool call, 112 s, then our abort): the default thinking of this model eats the whole budget on a long brief.
    With thinking off the same brief gives the tool answer in about 50 s. Streaming keeps a long answer alive (no idle cut) and lets the
    caller see how far it got. A model that does not take the option gets the same request without it. */
export async function callToolStream<T>(opts: { system: string; user: string; tool: { name: string; description: string; input_schema: object }; maxTokens?: number; signal?: AbortSignal; meter?: Meter; model?: string; onProgress?: (chars: number) => void }): Promise<{ input: T; usage: ModelUsage; truncated: boolean; ms: number; firstMs: number }> {
  if (isOpenAI(opts.model ?? modelName())) { const t1 = Date.now(); try { const r = await oaCallTool<T>(opts); opts.onProgress?.(1); return { input: r.input, usage: r.usage, truncated: false, ms: Date.now() - t1, firstMs: Date.now() - t1 }; } catch (e) { if (!canFallBack(e, opts.signal)) throw e; fellBack(e); return callToolStream<T>({ ...opts, model: fallbackModel()! }); } }
  const usage: ModelUsage = { inputTokens: 0, outputTokens: 0 }; const t0 = Date.now(); let ok = false, final = false, retries = 0, json = "", firstMs = 0, truncated = false, inTool = false;
  try {
    const system = `${opts.system}\n\nRespond only by calling the ${opts.tool.name} tool. Do not answer in prose.`;
    const send = async (thinkingOff: boolean) => { const sent = await post({ model: opts.model ?? modelName(), max_tokens: opts.maxTokens ?? 12000, stream: true, ...(thinkingOff ? { thinking: { type: "between_tools" } } : {}), system, tools: [opts.tool], tool_choice: { type: "auto" }, messages: [{ role: "user", content: opts.user }] }, opts.signal); retries += sent.retries; return sent.res; };
    let res = await send(true); if (res.status === 400) res = await send(false);
    if (!res.ok || !res.body) await fail(res);
    const reader = res.body!.getReader(), dec = new TextDecoder(); let buf = "";
    for (;;) { const { done, value } = await reader.read(); if (done) break; buf += dec.decode(value, { stream: true }); const lines = buf.split("\n"); buf = lines.pop() ?? "";
      for (const line of lines) { if (!line.startsWith("data:")) continue; let ev: any; try { ev = JSON.parse(line.slice(5)); } catch { continue; } // eslint-disable-line @typescript-eslint/no-explicit-any
        if (ev.type === "message_start") readUsage(ev.message?.usage, usage);
        else if (ev.type === "content_block_start") inTool = ev.content_block?.type === "tool_use" && !json;
        else if (ev.type === "content_block_delta") { if (!firstMs) firstMs = Date.now() - t0; if (inTool && ev.delta?.type === "input_json_delta") { json += ev.delta.partial_json ?? ""; opts.onProgress?.(json.length); } }
        else if (ev.type === "content_block_stop") inTool = false;
        else if (ev.type === "message_delta") { final = true; usage.outputTokens = ev.usage?.output_tokens ?? usage.outputTokens; if (ev.delta?.stop_reason === "max_tokens") truncated = true; }
        else if (ev.type === "error") down(ev.error?.message ?? "stream error"); } }
    if (!json) throw new Error(truncated ? "Model ran out of output tokens before producing structured output" : "Model returned no structured output");
    let input: unknown; try { input = JSON.parse(json); } catch { throw new Error(truncated ? "Model ran out of output tokens: the answer was cut off" : "Model returned broken structured output"); }
    ok = true; return { input: repair(input, opts.tool.input_schema) as T, usage, truncated, ms: Date.now() - t0, firstMs };
  } finally { if (!final && json) usage.outputTokens = Math.ceil(json.length / 3.3); record(opts.meter, t0, usage, ok, !final && !!json, retries, opts.model); }
}

export const stripFences = (s: string) => s.replace(/^\s*```[a-zA-Z]*\s*\n/, "").replace(/\n```\s*$/, "").trim();

/**
 * Front AI: structured output with web search offered beside the tool. The model may search (server side, at most maxUses)
 * before it answers by calling the tool. A long turn the provider pauses (pause_turn) is sent back unchanged to continue;
 * search results are passed back exactly as they came (their encrypted parts must not be altered). Web fetch is never offered.
 */
export async function callToolSearch<T>(opts: { system: string; user: string; tool: { name: string; description: string; input_schema: object }; maxTokens?: number; signal?: AbortSignal; meter?: Meter; model?: string; search?: { maxUses: number } | null }): Promise<{ input: T; usage: ModelUsage; searches: number; sources: string[] }> {
  if (isOpenAI(opts.model ?? modelName())) { try { return await oaCallTool<T>(opts); } catch (e) { if (!canFallBack(e, opts.signal)) throw e; fellBack(e); return callToolSearch<T>({ ...opts, model: fallbackModel()! }); } }
  const usage: ModelUsage = { inputTokens: 0, outputTokens: 0 }, sources: string[] = [];
  const t0 = Date.now(); let ok = false, retries = 0, searches = 0;
  const tools: object[] = [opts.tool]; if (opts.search && opts.search.maxUses > 0) tools.push({ type: "web_search_20250305", name: "web_search", max_uses: opts.search.maxUses });
  const system = `${opts.system}\n\nAnswer only by calling the ${opts.tool.name} tool. Do not answer in prose.`;
  const messages: { role: "user" | "assistant"; content: unknown }[] = [{ role: "user", content: opts.user }];
  try {
    for (let turn = 0; turn < 5; turn++) {
      const sent = await post({ model: opts.model ?? modelName(), max_tokens: opts.maxTokens ?? 2000, system, tools, tool_choice: { type: "auto" }, messages }, opts.signal);
      const res = sent.res; retries += sent.retries;
      if (!res.ok) await fail(res);
      const j = await res.json();
      readUsage(j.usage, usage); usage.outputTokens += j.usage?.output_tokens ?? 0;
      const n = Number(j.usage?.server_tool_use?.web_search_requests) || 0; searches += n; usage.webSearches = searches;
      const content = (j.content ?? []) as { type: string; name?: string; input?: unknown; content?: unknown }[];
      for (const b of content) if (b.type === "web_search_tool_result" && Array.isArray(b.content)) for (const r of b.content as { type?: string; url?: string }[]) if (r?.url && !sources.includes(r.url)) sources.push(r.url);
      const block = content.find((b) => b.type === "tool_use" && b.name === opts.tool.name);
      if (j.stop_reason === "max_tokens") throw new Error("Model ran out of output tokens before finishing its structured output");
      if (block) { ok = true; return { input: repair(block.input, opts.tool.input_schema) as T, usage, searches, sources }; }
      if (j.stop_reason === "max_tokens") throw new Error("Model ran out of output tokens before producing structured output");
      if (content.length) messages.push({ role: "assistant", content });
      if (j.stop_reason !== "pause_turn") messages.push({ role: "user", content: `Now call the ${opts.tool.name} tool with your answer.` });
    }
    throw new Error("Model returned no structured output");
  } finally { record(opts.meter, t0, usage, ok, false, retries, opts.model); }
}
