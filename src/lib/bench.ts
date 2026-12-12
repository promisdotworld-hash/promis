import { store, newId } from "./store";
import type { GameCheck } from "./inspect";
import type { Scores } from "./judge";

/**
 * Promis Bench: the same 30 requests, built again after a change, so quality is measured instead of guessed.
 * Each result is the version a customer would see (after the automatic fix), opened in a real browser, played if it is a game,
 * and scored by the design judge. Runs are kept, so two runs can be compared prompt by prompt.
 */
export type BenchGroup = "site" | "token" | "finance" | "ai" | "onchain" | "game";
export interface BenchPrompt { id: string; group: BenchGroup; prompt: string }
export const BENCH: BenchPrompt[] = [
  { id: "halo", group: "token", prompt: "Build the launch site for $HALO, a token for people who trade tokenized stocks on Robinhood Chain. Live price, holders, staking and an airdrop claim page. Clean, modern, extremely high tech." },
  { id: "launchpad", group: "token", prompt: "A launchpad where creators launch tokens on Robinhood Chain, with a list of launches, a launch form and a page per token." },
  { id: "meme-frog", group: "token", prompt: "A memecoin site for a frog called RIBBIT that wants to be a tokenized stock." },
  { id: "dao", group: "onchain", prompt: "A DAO for holders of $ORBIT to vote on what the treasury funds, with proposals, voting and a treasury page." },
  { id: "signal", group: "finance", prompt: "Build SIGNAL: a tokenized stock terminal on Robinhood Chain. Live prices for NVDA, TSLA, AAPL and the rest, a portfolio view for the connected wallet, and a trading league with pretend money. It has its own token, $SIGNAL, with staking for holders. Dark, precise, cinematic." },
  { id: "index", group: "finance", prompt: "An onchain index of the top tech stocks on Robinhood Chain, showing what it holds, live prices and how it performed." },
  { id: "league", group: "finance", prompt: "A paper trading competition for tokenized stocks with seasons, a leaderboard and prizes for the best traders." },
  { id: "dividends", group: "finance", prompt: "A site that explains tokenized stocks to beginners, with live prices, a simple calculator and a glossary." },
  { id: "portfolio", group: "finance", prompt: "A personal portfolio dashboard for my wallet on Robinhood Chain: what I hold, what it is worth and how the market moves today." },
  { id: "agent", group: "ai", prompt: "An AI trading analyst agent with its own token. People chat with it about tokenized stocks and it answers with live market data." },
  { id: "ai-studio", group: "ai", prompt: "Landing page for an AI video studio startup called FRAMEWORK that turns scripts into films." },
  { id: "dev-tool", group: "ai", prompt: "A developer tool that monitors smart contracts and alerts teams on Telegram when something unusual happens." },
  { id: "agents-market", group: "ai", prompt: "A marketplace where people rent AI agents for trading research, paid in the platform token." },
  { id: "nft", group: "onchain", prompt: "An NFT collection of 3333 generative astronauts with a mint page, a gallery and a roadmap." },
  { id: "staking", group: "onchain", prompt: "A staking app for $FLUX holders with stake, unstake and claim, and a page about the token." },
  { id: "crowdfund", group: "onchain", prompt: "A crowdfunding site for an independent film, funded onchain, with refunds if the goal is not reached." },
  { id: "membership", group: "onchain", prompt: "A paid membership club where holding the NFT unlocks a private wall and a members only chat." },
  { id: "agency", group: "site", prompt: "A site for a small design agency in Stockholm that builds brands for crypto companies." },
  { id: "saas", group: "site", prompt: "A SaaS landing page for an analytics product for online casinos, with pricing and a demo request form." },
  { id: "event", group: "site", prompt: "A site for a crypto conference in Lisbon with speakers, schedule and tickets." },
  { id: "restaurant", group: "site", prompt: "A clean, elegant site for a seafood restaurant in Gothenburg." },
  { id: "portfolio-dev", group: "site", prompt: "A personal portfolio for a frontend developer who builds games and crypto products." },
  { id: "game-mmo", group: "game", prompt: "An open world fantasy MMO in third person with spells, three regions, quests from a village and a dragon boss. Multiplayer." },
  { id: "game-click", group: "game", prompt: "A click to move RPG in the style of RuneScape with farms, goblins, shops and a skeleton king." },
  { id: "game-voxel", group: "game", prompt: "A first person voxel survival game where I mine and build, fight monsters at night and hunt a boss." },
  { id: "game-tibia", group: "game", prompt: "A top down hardcore RPG like Tibia with full loot, a town with traders and a dragon to slay." },
  { id: "game-fps", group: "game", prompt: "A first person arena shooter with rifles, shotguns and snipers, enemies that shoot back and rounds to fifteen kills, with PvP." },
  { id: "game-city", group: "game", prompt: "An open city game at night where I can drive cars, buy guns, do jobs for a fixer and take down a crime boss." },
  { id: "game-arcade", group: "game", prompt: "A fast arcade game where you dodge falling meteors, with a leaderboard for $ROCK holders." },
  { id: "game-p2e", group: "game", prompt: "A play to earn monster hunting game where holders of $HUNT get perks and the best players each week are rewarded." },
];

export interface BenchItem { promptId: string; status: "done" | "failed"; projectId: string; version: number; seconds: number; costUsd: number | null; firstProblems: number; fixed: boolean; problems: string[]; staticErrors: number; overall: number | null; scores: Scores | null; summary: string; game: GameCheck | null; thumb: string | null; score: number; error?: string; at: string }
export interface BenchRun { id: string; label: string; at: string; model: string; promptIds: string[]; items: Record<string, BenchItem> }
export interface BenchIndexRow { id: string; label: string; at: string; total: number; done: number; avgScore: number | null; avgDesign: number | null; costUsd: number }

/** One number from 0 to 100 per result: design 60, a clean browser check 20, static checks 10, the game playing (or 10 for a site) 10. */
export function scoreOf(i: Pick<BenchItem, "status" | "overall" | "problems" | "staticErrors" | "game">): number {
  if (i.status !== "done") return 0;
  const design = ((i.overall ?? 5) / 10) * 60, check = Math.max(0, 20 - i.problems.length * 4), stat = i.staticErrors ? 0 : 10;
  const g = i.game, game = !g || !g.ran ? 10 : (g.started ? 4 : 0) + ((g.moved ?? 0) >= 2 ? 3 : 0) + (g.killed ? 3 : 0);
  return Math.round(design + check + stat + game);
}
const KEY = (id: string) => `bench/runs/${id}.json`, INDEX = "bench/index.json";
const avg = (xs: number[]) => (xs.length ? +(xs.reduce((a, b) => a + b, 0) / xs.length).toFixed(1) : null);
const row = (r: BenchRun): BenchIndexRow => { const it = Object.values(r.items), ok = it.filter((i) => i.status === "done"); return { id: r.id, label: r.label, at: r.at, total: r.promptIds.length, done: it.length, avgScore: avg(it.map((i) => i.score)), avgDesign: avg(ok.map((i) => i.overall).filter((n): n is number => n != null)), costUsd: +it.reduce((a, i) => a + (i.costUsd ?? 0), 0).toFixed(2) }; };

export const bench = {
  async index(): Promise<BenchIndexRow[]> { return (await store.getDoc<BenchIndexRow[]>(INDEX)) ?? []; },
  async get(id: string): Promise<BenchRun | null> { return /^bch_[\w-]+$/.test(id) ? store.getDoc<BenchRun>(KEY(id)) : null; },
  async create(label: string, promptIds: string[], model: string): Promise<BenchRun> {
    const r: BenchRun = { id: newId("bch"), label: label.slice(0, 80) || "Run", at: new Date().toISOString(), model, promptIds: promptIds.filter((p) => BENCH.some((b) => b.id === p)), items: {} };
    await store.putDoc(KEY(r.id), r); await store.mutateDoc<BenchIndexRow[]>(INDEX, (d) => [row(r), ...(d ?? [])].slice(0, 60)); return r;
  },
  async put(runId: string, item: BenchItem): Promise<BenchRun | null> {
    let out: BenchRun | null = null;
    await store.mutateDoc<BenchRun>(KEY(runId), (d) => { if (!d) return null; d.items[item.promptId] = item; out = d; return d; });
    if (out) { const r = out as BenchRun; await store.mutateDoc<BenchIndexRow[]>(INDEX, (d) => (d ?? []).map((x) => (x.id === r.id ? row(r) : x))); }
    return out;
  },
};
