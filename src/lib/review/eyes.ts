/**
 * What the eyes see, said as claims every world must meet, whatever its words (docs/loop/L4.md):
 * a world is built up round its start, its land is no larger than what stands on it can fill, the words of the idea show somewhere in it,
 * and nothing stands inside something else. Rules only: no model, no pictures, no charge.
 * These are the faults the top-down sheets of tests/harness/see-world.ts showed that the reviewer called "6 of 6".
 */
import type { Blueprint } from "@/lib/visual/blueprint";
import { stageProvides } from "@/lib/stage";
import { evalScript, walkableOf, type WorldScript } from "@/lib/visual/worldscript";
import type { Verdict, ClaimKind } from "./index";

const norm = (s: string) => String(s || "").toLowerCase().normalize("NFKD").replace(/\p{M}+/gu, "").replace(/[^\p{L}\p{N}\s-]/gu, " ").replace(/\s+/g, " ").trim(); /* FIX-LOOK: a letter's accent is dropped (å to a), never turned into a space: "Våghalsarnas" was read as "v" and "ghalsarnas" */
const stem = (w: string) => (w.length > 4 ? w.replace(/ies$/, "y").replace(/(ch|sh|x|ss)es$/, "$1").replace(/([^s])s$/, "$1") : w);
/** words that say nothing about what the place is */
const PLAIN = new Set(["a", "an", "the", "of", "and", "with", "to", "in", "on", "at", "by", "for", "from", "under", "over", "into", "that", "my", "its", "their", "some", "giant", "big", "small", "little", "old", "great", "huge", "inside", "back", "main", "world", "game", "place", "land", "full", "where", "you", "can", "are", "is", "has", "have", "there", "which", "who", "hero", "make", "made", "build", "want", "like", "very", "many", "few", "one", "two", "three", "en", "ett", "med", "och", "som", "min", "på", "i"]);
/** what a word may be called by the planner: the idea says "city", the script says "grid" */
const ALSO: Record<string, string[]> = {
  city: ["grid", "district", "downtown", "pavement", "asphalt"], town: ["walled", "village", "harbour", "ribbon", "radial", "grid", "square"], village: ["village", "ribbon", "radial", "farms", "harbour", "square"], kingdom: ["castle", "walled", "keep", "throne"], castle: ["castle", "walled", "keep"], walled: ["walled", "wall"],
  rain: ["rain", "storm", "wet"], neon: ["glow", "neon"], space: ["space", "deck", "orbital"], station: ["station", "deck", "room", "corridor"], underwater: ["dome", "coral", "kelp", "sea"], dome: ["dome"], desert: ["sand", "dune", "cacti", "desert", "dust", "redrock"], canyon: ["canyon", "gorge", "cut"], river: ["river"],
  tree: ["tree", "trunk", "moss", "branch"], volcano: ["volcano", "lavarock", "peak", "caldera"], lava: ["lava", "lavarock"], island: ["island", "coast", "harbour"], frozen: ["ice", "snow", "frozen"], lake: ["lake"], floating: ["floating", "void", "sky"], ruin: ["ruin"],
  crater: ["crater"], colony: ["colony", "base", "dome", "deck"], pirate: ["pirate", "harbour", "dock", "ship"], harbour: ["harbour", "dock", "pier", "quay"], harbor: ["harbour", "dock", "pier", "quay"], fjord: ["fjord", "cliff", "inlet"], whale: ["whale", "back"], sky: ["sky", "void", "floating"],
  swamp: ["swamp", "mud", "marsh", "bog"], terrace: ["terrace"], street: ["street", "ribbon", "grid"], jungle: ["jungle", "palms", "vine"], temple: ["temple", "shrine"], moon: ["moon", "crater", "space", "lunar"], base: ["base", "deck", "dome"], highway: ["highway", "overpass", "viaduct", "asphalt"], slum: ["slum", "shack", "shanty"],
  tropical: ["palms", "tropical"], haunted: ["haunted", "ghost", "grave", "fog"], wild: ["wild", "saloon", "dirt", "dust"], west: ["west", "saloon", "frontier"], cyber: ["cyber", "neon", "glow"],
  mountain: ["mountain", "peak", "ridge"], forest: ["forest", "pine", "round"], snow: ["snow"], farm: ["farm", "farms", "field"], market: ["market", "stall"], medieval: ["cobble", "walled", "castle", "timber"],
};
import { alikeScripts, enclosureOf } from "@/lib/visual/worldscript-traits";
import { missingParts, unwalked3d } from "@/lib/visual/worldscript-free";
export const scriptOf = (bp: Blueprint): WorldScript | null => ((bp.terrain as unknown as { format?: { script?: WorldScript } }).format?.script ?? null);
/** Everything in the world that carries a word: the land's name, its zones, how it is settled, what its ground and plants are, what stands and lives in it. */
/** LF1: what a game kit builds in the running game by itself (the kart kit's track, start grid, boost pads, item boxes and rivals are drawn by the engine, never written into the blueprint), so the reviewer does not call them missing. */
export const KIT_SAYS: Record<string, string> = {
  kart: "kart karts racing race racer track course circuit start grid starting line finish arch finish line drift drifting sparks boost boosts boost pads pad item box item boxes items rivals rival laps lap countdown minimap",
  obby: "obby obstacle course platforms platform jump jumping checkpoints parkour",
  "anime-arena": "arena fight fighter fighting duel combo rival",
  horde: "horde waves wave survive survival enemies",
  western: "western frontier saloon duel horse cowboy",
  farm: "farm farming crops plant harvest animals market",
  towers: "tower defence defense towers waves path",
  royale: "battle royale storm loot build building",
  moba: "lanes lane minions towers heroes",
  dungeon: "dungeon rooms loot boss",
  horror: "horror scary dark threat chase",
};
export const kitSays = (bp: Blueprint): string => { const k = (bp as unknown as { kit?: unknown }).kit, st = stageProvides(bp); return [typeof k === "string" ? KIT_SAYS[k] ?? "" : "", st.length ? st.join(", ") : "", String((bp as unknown as { codeSays?: unknown }).codeSays ?? "") /* LF10: what the world's own game code makes and does */].filter(Boolean).join(", "); }; /* STAGE-A: what the world's stage draws itself (a circuit's grandstands, its road and its sections) is present too */
export function sayOf(bp: Blueprint): string {
  const s = scriptOf(bp), T = bp.terrain as unknown as { surface?: unknown; form?: string; format?: { kind?: string } }, L = (bp.life ?? {}) as Record<string, unknown>, parts: string[] = [];
  if (s) { parts.push(s.name ?? "", ...s.zones.map((z) => z.name), ...s.settle.map((q) => q.kind), ...(s.rooms ?? []).map((r) => r.name ?? ""), ...s.water.map((w) => w.kind), ...s.ops.map((h) => h.op), s.void ? "void sky floating" : "", s.sea != null ? "sea coast" : "", s.overhead ? "dome overhead" : ""); const k = s.look; if (k) parts.push(k.ground ?? "", k.street ?? "", k.plants ?? "", k.grade ?? "", k.weather ?? "", k.glow ? "glow" : ""); }
  parts.push(typeof T.surface === "string" ? T.surface : JSON.stringify(T.surface ?? ""), T.form ?? "", T.format?.kind ?? "", String((L.env as { weather?: string } | undefined)?.weather ?? bp.effects?.weather ?? ""));
  for (const q of bp.structures) parts.push(q.kind, String((q as { family?: string }).family ?? ""), String((q as { name?: string }).name ?? ""), String((q.asset as { prompt?: string; ref?: string }).prompt ?? (q.asset as { ref?: string }).ref ?? ""));
  for (const p of bp.props) parts.push(p.kind, String((p.asset as { prompt?: string }).prompt ?? ""));
  for (const v of bp.vegetation) parts.push(`${v.family} ${v.kind}`);
  for (const r of bp.regions ?? []) parts.push(String((r as { name?: string }).name ?? ""), r.kind);
  for (const k of ["npcs", "foes", "pickups", "vehicles", "rides", "quests", "puzzles", "breakables"]) for (const q of (L[k] as { name?: string; kind?: string; title?: string; role?: string }[] | undefined) ?? []) parts.push(q.name ?? "", q.kind ?? "", q.title ?? "", q.role ?? "");
  const K = (bp as unknown as { kit?: { items?: { name?: string; prompt?: string }[] } }).kit; for (const q of K?.items ?? []) parts.push(q.name ?? "", q.prompt ?? "");
  parts.push(String((bp.play?.signature as { name?: string } | undefined)?.name ?? ""), kitSays(bp));
  return norm(parts.join(" "));
}
/** The words of the idea that name what the place is, each with whether the world carries it. */
export function wordsShown(words: string, bp: Blueprint): { word: string; shown: boolean }[] {
  const hay = sayOf(bp), seen = new Set<string>(), out: { word: string; shown: boolean }[] = [];
  for (const raw of norm(words.split(/[.!?\n]/)[0] ?? words).split(/[\s-]+/)) { const w = stem(raw); if (w.length < 3 || PLAIN.has(raw) || PLAIN.has(w) || seen.has(w)) continue; seen.add(w); out.push({ word: w, shown: hay.includes(w) || (ALSO[w] ?? []).some((a) => hay.includes(a)) }); if (out.length >= 8) break; }
  return out;
}
/** How much of the ground a player can walk lies within reach of something to see: a building, a named place, a prop. */
export function landUse(bp: Blueprint, reachM = 45): { walk: number; used: number; share: number; farthest: number } | null {
  const s = scriptOf(bp); if (!s || s.rooms?.length) return null; const enc = enclosureOf(s), ev = evalScript(s), ok = walkableOf(s, ev), n = 48, c = s.size / n, sp = bp.spawn ?? { x: 0, z: 0 };
  const pts: [number, number][] = [[sp.x, sp.z], ...bp.structures.map((q) => [q.x, q.z] as [number, number]), ...s.zones.map((z) => [z.x, z.z] as [number, number]), ...(s.sights ?? []).map((q) => [q.x, q.z] as [number, number]) /* a camp, a park, a field of wreckage: something to see */]; let walk = 0, used = 0;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const x = -s.size / 2 + (i + 0.5) * c, z = -s.size / 2 + (j + 0.5) * c; if (!ok(x, z) || (enc && Math.hypot(x - enc.x, z - enc.z) > enc.r / 0.8)) continue; /* the rock over a cave and the sea floor outside a dome are not the place */ walk++; if (pts.some((p) => Math.hypot(p[0] - x, p[1] - z) < reachM)) used++; }
  const far = bp.structures.filter((q) => q.kind !== "bridge").reduce((m, q) => Math.max(m, Math.hypot(q.x - sp.x, q.z - sp.z)), 0);
  return { walk, used, share: walk ? +(used / walk).toFixed(2) : 1, farthest: Math.round(far) };
}
/** Buildings that stand inside each other, and bridges that cross each other or run longer than a bridge can. */
export function clashes(bp: Blueprint): { overlap: number; longBridges: number; crossed: number } {
  const B = bp.structures.filter((q) => q.kind !== "bridge"), R = (q: { size?: number }) => Math.max(2, (q.size ?? 6) * 0.45); let overlap = 0;
  for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) if (Math.hypot(B[i].x - B[j].x, B[i].z - B[j].z) < (R(B[i]) + R(B[j])) * 0.8) overlap++;
  const br = bp.structures.filter((q) => q.kind === "bridge").map((q) => { const span = Number((q as { span?: number }).span ?? (q.size ?? 6) * 1.6), yaw = Number(q.yaw ?? 0), dx = Math.cos(yaw) * span / 2, dz = -Math.sin(yaw) * span / 2; return { a: [q.x - dx, q.z - dz], b: [q.x + dx, q.z + dz], span }; });
  const side = (p: number[], q: number[], r: number[]) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])); let crossed = 0;
  for (let i = 0; i < br.length; i++) for (let j = i + 1; j < br.length; j++) { const A = br[i], C = br[j]; if (side(A.a, A.b, C.a) * side(A.a, A.b, C.b) < 0 && side(C.a, C.b, A.a) * side(C.a, C.b, A.b) < 0) crossed++; }
  return { overlap, longBridges: br.filter((b) => b.span > 70).length, crossed };
}
let seq = 0;
/** The claims every world must meet, judged on the blueprint. */
/** How alike this world's land is to the most alike of the creator's earlier worlds (0 to 1), and which. */
export function ownWorld(bp: Blueprint, earlier: Blueprint[]): { alike: number; index: number } { const s = scriptOf(bp); let alike = 0, index = -1; if (!s) return { alike, index }; earlier.forEach((e, i) => { const o = scriptOf(e); if (!o) return; const a = alikeScripts(s, o); if (a > alike) { alike = a; index = i; } }); return { alike, index }; }
export function eyeVerdicts(words: string, bp: Blueprint, o: { earlier?: Blueprint[] } = {}): Verdict[] {
  const out: Verdict[] = [], v = (kind: ClaimKind, text: string, weight: number, ok: boolean | "partly", evidence: string) => out.push({ claim: { id: `e${++seq}-${kind}`, kind, text, weight, words: [] }, state: ok === true ? "met" : ok === "partly" ? "partly" : "missing", evidence, by: "structure" });
  const s = scriptOf(bp), t = ` ${norm(words)} `, inside = !!(s?.rooms?.length) || !!(bp as unknown as { interior?: unknown }).interior, sp = bp.spawn ?? { x: 0, z: 0 }, B = bp.structures.filter((q) => q.kind !== "bridge");
  /* FIX-LOOK: a world whose space was built from its own design (the city, the inside, the arena, the track) is judged by that design: its
     buildings are the space's own (a city's towers are not "structures"), its title is a name and not a list of things to show, and a flat street
     ground alike to an earlier city is not a copied map. Only the checks that still mean something there are run. */
  const designed = !!(bp as unknown as { gdd?: unknown }).gdd || (bp as unknown as { stage?: { by?: string } }).stage?.by === "space";
  const wild = designed || /\b(wilderness|empty|lonely|deserted|abandoned|nobody|no one|uninhabited|ödemark|öde)\b/.test(t), dense = /\b(city|cities|town|downtown|metropolis|district|neon|urban|street grid|walled|market town|stad|staden)\b/.test(t);
  /* 1. something to see where the player starts: the dense places are judged harder by placeVerdicts */
  if (!inside && !wild && !dense) { const near = B.filter((q) => Math.hypot(q.x - sp.x, q.z - sp.z) < 60).length; v("place", "there is a place to be where you start (buildings round the start)", 2, near >= 8 ? true : near >= 4 ? "partly" : false, `${near} buildings within 60 m of the start, ${B.length} in the whole world`); }
  /* 2. the land is as large as what stands on it can fill */
  const use = landUse(bp); if (use && !wild && use.walk > 0) v("place", "the land is filled: no large empty ground with nothing on it", 2, use.share >= 0.5 ? true : use.share >= 0.28 ? "partly" : false, `${Math.round(use.share * 100)}% of the walkable ground lies within 45 m of a building or a named place (land ${Math.round(s!.size)} m wide, the farthest building ${use.farthest} m from the start)`);
  /* 3. the idea's own words show in the world */
  const ws = designed ? [] : wordsShown(words, bp); if (ws.length) { const no = ws.filter((w) => !w.shown).map((w) => w.word), share = 1 - no.length / ws.length; v("place", `the world shows its own words (${ws.map((w) => w.word).join(", ")})`, 3, !no.length ? true : share >= 0.5 ? "partly" : false, no.length ? `nothing in the world says: ${no.join(", ")}` : "each of them names something in the world"); }
  /* 4. nothing stands in something else */
  const c = clashes(bp); if (B.length || c.longBridges || c.crossed) v("place", "nothing stands inside something else and bridges are short and do not cross", 1, c.overlap + c.crossed + c.longBridges === 0 ? true : c.overlap + c.crossed + c.longBridges <= 2 ? "partly" : false, `${c.overlap} buildings overlap, ${c.crossed} bridges cross, ${c.longBridges} bridges are longer than 70 m`);
  /* 5. the world is its own: not the map of a world this creator already has */
  if (o.earlier?.length && !designed) { const w = ownWorld(bp, o.earlier); v("place", "this world is its own place, not the map of one you already made", 3, w.alike < 0.7 ? true : w.alike < 0.85 ? "partly" : false, w.index < 0 ? "no earlier world has a land to compare" : `${Math.round(w.alike * 100)}% alike to your earlier world ${w.index + 1}`); }
  /* 6. a place composed freely (round 7): every thing the words name stands in it by name, and every raised level can be got onto */
  { const fs = scriptOf(bp); if (fs && (fs.forms?.length || String(fs.name ?? "").startsWith("free:"))) { const miss = missingParts(fs, words), lost = unwalked3d(fs); v("place", "every thing your words name stands in the place, and every level of it can be reached", 3, !miss.length && !lost.length ? true : miss.length + lost.length <= 1 ? "partly" : false, miss.length || lost.length ? `${miss.length ? `not in the place by name: ${miss.join(", ")}` : ""}${miss.length && lost.length ? "; " : ""}${lost.length ? `cannot be got onto: ${lost.join(", ")}` : ""}` : `${fs.forms?.length ?? 0} pieces, all named things present`); } }
  return out;
}
