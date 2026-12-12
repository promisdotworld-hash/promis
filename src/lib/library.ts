/**
 * The free model library (Quaternius and Kenney packs: outfits, elf and orc bodies, monsters, props, nature, city, village, sci-fi,
 * the Universal Animation Library, robot, trucks, blasters) is RETIRED as of 2026-11-24, at the owner's request: no game may use it.
 * The engine refuses to load any of it (engine/src/3-characters.js, PK_RETIRED), the builder is never told about it, and the files are
 * no longer served. Games get their own models (fal: Hunyuan3D, TRELLIS; Tripo for heroes), Promis's own characters, or the engine's
 * drawing. Kept as an empty export so older imports still compile.
 */
export type LibraryKind = "character" | "vehicle" | "weapon" | "monster";
export interface LibraryModel { id: string; kind: LibraryKind; name: string; use: string; animations?: string[] }
export const LIBRARY: LibraryModel[] = [];
export const KIT_INFO: Record<string, string> = {};
/** For the model writing a game: there is no shared library; every model is the game's own. */
export const libraryDocs = () => `- There is NO shared model library. Never write "lib:" anything. Every player, person, monster, weapon, vehicle, building and prop that needs a 3D model is the game's OWN model: list it in the game's models and use it by its path "assets/3d/<id>.glb". Promis makes each one in the game's style before the game opens. What has no model of its own is drawn by the engine.`;
