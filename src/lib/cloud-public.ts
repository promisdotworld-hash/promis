/** Types and pure helpers of Promis Cloud that are safe to import anywhere (no server only modules). */
export type Access = "anyone" | "wallet" | "holders" | "owner";
export interface FieldDef { name: string; type: "text" | "number" | "boolean"; max?: number; required?: boolean }
export interface Collection { name: string; read: "public" | "wallet" | "owner"; write: Access; fields: FieldDef[]; unique?: boolean; keep?: "latest" | "highest"; rank?: string; minTokens?: number }
export interface AiConfig { enabled: boolean; name: string; persona: string; knowledge: string; market?: boolean; source: "promis" | "anthropic" | "openai"; model?: string; access: Access; minTokens?: number; perVisitorPerHour: number; perDay: number }
/** A trading game with pretend money and real onchain prices. */
export interface LeagueConfig { enabled: boolean; name: string; startCash: number; endsAt: string | null }
export interface CloudConfig { ai: AiConfig; collections: Collection[]; league: LeagueConfig; updatedAt?: string }
export const cloudActive = (c: CloudConfig | null | undefined) => !!c && (c.ai.enabled || c.collections.length > 0 || !!c.league?.enabled);
/** What a page may know about its own backend. No prompts, no limits, no keys. */
export const publicCloud = (c: CloudConfig) => ({ ai: c.ai.enabled ? { name: c.ai.name || "Assistant", access: c.ai.access } : null, collections: c.collections.map((x) => ({ name: x.name, read: x.read, write: x.write, fields: x.fields.map((f) => ({ name: f.name, type: f.type })), rank: x.rank ?? null })), league: c.league?.enabled ? { name: c.league.name || "Trading league", startCash: c.league.startCash, endsAt: c.league.endsAt } : null });
