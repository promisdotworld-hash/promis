import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/session";
import { store, newId } from "@/lib/store";
import type { Go } from "@/lib/store";
import { gate, touch } from "@/lib/accounts";
import { reserve, settle, refund } from "@/lib/ledger";
import { callTool, hasModel } from "@/lib/anthropic";
import type { ModelCall } from "@/lib/anthropic";
import { recordUsage } from "@/lib/usage";
import { getSnapshot, getInsight } from "@/lib/market";
import { getCloud } from "@/lib/cloud";
import { cardOf, DEPLOY_SCHEMA } from "@/lib/deploy-card";
import { MAX_VESTINGS, MAX_CUSTOM } from "@/lib/contracts";
import { WEB3 } from "@/lib/web3";
import { auditGame, type GameAudit } from "@/lib/game-audit";
import { readStatus, modelsPrice, readManifest, progress } from "@/lib/game-models";
import { isAdmin } from "@/lib/usage";
import { getSettings } from "@/lib/settings";
import { playtestText, playtestProblems } from "@/lib/playtest";

export const dynamic = "force-dynamic";
export const maxDuration = 120;
const Body = z.object({ mode: z.enum(["next", "hype", "ask"]), message: z.string().trim().min(1).max(1200).optional() });
const GO = ["build", "token", "contracts:staking", "contracts:nft", "contracts:airdrop", "contracts:vesting", "contracts:studio", "cloud", "publish", "hype"] as const;
const goOf = (v: unknown): Go => ((GO as readonly string[]).includes(String(v)) ? (v as Go) : "build");
const howOf = (v: unknown) => (Array.isArray(v) ? v : []).slice(0, 6).map((x) => String(x).slice(0, 260)).filter(Boolean);

const STEP = { title: { type: "string", description: "3 to 6 words" }, why: { type: "string", description: "One sentence, why this matters for this project now." }, go: { type: "string", enum: [...GO], description: "Where it happens. build: Promis does it from the instruction. Anything else is a place in the Lab the creator acts in (their wallet signs there)." }, instruction: { type: "string", description: "For build: the exact change request to send to Promis, one or two sentences. Otherwise: one sentence saying what to do in that place." }, how: { type: "array", maxItems: 6, items: { type: "string" }, description: "For anything that is not build: the exact steps in plain words for someone who has never done it, in order, one short sentence each, including what the wallet will ask and what it costs (network fee only, unless the step itself moves tokens). Empty for build." } };
const NEXT_TOOL = { name: "suggest_next", description: "Say how far the project is from launch ready and what to do next.", input_schema: { type: "object", required: ["done", "missing", "suggestions"], properties: { done: { type: "array", maxItems: 8, items: { type: "string" }, description: "What already works for real, each in a few words." }, missing: { type: "array", maxItems: 8, items: { type: "string" }, description: "What still has to be built or switched on before this project is launch ready, each in a few words. Empty only when everything on the site is live and working." }, suggestions: { type: "array", minItems: 4, maxItems: 5, items: { type: "object", required: ["title", "why", "go", "instruction"], properties: STEP } } } } };
const GAME_STEP = { title: { type: "string", description: "3 to 6 words" }, problem: { type: "string", description: "The problem or opportunity in one sentence, for the player." }, evidence: { type: "array", minItems: 1, maxItems: 4, items: { type: "string" }, description: "What in THIS game shows it: numbers from the audit or the play-test, or what the game files contain. Never invented." }, instruction: { type: "string", description: "The exact change request Promis builds: concrete, specific to this world and its names, two to five sentences." }, hypothesis: { type: "string", description: "What it should change for players, said as a hypothesis to check, never a promise (\"should\", \"is likely to\")." }, changes: { type: "array", maxItems: 5, items: { type: "string" }, description: "What will change in the game, a few words each (systems, places, models, interface)." }, size: { type: "string", enum: ["small", "medium", "large"], description: "small: a fix or tweak; medium: one new system, place or set of content; large: several systems or a new region." }, models: { type: "integer", minimum: 0, maximum: 20, description: "How many new 3D models of its own this step adds." } };
const GAME_NEXT_TOOL = { name: "direct_next", description: "Say what the game does well, what it lacks, and the next steps in priority order.", input_schema: { type: "object", required: ["done", "missing", "suggestions"], properties: { done: { type: "array", maxItems: 8, items: { type: "string" } }, missing: { type: "array", maxItems: 8, items: { type: "string" } }, suggestions: { type: "array", minItems: 3, maxItems: 5, items: { type: "object", required: ["title", "problem", "evidence", "instruction", "hypothesis", "changes", "size", "models"], properties: GAME_STEP } } } } };
const ASK_TOOL = { name: "respond", description: "Answer the creator and act.", input_schema: { type: "object", required: ["reply", "go"], properties: { reply: { type: "string", description: "The answer in plain words, two to five sentences. Say what you are doing or what they need to do, and why." }, go: STEP.go, instruction: { type: "string", description: "Only for go build: the exact change request Promis should now carry out. Leave empty when the creator only asked a question." }, how: STEP.how, deploy: DEPLOY_SCHEMA } } };
const HYPE_TOOL = { name: "write_launch_kit", description: "Write the launch posts for this project.", input_schema: { type: "object", required: ["tagline", "posts"], properties: { tagline: { type: "string", description: "Under 60 characters." }, posts: { type: "array", minItems: 5, maxItems: 7, items: { type: "object", required: ["platform", "text"], properties: { platform: { type: "string", enum: ["x", "telegram"] }, text: { type: "string", description: "X posts under 270 characters. Telegram posts under 600." } } } } } } };

const CAN = `WHAT PROMIS CAN DO TODAY (each step must be one change request to Promis, or one action in a named tab):
- Change requests: new pages (up to five beside the home page), new sections, redesigns, real bindings to anything below.
- Tokenized stocks on the published site: live onchain prices, change and charts for AAPL, AMD, AMZN, COIN, GME, GOOGL, META, MSFT, MSTR, NVDA, PLTR, TSLA, GLD, QQQ, SPY, ETH, cbBTC and PONS, plus the visitor's portfolio. For example "Add a live market table of tokenized stocks with a chart for NVDA".
- Real markets: live Uniswap v3 pools on Robinhood Chain and a working ETH to token swap.
- The Cloud tab: an AI agent with the project's personality and knowledge (the "Market analyst" starting point gives it live prices), a leaderboard, a waitlist, a guestbook, a holders only wall, a feedback form, wallet sign in, the trading league (visitors trade with pretend dollars at real prices on a leaderboard nobody can fake), and a Telegram bot with the same agent and /price, /holders, /ca and /site. Suggest as "Open the Cloud tab and switch on ...".
- The Contracts tab, templates deployed by the creator's own wallet: staking, an NFT collection with a paid mint and generated artwork, an airdrop with a claim page, token locks and vesting. Staking, airdrop and locks need a token address. Suggest as "Open the Contracts tab and ...".
- The Contracts tab, ready made contracts (free, instant, tested ahead of time, not audited): a fair launch sale nobody can snipe (one window, the same price for everyone, a cap per wallet, refunds if the minimum is missed), a guarded token (no trading before launch, a wallet limit for the first minutes, then a plain token forever), a liquidity pool against ETH with a built in liquidity lock, a token lock, a crowdfund with refunds, a revenue split and a raffle.
- The Contracts tab, "Custom (AI)": any contract the idea needs that the templates do not cover (a vault, a crowdfund with refunds, a membership or subscription, a vote, a fee split, a raffle, a game economy), written for the project, compiled and run through scenarios on a private chain, then deployed by the creator's wallet and bound into the site. It is AI written and not audited, and you must say so when you suggest it.
- Games: a real 3D game on the Promis game engine in the project's world (voxel, adventure, classic or retro style) with weapons, spells, monsters, quests and bosses, multiplayer rooms, and perks for holders of the project's token or NFT. Suggest as a change request such as "Add a playable adventure game set in ...".
- The Token tab: launch through Pons, then price, bonding curve progress, a buy form, a price chart, recent trades, top holders and holder count on the site.
- The Publish tab: publish, the showcase, a verify page. The Hype tab writes the launch posts: suggest it only together with or after the launch.
NOT POSSIBLE YET, never suggest: selling or token to token swaps, lending, bridges, cross chain, an indexer of all holders before launch, APR or volume figures before pools exist, payouts of tokens for playing a game.
WHO DOES WHAT. Promis writes and changes the site, writes and tests contracts, and prepares every deployment. A deployment, a token launch and anything that moves tokens is signed by the creator's own wallet: Promis never holds keys and never deploys by itself. So for those steps you open the right place and say exactly what to press and what the wallet will show.`;

const auditText = (a: GameAudit | null) => !a ? "No game file found." : [`Engine: ${a.engine}. Overall ${a.score}/100.`, ...a.areas.map((x) => `- ${x.label}: ${x.score}/100${x.notes.length ? `. ${x.notes.join("; ")}` : ""}`), `Facts: ${JSON.stringify(a.facts)}`].join("\n");
const GAME_DIRECTOR = `You are Promis's Game Director: the lead designer of a top studio, working with a creator who wants to make one of the best games in the world. Recommend what to build next: five steps in priority order, each one change Promis builds from a single click.
Read the audit first: it is measured from the game's files. The weakest areas come first, and never suggest what the audit shows is already there.
What the five steps cover, in this spirit (adapt to the game, never generic):
1. ITS OWN LOOK. If the look score is under 80: more of the game's own 3D models, named one by one for THIS world (the hero, each enemy kind, a boss, the signature buildings, ships or vehicles, landmark props), and replacing plain shapes with real models. Say it as a change request: "Add the game's own 3D models for ... and use them for ...". The models already listed in the game are made by Promis on its own: never suggest making them, only adding new ones the game does not list yet.
2. A BIGGER, RICHER WORLD. A new region, island, planet, level or district with its own look, landmarks, secrets and danger; or making the existing space larger and denser. Name it and what is found there.
3. MISSIONS AND A CLIMAX. A quest line or chain of objectives with a story beat each, side missions, and a boss or final challenge with phases.
4. DEPTH. Progression that changes how it plays: upgrades, gear with rarity, abilities, a shop, crafting, unlocks; or new enemy kinds with their own behaviour.
5. FEEL OR SOMETHING BIGGER. Whatever most lifts this game next: game feel (hit effects, camera, sound and music per area, a title and end screen) if the feel score is low; otherwise one step that makes the game bigger than asked: a new mode, co-op or PvP rooms, a second playable character with its own style, seasons, a level editor.
FIRST, BROKEN THINGS. If the play-test found problems (script errors, the game not starting, falling out of the world, sinking, getting stuck, models that fail to load, very low frame rate), the first step fixes them, with the play-test numbers as its evidence. A great game is first a game that works.
EVIDENCE. Every step names its evidence from the audit, the play-test or the version history below. Never invent numbers or players. If a step is a creative opportunity rather than a fix, the evidence is what the game has and lacks today.
HYPOTHESIS. Say what the step should change for players as a hypothesis to check after it is built, never as a promise.
HISTORY. Read the version history: do not suggest again what a recent version already built, and if a recent step lowered the quality score or added play-test problems, say so and suggest the fix or a restore.
Rules: every step is go build with an instruction Promis carries out directly: concrete, specific to this game's world and names, two to five sentences, saying what to add and how it should look and play. Never suggest settings, tabs, agents, bots, leaderboards on their own, tokens, wallets or anything crypto. Size each step honestly and count the new 3D models it adds: the creator sees the cost before approving.
Also report done (what already works well, a few words each, from the audit's strong areas and the game itself) and missing (the biggest gaps, a few words each, from the audit).`;
const GAME_ASK = `You are Promis, the game studio working with this creator on their game. You think like the lead designer of a top studio and you act.
Decide what the message needs:
- A change to the game (new content, a new region or level, new 3D models, missions, enemies, a boss, mechanics, balance, feel, the interface, a fix): go "build" with the exact instruction, written completely and specific to this game. Promis carries it out right away, so say in reply what you are building and how it will play.
- A question: answer it plainly from the Game DNA, with go "build" and no instruction.
- If the creator asks for something Promis cannot do yet (servers that pay out, trading between players, native app store builds), say so in one sentence and offer the closest thing that is.
Never suggest crypto, tokens or wallets. Be concrete, never generic.`;
/** On demand advice. Runs only when the user asks, so nothing is spent in the background. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const project = await store.getProject(id, await getSession()).catch(() => null);
  if (!project || !project.dna) return NextResponse.json({ error: "Build the project first." }, { status: 404 });
  if (!hasModel()) return NextResponse.json({ error: "No model provider is connected, so advice is unavailable." }, { status: 503 });
  const g = await gate("advice");
  if (!g.ok) return NextResponse.json({ error: g.error, code: g.code }, { status: g.status });
  const chargeId = newId("adv");
  if (g.price > 0) await store.updateAccount(g.account.id, (a) => { const r = reserve(a.ledger, chargeId, g.price, project.id); if (!r.ok) return false; a.ledger = r.entries; });
  await touch(g.account.id, "advice");
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  const dna = JSON.stringify(project.dna, (_k, v) => (typeof v === "string" ? v.slice(0, 500) : v));
  const staking = project.contracts?.staking ? ` A staking contract is LIVE at ${project.contracts.staking.address} (stake ${project.contracts.staking.stakingToken.symbol}, earn ${project.contracts.staking.rewardsToken.symbol}).` : " No staking contract is deployed.";
  const token = project.token ? `Token is LIVE on Robinhood Chain. Name ${project.token.name}, ticker ${project.token.symbol}, contract ${project.token.address}.` : "The token is NOT launched yet.";
  const cloud = await getCloud(project.id).catch(() => null), cx = project.contracts ?? {}, files = project.versions.find((v) => v.n === project.current)?.files ?? {};
  const waiting = Object.entries(files).filter(([n, t]) => n.endsWith(".html") && /not[- ]live[- ]yet|data-promis="[a-z-]*not-live"|coming soon/i.test(t)).map(([n]) => n);
  const state = [`- ${token}`, `-${staking}`,
    `- Other contracts: ${[cx.nft ? "NFT collection live" : "", cx.airdrop ? "airdrop live" : "", cx.vesting?.length ? `${cx.vesting.length} token lock(s) live` : "", cx.custom?.length ? `custom contracts live: ${cx.custom.map((c) => c.name).join(", ")}` : ""].filter(Boolean).join("; ") || "none deployed"}.`,
    `- Published: ${project.site ? `yes, at ${project.site.slug}` : "no"}.`,
    `- Backend: ${cloud ? [cloud.ai.enabled ? "AI agent on" : "AI agent off", cloud.league?.enabled ? "trading league on" : "trading league off", cloud.collections.length ? `collections: ${cloud.collections.map((c) => c.name).join(", ")}` : "no data collections"].join("; ") : "not set up"}.`,
    `- Pages: ${Object.keys(files).filter((n) => n.endsWith(".html")).join(", ") || "none"}.`,
    `- Pages that still show a "not live yet" or "coming soon" state: ${waiting.join(", ") || "none found"}.`,
    `- Not built, by the project's own account: ${(project.dna.technical.outOfScope ?? []).slice(0, 6).join("; ") || "nothing listed"}.`].join("\n");
  const calls: ModelCall[] = [], startedAt = Date.now(); let ok = false;
  try {
    if (body.data.mode === "next" && !WEB3) {
      /* Promis is a game studio: the Game Director reads the game itself (a free audit of its files) and the Game DNA, and names
         the content that would make it one of the best of its kind. Every step is a change Promis builds from one click. */
      const st = await readStatus(project.id).catch(() => null), made = st ? Object.values(st.models).filter((m) => m.state === "done").length : 0, cfg = await getSettings();
      /* the models listed in game.js are made by Promis on its own, so a model still on its way is never a step: it is counted as coming */
      const man = readManifest(files[Object.keys(files).find((k) => /(^|\/)game\.js$/.test(k)) ?? ""]), prog = man && st ? progress(man, st) : null;
      const open = cfg.models3d === "all" || (cfg.models3d === "team" && (await isAdmin().catch(() => ({ ok: false }))).ok);
      const coming = prog && open ? Math.max(0, prog.total - prog.done - prog.failed.length) : 0, lost = prog ? prog.failed.length : 0;
      const audit = auditGame(files, project.dna, made, coming);
      const cur = project.versions.find((v) => v.n === project.current), prices = cfg.prices, perCredit = cfg.usdPerCredit;
      const history = project.versions.slice(-6).map((v) => `- v${v.n}${v.n === project.current ? " (current)" : ""}: ${v.summary.slice(0, 120)}${v.step ? ` [from the step "${v.step}"]` : ""}${v.quality ? `, quality ${v.quality.score}` : ""}${v.playtest ? `, play-test problems ${playtestProblems(v.playtest).length}` : ""}`).join("\n");
      const r = await callTool<{ done?: string[]; missing?: string[]; suggestions: { title: string; problem: string; evidence?: string[]; instruction: string; hypothesis?: string; changes?: string[]; size?: string; models?: number }[] }>({
        system: GAME_DIRECTOR, user: `Game DNA:\n${dna}\n\nAUDIT OF THE GAME AS BUILT (read from its files, scores 0 to 100):\n${auditText(audit)}\n\nPLAY-TEST OF THE CURRENT VERSION (a bot played it in the creator's browser):\n${playtestText(cur?.playtest)}\n\nVERSION HISTORY:\n${history || "none"}\n\nOWN 3D MODELS: ${prog ? `${prog.done} of ${prog.total} made${coming ? `, ${coming} being made by Promis right now (they appear in the game by themselves: never a step)` : ""}${lost ? `, ${lost} could not be made and play with a stand-in` : ""}` : "none listed"}.\n\nPublished: ${project.site ? "yes" : "no"}.`, tool: GAME_NEXT_TOOL, maxTokens: 4000, meter: { label: "Game Director advice", sink: calls },
      });
      const sizeOf = (v: unknown) => (v === "small" || v === "large" ? v : "medium") as "small" | "medium" | "large";
      project.advice = { ...project.advice, audit, coming, next: (r.input.suggestions ?? []).slice(0, 5).map((s) => { const models = Math.max(0, Math.min(20, Math.round(Number(s.models) || 0))), size = sizeOf(s.size); return { title: String(s.title).slice(0, 60), why: String(s.problem ?? "").slice(0, 240), instruction: String(s.instruction).slice(0, 900), go: "build" as Go, how: [], evidence: howOf(s.evidence).slice(0, 4).map((x) => x.slice(0, 200)), hypothesis: String(s.hypothesis ?? "").slice(0, 240), changes: howOf(s.changes).slice(0, 5).map((x) => x.slice(0, 80)), size, models, cost: prices.change * (size === "large" ? 3 : size === "medium" ? 2 : 1) + (models ? modelsPrice(Array.from({ length: models }, () => ({})), prices.models, perCredit) : 0) }; }), ready: { done: howOf(r.input.done).map((x) => x.slice(0, 80)), missing: howOf(r.input.missing).map((x) => x.slice(0, 80)) }, at: new Date().toISOString() };
    } else if (body.data.mode === "next") {
      const market = await getSnapshot().then(getInsight).catch(() => null);
      const r = await callTool<{ done?: string[]; missing?: string[]; suggestions: { title: string; why: string; instruction: string; go?: string; how?: string[] }[] }>({
        system: `You are Promis's product strategist. The creator wants a product that really works, not a front end, and wants to keep building until it does. Recommend what to build next: four or five concrete steps in priority order.

THE ORDER, always:
1. FINISH. Anything on the site that does not work for real yet comes first: a section that shows an empty or "not live yet" state, sample or illustrative numbers, a form that leads nowhere, a page the navigation promises but that is thin. For each, name the step that makes it real. Read the project state below to see what is already live, and never suggest something that is.
2. MAKE THE PRODUCT ITSELF GREAT. This is where most of the list goes: at least three of the steps must be go "build" steps that make the core product deeper and better, so it can stand next to the best of its kind. Switching on a setting, a leaderboard, an agent or a Telegram bot is never more than one step in the whole list.
   - If the project has a game (a play page): think like the lead designer of a hit game and name what THIS game lacks. Choose from, and be specific to its world: a new region with its own look and landmarks (the engine has castle, market, station, ruins, tower, shrine, arena, and world looks aurora, isles, neon, sakura, space, golden); a boss with phases and its own mechanics; classes or builds that play differently (a caster, a hunter, a fighter); more spells with combos and effects; loot with rarity, gear that changes how you play, crafting; a longer quest line with choices; vehicles or mounts; harder enemies with distinct behaviour; a survival or wave mode; a multiplayer room; sound and feel. Then the web3 utility that makes the game matter onchain: items or skins as NFTs, a token earned by playing with real sinks (crafting, entry fees, upgrades), a prize pool contract for the leaderboard season, wager matches, token gated areas. Write each "instruction" as a full, concrete change request the builder can execute, with names and numbers.
   - If it is a crypto product: think like the founder of the category leader. Name the features that give the token and the product real utility and make people stay: a fair launch nobody can snipe, locked liquidity, a real pool, staking with a reason to hold, fee sharing, a dashboard with live data, governance with real powers, a points season, a referral contract. Prefer the ready made contracts when they fit.
2b. BUILD OUT. Then what the idea still lacks to be a complete product, using what works without a launched token: live tokenized stock data, the trading league, the AI agent, data collections, more pages, a game, a custom contract written and tested in the Contract Studio.
3. GROW. Always include exactly one step that makes the project bigger than it was asked to be: a second product inside the same world that fits this idea (a game set in its world, a trading league with seasons, a membership contract, a market terminal, a Telegram community with the agent in it). Say in "why" what it turns the project into.
4. LAUNCH LAST. Launching the token is public and cannot be undone, so it is never a step while anything under 1 or 2 is still open. Suggest it only when the project state shows the site is otherwise complete, and then as the last step in the list, never the first. Things that can only go live with a token address (staking, the airdrop claim, token locks, live price and holders of the project's own token) are prepared now and switched on right after launch: say plainly that they wait for the token, and do not send the creator to launch just to unblock them while other work remains.

${CAN}
For every step set go, and for every step that is not build give how: the steps in plain words, so that somebody who has never deployed a contract can follow them. "instruction" is never a sentence about what will happen later. Also report done and missing: the honest distance to launch ready, where launch ready means every section on the site is live and working. Use the market context if it helps, without promising outcomes.`,
        user: `Project DNA:\n${dna}\n\nPROJECT STATE:\n${state}\n\nMarket context (interpretation of live launch data, may be empty):\n${JSON.stringify(market)}`, tool: NEXT_TOOL, maxTokens: 3500, meter: { label: "Next phase advice", sink: calls },
      });
      project.advice = { ...project.advice, next: (r.input.suggestions ?? []).slice(0, 5).map((s) => ({ title: String(s.title).slice(0, 60), why: String(s.why).slice(0, 220), instruction: String(s.instruction).slice(0, 500), go: goOf(s.go), how: howOf(s.how) })), ready: { done: howOf(r.input.done).map((x) => x.slice(0, 80)), missing: howOf(r.input.missing).map((x) => x.slice(0, 80)) }, at: new Date().toISOString() };
    } else if (body.data.mode === "ask") {
      // The creator talks to Promis: it answers, and it acts. A change to the site is built, anything a wallet must sign is opened with the steps spelled out.
      const message = body.data.message ?? ""; if (!message) return NextResponse.json({ error: "Say what you need." }, { status: 400 });
      const recent = project.messages.slice(-8).map((m) => `${m.role === "user" ? "Creator" : "Promis"}: ${m.text.slice(0, 400)}`).join("\n");
      const r = await callTool<{ reply: string; go?: string; instruction?: string; how?: string[]; deploy?: unknown }>({
        system: !WEB3 ? GAME_ASK : `You are Promis, the builder working with this creator on their project. You think for yourself and you act. The creator wants a product where every part is live and working, and may not know how any of it is done: explain plainly, never assume knowledge of wallets or contracts, and never answer with only "open the tab".
Decide what the message needs:
- A change to the site or the game (new page, new section, fix, redesign, wiring something live into the pages): go "build" with the exact instruction. Promis will carry it out right away, so write the instruction completely and say in reply what you are building.
- Anything the creator's wallet signs is prepared right here as a card in the chat: staking, an NFT collection, a token lock, an airdrop, a custom contract, and the token launch. Fill deploy with concrete values for THIS project and set go to that place. The card shows the values (all editable), explains itself to beginners, shows the fee, the creator's wallet signs in the card, Promis checks the result onchain and then adds it to the site by itself. So the reply says what you propose and why those values, and how stays short: what the wallet will show and what happens after.
  - Staking, NFT collection, token lock: supply, price, limit per wallet and reserve that fit the idea; for a lock the name, cliff and length. Never invent a wallet address.
  - Airdrop: the list only from wallets and amounts the creator gave; otherwise leave it empty and say they paste it into the card.
  - Ready made contracts (free, instant, already tested): kind studio with blueprint when one fits exactly. fairlaunch is the launchpad sale nobody can snipe (one window, the same price for everyone, a cap per wallet, refunds if the minimum is missed); guardedtoken is a token with no trading before launch and a wallet limit for the first minutes; pool is a real liquidity pool for a token against ETH (0.3% fee to providers, no owner, the project can lock its own liquidity in it); tokenlock locks any token until a date (team or treasury tokens); also crowdfund, splitter and raffle. A complete fair token launch is these in order, one card per reply, each after the one before is deployed: guardedtoken, then fairlaunch for that token, then pool for that token (the owner names the pool on the token before launch, adds liquidity, locks it), then launch. Explain each step in one plain sentence. For a launchpad, a presale, anti sniping, anti bot or locked liquidity, always prefer these over writing a new contract. Say they are tested, not audited.
  - Custom contract (anything else: membership, vote, game economy, a vault): kind studio with request, a precise description of what it must do, who may do what, limits and edge cases. The card writes, compiles and tests it, then deploys it. Say it is AI written and not audited.
  - Token launch: kind token, only when the creator asks to launch or the project state shows everything else is live; name, ticker, a one or two sentence description and a tax of 0 unless asked. If parts of the site are still not live, prepare it anyway when asked, but say plainly what is still open and recommend finishing that first: the card shows the same warning.
  - If a token address is needed and the token is not launched, still prepare the card and say it waits for the token.
- Something the creator's wallet must sign or a switch in the Lab (launching the token, deploying staking, an NFT collection, an airdrop, a token lock, a custom contract, switching on the agent, the trading league, a Telegram bot, publishing): choose that place in go, and give how: every step in order in plain words, what to fill in for THIS project (propose concrete values: reward amount, period, supply, price), what the wallet will ask, and what happens after. If the step needs something that is missing (a token that is not launched), say so and what to do first.
- A question: answer it from the project state, with go "build" and no instruction.
If the creator asks for something not possible yet, say so in one sentence and offer the closest thing that is.
${CAN}`,
        user: `Project DNA:\n${dna}\n\nPROJECT STATE:\n${state}\n\nConversation so far:\n${recent}\n\nCreator: ${message}`, tool: ASK_TOOL, maxTokens: 2500, meter: { label: "Promis answer", sink: calls },
      });
      const how = howOf(r.input.how), go = goOf(r.input.go), instruction = go === "build" ? String(r.input.instruction ?? "").trim().slice(0, 900) : "";
      const card = cardOf(r.input.deploy, { name: project.dna?.identity.name ?? project.name, description: project.dna?.identity.description, token: project.token?.address ?? null, has: { staking: !!cx.staking, nft: !!cx.nft, vestings: cx.vesting?.length ?? 0, airdrop: !!cx.airdrop, studio: cx.custom?.length ?? 0 }, maxVestings: MAX_VESTINGS, maxStudio: MAX_CUSTOM }) ?? undefined;
      const text = `${String(r.input.reply ?? "").slice(0, 1200)}${how.length ? "\n" + how.map((x, i) => `${i + 1}. ${x}`).join("\n") : ""}`, now = new Date().toISOString();
      const said = [{ id: newId("msg"), role: "user" as const, text: message, at: now }, { id: newId("msg"), role: "core" as const, text, at: now, ...(card ? { card } : {}) }];
      const saved = await store.updateProject(project.id, project.ownerId, (p) => { p.messages.push(...said); });
      ok = true; if (g.price > 0) await store.updateAccount(g.account.id, (a) => { a.ledger = settle(a.ledger, chargeId, g.price, undefined, project.id); });
      return NextResponse.json({ messages: saved?.messages ?? [...project.messages, ...said], go, instruction, reply: text, card: card ?? null });
    } else {
      const r = await callTool<{ tagline: string; posts: { platform: string; text: string }[] }>({
        system: `You write launch communication for a crypto project in its own tone of voice (see toneOfVoice in the DNA). Write posts that build anticipation and community: the idea, the character, what is live, how to take part.
Hard rules: no price talk, no promises of profit, no "guaranteed", "safe", "100x" or similar, no financial advice, no fake partnerships, numbers or endorsements. Only state facts given to you.
If a contract address is given, include it verbatim in at least two posts and never alter it. If the token is not launched, write teasers and never invent an address or a date.`,
        user: `Project DNA:\n${dna}\n\n${token}`, tool: HYPE_TOOL, maxTokens: 4000, meter: { label: "Hype kit", sink: calls },
      });
      project.advice = { ...project.advice, hype: { tagline: String(r.input.tagline ?? "").slice(0, 80), posts: (r.input.posts ?? []).slice(0, 7).map((p) => ({ platform: p.platform === "telegram" ? "telegram" : "x", text: String(p.text).slice(0, 700) })) }, at: new Date().toISOString() };
    }
    await store.updateProject(project.id, project.ownerId, (p) => { p.advice = project.advice; });
    ok = true;
    if (g.price > 0) await store.updateAccount(g.account.id, (a) => { a.ledger = settle(a.ledger, chargeId, g.price, undefined, project.id); });
    return NextResponse.json({ advice: project.advice });
  } catch (e) {
    if (g.price > 0) await store.updateAccount(g.account.id, (a) => { a.ledger = refund(a.ledger, chargeId, project.id, "Advice failed, credits returned"); }).catch(() => {});
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
  finally { await recordUsage({ kind: body.data.mode === "hype" ? "advice-hype" : "advice-next", ok, startedAt, owner: project.ownerId, projectId: project.id, projectName: project.name, calls }); }
}
