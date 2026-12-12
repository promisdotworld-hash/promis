/* One view against four views, with the real makers (PAID: read the cost below before running). Front A, 28 Nov 2026.
 *   node --env-file=.env.local node_modules/.bin/vite-node --config vitest.config.ts scripts/views-compare.ts -- hero "a young ranger in a green hooded cloak, leather boots, short brown hair" "hand-painted storybook look, soft brushwork"
 *   node --env-file=.env.local node_modules/.bin/vite-node --config vitest.config.ts scripts/views-compare.ts -- building "a white stone lighthouse with a red lamp room and a small keeper's door" "hand-painted storybook look, soft brushwork"
 * Run the same line again until it says "all done": each run works for at most 150 s and picks up where the last one stopped (state.json).
 * hero:     one picture + Tripo image to model (0.07 + 0.30), one turnaround + Tripo multiview (0.07 + 0.30): about 0.74 USD, no rig (the rig is the same either way).
 * building: the same two by Tripo (0.74) and the same two pictures by Trellis and Trellis multi (0.02 + 0.02): about 0.78 USD.
 * A refused turnaround is drawn once more (+0.07). Prices are the makers' listed ones, not a measured bill; Tripo's own credits_consumed is printed when it says it.
 * Everything is saved under node_modules/.promis-harness/views/<hero|building>/. Nothing is stored in Promis and no key is printed. */
import fs from "node:fs";
import path from "node:path";
import { openaiPicture, figurePicturePrompt, startModelFromPng, trellisFromPng, pollModel, TRIPO, OPENAI_PICTURE_USD } from "@/lib/creation/fal3d";
import { turnaroundPrompt, gatedTurnaround, cutViews, startMultiview, startTrellisMulti, layoutFor, sheetSize, CELL_ORDER, TRELLIS_MULTI_USD, type Views } from "@/lib/assets/views";

const env = process.env as Record<string, string | undefined>, args = process.argv.slice(2).filter((a) => a !== "--"), what = args[0] === "building" ? "building" : "hero", desc = args[1] ?? (what === "hero" ? "a young ranger in a green hooded cloak" : "a white stone lighthouse"), look = args[2] ?? "hand-painted storybook look";
const dir = path.join("node_modules/.promis-harness/views", what); fs.mkdirSync(dir, { recursive: true });
const SP = path.join(dir, "state.json"); type Job = { job?: string; done?: boolean; usd: number; error?: string }; type State = { desc: string; look: string; pictures: { one?: boolean; four?: boolean; drawn?: number; why?: string; ok?: boolean }; jobs: Record<string, Job>; spent: number };
const st: State = fs.existsSync(SP) ? JSON.parse(fs.readFileSync(SP, "utf8")) : { desc, look, pictures: {}, jobs: {}, spent: 0 }, save = () => fs.writeFileSync(SP, JSON.stringify(st, null, 2)), t0 = Date.now(), left = () => 150000 - (Date.now() - t0);
const pay = (label: string, usd: number) => { st.spent = +(st.spent + usd).toFixed(4); console.log(`  cost  ${label}: ${usd.toFixed(3)} USD (so far ${st.spent.toFixed(3)})`); save(); };
const kind3d = what === "hero" ? "character" : "building", g = { provider: "tripoV31", hero: what === "hero", figure: what === "hero" };

async function main() {
  for (const k of ["OPENAI_API_KEY", "TRIPO_API_KEY"]) if (!env[k]) throw new Error(`missing ${k} in .env.local`);
  if (st.desc !== desc || st.look !== look) console.log("note: state.json holds another subject; move the folder away to start anew. Continuing the one in state.json.");
  /* 1. the pictures: one front view as today, one turnaround */
  const P1 = path.join(dir, "single.png"), P4 = path.join(dir, "turnaround.png");
  if (!st.pictures.one) { console.log("drawing the single view (as today)"); const p = what === "hero" ? figurePicturePrompt(st.desc, st.look) : `One building, whole, alone, seen from a front three-quarter view: ${st.desc}. Plain light background, nothing else in the picture, no text, no ground. In this look: ${st.look}`; fs.writeFileSync(P1, await openaiPicture(p, env, fetch, { size: what === "hero" ? "1024x1536" : "1024x1024" })); st.pictures.one = true; pay("single picture", OPENAI_PICTURE_USD); }
  if (!st.pictures.four) { console.log("drawing the turnaround (four views on one picture)"); const layout = layoutFor(kind3d), r = await gatedTurnaround((p) => openaiPicture(p, env, fetch, { size: sheetSize(layout) }), turnaroundPrompt(kind3d, st.desc, st.look, { layout }), env, { figure: what === "hero", layout });
    fs.writeFileSync(P4, r.sheet); for (const v of CELL_ORDER) fs.writeFileSync(path.join(dir, `view-${v}.png`), r.views[v]); st.pictures = { ...st.pictures, four: true, drawn: r.drawn, why: r.why, ok: r.ok }; pay(`turnaround (${r.drawn} drawn${r.why ? `; ${r.why}` : ""})`, OPENAI_PICTURE_USD * r.drawn); if (!r.ok) console.log("  the gate refused the turnaround twice: the four-view models are still made from it here, so the pictures can be judged by eye"); }
  const one = fs.readFileSync(P1), views: Views = (await cutViews(fs.readFileSync(P4), { layout: layoutFor(kind3d) })).views;
  /* 2. the models */
  const start = async (name: string, usd: number, fn: () => Promise<{ job: string }>) => { if (st.jobs[name]) return; try { const m = await fn(); st.jobs[name] = { job: m.job, usd }; console.log(`started ${name}`); pay(name, usd); } catch (e) { st.jobs[name] = { usd: 0, done: true, error: (e as Error).message.slice(0, 160) }; console.log(`  ${name} was not started: ${st.jobs[name].error}`); save(); } };
  await start("tripo-one-view", 0.3, () => startModelFromPng(g, one, env, fetch)); await start("tripo-four-views", 0.3, () => startMultiview(g, views, env, fetch));
  if (what === "building" && env.FAL_KEY) { await start("trellis-one-view", 0.02, () => trellisFromPng(g, one, "", env, fetch)); await start("trellis-four-views", TRELLIS_MULTI_USD, () => startTrellisMulti(g, views, "", env, fetch)); }
  /* 3. wait for them */
  while (left() > 8000 && Object.values(st.jobs).some((j) => !j.done)) { for (const [name, j] of Object.entries(st.jobs)) { if (j.done || !j.job) continue; try { const p = await pollModel(j.job, env, fetch); if (p.done) { fs.writeFileSync(path.join(dir, `${name}.glb`), Buffer.from(await (await fetch(p.url)).arrayBuffer())); j.done = true; console.log(`done ${name}: ${name}.glb (${Math.round(fs.statSync(path.join(dir, `${name}.glb`)).size / 1024)} KB)`);
        if (j.job.startsWith("tripo|")) { const r = (await (await fetch(`${TRIPO}/tasks/${j.job.slice(6)}`, { headers: { authorization: `Bearer ${env.TRIPO_API_KEY}` } })).json().catch(() => null)) as { data?: { credits_consumed?: number } } | null; if (r?.data?.credits_consumed != null) console.log(`  Tripo says: ${r.data.credits_consumed} credits`); } } else if (p.job) j.job = p.job; } catch (e) { j.done = true; j.error = (e as Error).message.slice(0, 160); console.log(`  ${name} failed: ${j.error}`); } save(); }
    if (Object.values(st.jobs).some((j) => !j.done)) await new Promise((r) => setTimeout(r, 6000)); }
  const open = Object.entries(st.jobs).filter(([, j]) => !j.done).map(([n]) => n); console.log(open.length ? `not finished yet: ${open.join(", ")}. Run the same line again.` : `all done. Spent about ${st.spent.toFixed(3)} USD. Files in ${dir}: single.png, turnaround.png, view-*.png and the .glb files.`);
}
main().catch((e) => { console.error(`stopped: ${(e as Error).message}`); process.exit(1); });
