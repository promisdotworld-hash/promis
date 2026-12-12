/**
 * LIVE-FIX 4: what of the first play's own things a game kit never uses, so a world of that kit never plans or pays for them.
 * A kart world was planned a weapon model (w-play-weapon) for a hero who only ever sits in a kart; the kits that carry their own arms
 * (the royale's guns, the horde's auto weapons, the western rifle, the fighter's fists, the MOBA's cast) never hold the first play's weapon either.
 * A peaceful kit (kart, obby, farm) has no use for the first play's foe model: its rivals, hazards and animals are the kit's own.
 */
export type KitUse = { weapon: boolean; foe: boolean };
const NONE: KitUse = { weapon: false, foe: false }, NO_WEAPON: KitUse = { weapon: false, foe: true };
export const KIT_USES: Record<string, KitUse> = {
  kart: NONE, obby: NONE, farm: NONE,
  towers: NO_WEAPON, horror: NO_WEAPON, royale: NO_WEAPON, moba: NO_WEAPON, "anime-arena": NO_WEAPON, western: NO_WEAPON, horde: NO_WEAPON,
};
/** Whether a world of this kit uses the first play's weapon or foe model. A world with no kit (or an adventure or dungeon) uses both. */
export function kitUses(kit: string | null | undefined, what: keyof KitUse): boolean { const u = kit ? KIT_USES[kit] : undefined; return u ? u[what] : true; }
