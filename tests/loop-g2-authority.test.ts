// @ts-nocheck
/* Loop round 2, front G: the authority reached from worlds: any world has a game on the server, the Lab relays, a published site has its own
   /api/play with its own signed visitor cookie, and the engine pays through it with a fallback on the device. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { gameFor, worldGameId, GAMES } from "@/lib/play/games";
import { playCall } from "@/lib/play/service";
import { sitePlay, readVisitor, mintVisitor, PUBLIC_PLAY_RELAY, PLAY_CALLS } from "@/lib/play/site";
import { relayPlay, worldGameId as labGameId, PLAY_CALLS as LAB_CALLS } from "@/components/lab/play-relay";

const mem = () => { const m = new Map(); return { m, get: async (k) => (m.has(k) ? structuredClone(m.get(k)) : null), mutate: async (k, fn) => { const out = fn(m.has(k) ? structuredClone(m.get(k)) : null); if (out != null) m.set(k, structuredClone(out)); return out; } }; };
const ENV = { PROMIS_PLAY_SECRET: "test-secret-for-play" }, WHO = { id: "acct-1", guest: false, ip: "ip1" };
const SRC = fs.readFileSync("engine/src/99999i-authority.js", "utf8"), mkAuth = (o, store = new Map()) => new Function("window", "localStorage", "fetch", `${SRC}; return pkAuthority;`)({ addEventListener() {}, removeEventListener() {} }, { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)) }, undefined)(o);

describe("every world has a game on the server", () => {
  it("a project id gives the world's game; the numbers are bounded; a name that is neither a game nor a world is nothing", () => {
    expect(worldGameId("prj_5d883bdc10618bc31c")).toBe("w-5d883bdc10618bc31c"); expect(labGameId("prj_5d883bdc10618bc31c")).toBe("w-5d883bdc10618bc31c"); expect([...LAB_CALLS]).toEqual([...PLAY_CALLS]);
    const g = gameFor("w-5d883bdc10618bc31c"); expect(g.currency).toBe("coins"); expect(g.rift.boss.pay[1]).toBeLessThanOrEqual(30); expect(gameFor("patch-zero")).toBe(GAMES["patch-zero"]); expect(gameFor("w-x")).toBeNull(); expect(gameFor("constructor")).toBeNull(); expect(gameFor("toString")).toBeNull(); });
  it("winning pays once, never faster than a game can be won, never more than the ceiling; coins buy a potion", async () => { const db = mem(), G = "w-5d883bdc10618bc31c", t0 = 1_800_000_000_000;
    const s0 = await playCall(G, "state", "GET", null, {}, WHO, { db, env: ENV, now: t0 }); expect(s0.status).toBe(200); expect(s0.body.currencies.coins).toBe(0);
    const st = await playCall(G, "start", "POST", { seed: "g-abc" }, {}, WHO, { db, env: ENV, now: t0 }); expect(st.status).toBe(200); const ticket = st.body.ticket;
    const fast = await playCall(G, "finish", "POST", { ticket, report: { rooms: 1, foes: 3, boss: true } }, {}, WHO, { db, env: ENV, now: t0 + 5000 }); expect(fast.status).toBe(422); expect(fast.body.code).toBe("too-fast");
    const over = await playCall(G, "finish", "POST", { ticket, report: { rooms: 1, foes: 99, boss: true } }, {}, WHO, { db, env: ENV, now: t0 + 30000 }); expect(over.status).toBe(422);
    const fin = await playCall(G, "finish", "POST", { ticket, report: { rooms: 1, foes: 3, boss: true } }, {}, WHO, { db, env: ENV, now: t0 + 30000 }); expect(fin.status).toBe(200); const pay = fin.body.payout.pay; expect(pay).toBeGreaterThanOrEqual(10); expect(pay).toBeLessThanOrEqual(30); expect(fin.body.state.currencies.coins).toBe(pay);
    const again = await playCall(G, "finish", "POST", { ticket, report: { rooms: 1, foes: 3, boss: true } }, {}, WHO, { db, env: ENV, now: t0 + 31000 }); expect(again.body.repeat).toBe(true); expect(again.body.state.currencies.coins).toBe(pay);
    const craft = await playCall(G, "craft", "POST", { recipe: "potion", key: "abcdefgh1234" }, {}, WHO, { db, env: ENV, now: t0 + 40000 }); expect(craft.status).toBe(200); expect(craft.body.state.currencies.coins).toBe(pay - 10); expect(craft.body.state.items.potion).toBe(1);
    const poor = await playCall(G, "craft", "POST", { recipe: "heart", key: "abcdefgh1235" }, {}, WHO, { db, env: ENV, now: t0 + 50000 }); expect(poor.status).toBe(402); });
});

describe("a published world's own /api/play", () => {
  const site = { projectId: "prj_5d883bdc10618bc31c" }, req = (action, init = {}) => new Request(`https://my-world.promis.world/api/play/${action}`, init);
  it("a visitor gets a signed cookie for /api/play only, is the same visitor with it, and a forged one is a stranger", async () => { const db = mem();
    const a = await sitePlay(req("state"), site, "state", { db, env: ENV }); expect(a.status).toBe(200); const set = a.headers.get("set-cookie"); expect(set).toMatch(/^pp_v=[a-f0-9]{24}\.[a-f0-9]{32}; Path=\/api\/play; Max-Age=\d+; HttpOnly; SameSite=Lax; Secure$/); const ja = await a.json(); expect(ja.game).toBe("w-5d883bdc10618bc31c"); expect(ja.guest).toBe(true);
    const cookie = set.split(";")[0], b = await sitePlay(req("state", { headers: { cookie } }), site, "state", { db, env: ENV }); expect(b.headers.get("set-cookie")).toBeNull(); expect((await b.json()).pid).toBe(ja.pid);
    const forged = `pp_v=${cookie.slice(5, 29)}.${"0".repeat(32)}`, c = await sitePlay(req("state", { headers: { cookie: forged } }), site, "state", { db, env: ENV }); expect(c.headers.get("set-cookie")).toBeTruthy(); expect((await c.json()).pid).not.toBe(ja.pid);
    expect(readVisitor(mintVisitor("s1").value, "s1")).toMatch(/^[a-f0-9]{24}$/); expect(readVisitor(mintVisitor("s1").value, "s2")).toBeNull(); expect(readVisitor("x.y", "s1")).toBeNull(); });
  it("without the play secret on a deployment it says so and sets nothing; other methods and names are refused; the page carries the relay", async () => { const db = mem();
    const r = await sitePlay(req("state"), site, "state", { db, env: { VERCEL: "1" } }); expect(r.status).toBe(503); expect(r.headers.get("set-cookie")).toBeNull();
    expect((await sitePlay(req("state", { method: "DELETE" }), site, "state", { db, env: ENV })).status).toBe(405); expect((await sitePlay(req("x"), site, "../x", { db, env: ENV })).status).toBe(404);
    expect(PUBLIC_PLAY_RELAY).toContain("promis-play-call"); expect(PUBLIC_PLAY_RELAY).toContain("/api/play/"); expect(PUBLIC_PLAY_RELAY).not.toMatch(/—/); const route = fs.readFileSync("src/app/api/site/[by]/[key]/[[...path]]/route.ts", "utf8"); expect(route).toContain("${PUBLIC_PLAY_RELAY}${PUBLIC_TALK_RELAY}</body>"); expect(route.indexOf('rel.startsWith("api/play/")')).toBeLessThan(route.indexOf("handleCloud(req, site")); });
});

describe("the Lab relays, and the engine pays through the authority", () => {
  it("only a world's own calls are passed on, to this project's game", async () => { const seen = []; const f = async (url, init) => { seen.push([url, init]); return { ok: true, status: 200, json: async () => ({ fine: 1 }) }; };
    expect(await relayPlay("prj_abc123def", { id: 1, call: "POST island", req: {} }, f)).toBeNull(); expect(await relayPlay("prj_abc123def", { id: 1, call: "GET ../../admin" }, f)).toBeNull(); expect(seen.length).toBe(0);
    const r = await relayPlay("prj_abc123def", { id: 7, call: "POST start", req: { seed: "g-1" } }, f); expect(r).toMatchObject({ type: "promis-play-reply", id: 7, ok: true, data: { fine: 1 } }); expect(seen[0][0]).toBe("/api/play/w-abc123def/start"); expect(seen[0][1].method).toBe("POST"); expect(JSON.parse(seen[0][1].body)).toEqual({ seed: "g-1" });
    const down = await relayPlay("prj_abc123def", { id: 8, call: "GET state" }, async () => { throw new Error("offline"); }); expect(down).toMatchObject({ ok: false, status: 0 }); });
  it("the whole way: the world asks its page, the page calls the server, the win is paid once and the coins are the server's", async () => { const db = mem(); let nowMs = 1_800_000_000_000;
    const server = async (url, init) => { const m = /^\/api\/play\/([a-z0-9-]+)\/([a-z]+)$/.exec(url), r = await playCall(m[1], m[2], init && init.method === "POST" ? "POST" : "GET", init && init.body ? JSON.parse(init.body) : null, {}, WHO, { db, env: ENV, now: nowMs }); return { ok: r.status === 200, status: r.status, json: async () => r.body }; };
    let auth; auth = mkAuth({ world: "w", post: (m) => { void relayPlay("prj_5d883bdc10618bc31c", m, server).then((reply) => auth.hear(reply)); } });
    expect(await auth.begin()).toBe(true); expect(auth.online).toBe(true); expect(auth.coins).toBe(0); nowMs += 3000; const early = await auth.won({ foes: 2 }); expect(early).toMatchObject({ ok: false, online: true, code: "too-fast" }); expect(auth.coins).toBe(0);
    expect(await auth.begin()).toBe(true); nowMs += 40000; const paid = await auth.won({ foes: 2 }); expect(paid.ok).toBe(true); expect(paid.online).toBe(true); expect(paid.pay).toBeGreaterThanOrEqual(10); expect(auth.coins).toBe(paid.pay); const twice = await auth.won({ foes: 2 }); expect(twice.online, "no ticket left: nothing more from the server").toBe(false); });
  it("with no authority in reach the world still pays, on this device, and says so", async () => { const store = new Map(), auth = mkAuth({ world: "valley", timeout: 30, post: () => {} }, store);
    expect(await auth.begin()).toBe(false); expect(auth.online).toBe(false); const r = await auth.won({ foes: 4 }); expect(r).toMatchObject({ ok: true, online: false, pay: 15 }); expect(auth.coins).toBe(15); expect(store.get("promis:coins:valley")).toBe("15");
    const next = mkAuth({ world: "valley", timeout: 30, post: () => {} }, store); expect(next.coins, "kept over a reload").toBe(15); expect((await next.craft("potion")).code).toBe("offline"); });
});
