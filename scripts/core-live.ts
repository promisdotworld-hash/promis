/* CORE: a live check of the AI creative director's first two steps (research and the game design document) with the real model.
 * Not a test: it encodes no expected answer. It prints what the model understood, so a person (or a reviewer model) can judge whether it is on point.
 *   set -a; . ./.env.local; set +a; node_modules/.bin/vite-node --config vitest.config.ts scripts/core-live.ts -- [research|gdd|both] [out dir] ["a prompt" ...]
 * research and gdd run as two calls when a shell may not wait for both (the gdd stage reads the research the first one saved).
 * Costs about 0.2 to 0.3 USD per prompt (Sonnet with a few web searches). Never builds a world, never deploys. */
import fs from "node:fs";
import path from "node:path";
import type { ModelCall } from "@/lib/anthropic";
import { callUsd } from "@/lib/usage";
import { research, researchLines } from "@/lib/creation/research";
import { writeGdd, gddLines, GDD_TOOL } from "@/lib/creation/gdd";
import { callTool } from "@/lib/anthropic";

/* evaluation prompts from the owner; the model gets them exactly as written */
const DEFAULT = ["pepe memecoin spel där du är pepe som lanserar massa memecoins från en fabrik utav cyber scammer nördar"];
const args = process.argv.slice(2).filter((a) => a !== "--"), stage = ["research", "gdd", "both"].includes(args[0]) ? args.shift()! : "both", out = args[0] && !args[0].includes(" ") ? args.shift()! : "core-live-out", prompts = args.length ? args : DEFAULT;
fs.mkdirSync(out, { recursive: true });
for (const [i, words] of prompts.entries()) {
  const sink: ModelCall[] = [], t0 = Date.now(), saved = path.join(out, `core-live-${i}.research.json`);
  const r = stage === "gdd" && fs.existsSync(saved) ? JSON.parse(fs.readFileSync(saved, "utf8")) : await research(words, { sink });
  if (stage !== "gdd") fs.writeFileSync(saved, JSON.stringify(r, null, 2));
  if (stage === "research") { const usd0 = sink.reduce((n, c) => n + (callUsd(c) ?? 0), 0); console.log([`PROMPT: ${words}`, `research ${((Date.now() - t0) / 1000).toFixed(1)} s, ${r.searches} searches, ${usd0.toFixed(3)} USD${r.note ? `, ${r.note}` : ""}${r.error ? `, error ${r.error}` : ""}`, ...researchLines(r)].join("\n")); continue; }
  const t1 = Date.now();
  const raws: unknown[] = [], g = await writeGdd(words, r, { sink, budgetMs: 70000, write: async (system, user) => { const x = (await callTool<unknown>({ system, user, tool: GDD_TOOL, maxTokens: 12000, meter: { label: "Write the game design", sink } })).input; raws.push(x); return x; } });
  fs.writeFileSync(path.join(out, `core-live-${i}.raw.json`), JSON.stringify(raws, null, 2));
  const t2 = Date.now(), usd = sink.reduce((n, c) => n + (callUsd(c) ?? 0), 0);
  const text = [`PROMPT: ${words}`, `research ${((t1 - t0) / 1000).toFixed(1)} s, ${r.searches} searches${r.note ? `, ${r.note}` : ""}${r.error ? `, error ${r.error}` : ""}`, ...researchLines(r), "",
    `GDD ${((t2 - t1) / 1000).toFixed(1)} s${g.faults.length ? `, faults left: ${g.faults.join("; ")}` : ""}${g.error ? `, error ${g.error}` : ""}`, ...(g.gdd ? gddLines(g.gdd) : ["no GDD"]), "",
    `cost ${usd.toFixed(3)} USD in ${sink.length} calls: ${sink.map((c) => `${c.label} ${c.inputTokens}/${c.outputTokens}${c.webSearches ? ` +${c.webSearches} search` : ""}`).join(", ")}`].join("\n");
  fs.writeFileSync(path.join(out, `core-live-${i}.txt`), text); fs.writeFileSync(path.join(out, `core-live-${i}.json`), JSON.stringify({ words, research: r, gdd: g.gdd, faults: g.faults, usd }, null, 2));
  console.log(text + "\n");
}
