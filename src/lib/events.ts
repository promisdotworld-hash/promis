import type { ProjectDNA } from "./dna";

export type Phase = "understanding" | "planning" | "creating" | "reviewing" | "completed" | "error";
export type AgentId = "core" | "architect" | "director" | "motion" | "engineer" | "quality";
export type TaskStatus = "queued" | "active" | "done" | "failed" | "skipped";

export interface Finding { severity: "error" | "warn" | "info"; criterion: string; message: string; file?: string }
/** What the check in a real browser found after a build: problems to fix, and the design scores when a judge looked. */
export interface Check { report?: import("./quality").QualityReport; at: string; problems: string[]; overall?: number; scores?: Record<string, number>; game?: { started?: boolean; moved?: number; killed?: boolean | null } | null; ms?: number }
export interface Usage { inputTokens: number; outputTokens: number; credits: number | null }

/** Every event is emitted by real work in the pipeline. Nothing here is decorative. */
export type BuildEvent =
  | { type: "phase"; phase: Phase }
  | { type: "queue"; position: number } // waiting for a free build slot
  | { type: "mode"; mode: "model" | "fallback"; model?: string }
  | { type: "task"; id: string; agent: AgentId; title: string; status: TaskStatus; detail?: string }
  | { type: "message"; text: string }
  | { type: "dna"; dna: ProjectDNA }
  | { type: "file"; path: string; content: string; partial: boolean }
  | { type: "finding"; finding: Finding }
  | { type: "usage"; usage: Usage; reserved: number | null }
  | { type: "saved"; version: number } // the version is stored: anything after this is a bonus check
  | { type: "done"; version: number; summary: string; check?: Check; costUsd?: number | null; seconds?: number }
  | { type: "error"; message: string; refunded: boolean };

export const AGENTS: Record<AgentId, { name: string; role: string }> = {
  core: { name: "Promis", role: "Orchestration" },
  architect: { name: "Product Architect", role: "Scope, structure, Project DNA" },
  director: { name: "Creative Director", role: "Art direction, identity" },
  motion: { name: "Motion Designer", role: "Signature visual, 3D, animation" },
  engineer: { name: "Engineering", role: "Structure, styling, interaction" },
  quality: { name: "Quality", role: "Validation, accessibility" },
};
