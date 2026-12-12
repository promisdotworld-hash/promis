/* Play modes from words: the kind of game a sentence asks for, as separate pieces (camera, movement, aim, hero, HUD parts) that are put
   together freely, never one of a few templates. "a first-person farming game on the back of a whale" is first person + walking;
   "a top-down racing game" is a camera from above + driving. English and Swedish. Third person on foot is only what is left when the
   words say nothing else. The engine's side is engine/src/99998m-play-mode.js; the blueprint field is bp.playMode. */
export type ModeCamera = "third" | "first" | "top" | "iso" | "side" | "chase" | "god" | "fixed" | "rails";
export type ModeMove = "walk" | "click" | "plane" | "drive" | "boat" | "fly" | "rails" | "none";
export type ModeAim = "camera" | "cursor" | "forward";
export type ModeHero = "figure" | "hands" | "vehicle" | "none";
export type ModeHud = "crosshair" | "speed" | "laps" | "hint" | "cursor";
export type ModeVehicle = { kind: "car" | "kart" | "truck" | "boat" | "plane" | "dragon" | "bird" | "ship" | "hover"; ref?: string; color?: string };
export type PlayMode = { camera: ModeCamera; move: ModeMove; aim: ModeAim; hero: ModeHero; hud: ModeHud[]; vehicle?: ModeVehicle; axis?: number; dist?: number; speed?: number; path?: { x: number; z: number }[]; at?: { x: number; y: number; z: number }; course?: { laps: number; points?: { x: number; z: number }[] } };
/** The live op the world assistant emits to change the mode while playing; the engine applies it in place (world.applyOps). */
export type ModeOp = { op: "mode.set"; mode: Partial<PlayMode>; replace?: boolean };

export const CAMERAS: ModeCamera[] = ["third", "first", "top", "iso", "side", "chase", "god", "fixed", "rails"], MOVES: ModeMove[] = ["walk", "click", "plane", "drive", "boat", "fly", "rails", "none"], AIMS: ModeAim[] = ["camera", "cursor", "forward"], HEROES: ModeHero[] = ["figure", "hands", "vehicle", "none"], HUD: ModeHud[] = ["crosshair", "speed", "laps", "hint", "cursor"];
const VEHICLES = ["car", "kart", "truck", "boat", "plane", "dragon", "bird", "ship", "hover"] as const;
const has = <T,>(l: readonly T[], v: unknown): v is T => l.includes(v as T);

/** The pieces made whole and settled, by the same rules as the engine's pkmNorm: unknown words fall back, pieces that cannot go together are resolved. */
export function normMode(m: unknown): PlayMode {
  const q = (m && typeof m === "object" ? m : {}) as Record<string, unknown>;
  const out: PlayMode = { camera: has(CAMERAS, q.camera) ? q.camera : "third", move: has(MOVES, q.move) ? q.move : "walk", aim: has(AIMS, q.aim) ? q.aim : "camera", hero: has(HEROES, q.hero) ? q.hero : "figure", hud: Array.isArray(q.hud) ? [...new Set(q.hud.filter((h): h is ModeHud => has(HUD, h)))].slice(0, 6) : [] };
  if (out.camera === "first") { out.camera = "third" as ModeCamera; if (out.hero === "hands") out.hero = "figure"; } /* 12 Dec 2026, the owner: no first person view. Asked for, it is played from behind the hero */
  if (out.move === "drive" || out.move === "boat" || out.move === "fly") { out.hero = "vehicle"; if (out.camera === "third" || out.camera === "god" || out.camera === "rails") out.camera = "chase"; const v = (q.vehicle && typeof q.vehicle === "object" ? q.vehicle : {}) as Record<string, unknown>, d = out.move === "boat" ? "boat" : out.move === "fly" ? "plane" : "car"; out.vehicle = { kind: has(VEHICLES, v.kind) ? v.kind : d, ...(typeof v.ref === "string" && v.ref ? { ref: v.ref.slice(0, 300) } : {}), ...(typeof v.color === "string" && /^#[0-9a-f]{6}$/i.test(v.color) ? { color: v.color } : {}) }; if (!out.hud.includes("speed")) out.hud.push("speed"); }
  else if (out.hero === "vehicle") out.hero = "figure";
  if (out.camera === "chase" && out.hero !== "vehicle") out.camera = "third";
  if (out.camera === "god") { if (out.move === "walk" || out.move === "plane" || out.move === "rails") out.move = "none"; if (out.move === "none") out.hero = "none"; if (out.aim === "camera") out.aim = "cursor"; }
  if (out.move === "none") { out.hero = "none"; if (out.camera === "third" || out.camera === "first" || out.camera === "side") out.camera = "god"; if (out.aim === "camera") out.aim = "cursor"; }
  if (out.move === "rails") out.camera = out.camera === "first" ? "first" : "rails"; if (out.camera === "rails" && out.move !== "rails") out.move = "rails";
  if (out.move === "plane" && out.camera !== "side" && out.camera !== "fixed") out.camera = "side"; if (out.camera === "side" && out.move === "walk") out.move = "plane";
  if (out.move === "click" && (out.camera === "third" || out.camera === "first")) out.camera = "iso";
  if ((out.camera === "top" || out.camera === "iso" || out.camera === "fixed" || out.camera === "rails") && out.aim === "camera" && out.hero !== "vehicle") out.aim = out.camera === "rails" ? "cursor" : "forward";
  if (out.hero === "hands") out.hero = "figure";
  if (out.aim === "cursor" && !out.hud.includes("cursor") && out.camera !== "first") out.hud.push("cursor");
  if (Number.isFinite(Number(q.axis)) && q.axis != null) out.axis = Number(q.axis); if (Number(q.dist) > 1) out.dist = Math.min(200, Number(q.dist)); if (Number(q.speed) > 0) out.speed = Math.min(80, Number(q.speed));
  if (Array.isArray(q.path)) { const p = (q.path as { x?: unknown; z?: unknown }[]).filter((t) => t && Number.isFinite(Number(t.x)) && Number.isFinite(Number(t.z))).slice(0, 64).map((t) => ({ x: Number(t.x), z: Number(t.z) })); if (p.length > 1) out.path = p; }
  const at = q.at as { x?: unknown; y?: unknown; z?: unknown } | undefined; if (at && Number.isFinite(Number(at.x)) && Number.isFinite(Number(at.z))) out.at = { x: Number(at.x), y: Number.isFinite(Number(at.y)) && at.y != null ? Number(at.y) : 12, z: Number(at.z) };
  const c = q.course as { laps?: unknown; points?: unknown } | undefined; if (c && typeof c === "object") { const pts = Array.isArray(c.points) ? (c.points as { x?: unknown; z?: unknown }[]).filter((t) => t && Number.isFinite(Number(t.x)) && Number.isFinite(Number(t.z))).slice(0, 40).map((t) => ({ x: Number(t.x), z: Number(t.z) })) : null; out.course = { laps: Math.max(1, Math.min(20, Math.round(Number(c.laps) || 1))), ...(pts && pts.length > 1 ? { points: pts } : {}) }; if (!out.hud.includes("laps")) out.hud.push("laps"); }
  if (!out.hud.includes("hint")) out.hud.push("hint");
  return out; }

/* What the words say about each piece. Each piece is read on its own, so any camera goes with any way of moving. */
const RX = {
  first: /\b(first[- ]person|fps|through (?:the|my|your|his|her) eyes|from (?:the|my) eyes|in first person|f(?:ö|o)rsta ?person\w*|ur (?:mina|hj(?:ä|a)ltens) (?:ö|o)gon|genom (?:mina|hj(?:ä|a)ltens) (?:ö|o)gon)\b/i,
  top: /\b(top[- ]down|from above|bird'?s[- ]eye|overhead (?:view|camera)|seen from above|twin[- ]stick|uppifr(?:å|a)n|f(?:å|a)gelperspektiv|ovanifr(?:å|a)n)\b/i,
  iso: /\b(isometric|iso view|diablo[- ]like|three[- ]quarter view|isometrisk\w*)\b/i,
  side: /\b(side[- ]?scroll\w*|side view|2\.?5d|2d platform\w*|platformer|platform game|from the side|metroidvania|plattformsspel|plattformare|sidoscroll\w*|fr(?:å|a)n sidan|sidovy)\b/i,
  god: /\b(god (?:game|view|mode)|city[- ]builder|builder game|build(?:ing)? (?:a|my|your) (?:city|town|village|base|colony|kingdom|farm|park|zoo)|manage (?:a|my|your)|management game|tycoon|sandbox builder|real[- ]time strategy|rts|strategy game|tower defen[cs]e|colony sim|puzzle game|board game|chess|gudaspel|stadsbyggar\w*|bygg(?:a)? (?:en|din|min|ett) (?:stad|by|bas|koloni|g(?:å|a)rd|rike|park)|strategispel|tornf(?:ö|o)rsvar|pusselspel|br(?:ä|a)dspel)\b/i,
  noHero: /\b(no (?:hero|character|player character|avatar)|without a (?:hero|character)|you are the (?:hand|cursor|camera|god)|ingen (?:hj(?:ä|a)lte|karakt(?:ä|a)r|figur)|utan (?:hj(?:ä|a)lte|karakt(?:ä|a)r))\b/i,
  heroInGod: /\b(tower defen[cs]e|farming|farm game|action rpg|arpg|dungeon crawler|roguelike|twin[- ]stick|shooter|brawler|hack and slash|tornf(?:ö|o)rsvar|bondg(?:å|a)rdsspel|skjutspel)\b/i,
  fixed: /\b(fixed camera|static camera|security camera|resident evil (?:style|camera)|fast kamera|stilla kamera)\b/i,
  rails: /\b((?:game|ride|shooter|level|adventure|journey|trip|run) on[- ]rails|(?:an?|the) on[- ]rails|on[- ]rails (?:game|shooter|ride|adventure|level)|rail shooter|shooting gallery|(?:ride|riding|rides) (?:a|the|on a|on the|in a|in the) (?:ghost train|roller ?coaster)|(?:ghost train|roller ?coaster) (?:ride|game)|theme park ride|dark ride|rhythm game|guided tour|story ride|cinematic walk|r(?:ä|a)lsskjutare|skjutbana|sp(?:ö|o)kt(?:å|a)g|berg[- ]?och[- ]?dalbana|rytmspel|guidad tur)\b/i,
  click: /\b(point[- ]and[- ]click|click to move|click[- ]to[- ]move|peka[- ]och[- ]klicka|klicka f(?:ö|o)r att g(?:å|a))\b/i,
  cursorAim: /\b(twin[- ]stick|aim with the (?:mouse|cursor)|shoot(?:s|ing)? (?:at|toward) the (?:mouse|cursor)|sikta med (?:musen|pekaren))\b/i,
  drive: /\b(racing|race car|race game|racer|kart(?:ing)?|driving game|drive (?:a|my|your|the) (?:car|truck|kart|bus|taxi|tank|jeep|van|motorbike|motorcycle|bike|hover\w*|tractor|buggy|race ?car|speeder)|drift(?:ing)? game|rally|grand prix|formula|monster truck|taxi game|delivery driver|car game|you are (?:a|the) (?:car|truck|kart)|play as (?:a|the) (?:car|truck|kart)|bilspel|racingspel|rejsing|k(?:ö|o)r(?:a)? (?:en|din|min) \w+|k(?:ö|o)rspel|gokart|rally|du (?:ä|a)r en bil)\b/i,
  boat: /\b(sail(?:ing)? (?:game|a|my|your|the)|boat (?:game|racing|race)|you are (?:a|the) (?:boat|ship)|play as (?:a|the) (?:boat|ship)|captain (?:a|my|your|the) ship|steer (?:a|my|your|the) (?:ship|boat)|naval|jet ?ski|speedboat|segla\w* (?:en|din|min|ett)|segelspel|b(?:å|a)tspel|styr (?:en|din|min|ett) (?:b(?:å|a)t|skepp)|du (?:ä|a)r (?:en b(?:å|a)t|ett skepp))\b/i,
  fly: /\b(flight (?:sim|game)|flying game|fly (?:a|my|your|the) \w+|pilot (?:a|my|your|the)|you are (?:a|the) (?:plane|dragon|bird|eagle|spaceship|ship in space)|play as (?:a|the) (?:plane|dragon|bird|eagle)|dogfight|aerial|ride (?:a|my|your|the) dragon through the (?:sky|clouds)|space shooter|starfighter|flygspel|flyg(?:a)? (?:en|din|min|ett) \w+|du (?:ä|a)r (?:en drake|en f(?:å|a)gel|ett flygplan|ett rymdskepp)|luftstrid)\b/i,
  laps: /\b(\d+|one|two|three|four|five|en|ett|tv(?:å|a)|tre|fyra|fem)\s+(?:laps?|varv)\b/i,
  racing: /\b(rac(?:e|ing|er)|grand prix|rally|time trial|lopp|t(?:ä|a)vling|rejs\w*|racing\w*)\b/i,
};
const NUM: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, en: 1, ett: 1, "två": 2, tva: 2, tre: 3, fyra: 4, fem: 5 };
const vehicleKind = (t: string, move: ModeMove): ModeVehicle["kind"] => {
  if (move === "fly") return /\b(dragon|drake|wyvern)\b/i.test(t) ? "dragon" : /\b(bird|eagle|hawk|owl|f(?:å|a)gel|(?:ö|o)rn)\b/i.test(t) ? "bird" : "plane";
  if (move === "boat") return /\b(ship|galleon|frigate|longship|skepp|segel)\b/i.test(t) ? "ship" : "boat";
  return /\b(kart|gokart)\b/i.test(t) ? "kart" : /\b(truck|lorry|monster truck|lastbil)\b/i.test(t) ? "truck" : /\b(hover\w*|pod ?racer|speeder|sv(?:ä|a)var\w*)\b/i.test(t) ? "hover"
    /* fixer 6: a race with no car named is a kart race (the owner: "like a kart racer, not a street-crime game"); a car, a sports car, a taxi, a rally or a formula car named stays a car */
    : /\b(race|racing|racer|grand prix|lopp|racet\w*)\b/i.test(t) && !/\b(cars?|sports? ?cars?|supercars?|race ?cars?|taxi|rally|formula|f1|nascar|muscle|bil(?:ar|en)?|sportbil\w*)\b/i.test(t) ? "kart" : "car"; };

/** Fixer 9. The way of playing is read from the creator's own sentence only. What the planner is given is the sentence and then the vision
   written from it (worldBrief: "Vision: ...", "Places: ...", "Hero: ...", "Look: ...", "Build first: ..."); one stray phrase in that prose
   ("carried along", "a guided tour") made the owner's "a sci-fi mining colony on a red alien planet" a ride on rails, the hero carried
   along a path by itself. The vision may name a place; it never chooses how the game is played. */
export function ownWords(words: string): string { const s = String(words || ""), i = s.search(/\n(Vision|Places|Hero|Look|Build first|Brief|Voice|People): /); return (i < 0 ? s : s.slice(0, i)).trim(); }
/** Which pieces the words name, and only those: nothing is filled in. */
export function modePieces(words: string): Partial<PlayMode> {
  const t = ownWords(words), p: Partial<PlayMode> = {};
  if (RX.fly.test(t)) p.move = "fly"; else if (RX.boat.test(t)) p.move = "boat"; else if (RX.drive.test(t)) p.move = "drive";
  if (RX.first.test(t)) p.camera = "first"; else if (RX.side.test(t) && !/\b3d platform/i.test(t)) p.camera = "side"; else if (RX.iso.test(t)) p.camera = "iso"; else if (RX.top.test(t)) p.camera = "top"; else if (RX.fixed.test(t)) p.camera = "fixed"; else if (RX.rails.test(t)) p.camera = "rails";
  if (!p.move) { if (RX.rails.test(t) && (!p.camera || p.camera === "rails" || p.camera === "first")) p.move = "rails"; else if (RX.click.test(t)) p.move = "click"; else if (RX.side.test(t) && p.camera === "side") p.move = "plane"; }
  /* a builder, a strategy game, a puzzle on a board: seen from above; with a hero only when the words name one to walk as */
  if (RX.god.test(t) && !p.move) { if (!p.camera) p.camera = RX.heroInGod.test(t) ? "iso" : "god"; if (p.camera === "god") { p.move = "none"; p.hero = "none"; } }
  if (RX.noHero.test(t) && !p.move) { p.move = "none"; p.hero = "none"; if (!p.camera || p.camera === "first" || p.camera === "side") p.camera = "god"; }
  if (RX.cursorAim.test(t)) { p.aim = "cursor"; if (!p.camera) p.camera = "top"; }
  if (p.move === "drive" || p.move === "boat" || p.move === "fly") { p.hero = "vehicle"; p.vehicle = { kind: vehicleKind(t, p.move) }; const m = RX.laps.exec(t); if (m || RX.racing.test(t)) p.course = { laps: m ? Math.max(1, Math.min(20, Number(m[1]) || NUM[m[1].toLowerCase()] || 3)) : 3 }; }
  return p; }

/** The mode a new world opens in: the pieces its words name, the rest by what goes with them; null when the words say nothing (third person on foot). */
export function modeFromWords(words: string): PlayMode | null { const p = modePieces(words); return Object.keys(p).length ? normMode(p) : null; }

const CHANGE = /\b(make|turn|switch|change|set|play|let me|i want|give me|can (?:it|this|we|you)|should be|g(?:ö|o)r|byt|(?:ä|a)ndra|v(?:ä|a)xla|spela|l(?:å|a)t mig|jag vill|ska vara|kan (?:det|vi|du))\b/i, BACK = /\b(third[- ]person|behind the (?:hero|character|player)|over the shoulder|normal (?:view|camera)|back to (?:normal|walking|on foot)|on foot again|tredje ?person|bakom (?:hj(?:ä|a)lten|karakt(?:ä|a)ren)|vanlig (?:vy|kamera)|till fots)\b/i;
/** A chat message that asks to change how the game is seen or played: the op for it, or null. "make it first person", "gör det till ett bilspel uppifrån". */
export function modeOpFromChat(text: string): ModeOp | null {
  const t = String(text || ""); if (t.length > 400) return null;
  if (BACK.test(t) && CHANGE.test(t)) return { op: "mode.set", mode: { camera: "third", move: "walk", aim: "camera", hero: "figure" }, replace: true };
  const p = modePieces(t); if (!Object.keys(p).length) return null;
  /* a mode is asked for when the message is about the game itself, not a thing in it: "add a racing car" places a car, "make it a racing game" changes the mode */
  if (!CHANGE.test(t) && !/\b(view|camera|mode|game|spel|vy|kamera|l(?:ä|a)ge)\b/i.test(t)) return null;
  if (/\b(add|place|put|spawn|build me|l(?:ä|a)gg till|placera|s(?:ä|a)tt ut)\b/i.test(t) && !/\b(view|camera|mode|vy|kamera|l(?:ä|a)ge|into a|to a|till ett)\b/i.test(t)) return null;
  const whole = !!p.move || p.camera === "god"; return { op: "mode.set", mode: whole ? normMode(p) : p, ...(whole ? { replace: true } : {}) }; }

/** Applies a mode op to a blueprint (the server's side of the live op): the pieces named change, the rest stay. */
export function applyModeOp<B extends object>(bp: B, op: ModeOp): B { const cur = (bp as { playMode?: unknown }).playMode, next = normMode(op.replace ? op.mode : { ...(cur && typeof cur === "object" ? cur : {}), ...op.mode, ...(op.mode.camera || op.mode.move || op.mode.hero ? { hud: op.mode.hud ?? [] } : {}) }); return { ...bp, playMode: next }; }

/** A blueprint with the play mode its words ask for; untouched when they ask for none, or when a mode is already set. When driving, sailing or
    flying is the whole game, its course runs through the world's own named places (the engine keeps only the gates the vehicle can reach). */
export function withPlayMode<B extends object>(bp: B, words: string): B { if ((bp as { playMode?: unknown }).playMode) return bp; const m = modeFromWords(words); if (!m) return bp;
  if (m.hero === "vehicle") { const zs = ((bp as { terrain?: { format?: { script?: { zones?: { x?: number; z?: number }[] } } } }).terrain?.format?.script?.zones ?? []).filter((z) => z && Number.isFinite(z.x) && Number.isFinite(z.z)).slice(0, 8).map((z) => ({ x: z.x as number, z: z.z as number })); m.course = { laps: m.course?.laps ?? 1, ...(zs.length > 1 ? { points: zs } : {}) }; if (!m.hud.includes("laps")) m.hud.push("laps"); }
  /* in a vehicle, on rails or as the hand of a god view nobody swings a weapon: the plain first play (gather N, beat M) is not set out, the course or the world's own game is the game */
  const pl = (bp as { play?: { shaped?: boolean } }).play, noFight = m.hero === "vehicle" || m.hero === "none" || m.move === "rails";
  return { ...bp, ...(pl && noFight && !pl.shaped ? { play: { ...pl, shaped: true } } : {}), playMode: m }; }

/** One line for the creator: how this world is played. */
export function modeLine(m: PlayMode): string {
  const cam = { third: "seen from behind the hero", first: "seen through the hero's eyes", top: "seen from above", iso: "seen from above at an angle", side: "seen from the side", chase: "seen from behind the vehicle", god: "seen from above, with no hero: you are the hand", fixed: "seen from a camera that stands still", rails: "carried along a path" }[m.camera];
  const mv = { walk: "on foot", click: "walking where you click", plane: "running and jumping along a line", drive: `driving a ${m.vehicle?.kind ?? "car"}`, boat: `sailing a ${m.vehicle?.kind ?? "boat"}`, fly: `flying a ${m.vehicle?.kind ?? "plane"}`, rails: "aiming as you go", none: "placing and moving things" }[m.move];
  return `Played ${mv}, ${cam}${m.course ? `, ${m.course.laps} lap${m.course.laps === 1 ? "" : "s"}` : ""}.`; }

/** What the first game must be like for the way it is played. From a seat (car, boat, flyer) the course is the game and a shape is only kept when it is one that is driven through; as a hand over the land (no hero) the shape is one that is clicked through; on rails there is no shape; from the side everything stands on the hero's line. Third person, first person and from above take any shape. */
export type ModeGame = { only?: ("delivery" | "escort" | "rescue" | "hunt" | "repair" | "beacons" | "race" | "heist" | "defend" | "explore" | "trade" | "ritual")[]; else?: "none" | "calm"; line?: { axis?: number } };
export function modeGame(words: string, bp?: object): ModeGame { const saved = bp ? (bp as { playMode?: unknown }).playMode : null, m = saved ? normMode(saved) : modeFromWords(words); if (!m) return {};
  if (m.move === "rails") return { only: [], else: "none" };
  if (m.hero === "vehicle") return { only: ["race", "delivery", "explore", "beacons", "trade"], else: "none" };
  if (m.hero === "none") return { only: ["beacons", "repair", "ritual", "trade", "explore", "delivery"], else: "calm" };
  if (m.move === "plane" && !(m.path && m.path.length > 1)) return { line: { axis: m.axis } };
  return {}; }
