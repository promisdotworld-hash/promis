// @ts-nocheck: the session's own code is read from the engine source and run here without a page
/* The session on its own: who hosts, how a far player's place is played back, the room names, the shared map, and who may enter a room. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { worldRoom, isWorldRoom, roomStep } from "@/lib/rooms";

const src = fs.readFileSync("engine/src/99999f-session.js", "utf8");
const S = new Function("performance", "crypto", "console", `${src}\nreturn { PKS, pksElect, pksRoom, pksBuffer, pkSessionCore };`)({ now: () => 0 }, globalThis.crypto, console);
const hub = () => { const nodes = new Map(), q = []; return { transport() { let me = null; return { start(m, cb) { me = m; cb.onRoom(m.room); for (const [id, n] of [...nodes]) { n.onPeer(m.id); cb.onPeer(id); } nodes.set(m.id, cb); }, send(to, msg) { const s = JSON.stringify(msg), from = me.id; q.push(() => { const n = nodes.get(to); if (n && nodes.has(from)) n.onMessage(from, JSON.parse(s)); }); }, stop() { nodes.delete(me.id); for (const n of nodes.values()) n.onLeave(me.id); } }; }, flush() { for (let i = 0; i < 20 && q.length; i++) for (const f of q.splice(0)) f(); } }; };

describe("the session on its own", () => {
  it("the host is the lowest id present", () => { expect(S.pksElect(["c1", "a9", "b0"])).toBe("a9"); expect(S.pksElect(["zz"])).toBe("zz"); expect(S.pksElect([])).toBe(""); expect(S.pksElect(["b", "", "a"])).toBe("a"); });
  it("a far player is played back a moment late, between what arrived: no jumps, the short way round a turn, held when nothing new comes, and no glide across a respawn", () => {
    const b = S.pksBuffer(0.1); expect(b.at(1)).toBeNull(); b.push(1.0, { x: 0, y: 0, z: 0, yaw: 3.1 }); b.push(1.1, { x: 1, y: 0, z: 0, yaw: -3.1 }); b.push(1.2, { x: 2, y: 0, z: 0, yaw: -3.0 });
    expect(b.at(1.05).x).toBe(0); const mid = b.at(1.15); expect(mid.x).toBeCloseTo(0.5, 5); expect(Math.abs(mid.yaw)).toBeGreaterThan(3.1); /* through pi, not back through zero */
    expect(b.at(1.25).x).toBeCloseTo(1.5, 5); expect(b.at(9).x).toBe(2); b.push(1.3, { x: 80, y: 0, z: 0, yaw: 0 }); expect(b.at(1.35).x).toBe(80);
    for (let i = 0; i < 200; i++) b.push(2 + i * 0.08, { x: i, y: 0, z: 0, yaw: 0 }); expect(b.n).toBeLessThan(30); /* it keeps a second or so, not everything */
  });
  it("the engine and the server name a world's room alike, and only such names pass", () => {
    for (const p of [1, 2, 3, 12, 99]) expect(S.pksRoom(p)).toBe(worldRoom(p)); expect(worldRoom(1)).toBe("world"); expect(worldRoom(3)).toBe("place3"); expect(worldRoom(0)).toBe("world"); expect(worldRoom(1e9)).toBe("place99");
    for (const ok of ["world", "world-2", "place2", "place14-3"]) expect(isWorldRoom(ok), ok).toBe(true); for (const no of ["emberreach", "world2", "place1", "place", "world-", "../x", "WORLD", 7, null, "place100"]) expect(isWorldRoom(no), String(no)).toBe(false);
  });
  it("three players: names, one host, the shared map (the host writes, a guest asks, a newcomer is told, the newer write stays), hand-over when the host leaves", () => {
    const H = hub(), mk = (id, name) => S.pkSessionCore({ transport: H.transport(), id, name }), b = mk("bbbbbbbbbbbb", "Bo"), c = mk("cccccccccccc", "Cy"); b.join("world"); c.join("world"); H.flush();
    expect(b.host).toBe(true); expect(c.host).toBe(false); expect(c.peers()[0].name).toBe("Bo"); b.shared("gate", 1); H.flush(); expect(c.shared("gate")).toBe(1);
    c.shared("gate", 2); expect(c.shared("gate")).toBe(1); H.flush(); expect(b.shared("gate")).toBe(2); expect(c.shared("gate")).toBe(2); /* asked of the host, then everyone's */
    const seen = []; const a = mk("aaaaaaaaaaaa", "Ada"); a.onChange((k, v) => seen.push([k, v])); const hosts = []; b.onHost((h) => hosts.push(h)); a.join("world"); H.flush();
    expect(a.host).toBe(true); expect(b.host).toBe(false); expect(hosts).toEqual([false]); expect(a.shared("gate"), "the newcomer who now hosts was told by the one who hosted").toBe(2); expect(seen).toContainEqual(["gate", 2]);
    a.shared("gate", 3); a.shared("core", "lit"); H.flush(); expect(b.sharedAll()).toEqual({ gate: 3, core: "lit" }); expect(c.sharedAll()).toEqual({ gate: 3, core: "lit" });
    const got = []; c.on("g:wave", (d, p) => got.push([d.n, p.name])); a.all("g:wave", { n: 7 }); H.flush(); expect(got).toEqual([[7, "Ada"]]);
    a.leave(); H.flush(); expect(b.host).toBe(true); expect(c.hostId).toBe("bbbbbbbbbbbb"); expect(b.peers().length).toBe(1); b.shared("gate", 4); H.flush(); expect(c.shared("gate")).toBe(4);
    /* a message that claims to be the host's write, from one who is not the host, is not taken */
    c.transport.send("bbbbbbbbbbbb", { t: "s", k: "gate", v: 99, n: 999 }); H.flush(); expect(b.shared("gate")).toBe(4);
  });
  it("the room server: an engine world's room in the Lab is its owner's only and only while the world asks for multiplayer; rooms stay small", () => {
    const r = fs.readFileSync("src/app/api/room/route.ts", "utf8"); expect(r).toMatch(/store\.getProject\(body\.project, await getSession\(\)\)/); expect(r).toMatch(/isWorldRoom\(body\.room\)/); expect(r).toMatch(/rules\?\.multiplayer\) return NextResponse\.json\(\{ error: "Multiplayer is not on in this world" \}, \{ status: 403 \}\)/); expect(r).toMatch(/roomCall\(`lab-\$\{project\.id\}`/); expect(r).toMatch(/text\.length > 60000/);
    const c = fs.readFileSync("src/components/lab/Creator.tsx", "utf8"); expect(c).toMatch(/d\.type !== "promis-room"/); expect(c).toMatch(/project: projectId/); expect(c).toMatch(/promis-room-reply/);
    let doc = null; const me = (i) => ({ id: i.toString(16).padStart(12, "0"), name: "p" + i }); for (let i = 1; i <= 3; i++) doc = roomStep(doc, me(i), [], 1000 + i).doc; expect(Object.keys(doc.peers).length).toBe(3);
    const out = roomStep(doc, me(1), [{ to: me(2).id, d: "offer" }], 2000); expect(roomStep(out.doc, me(2), [], 2001).msgs).toEqual([{ from: me(1).id, d: "offer" }]); expect(Object.keys(roomStep(out.doc, me(9), [], 99999).doc.peers)).toEqual([me(9).id]); /* the silent are gone after half a minute */
  });
  it("the world joins by its own rules, off by default, and a published game and the Lab reach the room server each their own way", () => {
    expect(src).toMatch(/bp\.life && bp\.life\.rules && bp\.life\.rules\.multiplayer/); expect(src).toMatch(/location\.origin === "null"/); expect(src).toMatch(/parent\.postMessage\(\{ type: "promis-room", id, body \}/); expect(src).toMatch(/fetch\(url, \{ method: "POST"/);
    const w = fs.readFileSync("engine/src/99999-blueprint-world.js", "utf8"); expect(w).toMatch(/api\.session = pkSession\(kit, \{ api, bp, stage, scene, ctl, opts: o\.session \|\| \{\} \}\)/);
    expect(src.includes(String.fromCharCode(8212))).toBe(false);
  });
});
