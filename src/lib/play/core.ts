/* The authority's pure rules: a Rift's plan from its seed, the ticket that carries it, what a report may claim, what it pays, what a
   player may spend. No storage and no clock of its own, so every rule is tested as it is. */
import crypto from "node:crypto";
import type { Amounts, GameDef, Payout, PlayerState, Recipe, Report, RoomKind, TicketBody } from "./types";

export const rng = (seed: string) => { let h = crypto.createHash("sha256").update(seed).digest(), i = 0; return () => { if (i + 4 > h.length) { h = crypto.createHash("sha256").update(h).digest(); i = 0; } const v = h.readUInt32LE(i); i += 4; return v / 4294967296; }; };
const int = (R: () => number, [a, b]: [number, number]) => a + Math.floor(R() * (b - a + 1));
const hash = (s: string, n = 32) => crypto.createHash("sha256").update(s).digest("hex").slice(0, n);
/** The id other players see: never the account or guest id itself (a guest id is what signs a guest in). */
export const publicId = (game: string, id: string) => hash(`pid|${game}|${id}`, 16);
/** A storage key part that no player chooses. */
export const keyOf = (id: string) => hash(`key|${id}`, 32);
export const PID = /^[a-f0-9]{16}$/, SEED = /^[a-z0-9-]{1,40}$/, IDEM = /^[A-Za-z0-9_-]{8,40}$/, NAME = /^[a-z0-9-]{1,40}$/;

/** The rooms a seed makes: the same for every player and for the server. The last one is the boss. */
export function planRift(def: GameDef, seed: string): (RoomKind & { kind: string; n: number })[] {
  const R = rng(`rift|${def.id}|${seed}`), n = int(R, def.rift.rooms), kinds = Object.entries(def.rift.kinds), total = kinds.reduce((t, [, k]) => t + k.w, 0), out: (RoomKind & { kind: string; n: number })[] = [];
  for (let i = 0; i < n - 1; i++) { let x = R() * total, pick = kinds[0]; for (const k of kinds) { x -= k[1].w; if (x <= 0) { pick = k; break; } } out.push({ ...pick[1], kind: pick[0], n: int(R, pick[1].foes) }); }
  out.push({ ...def.rift.boss, kind: "boss", n: int(R, def.rift.boss.foes) }); return out;
}
/** The most a seed can pay one player: no report is paid past it. */
export const ceilingOf = (def: GameDef, seed: string): TicketBody["c"] => { const p = planRift(def, seed); return { rooms: p.length, foes: p.reduce((t, r) => t + r.n, 0), pay: p.reduce((t, r) => t + r.pay[1], 0), points: p.reduce((t, r) => t + r.points, 0) }; };

/** The server's secret for tickets. In production it must be set; without one no ticket is issued. */
export const playSecret = (env: Record<string, string | undefined> = process.env) => env.PROMIS_PLAY_SECRET || env.PROMIS_SESSION_SECRET || (env.VERCEL ? "" : "dev-only-play-secret-not-for-production");
const mac = (body: string, secret: string) => crypto.createHmac("sha256", secret).update(`play-ticket|${body}`).digest("hex");
export function signTicket(t: TicketBody, secret: string): string { const b = Buffer.from(JSON.stringify(t), "utf8").toString("base64url"); return `${b}.${mac(b, secret)}`; }
export function readTicket(ticket: unknown, secret: string): TicketBody | null {
  if (typeof ticket !== "string" || ticket.length > 2000 || !secret) return null; const [b, m, more] = ticket.split("."); if (!b || !m || more !== undefined) return null;
  const good = mac(b, secret); if (m.length !== good.length || !crypto.timingSafeEqual(Buffer.from(m), Buffer.from(good))) return null;
  try { const t = JSON.parse(Buffer.from(b, "base64url").toString("utf8")) as TicketBody; return t && typeof t.g === "string" && typeof t.s === "string" && Array.isArray(t.p) && typeof t.t === "number" && typeof t.n === "string" ? t : null; } catch { return null; }
}

export type Settled = { ok: true; pay: Payout } | { ok: false; status: number; code: string; error: string };
/** What one player's report is paid. others: the rooms the rest of the party already reported. now and t.t in milliseconds. */
export function settle(def: GameDef, t: TicketBody, pid: string, r: Report, now: number, others: number[] = []): Settled {
  const no = (status: number, code: string, error: string): Settled => ({ ok: false, status, code, error });
  if (t.g !== def.id) return no(400, "wrong-game", "This ticket is for another game."); if (!t.p.includes(pid)) return no(403, "not-in-party", "You were not on this expedition.");
  if (now - t.t > def.rift.ttlSec * 1000 || now < t.t - 5000) return no(410, "expired", "This expedition has run out.");
  const plan = planRift(def, t.s); if (![r.rooms, r.foes].every((v) => Number.isInteger(v) && v >= 0)) return no(400, "bad-report", "The report is not valid.");
  if (r.rooms > plan.length || r.foes > t.c.foes) return no(422, "over-ceiling", "The report claims more than this Rift holds.");
  if (r.boss && r.rooms < plan.length) return no(422, "over-ceiling", "The boss stands in the last room.");
  let rooms = r.rooms; const need = plan.slice(0, rooms).reduce((s, q) => s + q.minSec, 0); if ((now - t.t) / 1000 < need) return no(422, "too-fast", "These rooms cannot be cleared that fast.");
  const foesIn = plan.slice(0, rooms).reduce((s, q) => s + q.n, 0); if (r.foes > foesIn) return no(422, "over-ceiling", "The report claims more foes than those rooms hold.");
  /* a party's reports must agree: one that claims more rooms than the others (past the tolerance) is paid as the others say */
  let contested = false; if (others.length) { const lim = Math.min(...others) + def.rift.tolerance; if (rooms > lim) { rooms = Math.max(0, lim); contested = true; } }
  const boss = rooms === plan.length && !!r.boss, share = foesIn > 0 ? Math.min(1, r.foes / foesIn) : 1;
  let pay = 0, points = 0; const loot: string[] = [];
  for (let i = 0; i < rooms; i++) { const q = plan[i], last = i === plan.length - 1; if (last && !boss) continue; const R = rng(`pay|${def.id}|${t.s}|${t.n}|${pid}|${i}`); pay += Math.round(int(R, q.pay) * (0.6 + 0.4 * share)); points += q.points;
    for (const l of def.rift.loot) { const x = R(); if (!!l.boss === last && x < l.chance) loot.push(l.id); } }
  return { ok: true, pay: { rooms, boss, pay: Math.min(pay, t.c.pay), points: Math.min(points, t.c.points), loot, contested } };
}

export const newPlayer = (def: GameDef, now: number): PlayerState => ({ v: 1, currencies: { ...def.start.currencies }, points: 0, season: def.season, items: { ...def.start.items }, unlocked: [...def.start.unlocked], upgrades: {}, applied: {}, made: {}, log: [], createdAt: now, updatedAt: now });
const can = (have: Amounts, cost: Amounts | undefined) => Object.entries(cost ?? {}).every(([k, v]) => (have[k] ?? 0) >= v);
const take = (have: Amounts, cost: Amounts | undefined) => { for (const [k, v] of Object.entries(cost ?? {})) { have[k] = (have[k] ?? 0) - v; if (have[k] === 0 && k in have) delete have[k]; } };
const give = (have: Amounts, d: Amounts | undefined) => { for (const [k, v] of Object.entries(d ?? {})) have[k] = Math.min(1e9, (have[k] ?? 0) + v); };
/** Takes a price from a player (currencies and items). Changes s; an error string leaves it as it was. */
export function charge(s: PlayerState, cost: Amounts, uses?: Amounts): string | null { if (!can(s.currencies, cost)) return "not-enough"; if (!can(s.items, uses)) return "missing-items"; take(s.currencies, cost); take(s.items, uses); if (!Object.keys(s.currencies).length) s.currencies = {}; return null; }
export function credit(s: PlayerState, cur: Amounts, points = 0, items: string[] = []) { give(s.currencies, cur); s.points = Math.min(1e9, s.points + Math.max(0, points)); for (const i of items) give(s.items, { [i]: 1 }); }
/** Makes a recipe for a player: what it needs, costs, its top count and its cooldown are all checked here. */
export function make(s: PlayerState, id: string, rc: Recipe | undefined, now: number): string | null {
  if (!rc) return "unknown-recipe"; if (!(rc.needs ?? []).every((n) => s.unlocked.includes(n))) return "locked";
  const done = rc.gives.unlock ? (s.unlocked.includes(rc.gives.unlock) ? 1 : 0) : rc.gives.upgrade ? s.upgrades[rc.gives.upgrade] ?? 0 : 0; if (rc.max != null && done >= rc.max) return "at-max";
  if (rc.cooldownSec && s.made[id] && now - s.made[id] < rc.cooldownSec * 1000) return "too-soon";
  const e = charge(s, rc.cost, rc.uses); if (e) return e;
  if (rc.gives.unlock) s.unlocked.push(rc.gives.unlock); if (rc.gives.upgrade) s.upgrades[rc.gives.upgrade] = done + 1; give(s.items, rc.gives.items); s.made[id] = now; return null;
}
/** What a player's own client is shown of their state. */
export const viewOf = (def: GameDef, s: PlayerState, pid: string, guest: boolean) => ({ game: def.id, pid, guest, currencies: s.currencies, points: s.points, pointsName: def.points, season: s.season, items: s.items, unlocked: s.unlocked, upgrades: s.upgrades });
