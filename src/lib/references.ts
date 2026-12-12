import refs from "@/engine/references.json";

/** The demo games a new project can take its format from ("Build one like this"). Written by scripts/build-engine.mjs. */
export type ReferenceId = keyof typeof refs;
export const REFERENCE_IDS = Object.keys(refs) as ReferenceId[];
export const isReference = (id: unknown): id is ReferenceId => typeof id === "string" && (REFERENCE_IDS as string[]).includes(id);
export const referenceTitle = (id: ReferenceId): string => refs[id].title;

/**
 * What the build is told when a game should be like one of the demos: the same kind of game, played the same way, with the same
 * amounts of things, on a new map with its own world, names and models. The demo's own names and text are left out on purpose.
 */
export function referenceBrief(id: ReferenceId, named = false): string {
  const r = refs[id];
  return [
    ...(named ? [`The request names the Promis demo "${r.title}". Take its format where the request does not say otherwise: everything the request itself asks for (another game it names, open world, battle royale, a mode, a feel) wins over the demo, and the two are blended into one game.`] : []),
    `REFERENCE GAME: this project must be built in the same format as the Promis demo "${r.title}" (${r.tagline}).`,
    `Keep its format exactly: technical.gameStyle "${r.style}"${r.view ? `, view "${r.view}"` : ""}${r.mode ? `, mode ${JSON.stringify(r.mode)}` : ""}${r.pvp ? ", pvp true" : ""}${r.multiplayer ? ", multiplayer" : ""}, the same camera, the same rules and win condition, the same kinds of weapons, skills, vehicles and opponents in about the same numbers, the same kind of map (world.layout, how many places and how they are arranged, castles stay castles, a market stays a market), and every figure, weapon, vehicle and building made as this game's own 3D model like the reference does.`,
    `Match its density, not only its rules: the reference stands ${r.world?.scenery ?? 0} pieces of scenery, ${r.world?.rooms ?? 0} rooms and ${r.world?.pickups ?? 0} pickups on its map. Place at least as many: every place gets its main building plus props, cover and walls around it, trees and rocks stand in groves placed as scenery, and the open ground between places has cover to fight from. An empty field with a few buildings is a failed build.`,
    `Make it new: a different map shape and different places on it, a new world and story, new names for everything, new heroes, weapons and vehicles that fit the new world, its own palette and models. Do not reuse the reference's names, text or characters. It should feel like a new map and a new cast for the same game, not a different genre.`,
    `Reference format (counts and kinds, names removed):\n${JSON.stringify(r)}`,
  ].join("\n");
}

/** A demo game named in the prompt itself ("like Spellshot"): the build takes its format as if "Build one like this" was used. */
export function namedReference(prompt: string): ReferenceId | null {
  const t = prompt.toLowerCase();
  for (const id of REFERENCE_IDS) { const title = refs[id].title.toLowerCase().replace(/[^a-z0-9 ]/g, ""); if (title.length >= 5 && new RegExp(`\\b${title.replace(/ /g, "\\s*")}\\b`).test(t)) return id; }
  return null;
}
