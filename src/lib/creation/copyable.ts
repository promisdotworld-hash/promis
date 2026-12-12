/** The showcase games "Build one like this" copies exactly (see copy-game.ts). Light: the client reads it too. */
export const COPYABLE: Record<string, { kind: "kit" | "config"; hero?: string; height?: number }> = {
  kaizen: { kind: "kit", hero: "nextlevel/kaito.glb", height: 1.8 },
  proving: { kind: "kit", hero: "nextlevel/kaito.glb", height: 1.8 },
  brightmoor: { kind: "kit", hero: "nextlevel/tide.glb", height: 1.7 },
  cairnfall: { kind: "kit", hero: "nextlevel/thorn.glb", height: 1.8 },
  emberwake: { kind: "kit" }, vesper: { kind: "kit" }, spirebreak: { kind: "kit" }, spire: { kind: "kit" }, ridgeline: { kind: "kit" },
  spellshot: { kind: "config", height: 1.75 }, shattermoon: { kind: "config", height: 1.75 }, darkmagic: { kind: "config", height: 1.8 }, adventure: { kind: "config", height: 1.8 },
  city: { kind: "config", height: 1.8 }, classic: { kind: "config", height: 1.8 }, shooter: { kind: "config", height: 1.8 }, horde: { kind: "config", height: 1.8 }, farm: { kind: "config", height: 1.8 }, voxel: { kind: "config" }, retro: { kind: "config" }, race: { kind: "config" }, formula: { kind: "config" },
};
export const isCopyable = (id: unknown): id is string => typeof id === "string" && Object.prototype.hasOwnProperty.call(COPYABLE, id);
/** a copy's own hero can be swapped in (the showcase has one hero the player always plays) */
export const copyHasHero = (id: string) => !!COPYABLE[id] && (COPYABLE[id].kind === "config" ? !["voxel", "retro", "race", "formula"].includes(id) : !!COPYABLE[id].hero);
/** the showcase's own name(s) as the player sees them: a copy shows the creator's own name instead (12 Dec 2026, the owner: "de ska ju vara deras egna spel") */
export const SHOWCASE_NAMES: Record<string, string[]> = {
  kaizen: ["Kaizen"], proving: ["Proving Ground"], brightmoor: ["Brightmoor"], cairnfall: ["Cairnfall"], emberwake: ["Emberwake"], vesper: ["Vesper Pass"], spirebreak: ["Spirebreak"], spire: ["Spire"], ridgeline: ["Ridgeline"],
  spellshot: ["Spellshot"], shattermoon: ["Shattermoon 64", "Shattermoon"], darkmagic: ["Hollowmere"], adventure: ["Emberreach"], city: [], classic: [], shooter: [], horde: [], farm: [], voxel: ["Blockfall"], retro: [], race: [], formula: [],
};
/** the look of each showcase game's characters, so the creator's own hero is made to fit its world (12 Dec 2026, the owner: made heroes did not fit) */
export const SHOWCASE_LOOK: Record<string, string> = {
  kaizen: "a cel-shaded anime action hero: clean anime face with large expressive eyes, sharp stylised hair, a fitted martial outfit in bold flat colours with clean outlines, athletic heroic proportions, crisp hand-painted toon textures",
  proving: "a cel-shaded anime action hero: clean anime face, sharp stylised hair, fitted martial outfit in bold flat colours, athletic proportions, crisp toon textures",
  shattermoon: "a bright low-poly storybook fantasy adventurer: chunky friendly proportions with a slightly large head, simple faceted shapes, soft hand-painted colours in moonlit purples, blues and warm golds, a cloak or tunic, cute and readable",
  spellshot: "a bright storybook fantasy spell-slinger: chunky stylised proportions, a big readable silhouette, painted colourful outfit with a hat or hood, soft hand-painted textures, playful and heroic",
  darkmagic: "a dark fantasy wanderer: realistic proportions, weathered layered cloth and leather, a hood or lantern, muted greens, greys and warm lamplight, painterly detailed textures",
  adventure: "a classic fantasy warden: sturdy heroic proportions, tunic, belt and boots, clean stylised colours",
  brightmoor: "a cosy storybook explorer: small and round friendly proportions, soft pastel outfit, hand-painted textures",
  cairnfall: "a stylised fantasy warden: heroic proportions, earthy layered armour and cloth, painterly textures",
  city: "a modern city character: realistic proportions, casual street clothes, clean textures",
  classic: "a classic fantasy hero: heroic proportions, simple armour and tunic, clean stylised colours",
  shooter: "a modern action operator: realistic proportions, tactical gear, clean textures",
  horde: "a stylised survivor: heroic proportions, rugged gear, bold readable colours",
  farm: "a cosy farmer: friendly proportions, overalls and a hat, soft colours",
};
