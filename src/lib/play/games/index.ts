import type { GameDef } from "../types";
import { PATCH_ZERO } from "./patch-zero";
/** The games the authority keeps state for by name. A world made in the Lab has no file of its own: gameFor gives it the one bounded set of numbers every world shares. */
export const GAMES: Record<string, GameDef> = Object.assign(Object.create(null) as Record<string, GameDef>, { [PATCH_ZERO.id]: PATCH_ZERO });

/** A world's game id, from its project id: "w-" and the id's own letters and digits (prj_5d88... is w-5d88...). */
export const worldGameId = (projectId: string) => `w-${String(projectId).toLowerCase().replace(/^prj_/, "").replace(/[^a-z0-9]/g, "").slice(0, 36)}`;
const WORLD = /^w-[a-z0-9]{6,36}$/;
/** What every world's players own on the server: coins won by finishing the world's game (once per ticket, never faster than a game can be won, never more than the ceiling), stars for the season, and two things to spend coins on. */
export function worldGame(id: string): GameDef {
  return { id, name: "A Promis world", currency: "coins", points: "stars", season: "s1", start: { currencies: { coins: 0 }, items: {}, unlocked: [] },
    rift: { rooms: [1, 1], ttlSec: 3600, maxParty: 8, ticketsPerHour: 20, tolerance: 1, kinds: { game: { w: 1, minSec: 20, foes: [0, 12], pay: [10, 20], points: 2 } }, boss: { w: 0, minSec: 20, foes: [12, 12], pay: [15, 30], points: 5 }, loot: [] },
    recipes: { heart: { cost: { coins: 40 }, gives: { upgrade: "heart" }, max: 5 }, potion: { cost: { coins: 10 }, gives: { items: { potion: 1 } }, cooldownSec: 2 } },
    island: { half: 1, maxPlaced: 0, maxTrusted: 0, restorables: {}, structures: {} }, community: { id: "world", name: "This world", pointsPer: 0, maxPerGift: 1, milestones: [] } };
}
/** The game by id: one with a file of its own, or any world. */
export function gameFor(id: string): GameDef | null { if (Object.prototype.hasOwnProperty.call(GAMES, id)) return GAMES[id]; return WORLD.test(id) ? worldGame(id) : null; }
