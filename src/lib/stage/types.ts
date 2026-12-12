/* MAIN 2026-11-30: the game decides the world, not the other way round.
   Before: every request was first laid as the same open world (an island with rings of villages and a sea), and the game was put on top of
   it (a kart track on the island, a fight ring on the island, an obby next to the island). Every world looked the same.
   Now: the request is read (with web search when it names something Promis does not know), a GameSpec says what kind of game it is, and a
   stage builder makes the world that game needs. The open world is one stage among many, used only when the game is an open world. */

/** Where the player looks from. */
export type CameraKind = "first" | "third" | "chase" | "top" | "side" | "iso" | "fight";

/** What kind of world the game stands in. Each has its own builder; none of them is the open-world island unless it is "open". */
export type StageKind =
  | "track" /* a racing circuit and only that: road, kerbs, run-off, crowd, start and finish, scenery from the words beyond the barriers */
  | "arena" /* a fighting stage: one ring, its surroundings as backdrop, sky to fly in */
  | "course" /* a platform course: pieces in the air or in a frame, start to finish, checkpoints */
  | "level" /* a shooter level: rooms, corridors, cover, sightlines, spawn and objective points */
  | "interior" /* inside a building or a vessel: rooms, doors, floors, stairs and lifts, furniture by room role */
  | "tower" /* a tall interior climbed upward: floors, galleries, bridges, lifts and vents */
  | "planet" /* the surface of another world: alien ground, sky with planets, bases or ruins only where asked */
  | "map" /* a top-down strategy map: lanes, bases, jungle or a road for waves */
  | "open"; /* an open world, only when the game is one (RDR, Zelda, WoW feel): its own biome and settlements from the words */

/** What the creator asked for, as a game. Written by the understand step (model + web search), checked by rules. */
export interface GameSpec {
  /** a short genre id in plain words: "kart racing", "arena fighter", "first person shooter", "frontier open world", "haunted house" */
  genre: string;
  stage: StageKind;
  camera: CameraKind;
  /** how the player moves: "drive", "walk", "fly", "swim", "climb", "ride" */
  move: string;
  /** the verbs of play, in order of importance: "drift", "boost", "shoot", "melee", "energy blast", "build", "lasso" */
  verbs: string[];
  /** the place in plain words, as the creator means it: "a candy mountain", "a ruined arena on a floating rock above the clouds" */
  place: string;
  /** the look: a style id from src/lib/visual/style.ts and free notes */
  style: string | null;
  styleNotes: string[];
  /** what the research found the named works or unknown words mean, as feel notes only (no names, characters or logos from them) */
  feel: string[];
  /** names from referenced works that must never appear */
  never: string[];
  /** the kit that runs the play, when one fits (kart, anime-arena, obby, ...); null = the stage's own play */
  kit: string | null;
  /** LIVE-FIX 12: who plays: alone, against each other, together, or many in one world */
  players?: "solo" | "pvp" | "coop" | "multi";
  /** STAGE-A (owner: never templates): the toolbox blocks this game asks for, in order, composed by the director and callable from the game's
      own code. "stage" is a hint, not a choice among fixed types: a race inside a tower lists ["tower", "track"], a shooter on a planet
      ["planet", "level"]. Empty = the open-world land planner alone. */
  blocks?: string[];
  /** where the spec came from */
  by: "model" | "rules";
  sources: string[];
}

/** What a stage builder gives back: the blueprint parts that make the world. The director uses these INSTEAD of the open-world land. */
export interface StageResult {
  stage: StageKind;
  /** terrain/frame/structures/props/paths/spawn etc. for the blueprint, already in world units */
  parts: Record<string, unknown>;
  /** where the player starts, always on solid ground or on the start piece */
  spawn: { x: number; y?: number; z: number; yaw?: number };
  /** what this stage draws itself (so the critic counts it as present) */
  provides: string[];
}

export type StageBuilder = (spec: GameSpec, words: string, seed: number) => StageResult;
