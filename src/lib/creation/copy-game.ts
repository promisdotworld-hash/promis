import { ENGINE_PATH, ENGINE_RUNTIME } from "@/lib/engine";
import { GAME_PATH } from "@/lib/visual/world";
import { COPYABLE, copyHasHero, SHOWCASE_NAMES } from "./copyable";
export { COPYABLE, isCopyable, copyHasHero } from "./copyable";

/**
 * "Build one like this" (12 Dec 2026, the owner): the creator gets the showcase game itself, an exact copy that plays the same, and their
 * own hero: Promis makes them a character of their own and the copy is played with it. Nothing of the game is planned or rewritten.
 * The copy loads the showcase's own models from promis.world (served to any origin), so a published copy plays too.
 * kind "kit": a game written with the kit (engine/kit-demos), copied as code; its hero is the character model it loads.
 * kind "config": a game made of one config (engine/demos), played by createGame; its hero is config.player.model.
 */
export const ORIGIN = "https://promis.world";
export const COPY_MARK = "PROMIS_COPY";

/** the showcase's code with every path it loads made absolute (its models, maps and sounds stay on promis.world); the engine stays its own */
export const absolutePaths = (code: string) => code.replace(/(["'`])\.\/(?!promis-game\.js)/g, `$1${ORIGIN}/games/`).replace(/(["'`])\/(games|promis3d|library|assetlib|showcase|engine)\//g, `$1${ORIGIN}/$2/`);

const page = (title: string) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,viewport-fit=cover,user-scalable=no"><title>${title}</title><style>html,body{margin:0;height:100%;background:#000;overflow:hidden}#game{position:fixed;inset:0}</style></head><body><div id="game"></div><script type="module" src="./${GAME_PATH}"></script></body></html>\n`;

/** the copy is the creator's own game: the showcase's name becomes theirs wherever the player reads it (title, loading screen, story),
 *  and its saved progress is its own (a save key of the showcase gets the copy's own suffix) */
export function ownName(code: string, id: string, title: string, uid: string): string {
  let out = code; const names = [...(SHOWCASE_NAMES[id] ?? [])].sort((a, b) => b.length - a.length);
  for (const n of names) { const esc = n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); out = out.replace(new RegExp(`\\b${esc}\\b`, "g"), title).replace(new RegExp(`\\b${esc.toUpperCase()}\\b`, "g"), title.toUpperCase()); }
  return out.replace(new RegExp(`(["'])(${id}-[a-z0-9-]+)\\1`, "g"), `$1$2-${uid}$1`);
}
export async function copyFiles(id: string, title: string, f: typeof fetch = fetch, uid = "copy"): Promise<Record<string, string>> {
  const files = await copyFiles0(id, title, f); const safe = title.replace(/[<>&"'`\\$\n\r]/g, "").slice(0, 80) || "My game", u = uid.replace(/[^a-z0-9]/gi, "").slice(-12).toLowerCase() || "copy";
  const g = files[GAME_PATH], nl = g.indexOf("\n"); return { ...files, [GAME_PATH]: g.slice(0, nl + 1) + ownName(g.slice(nl + 1), id, safe, u) };
}
async function copyFiles0(id: string, title: string, f: typeof fetch = fetch): Promise<Record<string, string>> {
  const c = COPYABLE[id]; if (!c) throw new Error("not a showcase game"); const safe = title.replace(/[<>&"\n\r]/g, "").slice(0, 80) || "My game";
  const mark = (hero: string | null) => `// ${safe}: a copy of the Promis showcase game "${id}", played with the creator's own hero. ${COPY_MARK} ${JSON.stringify({ of: id, kind: c.kind, hero })}\n`;
  if (c.kind === "config") { /* the showcase's own config, written into the game so it can be changed by words */
    const r0 = await f(`${ORIGIN}/games/${id}.config.js`, { cache: "no-store" }); if (!r0.ok) throw new Error(`the showcase game could not be read (${r0.status})`);
    const cfg = absolutePaths((await r0.text()).replace(/(from\s*["'])\.\/([a-z0-9-]+)\.js(["'])/g, `$1${ORIGIN}/games/$2.config.js$3`)).replace(/^export default /m, "const SHOWCASE = ");
    const imports = cfg.match(/^import [^\n]*$/gm) ?? [], body = cfg.replace(/^import [^\n]*\n?/gm, "");
    return { "index.html": page(safe), [ENGINE_PATH]: ENGINE_RUNTIME,
      [GAME_PATH]: `${mark(null)}import { createGame } from "./promis-game.js";\n${imports.join("\n")}${imports.length ? "\n" : ""}/* ---- the game: its config, as in the showcase ---- */\n${body.trim()}\n/* ---- end of the config ---- */\nconst HERO = null; /* the creator's own hero: a model of this project (assets/3d/...glb) */\nconst CONFIG = HERO ? { ...SHOWCASE, player: { ...(SHOWCASE.player || {}), model: { url: HERO, height: ${c.height ?? 1.8} } } } : SHOWCASE;\nwindow.game = createGame({ ...CONFIG, mount: "#game" });\n` };
  }
  const r = await f(`${ORIGIN}/games/${id}.game.js`, { cache: "no-store" }); if (!r.ok) throw new Error(`the showcase game could not be read (${r.status})`);
  const code = absolutePaths(await r.text()), hero = c.hero ? `${ORIGIN}/games/${c.hero}` : null;
  return { "index.html": page(safe), [ENGINE_PATH]: ENGINE_RUNTIME, [GAME_PATH]: mark(hero) + code };
}
export function copyOf(files: Record<string, string>): { of: string; kind: "kit" | "config"; hero: string | null } | null {
  const m = new RegExp(`${COPY_MARK} (\\{[^\\n]*\\})`).exec(String(files[GAME_PATH] ?? "")); if (!m) return null; try { return JSON.parse(m[1]); } catch { return null; }
}
/** the copy played with another hero (a model of this project): a new set of files, or null when this copy has no hero to swap */
export function withCopyHero(files: Record<string, string>, ref: string): Record<string, string> | null {
  const c = copyOf(files); if (!c || !copyHasHero(c.of) || !/^assets\/3d\/[a-z0-9][a-z0-9-]{0,39}\.glb$/.test(ref)) return null;
  let code = String(files[GAME_PATH]);
  if (c.kind === "config") code = code.replace(/const HERO = [^;\n]*;/, `const HERO = ${JSON.stringify(ref)};`);
  else { if (!c.hero || !code.includes(c.hero)) return null; code = code.split(JSON.stringify(c.hero)).join(JSON.stringify(ref)); }
  code = code.replace(new RegExp(`${COPY_MARK} \\{[^\\n]*\\}`), `${COPY_MARK} ${JSON.stringify({ ...c, hero: c.kind === "config" ? ref : ref })}`);
  return { ...files, [GAME_PATH]: code };
}
