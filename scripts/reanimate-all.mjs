// Rigs every biped in the repository again with the current rigger (arms that hang and swing, the animation library's motion,
// cloth that follows the hips, the tear check), keeping the options each one was first rigged with in rig-figures.json.
import fs from "node:fs"; import path from "node:path"; import { rig, unrig, readGlb, RIG_VERSION } from "./rig-figure.mjs";
const list = JSON.parse(fs.readFileSync(new URL("./rig-figures.json", import.meta.url))), seen = new Set();
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : e.name.endsWith(".glb") ? [path.join(d, e.name)] : []));
for (const file of walk("public")) { const buf = fs.readFileSync(file), { json } = readGlb(buf), gen = (json.asset && json.asset.generator) || ""; if (!/rig-figure/.test(gen) || !json.skins) continue; const names = json.skins[0].joints.map((j) => json.nodes[j].name); if (!names.includes("arm_l")) continue;
  const opt = (list[file] && list[file][1]) || {}, r = rig(unrig(buf), "biped", opt); fs.writeFileSync(file, r.glb); console.log(file, JSON.stringify(r.info.strain), gen === RIG_VERSION ? "(again)" : ""); }
