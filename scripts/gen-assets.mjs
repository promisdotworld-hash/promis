// Makes the planned models of a game: description -> reference image -> 3D model -> (figures) skeleton and clips.
//   node --experimental-strip-types scripts/gen-assets.mjs spellshot [--dry] [--only hero-pip,weapon-mallet] [--limit 5]
// Needs OPENAI_API_KEY, RUNPOD_API_KEY and PROMIS_3D_SF3D_ENDPOINT in the environment (never in a file in this repo). --dry prints what it would make and spends nothing.
// Each image and each GPU job costs real money. It skips anything that already has a file, and stops at the first provider error.
import fs from "node:fs"; import path from "node:path";
const [, , game, ...rest] = process.argv, dry = rest.includes("--dry"), arg = (k) => { const i = rest.indexOf(k); return i >= 0 ? rest[i + 1] : ""; }, only = arg("--only").split(",").filter(Boolean), limit = Number(arg("--limit") || 999);
if (!game) { console.error("usage: gen-assets.mjs <game> [--dry] [--only ids] [--limit n]"); process.exit(1); }
// --list file.json makes the models in that list instead: [{ id, kind, subject, triangles, texture, file }], drawn in --style, written under --out.
const listFile = arg("--list"), { referencePrompt, STYLES } = await import("../src/lib/promis3d-style.ts"), { rig } = await import("./rig-figure.mjs");
const allAssets = listFile ? () => JSON.parse(fs.readFileSync(listFile, "utf8")) : (await import(`../src/games/${game}/design.ts`)).allAssets;
const style = STYLES[arg("--style") || game]; if (!style) throw new Error("no style named " + (arg("--style") || game));
const out = arg("--out") || path.join("public/games", game), refs = path.join("src/games", game, "refs"), env = process.env;
const todo = allAssets().filter((a) => (!only.length || only.includes(a.id)) && !fs.existsSync(path.join(out, a.file + ".glb"))).slice(0, limit);
console.log(`${game}: ${todo.length} to make${dry ? " (dry run, nothing is spent)" : ""}`);
if (!dry) for (const k of ["OPENAI_API_KEY", "RUNPOD_API_KEY", "PROMIS_3D_SF3D_ENDPOINT"]) if (!env[k]) { console.error("missing " + k); process.exit(1); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); let images = 0, gpuMs = 0;
for (const a of todo) {
  const prompt = referencePrompt(a.subject, a.kind, style), png = path.join(refs, a.file.replace("/", "-") + ".png"), glb = path.join(out, a.file + ".glb");
  if (dry) { console.log(`- ${a.id} (${a.kind}, ${a.triangles} triangles)\n  ${prompt.slice(0, 220)}...`); continue; }
  fs.mkdirSync(path.dirname(png), { recursive: true }); fs.mkdirSync(path.dirname(glb), { recursive: true });
  let b64; if (fs.existsSync(png)) b64 = fs.readFileSync(png).toString("base64"); else {
    const r = await fetch("https://api.openai.com/v1/images/generations", { method: "POST", headers: { authorization: `Bearer ${env.OPENAI_API_KEY}`, "content-type": "application/json" }, body: JSON.stringify({ model: env.PROMIS_IMAGE_MODEL || "gpt-image-2.5-flare", prompt, size: "1024x1024", quality: "medium", background: "transparent", output_format: "png", n: 1 }) }), j = await r.json().catch(() => null);
    if (!r.ok || !j?.data?.[0]?.b64_json) { console.error("image failed for", a.id, r.status, j?.error?.code || ""); process.exit(2); } b64 = j.data[0].b64_json; fs.writeFileSync(png, Buffer.from(b64, "base64")); images++; }
  const base = `https://api.runpod.ai/v2/${env.PROMIS_3D_SF3D_ENDPOINT}`, H = { authorization: `Bearer ${env.RUNPOD_API_KEY}`, "content-type": "application/json" };
  const run = await (await fetch(base + "/run", { method: "POST", headers: H, body: JSON.stringify({ input: { image_base64: b64, resolution: 512, triangles: a.triangles, texture: a.texture } }) })).json(); if (!run.id) { console.error("job not accepted for", a.id, JSON.stringify(run).slice(0, 200)); process.exit(2); }
  let s; for (let n = 0; n < 240; n++) { await sleep(5000); s = await (await fetch(`${base}/status/${run.id}`, { headers: H })).json(); if (["COMPLETED", "FAILED", "CANCELLED", "TIMED_OUT"].includes(s.status)) break; }
  if (s.status !== "COMPLETED" || !s.output?.glb_base64) { console.error("model failed for", a.id, s.status, String(s.output?.error || s.error || "").slice(0, 200)); process.exit(2); }
  gpuMs += s.executionTime || 0; let buf = Buffer.from(s.output.glb_base64, "base64"); if (a.kind === "character") { try { const r = rig(buf, "biped"); buf = r.glb; console.log("  rigged", JSON.stringify({ arms: r.info.arms, stiff: r.info.stiff, cut: r.info.cut })); } catch (e) { console.log("  not rigged:", e.message); } }
  fs.writeFileSync(glb, buf); console.log("made", a.id, (buf.length / 1e6).toFixed(2), "MB");
}
if (!dry) console.log(`done: ${images} images drawn, ${(gpuMs / 1000).toFixed(0)} s of GPU. Look at every model before it goes in the game, and set its status in design.ts.`);
