/**
 * A world's rules of play, as data: "when this happens, if these hold, do these", over named state, timers, zones and tagged things.
 * The engine runs them (engine/src/99999g-rules.js: pkRulesCore); this file is the server's half: the shape, the clean-up of what a model
 * wrote (only the known words, everything capped), the repair of what it forgot (zones it named and never placed, a win nothing can reach),
 * and eight games written from words when no model is there: a race, waves, deliver, survive, stealth, capture the flag, a farm, a puzzle.
 * The three lists are the whole language and must equal the engine's (tests/rules-language.test.ts holds them together).
 */
export const TRIGGERS = ["start", "every", "timer", "enter", "leave", "near", "interact", "defeat", "hit", "collect", "state", "gone", "down", "seen", "event", "heard", "harm", "talk", "act", "course"] as const;
export const CONDS = ["state", "count", "dist", "has", "time", "carry", "ready", "counter", "in", "chance", "facing", "bag"] as const;
export const ACTIONS = ["set", "add", "timer", "stop", "spawn", "remove", "move", "patrol", "open", "close", "toggle", "give", "take", "coins", "hurt", "heal", "teleport", "say", "objective", "sound", "camera", "weather", "time", "win", "lose", "checkpoint", "restart", "carry", "drop", "return", "cool", "emit", "quest", "mul", "rand", "min", "max", "mod", "count", "ask", "place", "team", "follow", "unfollow", "talk", "buy", "sell", "craft", "push", "throw", "rotate", "noise", "harm", "shoot", "mode"] as const;
export const LIMITS = { rules: 80, zones: 40, things: 40, templates: 12, ui: 8, state: 64, actionsPerRule: 16, condsPerRule: 6 } as const;
export const GENRES = ["race", "waves", "deliver", "survive", "stealth", "ctf", "farm", "puzzle"] as const;
export type Genre = (typeof GENRES)[number];
type J = Record<string, unknown>;
export interface Trigger extends J { t: (typeof TRIGGERS)[number] }
export interface Cond extends J { c: (typeof CONDS)[number] }
export interface Action extends J { a: (typeof ACTIONS)[number] }
export interface Rule { id?: string; on: Trigger; if?: Cond[]; do: Action[]; once?: boolean; where?: "host" | "each" }
export interface Zone { id: string; x: number; z: number; r: number; color?: string; hidden?: boolean }
/** What a script may set in the world: the first ten are the engine's own art; a person can be talked to, a beast is led or herded, a block is pushed, carried, thrown or stacked, a stall trades, a plot grows. */
export const THING_KINDS = ["flag", "door", "switch", "crop", "base", "pickup", "marker", "guard", "tower", "trap", "person", "beast", "block", "stall", "plot"] as const;
export interface Thing extends J { id: string; kind: (typeof THING_KINDS)[number]; x?: number; z?: number; at?: string; tag?: string; color?: string }
/** What can be spawned or set down by the player (the action "place"): a tower strikes foes in its range, a trap the one that steps on it. */
export const TEMPLATE_KINDS = ["foe", "pickup", "marker", "tower", "trap", "crop", "flag", "switch", "base", "person", "beast", "block"] as const;
export interface Template extends J { id: string; kind: (typeof TEMPLATE_KINDS)[number]; name?: string; hp?: number; damage?: number }
export interface UiRow { kind: "counter" | "timer" | "progress" | "text"; label?: string; value?: string; of?: number | string; text?: string }
export interface RulesScript { genre?: string; title?: string; state?: Record<string, number>; shared?: string[]; zones: Zone[]; things?: Thing[]; templates?: Template[]; ui?: UiRow[]; rules: Rule[]; win?: string; lose?: string }
/** What of the world the rules may lean on: where the hero starts, how big it is, and the tags that already stand in it. */
export interface WorldPoints { spawn: { x: number; z: number }; size: number; tags?: string[]; /** words for the kind of place this is (pirate harbour, space station): names of people are chosen to fit */ place?: string; /** the player drives or is a hand over the land (P's play modes: hero vehicle or none): nothing that must be fought on foot is set down */ calm?: boolean; /** the world's own named places (the market, the vault, the pier), nearest the start first: a composed game sets its things there, not on a ring */ places?: { name: string; x: number; z: number; r?: number; kind?: string }[] }

const str = (v: unknown, n: number) => String(v ?? "").replace(/[\u0000-\u001f<>]/g, " ").replace(/\u2014|\u2013/g, ",").trim().slice(0, n);
const fin = (v: unknown, d = 0, lo = -1e6, hi = 1e6) => { const n = typeof v === "boolean" ? +v : Number(v); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : d; };
const idOf = (v: unknown) => str(v, 40).replace(/[^a-zA-Z0-9_$-]/g, "-");
/** A value in a rule: a number, or "$name" for the state of that name. Anything else becomes a number. */
const val = (v: unknown): number | string => (typeof v === "string" && /^\$[a-zA-Z0-9_]{1,40}$/.test(v) ? v : fin(v));
const flat = (o: unknown, depth = 0): J => { const out: J = {}; if (!o || typeof o !== "object" || Array.isArray(o)) return out; let n = 0; for (const [k, v] of Object.entries(o as J)) { if (++n > 16 || !/^[a-zA-Z][a-zA-Z0-9]{0,15}$/.test(k)) continue;
  if (typeof v === "number" || typeof v === "boolean") out[k] = fin(v); else if (k === "op") out[k] = [">", ">=", "<", "<=", "==", "!="].includes(String(v)) ? String(v) : "=="; else if (typeof v === "string") out[k] = /^\$/.test(v) ? val(v) : str(v, /^(text|sub|label|title)$/.test(k) ? 200 : 60);
  else if (Array.isArray(v) && depth < 1) out[k] = v.slice(0, 12).map((q) => (typeof q === "object" && q ? flat(q, depth + 1) : typeof q === "number" ? fin(q) : str(q, k === "lines" ? 200 : 40))); else if (v && typeof v === "object" && depth < 1) out[k] = flat(v, depth + 1); } return out; };

/** The places a script may put things when it names a place the world does not have: a ring round where the hero starts. */
/** The world's own place a zone id names ("market", "the-old-vault"): a zone the rules name and do not place stands there. */
export function placeNamed(w: WorldPoints, id: string): { x: number; z: number } | null { const ps = w.places; if (!ps || !ps.length) return null; const words = String(id || "").toLowerCase().split(/[^a-zåäö]+/).filter((x) => x.length > 3 && x !== "zone" && x !== "place"); for (const h of words) { const p = ps.find((q) => String(q.name || "").toLowerCase().split(/[^a-zåäö]+/).includes(h)); if (p) return { x: +p.x.toFixed(1), z: +p.z.toFixed(1) }; } return null; }
export function ringAt(w: WorldPoints, i: number, n: number, k = 1): { x: number; z: number } { const R = Math.max(18, Math.min(70, w.size * 0.12)) * k, a = (i / Math.max(1, n)) * Math.PI * 2 + 0.6; return { x: +(w.spawn.x + Math.cos(a) * R).toFixed(1), z: +(w.spawn.z + Math.sin(a) * R).toFixed(1) }; }
const SPECIAL = new Set(["hero", "$it", "checkpoint"]);

/** Cleans a script a model (or anyone) wrote: only the language's own words, every list and number capped, names made safe. Never throws. */
export function cleanRules(raw: unknown): RulesScript {
  const r = (raw && typeof raw === "object" ? raw : {}) as J, arr = (v: unknown, n: number) => (Array.isArray(v) ? v.slice(0, n) : []);
  const zones: Zone[] = arr(r.zones, LIMITS.zones).map((z) => z as J).filter((z) => z && z.id != null).map((z) => ({ id: idOf(z.id), x: fin(z.x), z: fin(z.z), r: fin(z.r, 4, 0.5, 60), ...(typeof z.color === "string" && /^#[0-9a-f]{6}$/i.test(z.color) ? { color: z.color } : {}), ...(z.hidden ? { hidden: true } : {}) }));
  const things = arr(r.things, LIMITS.things).map((t) => flat(t)).filter((t) => t.id != null && (THING_KINDS as readonly string[]).includes(String(t.kind))).map((t) => ({ ...t, id: idOf(t.id) })) as Thing[];
  const templates = arr(r.templates, LIMITS.templates).map((t) => flat(t)).filter((t) => t.id != null).map((t) => ({ ...t, id: idOf(t.id), kind: (TEMPLATE_KINDS as readonly string[]).includes(String(t.kind)) ? t.kind : "foe" })) as Template[];
  const state: Record<string, number> = {}; for (const [k, v] of Object.entries((r.state && typeof r.state === "object" ? r.state : {}) as J).slice(0, LIMITS.state)) if (/^[a-zA-Z_][a-zA-Z0-9_]{0,39}$/.test(k)) state[k] = fin(v);
  const rules: Rule[] = []; for (const x of arr(r.rules, LIMITS.rules)) { const q = (x && typeof x === "object" ? x : {}) as J, on = flat(q.on); if (!TRIGGERS.includes(on.t as never)) continue;
    const conds = arr(q.if, LIMITS.condsPerRule).map((c) => flat(c)).filter((c) => CONDS.includes(c.c as never)) as Cond[], acts = arr(q.do, LIMITS.actionsPerRule).map((a) => flat(a)).filter((a) => ACTIONS.includes(a.a as never)) as Action[]; if (!acts.length) continue;
    rules.push({ ...(q.id != null ? { id: idOf(q.id) } : {}), on: on as Trigger, ...(conds.length ? { if: conds } : {}), do: acts, ...(q.once ? { once: true } : {}), ...(q.where === "host" || q.where === "each" ? { where: q.where } : {}) }); }
  const ui = arr(r.ui, LIMITS.ui).map((u) => flat(u)).filter((u) => ["counter", "timer", "progress", "text"].includes(String(u.kind))) as unknown as UiRow[];
  return { ...(r.genre ? { genre: idOf(r.genre) } : {}), ...(r.title ? { title: str(r.title, 60) } : {}), state, ...(Array.isArray(r.shared) ? { shared: r.shared.slice(0, 16).map((s) => idOf(s)).filter((s) => s in state) } : {}), zones, ...(things.length ? { things } : {}), ...(templates.length ? { templates } : {}), ...(ui.length ? { ui } : {}), rules, ...(r.win ? { win: str(r.win, 120) } : {}), ...(r.lose ? { lose: str(r.lose, 120) } : {}) };
}

const places = (s: RulesScript): string[] => { const out: string[] = []; for (const r of s.rules) { if (r.on.t === "enter" || r.on.t === "leave") out.push(String(r.on.zone)); for (const c of r.if ?? []) if (c.c === "in" && typeof c.zone === "string") out.push(c.zone); for (const a of r.do) { if ((a.a === "spawn" || a.a === "throw" || a.a === "noise" || a.a === "drop") && typeof a.at === "string") out.push(a.at); if ((a.a === "teleport" || a.a === "move") && typeof a.to === "string" && !a.to.includes("{")) out.push(a.to); /* "base{team}" names one of several zones, each of which the script must have */ if (a.a === "checkpoint" && typeof a.at === "string") out.push(a.at); if (a.a === "patrol" && Array.isArray(a.path)) for (const p of a.path) if (typeof p === "string") out.push(p); } } for (const t of s.things ?? []) if (typeof t.at === "string") out.push(t.at); return out; };
const tagsOf = (s: RulesScript): Set<string> => { const out = new Set<string>(["hero", "foe", "npc", "vehicle", "pickup", "boss"]); for (const t of s.things ?? []) { out.add(t.id); out.add(String(t.kind)); if (t.tag) out.add(String(t.tag)); for (const g of (Array.isArray(t.tags) ? t.tags : []) as unknown[]) out.add(String(g)); } for (const t of s.templates ?? []) out.add(t.id); for (const r of s.rules) for (const a of r.do) if (a.a === "spawn" && a.tag) out.add(String(a.tag)); return out; };
/** Whether what a rule waits for can happen at all in this script: its timer is started, its state is written, its zone or tag exists. */
export function reachable(s: RulesScript, r: Rule, worldTags: string[] = []): boolean { const acts = s.rules.flatMap((q) => q.do), tags = tagsOf(s); for (const t of worldTags) tags.add(t);
  switch (r.on.t) { case "timer": return acts.some((a) => a.a === "timer" && a.name === r.on.name); case "state": return r.on.name != null && (String(r.on.name) in (s.state ?? {}) && acts.some((a) => (["set", "add", "mul", "rand", "min", "max", "mod"].includes(a.a) && a.name === r.on.name) || (a.a === "team" && String(a.name ?? "team") === r.on.name) || ((a.a === "buy" || a.a === "sell") && String(a.with ?? "gold") === r.on.name))); case "enter": case "leave": return s.zones.some((z) => z.id === String(r.on.zone));
    case "near": case "interact": case "gone": case "talk": case "harm": return tags.has(String(r.on.tag)); case "seen": return tags.has(String(r.on.by)); case "heard": return tags.has(String(r.on.by)) && acts.some((a) => a.a === "noise"); case "defeat": case "hit": case "collect": return r.on.tag == null || tags.has(String(r.on.tag)); case "event": { const m = /^placed:(.+)$/.exec(String(r.on.name ?? "")); return !m || acts.some((a) => a.a === "place" && String(a.template) === m[1]); /* something is only ever set down by a rule that lets the player do it */ } default: return true; } }

/**
 * Makes a cleaned script playable in this world: every place it names and never placed becomes a zone on a ring round the start, state it
 * reads and never declared starts at 0, a game with no win that can be reached gets one (and says so in notes), so nothing a model forgot
 * leaves the player in a game that cannot end.
 */
export function validateRules(raw: unknown, w: WorldPoints): { script: RulesScript; notes: string[] } {
  const s = cleanRules(raw), notes: string[] = [], have = new Set(s.zones.map((z) => z.id)), tags = tagsOf(s); for (const t of w.tags ?? []) tags.add(t);
  const missing = [...new Set(places(s))].filter((p) => p && !SPECIAL.has(p) && !have.has(p) && !tags.has(p)); missing.forEach((id, i) => { if (s.zones.length >= LIMITS.zones) return; const p = placeNamed(w, id) ?? ringAt(w, i, Math.max(3, missing.length)); s.zones.push({ id, x: p.x, z: p.z, r: 5 }); }); if (missing.length) notes.push(`placed ${missing.length} zones the rules named: ${missing.slice(0, 6).join(", ")}`);
  s.state = s.state ?? {}; for (const r of s.rules) { for (const c of r.if ?? []) if (c.c === "state" && typeof c.name === "string" && !(c.name in s.state)) s.state[c.name] = 0; if (r.on.t === "state" && typeof r.on.name === "string" && !(r.on.name in s.state)) s.state[r.on.name] = 0; for (const a of r.do) if (["set", "add", "mul", "rand", "min", "max", "mod"].includes(a.a) && typeof a.name === "string" && !(a.name in s.state) && Object.keys(s.state).length < LIMITS.state) s.state[a.name] = 0; else if (a.a === "team" && !(String(a.name ?? "team") in s.state)) s.state[String(a.name ?? "team")] = 0; else if ((a.a === "buy" || a.a === "sell") && !(String(a.with ?? "gold") in s.state) && Object.keys(s.state).length < LIMITS.state) s.state[String(a.with ?? "gold")] = 0; }
  for (const u of s.ui ?? []) if (u.kind !== "timer" && u.kind !== "text" && typeof u.value === "string" && !(u.value in s.state)) s.state[u.value] = 0;
  const before = s.rules.length; for (let n = -1; n !== s.rules.length;) { n = s.rules.length; s.rules = s.rules.filter((r) => reachable(s, r, w.tags)); } /* to the end: a rule that went may have held the only timer or number another waits for */ if (s.rules.length < before) notes.push(`dropped ${before - s.rules.length} rules that wait for something this world does not have`);
  const wins = s.rules.filter((r) => r.do.some((a) => a.a === "win"));
  if (!wins.length) { s.rules.unshift({ on: { t: "start" }, do: [{ a: "timer", name: "playtime", s: 180 }] }); s.rules.push({ on: { t: "timer", name: "playtime" }, do: [{ a: "win", text: s.win || "Time is up: well played" }] }); if (!(s.ui ?? []).some((u) => u.kind === "timer")) s.ui = [...(s.ui ?? []), { kind: "timer" as const, label: "Time", value: "playtime" }].slice(0, LIMITS.ui); notes.push("no way to win could be reached: the game now ends well after three minutes"); }
  return { script: s, notes };
}

/** What is wrong with a script as it was written, in words a writer can act on: words the language does not have, rules that wait for something that never comes, no way to win. Empty when it is sound. */
export function rulesProblems(raw: unknown, w: WorldPoints): string[] { const out: string[] = [], r = (raw && typeof raw === "object" ? raw : {}) as J, list = Array.isArray(r.rules) ? (r.rules as J[]) : []; if (!list.length) return ["the script has no rules"];
  const bad = new Set<string>(); for (const q of list.slice(0, LIMITS.rules)) { const on = (q?.on ?? {}) as J; if (!TRIGGERS.includes(on.t as never)) bad.add(`trigger "${str(on.t, 20)}"`); for (const c of (Array.isArray(q?.if) ? q.if : []) as J[]) if (!CONDS.includes(c?.c as never)) bad.add(`condition "${str(c?.c, 20)}"`); for (const a of (Array.isArray(q?.do) ? q.do : []) as J[]) if (!ACTIONS.includes(a?.a as never)) bad.add(`action "${str(a?.a, 20)}"`); }
  if (bad.size) out.push(`these are not words of the language: ${[...bad].slice(0, 8).join(", ")}`); for (const t of (Array.isArray(r.things) ? r.things : []) as J[]) if (t && !(THING_KINDS as readonly string[]).includes(String(t.kind))) { out.push(`a thing of kind "${str(t.kind, 20)}" does not exist (use ${THING_KINDS.join(", ")})`); break; }
  for (const n of validateRules(raw, w).notes) if (/dropped|no way to win/.test(n)) out.push(n); return out; }

/** Which of the eight games the words describe, if any (English and Swedish). */
export function genreOf(words: string): Genre | null { const t = ` ${words.toLowerCase()} `;
  if (/capture the flag|\bctf\b|ta flaggan|erövra flaggan|steal (the|their) flag/.test(t)) return "ctf";
  if (/\b(race|racing|laps?|race ?track|grand prix|time trial)\b|kapplöpning|\blopp\b|\bvarv\b|tävla/.test(t)) return "race";
  if (/\bwaves?\b|tower defen[cs]e|defend (the|my|our)|horde mode|\bvågor\b|försvara/.test(t)) return "waves";
  if (/\bsurviv\w*|last as long|hold out|överlev/.test(t)) return "survive";
  if (/\b(stealth|sneak\w*|unseen|undetected|infiltrat\w*|heist|guards? (with|that) see)\b|smyg\w*|osedd/.test(t)) return "stealth";
  if (/\b(farm\w*|crops?|harvest\w*|grow (and|then) sell|plant (and|then)|sell (them|crops))\b|odla\w*|skörda\w*|\bgård\b/.test(t)) return "farm";
  if (/\b(deliver\w*|courier|parcels?|packages?|fetch quest|bring .* to the)\b|leverera\w*|paket/.test(t)) return "deliver";
  if (/\b(puzzle\w*|switch(es)?|levers?|riddle|escape room|open the (door|gate|vault))\b|pussel|spak\w*|gåta/.test(t)) return "puzzle";
  return null; }
const numIn = (t: string, re: RegExp, d: number, lo: number, hi: number) => { const m = re.exec(t.toLowerCase()); const words: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, en: 1, två: 2, tre: 3, fyra: 4, fem: 5, sex: 6, sju: 7, åtta: 8, nio: 9, tio: 10 }; const n = m ? (Number(m[1]) || words[m[1]] || d) : d; return Math.max(lo, Math.min(hi, n)); };

/** One of the eight games, written for this world from its own start point: the fallback when no model writes the rules, and a base a model may change. */
export function rulesForGenre(g: Genre, w: WorldPoints, words = ""): RulesScript {
  const P = (i: number, n: number, k = 1) => ringAt(w, i, n, k), raider: Template = { id: "raider", kind: "foe", name: "Raider", hp: 40, damage: 8 }, s0 = w.spawn, N = "(\\d+|one|two|three|four|five|six|seven|eight|nine|ten|en|två|tre|fyra|fem|sex|sju|åtta|nio|tio)";
  switch (g) {
    case "race": { const laps = numIn(words, new RegExp(`${N}\\s*(laps?|varv)`), 3, 1, 9), n = 6, secs = 50 * laps + 30, zones: Zone[] = Array.from({ length: n }, (_, i) => ({ id: `cp${i + 1}`, ...P(i, n), r: 6, color: "#ffd86b" }));
      return { genre: g, title: "The race", state: { next: 1, lap: 0 }, zones, ui: [{ kind: "counter", label: "Lap", value: "lap", of: laps }, { kind: "timer", label: "Time", value: "race" }],
        rules: [{ on: { t: "start" }, do: [{ a: "objective", text: `Race through the rings in order: ${laps} laps` }, { a: "timer", name: "race", s: secs }, { a: "checkpoint", at: "hero" }] },
          ...zones.map((z, i): Rule => ({ on: { t: "enter", zone: z.id }, if: [{ c: "state", name: "next", op: "==", v: i + 1 }], do: [{ a: "set", name: "next", v: i + 1 === n ? 1 : i + 2 }, { a: "sound", name: "pickup" }, ...(i + 1 === n ? [{ a: "add", name: "lap", v: 1 } as Action, { a: "say", text: "Lap {lap}" } as Action] : [])] })),
          { on: { t: "state", name: "lap", op: ">=", v: laps }, do: [{ a: "win", text: "You won the race" }] }, { on: { t: "timer", name: "race" }, do: [{ a: "lose", text: "Out of time" }] }], win: "You won the race", lose: "Out of time" }; }
    case "waves": { const waves = numIn(words, new RegExp(`${N}\\s*(waves?|vågor)`), 5, 1, 12), gate = P(0, 4, 0.8);
      return { genre: g, title: "Hold the line", state: { wave: 0, n: 2 }, zones: [{ id: "gate", ...gate, r: 6, hidden: true }], templates: [raider], ui: [{ kind: "counter", label: "Wave", value: "wave", of: waves }],
        rules: [{ on: { t: "start" }, do: [{ a: "objective", text: `Hold out for ${waves} waves` }, { a: "timer", name: "next", s: 4 }] },
          { on: { t: "timer", name: "next" }, do: [{ a: "add", name: "wave", v: 1 }, { a: "say", text: "Wave {wave}" }, { a: "spawn", template: "raider", at: "gate", n: "$n", pattern: "ring", radius: 5, tag: "wave" }, { a: "add", name: "n", v: 1 }] },
          { on: { t: "gone", tag: "wave" }, if: [{ c: "state", name: "wave", op: ">=", v: waves }], do: [{ a: "win", text: "The line held" }] }, { on: { t: "gone", tag: "wave" }, if: [{ c: "state", name: "wave", op: "<", v: waves }], do: [{ a: "heal", n: 1 }, { a: "timer", name: "next", s: 5 }] },
          { on: { t: "down" }, do: [{ a: "lose", text: "The line broke" }] }], win: "The line held", lose: "The line broke" }; }
    case "deliver": { const n = numIn(words, new RegExp(`${N}\\s*(parcels?|packages?|paket)`), 5, 2, 10), depot = { x: +(s0.x + 6).toFixed(1), z: +(s0.z + 6).toFixed(1) };
      return { genre: g, title: "Deliveries", state: { carrying: 0, delivered: 0 }, zones: [{ id: "depot", ...depot, r: 4, color: "#7ff3ff" }], things: Array.from({ length: n }, (_, i) => ({ id: `parcel${i + 1}`, kind: "pickup" as const, tag: "parcel", ...P(i, n), color: "#ffb347" })),
        ui: [{ kind: "counter", label: "Carrying", value: "carrying" }, { kind: "progress", label: "Delivered", value: "delivered", of: n }, { kind: "timer", label: "Time", value: "run" }],
        rules: [{ on: { t: "start" }, do: [{ a: "objective", text: "Fetch the parcels and bring them to the depot" }, { a: "timer", name: "run", s: 40 * n + 40 }] }, { on: { t: "collect", tag: "parcel" }, do: [{ a: "add", name: "carrying", v: 1 }, { a: "sound", name: "pickup" }] },
          { on: { t: "enter", zone: "depot" }, if: [{ c: "state", name: "carrying", op: ">", v: 0 }], do: [{ a: "add", name: "delivered", v: "$carrying" }, { a: "set", name: "carrying", v: 0 }, { a: "say", text: "Delivered {delivered}" }] },
          { on: { t: "state", name: "delivered", op: ">=", v: n }, do: [{ a: "win", text: "Every parcel delivered" }] }, { on: { t: "timer", name: "run" }, do: [{ a: "lose", text: "Too slow" }] }], win: "Every parcel delivered", lose: "Too slow" }; }
    case "survive": { const secs = numIn(words, /(\d+)\s*(seconds?|sekunder|s\b)/, 0, 0, 900) || numIn(words, /(\d+)\s*(minutes?|minuter)/, 0, 0, 15) * 60 || 90;
      return { genre: g, title: "Survive", state: { n: 2 }, zones: [], templates: [raider], ui: [{ kind: "timer", label: "Survive", value: "survive" }],
        rules: [{ on: { t: "start" }, do: [{ a: "objective", text: "Stay alive until the time runs out" }, { a: "timer", name: "survive", s: secs }] }, { on: { t: "every", s: 9 }, do: [{ a: "spawn", template: "raider", at: "hero", n: "$n", pattern: "ring", radius: 14, tag: "wave" }] }, { on: { t: "every", s: 30 }, do: [{ a: "add", name: "n", v: 1 }] },
          { on: { t: "timer", name: "survive" }, do: [{ a: "remove", tag: "wave" }, { a: "win", text: "You made it" }] }, { on: { t: "down" }, do: [{ a: "lose", text: "You fell" }] }], win: "You made it", lose: "You fell" }; }
    case "stealth": { const vault = P(0, 4), g1 = [P(0, 4, 0.45), P(1, 12, 0.45)], g2 = [P(0, 4, 0.75), P(11, 12, 0.75)], zs: Zone[] = [{ id: "vault", ...vault, r: 4, color: "#ffd86b" }, { id: "g1a", ...g1[0], r: 2, hidden: true }, { id: "g1b", ...g1[1], r: 2, hidden: true }, { id: "g2a", ...g2[0], r: 2, hidden: true }, { id: "g2b", ...g2[1], r: 2, hidden: true }];
      return { genre: g, title: "Unseen", state: {}, zones: zs, things: [{ id: "g1", kind: "guard", tag: "guard", at: "g1a", name: "Guard" }, { id: "g2", kind: "guard", tag: "guard", at: "g2a", name: "Guard" }],
        rules: [{ on: { t: "start" }, do: [{ a: "objective", text: "Reach the vault without being seen" }, { a: "checkpoint", at: "hero" }, { a: "patrol", tag: "g1", path: ["g1a", "g1b"], speed: 2 }, { a: "patrol", tag: "g2", path: ["g2a", "g2b"], speed: 2.4 }] },
          { on: { t: "seen", by: "guard", r: 9, cone: 1.2 }, do: [{ a: "lose", text: "You were seen" }] }, { on: { t: "enter", zone: "vault" }, do: [{ a: "win", text: "In and out, unseen" }] }], win: "In and out, unseen", lose: "You were seen" }; }
    case "ctf": { const home = { x: +(s0.x + 4).toFixed(1), z: +(s0.z + 4).toFixed(1) }, enemy = P(0, 4), goal = numIn(words, new RegExp(`${N}\\s*(flags?|captures?|flaggor)`), 3, 1, 9);
      return { genre: g, title: "Capture the flag", state: { score: 0 }, shared: ["score"], zones: [{ id: "home", ...home, r: 4, color: "#3b82f6" }, { id: "enemy", ...enemy, r: 5, hidden: true }], templates: [{ ...raider, name: "Flag guard" }],
        things: [{ id: "homebase", kind: "base", at: "home", color: "#3b82f6" }, { id: "enemybase", kind: "base", at: "enemy", color: "#e5484d" }, { id: "flag", kind: "flag", tag: "flag", at: "enemy", color: "#e5484d" }], ui: [{ kind: "counter", label: "Flags", value: "score", of: goal }, { kind: "timer", label: "Time", value: "match" }],
        rules: [{ on: { t: "start" }, do: [{ a: "objective", text: "Take their flag and bring it home" }, { a: "timer", name: "match", s: 300 }, { a: "spawn", template: "raider", at: "enemy", n: 3, pattern: "ring", radius: 4, tag: "defender" }] },
          { on: { t: "near", tag: "flag", r: 2 }, do: [{ a: "carry", tag: "flag" }, { a: "say", text: "You have the flag" }] },
          { on: { t: "enter", zone: "home" }, if: [{ c: "carry", tag: "flag" }], do: [{ a: "add", name: "score", v: 1 }, { a: "return", tag: "flag" }, { a: "sound", name: "win" }, { a: "spawn", template: "raider", at: "enemy", n: 2, pattern: "ring", radius: 4, tag: "defender" }] },
          { on: { t: "down" }, do: [{ a: "return", tag: "flag" }, { a: "say", text: "The flag went back" }] }, { on: { t: "state", name: "score", op: ">=", v: goal }, where: "each", do: [{ a: "win", text: "Your side wins" }] }, { on: { t: "timer", name: "match" }, do: [{ a: "lose", text: "Time is up" }] }], win: "Your side wins", lose: "Time is up" }; }
    case "farm": { const goal = numIn(words, new RegExp(`${N}\\s*(crops?|harvests?|skördar)`), 12, 3, 60), n = 6, market = P(1, 4, 0.5);
      return { genre: g, title: "The farm", state: { crops: 0, sold: 0 }, zones: [{ id: "market", ...market, r: 4, color: "#ffb347" }], things: Array.from({ length: n }, (_, i) => ({ id: `crop${i + 1}`, kind: "crop" as const, tag: "crop", x: +(s0.x - 6 + (i % 3) * 2.4).toFixed(1), z: +(s0.z + 8 + Math.floor(i / 3) * 2.4).toFixed(1) })),
        ui: [{ kind: "counter", label: "In the basket", value: "crops" }, { kind: "progress", label: "Sold", value: "sold", of: goal }],
        rules: [{ on: { t: "start" }, do: [{ a: "objective", text: "Harvest what is ripe (E) and sell it at the market" }] }, { on: { t: "interact", tag: "crop" }, if: [{ c: "ready" }], do: [{ a: "add", name: "crops", v: 1 }, { a: "cool", tag: "$it", s: 12 }, { a: "sound", name: "pickup" }] },
          { on: { t: "enter", zone: "market" }, if: [{ c: "state", name: "crops", op: ">", v: 0 }], do: [{ a: "add", name: "sold", v: "$crops" }, { a: "coins", n: "$crops" }, { a: "set", name: "crops", v: 0 }, { a: "say", text: "Sold: {sold} so far" }] }, { on: { t: "state", name: "sold", op: ">=", v: goal }, do: [{ a: "win", text: "A good harvest" }] }], win: "A good harvest" }; }
    case "puzzle": { const n = 3, vault = P(0, 4, 0.6), door = P(0, 4, 0.5), sw = Array.from({ length: n }, (_, i) => P(i + 1, 5, 0.35)), wrong: Action[] = [{ a: "set", name: "on", v: 0 }, { a: "close", tag: "switch" }, { a: "say", text: "Wrong order: they all spring back" }];
      return { genre: g, title: "The three levers", state: { on: 0 }, zones: [{ id: "vault", ...vault, r: 3.5, color: "#ffd86b" }], things: [...sw.map((p, i) => ({ id: `sw${i + 1}`, kind: "switch" as const, tag: "switch", ...p, color: ["#e5484d", "#3b82f6", "#5fbf5a"][i] })), { id: "gate", kind: "door" as const, tag: "gate", ...door }],
        ui: [{ kind: "progress", label: "Levers", value: "on", of: n }],
        rules: [{ on: { t: "start" }, do: [{ a: "objective", text: "Pull the levers in the right order to open the gate" }] },
          ...sw.flatMap((_, i): Rule[] => [{ on: { t: "interact", tag: `sw${i + 1}` }, if: [{ c: "state", name: "on", op: "==", v: i }], do: [{ a: "set", name: "on", v: i + 1 }, { a: "open", tag: `sw${i + 1}` }, { a: "sound", name: "pickup" }] }, { on: { t: "interact", tag: `sw${i + 1}` }, if: [{ c: "state", name: "on", op: "!=", v: i }, { c: "state", name: "on", op: "!=", v: i + 1 }, { c: "state", name: "on", op: "<", v: n }], do: wrong }]),
          { on: { t: "state", name: "on", op: ">=", v: n }, do: [{ a: "open", tag: "gate" }, { a: "say", text: "The gate opens" }] }, { on: { t: "enter", zone: "vault" }, if: [{ c: "state", name: "on", op: ">=", v: n }], do: [{ a: "win", text: "Solved" }] }], win: "Solved" }; }
  }
}
/** The game the words describe, written for this world, or null when they describe none of the eight. */
export function rulesByWords(words: string, w: WorldPoints): RulesScript | null { const g = genreOf(words); return g ? validateRules(rulesForGenre(g, w, words), w).script : null; }
/** One line saying what game was set up, for the plan and the answer. */
export const rulesSaid = (s: RulesScript) => ({ race: "a race with laps and a clock", waves: "waves of foes to hold off", deliver: "parcels to fetch and deliver against the clock", survive: "a survival timer with foes that keep coming", stealth: "a stealth run past guards who can see you", ctf: "capture the flag", farm: "crops to harvest and sell", puzzle: "a lever puzzle that opens a gate" } as Record<string, string>)[s.genre ?? ""] ?? (s.title ? `the game "${s.title}"` : "new rules of play");
