// Asks Tripo to give a model a skeleton (25 credits). A four-legged creature gets real legs with knees and hocks, a spine, a neck and a tail,
// which the engine's own gait (kit.gait) then walks, trots and gallops.
//   node scripts/tripo-rig.mjs <id> [quadruped|biped|avian|...] [--check]     reads node_modules/_to_delete/hq/raw/<id>.task (or uploads raw/<id>.glb)
//   writes node_modules/_to_delete/hq/raw/<id>.rigged.glb. Run it again until the model is written. Needs TRIPO_API_KEY in the environment.
import fs from "node:fs";
const [, , id, type = "quadruped", flag] = process.argv, KEY = process.env.TRIPO_API_KEY, T = "https://openapi.tripo3d.ai/v3", H = { authorization: `Bearer ${KEY}` }, dir = "node_modules/_to_delete/hq/raw", st = `${dir}/${id}.rigjob`;
if (!KEY || !id) { console.error("usage: TRIPO_API_KEY=... node scripts/tripo-rig.mjs <id> [rig type]"); process.exit(1); }
const post = async (p, body) => (await fetch(T + p, { method: "POST", headers: { ...H, "content-type": "application/json" }, body: JSON.stringify(body) })).json().catch(() => null);
const poll = async (task) => { for (let i = 0; i < 40; i++) { const t = await (await fetch(`${T}/tasks/${task}`, { headers: H })).json().catch(() => null), s = t?.data?.status; if (s === "success") return t.data; if (["failed", "cancelled", "banned", "expired"].includes(s)) throw new Error(`${s} ${JSON.stringify(t.data).slice(0, 300)}`); await new Promise((r) => setTimeout(r, 2500)); } return null; };
let input = fs.existsSync(`${dir}/${id}.task`) ? fs.readFileSync(`${dir}/${id}.task`, "utf8").trim() : null;
if (!input) { const fd = new FormData(); fd.append("file", new Blob([fs.readFileSync(`${dir}/${id}.glb`)], { type: "model/gltf-binary" }), id + ".glb"); const up = await (await fetch(`${T}/files`, { method: "POST", headers: H, body: fd })).json().catch(() => null); input = up?.data?.file_token; if (!input) throw new Error("upload failed " + JSON.stringify(up).slice(0, 200)); }
if (flag === "--check") { const r = await post("/animations/rig-check", { input }); const d = r?.data?.task_id ? await poll(r.data.task_id) : null; console.log("rig check:", JSON.stringify(d?.output ?? r).slice(0, 300)); process.exit(0); }
let job = fs.existsSync(st) ? fs.readFileSync(st, "utf8").trim() : null;
if (!job) { const r = await post("/animations/rig", { input, model: type === "biped" ? "v3.0-20260909" : "v2.5-20260210", rig_type: type, out_format: "glb" }); if (r?.code !== 0 || !r.data?.task_id) throw new Error("rig did not start " + JSON.stringify(r).slice(0, 300)); job = r.data.task_id; fs.writeFileSync(st, job); console.log("sent rig", id, type); }
const d = await poll(job); if (!d) { console.log("still rigging: run again"); process.exit(0); }
const url = d.output?.model_url; if (!url) throw new Error("no model " + JSON.stringify(d).slice(0, 300));
fs.writeFileSync(`${dir}/${id}.rigged.glb`, Buffer.from(await (await fetch(url)).arrayBuffer())); console.log("wrote", `${dir}/${id}.rigged.glb`, "credits", d.credits_consumed);
