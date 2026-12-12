/**
 * Front LOOK2's real check: the MOBA kit's six heroes made for real in one style, by the same path a kit cast takes in a world
 * (src/lib/kits/cast.ts words, a gated turnaround, Tripo multiview from the four views, then Tripo's rig). Resumable: run the same line
 * again until it says all done; every paid step is written to state.json with its price before the next starts. Stops before 6 USD.
 *   node --env-file=.env.local node_modules/.bin/vite-node --config vitest.config.ts scripts/look2-moba-heroes.ts -- [style]
 */
import fs from "node:fs";
import path from "node:path";
import { openaiPicture, pollModel, OPENAI_PICTURE_USD } from "@/lib/creation/fal3d";
import { turnaroundPrompt, gatedTurnaround, startMultiview, layoutFor, sheetSize, CELL_ORDER } from "@/lib/assets/views";
import { startMotion, stepMotion } from "@/lib/creation/tripo-motion";
import { kitCast } from "@/lib/kits/cast";

const env = process.env as Record<string, string | undefined>, args = process.argv.slice(2).filter((a) => a !== "--"), style = args[0] ?? "toon", words = "a three-lane battle of mages in a jungle temple";
const CAP = 6, dir = path.join("node_modules/.promis-harness/look2", style); fs.mkdirSync(dir, { recursive: true });
type H = { id: string; prompt: string; drawn?: number; gate?: string; job?: string; glb?: boolean; rigJob?: string; rigged?: boolean; error?: string };
type S = { style: string; spent: number; log: { at: string; what: string; usd: number }[]; heroes: H[] };
const SP = path.join(dir, "state.json"), t0 = Date.now(), left = () => 150000 - (Date.now() - t0);
const cast = kitCast("moba", { kit: "moba", render: { style } } as never, words).filter((c) => c.kind3d === "character" && c.dress.some((d) => d.startsWith("figure-")));
const st: S = fs.existsSync(SP) ? JSON.parse(fs.readFileSync(SP, "utf8")) : { style, spent: 0, log: [], heroes: cast.map((c) => ({ id: c.id, prompt: c.prompt })) };
const save = () => fs.writeFileSync(SP, JSON.stringify(st, null, 2));
const pay = (what: string, usd: number) => { st.spent = +(st.spent + usd).toFixed(4); st.log.push({ at: new Date().toISOString(), what, usd }); console.log(`  cost ${what}: ${usd.toFixed(3)} USD (so far ${st.spent.toFixed(3)})`); save(); };
const room = (usd: number) => st.spent + usd <= CAP + 1e-9;
const g = { provider: "tripoV31", hero: false, figure: true, kind3d: "character" } as never;

async function main() {
  for (const k of ["OPENAI_API_KEY", "TRIPO_API_KEY"]) if (!env[k]) throw new Error(`missing ${k} in .env.local`);
  const layout = layoutFor("character");
  /* 1. the turnarounds, then the multiview jobs, hero by hero */
  for (const h of st.heroes) { if (left() < 40000) break; if (h.error) continue;
    const P4 = path.join(dir, `${h.id}-turnaround.png`);
    if (!h.drawn) { if (!room(OPENAI_PICTURE_USD * 2 + 0.3)) { console.log("budget: no room for another hero"); break; } console.log(`drawing ${h.id}`);
      const r = await gatedTurnaround((p) => openaiPicture(p, env, fetch, { size: sheetSize(layout) }), turnaroundPrompt("character", h.prompt, `${style} style`, { layout }), env, { figure: true, layout });
      fs.writeFileSync(P4, r.sheet); for (const v of CELL_ORDER) fs.writeFileSync(path.join(dir, `${h.id}-view-${v}.png`), r.views[v]); h.drawn = r.drawn; h.gate = r.ok ? "passed" : `refused: ${r.why ?? ""}`; pay(`${h.id} turnaround (${r.drawn} drawn)`, OPENAI_PICTURE_USD * r.drawn); }
    if (!h.job) { const views = Object.fromEntries(CELL_ORDER.map((v) => [v, fs.readFileSync(path.join(dir, `${h.id}-view-${v}.png`))])) as never;
      try { const m = await startMultiview(g, views, env, fetch); h.job = m.job; pay(`${h.id} Tripo multiview`, 0.3); } catch (e) { h.error = (e as Error).message.slice(0, 160); console.log(`  ${h.id} not started: ${h.error}`); save(); } } }
  /* 2. wait for the models; 3. rig each one that is in */
  while (left() > 10000 && st.heroes.some((h) => !h.error && ((h.job && !h.glb) || (h.glb && !h.rigged)))) {
    for (const h of st.heroes) { if (h.error || left() < 10000) continue;
      try {
        if (h.job && !h.glb) { const p = await pollModel(h.job, env, fetch); if (p.done) { fs.writeFileSync(path.join(dir, `${h.id}.glb`), Buffer.from(await (await fetch(p.url)).arrayBuffer())); h.glb = true; console.log(`made ${h.id}.glb (${Math.round(fs.statSync(path.join(dir, `${h.id}.glb`)).size / 1024)} KB)`); } else if (p.job) h.job = p.job; }
        if (h.glb && !h.rigJob && !h.rigged) { if (!room(0.25)) { console.log(`budget: ${h.id} stays unrigged`); h.rigged = false; h.error = "unrigged: budget"; } else { h.rigJob = await startMotion(fs.readFileSync(path.join(dir, `${h.id}.glb`)), env, fetch); pay(`${h.id} rig`, 0.25); } }
        if (h.rigJob && !h.rigged) { const r = await stepMotion(h.rigJob, env, fetch); if (r.done) { fs.writeFileSync(path.join(dir, `${h.id}-rigged.glb`), r.glb); h.rigged = true; console.log(`rigged ${h.id} (${r.usd} USD by Tripo's count)`); } else if (r.job) h.rigJob = r.job; }
      } catch (e) { h.error = (e as Error).message.slice(0, 160); console.log(`  ${h.id}: ${h.error}`); }
      save(); }
    await new Promise((r) => setTimeout(r, 6000)); }
  const open = st.heroes.filter((h) => !h.error && !h.rigged).map((h) => h.id);
  console.log(open.length ? `not finished: ${open.join(", ")}. Run again.` : `all done: ${st.heroes.filter((h) => h.rigged).length} rigged heroes, spent ${st.spent.toFixed(3)} USD. Files in ${dir}`);
}
main().catch((e) => { console.error(`stopped: ${(e as Error).message}`); process.exit(1); });
