// Builds Promis's motion library (scripts/motion-lib-data.mjs) from its sources: clips bought once (a Tripo-rigged file) and clips made
// from words (fal Hunyuan Motion results). node scripts/build-motion-lib.mjs <bought.glb> <made-dir> [extra.json:Name ...]
import fs from "node:fs"; import path from "node:path"; import { fromGlb, fromHunyuan, packLib, resample } from "./motion-lib.mjs";
const [, , bought, made, ...extra] = process.argv;
const keep = { Idle: "Idle", Walk: "Walk", Run: "Run", Jump: "Jump", Attack: "Lunge", Death: "Death", Hurt: "Hurt", Cast: "Cast", Sitting: "Sitting", Swim: "Swim", Greet: "Greet", Climb: "Climb", Shoot: "Shoot", Turn: null, Lying_Down: null };
/* Tripo's slash is a deep lunge that folds a short figure in two: it is kept as Lunge, and the made slashes are the strike chain */
const RENAME = { Attack2: "Attack", Attack3: "Attack2" };
const clips = [...fromGlb(fs.readFileSync(bought), keep).map((c) => ({ ...c, source: "bought: Tripo preset" }))];
for (const f of fs.readdirSync(made).filter((f) => /\.json$/.test(f) && f !== "batch.json")) { const m = JSON.parse(fs.readFileSync(path.join(made, f), "utf8")); clips.push({ ...fromHunyuan(m, RENAME[path.basename(f, ".json")] ?? path.basename(f, ".json")), source: `made: ${m.text}` }); }
for (const e of extra) { const [file, name] = e.split(":"), m = JSON.parse(fs.readFileSync(file, "utf8")); clips.push({ ...fromHunyuan(m, name), source: `made: ${m.text}` }); }
const slim = clips.map((c) => ((c.n - 1) / c.fps > 4 ? resample(c, 15) : c)); /* long loops at 15 frames a second */
const out = `// Promis's motion library, built by scripts/build-motion-lib.mjs on ${new Date().toISOString().slice(0, 10)}. ${slim.length} clips: bought once or made from words, kept on no figure, laid on any.\nexport default ${JSON.stringify({ version: 1, clips: packLib(slim) })};\n`;
fs.writeFileSync("scripts/motion-lib-data.mjs", out); console.log(slim.map((c) => `${c.name}:${((c.n - 1) / c.fps).toFixed(1)}s${c.fit != null ? " fit " + c.fit : ""}`).join("  "), "\nbytes", out.length);
