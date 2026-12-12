/**
 * The world, while it is still being written. A game's code arrives over a minute or two; its parts arrive in order. As soon as a whole part
 * is there (the world, then the hero, then the creatures), the real engine can already show it. Nothing here is a mock: it is the person's own
 * config, run early, with the camera circling and the interface hidden.
 */
const PARTS = ["theme", "world", "player", "weapons", "skills", "items", "monsters", "npcs"] as const;
/** The end of the value that starts at `from` (an object, array or string), or -1 while it is still unfinished. Skips strings, templates and comments. */
function endOf(src: string, from: number): number {
  let depth = 0, i = from;
  for (; i < src.length; i++) { const ch = src[i];
    if (ch === '"' || ch === "'" || ch === "`") { let j = i + 1; for (; j < src.length; j++) { if (src[j] === "\\") j++; else if (src[j] === ch) break; } if (j >= src.length) return -1; i = j; if (depth === 0) return i + 1; continue; }
    if (ch === "/" && src[i + 1] === "/") { const n = src.indexOf("\n", i); if (n < 0) return -1; i = n; continue; }
    if (ch === "/" && src[i + 1] === "*") { const n = src.indexOf("*/", i + 2); if (n < 0) return -1; i = n + 1; continue; }
    if (ch === "{" || ch === "[" || ch === "(") depth++;
    else if (ch === "}" || ch === "]" || ch === ")") { depth--; if (depth === 0) return i + 1; if (depth < 0) return -1; }
  }
  return -1;
}
/** Which parts of the config are whole so far, as source text. */
export function partsOf(partial: string): Record<string, string> {
  const at = partial.search(/createGame\s*\(\s*\{/); if (at < 0) return {};
  const open = partial.indexOf("{", at), out: Record<string, string> = {};
  // walk the top level of the config object: key, colon, value, comma
  let i = open + 1;
  while (i < partial.length) {
    const m = /^[\s,]*(?:\/\/[^\n]*\n[\s,]*|\/\*[\s\S]*?\*\/[\s,]*)*(?:([A-Za-z_$][\w$]*)|"([^"]+)"|'([^']+)')\s*:\s*/.exec(partial.slice(i)); if (!m) break;
    const key = m[1] ?? m[2] ?? m[3], start = i + m[0].length, ch = partial[start];
    let end: number;
    if (ch === "{" || ch === "[" || ch === '"' || ch === "'" || ch === "`") end = endOf(partial, start);
    else { const n = /^[^,}\n]*/.exec(partial.slice(start)); end = n && start + n[0].length < partial.length ? start + n[0].length : -1; }
    if (end < 0) break;
    out[key] = partial.slice(start, end).trim(); i = end;
  }
  return out;
}
/** How far the world has come: 0 nothing to show, 1 the land, 2 land and hero, 3 creatures too. The preview only restarts when this number goes up. */
export function growthStage(parts: Record<string, string>): number { return !parts.world || !parts.style ? 0 : parts.monsters ? 3 : parts.player ? 2 : 1; }
/** A game module that runs what is finished so far. Null until the land itself is whole. */
export function growingGame(partial: string): { source: string; stage: number } | null {
  const parts = partsOf(partial), stage = growthStage(parts); if (!stage) return null;
  if (!/^["'`][a-z]+["'`]$/.test(parts.style)) return null;
  const take = stage === 1 ? ["theme", "world"] : stage === 2 ? ["theme", "world", "player", "weapons", "skills", "items"] : [...PARTS];
  const body = take.filter((k) => parts[k]).map((k) => `${k}: ${parts[k]}`).join(",\n  ");
  return { stage, source: `import { createGame } from "./promis-game.js";\ntry {\n  createGame({ mount: "#game", showcase: true, autostart: true, multiplayer: null,${stage < 3 ? " bare: true," : ""} style: ${parts.style},${parts.seed && /^\d+$/.test(parts.seed) ? ` seed: ${parts.seed},` : ""}\n  ${body}\n  });\n} catch (e) { console.warn("[promis] the world is not ready to show yet", e); }\n` };
}
