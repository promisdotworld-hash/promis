// Rigs figures made by an older in-house rigger again with the current one (its own hand-made clips, no outside animation library).
//   node scripts/rerig-glbs.mjs <out-dir> <root> a.glb b.glb ...   writes <out-dir>/<path relative to root>; prints what it did
import fs from "node:fs"; import path from "node:path"; import { rerig, readGlb } from "./rig-figure.mjs";
const [, , out, root, ...files] = process.argv; let n = 0;
for (const f of files) { const buf = fs.readFileSync(f), gen = (readGlb(buf).json.asset || {}).generator || ""; let up = null; try { up = rerig(buf); } catch (e) { console.log("failed", f, String(e).slice(0, 120)); continue; }
  if (!up) { console.log("left", f, gen); continue; } const to = path.join(out, path.relative(root, f)); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, up); n++;
  const clips = (readGlb(up).json.animations || []).map((a) => a.name); console.log("rerigged", path.relative(root, f), buf.length, "->", up.length, clips.length, "clips"); }
console.log("done", n);
