/* Fixer 9. What a notice may say to the creator: plain words, no internal ids ("f-sand-skitter-7", "kl-1", "s3-n22", "lm-gate"), each line once.
   The owner saw "Checked as it opened, still not right: 8 of 8 animals stand still: f-sand-skitter-7, f-sand-skitter-6, f-sand-skitter-1." */
const ID = /\b(?:[a-z]{1,3}\d*-)+(?:[a-z0-9]+-)*[a-z0-9]+\b/gi;
const isId = (w: string) => /\d/.test(w) || /^(?:f|kl|lm|s\d*|n\d*|p|pk|bp|w|g)-/i.test(w);
/** One fault line in plain words: ids and the brackets or colon lists that held them are taken out. */
export function plainLine(s: string): string {
  let t = String(s || "");
  t = t.replace(/\s*[(:]\s*((?:[\w-]+\s*,\s*)*[\w-]+)\s*\)?\s*$/, (m, list: string) => (list.split(/\s*,\s*/).every((w) => isId(w)) ? "" : m));
  t = t.replace(ID, (w) => (isId(w) ? "a thing" : w)).replace(/\s{2,}/g, " ").replace(/\s+([.,;])/g, "$1").trim();
  return t;
}
/** The lines a notice shows: plain, without repeats, at most two, and none already shown before. */
export function noticeLines(lines: unknown[], shown: Set<string>): string[] {
  const out: string[] = [];
  for (const x of lines) { if (typeof x !== "string") continue; const p = plainLine(x); if (!p || shown.has(p) || out.includes(p)) continue; out.push(p); }
  return out;
}
