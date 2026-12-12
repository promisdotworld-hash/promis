/* Applying a build's edit blocks, and keeping broken files from ever being published. Small on purpose: the site server uses it too. */
/** Edit blocks may come with a sentence or two around them (a model explaining itself). Those words are never part of the file. */
const EDIT_OPEN = "<<<<<<< SEARCH";
export const looksLikeEdits = (answer: string): boolean => /<<<<<<< SEARCH\n[\s\S]*?\n=======\n[\s\S]*?>>>>>>> REPLACE/.test(answer.replace(/\r\n/g, "\n"));
/** Applies edit blocks to a file. Null when the edits do not each match exactly once, in which case the file is written in full instead. */
export function applyEdits(content: string, answer: string): string | null {
  const raw = answer.replace(/\r\n/g, "\n"), first = raw.indexOf(EDIT_OPEN); if (first < 0) return null;
  const text = raw.slice(first);
  const re = /<<<<<<< SEARCH\n([\s\S]*?)\n?=======\n([\s\S]*?)\n?>>>>>>> REPLACE/g; let out = content.replace(/\r\n/g, "\n"), m: RegExpExecArray | null, n = 0;
  while ((m = re.exec(text))) { n++;
    let find = m[1]; const put = m[2]; if (!find.trim()) return null;
    let at = out.indexOf(find); if (at < 0) { find = find.trim(); at = out.indexOf(find); }
    if (at < 0 || out.indexOf(find, at + 1) >= 0) return null;
    out = out.slice(0, at) + (find === m[1] ? put : put.trim()) + out.slice(at + find.length); }
  return n ? out : null;
}
/** A file must never be published holding edit markers or an explanation in place of its code. */
/**
 * Whether a script can be parsed, without running it: imports and exports are blanked (keeping line numbers) and the rest is compiled
 * as the body of an async function, which is what a module is. A file cut off mid-way, or with a broken edit, fails here. Returns the
 * parser's message, or null when the script is whole.
 */
export function jsSyntaxError(code: string): string | null {
  const body = code
    .replace(/^\s*import\s+[^;]*?from\s*["'][^"']+["']\s*;?/gm, (m) => m.replace(/[^\n]/g, " "))
    .replace(/^\s*import\s*["'][^"']+["']\s*;?/gm, (m) => m.replace(/[^\n]/g, " "))
    .replace(/\bimport\.meta\b/g, "({})")
    .replace(/^(\s*)export\s+default\s+/gm, "$1void ")
    .replace(/^(\s*)export\s+(?=(?:async\s+)?function|const|let|var|class)/gm, "$1")
    .replace(/^\s*export\s*\{[^}]*\}\s*(?:from\s*["'][^"']+["'])?\s*;?/gm, (m) => m.replace(/[^\n]/g, " "));
  try { const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor as new (b: string) => unknown; new AsyncFunction(body); return null; }
  catch (e) { return e instanceof SyntaxError ? e.message : null; }
}

export const brokenFile = (path: string, text: string, whole = true): boolean => {
  if (/^<{7} SEARCH$|^>{7} REPLACE$/m.test(text)) return true;
  const head = text.trimStart().slice(0, 160);
  if (/\.css$/i.test(path)) return !!head && !/^(@|:|\*|\/\*|[a-z.#\[]|html|body)/i.test(head) || /^(I |The |This |Here|To |In )\w/.test(head);
  if (/\.html?$/i.test(path)) return !!head && !head.startsWith("<");
  if (/\.m?js$/i.test(path)) return /^(I |The |This |Here is|Here's|To fix|In this)\b/.test(head) || (whole && jsSyntaxError(text) != null); /* cut off or broken: not a script (a file still streaming is not checked) */
  return false;
};
/**
 * Mends files an earlier build wrote broken: edit blocks saved as the file itself. The blocks are applied to the same file in the
 * last version where it was whole, which is what the build meant to write; if they no longer fit, that whole version is kept.
 */
export function repairFiles(files: Record<string, string>, older: Record<string, string>[]): { files: Record<string, string>; fixed: string[] } {
  const out = { ...files }, fixed: string[] = [];
  for (const [path, text] of Object.entries(files)) { if (!brokenFile(path, text)) continue;
    const prev = older.map((f) => f[path]).find((t) => typeof t === "string" && !brokenFile(path, t)); if (prev == null) continue;
    out[path] = (looksLikeEdits(text) && applyEdits(prev, text)) || prev; fixed.push(path); }
  return { files: out, fixed };
}
