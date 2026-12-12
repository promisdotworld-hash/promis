// Builds one game from a prompt with the real pipeline (runBuild), the way the Lab's first build does, and saves its files, so a generation can be
// played and judged outside the Lab. It calls the AI with the key in the environment and spends what one Lab build spends.
//   npx vite-node -c vitest.config.ts scripts/gen-game.ts <slug> "<prompt>"     writes node_modules/_z/gen/<slug>/ (the files and build.json)
import fs from "node:fs"; import path from "node:path";
import { runBuild } from "@/lib/pipeline";
import type { ModelCall } from "@/lib/anthropic";
const [slug, ...words] = process.argv.slice(2), prompt = words.join(" ");
if (!slug || !prompt || !process.env.ANTHROPIC_API_KEY) { console.error('usage: ANTHROPIC_API_KEY=... npx vite-node -c vitest.config.ts scripts/gen-game.ts <slug> "<prompt>"'); process.exit(1); }
const out = path.join("node_modules/_z/gen", slug), calls: ModelCall[] = [], t0 = Date.now(); fs.mkdirSync(out, { recursive: true });
const gen = runBuild({ prompt, instruction: null, dna: null, files: {}, pricing: null, reserved: null, signal: new AbortController().signal, calls });
let step = await gen.next();
while (!step.done) { const ev = step.value as { type: string; text?: string; label?: string; state?: string }; if (ev.type === "message" && ev.text) console.log("msg:", ev.text.slice(0, 200)); else if (ev.type === "step" || ev.type === "progress") console.log(ev.type, ev.label ?? "", ev.state ?? ""); step = await gen.next(); }
const r = step.value;
for (const [p, t] of Object.entries(r.files)) { const f = path.join(out, p); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, t); }
const usd = (r.usage.inputTokens * 3 + r.usage.outputTokens * 15) / 1e6;
fs.writeFileSync(path.join(out, "build.json"), JSON.stringify({ prompt, name: r.dna.identity.name, mode: r.mode, runtime: (r.dna as unknown as { world?: { runtime?: string } }).world?.runtime ?? null, findings: r.findings, usage: r.usage, usd: +usd.toFixed(2), seconds: Math.round((Date.now() - t0) / 1000), files: Object.keys(r.files) }, null, 2));
console.log("DONE", slug, r.dna.identity.name, r.mode, Object.keys(r.files).length, "files", `${Math.round((Date.now() - t0) / 1000)} s`, `about ${usd.toFixed(2)} USD`, "errors:", r.findings.filter((f) => f.severity === "error").map((f) => f.message.slice(0, 120)));
