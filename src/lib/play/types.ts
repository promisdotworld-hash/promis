/* The authority: what a player owns, earned and built is kept and decided by the server, for any Promis game. A game is one data file
   (games/<id>.ts): its currencies, rooms, loot, recipes, what can be restored and its community project. Nothing here knows a game's story. */
export type Amounts = Record<string, number>;
export interface RoomKind { /** how often it is picked */ w: number; /** the least time clearing it can take, in seconds */ minSec: number; foes: [number, number]; /** the main currency it can pay */ pay: [number, number]; points: number }
export interface Loot { id: string; /** chance per cleared room, 0 to 1 */ chance: number; /** only from the last room */ boss?: boolean }
export interface Recipe { cost: Amounts; /** items used up */ uses?: Amounts; /** what must be unlocked first */ needs?: string[]; gives: { items?: Amounts; unlock?: string; upgrade?: string }; /** how many times it may be made (an upgrade's top level, an unlock is 1) */ max?: number; /** the least time between two makes, in seconds */ cooldownSec?: number }
export interface GameDef {
  id: string; name: string; /** the currency expeditions pay */ currency: string; /** the name of the seasonal, non-transferable points */ points: string; season: string;
  start: { currencies: Amounts; items: Amounts; unlocked: string[] };
  rift: { rooms: [number, number]; kinds: Record<string, RoomKind>; boss: RoomKind; loot: Loot[]; /** a ticket's life in seconds */ ttlSec: number; maxParty: number; ticketsPerHour: number; /** rooms two reports of one party may differ by */ tolerance: number };
  recipes: Record<string, Recipe>;
  island: { restorables: Record<string, { cost: Amounts; points: number; needs?: string[] }>; structures: Record<string, { cost: Amounts; max: number }>; maxPlaced: number; maxTrusted: number; /** half the island's width: nothing is placed beyond it */ half: number };
  community: { id: string; name: string; /** points a player gets per unit given */ pointsPer: number; maxPerGift: number; milestones: { at: number; id: string; name: string }[] };
}
export interface PlayerState { v: 1; currencies: Amounts; points: number; season: string; items: Amounts; unlocked: string[]; upgrades: Amounts; /** what was already applied, by key: the same reward or charge never lands twice */ applied: Record<string, number>; made: Record<string, number>; log: { at: number; key: string; d: Amounts }[]; createdAt: number; updatedAt: number }
export interface TicketBody { g: string; s: string; p: string[]; t: number; n: string; c: { rooms: number; foes: number; pay: number; points: number } }
export interface Report { rooms: number; foes: number; boss?: boolean }
export interface Payout { rooms: number; boss: boolean; pay: number; points: number; loot: string[]; contested: boolean }
export interface Island { v: 1; owner: string; trusted: string[]; restored: Record<string, { by: string; at: number }>; placed: { id: string; kind: string; x: number; z: number; yaw: number; by: string; at: number }[]; updatedAt: number }
export interface Community { v: 1; total: number; gifts: number; seen: string[]; reached: string[]; updatedAt: number }
export interface Who { /** the account or guest id: never sent to other players */ id: string; guest: boolean; /** a hash of where the request came from */ ip: string }
export interface Db { get<T>(key: string): Promise<T | null>; mutate<T>(key: string, fn: (cur: T | null) => T | null): Promise<T | null> }
export type Reply = { status: number; body: Record<string, unknown> };
