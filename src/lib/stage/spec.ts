/* STAGE-A 2026-11-30: the GameSpec from a request. The model's brief names the stage when it can (understand.ts asks for it, with web
   search for named works and unknown words); the rules below read the words and win where the words are plain about the kind of game
   (a race is a track, a shooter in first person is a level, an anime fight is an arena). The open world is only for open-world games. */
import type { CameraKind, GameSpec, StageKind } from "./types";

/** the words ask for a fight game (a ring, a duel, a versus): only then is a game a one on one arena; "a shonen anime action adventure" is an adventure */
export const FIGHT_SAID = /\b(fight(ing)? game|fighter|duel|versus|vs\.?|1v1|one on one|tournament|tekken|street fighter|mortal kombat|smash bros|brawler|arena|ring|slagsmål|fightingspel|kampspel|duell|anime ?fight\w*|beam clash|(ki|kung ?fu|karate|power|super ?saiyan) (fight|fights|battle|battles|duel|clash)|martial arts? tournament)\b/i;
export const STAGE_KINDS: StageKind[] = ["track", "arena", "course", "level", "interior", "tower", "planet", "map", "open"];

/** the kind of GAME the words name (these win over the place) */
const GAME_RX: [RegExp, StageKind, string][] = [
  [/\b(open[- ]world|red dead|rdr2?|zelda|breath of the wild|skyrim|world of warcraft|\bwow\b|mmo(rpg)?|sandbox|roam(ing)? freely|explore (a|the) (whole|vast|open))\b/i, "open", "open world"],
  [/\b(kart|go-?kart|racing|racer|race|races|circuit|grand prix|rally|drag race|formula|mario ?kart|racingspel|bilspel)\b/i, "track", "racing"],
  /* Promis's own games named as the model ("a game like Spellshot"): a hero shooter is third person on an open battleground, never the first person level */
  [/\b(spellshot|hero[- ]shooter|spell[- ]?shooter|third[- ]person shooter|overwatch|fortnite)\b/i, "open", "hero shooter"],
  [/\b(shattermoon|kaizen)\b/i, "open", "action adventure"],
  [/\b(fps|first[- ]person shooter|shooter|shoot ?(em|'em)? ?up|call of duty|counter[- ]?strike|doom|halo|deathmatch|gunfight|skjutspel)\b/i, "level", "shooter"],
  [/\b(fighting game|fighter|fight(ing)? (game|arena)|duel|dragon ?ball|goku|naruto|street fighter|tekken|mortal kombat|smash bros|brawler|martial arts?|kamehameha|energy blasts?|1v1|versus|slagsmål|fightingspel|(anime|ki|kung ?fu|karate|super ?saiyan|power) (fight|fights|battle|battles|duel|clash)|ki blasts?)\b/i, "arena", "arena fighter"],
  [/\b(moba|league of legends|dota|tower[- ]?defen[cs]e|\brts\b|real[- ]time strategy|lanes?|lane (battle|battler|pushing)|(five|5) ?(against|vs?\.?|v) ?(five|5)|spirebreak)\b/i, "map", "strategy map"],
  [/\b(obby|platformer|platform game|parkour|jump ?(and|n|'n) ?run|mario 64|plattformsspel)\b/i, "course", "platformer"],
];
/** the kind of PLACE (only when the words name no kind of game) */
const PLACE_RX: [RegExp, StageKind, string][] = [
  [/\b(inside (a |the |an )?(giant |huge |tall |old |great )?(clock ?)?tower|clock ?tower|tower climb|climb (up )?(the |a )?tower|lighthouse inside|belfry|spire)\b/i, "tower", "tower climb"],
  /* "a storm wakes inside a boy" is not a room: inside counts only before a place */
  [/\b(inside (a|an|the) (\w+ ){0,2}(house|home|mansion|hospital|school|ship|spaceship|station|castle|apartment|office|museum|bunker|mall|hotel|building|factory|lab|laboratory|library|prison|temple|church|cathedral|dungeon|cave|mine|tavern|inn|shop|store|warehouse|palace|manor|cabin|tomb|pyramid|vault|bank|casino|arcade|train|submarine|tower)|in (a|an|the) (house|mansion|hospital|school|ship|spaceship|station|castle|apartment|office|museum|bunker|mall|hotel)|haunted (house|mansion|hospital|asylum)|interior|indoors|space station|spaceship|submarine|rooms?\b|inuti|inne i)\b/i, "interior", "indoor"],
  [/\b(planet|mars|martian|alien world|alien planet|exoplanet|moon surface|on the moon|lunar|another world|planeten|rymden)\b/i, "planet", "planet"],
];
/** the first person words: the camera in the eyes, whatever the stage */
const FIRST = /\b(first[- ]person|fps|in (my|the hero's|his|her) eyes|förstapersons?)\b/i, THIRD = /\b(third[- ]person|tredjepersons?|spellshot|hero[- ]shooter|spell[- ]?shooter|overwatch|fortnite|shattermoon|kaizen)\b/i;

const CAMERA: Record<StageKind, CameraKind> = { track: "chase", level: "first", arena: "fight", course: "third", interior: "third", tower: "third", planet: "third", map: "top", open: "third" };
const MOVE: Record<StageKind, string> = { track: "drive", level: "walk", arena: "fly", course: "walk", interior: "walk", tower: "climb", planet: "walk", map: "walk", open: "walk" };
const VERBS: Record<StageKind, string[]> = { track: ["drive", "drift", "boost", "use items"], level: ["shoot", "take cover", "reload"], arena: ["melee", "energy blast", "dash", "fly"], course: ["jump", "climb"], interior: ["explore", "open doors", "find"], tower: ["climb", "jump", "ride lifts"], planet: ["explore", "scan", "survive"], map: ["command", "build", "defend"], open: ["explore", "ride", "quest"] };
const KIT: Partial<Record<StageKind, string>> = { track: "kart", arena: "anime-arena", course: "platformer" };

/** LIVE-FIX 12: a heist (robbing, stealing, a burglary) and who plays it (against each other, together, many at once) */
export const HEIST_RX = /\b(heist|robbery|robberies|rob|robbing|steal|stealing|thief|thieves|burglar\w*|loot(ing)?|bank job|stick ?up|kupp|rån|stjäl\w*|tjuv\w*)\b/i;
export const PVP_RX = /\b(pvp|player ?vs\.? ?player|versus other players|against (other|each other|friends|players)|deathmatch|free[- ]for[- ]all|battle royale|competitive|mot varandra)\b/i;
export const COOP_RX = /\b(co-?op|cooperative|together with (friends|others)|team up|tillsammans)\b/i;
export const MULTI_RX = /\b(multiplayer|multi-?player|online|mmo|with friends|med kompisar|flerspelar\w*)\b/i;
export const playersOf = (w: string): "solo" | "pvp" | "coop" | "multi" => (PVP_RX.test(w) ? "pvp" : COOP_RX.test(w) ? "coop" : MULTI_RX.test(w) ? "multi" : "solo");
/** The stage and genre the words name, or null when they name neither. */
export function stageFromWords(words: string): { stage: StageKind; genre: string } | null {
  const w = String(words || "");
  const heist = HEIST_RX.test(w);
  for (const [re, stage, genre] of GAME_RX) if (re.test(w) && !(heist && stage === "arena")) return { stage, genre }; /* LIVE-FIX 12: a heist "versus" other players is not a fighting arena */
  for (const [re, stage, genre] of PLACE_RX) if (re.test(w)) return { stage, genre };
  return null;
}
/** Every block the words name, place first then game, so they compose: "a race inside a clock tower" is ["tower", "track"], "a shooter on
    mars" ["planet", "level"]. The open world is not a block (it is the land planner). */
export function blocksFromWords(words: string): StageKind[] {
  const w = String(words || ""), out: StageKind[] = [];
  for (const [re, stage] of PLACE_RX) if (re.test(w) && !out.includes(stage) && !(stage === "interior" && out.includes("tower"))) out.push(stage); /* inside a tower is the tower block */
  for (const [re, stage] of GAME_RX) if (stage !== "open" && re.test(w) && !out.includes(stage)) out.push(stage);
  return out;
}

/** A GameSpec: the model's stage when the words do not say, the words' stage when they do; open world only when nothing else fits. */
export function specOf(words: string, model?: { stage?: string; genre?: string; camera?: string; move?: string; verbs?: string[]; place?: string; style?: string | null; styleNotes?: string[]; feel?: string[]; never?: string[]; kit?: string | null; by?: "model" | "rules"; sources?: string[] }): GameSpec {
  const byWords = stageFromWords(words), heist0 = HEIST_RX.test(words), mStage0 = STAGE_KINDS.includes(model?.stage as StageKind) ? (model!.stage as StageKind) : null, mStage1 = heist0 && (mStage0 === "map" || mStage0 === "arena" || mStage0 === "track") ? null : mStage0; /* LIVE-FIX 12: a heist is not a lane map or a fight arena */
  /* "level" is the shooter's stage, but the model also reaches for the word when a design merely has levels or several worlds: live, a fantasy
     adventure "across several worlds, with villages, quests and a boss in every world" came out as a first person crossbow shooter in a castle.
     The model's "level" stands only when what it says of the game is a shooter; an adventure, an RPG or a quest game is the open world. */
  const shooterSaid = /shoot|fps|gun|deathmatch|sniper|bullet|firefight|skjut/i.test([model?.genre, model?.camera === "first" ? "fps" : "", ...(model?.verbs ?? [])].join(" ")), questSaid = /adventure|rpg|role|quest|explor|village|story|äventyr/i.test([model?.genre, ...(model?.verbs ?? []), words].join(" "));
  /* the same for "arena": a one on one fight ground only when the words ask for a fight game; "a shonen anime action adventure" is Kaizen's
     kind of game (a valley to roam, missions, ki moves, a boss), never a Tekken ring */
  const fightSaid = FIGHT_SAID.test(words);
  const mStage = (mStage1 === "level" && (!shooterSaid || (questSaid && !/shoot|fps|gun|skjut/i.test(words)))) || (mStage1 === "arena" && questSaid && !fightSaid) ? null : mStage1;
  const stage: StageKind = byWords?.stage ?? mStage ?? "open";
  const camera: CameraKind = FIRST.test(words) ? "first" : THIRD.test(words) && (stage === "level" || stage === "open") ? "third" : (byWords || !model?.camera ? CAMERA[stage] : (["first", "third", "chase", "top", "side", "iso", "fight"].includes(model.camera) ? (model.camera as CameraKind) : CAMERA[stage]));
  const heist = HEIST_RX.test(words), players = playersOf(words), heistVerbs = ["sneak", "steal the loot", "dodge guards and drones", "escape", ...(players === "pvp" ? ["tag rival thieves", "steal their loot"] : players === "coop" ? ["work as a crew"] : [])];
  return {
    players,
    genre: heist ? (players === "pvp" ? "heist pvp" : players === "coop" ? "co-op heist" : "heist") : byWords?.genre ?? (model?.genre || (stage === "open" ? "open world" : stage)),
    stage, camera,
    move: byWords || !model?.move ? MOVE[stage] : model.move,
    verbs: heist ? [...new Set([...heistVerbs, ...(model?.verbs ?? [])])].slice(0, 8) : model?.verbs?.length ? model.verbs.slice(0, 8) : VERBS[stage],
    place: model?.place ?? "",
    style: model?.style ?? null,
    styleNotes: model?.styleNotes ?? [],
    feel: model?.feel ?? [],
    never: model?.never ?? [],
    kit: KIT[stage] ?? (heist && /royale|moba|tower|horde/.test(String(model?.kit ?? "")) ? null : model?.kit ?? null),
    blocks: (() => { const b = blocksFromWords(words); if (!b.length && mStage && mStage !== "open") b.push(mStage); return byWords?.stage === "open" ? [] : b; })(),
    by: model?.by ?? "rules",
    sources: model?.sources ?? [],
  };
}
