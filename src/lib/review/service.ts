/** The review of one project's world, kept with the project: its claims, each round, what went in by itself and what is offered. */
import type { Project } from "@/lib/store";
import type { Blueprint } from "@/lib/visual/blueprint";
import type { Op } from "@/lib/creation/world-agent";
import { callTool, type ModelCall } from "@/lib/anthropic";
import { reviewWorld, MAX_ROUNDS, type Claim, type Review } from "./index";
import { replanLand, stageOwnsLand } from "@/lib/visual/worldscript-plan";
import { scriptOf } from "./eyes";

export interface ReviewDoc { /** LF11: what the world's own game code does, as the last look saw it */ code?: string; words: string; version: number; claims: Claim[]; rounds: Review[]; applied: { round: number; ops: number; job?: string; /** the land was planned again, saved as this version */ land?: number }[]; spentUsd: number; /** the review the server made by itself when the world's models were done: structure only, no pictures, no model call */ pre?: { line: string; met: number; of: number; missing: string[]; at: string } }
export const reviewKey = (project: string) => `review/${project.replace(/[^a-zA-Z0-9_-]/g, "_")}.json`;
export interface Deps {
  getDoc: <T>(k: string) => Promise<T | null>; putDoc: (k: string, v: unknown) => Promise<unknown>;
  /** the world as it stands: its blueprint and the ids of its own models that are finished */
  world: (p: Project) => Promise<{ bp: Blueprint | null; made: string[] }>;
  /** puts free changes into the world through the world assistant's own path (no model asked, no charge); returns the job id */
  applyFree: (p: Project, ops: Op[], line: string) => Promise<string | null>;
  /** saves a world whose land was planned again as a new version (no model asked, no charge, every made model kept); returns the version */
  commitLand?: (p: Project, bp: Blueprint, line: string) => Promise<number | null>;
  /** the blueprints of the creator's other worlds: this one must not be the same map, and a land planned again steers away from them */
  earlier?: (p: Project) => Promise<Blueprint[]>;
  model: boolean; call?: typeof callTool; usdOf: (calls: ModelCall[]) => number; prices?: { thing: number; figure: number };
}
export function reviewView(d: ReviewDoc | null) { const r = d?.rounds[d.rounds.length - 1]; if (!r && d?.pre) return { round: 0, rounds: 0, more: true, met: d.pre.met, of: d.pre.of, score: d.pre.of ? +(d.pre.met / d.pre.of).toFixed(2) : 1, line: d.pre.line, pictures: false, verdicts: [], offered: [], replan: null, applied: [], spentUsd: 0, pre: true, missing: d.pre.missing }; return r ? { round: r.round, rounds: d!.rounds.length, more: d!.rounds.length < MAX_ROUNDS, met: r.met, of: r.of, score: r.score, line: r.line, pictures: r.pictures, verdicts: r.verdicts.map((v) => ({ kind: v.claim.kind, text: v.claim.text, weight: v.claim.weight, state: v.state, evidence: v.evidence, by: v.by })), offered: r.repair.paid, replan: r.repair.replan ?? null, applied: d!.applied, spentUsd: +d!.spentUsd.toFixed(4) } : null; }
/**
 * One round. The first round puts its free fixes in by itself, once; the second only reports and offers. A third is never run: the last one is returned.
 * A world whose version changed for another reason than the reviewer's own fixes starts its review over (the creator changed it).
 */
export async function runReview(project: Project, o: { images?: { mediaType: "image/jpeg" | "image/png"; data: string }[]; restart?: boolean }, deps: Deps, sink: ModelCall[] = []): Promise<{ doc: ReviewDoc; ran: boolean; needsPictures: boolean }> {
  const key = reviewKey(project.id), words = String(project.prompt ?? "").slice(0, 4000); let doc = o.restart ? null : await deps.getDoc<ReviewDoc>(key);
  if (doc && doc.words !== words) doc = null; if (!doc) doc = { words, version: project.current, claims: [], rounds: [], applied: [], spentUsd: 0 };
  const w = await deps.world(project); if (!w.bp) return { doc, ran: false, needsPictures: false };
  /* LF11: the world's own game code came after the last look (live: a cooking game's review, made before its code, still said "cooking, the
     cart and the spirits are missing" and offered to pay for them). A world that has code the review never saw is looked at again from the start. */
  const codeNow = String((w.bp as unknown as { codeSays?: unknown }).codeSays ?? "");
  if (doc.rounds.length && codeNow && doc.code !== codeNow) doc = { words, version: project.current, claims: doc.claims, rounds: [], applied: doc.applied, spentUsd: doc.spentUsd };
  doc.code = codeNow || doc.code;
  if (doc.rounds.length >= MAX_ROUNDS) return { doc, ran: false, needsPictures: false };
  const earlier = deps.earlier ? await deps.earlier(project).catch(() => [] as Blueprint[]) : [], avoid = earlier.map((e) => scriptOf(e)).filter((x): x is NonNullable<ReturnType<typeof scriptOf>> => !!x);
  const { review, claims } = await reviewWorld({ words, bp: w.bp, made: w.made, claims: doc.claims.length ? doc.claims : undefined, images: o.images, earlier, round: doc.rounds.length + 1, sink, call: deps.call, model: deps.model, usdOf: deps.usdOf, prices: deps.prices });
  /* something only a picture can say, and none came: the Lab is asked for them before the round counts */
  const open = review.verdicts.some((v) => v.state === "unknown") && !review.pictures && deps.model && !(o.images && o.images.length);
  doc.claims = claims; doc.spentUsd += review.usd; if (open) { await deps.putDoc(key, doc); return { doc, ran: false, needsPictures: true }; }
  doc.rounds.push(review); doc.version = project.current;
  if (review.round === 1 && review.repair.free.length) { const job = await deps.applyFree(project, review.repair.free, review.line).catch(() => null); doc.applied.push({ round: 1, ops: review.repair.free.length, ...(job ? { job } : {}) }); }
  /* a land that is the wrong land is planned again, once, on the first round, and kept only when the same claims score higher on it */
  if (review.round === 1 && review.repair.replan && deps.commitLand && !stageOwnsLand(w.bp) && !codeNow && !(w.bp as unknown as { gdd?: unknown }).gdd /* FIX-HERO: a world built from its design keeps the design's space */ /* LF11: a world whose own game is written never has its land planned again under that game */) { /* LF8: a stage block owns its land */ try { const next = replanLand({ prompt: words, blueprint: w.bp, avoid }, review.repair.replan), again = (await reviewWorld({ words, bp: next, made: w.made, claims, earlier, round: MAX_ROUNDS, model: false })).review;
      if (again.score > review.score + 0.03) { (next as { quality?: Record<string, unknown> }).quality = { ...((next as { quality?: Record<string, unknown> }).quality ?? {}), critic: "pending" } /* front Q2: a land planned again is looked at once more before it is shown */; const n = await deps.commitLand(project, next, review.line); if (n) doc.applied.push({ round: 1, ops: 0, land: n }); } } catch { /* the land stays as it is: the line already says what is missing */ } }
  await deps.putDoc(key, doc); return { doc, ran: true, needsPictures: false };
}

/** The server's own look at a world when its models are done: what its words claim against what its blueprint holds, with rules only (no model
    call, no pictures, nothing applied). Kept with the review, so a world built with the Lab closed still says how well it matches. */
export async function structuralReview(project: { id: string; prompt?: string; current: number }, bp: Blueprint, made: string[], io: { getDoc: <T>(k: string) => Promise<T | null>; putDoc: (k: string, v: unknown) => Promise<unknown> }, /** the blueprints of the creator's earlier worlds, when the caller has them */ earlier?: Blueprint[]): Promise<NonNullable<ReviewDoc["pre"]>> {
  const key = reviewKey(project.id), words = String(project.prompt ?? "").slice(0, 4000); let doc = await io.getDoc<ReviewDoc>(key).catch(() => null); if (doc && doc.words !== words) doc = null; if (!doc) doc = { words, version: project.current, claims: [], rounds: [], applied: [], spentUsd: 0 };
  const { review } = await reviewWorld({ words, bp, made, round: MAX_ROUNDS, model: false, earlier });
  doc.pre = { line: review.line, met: review.met, of: review.of, missing: review.verdicts.filter((v) => v.state !== "met" && v.state !== "unknown").map((v) => v.claim.text).slice(0, 12), at: new Date().toISOString() };
  await io.putDoc(key, doc); return doc.pre; }
