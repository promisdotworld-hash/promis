/* CORE-2: a live check of the space step with the real model, on a GDD that scripts/core-live.ts wrote (research and GDD first, then this).
 * Not a test: it encodes no expected answer. It prints the space the level architect built and what the builders made of it.
 *   set -a; . ./.env.local; set +a; node_modules/.bin/vite-node --config vitest.config.ts scripts/core2-live.ts -- <dir with core-live-N.json> [N ...]
 * About 0.03 to 0.06 USD per prompt (one Sonnet call, one repair at most). Never builds a world, never deploys, no assets. */
import fs from "node:fs";
import path from "node:path";
import type { ModelCall } from "@/lib/anthropic";
import { callUsd } from "@/lib/usage";
import { gddLines, type GDD } from "@/lib/creation/gdd";
import { designSpace, spaceLines, buildSpaceInterior, roomThings, terrainScript, spaceScript } from "@/lib/creation/space";
import { evalScript, scriptStats } from "@/lib/visual/worldscript";

const args = process.argv.slice(2).filter((a) => a !== "--"), dir = args.shift() ?? "core-live-out", which = args.length ? args.map(Number) : [0];
for (const i of which) {
  const doc = JSON.parse(fs.readFileSync(path.join(dir, `core-live-${i}.json`), "utf8")) as { words: string; gdd: GDD; research?: { visual?: string[] } };
  const sink: ModelCall[] = [], t0 = Date.now(), sp = await designSpace(doc.gdd, gddLines(doc.gdd), { sink, visual: doc.research?.visual?.slice(0, 6) }), ms = Date.now() - t0, usd = sink.reduce((n, c) => n + (callUsd(c) ?? 0), 0);
  const out: string[] = [`PROMPT: ${doc.words}`, `GDD: ${doc.gdd.title}, framing ${doc.gdd.world.framing}, ${doc.gdd.world.size} m; spaces ${doc.gdd.world.spaces.map((s) => s.name).join(", ")}`, `space ${(ms / 1000).toFixed(1)} s, ${usd.toFixed(3)} USD, by ${sp.plan.by}${sp.faults.length ? `, faults left: ${sp.faults.join("; ")}` : ""}${sp.error ? `, error ${sp.error}` : ""}`, ...spaceLines(sp.plan), ""];
  if (sp.plan.interior && sp.plan.tools.includes("interior")) {
    const I = buildSpaceInterior(sp.plan.interior, 7), t = roomThings(I.interior, sp.plan.interior.things, I.gap);
    out.push(`BUILT: interior ${Math.round(I.W)} m long, ${sp.plan.interior.floors} floors, kind ${I.interior.kind}, walls ${I.interior.wall}, light ${I.interior.light}`);
    for (let f = 0; f < sp.plan.interior.floors; f++) out.push(`  floor ${f + 1}: ${I.interior.rooms.filter((r) => (r.deck ?? 0) === f).map((r) => `${r.name} [${r.role}] ${r.w}x${r.d}`).join(" | ")}`);
    const st = (I.interior as { stairs?: { from: number; to: number }[] }).stairs ?? []; out.push(`  stairs ${st.map((s) => `${s.from + 1}>${s.to + 1}`).join(", ") || "none"}; lifts ${I.interior.lifts?.length ?? 0}; doors ${I.interior.doors.length}; things placed ${t.props.length} (${t.fams.map((f) => f.name).join(", ")})`);
  } else {
    const sc = sp.plan.terrain ? terrainScript(sp.plan.terrain, sp.plan.size, 7) : spaceScript(sp.plan, 7), ev = evalScript(sc), stats = scriptStats(sc) as Record<string, unknown>;
    out.push(`BUILT: land ${sc.size} m, ops ${sc.ops.map((o) => o.op).join(", ")}, water ${sc.water.map((w) => w.kind).join(", ") || "none"}, look ${JSON.stringify(sc.look)}${sc.walking ? `, walking creature` : ""}, spawn ${sc.spawn?.x},${sc.spawn?.z} at ${ev.height(sc.spawn?.x ?? 0, sc.spawn?.z ?? 0).toFixed(1)} m`);
    out.push(`  heights at features: ${(sp.plan.terrain?.features ?? []).map((f) => `${f.kind} ${ev.height(f.x, f.z).toFixed(1)} m`).join(", ") || "none"}; stats ${JSON.stringify(stats).slice(0, 300)}`);
  }
  const text = out.join("\n"); fs.writeFileSync(path.join(dir, `core2-space-${i}.txt`), text); fs.writeFileSync(path.join(dir, `core2-space-${i}.json`), JSON.stringify(sp, null, 2)); console.log(text);
}
