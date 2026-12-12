import crypto from "node:crypto";
import { store } from "./store";
import { vault } from "./vault";
import { sites, siteUrl, type PublishedSite } from "./sites";
import { getCloud, agentReply, siteToken, take, hash } from "./cloud";
import { tokenIndex, chartView, holdersView } from "./indexer";
import { quotes, quoteOf, usdText } from "./prices";

/**
 * The project's agent in Telegram. The creator makes a bot with @BotFather and pastes its token here: Promis stores the token
 * in the vault, points the bot's webhook at this app and answers with the same agent, limits, payment and safety rules as the site's chat.
 * Commands (/price, /holders, /ca, /site) are read from chain and cost nothing.
 */
export const TG_SECRET = "TELEGRAM_BOT_TOKEN";
export interface TgConfig { projectId: string; ownerId: string; slug: string; botId: number; username: string; botName: string; hook: string; connectedAt: string }
const TOKEN = /^\d{5,14}:[A-Za-z0-9_-]{30,60}$/;
const PID = /^[a-z0-9_]{6,48}$/;
const api = () => (process.env.PROMIS_TELEGRAM_API || "https://api.telegram.org").replace(/\/+$/, "");
const cfgKey = (pid: string) => { if (!PID.test(pid)) throw new Error("invalid id"); return `cloud/${pid}/telegram.json`; };
const claimKey = (botId: number) => `telegram/bots/${Math.trunc(botId)}.json`;

type TgResult<T> = { ok: true; result: T } | { ok: false; status: number; error: string };
async function tg<T>(token: string, method: string, body?: unknown): Promise<TgResult<T>> {
  try {
    const res = await fetch(`${api()}/bot${token}/${method}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body ?? {}), signal: AbortSignal.timeout(10000), cache: "no-store" });
    const j = (await res.json().catch(() => null)) as { ok?: boolean; result?: T; description?: string } | null;
    return j?.ok ? { ok: true, result: j.result as T } : { ok: false, status: res.status, error: j?.description || `Telegram error ${res.status}` };
  } catch { return { ok: false, status: 0, error: "Telegram could not be reached." }; }
}
const COMMANDS = [{ command: "price", description: "Price, change and volume" }, { command: "holders", description: "Holder count and top holders" }, { command: "ca", description: "Token contract address" }, { command: "site", description: "Project website" }, { command: "market", description: "Onchain prices of tokenized stocks" }, { command: "stock", description: "One token, for example /stock NVDA" }, { command: "ask", description: "Ask the project's assistant" }, { command: "help", description: "What this bot can do" }];

export const telegram = {
  config: (pid: string) => store.getDoc<TgConfig>(cfgKey(pid)),
  /** Connects a bot. `origin` is this app's public https address: Telegram delivers messages there. */
  async connect(project: { id: string; ownerId: string; slug: string }, rawToken: string, origin: string): Promise<{ ok: true; config: TgConfig } | { ok: false; error: string }> {
    const token = rawToken.trim();
    if (!TOKEN.test(token)) return { ok: false, error: "That is not a bot token. Copy the whole token @BotFather gave you, like 123456:ABC..." };
    if (!origin.startsWith("https://") && !process.env.PROMIS_TELEGRAM_API) return { ok: false, error: "Telegram delivers messages to a public https address. Connect the bot from the deployed app." };
    const me = await tg<{ id: number; username?: string; first_name?: string; is_bot?: boolean }>(token, "getMe");
    if (!me.ok) return { ok: false, error: me.status === 401 || me.status === 404 ? "Telegram rejected that token. Check it, or create a new one with /token in @BotFather." : me.error };
    if (!me.result.username) return { ok: false, error: "That bot has no username." };
    // One bot serves one project: a second webhook would silently take the bot away from the first.
    let taken = false;
    await store.mutateDoc<{ projectId: string }>(claimKey(me.result.id), (cur) => { if (cur && cur.projectId !== project.id) { taken = true; return null; } return { projectId: project.id }; });
    if (taken) return { ok: false, error: "This bot is already connected to another project. Disconnect it there first, or create a new bot." };
    const saved = await vault.set(project.id, TG_SECRET, token);
    if (!saved.ok) { await store.delDoc(claimKey(me.result.id)); return { ok: false, error: saved.error }; }
    const config: TgConfig = { projectId: project.id, ownerId: project.ownerId, slug: project.slug, botId: me.result.id, username: me.result.username, botName: (me.result.first_name ?? "").slice(0, 64), hook: crypto.randomBytes(24).toString("hex"), connectedAt: new Date().toISOString() };
    await store.putDoc(cfgKey(project.id), config);
    const hook = await tg<boolean>(token, "setWebhook", { url: `${origin}/api/tg/${project.id}`, secret_token: config.hook, allowed_updates: ["message"], drop_pending_updates: true, max_connections: 20 });
    if (!hook.ok) { await this.forget(project.id, me.result.id); return { ok: false, error: `Telegram did not accept the connection: ${hook.error}` }; }
    await tg(token, "setMyCommands", { commands: COMMANDS });
    return { ok: true, config };
  },
  async forget(pid: string, botId?: number) { await vault.remove(pid, TG_SECRET); await store.delDoc(cfgKey(pid)); if (botId) await store.delDoc(claimKey(botId)); },
  async disconnect(pid: string) {
    const cfg = await this.config(pid), token = await vault.reveal(pid, TG_SECRET);
    if (token) await tg(token, "deleteWebhook", { drop_pending_updates: true });
    await this.forget(pid, cfg?.botId);
  },
  /** What the Lab shows. Asks Telegram for the delivery state, so a broken connection is visible. */
  async status(pid: string) {
    const cfg = await this.config(pid);
    if (!cfg) return { connected: false as const };
    const token = await vault.reveal(pid, TG_SECRET);
    if (!token) { await this.forget(pid, cfg.botId); return { connected: false as const }; } // the token was removed from Secrets
    const [info, me] = await Promise.all([tg<{ url?: string; pending_update_count?: number; last_error_date?: number; last_error_message?: string }>(token, "getWebhookInfo"), tg<{ can_read_all_group_messages?: boolean }>(token, "getMe")]);
    const recent = info.ok && info.result.last_error_date && Date.now() / 1000 - info.result.last_error_date < 3600;
    return { connected: true as const, username: cfg.username, botName: cfg.botName, link: `https://t.me/${cfg.username}`, connectedAt: cfg.connectedAt,
      reachable: info.ok, delivering: info.ok ? !!info.result.url : null, pending: info.ok ? info.result.pending_update_count ?? 0 : null,
      lastError: recent ? String(info.result.last_error_message ?? "").slice(0, 200) : null, readsAllGroupMessages: me.ok ? !!me.result.can_read_all_group_messages : null };
  },
};

// ---------- incoming messages ----------
interface TgUser { id: number; is_bot?: boolean; username?: string }
interface TgMessage { message_id: number; from?: TgUser; chat: { id: number; type: string }; text?: string; reply_to_message?: { from?: TgUser }; message_thread_id?: number; is_topic_message?: boolean }
const done = () => new Response(JSON.stringify({ ok: true }), { headers: { "content-type": "application/json", "cache-control": "no-store" } });
const eq = (a: string, b: string) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
const short = (a: string) => `${a.slice(0, 6)}...${a.slice(-4)}`;
/** A price in ETH written out in full, never in scientific notation. */
export function plainPrice(p: number): string {
  if (!(p > 0)) return "0";
  const digits = Math.min(20, Math.max(2, 3 - Math.floor(Math.log10(p))));
  return p.toFixed(digits).replace(/0+$/, "").replace(/\.$/, "");
}
/** Which command, if any, a message is. A command addressed to another bot is not ours. */
export function parseCommand(text: string, username: string): { cmd: string; rest: string } | null | "other" {
  const m = /^\/([a-zA-Z0-9_]{1,32})(?:@([A-Za-z0-9_]{3,40}))?(?:\s+([\s\S]*))?$/.exec(text.trim());
  if (!m) return null;
  if (m[2] && m[2].toLowerCase() !== username.toLowerCase()) return "other";
  return { cmd: m[1].toLowerCase(), rest: (m[3] ?? "").trim() };
}
async function resolveSite(cfg: TgConfig): Promise<PublishedSite | null> {
  const hit = await sites.get(cfg.slug);
  if (hit && hit.projectId === cfg.projectId) return hit;
  // The site was renamed or republished under another name since the bot was connected.
  const project = await store.getProject(cfg.projectId, cfg.ownerId).catch(() => null);
  const slug = project?.site?.slug;
  if (!slug) return null;
  const site = await sites.get(slug, true);
  if (!site || site.projectId !== cfg.projectId) return null;
  await store.mutateDoc<TgConfig>(cfgKey(cfg.projectId), (cur) => (cur ? { ...cur, slug } : null));
  return site;
}
type History = { at: number; msgs: { role: "user" | "assistant"; content: string }[] };

/** The webhook of one project's bot. Always answers Telegram with 200 once the caller is known to be Telegram, so nothing is delivered twice. */
export async function handleTelegram(projectId: string, req: Request): Promise<Response> {
  if (!PID.test(projectId)) return new Response("Not found", { status: 404 });
  const cfg = await telegram.config(projectId);
  if (!cfg) return new Response("Not found", { status: 404 });
  if (!eq(req.headers.get("x-telegram-bot-api-secret-token") ?? "", cfg.hook)) return new Response("Unauthorized", { status: 401 });
  const raw = await req.text().catch(() => "");
  if (!raw || raw.length > 100_000) return done();
  let update: { update_id?: number; message?: TgMessage };
  try { update = JSON.parse(raw); } catch { return done(); }
  const msg = update.message, from = msg?.from;
  if (!msg || !from || from.is_bot || typeof msg.text !== "string" || typeof update.update_id !== "number") return done();
  const kind = msg.chat?.type;
  if (kind !== "private" && kind !== "group" && kind !== "supergroup") return done();
  try {
    // Telegram repeats an update it thinks was not received. Each one is handled once.
    let fresh = false; const id = update.update_id;
    await store.mutateDoc<{ ids: number[] }>(`cloud/${projectId}/tg/seen.json`, (cur) => { const ids = cur?.ids ?? []; if (ids.includes(id)) return null; fresh = true; return { ids: [...ids, id].slice(-300) }; });
    if (!fresh) return done();
    await answer(cfg, msg, from, kind === "private");
  } catch {}
  return done();
}

async function answer(cfg: TgConfig, msg: TgMessage, from: TgUser, isPrivate: boolean) {
  const pid = cfg.projectId, text = msg.text!.slice(0, 2000).trim();
  const command = parseCommand(text, cfg.username);
  if (command === "other") return;
  const mention = new RegExp(`@${cfg.username}\\b`, "i");
  const addressed = isPrivate || !!command || mention.test(text) || msg.reply_to_message?.from?.id === cfg.botId;
  if (!addressed) return;
  const token = await vault.reveal(pid, TG_SECRET);
  if (!token) return;
  const user = `tg:${from.id}`, chat = hash(`chat:${msg.chat.id}`);
  // Everything the bot does is limited per person and per chat, commands included.
  if (!(await take(`cloud/${pid}/rate/tgu-${hash(user)}.json`, 40, 3600_000)) || !(await take(`cloud/${pid}/rate/tgc-${chat}.json`, 240, 3600_000))) return;
  const say = (t: string) => tg(token, "sendMessage", { chat_id: msg.chat.id, text: t.slice(0, 4000), link_preview_options: { is_disabled: true }, ...(isPrivate ? {} : { reply_parameters: { message_id: msg.message_id, allow_sending_without_reply: true } }), ...(msg.is_topic_message && msg.message_thread_id ? { message_thread_id: msg.message_thread_id } : {}) });
  /** Problems are said once in a while, not under every message in a busy group. */
  const sayRarely = async (t: string) => { if (isPrivate || (await take(`cloud/${pid}/rate/tge-${chat}.json`, 1, 600_000))) await say(t); };

  const site = await resolveSite(cfg);
  if (!site) return sayRarely("This project's site is not published right now.");
  const cloud = await getCloud(pid), tk = siteToken(site), url = siteUrl(site.slug) ?? "", host = url.replace(/^https?:\/\//, "");
  const name = cloud.ai.name || site.name;
  const chatOpen = cloud.ai.enabled && cloud.ai.access === "anyone";
  const help = () => say([`${name}, for ${site.name}.`, "", chatOpen ? (isPrivate ? "Ask me anything about the project." : "Reply to one of my messages, or use /ask followed by your question.") : null, "/price  price, change and volume", "/holders  holder count and top holders", "/ca  token contract address", "/site  project website", "/market  onchain prices of tokenized stocks", "/stock NVDA  one of them"].filter((l) => l !== null).join("\n"));

  if (command) {
    const c = command.cmd;
    if (c === "start" || c === "help") return help();
    if (c === "site" || c === "website") return say(url || "The site address is not available.");
    if (c === "ca" || c === "contract") return say(tk ? `${tk.symbol} on Robinhood Chain\n${tk.address}` : "The token has not launched yet.");
    if (c === "price" || c === "holders") {
      if (!tk?.curve) return say("The token has not launched yet.");
      let ix; try { ix = await tokenIndex(tk.address, tk.curve, { budgetMs: 6000 }); } catch { return say("Token data is not available right now. Try again in a minute."); }
      const stamp = `Read from chain, ${new Date(ix.cursorTime * 1000).toISOString().slice(0, 16).replace("T", " ")} UTC`;
      if (c === "price") {
        const ch = chartView(ix);
        if (ch.price == null) return say(`${tk.symbol} has not traded yet.`);
        return say([`${tk.symbol}`, `Price: ${plainPrice(ch.price)} ETH`, ch.change != null ? `${ch.changeSince === "24h" ? "24h" : "Since launch"}: ${ch.change > 0 ? "+" : ""}${ch.change}%` : null, `Volume 24h: ${ch.volume24h.toFixed(4)} ETH in ${ch.trades24h} trades`, `Holders: ${holdersView(ix, 1).count}`, "", stamp].filter((l) => l !== null).join("\n"));
      }
      const h = holdersView(ix, 6);
      return say([`${tk.symbol} holders: ${h.count}${h.capped ? "+" : ""}`, "", ...h.top.map((t) => `${t.rank}. ${t.label ?? short(t.wallet)}  ${t.share}%`), "", stamp].join("\n"));
    }
    if (c === "stock" || c === "market") { // onchain prices of the verified tokens: tokenized stocks, ETFs, cbBTC, PONS, ETH
      let q; try { q = await quotes(); } catch { return say("Prices are not available right now. Try again in a minute."); }
      const stamp = `Onchain pool prices on Robinhood Chain, ${new Date(q.at).toISOString().slice(11, 16)} UTC. They can differ from the exchange price.`;
      const line = (t: (typeof q.tokens)[number]) => `${t.symbol}  ${usdText(t.usd)}${t.change != null ? `  ${t.change > 0 ? "+" : ""}${t.change}%` : ""}`;
      if (c === "market" || !command.rest) return say([...q.tokens.filter((t) => t.kind !== "stable").sort((a, b) => b.liquidityUsd - a.liquidityUsd).slice(0, 20).map(line), "", stamp, "One token: /stock NVDA"].join("\n"));
      const t = quoteOf(q, command.rest.split(/\s+/)[0].replace(/^\$/, "").slice(0, 12));
      if (!t) return say(`I have no price for that. Try one of: ${q.tokens.filter((x) => x.kind !== "stable").map((x) => x.symbol).join(", ")}`);
      return say([`${t.symbol} (${t.name})`, `Price: ${usdText(t.usd)}`, t.change != null ? `Last ${t.changeHours}h: ${t.change > 0 ? "+" : ""}${t.change}%` : null, `Pool liquidity: ${usdText(t.liquidityUsd)}`, "", stamp].filter((l) => l !== null).join("\n"));
    }
    if (c !== "ask") return isPrivate ? help() : undefined; // a command this bot does not have
  }

  // A question for the agent.
  const question = (command ? command.rest : text.replace(mention, " ")).replace(/\s+/g, " ").trim();
  if (!question) return help();
  if (!cloud.ai.enabled) return sayRarely("Chat is not switched on for this project. Try /price, /holders, /ca or /site.");
  if (cloud.ai.access !== "anyone") return sayRarely(`${name} answers ${cloud.ai.access === "holders" ? "token holders" : "signed in wallets"} on the site${url ? `: ${url}` : "."}`);
  void tg(token, "sendChatAction", { chat_id: msg.chat.id, action: "typing", ...(msg.is_topic_message && msg.message_thread_id ? { message_thread_id: msg.message_thread_id } : {}) });
  // A short memory per person per chat, so a follow up question makes sense. It is dropped after half an hour of silence.
  const hKey = `cloud/${pid}/tg/h-${hash(`${msg.chat.id}:${from.id}`)}.json`;
  const prev = await store.getDoc<History>(hKey), past = prev && Date.now() - prev.at < 1800_000 ? prev.msgs : [];
  const messages = [...past, { role: "user" as const, content: question }];
  const r = await agentReply({ site, cloud, host, token: tk, wallet: null, who: user, messages, channel: "telegram" });
  if (!r.ok) return r.code === "rate" && !isPrivate ? undefined : sayRarely(r.error);
  await say(r.text);
  await store.putDoc(hKey, { at: Date.now(), msgs: [...messages, { role: "assistant" as const, content: r.text }].slice(-8) } satisfies History);
}
