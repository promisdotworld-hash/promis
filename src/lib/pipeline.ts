import { WEB3 } from "./web3";
import { capManifest, addModels } from "./game-models";
import { ARCADE_PATH, ARCADE_RUNTIME, usesArcade, designSpec, changeSpec, readSpec, gameJs, playHtml, gameCss } from "./arcade";
import type { GameSpec } from "@/game/spec";
import { ProjectDNA, DnaPatch, applyPatch } from "./dna";
import { applyEdits, looksLikeEdits, brokenFile, repairFiles } from "./edits";
export { applyEdits, looksLikeEdits, brokenFile, repairFiles };
import type { BuildEvent, Finding, AgentId } from "./events";
import { callTool, streamText, stripFences, hasModel, type ModelUsage } from "./anthropic";
import { fallbackDna, fallbackFiles } from "./fallback";
import { validateFiles, homeStub, isHomeStub, withSiteLinks } from "./validate";
import { creditsFor, type Pricing } from "./ledger";
import type { ProjectStaking, ProjectContracts } from "./contracts";
import { cleanSitemap, MAX_SITE_PAGES, GENRES, CAMERAS, type SitePage } from "./dna";
import { cloudActive, type CloudConfig } from "./cloud-public";
import type { ModelCall } from "./anthropic";
import { KIT_DOCS, KIT_CONFIG, KIT_CHAIN, KIT_RUNTIME, kitConfig } from "./kit";
import { drawWorld, worldBrief } from "./game-draw";
import { worldForDesign, type WorldDNA } from "./world-dna";
import { routeWorld } from "./world-router";
import { productionBrief, ProductionDNA } from "./production-dna";
import { productionFor } from "./production-dna";
const KIT_SYSTEMS = new Set(["sim", "fighters", "creatures", "platformer", "actors", "flight", "driving", "viewmodel", "melee", "mount"]);
/** The engine systems the planned world needs, said to the one writing the game. */
const systemsLine = (w: unknown) => { const sys = ((w as WorldDNA | undefined)?.play?.systems || []).filter((x) => KIT_SYSTEMS.has(x)); const name: Record<string, string> = { sim: "kit.sim for the whole economy", fighters: "kit.fighters for the fight rules", creatures: "kit.creatures for the creatures, party and battles", platformer: "kit.controller with feel \"platformer\"", actors: "kit.actors and kit.drive for every soldier, sniper, brute, raider and ally, with the cinematic look", flight: "kit.flyer over a shaped and painted kit.ground with kit.scatter forests and stage.daylight", driving: "kit.road graded into a shaped kit.ground, kit.car with kit.vehicle(\"sport\"), rivals on road.pilot, and ui.speedo with ui.radar as the minimap", viewmodel: "kit.controller in first person with kit.viewmodel for the weapon in hand, a magazine and a reserve, and ui.ammo, ui.crosshair and ui.hit", melee: "kit.melee for the sword (cuts, heavy blow, roll, guard, stamina) and kit.boss for any great foe (shown blows, stagger, phases), with ui.boss, ui.vitals and ui.number", mount: "kit.mount for the beast the hero rides and kit.controller with climb: true for ledges" }; return sys.length ? `\nTHIS GAME'S SYSTEMS (from its World DNA, binding): use ${sys.map((x) => name[x]).join(", ")}. They are tested: never write that logic yourself.\n` : ""; };
import { ENGINE_DOCS, ENGINE_PAGE_DOCS, ENGINE_PATH, ENGINE_RUNTIME, STYLE_GUIDE, usesEngine, isFree, KIT_GAME_DOCS, sharpArt } from "./engine";
import type { ProjectToken } from "./chain";
import { drawSeed, seedBrief, intensityOf, namingBrief, nameProblem, type CreativeSeed } from "./seed";

export interface BuildInput {
  prompt: string; instruction: string | null; // instruction = change request on an existing project
  /** Set when this change is one phase of a larger change split up earlier: the director does this phase only. */
  phase?: { goal: string; index: number; total: number } | null;
  dna: ProjectDNA | null; files: Record<string, string>;
  pricing: Pricing | null; reserved: number | null; signal: AbortSignal; token?: ProjectToken | null; staking?: ProjectStaking | null; contracts?: ProjectContracts | null; cloud?: CloudConfig | null; studioDocs?: string; // what the page writers are told about this project's Studio contracts
  calls?: ModelCall[]; // every provider request is appended here, including ones from a build that later fails
  recentSeeds?: Partial<CreativeSeed>[]; // what this owner's latest projects used, so the next draw differs
  takenNames?: string[]; // names of this owner's other projects, so a new one gets its own
  marketing?: boolean; // a game asks for its marketing site, docs and whitepaper (a paid step of its own)
}
export interface BuildResult { dna: ProjectDNA; files: Record<string, string>; findings: Finding[]; summary: string; usage: ModelUsage; mode: "model" | "fallback"; /** The phases still to do when a large change was split up: each one a request the creator can send as is. */ phases?: string[] }

type FileSpec = { path: string; agent: AgentId; title: string; max: number };
// Output is a real project tree, not a flat dump: index.html at the root, everything else under assets/.
const LOGO: FileSpec = { path: "assets/img/logo.svg", agent: "director", title: "Draw the identity mark", max: 3000 };
const HTML: FileSpec = { path: "index.html", agent: "engineer", title: "Write structure and content", max: 20000 };
const CSS: FileSpec = { path: "assets/css/styles.css", agent: "engineer", title: "Build the design system and layout", max: 22000 };
const SCENE: FileSpec = { path: "assets/js/scene.js", agent: "motion", title: "Build the signature visual", max: 20000 };
const JS: FileSpec = { path: "assets/js/script.js", agent: "engineer", title: "Add interaction and choreography", max: 9000 };
const GAME: FileSpec = { path: "assets/js/game.js", agent: "engineer", title: "Build the game", max: 28000 };
const PLAY: FileSpec = { path: "play.html", agent: "engineer", title: "Build the game page", max: 6000 };
const DOCS: FileSpec = { path: "docs.html", agent: "architect", title: "Write the docs and whitepaper", max: 15000 };
const GAMECSS: FileSpec = { path: "assets/css/game.css", agent: "engineer", title: "Style the game interface", max: 8000 };
const ALL_PATHS = [LOGO, HTML, CSS, SCENE, JS, PLAY, DOCS, GAMECSS, GAME].map((f) => f.path);
const GAME_FILES = new Set(["play.html", "game.css", "game.js"]);
const base = (p: string) => p.split("/").pop()!;
/** The production plan depends on what is being made. */
/**
 * A game ships as a real product: a marketing site (index.html), docs and whitepaper (docs.html) and the game itself (play.html).
 * Games built before that layout have the game in index.html: they keep their four files (legacy).
 */
export const isLegacyGame = (files: Record<string, string>) => !!files["index.html"] && !files["play.html"];
/**
 * A new game is the game alone: its mark, play.html, game.css and game.js. The marketing site, docs and whitepaper come later, when the
 * creator asks for them (and pays for them): until then index.html is a small fixed page that opens the game. site says whether they exist.
 */
export const filesFor = (kind: ProjectDNA["technical"]["kind"], legacy = false, site = true): FileSpec[] =>
  kind !== "game" ? [LOGO, HTML, CSS, SCENE, JS] : legacy ? [LOGO, HTML, CSS, GAME] : site ? [LOGO, HTML, PLAY, CSS, SCENE, JS, DOCS, GAMECSS, GAME] : [LOGO, PLAY, GAMECSS, GAME];
export const MARKETING_FILES = [HTML, CSS, SCENE, JS, DOCS];
/** Whether a game already has its marketing site: the docs page is written with it and only with it. */
export const hasGameSite = (files: Record<string, string>) => !!files["docs.html"] && !isHomeStub(files["index.html"]);
/** Pages beside the home page. A game has its own fixed pages (play, docs), so it has none of these. */
export const sitePages = (dna: ProjectDNA): SitePage[] => (dna.technical.kind === "game" ? [] : dna.structure.sitemap ?? []);
const pageSpec = (p: SitePage): FileSpec => ({ path: p.file, agent: "engineer", title: `Write the ${p.title || p.file} page`, max: isAppPage(p.file) ? 24000 : 16000 }); // the app is the largest page of a product
/** Everything this project consists of, in writing order: the mark, the home page, the other pages, then what styles and animates them. */
export function planFor(dna: ProjectDNA, legacy = false, site = true): FileSpec[] {
  const plan = filesFor(dna.technical.kind, legacy, site), extra = sitePages(dna).map(pageSpec);
  if (!extra.length) return plan;
  const i = plan.findIndex((f) => f.path === HTML.path);
  // More pages means more to style: the stylesheet gets room for them.
  return [...plan.slice(0, i + 1), ...extra, ...plan.slice(i + 1)].map((f) => (f.path === CSS.path ? { ...f, max: Math.min(32000, f.max + extra.length * 2500) } : f));
}
export const needsKit = (dna: ProjectDNA) => WEB3 && (dna.technical.kind === "onchain" || dna.technical.kind === "memecoin" || dna.technical.wallet);
/** Projects built before the folder layout keep their flat paths: match by file name. */
const locate = (spec: FileSpec, files: Record<string, string>): FileSpec => ({ ...spec, path: Object.keys(files).find((k) => base(k) === base(spec.path)) ?? spec.path });
const FILES = [LOGO, HTML, CSS, JS]; // dev fallback plan

/** Words that mean the request is a game, in English and Swedish, and the games people name. */
export const GAME_WORDS = /\b(games?|spel(et|en)?|gaming|rpg|mmo(rpg)?|platformer|shooter|fps|roguelike|roguelite|voxel|battle ?royale|fortnite|minecraft|roblox|stardew|farmville|mario ?kart|zelda|pok[eé]mon|valorant|overwatch|apex|pubg|warzone|gta|survival|tower defen[cs]e|racing|racer|kart|obby|platformspel|skjutspel|racingspel|bilspel)\b/i;

const DNA_SYSTEM = `You are two coordinated capabilities of Promis working as one: Product Architect and Creative Director.
Turn the request into Project DNA for a browser project that Promis builds as plain files (HTML, CSS, JavaScript).
Pages: index.html is always the home page. When the product is more than one page of content, add up to ${MAX_SITE_PAGES} more in structure.sitemap, each with file (lowercase, like "app.html", "markets.html", "mint.html", "claim.html", "stake.html", "league.html", "docs.html", "tokenomics.html"), title, purpose (one or two sentences: what a visitor does there) and sections. Think like a product team: the home page sells the idea and sends people onward; the working interface (a dashboard, a trading or staking view, a mint, a claim, a game of the league) lives on its own page; long explanations (docs, tokenomics, how it works) live on their own page. Put every feature on the ONE page where it belongs and nowhere else: no page is a dump of everything the platform can do. Use only the features this idea actually calls for. A simple landing or a meme site with one message needs no extra pages: leave sitemap empty. Every page costs the user time and money, so add one only when it earns its place. For a game leave sitemap empty (its pages are fixed).
${WEB3 ? `Choose technical.kind:
- "website" / "landing" / "webapp": ordinary sites and interfaces.
- "memecoin": a token community site. Design, character and humour matter most.
- "onchain": a protocol or product on Robinhood Chain (liquidity, trading, staking, analytics...). Precision and trust matter most.
- "game": a playable browser game. You invent the concept, mechanics, world and progression if the user did not. For a game, also set technical.gameStyle.
Set technical.wallet true whenever the project needs wallet connection or its own token: always for memecoin and onchain, and for a game by default (its site and game page get wallet connect and its token is launched later), unless the request says no crypto.
Onchain context: everything targets Robinhood Chain mainnet (chain id 4663). What is real today through the kit: wallet connect, live Uniswap v3 pools (pair, fee tier, TVL, price), ETH to token swaps through the Uniswap router, the project token's bonding curve (price, progress, buying). Build the product around these. Also real on the published site through the kit: live onchain prices, 24 hour change and recorded price charts for tokenized stocks (AAPL, AMD, AMZN, COIN, GME, GOOGL, META, MSFT, MSTR, NVDA, PLTR, TSLA), ETFs (GLD, QQQ, SPY), ETH, cbBTC and PONS, and the connected wallet's portfolio valued at those prices. So a stock dashboard, a watchlist, a portfolio tracker, a research or screener site, an index or basket explainer, or a site where an AI analyst talks about the market are all buildable with real data. The creator can also switch on, in the Cloud tab: an AI agent (optionally one that knows these live prices), stored data such as leaderboards and waitlists, and a trading league where visitors trade these tokens with pretend dollars at real prices. Plan for those when they fit the idea. Tested contract templates the creator can deploy later from the Contracts tab, each with real kit bindings and a designed "not live yet" state until then: staking (stake a token, earn rewards), an NFT collection with a paid mint and generated artwork, an airdrop with a claim page for a fixed list of wallets, and token locks or vesting that nobody can cancel. When the request is an NFT project, an airdrop or claim site, or a token with locked team tokens, plan those sections with these bindings. There is no sample data: anything else (volume, APR, deposits, custom pools, lending, bridges, a new chain, custom smart contracts) is out of scope and shown as an honest empty state. Promis gives wallet projects a tested kit for wallet connect and chain reads. The project's token is launched later by the creator from Promis through the Pons launchpad (fixed 1,000,000,000 supply, bonding curve), so plan the site for both states: before and after launch.` : `Promis builds games. technical.kind is always "game": a playable browser game. You invent the concept, mechanics, world and progression if the user did not, and set technical.gameStyle. If the request asks for something that is not a game (a website, a token, an app), make the best game built around that idea instead. technical.wallet is always false: Promis games have no wallets, tokens or crypto.
A game world is colourful and readable first: water looks like water (blues, teals, sea greens with light on it), the sky has colour, and the time of day is day, golden hour or dusk unless the request asks for night. Never plan a near-black or monochrome world, black water or a palette of one hue for a game unless the request asks for exactly that; a dark or night mood still keeps clear, lit colours for water, land and characters.
The "game" section is the Game DNA: the creative and technical memory every later change reads first. Fill every field concretely for THIS game: genre, concept, coreLoop (what the player does second to second and minute to minute), camera, controls for desktop and for touch, rules, objectives, progression, rewards, difficulty (the curve, in words and numbers), multiplayer (enabled, how many players, how they meet), audience, devices, monetization (what would fit this game without hurting players: rewarded ads, cosmetics, premium levels, or none yet), performance (what must stay fast on a mid range phone).`}
Design is the product. Every project must look like a different studio made it.
The request's own words about style come first. If it says clean, minimal, simple or professional, the design is clean: calm, conventional in structure, excellent in craft, and the art direction, signature concept and layout principles you write must say so. Strangeness is only for requests that ask for it.
- creative.signature: the ONE visual idea the site is built around, executed in code as its hero and echoed through the page. Choose the technique that fits this project, and vary it between projects: "three-scene" (real 3D objects, lighting, camera), "webgl-shader" (fullscreen fragment shader: fluid, metal, noise fields), "canvas-particles" (particle systems, flow fields), "css-3d" (perspective, layered depth, rotating solids), "kinetic-type" (typography as the animation), "optical-illusion" (moire, impossible geometry, anamorphic or parallax tricks), "scroll-cinema" (the page is a camera move driven by scroll), "generative-svg" (procedural drawings), "world-film" (a real 3D world built from the Promis model library, with a camera that travels between its places as the page scrolls: use it only when the design direction below says so). Write signature.concept as a concrete art brief: what is seen, how it moves, how it reacts to pointer and scroll.
- creative.colorMode: "monochrome" (one hue or pure black and white, hierarchy through scale and light), "duotone", or "color". Monochrome is a strong choice for precise, premium or technical brands. Loud colour suits playful ones. Decide from the project's character, not by habit.
- Art direction must be specific to THIS project's character and audience. Reject defaults: no purple gradients, no glowing cards, no three-column feature grid, no generic SaaS hero, no stock "futuristic" look unless the request truly calls for it.
- motionLanguage: describe the choreography (entrances, scroll behaviour, hover physics, pacing), not just "fade in".
Pick real font families available on Google Fonts, with sensible fallbacks. Palette text on background must reach 4.5:1 contrast.
A contract of the project's own (a vault, a crowdfund, a membership, a vote, a game economy, anything the tested templates do not cover) is not written during this build: the creator has it written and tested afterwards in the Contract Studio (Contracts tab), and then asks for it to be added to the site with real bindings. So when the idea needs one, plan its page and its interface now with an honest "not live yet" state, and say in technical.outOfScope that the contract comes from the Contract Studio. List in technical.outOfScope what cannot be real at all (price feeds, randomness, other protocols without an address, multiplayer servers, a chain of its own) and plan honest interface representations instead. Never pretend they work.
A game is delivered as a full product, like a real game studio would ship it: a marketing site (home) that sells the world, a docs and whitepaper page, and a separate page with the playable game. For a game: identity.requiredFunctionality lists the core mechanics and controls; structure.sections lists the game systems (world, player, enemies, items, progression, HUD) followed by the marketing site sections (for example hero, world, how it plays, economy, roadmap); structure.pages is ["home", "play", "docs"]. creative.signature is the hero visual of the marketing site and should feel like a window into the game world. When the request names a real game (Fortnite, Mario Kart, FarmVille, Minecraft, a Promis demo such as Spellshot), keep that game's format, loops and feel and make everything else original: the player must recognise the kind of game at once. identity.description opens with one plain sentence a gamer would use for what the game is ("A <setting> <kind of game> where...", with this request's own setting and kind). Never turn a requested game into an abstract art concept.
${STYLE_GUIDE}
For a game on one of the four engine styles, identity.requiredFunctionality and the game systems name real content: the regions, the kinds of monster and the boss, the weapons, the spells, the people and the quest line.
Be concrete and brief. Record one or two key decisions with rationale.`;

const BACK = (site: boolean, what: string) => (site ? what : "There is no marketing site yet: no link to index.html or docs.html.");
const GAME_RULES = (shell: string, kit: boolean, site = true) => `This file is part of the playable browser game. It must be genuinely playable, not a mockup.
Required: a complete loop (start screen, play, fail or win, restart), keyboard controls and touch or pointer controls, a HUD, pause when the tab is hidden, a requestAnimationFrame loop using delta time, difficulty or progression that develops, and procedurally generated worlds or levels where it fits.
${shell}: a full viewport canvas (or a container for 3D), minimal overlays for start, HUD and game over, and exactly one h1 (the title on the start screen). assets/js/game.js: all game logic.${shell === "play.html" ? ` play.html links only assets/css/game.css (not styles.css) and loads only the game script${kit ? " after the two kit files" : ""}. ${BACK(site, "It has a small persistent link back to index.html and one to docs.html.")} assets/css/game.css styles only the game page: full viewport, no page scroll, overlays, HUD, touch controls, using the palette and typefaces from the Project DNA.` : " There is no script.js and no scene.js."}
2D games use Canvas 2D with art drawn in code. No image files.
3D or voxel games may import three.js as an ES module from https://unpkg.com/three@0.170.0/build/three.module.js and then ${shell} loads the game with <script type="module" src="assets/js/game.js"></script>. No other libraries.
${kit ? `Wallet: the start screen has <button data-promis="connect">Connect wallet</button>. Playing never requires a wallet. game.js may read window.Promis.account (address or null) and window.Promis.short(address) to show who is playing, and Promis.on(fn) to react when it changes. It sends no transactions.\n` : ""}Multiplayer servers, accounts, saving to a backend and onchain rewards do not exist in this build. Show them as "Coming later" if the concept needs them. Never fake them.
Size budget: game.js under 750 lines, ${shell} under 120 lines, ${shell === "play.html" ? "game.css under 220 lines" : "styles.css under 250 lines"}. A finished tight game beats a truncated ambitious one.`;

const ENGINE_RULES = (kit: boolean, full = true, site = true) => `This file is part of the playable browser game. It must be genuinely playable, not a mockup.
${full ? ENGINE_DOCS : ENGINE_PAGE_DOCS}
If the Project DNA has creative.seed.world, it is this game's drawn world: game.rules starts with its signature mechanic, and its form (world.shape), climate and look (art) are used wherever the request and the Game DNA leave them open.
${kit ? `Wallet: the start screen has <button data-promis="connect">Connect wallet</button> and play.html loads the two kit files before the game module. Playing never requires a wallet. game.js may read window.Promis.account (address or null) and window.Promis.short(address) to greet the player, and Promis.on(fn) to react when it changes. It sends no transactions.\n` : ""}play.html links only assets/css/game.css (not styles.css). ${BACK(site, "The start screen has a small link back to index.html and one to docs.html.")}`;

const FREE_RULES = (kit: boolean, site = true) => `This file is part of the playable browser game. It must be genuinely playable, not a mockup.
${KIT_GAME_DOCS}
If the Project DNA has creative.seed.world, it is this game's drawn world: game.rules starts with its signature mechanic, and its form (world.shape), climate and look (art) are used wherever the request and the Game DNA leave them open.
${kit ? `Wallet: the title screen has <button data-promis="connect">Connect wallet</button> (in play.html, or in the html of kit.hud screen) and play.html loads the two kit files before the game module. Playing never requires a wallet. game.js may read window.Promis.account (address or null) and window.Promis.short(address) to greet the player, and Promis.on(fn) to react when it changes. It sends no transactions.\n` : ""}play.html links only assets/css/game.css (not styles.css), ${site ? "has a small persistent link back to index.html and" : "has no link to index.html or docs.html (there is no marketing site yet), and has"} exactly one h1 (it may be visually hidden: the title screen is drawn by game.js).`;

const GAME_SITE_RULES = `This project is a game, shipped like a real studio ships one. index.html is NOT the game: it is the game's marketing site. The game runs on play.html and the docs live on docs.html.
index.html must sell the game: a hero built on the signature visual with the title, one line that makes people want to play and a dominant "Play now" link to play.html; the world and its tone; how it plays (the real mechanics and controls from the Project DNA, shown, not listed as cards); what makes it different; the economy and token if the project has a wallet; a roadmap; a closing call to play. The navigation links to play.html ("Play") and docs.html ("Docs").
Truth: describe only what the game on play.html actually does (identity.requiredFunctionality and the game systems in the Project DNA). A game on the Promis engine may be multiplayer: then say what it is (rooms of players who meet in the same world, fight together and chat, directly between their browsers) and not more: no persistent server world, no accounts, no trading. Holder perks are real when the game config has them: say what holding gives. Everything else (token rewards for playing, marketplaces, guilds, seasons) is roadmap and labelled as planned. No invented player counts, reviews, press quotes, partners, prize pools or dates.
assets/css/styles.css also styles docs.html, which is written at the same time by someone else, using exactly this structure: body class "doc-page"; the same header and footer markup as index.html; <div class="doc-layout"> containing <nav class="doc-nav" aria-label="Contents"> (a list of in-page links, sticky on wide screens, a horizontal scroller on narrow ones) and <article class="doc-body"> made of <section class="doc-section" id="..."> blocks with h2, h3, p, ul, ol, table, code, kbd, <div class="callout">, and <span class="status" data-status="live|building|planned">. Style every one of those so the docs read like part of the same world: comfortable measure, clear hierarchy, strong tables. On body.doc-page nothing may depend on data-reveal or on the scene.`;

const DOCS_RULES = (kit: boolean) => `You are writing docs.html: the game's documentation and whitepaper in one page. Clear, specific and honest, written for players and for people deciding whether to care about the project.
Structure, using exactly these class names because the stylesheet is written at the same time by someone else: <body class="doc-page">; copy the header and the footer markup from index.html exactly (same classes, same links); then <main><div class="doc-layout"><nav class="doc-nav" aria-label="Contents"><ul>in-page links</ul></nav><article class="doc-body">...</article></div></main>. The article has one h1 and then <section class="doc-section" id="..."> blocks with h2, h3, p, ul, ol, table, code, kbd, <div class="callout"> for important notes and <span class="status" data-status="live|building|planned"> labels. Do not use data-reveal on this page and add no other class names.
Head: link assets/css/styles.css, the same font links as index.html, and <script>document.documentElement.classList.add("js")</script>. Scripts at the end of body: ${kit ? "the two kit files, then " : ""}assets/js/script.js. No scene.js.
Sections, in this order: Overview (what the game is, in three sentences). How to play (controls for keyboard and touch in a table, the goal, how a run ends). World and systems (each real game system from the Project DNA, how it works, with numbers only where the design defines them). Progression. ${kit ? `Token and economy (the token launches later through the Pons launchpad on Robinhood Chain with a fixed supply of 1,000,000,000 on a bonding curve; show data-promis="token-address" and wrap live details in data-promis="launched" and the before state in data-promis="not-launched"; explain plainly that the token has no effect inside the game yet and what is planned). ` : ""}Roadmap (a table with a status label per item: only what the game on play.html does today is "live"). Technology (runs in the browser, what it is built with, what is not there yet). Risks and disclaimers (${kit ? "crypto assets are volatile, nothing here is financial advice, no promise of returns, " : ""}the game is in development and features may change). FAQ.
Truth: the game systems and controls come from the Project DNA. Never invent team members, investors, audits, partners, player numbers, token allocations, vesting schedules, yields or dates. If the design does not define something, say it is not decided yet.
Size budget: under 330 lines.`;

/** The product level: what every file must hold to so the result reads as one shipped product. */
const isAppPage = (file?: string) => !!file && /^(app|dashboard|terminal|console|trade|portfolio)\.html$/.test(file);
const PRODUCT_BAR = (path: string, inner: string | undefined, hasApp: boolean) => `
Product level (this outranks the two lines above about typography scale and composition):
- This is a product, so the interface is the design. Headlines are large and tight but not monumental (clamp around 2.6 to 4.6rem on the home hero), in the one grotesk, weight 500 to 600, tracking about -0.03em. Body 15 to 17 pixels. Small labels in the monospace, capitals, tracking 0.14em.
- One component system, defined once in the stylesheet and used by every page: .card, .pill (with tones is-positive, is-warning, is-negative, is-neutral, is-accent), .chip (the small rounded square that holds a line icon), .btn in three ranks (.btn-solid, .btn-tint, .btn-ghost), .field, .table, .tabs, .seg (segmented switch), .toggle, .skeleton, .empty, .eyebrow, .kv (label left, value right rows), .steps, .code. Radius, border, shadow and spacing come from custom properties so every component matches.
- Each home page section: an .eyebrow, a headline of two short lines, one or two lines of copy, then ONE real component that fits what the section says. No section is three equal cards with an icon, a title and a sentence. Vary the components from section to section.
- Line icons are inline SVG, 16 or 20 pixels, stroke 1.5, drawn consistently, always inside a .chip or beside a label. Never decorative.
- Token marks: wherever a token symbol appears, put <i class="tk" data-promis-logo="SYMBOL"></i> before it (inside a kit template leave the attribute empty and it takes the row's symbol). Pairs are two marks, the second overlapping the first by a third with a ring in the card colour. The stylesheet makes .tk a circle (24 to 36 pixels, border-radius 50%, display inline-grid, place-items center, white bold letter at 45 percent of its size, background-size cover).
- Numbers are in tabular figures. Small charts (sparklines, bars, a donut) are drawn by script.js on canvas or as SVG paths from real values only; with no data they show the empty state, never a made up curve.
- Loading and empty are designed: .skeleton blocks with a moving sheen in the shape of the content while the kit loads, and .empty (chip, one sentence, one action) when there is nothing.
- Hover and focus on everything interactive: cards lift, buttons respond, rows highlight, the focus ring is visible.
- The navigation: mark and name on the left, four to six links, on the right a quiet secondary action and the solid "Launch App" button${inner ? "" : " linking to app.html when that page exists"}. It turns into a blurred bar after the first scroll.
- Theme switch, only when the motion draw asks for one: a button with data-theme-toggle; script.js sets data-theme="light" or "dark" on the html element and remembers it in localStorage inside try and catch; the stylesheet defines both under html[data-theme].
${hasApp ? `- App contract, the same names in every file: the app page's body has the class app; the sidebar is .app-side with links <a href="#NAME" data-go="NAME">; the main area is .app-main with the top bar .app-top; each view is <section data-view="NAME">. script.js shows the view named in the URL hash (the first one when there is none) by setting the hidden attribute on the others, and marks the matching link with is-active and aria-current. The stylesheet styles all of these and turns .app-side into a bottom icon bar under 860 pixels.
` : ""}${isAppPage(inner) ? `- THIS PAGE IS THE APP, so it does not use the marketing header and footer of the other pages. It is an app shell: a fixed left sidebar (the mark and name, grouped navigation with small group labels, each item a line icon and a label, the network status and the wallet button at the bottom) and a main area with a top bar (a search field, status pills, the wallet). The sidebar items switch views inside this one page: each view is a section with data-view="name", only one is visible, the choice is kept in the URL hash, and script.js does the switching. Give it the views this product needs (an overview first, then one view per job), each opening with a page title, one line of context and then real panels: stat tiles with a small chart, the main tool, tables with token marks and pills, forms with a live summary beside them, step cards for getting started, a settings view listing the real network and contract addresses. Views whose feature is not live show a designed empty state, never numbers. Link back to index.html from the mark. This replaces the compact page header and the 320 line budget stated above: the budget for this file is 460 lines.` : ""}
`;

/** A story site: the scene is not written as 3D code. It is a world on the Promis engine, filmed. The model writes the world and the acts. */
export const isFilm = (dna: ProjectDNA) => dna.technical.kind !== "game" && dna.creative.signature?.technique === "world-film";
const FILM_SCENE_RULES = `You are writing the world of a story site. You do NOT write any 3D code. The world is built and filmed by the Promis engine, a fixed file at ${ENGINE_PATH} that you must not write or change: real 3D models from the Promis library (trees, rocks, houses, towers, castles, ruins), a hero figure with real animation, light, weather and water. You describe the world and the acts of the story, and the engine does the rest.
assets/js/scene.js is an ES module and this is its whole shape:
import { createGame } from "./promis-game.js";
createGame({ mount: "#scene", showcase: true, autostart: true, bare: true, multiplayer: null, title: "...", style: "adventure", seed: 1234,
  theme: { accent: "#rrggbb", panel: "#rrggbb", text: "#rrggbb" },
  world: { size: 192, relief: 0.9, time: "day", sky: ["#rrggbb", "#rrggbb"], particles: "...", look: "...", biomes: [ ... ], landmarks: [ ... ] },
  player: { name: "...", colors: { skin, body, legs, hair }, features: [ ... ] },
  story: { acts: [ { at: "landmarkId" }, ... ] } });
Nothing else goes in the file: no three.js, no canvas code, no event listeners.
- story.acts: one per act of the page, in order, 3 to 6 of them. Each is { at (the id of a landmark of this world), distance (how far the camera stands, 14 to 60), height (8 to 34), angle (degrees around the place, to choose the best side), light (1 full day, 0.55 golden dusk, 0.25 night) and warm (0 to 1, how warm the light is) }. Give every act a different place, and move the light through the story (for example day, golden, dusk, night) so each act has its own colour world.
- world.landmarks: one for every act, plus the village in the middle if no act uses it. Spread them over different biomes so the camera flies over changing land between acts. Types: "village", "ruins", "camp", "tower", "shrine", "portal", "arena", "castle", "market", "station".
- world.biomes: 2 to 4, each { id, name, ground, accent, cliff, trees: "oak" | "pine" | "palm" | "dead" | "twisted" | "sakura" | "mushroom" | "crystal" | "cactus" | "none", density (0 to 2), rocks (0 to 2) }. Their colours ARE the colour worlds of the acts: choose them from the Project DNA palette and the story.
- world.look: "" | "aurora" | "isles" (floating islands over a sea of clouds) | "neon" | "sakura" | "space" | "golden". world.particles: "none" | "fireflies" | "snow" | "ash" | "spores" | "embers" | "petals". world.sky: [top colour, horizon colour].
- player: the traveller of the story. The engine draws the figure; colours and features ("cape", "hood", "hat", "pauldrons", "beard", "backpack") give it its character. Do not add weapons, skills, monsters, npcs, quests or shops: this is a film, not a game.
The engine moves the camera by itself from the scroll position of the element with the attribute data-story in index.html, and puts the class is-on on the element with data-act="N" while act N is on screen. You do not write that logic. Size budget: under 80 lines.`;
const FILM_PAGE_RULES = `
This site is a STORY told in a real 3D world, and the page is its film (this outranks the general rules about the hero above):
- index.html opens with <section class="story" data-story> and nothing before it except the header. Inside it, one sticky stage that fills the screen: <div class="story-stage"><div id="scene" aria-hidden="true"></div> ...the act texts... </div>. The section is as tall as the acts need (the stylesheet gives it height: calc(N * 160vh), N being the number of acts) so that scrolling moves the camera from place to place; the stage is position: sticky; top: 0; height: 100vh (100dvh where supported) and #scene fills it completely.
- Each act is <article class="act" data-act="0"> (then "1", "2"...), absolutely placed over the stage, holding a small act number and place name, one very large title and at most two short lines of story. NO boxes, cards or panels behind the text: it sits directly on the world, readable through a soft gradient scrim at that edge of the screen and a text shadow. Acts alternate sides (left bottom, right bottom, left top) so they never cover the middle of the picture, where the place and the traveller are.
- An act is hidden by default (opacity 0, a small offset) and shown when it has the class is-on, which the engine sets. The title of an act arriving animates in with weight (letters or lines from a mask), and leaves quickly. Write this in the stylesheet only: .act and .act.is-on. No script is needed for it and script.js must not set is-on.
- A thin progress line pinned at the bottom of the stage shows the journey: its fill is transform: scaleX(var(--story)) (the engine sets --story from 0 to 1 on the data-story element), with the act names under it.
- The engine draws a short "Loading the world" veil by itself. Do not build a preloader for the scene.
- After the story section the page continues normally (what this is, the call to action, the footer) on a calm background from the palette.
- Scripts at the end of body: kit files if present, then <script type="module" src="assets/js/scene.js"></script>, then <script src="assets/js/script.js"></script>.
- On a phone the acts sit at the bottom of the stage, full width, with smaller titles.
`;

const SCENE_RULES = `You are writing the signature visual of the site: the piece people remember. Execute creative.signature from the Project DNA with real craft.
Contract: an ES module that mounts itself into the element with id "scene" (a canvas, or a container you fill), sized by CSS. index.html loads it with <script type="module" src="assets/js/scene.js"></script>.
For technique "three-scene" or "webgl-shader" you may import three.js from https://unpkg.com/three@0.170.0/build/three.module.js. Other techniques use Canvas 2D, SVG or DOM with CSS transforms. No other libraries.
Craft kit for three.js scenes (use what the concept needs, with only the one import above):
- Studio light with no extra files: build a small separate THREE.Scene of a dark box with a few bright emissive panels (one large soft key above, a rim strip behind, a low fill), run it through new THREE.PMREMGenerator(renderer).fromScene(thatScene, 0.04).texture and set it as scene.environment. That is what makes surfaces look expensive. Add one directional light that casts PCFSoft shadows onto a THREE.ShadowMaterial ground. Use ACESFilmicToneMapping and SRGBColorSpace.
- Materials: MeshPhysicalMaterial with clearcoat for glossy plastic and lacquer, low roughness with metalness 1 for chrome, transmission with thickness for glass. Two or three materials for the whole scene, in the palette.
- Objects have design: build them from primitives joined with care (crossed capsules, tori, rounded boxes made of a box and cylinders, lathe profiles, extruded shapes with bevels), with consistent proportions. Never bare default cubes and spheres.
- Weight: for a pile of objects, give each a position, velocity and radius; every frame pull them gently toward the centre, push overlapping pairs apart, let an invisible sphere under the pointer shove them, damp the velocity, and add a little spin. Twenty to forty objects is enough.
- A journey: put the camera on a THREE.CatmullRomCurve3 and move it by the damped scroll progress of the section; build the tunnel from one InstancedMesh; change fog, background and light colours between chapters by lerping; let large words be HTML that scales up with the scroll until the camera seems to pass through a letter.
- A ribbon: a TubeGeometry along a curve whose draw range follows the scroll, or one thick rounded path stroke across the page whose dash offset follows the scroll.
- Panels that bend: a subdivided plane whose vertices are pushed along z by a sine of their x, scaled by the scroll speed, easing back to flat.
- Flat stickers in 3D: draw each shape on a small canvas with a thick white outline, use it as a texture on a plane that always faces the camera, and let them drift with the same weight rules.
- Light in the dark: one hue for everything that glows. Objects use an emissive colour, each with a soft additive sprite behind it as its halo; exponential fog in the background colour gives depth; still water is a dark plane with a faint mirrored copy of the object under it, stretched and rippled by a sine on its vertices; streams of light are many thin line strips laid over the terrain whose bright segment travels along them; terrain is a subdivided plane displaced by a few layered sines; a city is one InstancedMesh of small lit boxes.
- Toon and ink: MeshToonMaterial with a gradientMap made from a three or four pixel DataTexture with NearestFilter, flat colours from the palette, no environment map; the ink line is a copy of each mesh scaled up about three percent with a black BackSide MeshBasicMaterial. Backgrounds are flat colour. Each chapter swaps the whole palette.
- A map to explore: draw the network on a canvas (roads or routes as soft glowing strokes in two passes, a wide faint one and a thin bright one), pan by dragging and zoom with the wheel with damping, and place HTML markers and cards on top from the same transform.
- Iridescent glass and chrome: MeshPhysicalMaterial with iridescence 1 and a thickness range for the oil slick sheen, transmission with thickness and a little roughness for glass, metalness 1 with roughness near 0.1 for chrome; they only look right with the studio environment above. An emblem is a torus or an extruded mark with a bevel, turning slowly.
- Particle clouds: one THREE.Points of thirty to sixty thousand points with additive blending and size attenuation, positions shaped into clouds, columns or a ring by layered sines, colours varied along the shape between two or three palette hues, the whole thing drifting and swirling slowly and parting around the pointer.
- Soft architecture: arches are an extruded rectangle with an arched hole, stairs are stacked boxes, all in matte materials of nearly the same pale tone; light them with a hemisphere light plus one warm directional light with soft shadows; water is a plane with low roughness and a slow ripple.
- Panels in space: content panels are HTML with a blurred translucent background and a bright hairline edge, positioned each frame from a point in the 3D scene and tilted with CSS, so text stays sharp. While the page moves, cards may bulge (a small perspective rotation and scale from the scroll speed) and ease back to flat.
- Chapters: the scene exposes one function that takes the chapter index and a 0 to 1 progress, and script.js or the scene itself calls it from the scroll position, so text, rail and scene always agree.
- Finish: a soft vignette and fine grain as CSS overlays above the canvas, damped pointer parallax on the camera, an entrance where the objects fall or assemble into place.
If creative.seed.intensity is "product", the scene is the product's own interface set in space, exactly as creative.seed.movement and creative.signature describe it. Build it from real HTML elements you create inside #scene: cards with a header row (icon chip, title, status pill), labelled values in tabular figures, small controls, token marks (an element with data-promis-logo="SYMBOL", which the kit paints), a primary action. Give the stage perspective and transform-style preserve-3d, place each card with translate3d and rotate, add contact shadows, and let the whole stage lean toward the pointer and settle. Connectors between cards are thin paths on one absolutely positioned SVG or canvas layer under the cards, drawn on entry, with a small light travelling along them. Where the technique is three-scene, the central object is real three.js geometry with light and material, and the cards are HTML pinned to points of that 3D space each frame. Where it is scroll-cinema, the stage is sticky and the scene moves through its chapters with the scroll position of the hero section. Idle motion never stops and never distracts: slow bobbing at different rhythms, a highlight that travels the flow. Write the styles the scene needs into a style element you add yourself, with class names that start with "sc-", using the palette variables of the stylesheet. Values that are examples are few and plausible, and you add a small caption "Illustrative interface" at the bottom edge of the scene. On a narrow screen show the central card and at most two others, without overflow. No abstract blobs, no particle fog, no drawn pictures of an interface.
If creative.seed.intensity is "clean", the visual is ambient and elegant: slow, soft, low contrast against the background, with no recognisable objects or scenery, and it leaves the area behind the headline and text calm.
Craft: depth and parallax, physically plausible easing, light and material where 3D is used, reaction to pointer and to scroll position, an entrance that assembles rather than pops in. It must read as designed, not as a demo.
Engineering: handle resize, cap devicePixelRatio at 2, pause when offscreen or the tab is hidden, never block scrolling or text selection (pointer-events none unless interaction is the point), keep 60fps on a laptop.
Fallbacks: with prefers-reduced-motion render one beautiful still frame; if WebGL is unavailable, fail silently so the CSS background remains.
Use only the palette from the Project DNA. Size budget: under 420 lines.`;

const ENGINEER_SYSTEM = (path: string, dna: ProjectDNA, all: string[], studioDocs = "") => {
  const isGame = dna.technical.kind === "game";
  const legacy = isGame && !all.includes("play.html"); // older games: the game is index.html
  const site = !isGame || legacy || all.includes("docs.html"); // a new game has no marketing site until one is asked for
  const game = isGame && (legacy || GAME_FILES.has(base(path))); // this file belongs to the game itself
  const docs = isGame && !legacy && base(path) === "docs.html";
  const kit = needsKit(dna);
  const scene = path.endsWith("scene.js");
  const more = sitePages(dna), inner = more.find((p) => p.file === path);
  const siteMap = more.length ? `\nThis site has several pages, and each one has its own job:\n- index.html: the home page. It sells the idea, summarises, and sends people to the page where each thing lives.\n${more.map((p) => `- ${p.file} (${p.title}): ${p.purpose}${p.sections.length ? ` Sections: ${p.sections.join("; ")}.` : ""}`).join("\n")}\nRules for a site with several pages:\n- Every page has the same header with the logo and one navigation that links to every page by its file name, in this order, with the current page marked by the class is-active and aria-current="page". Same footer everywhere.\n- Every page loads assets/css/styles.css and assets/js/script.js and has the same head setup (fonts, the js class script). script.js runs on every page, so it checks that an element exists before using it.\n- A feature lives on one page only. The home page may tease it with a sentence and a link, but never repeats the working interface of another page.\n- The stylesheet styles all pages. Shared pieces (header, nav, buttons, cards, tables, forms, footer) are written once and reused.\n` : "";
  return `You are the ${scene ? "Motion Design" : "Engineering"} capability of Promis. You write one file of a browser project: ${path}.
Output ONLY the raw contents of ${path}. No markdown fences. No commentary before or after.
Project files are exactly: ${all.join(", ")}. ${site ? "index.html is at the root and links every other file by its relative path exactly as listed." : "play.html is the game's page and links the files it uses by their relative paths exactly as listed (index.html is a fixed page that only opens play.html: do not link it)."}
Allowed external resources: Google Fonts via a link tag, and three.js only where stated below. Nothing else. No frameworks, no other CDNs, no remote images (token marks are the one exception, and the kit loads them itself: you only write the element with data-promis-logo). Visuals are CSS, inline SVG, canvas or WebGL.
${siteMap}${inner ? `You are writing the page ${inner.file} ("${inner.title}"). Its job: ${inner.purpose}${inner.sections.length ? ` Its sections, in order: ${inner.sections.join("; ")}.` : ""}
This is an inner page, not a second home page: it opens with a compact page header (the page's h1 and one line of context) and goes straight to its content. It has no element with id "scene" and does not load assets/js/scene.js: the signature visual belongs to the home page. It may echo the art direction with CSS only. Reuse the class names of index.html for everything the pages share, and add new ones only for what is unique to this page. Size budget for this file: under 320 lines.
` : ""}Follow the Project DNA exactly: palette as CSS custom properties, the named typefaces, the layout principles, the motion language, the colour mode, the prohibited list. creative.seed is the design direction this project was drawn: follow it in this file. creative.seed.intensity says how far to go: "product" means a product company's own site and app (real interface components, one accent colour, exact structure); "clean" means calm, conventional structure and flawless craft (no themed metaphors, no fixed side rails or frames, no props); "bold" means distinctive but instantly understandable; "wild" means go all the way. Whatever the level, every piece of content must be reachable by normal scrolling and fully readable: the signature visual stays behind or beside the text, never over it, and text over the visual gets a calm surface or enough contrast.
${game || docs ? "" : `Design bar: this must look like the work of a top digital studio${dna.creative.seed?.intensity === "clean" ? ": clean, precise and calm" : ", and like nothing else Promis has made"}.
- The hero is built around the signature visual: index.html contains one full-bleed element with id "scene" (empty, aria-hidden) behind or beside monumental typography. Reserve its space in the layout; assets/js/scene.js fills it. Do not draw the signature visual yourself in HTML or CSS.
- Scripts go at the end of body in this order: kit files if present, then <script type="module" src="assets/js/scene.js"></script>, then <script src="assets/js/script.js"></script>. scene.js is an ES module that mounts into #scene on its own; script.js is a classic script and must not depend on it.
- Typography does the heavy lifting: an extreme scale between display and body, tight tracking on large type, deliberate line breaks.
- Composition: ${dna.creative.seed?.intensity === "clean" ? "a strict grid, consistent spacing, generous negative space, one idea per section. Nothing rotated, nothing overlapping." : "asymmetry, generous negative space, one idea per viewport. No rows of identical cards. Overlap only where nothing readable is covered."}
- Motion choreography in CSS and script.js: staggered scroll reveals, layered parallax, hover states with weight. Everything eases; nothing blinks.
- Real copy written for this project. Never lorem ipsum, never filler.
${dna.creative.seed?.intensity === "product" ? PRODUCT_BAR(path, inner?.file, all.some((p) => isAppPage(p))) : ""}
Shared contract. The stylesheet, the scene and the script are written at the same time by different hands, so every file follows these names exactly:
- index.html has <script>document.documentElement.classList.add("js")</script> in the head.
- Scroll reveal: elements carry the attribute data-reveal. The stylesheet hides them only as ".js [data-reveal]" and shows them as ".js [data-reveal].is-in". script.js adds the class is-in when an element enters the viewport, and to all of them immediately under reduced motion. Without JavaScript everything stays visible.
- The html element gets the class is-ready after load. Entrance animations key off it. Both js and is-ready sit on the html element itself, so write ".is-ready .title" or "html.js.is-ready .title", never ".js .is-ready .title" (that would match nothing).
- Other state classes: is-open (menus), is-active (current item), is-hot (hover emphasis). Use no other state class names.
- Scroll and pointer values are shared as CSS custom properties on the html element, set by script.js: --scroll (page progress 0 to 1), --px and --py (pointer position, -1 to 1).
`}Required: semantic landmarks, exactly one h1 per page, lang attribute, viewport meta, alt text, visible focus states, responsive from 360px up, media queries, a prefers-reduced-motion alternative.
Honesty: controls that would need a backend must not fake success. Mark them as preview in the interface.
${kit && !(isGame && !legacy && /\.css$|scene\.js$|game\.js$/.test(path)) ? `\n${KIT_DOCS}\n${studioDocs ? `\n${studioDocs}\n` : ""}` : ""}${game ? `\n${!legacy && isFree(dna.technical.gameStyle) ? FREE_RULES(kit, site) + systemsLine(dna.world) + productionLine(dna) : !legacy && usesEngine(dna.technical.gameStyle) ? ENGINE_RULES(kit, base(path) === "game.js", site) : GAME_RULES(legacy ? "index.html" : "play.html", kit, site)}\n` : docs ? `\n${DOCS_RULES(kit)}\n` : `${isGame ? `\n${GAME_SITE_RULES}\n` : ""}${scene ? `\n${isFilm(dna) ? FILM_SCENE_RULES : SCENE_RULES}\n` : `${isFilm(dna) && !inner ? FILM_PAGE_RULES : ""}Size budget: index.html under 380 lines, assets/css/styles.css under ${isGame ? 640 : Math.min(860, 520 + more.length * 70)} lines, assets/js/script.js under ${more.length ? 200 : 170} lines. A finished compact file beats a truncated ambitious one.\n`}`}Keep the file complete and closed.`;
};

/* the production spec of a game (Project DNA v2), when it has one */
const productionLine = (dna: ProjectDNA) => { const p = ProductionDNA.safeParse((dna as { production?: unknown }).production); return p.success && (dna as { production?: unknown }).production ? productionBrief(p.data) : ""; };

const GAME_DNA_SCHEMA = {
  type: "object", description: "Game DNA: the game's creative and technical memory.",
  required: ["genre", "concept", "coreLoop", "camera", "controls", "rules", "objectives", "progression", "rewards", "difficulty", "multiplayer", "audience", "devices", "monetization", "performance"],
  properties: {
    genre: { type: "string", enum: [...GENRES] }, concept: { type: "string" }, coreLoop: { type: "string" }, camera: { type: "string", enum: [...CAMERAS] },
    controls: { type: "object", required: ["desktop", "touch"], properties: { desktop: { type: "string" }, touch: { type: "string" } } },
    rules: { type: "array", items: { type: "string" } }, objectives: { type: "array", items: { type: "string" } },
    progression: { type: "string" }, rewards: { type: "string" }, difficulty: { type: "string" },
    multiplayer: { type: "object", required: ["enabled", "players", "notes"], properties: { enabled: { type: "boolean" }, players: { type: "integer" }, notes: { type: "string" } } },
    audience: { type: "string" }, devices: { type: "array", items: { type: "string", enum: ["desktop", "mobile", "tablet"] } },
    monetization: { type: "string" }, performance: { type: "string" },
  },
};

const DNA_TOOL = {
  name: "define_project_dna", description: "Record the structured Project DNA.",
  input_schema: {
    type: "object", required: ["identity", "creative", "technical", "structure", "decisions", ...(WEB3 ? [] : ["game"])],
    properties: {
      game: GAME_DNA_SCHEMA,
      identity: { type: "object", required: ["name", "description", "audience", "valueProposition", "goals", "requiredFunctionality"], properties: { name: { type: "string" }, description: { type: "string" }, audience: { type: "string" }, valueProposition: { type: "string" }, goals: { type: "array", items: { type: "string" } }, requiredFunctionality: { type: "array", items: { type: "string" } } } },
      creative: { type: "object", required: ["artDirection", "toneOfVoice", "palette", "typography", "layoutPrinciples", "motionLanguage", "prohibited", "signature", "colorMode"], properties: {
        artDirection: { type: "string" }, toneOfVoice: { type: "string" },
        palette: { type: "object", required: ["background", "surface", "text", "muted", "accent"], properties: { background: { type: "string", description: "#RRGGBB" }, surface: { type: "string" }, text: { type: "string" }, muted: { type: "string" }, accent: { type: "string" } } },
        typography: { type: "object", required: ["display", "body", "notes"], properties: { display: { type: "string", description: "CSS font-family value" }, body: { type: "string" }, notes: { type: "string" } } },
        layoutPrinciples: { type: "array", items: { type: "string" } }, motionLanguage: { type: "string" }, prohibited: { type: "array", items: { type: "string" } },
        signature: { type: "object", required: ["technique", "concept"], properties: { technique: { type: "string", enum: ["three-scene", "webgl-shader", "canvas-particles", "css-3d", "kinetic-type", "optical-illusion", "scroll-cinema", "generative-svg", "world-film"] }, concept: { type: "string" } } },
        colorMode: { type: "string", enum: ["monochrome", "duotone", "color"] } } },
      technical: { type: "object", required: ["kind", "wallet", "integrations", "outOfScope"], properties: { kind: { type: "string", enum: WEB3 ? ["website", "landing", "webapp", "onchain", "memecoin", "game"] : ["game"] }, gameStyle: { type: "string", enum: ["voxel", "adventure", "classic", "retro", "shooter", "city", "free", "arcade2d", "custom"] }, wallet: { type: "boolean" }, integrations: { type: "array", items: { type: "string" } }, outOfScope: { type: "array", items: { type: "string" } } } },
      structure: { type: "object", required: ["pages", "sections"], properties: { pages: { type: "array", items: { type: "string" } }, sections: { type: "array", items: { type: "string" }, description: "Sections of the home page." }, sitemap: { type: "array", description: "Pages beside index.html. Empty for a one page site.", items: { type: "object", required: ["file", "title", "purpose", "sections"], properties: { file: { type: "string", description: "lowercase file name ending in .html" }, title: { type: "string" }, purpose: { type: "string" }, sections: { type: "array", items: { type: "string" } } } } } } },
      decisions: { type: "array", items: { type: "object", required: ["decision", "rationale"], properties: { decision: { type: "string" }, rationale: { type: "string" } } } },
    },
  },
};

const changeTool = (paths: string[]) => ({
  name: "plan_change", description: "Plan a targeted change to an existing project.",
  input_schema: {
    type: "object", required: ["reply", "summary", "files", "fileInstructions"],
    properties: {
      reply: { type: "string", description: "One or two sentences to the user describing what will change." },
      summary: { type: "string", description: "Short version label, under 80 characters." },
      files: { type: "array", items: { type: "string", enum: paths }, description: "Only the existing files that must change. Preserve everything else. Do not list a page you are adding in addPages." },
      addPages: { type: "array", description: "New pages to create, only when the request needs a page that does not exist yet. Usually empty.", items: { type: "object", required: ["file", "title", "purpose", "sections"], properties: { file: { type: "string", description: "lowercase file name ending in .html" }, title: { type: "string" }, purpose: { type: "string" }, sections: { type: "array", items: { type: "string" } } } } },
      fileInstructions: { type: "string", description: "Precise instructions for the engineer, per file. When the change is split into phases: phase 1 only." },
      newModels: { type: "array", description: "For a game with its own 3D models (a PROMIS_3D list in game.js): every NEW thing this change adds that the player sees (an object, building, monument, sign, logo, product, creature, character, vehicle, weapon). Each becomes a real generated 3D model right after the build, at any time, as many as needed. Never plan such things as shapes drawn in code. Empty when nothing new is seen.", items: { type: "object", required: ["id", "kind", "subject"], properties: { id: { type: "string", description: "lower case letters, digits and dashes, new and unique" }, kind: { type: "string", enum: ["building", "nature", "prop", "character", "creature", "vehicle", "weapon"] }, subject: { type: "string", description: "ONE object in plain words, 8 to 300 characters: what it is, its shape, colours and materials. A real brand, logo or product is described as the real thing (its real name and look), never as an invented stand-in." } } } },
      phases: { type: "array", items: { type: "string" }, description: "Only when the request is too large for one careful step: the phases after this one, in order, each a short request in the user's language that can be sent as is and leaves the game playable. 1 to 5 entries. Empty when this one step does the whole request." },
      gamePatch: { type: "object", description: "Only the Game DNA fields this change alters (rules, difficulty, multiplayer...). Omit when the game design does not change.", properties: GAME_DNA_SCHEMA.properties },
      creativePatch: { type: "object", description: "Only changed creative fields. Omit when the art direction does not change.", properties: {
        artDirection: { type: "string" }, toneOfVoice: { type: "string" }, motionLanguage: { type: "string" },
        palette: { type: "object", properties: { background: { type: "string" }, surface: { type: "string" }, text: { type: "string" }, muted: { type: "string" }, accent: { type: "string" } } },
        typography: { type: "object", properties: { display: { type: "string" }, body: { type: "string" }, notes: { type: "string" } } },
        layoutPrinciples: { type: "array", items: { type: "string" } }, prohibited: { type: "array", items: { type: "string" } },
        colorMode: { type: "string", enum: ["monochrome", "duotone", "color"] },
        signature: { type: "object", required: ["technique", "concept"], properties: { technique: { type: "string", enum: ["three-scene", "webgl-shader", "canvas-particles", "css-3d", "kinetic-type", "optical-illusion", "scroll-cinema", "generative-svg", "world-film"] }, concept: { type: "string" } } } } },
      decision: { type: "object", properties: { decision: { type: "string" }, rationale: { type: "string" } } },
    },
  },
});

/** Interleave several event streams as their events arrive. */
/** How a revision may be answered: only the parts that change. The whole file is still read, but only the difference is written, which is most of what a change costs. */
export const EDIT_RULES = `HOW TO ANSWER THIS REVISION. Choose one:
A) If the revision changes less than about half of the file, answer ONLY with edit blocks, nothing before, between or after them:
<<<<<<< SEARCH
(lines copied exactly from the current file, enough of them to be found in exactly one place)
=======
(what replaces them)
>>>>>>> REPLACE
Use as many blocks as needed, in the order they appear in the file. Each SEARCH must match the current file character for character and only once. To add something, search for the line next to it and repeat that line in the replacement. To delete, leave the replacement empty. Blocks must not overlap.
B) If the revision rewrites most of the file, answer with the complete new file as usual, with no edit blocks.`;
/** For a file too long to write again within one answer: edit blocks only, small ones, never the whole file. */
/** A change that adds something the player sees adds it as a generated 3D model, never as shapes drawn in code. */
export const NEW_MODELS_RULE = `NEW THINGS THE PLAYER SEES ARE NEW 3D MODELS. When this revision adds an object, building, monument, sign, logo, product, creature, character or vehicle, add it as a new entry to the PROMIS_3D list at the top of the file (id, kind and a plain subject that describes the real thing; there is no limit, the creator pays for each) and load it by its path assets/3d/<id>.glb: the platform then generates it as a real 3D model. Never build such a thing from three.js shapes in code (boxes, cylinders, spheres, cones, extrusions): shapes are only for effects (beams, rings, sparks, glow, water) and for invisible colliders.`;
export const EDIT_ONLY_RULES = `HOW TO ANSWER THIS REVISION. This file is too long to write out again, so answer ONLY with edit blocks, nothing before, between or after them:
<<<<<<< SEARCH
(lines copied exactly from the current file, enough of them to be found in exactly one place)
=======
(what replaces them)
>>>>>>> REPLACE
Keep every block short (under 80 lines) and change only what the revision needs. To add a large new part, add it in one block after a line you search for. Each SEARCH must match the current file character for character and only once. Blocks must not overlap. Never answer with the whole file.`;
async function* merge<T>(gens: AsyncGenerator<T>[]): AsyncGenerator<T> {
  const pending = new Map(gens.map((g, i) => [i, g.next().then((r) => ({ i, r }))]));
  while (pending.size) {
    const { i, r } = await Promise.race(pending.values());
    if (r.done) pending.delete(i); else { pending.set(i, gens[i].next().then((r2) => ({ i, r: r2 }))); yield r.value; }
  }
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const clip = (o: unknown) => JSON.stringify(o, (_k, v) => (typeof v === "string" ? v.slice(0, 600) : Array.isArray(v) ? v.slice(0, 14) : v));

export async function* runBuild(input: BuildInput): AsyncGenerator<BuildEvent, BuildResult> {
  const usage: ModelUsage = { inputTokens: 0, outputTokens: 0 };
  const sink = input.calls ?? [];
  const spent = () => (input.pricing ? creditsFor(input.pricing, usage.inputTokens, usage.outputTokens) : null);
  const add = (u: ModelUsage) => { usage.inputTokens += u.inputTokens + (u.cacheWriteTokens ?? 0) + (u.cacheReadTokens ?? 0); usage.outputTokens += u.outputTokens; };
  const usageEvent = (): BuildEvent => ({ type: "usage", usage: { ...usage, credits: spent() }, reserved: input.reserved });
  const guard = () => {
    if (input.signal.aborted) throw new Error("Build canceled");
    const s = spent();
    if (s != null && input.reserved != null && s >= input.reserved) throw new Error(`Budget reached (${s} of ${input.reserved} credits). Stopped before exceeding it.`);
  };

  // ---------- Dev fallback: no model credentials ----------
  if (!hasModel()) {
    yield { type: "mode", mode: "fallback" };
    yield { type: "phase", phase: "understanding" };
    yield { type: "message", text: input.instruction
      ? "No model provider is connected, so I cannot interpret this change. The dev fallback will re-roll the procedural art direction using your note as a seed. Set ANTHROPIC_API_KEY for real edits."
      : "No model provider is connected. I am running the dev fallback: a procedural generator that produces a real, running draft without interpreting your idea. Set ANTHROPIC_API_KEY for the real pipeline." };
    yield { type: "task", id: "dna", agent: "core", title: "Derive Project DNA procedurally", status: "active" };
    const dna = fallbackDna(input.prompt, input.instruction ?? "");
    if (input.dna) dna.revision = input.dna.revision + 1;
    yield { type: "dna", dna };
    yield { type: "task", id: "dna", agent: "core", title: "Derive Project DNA procedurally", status: "done" };
    yield { type: "phase", phase: "creating" };
    const files = fallbackFiles(dna);
    for (const f of FILES) {
      if (input.signal.aborted) throw new Error("Build canceled");
      yield { type: "task", id: f.path, agent: "core", title: `Write ${f.path}`, status: "active" };
      yield { type: "file", path: f.path, content: files[f.path], partial: false };
      yield { type: "task", id: f.path, agent: "core", title: `Write ${f.path}`, status: "done", detail: `${files[f.path].length} bytes` };
      await sleep(120); // lets the stream flush between files; not simulated work
    }
    yield { type: "phase", phase: "reviewing" };
    yield { type: "task", id: "validate", agent: "quality", title: "Run static checks", status: "active" };
    const findings = validateFiles(files, dna);
    for (const finding of findings) yield { type: "finding", finding };
    yield { type: "task", id: "validate", agent: "quality", title: "Run static checks", status: "done", detail: `${findings.filter((x) => x.severity !== "info").length} finding(s)` };
    yield usageEvent();
    return { dna, files, findings, summary: input.instruction ? "Procedural re-roll (dev fallback)" : "Procedural draft (dev fallback)", usage, mode: "fallback" };
  }

  // ---------- Model pipeline ----------
  yield { type: "mode", mode: "model" };
  yield { type: "phase", phase: "understanding" };
  let dna = input.dna;
  const files = { ...input.files };
  let targets: FileSpec[] = [];
  let fileInstructions = ""; let phases: string[] = [];
  let summary = "Initial build";

  if (!dna || !input.instruction) {
    yield { type: "task", id: "dna", agent: "architect", title: "Define Project DNA", status: "active" };
    const seed = drawSeed(input.recentSeeds, intensityOf(input.prompt), input.prompt); // the person's own words decide how far the design may go
    const isGameReq = GAME_WORDS.test(input.prompt); if (isGameReq) seed.world = drawWorld((input.recentSeeds ?? []).map((r) => r.world)); // a new game never repeats this creator's last ones
    let lastErr = "";
    for (let attempt = 0; attempt < 2 && !dna; attempt++) { // bounded: one retry on schema failure
      guard();
      const r = await callTool<Record<string, unknown>>({ system: DNA_SYSTEM, user: `Request:\n${input.prompt}\n\n${seedBrief(seed, isGameReq)}${seed.world ? `\n\n${worldBrief(seed.world)}` : ""}\n\n${namingBrief(input.takenNames)}${lastErr ? `\n\nYour previous output failed validation: ${lastErr}. Fix it. Send identity, creative, technical and structure as JSON objects with their own fields, never as text strings.` : ""}`, tool: DNA_TOOL, maxTokens: 6000, signal: input.signal, meter: { label: attempt ? "Project DNA (retry)" : "Project DNA", sink } });
      add(r.usage);
      const now = new Date().toISOString();
      const raw = r.input as { decisions?: { decision: string; rationale: string }[] };
      const parsed = ProjectDNA.safeParse({ ...r.input, schema: 1, revision: 0, decisions: (raw.decisions ?? []).map((d) => ({ ...d, at: now })) });
      const badName = parsed.success && attempt === 0 ? nameProblem(parsed.data.identity.name, input.prompt, input.takenNames) : null;
      if (parsed.success && !badName) dna = { ...parsed.data, creative: { ...parsed.data.creative, seed } }; else if (badName) lastErr = badName; else lastErr = parsed.error!.issues.slice(0, 4).map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    }
    if (!dna) { yield { type: "task", id: "dna", agent: "architect", title: "Define Project DNA", status: "failed", detail: lastErr }; throw new Error(`Project DNA failed validation twice: ${lastErr}`); }
    if (dna.technical.kind === "game") { /* World DNA and the engine router: the runtime follows what the game needs, not only the style the model named */
      const world = worldForDesign(dna, input.prompt), route = routeWorld({ ...world, play: { ...world.play, signature: "" } }), was = dna.technical.gameStyle;
      const kitNeeded = route.runtime === "kit3d" && world.play.systems.some((x) => KIT_SYSTEMS.has(x));
      const style = kitNeeded && was !== "free" && usesEngine(was) ? "free" : was;
      const prod = productionFor(dna, world, { ...route, runtime: style === "free" ? "kit3d" : route.runtime }, input.prompt); /* Project DNA v2: compiled look, movement profile, quality contract, production plan */
      dna = { ...dna, production: prod as unknown as Record<string, unknown>, world: { ...world, production: { runtime: style === "free" ? "kit3d" : route.runtime, template: style || "", source: "authored" } } as Record<string, unknown>, technical: { ...dna.technical, gameStyle: style },
        decisions: style !== was ? [...dna.decisions, { at: new Date().toISOString(), decision: `Built with the Promis Kit (free) instead of the ${was} template`, rationale: route.reasons.join(" ") }] : dna.decisions };
    }
    yield { type: "dna", dna };
    yield { type: "task", id: "dna", agent: "architect", title: "Define Project DNA", status: "done", detail: dna.identity.name };
    yield usageEvent();
    const oos = dna.technical.outOfScope;
    yield { type: "message", text: `Building ${dna.identity.name}. ${(dna.technical.kind === "game" ? dna.identity.description : dna.creative.artDirection).split(/(?<=\.)\s/)[0]}` }; /* a game is introduced by what the player does, not by its website */ /* what is left out of this phase is written in the project's docs, not read out in the chat */ void oos;
  } else if (input.marketing && dna.technical.kind === "game" && !isLegacyGame(files)) {
    // The creator asked for the game's marketing site: the five site files are written now, nothing is interpreted (and nothing else changes).
    targets = MARKETING_FILES.map((f) => locate(f, files)); summary = "Marketing site, docs and whitepaper";
    yield { type: "message", text: `Building the marketing site, docs and whitepaper for ${dna.identity.name}.` };
  } else {
    yield { type: "task", id: "change", agent: "director", title: "Interpret the change request", status: "active" };
    guard();
    const existing = [...new Set([...ALL_PATHS, ...sitePages(dna).map((p) => p.file)])];
    const r = await callTool<{ reply: string; summary: string; files: string[]; fileInstructions: string; phases?: unknown[]; newModels?: unknown[]; addPages?: unknown[]; creativePatch?: unknown; gamePatch?: Record<string, unknown>; decision?: { decision: string; rationale: string } }>({
      system: `You are Promis's Game Director, Creative Director and Product Architect. A project exists. If it has Game DNA (dna.game), read it first and keep every system the request does not mention exactly as it is; when the request changes the game's design, return gamePatch with only the changed fields. Interpret the user's change request and plan the smallest set of file changes that fully achieves it. If the project is a game with play.html: index.html, styles.css, scene.js and script.js are the marketing site, docs.html is the docs and whitepaper, and play.html, game.css and game.js are the game itself. Change only the side the request is about. A site can have several pages (listed in structure.sitemap of the Project DNA, each with its own job): change the page the request is about, and when the request needs a page that does not exist (for example "add a mint page", "put staking on its own page", or a new feature that deserves its own page instead of crowding the home page), describe it in addPages; then also list index.html and every other page whose navigation must link to it, and assets/css/styles.css to style it. A project can have at most ${MAX_SITE_PAGES} pages beside the home page. A change of art direction updates creativePatch and usually styles.css, often scene.js (the signature visual), sometimes logo.svg and script.js. Preserve application logic and content unless asked, and list a file only if its contents must really change. Keep creativePatch.colorMode and creativePatch.signature in step with the new direction. For wallet projects the onchain kit provides live Uniswap v3 pools, ETH to token swaps and the token's bonding curve: when asked to make things real or to remove sample data, replace invented figures with those kit bindings (usually index.html, styles.css and script.js). Hex colors are #RRGGBB.

NEW THINGS ARE GENERATED 3D MODELS. When a game with its own 3D models gets something new the player sees, list each one in newModels: it is added to the game's model list and generated as a real 3D model right after this build (at any time, not only in the first build, as many as the request needs). Tell game.js to load and place them by assets/3d/<id>.glb. Never plan them as three.js shapes. REAL BRANDS: when the creator names a real brand, logo or product (Coca-Cola, Bitcoin, Nike, a car make), use its real name and look; never invent a stand-in brand.

SIZE THE STEP. One step can change at most about 150 lines of a file over 50 KB (a long game.js), or rewrite a smaller file whole. When the request is larger than one careful step (a broad overhaul such as "make everything realistic", or several separate systems at once), split it into phases, the way a senior developer would: the most visible improvement first, each phase leaving the game playable and better. Plan only phase 1 in files and fileInstructions, list the later phases in phases, and say in reply that this is phase 1 of N and what comes next. Never cram a large request into one step: a step that tries too much fails and is paid for anyway.${input.phase ? `

THIS CHANGE IS PHASE ${input.phase.index} OF ${input.phase.total} of a larger plan the creator approved. The whole goal: "${input.phase.goal.slice(0, 600)}". Do this phase only, fully, and return no phases.` : ""}`,
      user: `Project DNA:\n${clip(dna)}\n\nCurrent files: ${Object.entries(files).map(([p, c]) => `${p} (${c.length} bytes)`).join(", ")}\n\nindex.html outline:\n${(files["index.html"] ?? "").replace(/\s+/g, " ").slice(0, 2500)}${sitePages(dna).filter((p) => files[p.file]).map((p) => `\n\n${p.file} outline:\n${files[p.file].replace(/<head[\s\S]*?<\/head>/i, "").replace(/\s+/g, " ").slice(0, 900)}`).join("")}${input.studioDocs ? `\n\n${input.studioDocs.split("\nHow to use them")[0]}` : ""}\n\nChange request:\n${input.instruction}`,
      tool: changeTool(existing), maxTokens: 5000, signal: input.signal, meter: { label: "Interpret change request", sink },
    });
    add(r.usage);
    const patch = DnaPatch.safeParse({ creative: r.input.creativePatch, game: r.input.gamePatch, decision: r.input.decision });
    if (patch.success && (patch.data.creative || patch.data.decision)) {
      try { dna = applyPatch(dna, patch.data); yield { type: "dna", dna }; } catch { yield { type: "finding", finding: { severity: "warn", criterion: "Brand coherence", message: "DNA patch failed validation and was not applied" } }; }
    }
    // New pages join the project's map first, so every file written in this change knows they exist.
    const d: ProjectDNA = dna, had = sitePages(d);
    const added = d.technical.kind === "game" ? [] : cleanSitemap(r.input.addPages ?? []).filter((p) => !(p.file in files) && !had.some((x) => x.file === p.file)).slice(0, Math.max(0, MAX_SITE_PAGES - had.length));
    if (added.length) { dna = { ...d, revision: d.revision + 1, structure: { ...d.structure, sitemap: [...sitePages(d), ...added] } }; yield { type: "dna", dna }; }
    const plan = planFor(dna, isLegacyGame(files), hasGameSite(files));
    const wanted = [...r.input.files.map(base), ...added.map((p) => p.file), ...(added.length ? ["index.html", "styles.css"] : [])];
    targets = plan.filter((f) => wanted.includes(base(f.path))).map((f) => locate(f, files));
    const lean = dna.technical.kind === "game" && !isLegacyGame(files) && !hasGameSite(files);
    if (!targets.length) targets = [locate(lean ? GAMECSS : CSS, files)];
    if (lean && wanted.some((w) => MARKETING_FILES.some((m) => base(m.path) === w))) yield { type: "message", text: "This game has no marketing site yet. Press Create marketing page to have the site, docs and whitepaper built." };
    fileInstructions = r.input.fileInstructions; summary = r.input.summary.slice(0, 80);
    { /* new things the player sees join the game's model list here, by the pipeline itself: the long list line is never left to an edit */
      const gk = Object.keys(files).find((k) => /(^|\/)game\.js$/.test(k)), asked = Array.isArray(r.input.newModels) ? r.input.newModels : [];
      if (gk && asked.length && /PROMIS_3D/.test(files[gk])) { const res = addModels(files[gk], asked); if (res.added.length) { files[gk] = res.code; yield { type: "file", path: gk, content: res.code, partial: false };
          fileInstructions += `\n\nNEW 3D MODELS. These were added to the PROMIS_3D list at the top of game.js and are generated as real 3D models right after this build: ${res.added.map((m) => `${m.id} (${m.kind}: ${m.subject})`).join("; ")}. Load each by its path assets/3d/<id>.glb and place it as asked. Do not edit the PROMIS_3D comment and never draw these with shapes.`;
          if (!targets.some((t) => base(t.path) === "game.js")) { const gt = planFor(dna, isLegacyGame(files), hasGameSite(files)).find((f) => base(f.path) === "game.js"); if (gt) targets.push(locate(gt, files)); }
          yield { type: "message", text: `New 3D models to make: ${res.added.map((m) => m.id).join(", ")}.` }; } } }
    if (!input.phase) phases = (Array.isArray(r.input.phases) ? r.input.phases : []).filter((x): x is string => typeof x === "string" && x.trim().length > 3).map((x) => x.trim().slice(0, 400)).slice(0, 5);
    if (input.phase && !summary.toLowerCase().startsWith("phase")) summary = `Phase ${input.phase.index}/${input.phase.total}: ${summary}`.slice(0, 80);
    else if (phases.length && !/^phase/i.test(summary)) summary = `Phase 1/${phases.length + 1}: ${summary}`.slice(0, 80);
    yield { type: "message", text: r.input.reply };
    yield { type: "task", id: "change", agent: "director", title: "Interpret the change request", status: "done", detail: targets.map((t) => t.path).join(", ") };
    yield usageEvent();
  }

  const legacy = dna.technical.kind === "game" && !!input.instruction && isLegacyGame(files);
  const site = dna.technical.kind !== "game" || legacy || hasGameSite(files) || !!input.marketing;
  if (!targets.length) targets = planFor(dna, legacy, site);
  if (!site && !files["index.html"]) { files["index.html"] = homeStub(dna.identity.name); yield { type: "file", path: "index.html", content: files["index.html"], partial: false }; }
  yield { type: "phase", phase: "planning" };
  // A project with a backend needs the kit on every page that talks to it.
  if ((cloudActive(input.cloud) || input.studioDocs) && !dna.technical.wallet) dna = { ...dna, technical: { ...dna.technical, wallet: true } };
  if (needsKit(dna)) { // fixed, tested files: installed and kept current, never generated
    const chainPath = Object.keys(files).find((k) => base(k) === "promis-chain.js") ?? KIT_CHAIN, cfgPath = Object.keys(files).find((k) => base(k) === "promis.config.js") ?? KIT_CONFIG;
    const cfg = kitConfig(input.token ?? null, input.contracts ?? input.staking ?? null, input.cloud ?? null);
    if (files[chainPath] !== KIT_RUNTIME || files[cfgPath] !== cfg) {
      const fresh = !files[chainPath];
      yield { type: "task", id: "kit", agent: "core", title: fresh ? "Install the Robinhood Chain kit" : "Update the Robinhood Chain kit", status: "active" };
      files[cfgPath] = cfg; files[chainPath] = KIT_RUNTIME;
      for (const k of [cfgPath, chainPath]) yield { type: "file", path: k, content: files[k], partial: false };
      yield { type: "task", id: "kit", agent: "core", title: fresh ? "Install the Robinhood Chain kit" : "Update the Robinhood Chain kit", status: "done", detail: "wallet, live pools, swap, token curve" };
    }
  }
  if (isFilm(dna) && files[ENGINE_PATH] !== ENGINE_RUNTIME) { // a story site films a world on the same engine
    yield { type: "task", id: "engine", agent: "core", title: "Install the world engine", status: "active" };
    files[ENGINE_PATH] = ENGINE_RUNTIME; yield { type: "file", path: ENGINE_PATH, content: ENGINE_RUNTIME, partial: false };
    yield { type: "task", id: "engine", agent: "core", title: "Install the world engine", status: "done", detail: "real 3D models, a camera on rails, acts driven by the scroll" };
  }
  if (dna.technical.kind === "game" && !legacy && usesEngine(dna.technical.gameStyle)) { // the game engine: a fixed, tested file, like the kit
    const enginePath = Object.keys(files).find((k) => base(k) === "promis-game.js") ?? ENGINE_PATH;
    if (files[enginePath] !== ENGINE_RUNTIME) {
      const fresh = !files[enginePath];
      yield { type: "task", id: "engine", agent: "core", title: fresh ? "Install the game engine" : "Update the game engine", status: "active" };
      files[enginePath] = ENGINE_RUNTIME; yield { type: "file", path: enginePath, content: ENGINE_RUNTIME, partial: false };
      yield { type: "task", id: "engine", agent: "core", title: fresh ? "Install the game engine" : "Update the game engine", status: "done", detail: `${dna.technical.gameStyle} style: world, characters, combat, spells, quests` };
    }
  }
  // A 2D game: the game is a validated spec (Promis Arcade), written by one structured call and checked by QA. play.html and game.css come from templates.
  const arcade2d = dna.technical.kind === "game" && !legacy && usesArcade(dna.technical.gameStyle);
  let arcadeSpec: GameSpec | null = arcade2d ? readSpec(Object.entries(files).find(([k]) => base(k) === "game.js")?.[1]) : null;
  if (arcade2d) {
    if (files[ARCADE_PATH] !== ARCADE_RUNTIME) {
      const fresh = !files[ARCADE_PATH];
      yield { type: "task", id: "arcade", agent: "core", title: fresh ? "Install Promis Arcade, the 2D engine" : "Update Promis Arcade", status: "active" };
      files[ARCADE_PATH] = ARCADE_RUNTIME; yield { type: "file", path: ARCADE_PATH, content: ARCADE_RUNTIME, partial: false };
      yield { type: "task", id: "arcade", agent: "core", title: fresh ? "Install Promis Arcade, the 2D engine" : "Update Promis Arcade", status: "done", detail: "movement, combat, enemies, spawning, power-ups, upgrades, touch controls" };
    }
    const touchesGame = !arcadeSpec || targets.some((t) => GAME_FILES.has(base(t.path)));
    if (touchesGame) {
      guard();
      yield { type: "task", id: "spec", agent: "engineer", title: arcadeSpec ? "Change the game spec" : "Design the game spec", status: "active" };
      const meter = { label: arcadeSpec ? "Game spec change" : "Game spec", sink };
      if (arcadeSpec && input.instruction) {
        const r = await changeSpec(arcadeSpec, dna, `${input.instruction}${fileInstructions ? `\n\nPlan from the director: ${fileInstructions}` : ""}`, { signal: input.signal, meter }); add(r.usage);
        arcadeSpec = r.spec;
        for (const a of r.applied.filter((x) => !x.ok)) yield { type: "finding", finding: { severity: "info", criterion: "Playability", message: `A requested change was not applied: ${a.note}`, file: "assets/js/game.js" } };
        for (const f of r.report.findings) yield { type: "finding", finding: { severity: f.level === "error" ? "warn" : f.level === "warn" ? "warn" : "info", criterion: "Playability", message: f.message, file: "assets/js/game.js" } };
        yield { type: "task", id: "spec", agent: "engineer", title: "Change the game spec", status: "done", detail: `${r.applied.filter((a) => a.ok).length} change(s), QA ${r.report.score}/100` };
      } else {
        const r = await designSpec(dna, input.prompt, { signal: input.signal, meter }); add(r.usage);
        arcadeSpec = r.spec;
        for (const f of r.report.findings) yield { type: "finding", finding: { severity: f.level === "error" ? "warn" : f.level === "warn" ? "warn" : "info", criterion: "Playability", message: f.message, file: "assets/js/game.js" } };
        yield { type: "task", id: "spec", agent: "engineer", title: "Design the game spec", status: "done", detail: `${arcadeSpec.mode}, ${arcadeSpec.entities.length} kinds of things, QA ${r.report.score}/100` };
      }
      yield usageEvent();
      for (const t of ["play.html", "game.css", "game.js"]) { const spec0 = planFor(dna, false, true).find((f) => base(f.path) === t); if (spec0 && !targets.some((x) => base(x.path) === t)) targets.push(locate(spec0, files)); }
    }
  }
  for (const f of targets) yield { type: "task", id: f.path, agent: f.agent, title: `${f.title} (${f.path})`, status: "queued" };

  yield { type: "phase", phase: "creating" };
  // Files written at the same time share most of their prompt (Project DNA, the request, the page they hang on).
  // The first one to start pays full price for that part and the provider caches it; the others wait for its first bytes and reuse it.
  const warm = new Map<string, Promise<void>>();
  async function* writeFile(f: FileSpec, extra: string, cacheable = false): AsyncGenerator<BuildEvent> {
    guard();
    yield { type: "task", id: f.path, agent: f.agent, title: `${f.title} (${f.path})`, status: "active" };
    if (arcade2d && arcadeSpec && GAME_FILES.has(base(f.path))) { // written from the validated spec: no model call, nothing to truncate
      const b = base(f.path);
      files[f.path] = b === "game.js" ? gameJs(arcadeSpec) : b === "play.html" ? playHtml(dna!.identity.name, arcadeSpec, site) : gameCss(arcadeSpec);
      yield { type: "file", path: f.path, content: files[f.path], partial: false };
      yield { type: "task", id: f.path, agent: f.agent, title: `${f.title} (${f.path})`, status: "done", detail: `${files[f.path].length} bytes, from the game spec` };
      return;
    }
    // In a game the site and the game are separate worlds: each file only sees (and pays for) the context it needs.
    const split = dna!.technical.kind === "game" && !legacy, mine = GAME_FILES.has(base(f.path));
    const relevant = (p: string) => !split || base(p) === "logo.svg" || base(p) === "promis.config.js" || (mine ? GAME_FILES.has(base(p)) : !GAME_FILES.has(base(p)) && !(base(f.path) !== "docs.html" && base(p) === "docs.html"));
    // A change only pays for the files it touches: those in full, plus the page this file hangs on (and the stylesheet when the page itself changes). The rest is sent as a short start so names stay consistent.
    const lean = !!input.instruction && !legacy && !/^(New creative draw|Redesign)/i.test(extra), touched = new Set(targets.map((t) => t.path));
    const kin = (p: string) => { const b = base(p), page = mine ? "play.html" : "index.html", css = mine ? "game.css" : "styles.css"; return b === page || b === "logo.svg" || b === "promis.config.js" || (/\.html$/.test(f.path) && b === css); };
    const others = Object.entries(files).filter(([p]) => p !== f.path && base(p) !== "promis-chain.js" && base(p) !== "promis-game.js" && relevant(p)).map(([p, c]) => { const full = !lean || touched.has(p) || kin(p); return `--- ${p}${full ? "" : " (start only, this file is not part of the change)"} ---\n${c.slice(0, full ? 14000 : 1200)}`; }).join("\n\n");
    const logo = base(f.path) === "logo.svg", dnaFor = logo ? { identity: dna!.identity, creative: dna!.creative } : dna; /* a logo needs the name and the look, not the pages, systems and sitemap */
    const context = `Project DNA:\n${JSON.stringify(dnaFor)}\n\nOriginal request:\n${input.prompt}${others ? `\n\nOther project files, already written. Stay consistent with their class names and structure:\n${others}` : ""}`;
    const current = files[f.path], editable = !!current && !!input.instruction && !legacy && current.length > 2500 && !/^(New creative draw|Redesign)/i.test(extra);
    /* a file whose full rewrite would not fit in one answer is only ever edited: a rewrite cut off by the token limit is a broken game */
    const big = current != null && current.length / 3.2 > f.max * 0.6; let retry = false;
    const taskOf = (edits: boolean) => `${current && input.instruction ? `Current ${f.path}, to be revised:\n${current}\n\n` : ""}${extra ? `Instructions for this revision:\n${extra}\n\n` : ""}${current && input.instruction && base(f.path) === "game.js" && /PROMIS_3D/.test(current) ? `${NEW_MODELS_RULE}\n\n` : ""}${edits ? `${big ? EDIT_ONLY_RULES : EDIT_RULES}${retry ? "\n\nYour last answer was too long or its blocks did not match the file. Answer again with fewer, shorter blocks: the most important part of the revision only." : ""}\n\nRevise ${f.path} now.` : `Write ${f.path} now.`}`;
    const shared = cacheable && context.length > 12000 ? context : undefined; // below that the provider does not cache at all
    const userOf = (edits: boolean) => (shared ? taskOf(edits) : `${context}\n\n${taskOf(edits)}`);
    let onFirst: (() => void) | undefined;
    if (shared) {
      const leader = warm.get(shared);
      if (leader) await Promise.race([leader, sleep(9000)]); // the cached prefix exists once the leader's response has started
      else { let done = () => {}; warm.set(shared, new Promise<void>((r) => { done = r; })); onFirst = done; }
      guard();
    }
    let r: Awaited<ReturnType<typeof streamText>> | null = null, text = "";
    for (const edits of editable ? (big ? [true, true] : [true, false]) : [false]) {
      let latest = "", sent = 0, finished = false, error: unknown = null;
      let result: Awaited<ReturnType<typeof streamText>> | null = null;
      const job = streamText({ system: ENGINEER_SYSTEM(f.path, dna!, [...new Set([...planFor(dna!, legacy, site).map((x) => locate(x, files).path), ...Object.keys(files)])], input.studioDocs ?? ""), user: userOf(edits), shared, onFirst, maxTokens: edits && big ? (retry ? 8000 : 16000) : f.max, signal: input.signal, meter: { label: extra.startsWith("Fix these validation errors") ? `Fix ${f.path}` : edits ? `${f.path} (edits)` : f.path, sink }, onDelta: (t) => { latest = t; } })
        .then((x) => { result = x; }).catch((e) => { error = e; }).finally(() => { finished = true; });
      while (!finished) {
        await Promise.race([job, sleep(1400)]);
        if (!finished && latest.length - sent > 400 && !latest.includes("<<<<<<<") && !brokenFile(f.path, latest, false)) { sent = latest.length; yield { type: "file", path: f.path, content: stripFences(latest), partial: true }; }
      }
      if (error) { yield { type: "task", id: f.path, agent: f.agent, title: `${f.title} (${f.path})`, status: "failed", detail: (error as Error).message }; throw error; }
      r = result!; add(r.usage);
      const patched = edits && !r.truncated ? applyEdits(current!, r.text) : null;
      if (patched != null && !brokenFile(f.path, patched)) { text = patched; break; } // edits that leave the script unparseable are not kept
      if ((!edits || !looksLikeEdits(r.text)) && !r.truncated && !brokenFile(f.path, stripFences(r.text))) { text = stripFences(r.text); break; } // a whole file came back, or this was the full write
      if (!edits && current != null && (r.truncated || brokenFile(f.path, stripFences(r.text)))) { text = current; break; } // a full write that is cut off or not the file keeps the file as it was
      onFirst = undefined; retry = true; // the edits did not apply cleanly: try again (smaller edits for a long file, the whole file for a short one)
    }
    if (!text && big && current != null) { yield { type: "task", id: f.path, agent: f.agent, title: `${f.title} (${f.path})`, status: "failed", detail: "the change was too large to make in one step" }; throw new Error(`This change was too large to make to ${base(f.path)} in one step, so nothing was changed. Ask for one part of it at a time.`); }
    if (!text) text = current ?? stripFences(r!.text); // nothing usable came back: the file stays as it was
    if (base(f.path) === "game.js") text = sharpArt(text, `${input.prompt} ${input.instruction ?? ""}`); // full quality unless a pixel game was asked for
    files[f.path] = text;
    yield { type: "file", path: f.path, content: files[f.path], partial: false };
    if (r!.truncated) yield { type: "finding", finding: { severity: "error", criterion: "Structure", message: "Output hit the token limit and may be truncated", file: f.path } };
    yield { type: "task", id: f.path, agent: f.agent, title: `${f.title} (${f.path})`, status: "done", detail: `${files[f.path].length} bytes` };
    yield usageEvent();
  }
  // index.html defines the structure everything else hangs on, so it is written first (after the mark).
  // Stylesheet, signature visual and scripts depend only on that structure, not on each other: they run in parallel.
  // The pages define structure (index.html for the site, play.html for the game): they are written first, together.
  // The other pages of a site follow the home page's header, navigation and class names, so they are written right after it, together.
  const logo = targets.filter((f) => base(f.path) === "logo.svg"), pages = targets.filter((f) => base(f.path) === "index.html" || base(f.path) === "play.html");
  const inner = targets.filter((f) => sitePages(dna!).some((p) => p.file === f.path));
  const rest = targets.filter((f) => !logo.includes(f) && !pages.includes(f) && !inner.includes(f));
  for (const f of logo) yield* writeFile(f, fileInstructions);
  yield* merge(pages.map((f) => writeFile(f, fileInstructions)));
  yield* merge(inner.map((f) => writeFile(f, fileInstructions, inner.length > 1)));
  yield* merge(rest.map((f) => writeFile(f, fileInstructions, rest.length > 1)));

  // Deterministic repair: js and is-ready are both on <html>, so a descendant selector between them can never match.
  for (const k of Object.keys(files)) if (k.endsWith(".css") && /\.js\s+\.is-ready/.test(files[k])) { files[k] = files[k].replace(/\.js\s+\.is-ready/g, ".js.is-ready"); yield { type: "file", path: k, content: files[k], partial: false }; }
  // Deterministic repair: a script that uses import or export must be loaded as a module.
  for (const page of Object.keys(files).filter((k) => k.endsWith(".html"))) {
    const fixed = files[page].replace(/<script\b([^>]*?)src=["'](?:\.\/)?([^"']+\.js)["']([^>]*)>/gi, (m, a, src, b) => (/^\s*(import|export)\s/m.test(files[src] ?? "") && !/type=/i.test(a + b) ? `<script type="module"${a}src="${src}"${b}>` : m));
    if (fixed !== files[page]) { files[page] = fixed; yield { type: "file", path: page, content: fixed, partial: false }; }
  }
  if (input.marketing && files["play.html"] && files["docs.html"] && !/href=["'](?:\.\/)?index\.html/i.test(files["play.html"])) { files["play.html"] = withSiteLinks(files["play.html"]); yield { type: "file", path: "play.html", content: files["play.html"], partial: false }; }
  if (!input.instruction) { /* a first build keeps to the standard: at most FIRST_MAX models of its own (the director is told 12 to 18) */
    const gk = Object.keys(files).find((k) => /(^|\/)game\.js$/.test(k)); if (gk) { const capped = capManifest(files[gk]); if (capped !== files[gk]) { files[gk] = capped; yield { type: "file", path: gk, content: capped, partial: false }; } } }
  /* house style: no long dashes in anything a player reads. A dash between words becomes a colon or a comma; a range like 5\u201310 stays. */
  for (const [k, v] of Object.entries(files)) { if (!/\.(html|js|css|json|md|txt)$/.test(k) || k === ENGINE_PATH || v === ENGINE_RUNTIME || v === KIT_RUNTIME) continue; const t = undash(v); if (t !== v) { files[k] = t; yield { type: "file", path: k, content: t, partial: false }; } }
  yield { type: "phase", phase: "reviewing" };
  yield { type: "task", id: "validate", agent: "quality", title: "Run static checks", status: "active" };
  let findings = validateFiles(files, dna);
  const errors = findings.filter((x) => x.severity === "error" && x.file);
  yield { type: "task", id: "validate", agent: "quality", title: "Run static checks", status: "done", detail: `${findings.filter((x) => x.severity !== "info").length} finding(s)` };
  if (errors.length) { // bounded refinement: exactly one corrective pass
    /* the errors are fixed before anyone sees them: only what remains after the fix is reported */
    const broken = planFor(dna, legacy, site).map((f) => locate(f, files)).filter((f) => errors.some((e) => e.file === f.path));
    input = { ...input, instruction: input.instruction ?? "Fix validation errors" };
    for (const f of broken) yield* writeFile(f, `Fix these validation errors and return the complete corrected file:\n${errors.filter((e) => e.file === f.path).map((e) => `- ${e.message}`).join("\n")}`);
    yield { type: "task", id: "revalidate", agent: "quality", title: "Re-run static checks after fixes", status: "active" };
    findings = validateFiles(files, dna);
    yield { type: "task", id: "revalidate", agent: "quality", title: "Re-run static checks after fixes", status: "done", detail: `${findings.filter((x) => x.severity === "error").length} error(s) remain` };
  }
  for (const finding of findings) yield { type: "finding", finding };
  return { dna, files, findings, summary, usage, mode: "model", ...(phases.length ? { phases } : {}) };
}

/** Takes long dashes out of generated text: "Vallumi \u2013 play" becomes "Vallumi: play", "fast \u2014 and cheap" becomes "fast, and cheap". */
export function undash(s: string): string {
  return s.replace(/(<title>[^<]*?)\s+[\u2013\u2014]\s+/g, "$1: ").replace(/\s*\u2014\s*/g, ", ").replace(/\s+\u2013\s+/g, ", ").replace(/,\s*,/g, ",");
}

