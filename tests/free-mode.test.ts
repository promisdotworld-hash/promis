// @ts-nocheck
/* 12 Dec 2026: free mode. The model writes a whole game as one HTML file; it is kept, and served sandboxed on its own opaque origin.
   Then it improves it round after round; a broken round is never shown and its fault goes to the next round. */
import { describe, it, expect } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
process.env.CORE_DATA_DIR = mkdtempSync(tmpdir() + "/promis-free-"); delete process.env.BLOB_READ_WRITE_TOKEN; delete process.env.DATABASE_URL;
const game = (n) => `<!doctype html><html><head><script type="importmap">{}</script></head><body><script type="module">import * as THREE from "three";\nconst level = ${n};\nfunction loop() { requestAnimationFrame(loop); }\nloop();</script></body></html>`;
const reply = (text, truncated = false) => ({ text, usage: { inputTokens: 900, outputTokens: 20000 }, truncated });

describe("free mode", () => {
  it("a written game is kept and served under the sandbox policy; a page waits while it is written; a cut-off file fails", async () => {
    const { makeFreeGame } = await import("@/lib/creation/free-game"), { GET } = await import("@/app/api/free/[id]/route");
    const g = await makeFreeGame("fg_abcdef12", "a sky racing game", { rounds: 0, write: async () => reply("```html\n" + game(1) + "\n```") });
    expect(g.state).toBe("done"); expect(g.html).toBe(game(1));
    const r = await GET(new Request("http://x/api/free/fg_abcdef12"), { params: Promise.resolve({ id: "fg_abcdef12" }) });
    expect(await r.text()).toBe(game(1)); expect(r.headers.get("content-security-policy")).toMatch(/^sandbox allow-scripts/);
    const w = await GET(new Request("http://x"), { params: Promise.resolve({ id: "fg_waiting01" }) }); expect(await w.text()).toMatch(/refresh/);
    const bad = await makeFreeGame("fg_badgame01", "x", { rounds: 0, write: async () => reply("<!doctype html><html><body><script>let a = ", true) });
    expect(bad.state).toBe("failed"); expect(bad.error).toMatch(/cut off/);
    const n = await GET(new Request("http://x"), { params: Promise.resolve({ id: "../etc" }) }); expect(n.status).toBe(404);
  });
  it("rounds: each one gets the current file, a good one replaces it, a broken one is not shown and its fault goes to the next; it ends when the rounds are done", async () => {
    const { makeFreeGame, improveRound, scriptFault } = await import("@/lib/creation/free-game"), { GET } = await import("@/app/api/free/[id]/route");
    const kicks = [], kick = async (id) => { kicks.push(id); }, asked = [];
    const write = async (o) => { asked.push(o.user); const k = asked.length; return k === 3 ? reply("<!doctype html><html><body><script type=\"module\">const x = ;</script></body></html>") : reply(`<!-- round notes: better ${k} -->\n` + game(k)); };
    let g = await makeFreeGame("fg_rounds001", "a kart race", { rounds: 3, write, kick, origin: "https://promis.world" }); expect(g.state).toBe("improving"); expect(kicks.length).toBe(1);
    const mid = await GET(new Request("http://x/api/free/fg_rounds001"), { params: Promise.resolve({ id: "fg_rounds001" }) }); expect(await mid.text()).toMatch(/round 1 of 3/);
    g = await improveRound("fg_rounds001", { write, kick }); expect(g.round).toBe(1); expect(g.html).toMatch(/const level = 2/); expect(asked[1]).toMatch(/const level = 1/); expect(g.notes[0]).toBe("better 2");
    g = await improveRound("fg_rounds001", { write, kick }); expect(g.round).toBe(2); expect(g.html).toMatch(/const level = 2/); expect(g.fault).toMatch(/does not parse/);
    g = await improveRound("fg_rounds001", { write, kick }); expect(asked[3]).toMatch(/not shown because the game script does not parse/); expect(g.round).toBe(3); expect(g.state).toBe("done"); expect(g.html).toMatch(/const level = 4/); expect(kicks.length).toBe(3);
    const st = await (await GET(new Request("http://x/api/free/fg_rounds001?status"), { params: Promise.resolve({ id: "fg_rounds001" }) })).json(); expect(st).toMatchObject({ state: "done", round: 3, rounds: 3 });
    expect(scriptFault(game(1))).toBeNull(); expect(scriptFault("<html><body><script>if (</script></body></html>")).toMatch(/does not parse/);
  });
  it("eyes: a round runs the game first and the model gets its pictures and errors", async () => {
    const { makeFreeGame, improveRound } = await import("@/lib/creation/free-game"); let sent = null;
    const write = async (o) => { sent = o; return reply(game(9)); };
    await makeFreeGame("fg_eyes00001", "a kart race", { rounds: 1, write: async () => reply(game(1)), kick: async () => {} });
    const look = async (html) => ({ shots: [{ label: "computer, title screen", mediaType: "image/jpeg", data: "AAAA" }, { label: "phone in landscape, after tapping play", mediaType: "image/jpeg", data: "BBBB" }], errors: ["computer: Cannot read properties of undefined (reading 'position')"], ms: 9000, html });
    const g = await improveRound("fg_eyes00001", { write, kick: async () => {}, look });
    expect(sent.images.map((i) => i.data)).toEqual(["AAAA", "BBBB"]); expect(sent.user).toMatch(/really ran/); expect(sent.user).toMatch(/reading 'position'/); expect(g.seen).toMatchObject({ shots: 2, errors: ["computer: Cannot read properties of undefined (reading 'position')"] }); expect(g.state).toBe("done");
  });
  it("only Promis can start a round", async () => {
    const { POST } = await import("@/app/api/free/[id]/round/route");
    expect((await POST(new Request("http://x", { method: "POST" }), { params: Promise.resolve({ id: "fg_rounds001" }) })).status).toBe(403);
    expect((await POST(new Request("http://x", { method: "POST", headers: { "x-free-round": "guess" } }), { params: Promise.resolve({ id: "fg_rounds001" }) })).status).toBe(403);
  });
});
