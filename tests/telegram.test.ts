// The project's agent in Telegram, driven through its real webhook handler against a stand-in for Telegram's API.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";

process.env.CORE_DATA_DIR = mkdtempSync(tmpdir() + "/promis-tg-"); delete process.env.BLOB_READ_WRITE_TOKEN; delete process.env.DATABASE_URL;
const { telegram, handleTelegram, plainPrice, parseCommand, TG_SECRET } = await import("@/lib/telegram");
const { saveCloud } = await import("@/lib/cloud");
const { vault } = await import("@/lib/vault");
const { store } = await import("@/lib/store");
const { sites } = await import("@/lib/sites");
const { append, balance } = await import("@/lib/ledger");
const { kitConfig } = await import("@/lib/kit");

const OWNER = "u_tgowner000000000000".slice(0, 20), PID = "prj_tg0000000001", OTHER = "prj_tg0000000002";
const TOKEN = "123456789:AAExampleExampleExampleExampleExamp", BOT = { id: 123456789, username: "RibbitBot", first_name: "Ribbit" };
const TK = { address: "0x" + "ab".repeat(20), curve: "0x" + "cd".repeat(20), name: "Ribbit", symbol: "RBT" };
const ai = { enabled: true, name: "Captain Ribbit", persona: "Speaks like a ship captain.", knowledge: "Ribbit has a fixed supply of one billion.", source: "anthropic", access: "anyone", perVisitorPerHour: 4, perDay: 50 };

// Everything the code sends out: Telegram API calls and model calls.
const real = globalThis.fetch; let calls: { url: string; method: string; body: any; key?: string }[] = []; let tokenOk = true, hookOk = true, modelText = "Aye, one billion.";
beforeAll(async () => {
  globalThis.fetch = (async (url: string, init: any) => {
    let body: any = {}; try { body = JSON.parse(init?.body ?? "{}"); } catch {}
    if (url.startsWith("https://api.telegram.org/")) {
      const [, tok, method] = /\/bot([^/]+)\/(\w+)$/.exec(url)!;
      calls.push({ url, method, body });
      if (tok !== TOKEN || !tokenOk) return Response.json({ ok: false, description: "Unauthorized" }, { status: 401 });
      if (method === "getMe") return Response.json({ ok: true, result: { ...BOT, is_bot: true, can_read_all_group_messages: false } });
      if (method === "setWebhook") return hookOk ? Response.json({ ok: true, result: true }) : Response.json({ ok: false, description: "bad webhook: HTTPS url must be provided" }, { status: 400 });
      if (method === "getWebhookInfo") return Response.json({ ok: true, result: { url: "https://promis.test/api/tg/x", pending_update_count: 0 } });
      return Response.json({ ok: true, result: true });
    }
    if (!String(url).startsWith("https://api.anthropic.com/")) { const one = (q: any) => ({ jsonrpc: "2.0", id: q?.id ?? 1, error: { code: -32601, message: "not available in this test" } }); return Response.json(Array.isArray(body) ? body.map(one) : one(body)); } // chain reads
    calls.push({ url, method: "model", body, key: init.headers["x-api-key"] });
    return Response.json({ content: [{ type: "text", text: modelText }], usage: { input_tokens: 900, output_tokens: 40 } });
  }) as never;
  await store.saveAccount({ id: OWNER, createdAt: "", budgetCap: null, ledger: append([], { key: "grant:signup", type: "grant", amount: 1, note: "" }).entries, kind: "email" });
  await sites.put({ slug: "ribbit", projectId: PID, ownerId: OWNER, name: "Ribbit", version: 1, publishedAt: "", files: { "index.html": "<html></html>", "assets/promis.config.js": kitConfig(TK as never, null, null) } });
  await saveCloud(PID, { ai, collections: [] });
  await vault.set(PID, "ANTHROPIC_API_KEY", "sk-test-owner-key-1234");
});
afterAll(() => { globalThis.fetch = real; });

let nextId = 1000;
const update = (text: string, o: { chat?: "private" | "group" | "supergroup"; from?: number; bot?: boolean; replyToBot?: boolean; id?: number } = {}) => ({ update_id: o.id ?? nextId++, message: { message_id: 7, from: { id: o.from ?? 42, is_bot: !!o.bot }, chat: { id: o.chat && o.chat !== "private" ? -100500 : o.from ?? 42, type: o.chat ?? "private" }, text, ...(o.replyToBot ? { reply_to_message: { from: { id: BOT.id, is_bot: true } } } : {}) } });
async function deliver(u: unknown, o: { secret?: string; pid?: string } = {}) {
  calls = [];
  const cfg = await telegram.config(o.pid ?? PID);
  const res = await handleTelegram(o.pid ?? PID, new Request("https://promis.test/api/tg/x", { method: "POST", headers: { "content-type": "application/json", "x-telegram-bot-api-secret-token": o.secret ?? cfg?.hook ?? "" }, body: JSON.stringify(u) }));
  return { status: res.status, sent: calls.filter((c) => c.method === "sendMessage").map((c) => c.body), model: calls.filter((c) => c.method === "model") };
}

describe("helpers", () => {
  it("writes a price out in full and recognises commands meant for this bot", () => {
    expect(plainPrice(0.0000000284)).toBe("0.0000000284"); expect(plainPrice(0.00123456)).toBe("0.001235"); expect(plainPrice(1.5)).toBe("1.5"); expect(plainPrice(0)).toBe("0");
    expect(parseCommand("/price", "RibbitBot")).toEqual({ cmd: "price", rest: "" });
    expect(parseCommand("/ask@ribbitbot what is the supply?", "RibbitBot")).toEqual({ cmd: "ask", rest: "what is the supply?" });
    expect(parseCommand("/price@SomeOtherBot", "RibbitBot")).toBe("other");
    expect(parseCommand("what is the /price", "RibbitBot")).toBeNull();
  });
});

describe("connecting a bot", () => {
  it("refuses something that is not a token, a token Telegram rejects and a webhook Telegram will not take, and leaves nothing behind", async () => {
    expect(await telegram.connect({ id: PID, ownerId: OWNER, slug: "ribbit" }, "hello", "https://promis.test")).toMatchObject({ ok: false });
    expect(await telegram.connect({ id: PID, ownerId: OWNER, slug: "ribbit" }, TOKEN, "http://localhost:3000")).toMatchObject({ ok: false });
    tokenOk = false; expect(await telegram.connect({ id: PID, ownerId: OWNER, slug: "ribbit" }, TOKEN, "https://promis.test")).toMatchObject({ ok: false }); tokenOk = true;
    hookOk = false; const r = await telegram.connect({ id: PID, ownerId: OWNER, slug: "ribbit" }, TOKEN, "https://promis.test"); hookOk = true;
    expect(r.ok).toBe(false);
    expect(await telegram.config(PID)).toBeNull(); expect(await vault.reveal(PID, TG_SECRET)).toBeNull(); expect(await telegram.status(PID)).toEqual({ connected: false });
  });
  it("stores the token encrypted, points the webhook here with a secret and keeps one bot to one project", async () => {
    calls = [];
    const r = await telegram.connect({ id: PID, ownerId: OWNER, slug: "ribbit" }, ` ${TOKEN} `, "https://promis.test");
    expect(r).toMatchObject({ ok: true, config: { username: "RibbitBot", botId: BOT.id } });
    const hook = calls.find((c) => c.method === "setWebhook")!.body, cfg = (await telegram.config(PID))!;
    expect(hook).toMatchObject({ url: `https://promis.test/api/tg/${PID}`, secret_token: cfg.hook, allowed_updates: ["message"] });
    expect(cfg.hook).toMatch(/^[a-f0-9]{48}$/); expect(hook.url).not.toContain(TOKEN);
    expect(JSON.stringify(await store.getDoc(`vault/${PID}.json`))).not.toContain("AAExample"); expect(JSON.stringify(cfg)).not.toContain("AAExample");
    expect(await vault.reveal(PID, TG_SECRET)).toBe(TOKEN);
    expect(await telegram.connect({ id: OTHER, ownerId: OWNER, slug: "other" }, TOKEN, "https://promis.test")).toMatchObject({ ok: false, error: expect.stringContaining("another project") });
    expect(await vault.reveal(OTHER, TG_SECRET)).toBeNull();
    const st = await telegram.status(PID);
    expect(st).toMatchObject({ connected: true, username: "RibbitBot", link: "https://t.me/RibbitBot", delivering: true, lastError: null }); expect(JSON.stringify(st)).not.toContain("AAExample");
  });
});

describe("incoming messages", () => {
  it("only accepts deliveries that carry the secret", async () => {
    expect((await deliver(update("/ca"), { secret: "wrong" })).status).toBe(401);
    expect((await deliver(update("/ca"), { secret: "" })).status).toBe(401);
    expect((await deliver(update("/ca"), { pid: "prj_tg_nothing01" })).status).toBe(404);
  });
  it("answers commands from the project's own data without calling a model", async () => {
    const ca = await deliver(update("/ca"));
    expect(ca.status).toBe(200); expect(ca.sent[0].text).toContain(TK.address); expect(ca.sent[0].text).toContain("RBT"); expect(ca.model).toHaveLength(0);
    expect((await deliver(update("/site"))).sent[0].text).toContain("ribbit.");
    const help = (await deliver(update("/start"))).sent[0].text;
    expect(help).toContain("Captain Ribbit"); expect(help).toContain("/price");
  });
  it("answers a private question with the agent, inside the fixed rules, and remembers the conversation", async () => {
    const r = await deliver(update("what is the supply?"));
    expect(r.sent).toHaveLength(1); expect(r.sent[0]).toMatchObject({ chat_id: 42, text: "Aye, one billion." }); expect(r.sent[0].parse_mode).toBeUndefined();
    const m = r.model[0]; expect(m.key).toBe("sk-test-owner-key-1234");
    const system = m.body.system.map((b: any) => b.text).join("\n");
    expect(system).toContain("Never give financial advice"); expect(system).toContain("fixed supply of one billion"); expect(system).toContain("Telegram chat"); expect(system).toContain(TK.address);
    expect(m.body.messages).toEqual([{ role: "user", content: "what is the supply?" }]);
    const again = await deliver(update("and who made it?"));
    expect(again.model[0].body.messages).toEqual([{ role: "user", content: "what is the supply?" }, { role: "assistant", content: "Aye, one billion." }, { role: "user", content: "and who made it?" }]);
    // Another person starts from nothing.
    expect((await deliver(update("hello", { from: 77 }))).model[0].body.messages).toHaveLength(1);
  });
  it("stays quiet in a group unless it is spoken to, and ignores other bots and commands for other bots", async () => {
    expect((await deliver(update("gm everyone", { chat: "supergroup", from: 50 }))).sent).toHaveLength(0);
    expect((await deliver(update("/price@SomeOtherBot", { chat: "supergroup", from: 50 }))).sent).toHaveLength(0);
    expect((await deliver(update("/ca", { bot: true }))).sent).toHaveLength(0);
    expect((await deliver(update("/unknowncommand", { chat: "group", from: 50 }))).sent).toHaveLength(0);
    const asked = await deliver(update("/ask@RibbitBot what is the supply?", { chat: "supergroup", from: 50 }));
    expect(asked.model[0].body.messages.at(-1).content).toBe("what is the supply?"); expect(asked.sent[0]).toMatchObject({ chat_id: -100500, reply_parameters: { message_id: 7 } });
    expect((await deliver(update("and the ticker?", { chat: "supergroup", from: 51, replyToBot: true }))).sent).toHaveLength(1);
    const mention = await deliver(update("hey @ribbitbot what is this", { chat: "group", from: 52 }));
    expect(mention.model[0].body.messages.at(-1).content).toBe("hey what is this");
  });
  it("handles a repeated delivery once", async () => {
    const u = update("/ca", { id: 555 });
    expect((await deliver(u)).sent).toHaveLength(1); const second = await deliver(u);
    expect(second.status).toBe(200); expect(second.sent).toHaveLength(0);
  });
  it("applies the agent's per person limit, and says so in private", async () => {
    const who = { from: 90 }; modelText = "Aye.";
    for (let i = 0; i < 4; i++) expect((await deliver(update(`q${i}`, who))).model).toHaveLength(1);
    const over = await deliver(update("one more", who));
    expect(over.model).toHaveLength(0); expect(over.sent[0].text).toContain("a lot of messages");
  });
  it("sends people to the site when the agent is for holders, keeps commands working, and chat needs the agent switched on", async () => {
    await saveCloud(PID, { ai: { ...ai, access: "holders" }, collections: [] });
    const gated = await deliver(update("can I ask something?", { from: 60 }));
    expect(gated.model).toHaveLength(0); expect(gated.sent[0].text).toContain("token holders"); expect(gated.sent[0].text).toContain("ribbit.");
    expect((await deliver(update("/ca", { from: 60 }))).sent[0].text).toContain(TK.address);
    await saveCloud(PID, { ai: { ...ai, enabled: false }, collections: [] });
    const off = await deliver(update("hello?", { from: 61 }));
    expect(off.model).toHaveLength(0); expect(off.sent[0].text).toContain("not switched on");
    expect((await deliver(update("/start", { from: 61 }))).sent[0].text).not.toContain("Ask me anything");
  });
  it("charges the owner's credits on Promis AI and stops when they run out", async () => {
    process.env.ANTHROPIC_API_KEY = "sk-platform-key";
    await saveCloud(PID, { ai: { ...ai, source: "promis", perVisitorPerHour: 100 }, collections: [] });
    const meter = (count: number) => store.mutateDoc<{ count: number; day: string; today: number }>(`cloud/${PID}/ai-meter.json`, (m) => ({ ...m!, count }));
    await meter(25); // the next message starts a new paid block
    const first = await deliver(update("hi", { from: 70 }));
    expect(first.model[0].key).toBe("sk-platform-key"); expect(balance((await store.getAccount(OWNER))!.ledger)).toBe(0);
    await meter(50); // that block is used up
    const broke = await deliver(update("hi again", { from: 70 }));
    expect(broke.model).toHaveLength(0); expect(broke.sent[0].text).toContain("out of credits");
    delete process.env.ANTHROPIC_API_KEY;
  });
  it("follows the site when it is renamed, and says so when it is not published", async () => {
    const old = (await sites.get("ribbit", true))!;
    await sites.remove("ribbit"); await sites.put({ ...old, slug: "ribbit-two" });
    await store.saveProject({ id: PID, ownerId: OWNER, name: "Ribbit", prompt: "", createdAt: "", updatedAt: "", dna: null, messages: [], versions: [], current: 0, activity: [], site: { slug: "ribbit-two", version: 1, publishedAt: "" } });
    await new Promise((r) => setTimeout(r, 0));
    const moved = await deliver(update("/site", { from: 80 }));
    expect(moved.sent[0].text).toContain("ribbit-two."); expect((await telegram.config(PID))!.slug).toBe("ribbit-two");
    await sites.remove("ribbit-two"); await store.updateProject(PID, OWNER, (p) => { p.site = null; });
    expect((await deliver(update("/ca", { from: 80 }))).sent[0].text).toContain("not published");
  });
});

describe("disconnecting", () => {
  it("tells Telegram to stop, forgets the token and frees the bot for another project", async () => {
    calls = []; await telegram.disconnect(PID);
    expect(calls.some((c) => c.method === "deleteWebhook")).toBe(true);
    expect(await vault.reveal(PID, TG_SECRET)).toBeNull(); expect(await telegram.config(PID)).toBeNull();
    expect((await deliver(update("/ca"))).status).toBe(404);
    expect(await telegram.connect({ id: OTHER, ownerId: OWNER, slug: "other" }, TOKEN, "https://promis.test")).toMatchObject({ ok: true });
  });
});
