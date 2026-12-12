/**
 * Style bibles for generated worlds. A style is the set of rules every reference image is drawn by, so a hundred objects look like one world.
 * The reference image is what the 3D model sees, so the rules also say how to draw for 3D: one object, whole, lit evenly, on nothing.
 */
export interface Style3D { id: string; name: string; world: string; palette: string; materials: string; shapes: string; light: string }
export const STYLES: Record<string, Style3D> = {
  "dark-magic": {
    id: "dark-magic", name: "Dark magic",
    world: "a dark fantasy world of witches, old stone and cursed woods, eerie but charming, never gory",
    palette: "charcoal black, deep violet, bone white, moss green and weathered brown, with small accents of glowing purple",
    materials: "weathered wood, mossy stone, black slate, dull iron, frayed cloth",
    shapes: "crooked, leaning silhouettes with chunky readable forms and slightly exaggerated proportions",
    light: "magic shows as painted purple glow on windows, runes and liquids",
  },
  // Shattermoon 64. Written from the game's four reference images: the Moon Wanderer, the Moon Cottage, the floating moon island and the Moonshard weapon.
  shattermoon: {
    id: "shattermoon", name: "Shattermoon",
    world: "a bright, playful low-poly fantasy world of floating islands under a shattered moon, charming and slightly ridiculous, like a toy kingdom",
    palette: "royal purple and violet, warm gold, cream plaster, warm brown wood, lavender-grey stone, bright grass green, with small cyan crystals",
    materials: "flat hand-painted colour on faceted low-poly forms, painted wood, soft plaster, chunky cut stone, polished gold trim, faceted cyan crystal",
    shapes: "chunky faceted low-poly forms with exaggerated playful proportions, roofs shaped like bent wizard hats, golden crescent moon emblems, zigzag trim along edges, small gold stars",
    light: "windows glow warm yellow and crystals glow soft cyan",
  },
  // Spellshot: the shooter. A toy-bright storybook kingdom where every weapon is a spell engine. Original world: no figure, map or weapon is taken from another game.
  spellshot: {
    id: "spellshot", name: "Spellshot",
    world: "a bright storybook fantasy kingdom of rival guilds who duel with spell-powered launchers, bold and friendly like a toy box, heroic and funny, never gory",
    palette: "sky blue, sunflower yellow, tomato red, leaf green and cream, with warm wood brown and brass, each guild marked by one strong colour",
    materials: "flat hand-painted colour on chunky low-poly forms, painted wood, riveted brass, stitched leather, thick glass tubes of glowing potion, cut stone",
    shapes: "chunky rounded low-poly forms with big hands, big boots and oversized gear, thick readable silhouettes, bolts and straps drawn large, no fine detail",
    light: "potion tubes, crystals and lanterns glow in one clear colour each",
  },
  // Fortune Falls: the casino brawler. A toy-bright casino resort of greedy rivals, chips, dice and coins. Original world and characters.
  casino: {
    id: "casino", name: "Fortune Falls",
    world: "an original toy-bright fantasy casino resort on a sunny lagoon, full of greedy comic high rollers, bold and friendly like a toy box, funny and never seedy",
    palette: "rich gold, ruby red, emerald felt green, royal purple velvet and ivory, with neon pink and cyan accents",
    materials: "flat hand-painted colour on chunky low-poly forms, polished gold, red velvet, green felt, lacquered wood, glossy enamel chips, neon tubes",
    shapes: "chunky rounded low-poly forms with exaggerated playful proportions, oversized dice, chips, playing cards and coins as decoration, thick readable silhouettes, no fine detail",
    light: "neon signs glow pink and cyan, slot screens and coin piles glow warm gold",
  },
};
export const KINDS = { building: "environment", nature: "environment", prop: "game asset", character: "character", creature: "character" } as const;
export type Kind = keyof typeof KINDS;
const VIEW: Record<Kind, string> = {
  building: "seen from the front and slightly above at a three-quarter angle, so the front and one side are both visible",
  nature: "seen from the front at eye level",
  prop: "seen from the front and slightly above at a three-quarter angle",
  character: "standing upright and seen straight from the front at eye level, arms held slightly away from the body, legs apart, the whole body from head to feet. Stylised game proportions with a slightly large head; a simple, clean, friendly face drawn with few bold features (clear eyes, simple brows, small nose and mouth) and smooth even skin, no fine wrinkles or small detail; trousers or leggings that show both legs clearly apart, and any coat or robe ending above the knee so the legs are free",
  creature: "seen straight from the front at eye level, the whole creature, wings or legs spread out to the sides if it has them",
};
/** The words sent to the image model for one object. Only the subject comes from the person; everything else is the style and the rules for 3D. */
export function referencePrompt(subject: string, kind: Kind, style: Style3D = STYLES["dark-magic"]): string {
  const s = subject.trim().replace(/\s+/g, " ").replace(/[.!?]+$/, "").slice(0, 300);
  return [
    kind === "character" || kind === "creature" ? `A single game character: ${s}.` : `A single game asset: ${s}.`,
    `It belongs to ${style.world}.`,
    `Colours: ${style.palette}. Materials: ${style.materials}. Shapes: ${style.shapes}. ${style.light[0].toUpperCase()}${style.light.slice(1)}.`,
    "A clean 3D game asset render in the look described above, clear colour separation between parts.",
    `The object is ${VIEW[kind]}, centred, complete and uncropped, with empty space around it.`,
    "Soft even studio lighting from the front. No cast shadow, no ground, no background, no smoke, no mist, no glow outside the object, no particles, no text, no frame.",
  ].join(" ");
}
/** A prompt a person can paste into Promis to start a world of their own in this style. */
export function worldPrompt(style: Style3D = STYLES["dark-magic"]): string {
  return `Build me a 3D world in the ${style.name.toLowerCase()} style: ${style.world}. Colours: ${style.palette}. Materials: ${style.materials}. Shapes: ${style.shapes}. Start with a small village I can walk around: a few houses, a tower, a well, dead trees and lanterns.`;
}
