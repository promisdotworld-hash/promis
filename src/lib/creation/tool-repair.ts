/* Tool answers that come back broken: the model sometimes writes a list field as text, with its own tool-call wrappers inside
   (<parameter name="0">{"name": ...}</parameter>), as a JSON array in a string, or as JSON objects separated by commas. These helpers
   get the items back, and tell when a piece of text is still raw markup or JSON so it is never shown to a person. */

const WRAP = /<\/?parameter(?:\s+name="[^"]*")?\s*>/g;

/** Text that is still markup or JSON, not words for a person. */
export function looksRaw(s: unknown): boolean {
  const t = String(s ?? "").trim();
  if (!t) return false;
  if (/<\/?parameter\b|<\/?invoke\b|<\/?antml|<\/?function_calls/i.test(t)) return true;
  if (/^[{[]/.test(t) || /^"[^"]*"\s*[:,]/.test(t)) return true;
  if (/^"?[A-Za-z_]{1,20}"\s*:\s*["{[]/.test(t)) return true;
  if (/"\s*,\s*"[A-Za-z_]{1,20}"\s*:/.test(t)) return true;
  if (/[}\]]\s*$/.test(t) && /[{[]/.test(t) && /"\s*:/.test(t)) return true;
  return false;
}

/** Removes wrappers and stray JSON quotes and braces from a short text, or gives "" when nothing readable is left. */
export function cleanText(s: unknown): string {
  let t = String(s ?? "").replace(WRAP, " ").trim();
  if (!t) return "";
  if (/^"[\s\S]*"$/.test(t)) { try { const j = JSON.parse(t); if (typeof j === "string") t = j; } catch { t = t.slice(1, -1); } }
  if (looksRaw(t)) return "";
  return t.replace(/\s+/g, " ").trim();
}

/** Splits text into top-level JSON values (objects, arrays, strings) where it can; null when it is not JSON-like. */
function jsonValues(t: string): unknown[] | null {
  const s = t.trim();
  if (!s) return [];
  try { const j = JSON.parse(s); return Array.isArray(j) ? j : [j]; } catch { /* below */ }
  try { const j = JSON.parse(`[${s.replace(/,\s*$/, "")}]`); if (Array.isArray(j)) return j; } catch { /* below */ }
  /* scan balanced objects and strings at the top level */
  const out: unknown[] = []; let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (c === "{" || c === "[") {
      const close = c === "{" ? "}" : "]"; let depth = 0, inStr = false, j = i;
      for (; j < s.length; j++) {
        const d = s[j];
        if (inStr) { if (d === "\\") j++; else if (d === '"') inStr = false; continue; }
        if (d === '"') inStr = true; else if (d === c) depth++; else if (d === close) { depth--; if (depth === 0) break; }
      }
      const piece = s.slice(i, j + 1);
      try { out.push(JSON.parse(piece)); } catch { return out.length ? out : null; }
      i = j + 1; continue;
    }
    if (c === '"') {
      let j = i + 1; for (; j < s.length; j++) { if (s[j] === "\\") j++; else if (s[j] === '"') break; }
      try { out.push(JSON.parse(s.slice(i, j + 1))); } catch { return out.length ? out : null; }
      i = j + 1; continue;
    }
    if (/[\s,]/.test(c)) { i++; continue; }
    return out.length ? out : null;
  }
  return out;
}

/** The items of a list field that came back as text. [] when there is nothing to recover. */
export function repairList(a: unknown): unknown[] {
  if (Array.isArray(a)) return a.flatMap((x) => (typeof x === "string" && (/<parameter\b/.test(x) || /^\s*[[{]/.test(x)) ? repairList(x) : [x]));
  if (a && typeof a === "object") { const o = a as Record<string, unknown>; const keys = Object.keys(o); if (keys.length && keys.every((k) => /^\d+$/.test(k))) return keys.sort((x, y) => +x - +y).map((k) => o[k]); return [a]; }
  if (typeof a !== "string") return [];
  const t = a.trim();
  if (!t) return [];
  if (/<parameter\b/.test(t)) {
    const parts = t.split(/<parameter(?:\s+name="[^"]*")?\s*>/).map((p) => p.replace(/<\/parameter\s*>/g, "").trim()).filter(Boolean);
    return parts.flatMap((p) => { const v = jsonValues(p); if (v && v.length) return v; const c = cleanText(p); return c ? [c] : []; });
  }
  if (/^[[{"]/.test(t)) { const v = jsonValues(t); if (v && v.length) return v; }
  return [];
}
