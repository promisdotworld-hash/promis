/**
 * Quality contract: what a game of a given kind must do before it may be called playable, a premium slice or polished, how each thing
 * is checked, and the gates. Every check is either measured (a robot or a probe reads a number from the running game) or subjective
 * (a person or the design judge has to look; it is labelled so and never counted as measured). A game is not called polished while a
 * critical check fails or has not been measured. Pure: evaluate() takes evidence and returns a verdict, it runs nothing itself.
 */
export type Gate = "critical" | "major" | "minor";
export interface Check { id: string; name: string; kind: "measured" | "subjective"; gate: Gate; how: string; bar: string }
export interface Evidence { id: string; status: "pass" | "warn" | "fail" | "not measured"; value?: string | number | null; source: string }
export type Level = "not playable" | "playable foundation" | "premium vertical slice" | "polished";
export interface Verdict { level: Level; checks: (Check & { status: Evidence["status"]; value: Evidence["value"]; source: string })[]; blockers: string[]; measured: number; subjective: number }

const C = (id: string, name: string, gate: Gate, how: string, bar: string, kind: Check["kind"] = "measured"): Check => ({ id, name, kind, gate, how, bar });

/* checks every game gets, whatever it is */
const BASE: Check[] = [
  C("boots", "The game starts without script errors", "critical", "inspect: open the build in a real browser", "0 errors"),
  C("frame", "Frame time", "major", "kit.playtest perf, on the player's machine", "95th percentile under 25 ms"),
  C("input", "Input to response", "critical", "kit.playtest: key or click to the first visible change", "under 150 ms"),
  C("pause", "Pause, settings and controls", "major", "kit.playtest: the menu stops the world and resumes it", "yes"),
  C("save", "Save and load keep progress", "major", "probe: change state, reload, compare", "state equal"),
  C("art", "Art direction holds together", "major", "design judge and a person, from screenshots of the whole game", "no off-style assets", "subjective"),
  C("feel", "It feels good to play", "major", "a person plays it", "", "subjective"),
];
/* what each kind of game adds */
const GENRE: Record<string, Check[]> = {
  action: [C("move", "Movement: time to 90% speed", "critical", "probe or kit.playtest movement step", "under 150 ms"), C("hit", "Click to first damage", "critical", "kit.playtest first blow", "under 220 ms"), C("telegraph", "Every foe blow is telegraphed", "critical", "kit.foes wind-up, shortest seen", "at least 0.3 s"), C("defence", "Guard, roll and parry stop blows", "critical", "bot fights with timed defence", "0 hits taken with timed guard"), C("missions", "Combat missions can be finished", "critical", "kit.bot plays them", "all complete"), C("fair", "Knockouts across the missions", "major", "kit.bot", "at most 1")],
  rpg: [C("quests", "Quests start, count and finish", "critical", "kit.quests driven by probe or bot", "every quest completes"), C("dialogue", "Talking starts quests", "critical", "probe presses E by the giver", "quest becomes active"), C("progress", "Levels, gear or skills change play", "major", "probe equips gear and measures damage", "a measurable change")],
  shooter: [C("fire", "Weapon fires and registers hits", "critical", "probe aims at a target and fires", "hits counted"), C("reload", "Reload and ammunition", "major", "probe empties a magazine", "reloads, counter right"), C("ai", "Enemies take cover, flank and hit back", "major", "kit.actors fight measured", "the fight ends either way")],
  platformer: [C("jump", "Jump height and timing (buffer, coyote)", "critical", "proving ground course", "tap and hold heights differ, late jumps still happen"), C("course", "A course can be finished", "critical", "probe runs the course", "the end is reached")],
  racing: [C("drive", "Vehicle accelerates, steers and brakes", "critical", "probe drives", "top speed and stopping distance read"), C("laps", "Laps are counted and the race ends", "critical", "probe drives a lap", "lap counted")],
  simulation: [C("rates", "Production rates follow the numbers", "critical", "sim tests: output over time equals rate times time", "within 1%"), C("limits", "Power and cooling limits hold", "critical", "sim tests: over capacity throttles or trips", "no output above capacity"), C("market", "Market moves with trades and never pays out real money", "critical", "sim tests", "price moves against big orders; tokens stay simulated"), C("upgrades", "Upgrades change the machine", "major", "sim tests", "rate, power or heat changed by the upgrade's factor"), C("persist", "Saves restore the whole simulation", "critical", "sim tests: save, load, compare", "state equal")],
};
const ALIAS: Record<string, string> = { "action-rpg": "action", arpg: "action", fighting: "action", brawler: "action", adventure: "rpg", mmorpg: "rpg", fps: "shooter", tps: "shooter", "battle-royale": "shooter", platform: "platformer", kart: "racing", tycoon: "simulation", management: "simulation", sim: "simulation", idle: "simulation", builder: "simulation" };

/** The contract for a game: the base checks plus those of each of its kinds (an anime action RPG is both action and rpg). */
export function contractFor(kinds: string[]): Check[] { const seen = new Set<string>(), out: Check[] = []; for (const c of [...BASE, ...kinds.flatMap((k) => GENRE[ALIAS[k] || k] || [])]) if (!seen.has(c.id)) { seen.add(c.id); out.push(c); } return out; }

/** The kinds of game a genre and its systems make. */
export function kindsOf(genre: string, systems: string[] = []): string[] {
  const g = (genre || "").toLowerCase(), k = new Set<string>(); for (const [re, kind] of [[/rpg|adventure|quest/, "rpg"], [/action|fight|brawl|hack|anime|souls/, "action"], [/shoot|fps|tps|royale/, "shooter"], [/platform/, "platformer"], [/rac|kart|driv/, "racing"], [/sim|tycoon|manage|idle|build|econom/, "simulation"]] as [RegExp, string][]) if (re.test(g)) k.add(kind);
  for (const s of systems) { if (s === "melee" || s === "powers") k.add("action"); if (s === "quests") k.add("rpg"); if (s === "sim") k.add("simulation"); if (s === "viewmodel" || s === "actors") k.add("shooter"); if (s === "platformer") k.add("platformer"); if (s === "driving" || s === "race") k.add("racing"); }
  return [...k];
}

/** Judge a game against its contract with the evidence there is. Missing evidence is "not measured", never a pass. */
export function evaluate(contract: Check[], evidence: Evidence[]): Verdict {
  const by = new Map(evidence.map((e) => [e.id, e])); const checks = contract.map((c) => { const e = by.get(c.id); return { ...c, status: c.kind === "subjective" && (!e || e.source !== "person") ? ("not measured" as const) : e?.status ?? "not measured", value: e?.value ?? null, source: e?.source || "" }; });
  const bad = (g: Gate) => checks.filter((c) => c.gate === g && c.status === "fail"), unknown = (g: Gate) => checks.filter((c) => c.gate === g && c.status === "not measured");
  const blockers = [...bad("critical").map((c) => `${c.name}: failed (${c.value ?? "-"}, bar ${c.bar})`), ...unknown("critical").map((c) => `${c.name}: not measured`)];
  const level: Level = bad("critical").length || checks.find((c) => c.id === "boots")?.status === "fail" ? "not playable" : unknown("critical").length ? "playable foundation" : bad("major").length || unknown("major").some((c) => c.kind === "measured") ? "premium vertical slice" : checks.some((c) => c.kind === "subjective" && c.status !== "pass") ? "premium vertical slice" : "polished";
  return { level, checks, blockers, measured: checks.filter((c) => c.kind === "measured" && c.status !== "not measured").length, subjective: checks.filter((c) => c.kind === "subjective").length };
}

/** What a game writer is told so the robot can check the game: the hooks it must expose and what will be measured. */
export function contractBrief(contract: Check[]): string {
  const crit = contract.filter((c) => c.gate === "critical" && c.kind === "measured");
  return `QUALITY CONTRACT (the build is played and measured against this; nothing counts as done because it compiles): ${crit.map((c) => `${c.name} (${c.bar})`).join("; ")}. Expose window.__game with the state a robot needs (the player, the foes or machines, the quests or the economy), support ?playtest with kit.playtest checks that use these ids: ${crit.map((c) => c.id).join(", ")}, and ?bot for a labelled autoplay where the game has fights.`;
}
