// @ts-nocheck
/* Loop round 5, front G: the fifth call of the authority. A player's game in a world is kept by the server per player per world, in the same
   document store as Scrap (no new service, no table), so another device takes it up; with no authority in reach the device keeps its own. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { playCall, SAVE_MAX } from "@/lib/play/service";
import { sitePlay, PLAY_CALLS } from "@/lib/play/site";
import { relayPlay, PLAY_CALLS as LAB_CALLS } from "@/components/lab/play-relay";

const mem = () => { const m = new Map(); return { m, get: async (k) => (m.has(k) ? structuredClone(m.get(k)) : null), mutate: async (k, fn) => { const out = fn(m.has(k) ? structuredClone(m.get(k)) : null); if (out != null) m.set(k, structuredClone(out)); return out; } }; };
const ENV = { PROMIS_PLAY_SECRET: "test-secret-for-play" }, ADA = { id: "acct-ada", guest: false, ip: "ip1" }, BO = { id: "acct-bo", guest: false, ip: "ip2" }, G = "w-5d883bdc10618bc31c", G2 = "w-aaaaaaaaaaaaaaaaaaaa", t0 = 1_800_000_000_000;
const SRC = fs.readFileSync("engine/src/99999i-authority.js", "utf8"), mkAuth = (o) => new Function("window", "localStorage", "fetch", `${SRC}; return pkAuthority;`)({ addEventListener() {}, removeEventListener() {} }, { getItem: () => null, setItem() {} }, undefined)(o);

describe("the authority keeps a player's game per world", () => {
  it("what is saved is read back by the same player in the same world only; the last word wins", async () => { const db = mem(), o = { db, env: ENV, now: t0 };
    expect((await playCall(G, "save", "GET", null, {}, ADA, o)).body.save).toBeNull();
    const w = await playCall(G, "save", "POST", { sig: "s1", data: { state: { gems: 3 }, open: ["gate1"] } }, {}, ADA, o); expect(w.status).toBe(200);
    const r = await playCall(G, "save", "GET", null, {}, ADA, o); expect(r.body.save).toEqual({ sig: "s1", data: { state: { gems: 3 }, open: ["gate1"] }, at: t0 });
    expect((await playCall(G, "save", "GET", null, {}, BO, o)).body.save, "another player has none").toBeNull(); expect((await playCall(G2, "save", "GET", null, {}, ADA, o)).body.save, "another world has none").toBeNull();
    await playCall(G, "save", "POST", { sig: "s1", data: { state: { gems: 5 } } }, {}, ADA, { ...o, now: t0 + 1000 }); expect((await playCall(G, "save", "GET", null, {}, ADA, o)).body.save.data.state.gems).toBe(5);
    /* it is not money: the player's coins are untouched by a saved game that claims some */
    await playCall(G, "save", "POST", { sig: "s1", data: { currencies: { coins: 999999 } } }, {}, ADA, { ...o, now: t0 + 2000 }); expect((await playCall(G, "state", "GET", null, {}, ADA, o)).body.currencies.coins).toBe(0); });
  it("a saved game that is too large, not an object or unsigned is refused; saving is rate limited", async () => { const db = mem(), o = { db, env: ENV, now: t0 };
    expect((await playCall(G, "save", "POST", { sig: "s1", data: { big: "x".repeat(SAVE_MAX + 10) } }, {}, ADA, o)).status).toBe(413); expect((await playCall(G, "save", "POST", { sig: "s1", data: [1, 2] }, {}, ADA, o)).status).toBe(400); expect((await playCall(G, "save", "POST", { data: {} }, {}, ADA, o)).status).toBe(400); expect((await playCall(G, "save", "POST", { sig: "a b<script>", data: {} }, {}, ADA, o)).status).toBe(400);
    let last = 200; for (let i = 0; i < 24; i++) last = (await playCall(G, "save", "POST", { sig: "s1", data: { i } }, {}, ADA, o)).status; expect(last).toBe(429); expect((await playCall(G, "save", "POST", { sig: "s1", data: { i: 99 } }, {}, ADA, { ...o, now: t0 + 61_000 })).status).toBe(200); });
  it("the Lab's relay and a published site's own /api/play pass the two calls on; a visitor's game is kept under his cookie", async () => { const db = mem();
    expect([...PLAY_CALLS]).toContain("GET save"); expect([...PLAY_CALLS]).toContain("POST save"); expect([...LAB_CALLS]).toEqual([...PLAY_CALLS]);
    const asked = []; const rp = await relayPlay("prj_5d883bdc10618bc31c", { id: 1, call: "POST save", req: { sig: "s", data: { a: 1 } } }, async (u, init) => { asked.push([u, init.method]); return new Response(JSON.stringify({ ok: true }), { status: 200 }); }); expect(rp.ok).toBe(true); expect(asked[0]).toEqual([`/api/play/${G}/save`, "POST"]);
    const site = { projectId: "prj_5d883bdc10618bc31c" }, req = (init = {}) => new Request("https://my-world.promis.world/api/play/save", init);
    const a = await sitePlay(req({ method: "POST", body: JSON.stringify({ sig: "s", data: { gems: 2 } }), headers: { "content-type": "application/json" } }), site, "save", { db, env: ENV }); expect(a.status).toBe(200); const cookie = a.headers.get("set-cookie").split(";")[0];
    const b = await sitePlay(req({ headers: { cookie } }), site, "save", { db, env: ENV }); expect((await b.json()).save.data).toEqual({ gems: 2 }); const c = await sitePlay(req(), site, "save", { db, env: ENV }); expect((await c.json()).save, "a stranger has none").toBeNull(); });
  it("from inside a world: the game is saved through the authority and read back on another device; offline nothing is sent and the device keeps its own", async () => { const db = mem(), o = { db, env: ENV, now: t0 };
    const post = (who, back) => (m) => { const [method, action] = m.call.split(" "); playCall(G, action, method, m.req, {}, who, o).then((r) => back().hear({ type: "promis-play-reply", id: m.id, ok: r.status === 200, status: r.status, data: r.status === 200 ? r.body : null, failure: r.status === 200 ? null : r.body })); };
    let A, B; A = mkAuth({ world: "w", post: post(ADA, () => A) }); expect(await A.load()).toBe(true); expect(await A.saved()).toBeNull(); expect(await A.save("sig-1", { state: { laps: 2 } })).toBe(true);
    B = mkAuth({ world: "w", post: post(ADA, () => B) }); const sv = await B.saved(); expect(sv.sig).toBe("sig-1"); expect(sv.data).toEqual({ state: { laps: 2 } });
    expect(await A.save("sig-1", { big: "x".repeat(6000) }), "too large is not sent").toBe(false);
    const off = mkAuth({ world: "w", post: () => {}, timeout: 30 }); expect(await off.saved()).toBeNull(); expect(await off.save("sig-1", { a: 1 })).toBe(false);
    const life = fs.readFileSync("engine/src/99999b-world-life.js", "utf8"); expect(life).toMatch(/auth\.save\(ruleSig, JSON\.parse\(js\)\)/); expect(life).toMatch(/from: "server"/); expect(life).toMatch(/localStorage\.setItem\(saveKey, js\)/); });
});
