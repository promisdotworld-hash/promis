// Runs the Visual Intelligence Engine from the command line, with the keys in .env.local (they never leave the machine):
//   node --env-file=.env.local node_modules/.bin/vite-node --config vitest.config.ts scripts/visual-run.ts -- plan <name> (--image file | --draw "prompt") [--prompt "..."] [--tier standard] [--gameplay]
//   ... scripts/visual-run.ts -- compare <name>     (reads <out>/<name>/captures/*.jpg, writes the comparison and blueprint n+1)
// Output goes to node_modules/_to_delete/visual/<name>/ (never into the repository). Every model call and picture is counted in cost.json.
import fs from "node:fs"; import path from "node:path";
import sharp from "sharp";
import { planWorld, worldFiles, generationsOf } from "@/lib/visual/world";
import { step, readLibrary, libraryFor } from "@/lib/visual/produce";
import { store } from "@/lib/store";
import { modelFileKey } from "@/lib/game-models";
import { compareWorld, applyOps, type Op } from "@/lib/visual/compare";
import { costOf, rateFor } from "@/lib/usage";
import type { ModelCall } from "@/lib/anthropic";
import type { Blueprint } from "@/lib/visual/blueprint";

const argv = process.argv.slice(2).filter((a) => a !== "--"), cmd = argv[0], name = (argv[1] || "world").replace(/[^a-z0-9-]/gi, ""), arg = (k: string) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };
const OUT = path.resolve("node_modules/_to_delete/visual", name); fs.mkdirSync(OUT, { recursive: true });
const sink: ModelCall[] = [], usdOf = (c: ModelCall[]) => costOf(rateFor(c[0]?.model || ""), c), costFile = path.join(OUT, "cost.json"), cost = fs.existsSync(costFile) ? JSON.parse(fs.readFileSync(costFile, "utf8")) : { pictures: 0, picturesUsd: 0, calls: [] as unknown[] };
const save = () => { cost.calls.push(...sink.splice(0)); cost.modelUsd = +(usdOf(cost.calls as ModelCall[]) ?? 0).toFixed(4); cost.totalUsd = +(cost.modelUsd + cost.picturesUsd).toFixed(4); fs.writeFileSync(costFile, JSON.stringify(cost, null, 1)); };

async function draw(prompt: string): Promise<Buffer> {
  const KEY = process.env.FAL_KEY; if (!KEY) throw new Error("missing FAL_KEY"); const H = { authorization: `Key ${KEY}`, "content-type": "application/json" };
  const r = await (await fetch("https://queue.fal.run/fal-ai/nano-banana", { method: "POST", headers: H, body: JSON.stringify({ prompt, num_images: 1, output_format: "png", aspect_ratio: "16:9" }) })).json();
  if (!r?.request_id) throw new Error("fal did not take the job: " + JSON.stringify(r).slice(0, 200));
  for (let i = 0; i < 90; i++) { await new Promise((s) => setTimeout(s, 3000)); const s = await (await fetch(r.status_url, { headers: H })).json().catch(() => ({})); if (s.status === "COMPLETED") { const res = await (await fetch(r.response_url, { headers: H })).json(); const url = res?.images?.[0]?.url; if (!url) throw new Error("no picture"); cost.pictures++; cost.picturesUsd = +(cost.picturesUsd + 0.04).toFixed(2); return Buffer.from(await (await fetch(url)).arrayBuffer()); } if (s.status && !["IN_QUEUE", "IN_PROGRESS"].includes(s.status)) throw new Error("fal: " + s.status); }
  throw new Error("fal timed out");
}

if (cmd === "plan") {
  let png: Buffer; const refFile = path.join(OUT, "reference.jpg");
  if (fs.existsSync(refFile) && !arg("--image") && !arg("--draw")) png = fs.readFileSync(refFile); else if (arg("--image")) png = fs.readFileSync(arg("--image")!); else if (arg("--draw")) png = await draw(arg("--draw")!); else throw new Error("give --image or --draw");
  const jpg = await sharp(png).resize(1280, 1280, { fit: "inside" }).jpeg({ quality: 88 }).toBuffer(); fs.writeFileSync(refFile, jpg);
  const t0 = Date.now(), plan = await planWorld([{ mime: "image/jpeg", base64: jpg.toString("base64"), role: "world", name: name, source: arg("--draw") ? "generated" : "upload", rights: "own" }], { prompt: arg("--prompt") || "Build a world like this.", tier: (arg("--tier") as "standard") || "standard", gameplay: argv.includes("--gameplay"), library: libraryFor(await readLibrary(), "local") }, { sink, usdOf });
  save(); for (const [f, v] of Object.entries({ "analysis.json": plan.dna.merged, "lock.json": plan.dna.lock, "blueprint.1.json": plan.blueprint, "manifest.json": { manifest: plan.manifest, estimate: plan.estimate }, "dna.json": { ...plan.dna, analyses: undefined } })) fs.writeFileSync(path.join(OUT, f), JSON.stringify(v, null, 1));
  const files = worldFiles(plan.blueprint, name, plan.dna.lock); fs.writeFileSync(path.join(OUT, "game.1.js"), files["assets/js/game.js"]);
  console.log(JSON.stringify({ ms: Date.now() - t0, style: plan.dna.merged.style.summary, fidelity: plan.dna.merged.style.fidelity, terrain: plan.dna.merged.environment.terrain, water: plan.dna.merged.environment.water, lock: plan.dna.lock.styleId + "/" + plan.dna.lock.engineArt, palette: plan.dna.lock.palette, structures: plan.blueprint.structures.length, vegetation: plan.blueprint.vegetation.map((v) => `${v.family}:${v.kind}:${v.spots.length}`), estimate: plan.estimate, cost }, null, 1));
} else if (cmd === "compare") {
  const n = +(arg("--n") || 1), bp: Blueprint = JSON.parse(fs.readFileSync(path.join(OUT, `blueprint.${n}.json`), "utf8")), ref = fs.readFileSync(path.join(OUT, "reference.jpg")).toString("base64"), dir = path.join(OUT, `captures.${n}`);
  const caps = fs.readdirSync(dir).filter((f) => f.endsWith(".jpg")).sort((a, b) => (a.startsWith("reference") ? -1 : b.startsWith("reference") ? 1 : a.localeCompare(b))).map((f) => ({ view: f.replace(".jpg", ""), base64: fs.readFileSync(path.join(dir, f)).toString("base64") }));
  const cmp = await compareWorld({ mime: "image/jpeg", base64: ref }, caps, bp, { sink }); save();
  const ops = cmp.mismatches.map((m) => m.op).filter((o): o is Op => !!o), { next, changed } = applyOps(bp, ops);
  fs.writeFileSync(path.join(OUT, `comparison.${n}.json`), JSON.stringify(cmp, null, 1)); fs.writeFileSync(path.join(OUT, `blueprint.${n + 1}.json`), JSON.stringify(next, null, 1)); fs.writeFileSync(path.join(OUT, `game.${n + 1}.js`), worldFiles(next, name)["assets/js/game.js"]);
  console.log(JSON.stringify({ overall: cmp.overall, pass: cmp.pass, scores: cmp.scores, measured: cmp.measured, mismatches: cmp.mismatches, changed, cost: { totalUsd: cost.totalUsd } }, null, 1));
} else if (cmd === "produce") {
  /* makes every model the blueprint asks for, in steps, until all are made or failed (at most --minutes), then copies them beside the run */
  const n = +(arg("--n") || 1), bp = JSON.parse(fs.readFileSync(path.join(OUT, `blueprint.${n}.json`), "utf8")), lock = JSON.parse(fs.readFileSync(path.join(OUT, "lock.json"), "utf8")), ref = fs.readFileSync(path.join(OUT, "reference.jpg")).toString("base64"), gens = generationsOf(bp), project = "local-" + name, t0 = Date.now(), minutes = +(arg("--minutes") || 12);
  console.log("making", gens.map((g) => `${g.id} (${g.provider})`).join(", "));
  let st; do { st = await step(project, "local", gens, { mime: "image/jpeg", base64: ref }, lock, { budgetMs: 20000, tags: [name], share: false }); const left = gens.filter((g) => !["done", "failed"].includes(st!.items[g.id]?.state)); console.log(Math.round((Date.now() - t0) / 1000) + "s", Object.entries(st.items).map(([k, v]) => `${k}:${v.state}`).join(" "), "spent", st.spentUsd.toFixed(3)); if (!left.length) break; await new Promise((r) => setTimeout(r, 8000)); } while (Date.now() - t0 < minutes * 60000);
  fs.mkdirSync(path.join(OUT, "models"), { recursive: true }); for (const g of gens) { const d = await store.getDoc<{ base64: string }>(modelFileKey(project, g.id)); if (d?.base64) fs.writeFileSync(path.join(OUT, "models", g.id + ".glb"), Buffer.from(d.base64, "base64")); }
  cost.picturesUsd = +(cost.picturesUsd + (st?.spentUsd ?? 0)).toFixed(3); save(); console.log(JSON.stringify({ items: st?.items, spent: st?.spentUsd }, null, 1));
} else console.log("plan <name> --draw|--image ... | compare <name> --n 1 | produce <name> --n 1");
