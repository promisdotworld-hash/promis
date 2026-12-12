import { parsePricing } from "./ledger";
import type { ModelCall } from "./anthropic";
import { getWallet, getUser } from "./session";
import { store, newId, storageMode } from "./store";

/**
 * Cost accounting. Every request to the model provider is recorded with its real token counts, grouped into one
 * record per operation (a build, a change, advice, the market scout). Cost in USD is tokens times the provider's
 * list price. Nothing here is estimated except the output of a stream that was cut off before its final count.
 */
export type UsageKind = "build" | "change" | "redesign" | "marketing" | "autofix" | "advice-next" | "advice-hype" | "market" | "site-ai" | "contract" | "review";
export interface UsageRecord {
  id: string; at: string; kind: UsageKind; ok: boolean; error?: string; ms: number;
  owner?: string; projectId?: string; projectName?: string; buildId?: string; note?: string;
  inputTokens: number; outputTokens: number; calls: ModelCall[];
}
export interface Rate { inputPerMTok: number; outputPerMTok: number; cacheWritePerMTok: number; cacheReadPerMTok: number; source: "env" | "list" }

/** Provider list prices in USD per million tokens (platform.claude.com, checked 2026-11-11). CORE_PRICING overrides them. */
const LIST: Record<string, [number, number]> = { "claude-haiku-5-5": [0.1, 0.5] /* prompts up to 100k tokens, as every talk turn is */, "claude-sonnet-5-5": [2, 10], "claude-sonnet-5": [2, 10], "claude-opus-5-5": [4, 20] };
export function rateFor(model: string): Rate | null {
  const env = parsePricing(process.env.CORE_PRICING);
  const l = LIST[model];
  const inP = env ? env.inputPerMTok : l?.[0], outP = env ? env.outputPerMTok : l?.[1];
  // Cached prompt tokens: writing costs 25% more than normal input, reading costs a tenth of it (provider list terms).
  return inP == null || outP == null ? null : { inputPerMTok: inP, outputPerMTok: outP, cacheWritePerMTok: inP * 1.25, cacheReadPerMTok: inP * 0.1, source: env ? "env" : "list" };
}
export const usd = (r: Rate | null, inTok: number, outTok: number, cacheWrite = 0, cacheRead = 0) => (r ? (inTok * r.inputPerMTok + outTok * r.outputPerMTok + cacheWrite * r.cacheWritePerMTok + cacheRead * r.cacheReadPerMTok) / 1e6 : null);
export const callUsd = (c: ModelCall) => { const v = usd(rateFor(c.model), c.inputTokens, c.outputTokens, c.cacheWriteTokens ?? 0, c.cacheReadTokens ?? 0); return v == null ? null : v + (c.webSearches ?? 0) * 0.01; /* front AI: web search is $10 per 1,000 */ };
export const costOf = (_r: Rate | null, calls: ModelCall[]) => { const v = calls.map(callUsd); return v.some((x) => x == null) ? null : v.reduce((n: number, x) => n + (x as number), 0); };
/** What the same calls would have cost with no prompt caching: the saving is the difference. */
export const uncachedUsd = (c: ModelCall) => usd(rateFor(c.model), c.inputTokens + (c.cacheWriteTokens ?? 0) + (c.cacheReadTokens ?? 0), c.outputTokens);

/** Persist one operation. Never throws: accounting must not break the product. */
export async function recordUsage(r: Omit<UsageRecord, "id" | "at" | "inputTokens" | "outputTokens" | "ms"> & { startedAt: number }): Promise<void> {
  if (!r.calls.length || storageMode() === "unavailable") return;
  const { startedAt, ...rest } = r;
  const at = new Date(startedAt);
  const rec: UsageRecord = { ...rest, id: newId("use"), at: at.toISOString(), ms: Date.now() - startedAt, inputTokens: r.calls.reduce((s, c) => s + c.inputTokens + (c.cacheWriteTokens ?? 0) + (c.cacheReadTokens ?? 0), 0), outputTokens: r.calls.reduce((s, c) => s + c.outputTokens, 0) };
  // Zero padded time first, so keys sort chronologically.
  const cost = rec.calls.reduce((n, c) => n + (callUsd(c) ?? 0), 0);
  await import("./accounts").then((m) => m.addSpend(cost)).catch(() => {});
  await store.putUsage(at.toISOString().slice(0, 7), `${at.getTime().toString(36).padStart(9, "0")}_${rec.id}`, rec).catch(() => {});
}

/** Admin access: accounts whose email is in PROMIS_ADMIN_EMAILS, or wallets in PROMIS_ADMIN_WALLETS (kept while wallet accounts are phased out).
 * On a local machine with neither variable, anyone on localhost is the admin. */
export async function isAdmin(): Promise<{ ok: boolean; reason?: string }> {
  const wallets = (process.env.PROMIS_ADMIN_WALLETS ?? "").toLowerCase().split(/[\s,]+/).filter((a) => /^0x[a-f0-9]{40}$/.test(a));
  const emails = (process.env.PROMIS_ADMIN_EMAILS ?? "").toLowerCase().split(/[\s,]+/).filter((a) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(a));
  if (!wallets.length && !emails.length) return process.env.VERCEL ? { ok: false, reason: "PROMIS_ADMIN_EMAILS is not set on this deployment." } : { ok: true };
  const w = await getWallet();
  if (w && wallets.includes(w)) return { ok: true };
  const u = emails.length ? await getUser() : null;
  if (u) { const a = await store.findAccount(u); if (a && a.email && emails.includes(a.email.toLowerCase())) return { ok: true }; }
  return { ok: false, reason: w || u ? "This account is not an admin." : "Sign in with an admin account." };
}
