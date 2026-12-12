import type { Project, Version } from "@/lib/store";
import type { AgentId, Finding, Phase, TaskStatus, Usage } from "@/lib/events";
import type { LedgerEntry } from "@/lib/ledger";

export type View = "preview" | "creation" | "code" | "assets" | "dna" | "versions" | "token" | "contracts" | "cloud" | "hype" | "publish";
export interface Task { id: string; agent: AgentId; title: string; status: TaskStatus; detail?: string }
export interface Live {
  building: boolean; phase: Phase | null; tasks: Task[]; findings: Finding[]; usage: Usage | null; reserved: number | null;
  files: Record<string, string>; writing: string | null; mode: "model" | "fallback" | null; model?: string; error: string | null;
}
export interface AccountView { balance: number; ledger: LedgerEntry[]; budgetCap: number | null; signedIn?: boolean; prices?: { build: number; change: number; redesign: number; advice: number; models?: number; marketing?: number } }
export interface Status { model: { connected: boolean; name?: string }; pricing: "configured" | "unset"; storage: "postgres" | "disk" | "blob" | "unavailable"; auth: string; preview: string }
export type { Project, Version };
export const emptyLive: Live = { building: false, phase: null, tasks: [], findings: [], usage: null, reserved: null, files: {}, writing: null, mode: null, error: null };
