"use client";
import { WEB3 } from "@/lib/web3";
import { Loading } from "@/components/Blocks";
import { useCallback, useEffect, useState } from "react";
import { openAuth, openBuy } from "@/lib/account";
import type { CloudConfig, Collection } from "@/lib/cloud-public";
import type { Project } from "./types";

interface State { leaguePlayers?: number; cloud: CloudConfig; secrets: { name: string; last4: string; updatedAt: string }[]; vault: boolean; promisAi: boolean; aiMessagesPerCredit: number; signedIn: boolean; usage: { messages: number; today: number }; counts: Record<string, number>; url: string | null; hasToken: boolean }
const field = "w-full rounded-xl border border-[var(--line-soft)] bg-white/[0.03] bg-void px-3.5 py-2.5 text-sm outline-none transition-colors duration-200 placeholder:text-faint focus:border-dim";
const mono = `${field} font-mono text-xs`;
const call = async (url: string, method: string, body?: unknown) => { const r = await fetch(url, { method, headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined }); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || "Failed"); return j; };
const Label = ({ children, hint }: { children: React.ReactNode; hint?: string }) => <span className="mb-2 flex items-baseline justify-between gap-4"><span className="label">{children}</span>{hint && <span className="text-[0.6875rem] text-faint">{hint}</span>}</span>;
const Switch = ({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) => <button role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} className={`relative h-6 w-11 shrink-0 rounded-full border transition-colors ${on ? "border-ink bg-ink" : "border-line bg-void"}`}><span className={`absolute top-0.5 h-[1.125rem] w-[1.125rem] rounded-full transition-all ${on ? "left-[1.375rem] bg-void" : "left-0.5 bg-dim"}`} /></button>;

// Ready made collections. Each is a complete, safe set of rules: who may write, what is stored, how it is ranked.
const PRESETS: { id: string; title: string; text: string; make: () => Collection }[] = [
  { id: "leaderboard", title: "Leaderboard", text: "One best score per wallet, ranked.", make: () => ({ name: "scores", read: "public", write: "wallet", unique: true, keep: "highest", rank: "score", fields: [{ name: "score", type: "number", max: 1e12, required: true }] }) },
  { id: "waitlist", title: "Waitlist", text: "One entry per wallet. Only you see the list.", make: () => ({ name: "waitlist", read: "owner", write: "wallet", unique: true, keep: "latest", fields: [{ name: "handle", type: "text", max: 60, required: false }] }) },
  { id: "guestbook", title: "Guestbook", text: "Signed in wallets leave a public message.", make: () => ({ name: "guestbook", read: "public", write: "wallet", fields: [{ name: "message", type: "text", max: 280, required: true }] }) },
  { id: "holders", title: "Holder wall", text: "Only token holders can post. Public.", make: () => ({ name: "holders-wall", read: "public", write: "holders", minTokens: 1, fields: [{ name: "message", type: "text", max: 280, required: true }] }) },
  { id: "feedback", title: "Feedback form", text: "Anyone can send. Only you can read.", make: () => ({ name: "feedback", read: "owner", write: "anyone", fields: [{ name: "message", type: "text", max: 1000, required: true }, { name: "contact", type: "text", max: 120, required: false }] }) },
];
// Starting points for an agent. Each one is only a personality and a switch or two: the owner edits everything afterwards.
const AGENTS: { id: string; title: string; text: string; patch: Partial<CloudConfig["ai"]> }[] = [
  { id: "analyst", title: "Market analyst", text: "Knows live onchain prices of tokenized stocks.", patch: { market: true, persona: "A calm market desk analyst. Reports what the onchain prices and changes are, compares tokens when asked, explains what a tokenized stock is and how onchain prices can differ from the exchange. Short, precise, numbers first. Never tells anyone what to buy or sell." } },
  { id: "guide", title: "Community guide", text: "Welcomes people and explains the project.", patch: { persona: "A friendly community guide. Welcomes newcomers, explains what the project is and how to take part in a few plain sentences, and points to the right page or link. Warm, brief, never pushy." } },
  { id: "character", title: "Game character", text: "Stays in character inside your world.", patch: { persona: "A character who lives in this project's world. Speaks in character at all times, with a distinct voice and a little mystery, and answers questions about the world, its rules and how to play. Describe the character in the first line of What it knows." } },
  { id: "support", title: "Support desk", text: "Answers how to questions step by step.", patch: { persona: "A patient support agent. Answers how to questions with short numbered steps, asks one clarifying question when something is unclear, and says plainly when something is not possible yet." } },
];
const WHO: Record<string, string> = { anyone: "anyone", wallet: "signed in wallets", holders: "token holders", owner: "only you" };

interface Tg { connected: boolean; published: boolean; vault: boolean; username?: string; link?: string; reachable?: boolean; delivering?: boolean | null; pending?: number | null; lastError?: string | null; readsAllGroupMessages?: boolean | null }
/** The same agent as a Telegram bot. The creator makes the bot with @BotFather and pastes its token: it goes into the vault and is never shown again. */
function Telegram({ base, signedIn, chat, onChanged }: { base: string; signedIn: boolean; chat: string; onChanged: () => void }) {
  const [t, setT] = useState<Tg | null>(null); const [token, setToken] = useState(""); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<string | null>(null);
  const load = useCallback(() => fetch(`${base}/telegram`, { cache: "no-store" }).then((r) => r.json()).then(setT).catch(() => {}), [base]);
  useEffect(() => { load(); }, [load]);
  const run = async (method: string, body?: unknown) => { if (!signedIn) return openAuth(() => location.reload()); setBusy(true); setMsg(null); try { setT(await call(`${base}/telegram`, method, body)); setToken(""); onChanged(); } catch (e) { setMsg((e as Error).message); } finally { setBusy(false); } };
  return (
    <section className="mt-10 border-t border-line pt-7">
      <div className="flex items-center justify-between gap-6"><div><div className="text-sm">Telegram bot</div><div className="mt-1 text-xs text-dim">{WEB3 ? "The same agent in your Telegram group, plus live /price, /holders, /ca and /site read from chain." : "The same character in your Telegram group, answering your players there."}</div></div>{t?.connected && <span className="label">Connected</span>}</div>
      {!t ? <Loading fill={false} /> : t.connected ? (
        <div className="mt-5 space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-3 rounded-xl border border-[var(--line-soft)] bg-white/[0.03] px-4 py-3"><a className="font-mono text-xs text-ink underline underline-offset-4" href={t.link} target="_blank" rel="noopener noreferrer">@{t.username}</a><button className="font-mono text-[0.6875rem] text-dim underline underline-offset-4 hover:text-ink" disabled={busy} onClick={() => run("DELETE")}>{busy ? "Disconnecting" : "disconnect"}</button></div>
          {t.reachable === false ? <p className="text-xs text-ink">Telegram could not be reached to check the bot. Reload in a moment.</p> : t.delivering === false ? <p className="text-xs text-ink">Telegram is not delivering messages to Promis. The bot was probably connected somewhere else. Disconnect and connect it again.</p> : t.lastError ? <p className="text-xs text-ink">Telegram reported a delivery problem in the last hour: {t.lastError}</p> : null}
          <p className="text-xs leading-relaxed text-dim">{chat === "anyone" ? "Message the bot directly, or add it to your group. In a group it answers commands, /ask followed by a question, and replies to its own messages." : chat === "off" ? "The AI agent above is off, so the bot only answers its commands. Switch the agent on and save to let it chat." : chat === "unsaved" ? "Save your changes above to update what the bot does." : "The agent is limited to wallets or holders, which Telegram cannot check. The bot answers its commands and sends people to the site to chat."}</p>
          <p className="text-[0.6875rem] leading-relaxed text-faint">{t.readsAllGroupMessages ? "This bot can read every message in its groups, so it also answers when someone mentions it." : "To make it answer @mentions in a group too, make the bot an admin of the group or switch off group privacy for it in @BotFather."} Chat messages count toward the agent&apos;s limits and are paid the same way as on the site. Commands are free.</p>
        </div>
      ) : !t.published ? <p className="mt-5 text-xs text-dim">Publish the site first. The bot speaks for the published project.</p> : !t.vault ? <p className="mt-5 text-xs text-dim">The vault is not configured on this deployment, so a bot token cannot be stored.</p> : (
        <div className="mt-5">
          <ol className="list-decimal space-y-1 pl-4 text-xs leading-relaxed text-dim"><li>Open <a className="underline underline-offset-4 hover:text-ink" href="https://t.me/BotFather" target="_blank" rel="noopener noreferrer">@BotFather</a> in Telegram and send <span className="font-mono">/newbot</span>.</li><li>Pick a name and a username for the bot.</li><li>Paste the token it gives you here.</li></ol>
          <form className="mt-4 grid gap-2 sm:grid-cols-[1fr_auto]" onSubmit={(e) => { e.preventDefault(); if (token) run("POST", { token }); }}>
            <input className={mono} type="password" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value.trim())} placeholder="123456789:AA..." aria-label="Bot token" />
            <button className="btn h-[2.625rem]" disabled={!token || busy}>{busy ? "Connecting" : "Connect"}</button>
          </form>
          <p className="mt-2 text-[0.6875rem] leading-relaxed text-faint">The token is stored encrypted and never shown again. One bot serves one project.</p>
        </div>
      )}
      <p role="status" className="mt-2 min-h-4 text-xs text-ink">{msg}</p>
    </section>
  );
}

/** The project's backend: an AI agent, data collections and a vault for keys. Fixed building blocks, configured here. */
export function Cloud({ project, onChanged, onAddToSite, canBuild }: { project: Project; onChanged: () => void; onAddToSite: (instruction: string) => void; canBuild: boolean }) {
  const [s, setS] = useState<State | null>(null);
  const [c, setC] = useState<CloudConfig | null>(null);
  const [dirty, setDirty] = useState(false); const [msg, setMsg] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  const [sName, setSName] = useState("API_KEY"); const [sValue, setSValue] = useState(""); const [sMsg, setSMsg] = useState<string | null>(null);
  const [rows, setRows] = useState<{ name: string; rows: Record<string, unknown>[] } | null>(null);
  const base = `/api/projects/${project.id}`;
  const load = useCallback(() => fetch(`${base}/cloud`, { cache: "no-store" }).then((r) => r.json()).then((j: State) => { setS(j); setC((cur) => (cur && dirty ? cur : j.cloud)); }).catch(() => {}), [base, dirty]);
  useEffect(() => { load(); }, [load]);
  if (!s || !c) return <Loading />;

  const ai = (patch: Partial<CloudConfig["ai"]>) => { setC({ ...c, ai: { ...c.ai, ...patch } }); setDirty(true); setMsg(null); };
  const lg = (patch: Partial<CloudConfig["league"]>) => { setC({ ...c, league: { ...c.league, ...patch } }); setDirty(true); setMsg(null); };
  const cols = (next: Collection[]) => { setC({ ...c, collections: next }); setDirty(true); setMsg(null); };
  const save = async () => { if (!s.signedIn) return openAuth(() => location.reload()); setBusy(true); setMsg(null); try { const j = await call(`${base}/cloud`, "POST", c); setC(j.cloud); setDirty(false); setMsg("Saved. Live on the published site within seconds."); await load(); onChanged(); } catch (e) { setMsg((e as Error).message); } finally { setBusy(false); } };
  const addSecret = async () => { setSMsg(null); try { await call(`${base}/secrets`, "PUT", { name: sName, value: sValue }); setSValue(""); setSMsg("Stored encrypted."); load(); } catch (e) { setSMsg((e as Error).message); } };
  const need = c.ai.source === "anthropic" ? "ANTHROPIC_API_KEY" : c.ai.source === "openai" ? "OPENAI_API_KEY" : null;
  const missingKey = !!need && !s.secrets.some((x) => x.name === need);
  const active = c.ai.enabled || c.collections.length > 0 || c.league.enabled;
  const instruction = `Add the project's backend features to the site using the kit's Promis Cloud bindings, in the existing art direction.${c.ai.enabled ? ` Add an assistant section where visitors chat with ${c.ai.name || "the assistant"}: the ai-messages container with both templates, the ai-form, the ai-status line and the ai-not-live fallback.` : ""}${c.collections.map((x) => ` Add the "${x.name}" collection (fields: ${x.fields.map((f) => f.name).join(", ")}): ${x.write === "owner" ? "" : "a data-form to submit an entry"}${x.read === "public" ? `${x.write === "owner" ? "" : " and "}a live data-list of entries${x.rank ? ` ranked by ${x.rank}` : ""}` : ""}.`).join("")} ${c.league.enabled ? ` Add the trading league "${c.league.name || "Trading league"}" as a full section or its own page using the kit's league bindings: what it is (a game with pretend dollars and real onchain prices), starting balance, end date and number of players; the league-box with a designed look for every state; the join button; cash, equity, profit and rank; the trade form; the league-market table; the player's holdings; and the standings with the player's own row highlighted.` : ""} Add a wallet sign in control (sign-in, sign-out, signed-in, signed-out, user). Design the state shown in the preview, where the backend is not reachable, so it reads as "available on the published site" and never as broken.`;

  return (
    <div className="h-full overflow-y-auto p-6 md:p-10"><div className="mx-auto max-w-2xl">
      <div className="chip">The project&apos;s backend</div>
      <h3 className="display mt-4 text-[clamp(2.25rem,5vw,4rem)]">Give it a <em>brain.</em></h3>
      <p className="mt-4 max-w-lg text-sm leading-relaxed text-dim">{WEB3 ? "An AI agent, stored data and wallet sign in for your site." : "An AI character and stored data for your game: leaderboards, guestbooks, waitlists."} They run on the published address under <span className="font-mono text-xs">/api</span>, and your keys never reach a browser.</p>

      {/* ---- assistant ---- */}
      <section className="mt-10 border-t border-line pt-7">
        <div className="flex items-center justify-between gap-6"><div><div className="text-sm">AI agent</div><div className="mt-1 text-xs text-dim">A chat on your site that speaks for the project and knows what you tell it.</div></div><Switch on={c.ai.enabled} onChange={(v) => ai({ enabled: v })} label="AI agent" /></div>
        {c.ai.enabled && (
          <div className="mt-6 space-y-5">
            <div><Label>Start from</Label><div className="grid gap-2 sm:grid-cols-2">{AGENTS.filter((a) => WEB3 || a.id !== "analyst").map((a) => <button key={a.id} type="button" onClick={() => { if (!c.ai.persona.trim() || window.confirm("Replace the personality you have written?")) ai({ market: false, ...a.patch }); }} className="rounded-xl border border-[var(--line-soft)] bg-white/[0.03] px-4 py-3 text-left transition-colors hover:border-dim"><span className="block text-sm">{a.title}</span><span className="mt-1 block text-xs text-dim">{a.text}</span></button>)}</div></div>
            <label className="block"><Label>Name</Label><input className={field} value={c.ai.name} maxLength={40} onChange={(e) => ai({ name: e.target.value })} placeholder={`${project.name} guide`} /></label>
            <label className="block"><Label hint={`${c.ai.persona.length} / 4000`}>Personality</Label><textarea className={`${field} min-h-24`} value={c.ai.persona} maxLength={4000} onChange={(e) => ai({ persona: e.target.value })} placeholder="How it talks. For example: dry, funny, short answers, speaks like a ship captain." /></label>
            <label className="block"><Label hint={`${c.ai.knowledge.length} / 12000`}>What it knows</Label><textarea className={`${field} min-h-40`} value={c.ai.knowledge} maxLength={12000} onChange={(e) => ai({ knowledge: e.target.value })} placeholder="Facts about the project: what it is, how it works, tokenomics, roadmap, links. It will only state what is written here and what it reads from chain." /></label>
            {WEB3 && <div className="flex items-center justify-between gap-6 rounded-xl border border-[var(--line-soft)] bg-white/[0.03] px-4 py-3"><div><div className="text-sm">Knows the market</div><div className="mt-1 text-xs text-dim">Gives the agent live onchain prices of tokenized stocks, ETFs, cbBTC, PONS and ETH on Robinhood Chain. It reports them. It never advises.</div></div><Switch on={!!c.ai.market} onChange={(v) => ai({ market: v })} label="Knows the market" /></div>}
            <div className="grid gap-5 sm:grid-cols-2">
              <label className="block"><Label>Paid by</Label>
                <select className={field} value={c.ai.source} onChange={(e) => ai({ source: e.target.value as CloudConfig["ai"]["source"] })}>
                  <option value="promis">Promis AI ({s.aiMessagesPerCredit} messages per credit)</option><option value="anthropic">My Anthropic key</option><option value="openai">My OpenAI key</option>
                </select></label>
              <label className="block"><Label>Who can chat</Label>
                <select className={field} value={c.ai.access} onChange={(e) => ai({ access: e.target.value as CloudConfig["ai"]["access"] })}><option value="anyone">Anyone</option>{WEB3 && <><option value="wallet">Signed in wallets</option><option value="holders" disabled={!s.hasToken}>Token holders{s.hasToken ? "" : " (launch the token first)"}</option></>}</select></label>
              <label className="block"><Label>Messages per visitor per hour</Label><input className={mono} type="number" min={1} max={500} value={c.ai.perVisitorPerHour} onChange={(e) => ai({ perVisitorPerHour: Number(e.target.value) })} /></label>
              <label className="block"><Label>Messages per day, whole site</Label><input className={mono} type="number" min={1} max={100000} value={c.ai.perDay} onChange={(e) => ai({ perDay: Number(e.target.value) })} /></label>
            </div>
            {c.ai.source === "promis" ? <p className="text-xs leading-relaxed text-dim">{s.promisAi ? <>Messages are paid from your credits, 1 credit for every {s.aiMessagesPerCredit}. When credits run out the agent says so and stops. <button className="underline underline-offset-4 hover:text-ink" onClick={() => openBuy()}>Buy credits</button></> : "Promis AI is not available on this deployment. Use your own key."}</p>
              : <p className="text-xs leading-relaxed text-dim">{missingKey ? <span className="text-ink">Add {need} in Secrets below, or the agent cannot answer.</span> : `Using ${need} from the vault. You pay the provider directly and Promis charges nothing per message.`}</p>}
            <p className="text-[0.6875rem] leading-relaxed text-faint">Always on, whatever you write above: no financial advice or price predictions, never asks for seed phrases or keys, states only what it knows, and visitors can only see its answers. {s.usage.messages} messages so far, {s.usage.today} today.</p>
          </div>
        )}
      </section>

      <Telegram base={base} signedIn={s.signedIn} chat={c.ai.enabled && !dirty ? c.ai.access : c.ai.enabled ? "unsaved" : "off"} onChanged={load} />

      {/* ---- trading league ---- */}
      {WEB3 && <>
      <section className="mt-10 border-t border-line pt-7">
        <div className="flex items-center justify-between gap-6"><div><div className="text-sm">Trading league</div><div className="mt-1 text-xs text-dim">A game on your site: visitors trade tokenized stocks with pretend dollars at real onchain prices and compete on a leaderboard. No funds move.</div></div><Switch on={c.league.enabled} onChange={(v) => lg({ enabled: v })} label="Trading league" /></div>
        {c.league.enabled && (
          <div className="mt-6 space-y-5">
            <div className="grid gap-5 sm:grid-cols-3">
              <label className="block sm:col-span-1"><Label>Name</Label><input className={field} value={c.league.name} maxLength={40} onChange={(e) => lg({ name: e.target.value })} placeholder={`${project.name} league`} /></label>
              <label className="block"><Label>Starting balance ($)</Label><input className={mono} type="number" min={100} max={10000000} value={c.league.startCash} onChange={(e) => lg({ startCash: Number(e.target.value) })} /></label>
              <label className="block"><Label hint="optional">Ends</Label><input className={mono} type="date" value={c.league.endsAt ? c.league.endsAt.slice(0, 10) : ""} onChange={(e) => lg({ endsAt: e.target.value ? new Date(`${e.target.value}T23:59:59Z`).toISOString() : null })} /></label>
            </div>
            <p className="text-[0.6875rem] leading-relaxed text-faint">Players sign in with a wallet (a free signature). Prices and balances live on the server, so the standings cannot be faked from a browser. Every trade pays a pretend 0.3% fee. When the end date passes, trading stops and the standings are fixed. Prices come from onchain pools, which a large trader could move: use a league for fun or small prizes. {s.leaguePlayers ? `${s.leaguePlayers} players so far.` : ""}</p>
          </div>
        )}
      </section></>}

      {/* ---- data ---- */}
      <section className="mt-10 border-t border-line pt-7">
        <div className="text-sm">Data</div><div className="mt-1 text-xs text-dim">Things your site can store. Pick what you need.</div>
        <div className="mt-5 grid gap-2 sm:grid-cols-2">
          {PRESETS.filter((p) => WEB3 || p.id !== "holders").map((p) => { const made = p.make(), on = c.collections.some((x) => x.name === made.name), blocked = made.write === "holders" && !s.hasToken;
            return <button key={p.id} disabled={blocked} aria-pressed={on} onClick={() => cols(on ? c.collections.filter((x) => x.name !== made.name) : [...c.collections, made])} className={`rounded-lg border px-4 py-3 text-left transition-colors disabled:opacity-40 ${on ? "border-ink bg-raised" : "border-line hover:border-dim"}`}><span className="flex items-center justify-between gap-3"><span className="text-sm">{p.title}</span><span className="label">{on ? "On" : blocked ? "Needs token" : "Add"}</span></span><span className="mt-1 block text-xs text-dim">{p.text}</span></button>; })}
        </div>
        {c.collections.length > 0 && <ul className="mt-5 border-t border-line">{c.collections.map((x) => (
          <li key={x.name} className="border-b py-3" style={{ borderColor: "var(--line-soft)" }}>
            <div className="flex items-baseline justify-between gap-4"><span className="font-mono text-xs text-ink">{x.name}</span><span className="font-mono text-[0.6875rem] text-dim">{s.counts[x.name] ?? 0} entries · <button className="underline underline-offset-4 hover:text-ink" onClick={() => (rows?.name === x.name ? setRows(null) : fetch(`${base}/cloud?rows=${x.name}`).then((r) => r.json()).then((j) => setRows({ name: x.name, rows: j.rows ?? [] })))}>{rows?.name === x.name ? "hide" : "view"}</button></span></div>
            <div className="mt-1 text-[0.6875rem] text-faint">Written by {WHO[x.write]}, read by {x.read === "public" ? "anyone" : x.read === "wallet" ? "signed in wallets" : "only you"}{x.unique ? `, one per wallet${x.keep === "highest" ? " (best kept)" : ""}` : ""}. Fields: {x.fields.map((f) => f.name).join(", ")}.</div>
            {rows?.name === x.name && <div className="mt-3 max-h-56 overflow-auto rounded-xl border border-[var(--line-soft)] bg-white/[0.03]">{rows.rows.length ? <table className="w-full border-collapse font-mono text-[0.6875rem]"><tbody>{rows.rows.map((r) => <tr key={String(r.id)} className="border-b last:border-0" style={{ borderColor: "var(--line-soft)" }}><td className="whitespace-nowrap px-3 py-2 text-dim">{String(r.at).slice(0, 16).replace("T", " ")}</td><td className="px-3 py-2 text-dim">{r.wallet ? `${String(r.wallet).slice(0, 6)}…${String(r.wallet).slice(-4)}` : "anonymous"}</td>{x.fields.map((f) => <td key={f.name} className="break-all px-3 py-2">{String(r[f.name] ?? "")}</td>)}</tr>)}</tbody></table> : <p className="px-3 py-3 text-xs text-dim">Nothing yet.</p>}</div>}
          </li>))}</ul>}
        {c.collections.some((x) => x.rank) && <p className="mt-3 text-[0.6875rem] leading-relaxed text-faint">Scores are sent by the visitor&apos;s browser and can be faked. Use leaderboards for fun, not to decide rewards.</p>}
      </section>

      <div className="sticky bottom-0 -mx-2 mt-8 flex flex-wrap items-center gap-3 border-t border-line bg-void/95 px-2 py-4 backdrop-blur">
        <button className="btn btn-solid" disabled={busy || !dirty} onClick={save}>{busy ? "Saving" : dirty ? "Save" : "Saved"}</button>
        <button className="btn" disabled={!canBuild || dirty || !active} onClick={() => onAddToSite(instruction)}>Add to the site</button>
        <span role="status" className="min-w-0 text-xs text-dim">{msg ?? (active && !s.url ? "Publish the site to use the backend: it runs on the published address." : "")}</span>
      </div>

      {/* ---- secrets ---- */}
      <section className="mt-6 border-t border-line pt-7">
        <div className="text-sm">Secrets</div><div className="mt-1 text-xs text-dim">API keys for your project. Encrypted, used only on the server, never shown again and never sent to a browser.</div>
        {!s.vault ? <p className="mt-4 text-xs text-dim">The vault is not configured on this deployment.</p> : (<>
          {s.secrets.length > 0 && <ul className="mt-5 border-t border-line">{s.secrets.map((x) => <li key={x.name} className="flex items-baseline justify-between gap-4 border-b py-3" style={{ borderColor: "var(--line-soft)" }}><span className="font-mono text-xs text-ink">{x.name}</span><span className="font-mono text-[0.6875rem] text-dim">ends in {x.last4} · <button className="underline underline-offset-4 hover:text-ink" onClick={() => call(`${base}/secrets?name=${x.name}`, "DELETE").then(load)}>remove</button></span></li>)}</ul>}
          <form className="mt-5 grid gap-2 sm:grid-cols-[12rem_1fr_auto]" onSubmit={(e) => { e.preventDefault(); if (!s.signedIn) return openAuth(() => location.reload()); if (sValue) addSecret(); }}>
            <input className={mono} value={sName} onChange={(e) => setSName(e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, "").slice(0, 40))} list="secret-names" aria-label="Secret name" /><datalist id="secret-names"><option value="ANTHROPIC_API_KEY" /><option value="OPENAI_API_KEY" /></datalist>
            <input className={mono} type="password" autoComplete="off" value={sValue} onChange={(e) => setSValue(e.target.value)} placeholder="Paste the key" aria-label="Secret value" />
            <button className="btn h-[2.625rem]" disabled={!sValue}>Store</button>
          </form>
          <p role="status" className="mt-2 min-h-4 text-xs text-dim">{sMsg}</p>
        </>)}
      </section>
    </div></div>
  );
}
