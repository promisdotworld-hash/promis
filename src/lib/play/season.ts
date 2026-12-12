/* A season's reward pool, modelled: who would get what if seasonal points were turned into an allocation by a rule. Numbers in, numbers
   out. Nothing here pays, mints or promises anything; it exists to see which rules bots and many-account players win before any is chosen. */
import { rng } from "./core";
export interface Population { name: string; /** people (or operators, for bots) */ count: number; /** accounts each one runs */ accounts: number; /** points one account earns on a day it plays: [low, high] */ perDay: [number, number]; /** share of days an account plays, 0 to 1 */ active: number; bot?: boolean; /** what running one account for one day costs its operator, in USD */ costPerAccountDay?: number }
export type Rule = { kind: "linear" } | { kind: "sqrt" } | { kind: "capped"; cap: number } | { kind: "threshold-equal"; min: number };
export interface SeasonInput { pool: number; days: number; populations: Population[]; rule: Rule; /** an assumed value of one unit of the pool in USD, for the bot sums only */ unitUsd?: number; seed?: string }
export interface SeasonResult { emitted: number; accounts: number; gini: number; top1Share: number; top10Share: number; byPopulation: Record<string, { share: number; perPerson: number; perAccount: number }>; botShare: number; botProfitPerOperatorUsd: number | null; multiAccountGain: number }
const weight = (rule: Rule, pts: number) => (rule.kind === "linear" ? pts : rule.kind === "sqrt" ? Math.sqrt(pts) : rule.kind === "capped" ? Math.min(pts, rule.cap) : pts >= rule.min ? 1 : 0);
export function simulateSeason(i: SeasonInput): SeasonResult {
  const R = rng(`season|${i.seed ?? "s1"}`), acc: { pop: number; w: number }[] = [];
  i.populations.forEach((p, pi) => { for (let n = 0; n < p.count * p.accounts; n++) { let pts = 0; const skill = p.perDay[0] + R() * (p.perDay[1] - p.perDay[0]); for (let d = 0; d < i.days; d++) if (R() < p.active) pts += skill * (0.8 + R() * 0.4); acc.push({ pop: pi, w: weight(i.rule, pts) }); } });
  const total = acc.reduce((t, a) => t + a.w, 0) || 1, got = acc.map((a) => (a.w / total) * i.pool), sorted = [...got].sort((a, b) => a - b), n = sorted.length, sum = sorted.reduce((t, v) => t + v, 0) || 1;
  const gini = n ? sorted.reduce((t, v, k) => t + (2 * (k + 1) - n - 1) * v, 0) / (n * sum) : 0, top = (f: number) => sorted.slice(Math.max(0, n - Math.max(1, Math.round(n * f)))).reduce((t, v) => t + v, 0) / sum;
  const byPopulation: SeasonResult["byPopulation"] = {}; let botShare = 0; const bot: { profit: number | null } = { profit: null };
  i.populations.forEach((p, pi) => { const mine = got.filter((_, k) => acc[k].pop === pi).reduce((t, v) => t + v, 0); byPopulation[p.name] = { share: mine / sum, perPerson: p.count ? mine / p.count : 0, perAccount: p.count * p.accounts ? mine / (p.count * p.accounts) : 0 };
    if (p.bot) { botShare += mine / sum; if (i.unitUsd != null && p.count) bot.profit = (bot.profit ?? 0) + ((mine / p.count) * i.unitUsd - p.accounts * i.days * (p.costPerAccountDay ?? 0)); } });
  /* what a strong player gains by splitting the same points over two accounts under this rule (1 = nothing, 2 = double): measured at twice the rule's cap or threshold, where splitting matters */
  const ref = i.rule.kind === "capped" ? i.rule.cap * 2 : i.rule.kind === "threshold-equal" ? i.rule.min * 2 : 100, multiAccountGain = weight(i.rule, ref) > 0 ? (2 * weight(i.rule, ref / 2)) / weight(i.rule, ref) : 1;
  return { emitted: sum === 1 && total === 1 ? 0 : i.pool, accounts: n, gini: +gini.toFixed(4), top1Share: +top(0.01).toFixed(4), top10Share: +top(0.1).toFixed(4), byPopulation, botShare: +botShare.toFixed(4), botProfitPerOperatorUsd: bot.profit == null ? null : +bot.profit.toFixed(2), multiAccountGain: +multiAccountGain.toFixed(3) };
}
