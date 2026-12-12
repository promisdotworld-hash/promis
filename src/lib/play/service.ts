/* The authority's calls. Each takes who is asking (from the session, never from the body), reads and changes documents through one
   small Db, and answers { status, body }. Routes, a published site's own /api/play and tests all come in here.

   How nothing lands twice without transactions across documents: every reward and every charge has a key, and a player's document
   remembers the keys applied to it; the change and the key are written in one mutate of that one document. A call that is repeated
   (a double click, two tabs, a retry after a crash) finds its key and changes nothing. */
import crypto from "node:crypto";
import { z } from "zod";
import { gameFor } from "./games";
import { IDEM, NAME, PID, SEED, ceilingOf, charge, credit, keyOf, make, newPlayer, playSecret, publicId, readTicket, settle, signTicket, viewOf } from "./core";
import type { Community, Db, GameDef, Island, Payout, PlayerState, Reply, TicketBody, Who } from "./types";

const ok = (body: Record<string, unknown>): Reply => ({ status: 200, body }), no = (status: number, code: string, error: string): Reply => ({ status, body: { error, code } });
const K = { player: (g: string, id: string) => `play/${g}/player/${keyOf(id)}.json`, exp: (g: string, n: string) => `play/${g}/exp/${n}.json`, island: (g: string, pid: string) => `play/${g}/island/${pid}.json`, community: (g: string) => `play/${g}/community.json`, rate: (k: string) => `play/rate/${keyOf(k)}.json`, pidOf: (g: string, pid: string) => `play/${g}/pid/${pid}.json`, save: (g: string, id: string) => `play/${g}/save/${keyOf(id)}.json` };
/** A player's own game in one world, kept so another device (or a cleared browser) takes it up again: the rules' numbers, what stands open, what was taken. Not money: Scrap and items are the player document's, and nothing here pays. */
export interface SavedGame { v: 1; sig: string; data: Record<string, unknown>; at: number }
export const SAVE_MAX = 5000;
const KEEP = 600; /* keys a player's document remembers; older ones belong to tickets long expired */
const trim = (s: PlayerState) => { const e = Object.entries(s.applied); if (e.length > KEEP) s.applied = Object.fromEntries(e.sort((a, b) => b[1] - a[1]).slice(0, KEEP)); if (s.log.length > 60) s.log = s.log.slice(-60); };

async function player(db: Db, def: GameDef, who: Who, now: number): Promise<PlayerState> { return (await db.get<PlayerState>(K.player(def.id, who.id))) ?? newPlayer(def, now); }
/** One change to a player, applied once per key. fn changes the state or returns an error code (then nothing is written). */
async function once(db: Db, def: GameDef, who: Who, key: string, now: number, fn: (s: PlayerState) => string | null | void): Promise<{ state: PlayerState; applied: boolean; error?: string }> {
  let error: string | undefined, applied = false, seen: PlayerState | null = null;
  const out = await db.mutate<PlayerState>(K.player(def.id, who.id), (cur) => { error = undefined; applied = false; const s: PlayerState = cur ? structuredClone(cur) : newPlayer(def, now); seen = s; if (s.applied[key]) return null;
    const before = { ...s.currencies }, e = fn(s); if (e) { error = e; return null; } s.applied[key] = now; s.updatedAt = now; const d: Record<string, number> = {}; for (const k of new Set([...Object.keys(before), ...Object.keys(s.currencies)])) { const v = (s.currencies[k] ?? 0) - (before[k] ?? 0); if (v) d[k] = v; } s.log.push({ at: now, key: key.slice(0, 60), d }); trim(s); applied = true; return s; });
  return { state: out ?? seen ?? newPlayer(def, now), applied, ...(error ? { error } : {}) };
}
/** So many calls of one kind per window, per account and per address. */
async function allow(db: Db, key: string, max: number, windowMs: number, now: number): Promise<boolean> { let pass = false; await db.mutate<{ at: number[] }>(K.rate(key), (d) => { const at = (d?.at ?? []).filter((t) => now - t < windowMs); pass = at.length < max; if (pass) at.push(now); return { at: at.slice(-max) }; }).catch(() => { pass = true; }); return pass; }
const WHY: Record<string, [number, string]> = { "not-enough": [402, "You do not have enough for that."], "missing-items": [402, "You are missing what that is made from."], locked: [409, "Something else must be unlocked first."], "at-max": [409, "That is already at its top."], "too-soon": [429, "Too soon. Try again in a moment."], "unknown-recipe": [404, "There is no such recipe."] };
const why = (code: string): Reply => no(WHY[code]?.[0] ?? 400, code, WHY[code]?.[1] ?? "That cannot be done.");

const Start = z.object({ seed: z.string().regex(SEED), party: z.array(z.string().regex(PID)).max(8).optional() });
const Finish = z.object({ ticket: z.string().max(2000), report: z.object({ rooms: z.number().int().min(0).max(64), foes: z.number().int().min(0).max(2000), boss: z.boolean().optional() }) });
const Craft = z.object({ recipe: z.string().regex(NAME), key: z.string().regex(IDEM) });
const IslandOp = z.discriminatedUnion("op", [
  z.object({ op: z.literal("restore"), owner: z.string().regex(PID).optional(), id: z.string().regex(NAME) }),
  z.object({ op: z.literal("place"), owner: z.string().regex(PID).optional(), kind: z.string().regex(NAME), x: z.number().finite(), z: z.number().finite(), yaw: z.number().finite().optional(), key: z.string().regex(IDEM) }),
  z.object({ op: z.literal("remove"), owner: z.string().regex(PID).optional(), id: z.string().regex(/^[a-f0-9]{12}$/) }),
  z.object({ op: z.literal("trust"), pid: z.string().regex(PID), on: z.boolean() }),
]);
const Save = z.object({ sig: z.string().regex(/^[A-Za-z0-9_:-]{1,80}$/), data: z.record(z.unknown()) });
const Gift = z.object({ amount: z.number().int().min(1).max(100000), key: z.string().regex(IDEM) });

export interface Opts { db: Db; now?: number; env?: Record<string, string | undefined> }
/** Every call of the authority. game and action come from the path, body from the request (already size-capped), who from the session. */
export async function playCall(game: string, action: string, method: "GET" | "POST", body: unknown, query: Record<string, string>, who: Who, o: Opts): Promise<Reply> {
  const def = gameFor(game); if (!def) return no(404, "unknown-game", "There is no such game."); const db = o.db, now = o.now ?? Date.now(), pid = publicId(def.id, who.id);
  if (!(await allow(db, `all|${who.id}`, 120, 60_000, now)) || !(await allow(db, `ip|${who.ip}`, 600, 60_000, now))) return no(429, "slow-down", "Too many requests. Try again in a moment.");
  if (method === "GET") {
    if (action === "state") return ok(viewOf(def, await player(db, def, who, now), pid, who.guest));
    if (action === "island") { const owner = PID.test(query.owner ?? "") ? query.owner : pid, isl = await db.get<Island>(K.island(def.id, owner)); return ok({ owner, mine: owner === pid, canEdit: owner === pid || !!isl?.trusted.includes(pid), restored: Object.keys(isl?.restored ?? {}), placed: (isl?.placed ?? []).map((p) => ({ id: p.id, kind: p.kind, x: p.x, z: p.z, yaw: p.yaw })), trusted: owner === pid ? isl?.trusted ?? [] : undefined, catalog: { restorables: def.island.restorables, structures: def.island.structures } }); }
    if (action === "community") { const c = await db.get<Community>(K.community(def.id)); return ok({ id: def.community.id, name: def.community.name, total: c?.total ?? 0, gifts: c?.gifts ?? 0, milestones: def.community.milestones.map((m) => ({ ...m, reached: (c?.total ?? 0) >= m.at })) }); }
    if (action === "save") { const d = await db.get<SavedGame>(K.save(def.id, who.id)); return ok({ save: d && d.v === 1 ? { sig: d.sig, data: d.data, at: d.at } : null }); }
    if (action === "catalog") return ok({ recipes: def.recipes, currency: def.currency, points: def.points });
    return no(404, "unknown-action", "There is no such call.");
  }
  switch (action) {
    case "start": { const b = Start.safeParse(body); if (!b.success) return no(400, "bad-request", "The expedition request is not valid."); const secret = playSecret(o.env); if (!secret) return no(503, "not-configured", "Expeditions are not set up on this deployment.");
      if (!(await allow(db, `start|${def.id}|${who.id}`, def.rift.ticketsPerHour, 3_600_000, now))) return no(429, "slow-down", "You have started many expeditions this hour. Rest a little.");
      const party = [...new Set([pid, ...(b.data.party ?? [])])].slice(0, def.rift.maxParty), t: TicketBody = { g: def.id, s: b.data.seed, p: party, t: now, n: crypto.randomBytes(12).toString("hex"), c: ceilingOf(def, b.data.seed) };
      return ok({ ticket: signTicket(t, secret), seed: t.s, party, startedAt: t.t, expiresAt: t.t + def.rift.ttlSec * 1000, ceiling: t.c }); }
    case "finish": { const b = Finish.safeParse(body); if (!b.success) return no(400, "bad-request", "The report is not valid."); const t = readTicket(b.data.ticket, playSecret(o.env)); if (!t || !/^[a-f0-9]{24}$/.test(t.n)) return no(403, "bad-ticket", "This ticket is not one of ours.");
      /* the expedition's own document takes the report first: who reported what, and what it was paid. A second report by the same player returns the first. */
      type Exp = { reports: Record<string, { rooms: number; pay: Payout; at: number }> }; let res: ReturnType<typeof settle> | null = null, first: Payout | null = null;
      await db.mutate<Exp>(K.exp(def.id, t.n), (cur) => { res = null; first = null; const e: Exp = cur ? structuredClone(cur) : { reports: {} }; if (e.reports[pid]) { first = e.reports[pid].pay; return null; }
        res = settle(def, t, pid, b.data.report, now, Object.values(e.reports).map((r) => r.rooms)); if (!res.ok) return null; e.reports[pid] = { rooms: res.pay.rooms, pay: res.pay, at: now }; return e; });
      const settled = res as ReturnType<typeof settle> | null; if (!first && settled && !settled.ok) return no(settled.status, settled.code, settled.error); const pay = (first ?? (settled && settled.ok ? settled.pay : null)) as Payout | null; if (!pay) return no(500, "not-settled", "The expedition could not be settled. Try again.");
      /* then the player's document, once per ticket: a repeat (or a retry after a crash between the two writes) lands here and changes nothing twice */
      const r = await once(db, def, who, `exp:${t.n}`, now, (s) => { credit(s, { [def.currency]: pay.pay }, pay.points, pay.loot); });
      return ok({ payout: pay, repeat: !r.applied, state: viewOf(def, r.state, pid, who.guest) }); }
    case "save": { /* per player per world (a world's game is its project's): the last word wins, at most twenty a minute, never larger than a few kilobytes */
      const b = Save.safeParse(body); if (!b.success) return no(400, "bad-request", "The saved game is not valid."); let size = 0; try { size = JSON.stringify(b.data.data).length; } catch { return no(400, "bad-request", "The saved game is not valid."); } if (size > SAVE_MAX) return no(413, "too-large", "The saved game is too large.");
      if (!(await allow(db, `save|${def.id}|${who.id}`, 20, 60_000, now))) return no(429, "slow-down", "Saved a moment ago.");
      await db.mutate<SavedGame>(K.save(def.id, who.id), () => ({ v: 1, sig: b.data.sig, data: b.data.data, at: now })); return ok({ ok: true, at: now }); }
    case "craft": { const b = Craft.safeParse(body); if (!b.success) return no(400, "bad-request", "The request is not valid."); if (!Object.prototype.hasOwnProperty.call(def.recipes, b.data.recipe)) return why("unknown-recipe");
      const r = await once(db, def, who, `craft:${b.data.key}`, now, (s) => make(s, b.data.recipe, def.recipes[b.data.recipe], now)); if (r.error) return why(r.error); return ok({ made: b.data.recipe, repeat: !r.applied, state: viewOf(def, r.state, pid, who.guest) }); }
    case "island": { const b = IslandOp.safeParse(body); if (!b.success) return no(400, "bad-request", "The island change is not valid."); const d = b.data;
      if (d.op === "trust") { if (d.pid === pid) return no(400, "bad-request", "That is you."); let full = false; await db.mutate<Island>(K.island(def.id, pid), (cur) => { const isl = cur ? structuredClone(cur) : blank(pid, now); const set = new Set(isl.trusted); if (d.on) { if (!set.has(d.pid) && set.size >= def.island.maxTrusted) { full = true; return null; } set.add(d.pid); } else set.delete(d.pid); isl.trusted = [...set]; isl.updatedAt = now; return isl; }); return full ? no(409, "at-max", "Your trusted list is full.") : ok({ ok: true }); }
      const owner = d.owner ?? pid, isl0 = await db.get<Island>(K.island(def.id, owner)); if (owner !== pid && !isl0?.trusted.includes(pid)) return no(403, "not-allowed", "Only the island's owner and those they trust can change it.");
      if (d.op === "remove") { if (owner !== pid) return no(403, "not-allowed", "Only the owner takes things away."); let found = false; await db.mutate<Island>(K.island(def.id, owner), (cur) => { if (!cur) return null; const isl = structuredClone(cur), n = isl.placed.length; isl.placed = isl.placed.filter((p) => p.id !== d.id); found = isl.placed.length < n; if (!found) return null; isl.updatedAt = now; return isl; }); return found ? ok({ ok: true }) : no(404, "not-found", "That is not on the island."); }
      if (d.op === "restore") { const rs = Object.prototype.hasOwnProperty.call(def.island.restorables, d.id) ? def.island.restorables[d.id] : null; if (!rs) return no(404, "not-found", "That cannot be restored here."); if (isl0?.restored[d.id]) return ok({ ok: true, repeat: true });
        if (!(rs.needs ?? []).every((n) => isl0?.restored[n])) return why("locked");
        const key = `restore:${owner}:${d.id}`, c = await once(db, def, who, key, now, (s) => { const e = charge(s, rs.cost); if (e) return e; credit(s, {}, rs.points); }); if (c.error) return why(c.error);
        /* the island takes it; if someone else restored it in the same moment, this player is given the price back, once */
        let mine = false; await db.mutate<Island>(K.island(def.id, owner), (cur) => { mine = false; const isl = cur ? structuredClone(cur) : blank(owner, now); if (isl.restored[d.id]) return null; isl.restored[d.id] = { by: pid, at: now }; isl.updatedAt = now; mine = true; return isl; });
        const after = await db.get<Island>(K.island(def.id, owner)); if (!mine && after?.restored[d.id]?.by !== pid) { const back = await once(db, def, who, `refund:${key}`, now, (s) => { credit(s, rs.cost); s.points = Math.max(0, s.points - rs.points); }); return ok({ ok: true, repeat: true, refunded: back.applied }); }
        return ok({ ok: true, restored: d.id, state: viewOf(def, c.state, pid, who.guest) }); }
      /* place */ { const st = Object.prototype.hasOwnProperty.call(def.island.structures, d.kind) ? def.island.structures[d.kind] : null; if (!st) return no(404, "not-found", "That cannot be built here."); if (Math.abs(d.x) > def.island.half || Math.abs(d.z) > def.island.half) return no(400, "bad-request", "That is off the island.");
        const full = (i: Island | null) => (i?.placed.length ?? 0) >= def.island.maxPlaced || (i?.placed.filter((p) => p.kind === d.kind).length ?? 0) >= st.max; if (full(isl0)) return why("at-max");
        const id = crypto.createHash("sha256").update(`placed|${owner}|${pid}|${d.key}`).digest("hex").slice(0, 12); if (isl0?.placed.some((p) => p.id === id)) return ok({ ok: true, repeat: true, id });
        const key = `place:${owner}:${d.key}`, c = await once(db, def, who, key, now, (s) => charge(s, st.cost)); if (c.error) return why(c.error);
        let put = false, dup = false; await db.mutate<Island>(K.island(def.id, owner), (cur) => { put = false; dup = false; const isl = cur ? structuredClone(cur) : blank(owner, now); if (isl.placed.some((p) => p.id === id)) { dup = true; return null; } if (full(isl)) return null; isl.placed.push({ id, kind: d.kind, x: +d.x.toFixed(2), z: +d.z.toFixed(2), yaw: +((d.yaw ?? 0) % (Math.PI * 2)).toFixed(3), by: pid, at: now }); isl.updatedAt = now; put = true; return isl; });
        if (!put && !dup) { await once(db, def, who, `refund:${key}`, now, (s) => { credit(s, st.cost); }); return why("at-max"); }
        return ok({ ok: true, id, repeat: dup, state: viewOf(def, c.state, pid, who.guest) }); } }
    case "contribute": { const b = Gift.safeParse(body); if (!b.success) return no(400, "bad-request", "The gift is not valid."); const amount = Math.min(b.data.amount, def.community.maxPerGift), gk = crypto.createHash("sha256").update(`gift|${pid}|${b.data.key}`).digest("hex").slice(0, 20);
      const c = await once(db, def, who, `gift:${b.data.key}`, now, (s) => { const e = charge(s, { [def.currency]: amount }); if (e) return e; credit(s, {}, Math.floor(amount * def.community.pointsPer)); }); if (c.error) return why(c.error);
      /* the shared total counts each gift once: it remembers the last gifts by key, so a retry after a crash adds nothing twice */
      const com = await db.mutate<Community>(K.community(def.id), (cur) => { const x: Community = cur ? structuredClone(cur) : { v: 1, total: 0, gifts: 0, seen: [], reached: [], updatedAt: now }; if (x.seen.includes(gk)) return null; x.total += amount; x.gifts++; x.seen = [...x.seen, gk].slice(-400); x.reached = def.community.milestones.filter((m) => x.total >= m.at).map((m) => m.id); x.updatedAt = now; return x; }) ?? (await db.get<Community>(K.community(def.id)));
      return ok({ ok: true, given: amount, repeat: !c.applied, total: com?.total ?? 0, reached: com?.reached ?? [], state: viewOf(def, c.state, pid, who.guest) }); }
  }
  return no(404, "unknown-action", "There is no such call.");
}
const blank = (owner: string, now: number): Island => ({ v: 1, owner, trusted: [], restored: {}, placed: [], updatedAt: now });
