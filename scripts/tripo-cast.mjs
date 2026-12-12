// Gives figures that are already made Tripo's rig and motion, a step at a time (each call is short, so it can run in short shells).
//   node --env-file=.env.local scripts/tripo-cast.mjs start <out-dir> <extras> a.glb b.glb ...   extras: comma list from TRIPO_EXTRA, or "-"
//   node --env-file=.env.local scripts/tripo-cast.mjs step  <out-dir>                            run until every file is done
// State is kept in <out-dir>/tripo-cast.json; each finished file is written to <out-dir>/<name>.glb. Costs 25 credits a rig and 10 a motion.
import fs from "node:fs"; import path from "node:path"; import { unrig } from "./rig-figure.mjs"; import { mergeMotion, finishMotion, tripoMotions, tripoCredits } from "./tripo-anim.mjs"; import { shrinkTextures } from "./shrink-textures.mjs";
const B = process.env.TRIPO_BASE || "https://openapi.tripo3d.ai/v3", K = process.env.TRIPO_API_KEY, H = { authorization: `Bearer ${K}` };
const [, , cmd, dir, extras, ...files] = process.argv; if (!K || !dir) { console.log("needs TRIPO_API_KEY and an out dir"); process.exit(1); }
fs.mkdirSync(dir, { recursive: true }); const S = path.join(dir, "tripo-cast.json"), st = fs.existsSync(S) ? JSON.parse(fs.readFileSync(S, "utf8")) : { items: {} }, save = () => fs.writeFileSync(S, JSON.stringify(st, null, 1));
const post = async (p, body) => { const r = await (await fetch(`${B}${p}`, { method: "POST", headers: { ...H, "content-type": "application/json" }, body: JSON.stringify(body) })).json(); if (r.code !== 0) throw new Error(JSON.stringify(r).slice(0, 200)); return r.data.task_id; };
const task = async (id) => { const r = await (await fetch(`${B}/tasks/${id}`, { headers: H })).json(); return { status: r?.data?.status, url: r?.data?.output?.model_url, credits: r?.data?.credits_consumed ?? 0 }; };
if (cmd === "start") { const o = Object.fromEntries((extras === "-" ? [] : extras.split(",")).map((k) => [k, true])); st.motions = tripoMotions(o);
  for (const f of files) { const name = path.basename(f, ".glb"); if (st.items[name]?.state === "done") continue; const glb = unrig(fs.readFileSync(f)), fd = new FormData(); fd.append("file", new Blob([new Uint8Array(glb)], { type: "model/gltf-binary" }), "figure.glb");
    const up = await (await fetch(`${B}/files`, { method: "POST", headers: H, body: fd })).json(); const rig = await post("/animations/rig", { input: up.data.file_token, model: "v3.0-20260909", rig_type: "biped", spec: "tripo", out_format: "glb" });
    st.items[name] = { state: "rig", rig, src: f }; save(); console.log(name, "rig started"); }
  console.log("estimated credits", files.length * tripoCredits(st.motions.flat().length)); }
if (cmd === "step") { for (const [name, it] of Object.entries(st.items)) { try {
    if (it.state === "rig") { const t = await task(it.rig); if (t.status === "success") { it.credits = t.credits; it.motions = []; for (const b of st.motions) it.motions.push(await post("/animations/retarget", { input: it.rig, animations: b, out_format: "glb", animate_in_place: true })); it.state = "motion"; } else if (!["queued", "running"].includes(t.status)) it.state = "failed:" + t.status; }
    else if (it.state === "motion") { const ts = await Promise.all(it.motions.map(task)); if (ts.every((t) => t.status === "success")) { const bufs = await Promise.all(ts.map(async (t) => Buffer.from(await (await fetch(t.url)).arrayBuffer())));
        const rep = [], glb = await shrinkTextures(finishMotion(mergeMotion(bufs[0], bufs.slice(1)), { report: rep }), 2048).catch((e) => { throw e; }); fs.writeFileSync(path.join(dir, name + ".glb"), glb);
        it.credits += ts.reduce((n, t) => n + t.credits, 0); it.state = "done"; it.bytes = glb.length; it.clips = rep.map((r) => r.name); } else if (ts.some((t) => !["queued", "running", "success"].includes(t.status))) it.state = "failed:motion"; }
  } catch (e) { it.error = String(e).slice(0, 200); } save(); console.log(name, it.state, it.credits ?? "", it.bytes ?? "", (it.clips || []).join(","), it.error ?? ""); } }
