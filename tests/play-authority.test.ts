/* The authority: what a player owns and earns is decided by the server. Forged, expired, repeated, inflated and contradicting claims,
   edits by strangers and spending past one's means are all refused or bounded here, on the real rules with a store kept in memory. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { playCall } from "@/lib/play/service";
import { planRift, ceilingOf, signTicket, readTicket, settle, publicId, playSecret, newPlayer, make, charge } from "@/lib/play/core";
import { PATCH_ZERO as G } from "@/lib/play/games/patch-zero";
import { simulateSeason, type Population } from "@/lib/play/season";
import type { Db, Who } from "@/lib/play/types";

const mem = () => { const m = new Map<string, unknown>(); const db: Db = { get: async (k) => (m.has(k) ? structuredClone(m.get(k)) : null) as never, mutate: async (k, fn) => { const next = fn((m.has(k) ? structuredClone(m.get(k)) : null) as never); if (next == null) return null; m.set(k, structuredClone(next)); return next; } }; return { db, m }; };
const who = (id: string): Who => ({ id, guest: id.startsWith("acc_"), ip: "ip-" + id }), env = { PROMIS_PLAY_SECRET: "test-secret" }, T0 = 1_800_000_000_000;
const call = (S: ReturnType<typeof mem>, w: Who, action: string, body: unknown, now = T0, method: "GET" | "POST" = "POST", q: Record<string, string> = {}) => playCall(G.id, action, method, body, q, w, { db: S.db, now, env });
const scrap = async (S: ReturnType<typeof mem>, w: Who) => ((await call(S, w, "state", null, T0, "GET")).body.currencies as Record<string, number>).scrap ?? 0;
const fullRun = (seed: string) => { const p = planRift(G, seed); return { rooms: p.length, foes: p.reduce((t, r) => t + r.n, 0), boss: true, sec: p.reduce((t, r) => t + r.minSec, 0) }; };
/** gives a player Scrap the honest way: whole expeditions, one per seed */
const earn = async (S: ReturnType<typeof mem>, w: Who, runs: number, tag = "e") => { for (let i = 0; i < runs; i++) { const seed = `${tag}-${i}`, t0 = T0 + i * 4_000_000, st = await call(S, w, "start", { seed }, t0), fr = fullRun(seed); const fin = await call(S, w, "finish", { ticket: st.body.ticket, report: fr }, t0 + (fr.sec + 5) * 1000); expect(fin.status).toBe(200); } };

describe("a Rift's plan and its ticket", () => {
  it("the same seed makes the same rooms, ending with the boss, and its ceiling bounds every payout", () => {
    expect(planRift(G, "abc")).toEqual(planRift(G, "abc")); expect(planRift(G, "abc")).not.toEqual(planRift(G, "abd")); const p = planRift(G, "abc"); expect(p.at(-1)!.kind).toBe("boss"); expect(p.length).toBeGreaterThanOrEqual(4); expect(p.length).toBeLessThanOrEqual(6);
    for (const seed of ["a", "b", "c", "d", "e", "f", "g", "h"]) { const c = ceilingOf(G, seed), f = fullRun(seed), t = { g: G.id, s: seed, p: ["x".repeat(16)], t: 0, n: "0".repeat(24), c }; const r = settle(G, t, "x".repeat(16), f, (f.sec + 1) * 1000); expect(r.ok).toBe(true); if (r.ok) { expect(r.pay.pay).toBeLessThanOrEqual(c.pay); expect(r.pay.pay).toBeGreaterThan(0); expect(r.pay.points).toBe(c.points); } }
  });
  it("a ticket is ours only with our signature: a changed body, a changed signature, another secret and junk are all refused", () => {
    const t = { g: G.id, s: "abc", p: ["a".repeat(16)], t: 5, n: "1".repeat(24), c: ceilingOf(G, "abc") }, s = signTicket(t, "k1"); expect(readTicket(s, "k1")).toEqual(t);
    const [b, m] = s.split("."), forged = Buffer.from(JSON.stringify({ ...t, c: { ...t.c, pay: 999999 } })).toString("base64url"); expect(readTicket(`${forged}.${m}`, "k1")).toBeNull(); expect(readTicket(`${b}.${m.replace(/.$/, (c) => (c === "0" ? "1" : "0"))}`, "k1")).toBeNull(); expect(readTicket(s, "k2")).toBeNull();
    for (const junk of ["", "a.b.c", null, 5, "x".repeat(3000), s + ".x"]) expect(readTicket(junk, "k1")).toBeNull(); expect(readTicket(s, "")).toBeNull();
    expect(playSecret({ VERCEL: "1" })).toBe(""); expect(playSecret({ VERCEL: "1", PROMIS_PLAY_SECRET: "x" })).toBe("x"); /* in production no secret means no tickets */
  });
});

describe("expeditions", () => {
  it("an honest run is paid once; the same ticket again returns the same payout and pays nothing more (double click, two tabs, replay)", async () => {
    const S = mem(), a = who("u_alice"), st = await call(S, a, "start", { seed: "run-1" }); expect(st.status).toBe(200); const f = fullRun("run-1"), at = T0 + (f.sec + 3) * 1000, before = await scrap(S, a);
    const [r1, r2] = await Promise.all([call(S, a, "finish", { ticket: st.body.ticket, report: f }, at), call(S, a, "finish", { ticket: st.body.ticket, report: f }, at)]); const r3 = await call(S, a, "finish", { ticket: st.body.ticket, report: f }, at + 60_000);
    expect([r1.status, r2.status, r3.status]).toEqual([200, 200, 200]); const pay = (r1.body.payout as { pay: number }).pay; expect((r2.body.payout as { pay: number }).pay).toBe(pay); expect((r3.body.payout as { pay: number }).pay).toBe(pay); expect(r3.body.repeat).toBe(true);
    expect([r1.body.repeat, r2.body.repeat].filter((x) => x === false).length).toBe(1); expect(await scrap(S, a)).toBe(before + pay);
    const r4 = await call(S, a, "finish", { ticket: st.body.ticket, report: { rooms: 1, foes: 0 } }, at + 90_000); expect((r4.body.payout as { pay: number }).pay).toBe(pay); expect(await scrap(S, a)).toBe(before + pay); /* a different report on a used ticket changes nothing */
  });
  it("refuses a forged ticket, an expired one, one for someone else, and no secret at all", async () => {
    const S = mem(), a = who("u_alice"), b = who("u_bob"), st = await call(S, a, "start", { seed: "run-2" }), f = fullRun("run-2"), tk = String(st.body.ticket);
    const body = JSON.parse(Buffer.from(tk.split(".")[0], "base64url").toString()), fake = `${Buffer.from(JSON.stringify({ ...body, c: { ...body.c, pay: 1e6 } })).toString("base64url")}.${tk.split(".")[1]}`;
    expect((await call(S, a, "finish", { ticket: fake, report: f }, T0 + 999_000)).body.code).toBe("bad-ticket"); expect((await call(S, a, "finish", { ticket: signTicket(body, "other"), report: f }, T0 + 999_000)).body.code).toBe("bad-ticket");
    expect((await call(S, a, "finish", { ticket: tk, report: f }, T0 + (G.rift.ttlSec + 1) * 1000)).body.code).toBe("expired"); expect((await call(S, b, "finish", { ticket: tk, report: f }, T0 + 999_000)).body.code).toBe("not-in-party");
    expect((await playCall(G.id, "start", "POST", { seed: "x" }, {}, a, { db: S.db, now: T0, env: { VERCEL: "1" } })).body.code).toBe("not-configured"); expect(await scrap(S, a)).toBe(G.start.currencies.scrap); expect(await scrap(S, b)).toBe(G.start.currencies.scrap);
  });
  it("refuses a report over the Rift's ceiling or faster than its rooms can be cleared", async () => {
    const S = mem(), a = who("u_alice"), st = await call(S, a, "start", { seed: "run-3" }), f = fullRun("run-3"), tk = st.body.ticket, late = T0 + (f.sec + 5) * 1000;
    expect((await call(S, a, "finish", { ticket: tk, report: { ...f, rooms: f.rooms + 1 } }, late)).body.code).toBe("over-ceiling"); expect((await call(S, a, "finish", { ticket: tk, report: { ...f, foes: f.foes + 1 } }, late)).body.code).toBe("over-ceiling");
    expect((await call(S, a, "finish", { ticket: tk, report: { rooms: 2, foes: 0, boss: true } }, late)).body.code).toBe("over-ceiling"); expect((await call(S, a, "finish", { ticket: tk, report: f }, T0 + 20_000)).body.code).toBe("too-fast");
    expect((await call(S, a, "finish", { ticket: tk, report: { rooms: -1, foes: 0 } }, late)).status).toBe(400); expect(await scrap(S, a)).toBe(G.start.currencies.scrap);
    const good = await call(S, a, "finish", { ticket: tk, report: f }, late); expect(good.status).toBe(200); expect((good.body.payout as { pay: number }).pay).toBeLessThanOrEqual((st.body.ceiling as { pay: number }).pay); /* a refused report does not burn the ticket */
  });
  it("a party's reports must agree: one that claims more rooms than the others said is paid as the others said", async () => {
    const S = mem(), a = who("u_alice"), b = who("u_bob"), pb = publicId(G.id, b.id), st = await call(S, a, "start", { seed: "run-4", party: [pb] }), f = fullRun("run-4"), late = T0 + (f.sec + 5) * 1000; expect(st.body.party).toHaveLength(2);
    const ra = await call(S, a, "finish", { ticket: st.body.ticket, report: { rooms: 2, foes: 0 } }, late), rb = await call(S, b, "finish", { ticket: st.body.ticket, report: f }, late); expect(ra.status).toBe(200); expect(rb.status).toBe(200);
    const pbay = rb.body.payout as { rooms: number; boss: boolean; contested: boolean }; expect(pbay.contested).toBe(true); expect(pbay.rooms).toBe(2 + G.rift.tolerance); expect(pbay.boss).toBe(false);
  });
  it("only so many expeditions an hour, and a party no larger than the game allows", async () => {
    const S = mem(), a = who("u_alice"); let last = 200; for (let i = 0; i <= G.rift.ticketsPerHour; i++) last = (await call(S, a, "start", { seed: `s-${i}` }, T0 + i * 1000)).status; expect(last).toBe(429);
    const big = await call(mem(), a, "start", { seed: "big", party: ["1", "2", "3", "4", "5", "6"].map((c) => c.repeat(16)) }); expect((big.body.party as string[]).length).toBe(G.rift.maxParty); expect((await call(mem(), a, "start", { seed: "UPPER case!" })).status).toBe(400);
  });
});

describe("spending", () => {
  it("a recipe checks its price, what it needs, its top count and its cooldown; the same key never charges twice", async () => {
    const S = mem(), a = who("u_alice"); expect((await call(S, a, "craft", { recipe: "module-restoration", key: "k-000001" })).body.code).toBe("not-enough"); expect((await call(S, a, "craft", { recipe: "nope", key: "k-000002" })).body.code).toBe("unknown-recipe"); expect((await call(S, a, "craft", { recipe: "__proto__", key: "k-000003" })).status).toBe(400);
    await earn(S, a, 6); const had = await scrap(S, a); expect(had).toBeGreaterThan(300);
    expect((await call(S, a, "craft", { recipe: "air-dash", key: "k-000004" })).body.code).toBe("locked");
    const [c1, c2] = await Promise.all([call(S, a, "craft", { recipe: "double-jump", key: "k-000005" }), call(S, a, "craft", { recipe: "double-jump", key: "k-000005" })]); expect([c1.status, c2.status]).toEqual([200, 200]); expect(await scrap(S, a)).toBe(had - 90);
    expect((await call(S, a, "craft", { recipe: "double-jump", key: "k-000006" })).body.code).toBe("at-max"); expect((await call(S, a, "craft", { recipe: "air-dash", key: "k-000007" })).status).toBe(200);
    expect((await call(S, a, "craft", { recipe: "repair-kit", key: "k-000008" }, T0)).status).toBe(200); expect((await call(S, a, "craft", { recipe: "repair-kit", key: "k-000009" }, T0 + 500)).body.code).toBe("too-soon"); expect((await call(S, a, "craft", { recipe: "repair-kit", key: "k-000010" }, T0 + 3000)).status).toBe(200);
    const st = (await call(S, a, "state", null, T0, "GET")).body as { unlocked: string[]; items: Record<string, number> }; expect(st.unlocked).toEqual(expect.arrayContaining(["double-jump", "air-dash"])); expect(st.items["repair-kit"]).toBe(2);
    const s = newPlayer(G, 0); expect(charge(s, { scrap: 41 })).toBe("not-enough"); expect(s.currencies.scrap).toBe(40); expect(make(s, "hammer-power", G.recipes["hammer-power"], 0)).toBe("not-enough");
  });
});

describe("islands and the community project", () => {
  it("only the owner and those they trust change an island; a stranger cannot, and visitors can read it", async () => {
    const S = mem(), a = who("u_alice"), b = who("u_bob"), c = who("acc_guest1"), pa = publicId(G.id, a.id), pb = publicId(G.id, b.id); await earn(S, a, 3, "a"); await earn(S, b, 3, "b"); await earn(S, c, 3, "c");
    expect((await call(S, b, "island", { op: "restore", owner: pa, id: "world-core" })).body.code).toBe("not-allowed"); expect((await call(S, c, "island", { op: "place", owner: pa, kind: "tree", x: 1, z: 1, key: "p-000001" })).body.code).toBe("not-allowed"); expect((await call(S, b, "island", { op: "remove", owner: pa, id: "a".repeat(12) })).body.code).toBe("not-allowed");
    expect((await call(S, a, "island", { op: "restore", id: "bridge-east" })).body.code).toBe("locked"); const a0 = await scrap(S, a); expect((await call(S, a, "island", { op: "restore", id: "world-core" })).status).toBe(200); expect(await scrap(S, a)).toBe(a0 - 30);
    expect((await call(S, a, "island", { op: "restore", id: "world-core" })).body.repeat).toBe(true); expect(await scrap(S, a)).toBe(a0 - 30); /* restoring twice costs once */
    expect((await call(S, a, "island", { op: "trust", pid: pb, on: true })).status).toBe(200); const b0 = await scrap(S, b); expect((await call(S, b, "island", { op: "restore", owner: pa, id: "grove" })).status).toBe(200); expect(await scrap(S, b)).toBe(b0 - 25); /* the one who restores pays */
    const p1 = await call(S, b, "island", { op: "place", owner: pa, kind: "lantern", x: 3, z: -4, key: "p-000002" }), p2 = await call(S, b, "island", { op: "place", owner: pa, kind: "lantern", x: 3, z: -4, key: "p-000002" }); expect(p1.status).toBe(200); expect(p2.body.repeat).toBe(true); expect(await scrap(S, b)).toBe(b0 - 25 - 8);
    expect((await call(S, a, "island", { op: "place", kind: "tree", x: 999, z: 0, key: "p-000003" })).status).toBe(400); expect((await call(S, a, "island", { op: "place", kind: "castle", x: 0, z: 0, key: "p-000004" })).status).toBe(404);
    const seen = (await call(S, c, "island", null, T0, "GET", { owner: pa })).body as { restored: string[]; placed: unknown[]; canEdit: boolean; trusted?: string[] }; expect(seen.restored.sort()).toEqual(["grove", "world-core"]); expect(seen.placed).toHaveLength(1); expect(seen.canEdit).toBe(false); expect(seen.trusted).toBeUndefined();
    expect((await call(S, a, "island", { op: "trust", pid: pb, on: false })).status).toBe(200); expect((await call(S, b, "island", { op: "restore", owner: pa, id: "workshop" })).body.code).toBe("not-allowed");
    expect((await call(S, a, "island", { op: "remove", id: (p1.body as { id: string }).id })).status).toBe(200); expect(((await call(S, a, "island", null, T0, "GET")).body as { placed: unknown[] }).placed).toHaveLength(0);
  });
  it("two who restore the same thing at once: it is restored once and the second gets the price back", async () => {
    const S = mem(), a = who("u_alice"), b = who("u_bob"), pa = publicId(G.id, a.id), pb = publicId(G.id, b.id); await earn(S, a, 2, "a"); await earn(S, b, 2, "b"); await call(S, a, "island", { op: "trust", pid: pb, on: true }); const a0 = await scrap(S, a), b0 = await scrap(S, b);
    const [x, y] = await Promise.all([call(S, a, "island", { op: "restore", id: "world-core" }), call(S, b, "island", { op: "restore", owner: pa, id: "world-core" })]); expect([x.status, y.status]).toEqual([200, 200]); expect(a0 - (await scrap(S, a)) + (b0 - (await scrap(S, b)))).toBe(30);
  });
  it("a gift to the community project is counted once, cannot exceed what the giver has, and opens its milestones", async () => {
    const S = mem(), a = who("u_alice"); expect((await call(S, a, "contribute", { amount: 41, key: "g-000001" })).body.code).toBe("not-enough"); expect((await call(S, a, "contribute", { amount: -5, key: "g-000002" })).status).toBe(400);
    const [g1, g2] = await Promise.all([call(S, a, "contribute", { amount: 30, key: "g-000003" }), call(S, a, "contribute", { amount: 30, key: "g-000003" })]); expect([g1.status, g2.status]).toEqual([200, 200]); expect(await scrap(S, a)).toBe(10);
    const com = (await call(S, who("acc_visitor"), "community", null, T0, "GET")).body as { total: number; gifts: number; milestones: { reached: boolean }[] }; expect(com.total).toBe(30); expect(com.gifts).toBe(1); expect(com.milestones[0].reached).toBe(false);
    S.m.set(`play/${G.id}/community.json`, { v: 1, total: 1990, gifts: 9, seen: [], reached: [], updatedAt: 0 }); const g3 = await call(S, a, "contribute", { amount: 10, key: "g-000004" }); expect(g3.body.reached).toEqual(["bridges"]);
  });
});

describe("who is who, and what a client can reach", () => {
  it("players see a public id, never an account or guest id; a guest keeps a state of their own; unknown games and calls are 404", async () => {
    const S = mem(), g = who("acc_secretguestid"), st = (await call(S, g, "state", null, T0, "GET")).body as { pid: string; guest: boolean }; expect(st.guest).toBe(true); expect(st.pid).toMatch(/^[a-f0-9]{16}$/); expect(JSON.stringify(st)).not.toContain("secretguestid");
    for (const k of S.m.keys()) expect(k).not.toContain("secretguestid"); /* no id a player chose or holds is part of a storage path */
    expect((await playCall("no-such-game", "state", "GET", null, {}, g, { db: S.db, env })).status).toBe(404); expect((await playCall("__proto__", "state", "GET", null, {}, g, { db: S.db, env })).status).toBe(404); expect((await call(S, g, "nothing", {})).status).toBe(404);
  });
  it("too many calls are slowed down, per account", async () => { const S = mem(), a = who("u_alice"); let codes = new Set<number>(); for (let i = 0; i < 125; i++) codes.add((await call(S, a, "state", null, T0, "GET")).status); expect(codes.has(429)).toBe(true); expect((await call(S, a, "state", null, T0 + 61_000, "GET")).status).toBe(200); });
  it("the route caps the body, takes who is asking from the session only, and POSTs from other sites are refused by the middleware", () => {
    const r = fs.readFileSync("src/app/api/play/[game]/[action]/route.ts", "utf8"); expect(r).toMatch(/MAX = 8000/); expect(r).toMatch(/getAccountId\(\)/); expect(r).not.toMatch(/body\.(id|account|owner)\b/);
    const m = fs.readFileSync("src/middleware.ts", "utf8"); expect(m).toMatch(/pathname\.startsWith\("\/api\/"\) && !\["GET", "HEAD", "OPTIONS"\]\.includes\(req\.method\)/); expect(m).toMatch(/This request must come from Promis itself/);
    for (const f of ["service.ts", "core.ts", "client.ts", "season.ts"]) expect(fs.readFileSync(`src/lib/play/${f}`, "utf8")).not.toMatch(/console\.(log|warn|error)/); /* nothing of a ticket or a secret is ever logged */
  });
});

describe("a season's pool, modelled (nothing is paid anywhere)", () => {
  const pops: Population[] = [{ name: "casual", count: 800, accounts: 1, perDay: [10, 30], active: 0.3 }, { name: "regular", count: 300, accounts: 1, perDay: [30, 60], active: 0.6 }, { name: "devoted", count: 60, accounts: 1, perDay: [60, 110], active: 0.9 }, { name: "multi", count: 20, accounts: 5, perDay: [30, 60], active: 0.6 }, { name: "bots", count: 5, accounts: 100, perDay: [80, 110], active: 1, bot: true, costPerAccountDay: 0.02 }];
  const run = (rule: Parameters<typeof simulateSeason>[0]["rule"]) => simulateSeason({ pool: 100_000, days: 60, populations: pops, rule, unitUsd: 0.05 });
  it("gives out the whole pool and no more, the same way every time", () => { const a = run({ kind: "linear" }), b = run({ kind: "linear" }); expect(a).toEqual(b); expect(a.emitted).toBe(100_000); expect(a.accounts).toBe(800 + 300 + 60 + 100 + 500); const sum = Object.values(a.byPopulation).reduce((t, p) => t + p.share, 0); expect(sum).toBeCloseTo(1, 6); });
  it("shows what each rule does: by raw points the bots take most of it; a cap per account cuts them; equal shares over a threshold reward many accounts", () => {
    const lin = run({ kind: "linear" }), cap = run({ kind: "capped", cap: 1200 }), sq = run({ kind: "sqrt" }), eq = run({ kind: "threshold-equal", min: 300 });
    expect(lin.botShare).toBeGreaterThan(0.5); expect(lin.botProfitPerOperatorUsd!).toBeGreaterThan(0); expect(cap.botShare).toBeLessThan(lin.botShare); expect(cap.gini).toBeLessThan(lin.gini);
    expect(lin.multiAccountGain).toBe(1); expect(sq.multiAccountGain).toBeGreaterThan(1.3); expect(eq.multiAccountGain).toBe(2); expect(cap.multiAccountGain).toBe(2); /* splitting over accounts gains nothing by raw points, and pays under the other rules */
    expect(eq.byPopulation.multi.perPerson).toBeGreaterThan(eq.byPopulation.regular.perPerson * 3); expect(lin.top10Share).toBeGreaterThan(cap.top10Share);
  });
});
