// Rigs every figure listed in rig-figures.json in place. A file that already has a skeleton is left alone.
import fs from "node:fs"; import { rig, readGlb } from "./rig-figure.mjs";
const list = JSON.parse(fs.readFileSync(new URL("./rig-figures.json", import.meta.url)));
for (const [file, [kind, opt]] of Object.entries(list)) { const buf = fs.readFileSync(file); if (readGlb(buf).json.skins) { console.log("kept", file); continue; } const r = rig(buf, kind, opt || {}); fs.writeFileSync(file, r.glb); console.log("rigged", file, kind, r.info.bones, "bones", r.info.clips.length, "clips"); }
