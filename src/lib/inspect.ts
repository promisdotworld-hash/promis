import type { Browser, Page } from "puppeteer-core";
import type { ProjectDNA } from "./dna";
import { composePreview, pagesOf } from "./validate";
import { launch, captureWith, type Shot } from "./shots";

/**
 * The inspector: opens a built project in a real browser on the server and tests it the way a careful person would.
 * Every page is scrolled through at desktop and phone width (script errors, text that never becomes visible, sideways scrolling),
 * links, images and the wallet button are checked, and a game on the Promis engine is played by a robot: it starts the game,
 * walks, and fights the weakest monster. Nothing here asks a model; it reports only what the browser saw.
 */
export interface PageCheck { page: string; errors: string[]; hidden: string[]; overflowX: number[]; links: string[]; images: number; wallet: boolean | null; checked: number }
export interface GameCheck { ran: boolean; kit?: boolean; frames?: number; note?: string; started?: boolean; moved?: number; monsters?: number; killed?: boolean | null; npcs?: number; quests?: number; warnings?: string[]; errors: string[] }
export interface Inspection { pages: PageCheck[]; game: GameCheck | null; shots: Shot[]; thumb: string | null; problems: string[]; ms: number }
type Prep = (page: Page) => Promise<void>; // tests use it to serve libraries locally
type Raw = { errors: string[]; hidden: string[]; overflowX: boolean; width: number; checked: number };

const NOISE = /Failed to load resource|favicon|net::ERR_|Download the React DevTools|WebGL: INVALID|GPU stall|swiftshader|Automatic fallback/i;
const clean = (e: string) => e.replace(/^Uncaught\s+/, "").replace(/^\w*Error:\s*/, "").trim();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function watch(page: Page) { const errs: string[] = []; page.on("pageerror", (e) => errs.push(String((e as Error).message || e).slice(0, 200))); page.on("console", (m) => { if (m.type() === "error" && !NOISE.test(m.text())) errs.push(m.text().slice(0, 200)); }); return errs; }

async function checkPage(browser: Browser, files: Record<string, string>, dna: ProjectDNA | null, name: string, width: number, deadline: number, prepare?: Prep): Promise<Omit<PageCheck, "page"> & { width: number }> {
  const page = await browser.newPage(), errs = await watch(page);
  try {
    if (prepare) await prepare(page);
    await page.setViewport({ width, height: width < 600 ? 844 : 800, deviceScaleFactor: 1 });
    await page.setContent(composePreview(files, { nonce: "srv", checkText: true }, name), { waitUntil: "load", timeout: 20000 }).catch(() => {});
    let raw: Raw | null = null; for (let t = Date.now(); Date.now() - t < Math.min(40000, Math.max(5000, deadline - Date.now())) && !raw; await sleep(400)) raw = await page.evaluate(() => (window as unknown as { __promisReview?: Raw }).__promisReview ?? null).catch(() => null); // the inspector leaves its report on the window
    const pages = new Set(pagesOf(files));
    const dom = await page.evaluate((list: string[], wantWallet: boolean) => {
      const links = [...document.querySelectorAll("a[href]")].map((a) => (a.getAttribute("href") || "").split("#")[0].split("?")[0].replace(/^\.\//, "")).filter((h) => /^[\w-]+\.html$/.test(h) && !list.includes(h));
      const images = [...document.images].filter((i) => i.complete && i.naturalWidth === 0 && !!i.getAttribute("src")).length;
      return { links: [...new Set(links)], images, wallet: wantWallet ? !!document.querySelector('[data-promis="connect"]') : null };
    }, [...pages], !!dna?.technical.wallet).catch(() => ({ links: [] as string[], images: 0, wallet: null }));
    return { width, errors: [...new Set([...(raw?.errors ?? []), ...errs].map(clean))].slice(0, 6), hidden: raw?.hidden ?? [], overflowX: raw?.overflowX ? [width] : [], checked: raw?.checked ?? 0, ...dom };
  } finally { await page.close().catch(() => {}); }
}

/** A game written on the Kit is its own program: there is no config to step through, so the robot plays it the way a person would. It waits for the
    game to draw, presses Play (the menu's first button) when there is one, then drives, steers, jumps, fires and uses for a few seconds of real time,
    and reports every script error the game threw and whether it ever drew a frame. A frame function that fails is logged by the Kit's loop
    ("[promis-kit] a frame function failed"), so a game that breaks while playing is caught even though it keeps drawing. */
async function playKit(browser: Browser, files: Record<string, string>, prepare?: Prep): Promise<GameCheck> {
  const page = await browser.newPage(), errs = await watch(page);
  try {
    if (prepare) await prepare(page);
    await page.setViewport({ width: 640, height: 400, deviceScaleFactor: 1 });
    await page.setContent(composePreview(files, undefined, "play.html"), { waitUntil: "load", timeout: 25000 }).catch(() => {});
    const webgl = await page.evaluate(() => { try { return !!document.createElement("canvas").getContext("webgl2"); } catch { return false; } }).catch(() => false);
    if (!webgl) return { ran: false, kit: true, note: "This server has no WebGL, so the game was not played.", errors: [] };
    /* frames are counted by the page itself, so a game that hangs before its first frame is told apart from one that is only slow to load */
    await page.evaluate(() => { const w = window as unknown as { __pkFrames: number }; w.__pkFrames = 0; const tick = () => { w.__pkFrames++; requestAnimationFrame(tick); }; requestAnimationFrame(tick); }).catch(() => {});
    let drawn = false; for (let t = Date.now(); Date.now() - t < 25000 && !drawn; await sleep(500)) drawn = await page.evaluate(() => !!document.querySelector("canvas") && (!!document.querySelector("[data-play]") || document.readyState === "complete")).catch(() => false);
    if (!drawn) return { ran: true, kit: true, started: false, note: "The game never put anything on the screen in 25 seconds: it is stuck while loading or failed before it began.", errors: [...new Set(errs)].slice(0, 6) };
    await sleep(1500); const hadPlay = await page.evaluate(() => { const b = document.querySelector("[data-play]") as HTMLElement | null; if (b) { b.click(); return true; } return false; }).catch(() => false);
    await sleep(800);
    const press = async (code: string, ms: number) => { await page.keyboard.down(code as never).catch(() => {}); await sleep(ms); await page.keyboard.up(code as never).catch(() => {}); };
    await page.mouse.move(320, 200).catch(() => {}); await page.mouse.click(320, 200).catch(() => {});
    await press("KeyW", 2500); await page.keyboard.down("KeyW" as never).catch(() => {}); await press("KeyD", 900); await press("KeyA", 900); await page.keyboard.up("KeyW" as never).catch(() => {});
    for (const k of ["Space", "KeyE", "KeyF", "ShiftLeft", "KeyR"]) await press(k, 250);
    await page.mouse.down().catch(() => {}); await sleep(400); await page.mouse.up().catch(() => {}); await page.mouse.move(420, 220, { steps: 6 }).catch(() => {});
    await press("KeyS", 800); await sleep(600);
    const frames = await page.evaluate(() => (window as unknown as { __pkFrames?: number }).__pkFrames ?? 0).catch(() => 0);
    return { ran: true, kit: true, started: true, frames, note: hadPlay ? undefined : "no Play button: the game was played from where it opens", errors: [...new Set(errs)].slice(0, 6) };
  } finally { await page.close().catch(() => {}); }
}

/** A robot plays the game for a moment: deterministic steps, so it does not depend on how fast the server draws. */
async function playGame(browser: Browser, files: Record<string, string>, prepare?: Prep): Promise<GameCheck> {
  const page = await browser.newPage(), errs = await watch(page);
  try {
    if (prepare) await prepare(page);
    await page.setViewport({ width: 640, height: 400, deviceScaleFactor: 1 });
    await page.setContent(composePreview(files, undefined, "play.html"), { waitUntil: "load", timeout: 25000 }).catch(() => {});
    const webgl = await page.evaluate(() => { try { return !!document.createElement("canvas").getContext("webgl2"); } catch { return false; } }).catch(() => false);
    if (!webgl) return { ran: false, note: "This server has no WebGL, so the game was not played.", errors: [] };
    let ready = false; for (let t = Date.now(); Date.now() - t < 20000 && !ready; await sleep(400)) ready = await page.evaluate(() => !!(window as unknown as { __pg?: unknown }).__pg || !!document.querySelector(".pg-err")).catch(() => false);
    const r = await page.evaluate(async () => {
      type G = { started: boolean; start: () => void; step: (dt: number) => void; player: { x: number; y: number; z: number; invuln: number; target: unknown; atk: number }; monsters: { alive: boolean; x: number; y: number; z: number; def: { boss: boolean; level: number; speed: number } }[]; npcs: unknown[]; config: { quests: object; view: string }; warnings: string[]; keys: Set<string>; cam: { yaw: number }; look: { yaw: number; pitch: number }; teleport: (x: number, z: number) => void; attack: () => void; world: { spawn: { x: number; z: number }; solid: (x: number, y: number, z: number) => boolean } };
      const g = (window as unknown as { __pg?: G }).__pg, err = document.querySelector(".pg-err");
      if (!g) return { ran: true, started: false, note: err ? `The game shows an error: ${(err.textContent || "").slice(0, 200)}` : "createGame was never called, or it failed before the game existed." };
      const play = document.querySelector("[data-play]") as HTMLElement | null; if (play) play.click(); else g.start(); await new Promise((r) => setTimeout(r, 300));
      if (!g.started) return { ran: true, started: false, note: "The game did not start when Play was pressed." };
      const P = g.player; P.invuln = 1e9; for (let i = 0; i < 8; i++) g.step(0.05);
      let moved = 0; for (const yaw of [Math.PI, 0, Math.PI / 2, -Math.PI / 2]) { g.teleport(g.world.spawn.x + 0.5, g.world.spawn.z + 3.2); g.cam.yaw = yaw; g.look.yaw = yaw; const x0 = P.x, z0 = P.z; g.keys.add("KeyW"); for (let i = 0; i < 30; i++) g.step(0.05); g.keys.delete("KeyW"); moved = Math.max(moved, Math.hypot(P.x - x0, P.z - z0)); if (moved > 3) break; }
      const foes = g.monsters.filter((m) => m.alive && !m.def.boss).sort((a, b) => a.def.level - b.def.level); let killed: boolean | null = null;
      if (foes.length) { const m = foes[0]; m.def.speed = 0; let ang = 0; for (; ang < 6.2; ang += 0.4) { let clear = true; for (let t = 0.6; t < 4; t += 0.4) if (g.world.solid(m.x + Math.sin(ang) * t, m.y + 1.4, m.z + Math.cos(ang) * t)) { clear = false; break; } if (clear) break; }
        for (let i = 0; i < 700 && m.alive; i++) { if (Math.hypot(m.x - P.x, m.z - P.z) > 3) g.teleport(m.x + Math.sin(ang) * 2.2, m.z + Math.cos(ang) * 2.2); P.target = m; g.look.yaw = Math.atan2(-(m.x - P.x), -(m.z - P.z)); g.look.pitch = Math.atan2(m.y + 0.8 - (P.y + 1.62), Math.hypot(m.x - P.x, m.z - P.z)); g.attack(); g.step(0.05); }
        killed = !m.alive; }
      return { ran: true, started: true, moved: +moved.toFixed(1), monsters: g.monsters.length, killed, npcs: g.npcs.length, quests: Object.keys(g.config.quests).length, warnings: g.warnings.slice(0, 8) };
    }).catch((e: Error) => ({ ran: true, started: false, note: `The robot could not play: ${e.message.slice(0, 160)}` }));
    return { ...r, errors: [...new Set(errs)].slice(0, 6) };
  } finally { await page.close().catch(() => {}); }
}

export async function inspectProject(files: Record<string, string>, dna: ProjectDNA | null, opts: { shots?: boolean; thumb?: boolean; maxPages?: number; budgetMs?: number; prepare?: Prep } = {}): Promise<Inspection> {
  const t0 = Date.now(), deadline = t0 + (opts.budgetMs ?? 90000), browser = await launch();
  try {
    const all = pagesOf(files), list = ["index.html", ...(all.includes("play.html") ? ["play.html"] : []), ...all.filter((p) => p !== "index.html" && p !== "play.html")].filter((p, i, a) => all.includes(p) && a.indexOf(p) === i).slice(0, opts.maxPages ?? 3);
    const engine = Object.keys(files).some((f) => f.endsWith("promis-game.js")) && all.includes("play.html");
    const pages: PageCheck[] = [];
    for (const name of list) {
      if (Date.now() > deadline - 15000) break;
      const [d, m] = await Promise.all([checkPage(browser, files, dna, name, 1280, deadline, opts.prepare), name === "play.html" && engine ? null : checkPage(browser, files, dna, name, 390, deadline, opts.prepare)]);
      pages.push({ page: name, errors: [...new Set([...d.errors, ...(m?.errors ?? [])])], hidden: [...new Set([...d.hidden, ...(m?.hidden ?? [])])].slice(0, 6), overflowX: [...d.overflowX, ...(m?.overflowX ?? [])], links: d.links, images: d.images, wallet: d.wallet, checked: Math.max(d.checked, m?.checked ?? 0) });
    }
    const gjs = Object.entries(files).find(([k]) => /(^|\/)game\.js$/.test(k))?.[1] ?? "", onKit = /import\s*\{[^}]*\bkit\b[^}]*\}\s*from\s*["']\.\/promis-game\.js["']/.test(gjs) && !/createGame\s*\(/.test(gjs);
    const game = engine && Date.now() < deadline - 10000 ? await (onKit ? playKit : playGame)(browser, files, opts.prepare) : null; /* a Kit game is played as a program, a template game through its config */
    let shots: Shot[] = [], thumb: string | null = null;
    if ((opts.shots || opts.thumb) && Date.now() < deadline - 8000) { shots = await captureWith(browser, composePreview(files, undefined, "index.html"), opts.shots ? {} : { desktopTiles: 1, phoneTiles: 0 }).catch(() => []); }
    if (opts.thumb) { const page = await browser.newPage(); try { await page.setViewport({ width: 1440, height: 900 }); await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]); await page.setContent(composePreview(files, undefined, "index.html"), { waitUntil: "load", timeout: 20000 }).catch(() => {}); await sleep(1500); thumb = Buffer.from(await page.screenshot({ type: "jpeg", quality: 50, clip: { x: 0, y: 0, width: 1440, height: 900, scale: 0.34 } })).toString("base64"); } catch { thumb = null; } finally { await page.close().catch(() => {}); } }
    return { pages, game, shots, thumb, problems: problemsOf(pages, game, dna), ms: Date.now() - t0 };
  } finally { await browser.close().catch(() => {}); }
}

/** What the inspector found, as sentences an engineer can act on. */
export function problemsOf(pages: PageCheck[], game: GameCheck | null, dna: ProjectDNA | null): string[] {
  const out: string[] = [];
  for (const p of pages) {
    for (const e of p.errors) out.push(`${p.page}: JavaScript error while the page ran: ${e}`);
    if (p.hidden.length) out.push(`${p.page}: text that never becomes visible, even when scrolled into view: ${p.hidden.map((h) => `"${h}"`).join("; ")}`);
    for (const w of p.overflowX) out.push(`${p.page}: the page scrolls sideways at ${w}px width`);
    for (const l of p.links) out.push(`${p.page}: links to ${l}, which does not exist`);
    if (p.images) out.push(`${p.page}: ${p.images} image(s) do not load`);
    if (p.wallet === false && p.page === "index.html" && dna?.technical.wallet) out.push(`${p.page}: there is no wallet button (an element with data-promis="connect")`);
  }
  if (game && game.ran) {
    if (!game.started) out.push(`play.html: ${game.note || "the game does not start"}`);
    else if (game.kit) { for (const e of game.errors) out.push(`play.html: JavaScript error while the game was played: ${e}`); if (game.frames === 0) out.push("play.html: the game stopped drawing: no frame was drawn while it was played"); }
    else {
      for (const e of game.errors) out.push(`play.html: JavaScript error while the game ran: ${e}`);
      if ((game.moved ?? 0) < 2) out.push("play.html: the player cannot walk away from the start in any direction: something blocks the start point");
      if (!game.monsters) out.push("play.html: the world has no monsters");
      else if (game.killed === false) out.push("play.html: the weakest monster could not be defeated in 35 seconds of attacking: its health or the starting weapon is badly balanced");
      if (game.warnings?.length) out.push(`play.html: the game config has mistakes the engine had to ignore: ${game.warnings.join("; ")}`);
    }
  }
  return out;
}

export { fixInstruction } from "./fix";
