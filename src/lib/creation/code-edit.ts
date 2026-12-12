import vm from "node:vm";
import { callTool, hasModel, type ModelCall } from "@/lib/anthropic";
import { ENGINE_PAGE_DOCS, KIT_GAME_DOCS } from "@/lib/engine";

/**
 * A game that is code, not a planned world (a copy of a showcase game, a block world), is changed by words here (12 Dec 2026, the owner:
 * "den ska ju kunna ändras och utvecklas"). The model reads the whole game file and the engine's own reference and answers with exact
 * edits (find this text, put this instead). Every edit must match once; the result must still compile; otherwise nothing changes.
 */
export interface CodeEdit { find: string; replace: string }
export const EDIT_SYSTEM = `You are the gameplay programmer of a small, very good studio. You change ONE running 3D browser game by the creator's words: add, change or remove what they ask, and keep everything else exactly as it is. The game is complete and plays well; never rewrite it, never remove what was not asked, never break its start.
Answer with edits to the game file: each edit is an exact piece of the current file (find, copied character for character, long enough to occur only once) and what replaces it. To add something, find a nearby line and replace it with that line plus the addition. Use only what the engine reference gives; load only models the file already loads or the engine's own library names in the reference; never fetch other sites.
Original content only: no names, characters or designs from other games, films or anime. Text the player sees is in the creator's language. Never use a long dash. Keep the edits small and few (at most 12).`;
const TOOL = { name: "edit_game", description: "The edits that make the change, and one line for the creator saying what changed.", input_schema: { type: "object", properties: { edits: { type: "array", maxItems: 12, items: { type: "object", properties: { find: { type: "string" }, replace: { type: "string" } }, required: ["find", "replace"] } }, said: { type: "string", description: "one short sentence for the creator, in their language: what is now different" } }, required: ["edits", "said"] } } as const;

/** applies edits in order; each find must occur exactly once in the text as it stands then */
export function applyEdits(code: string, edits: CodeEdit[]): { ok: true; code: string } | { ok: false; error: string } {
  let out = code;
  for (const [i, e] of edits.entries()) {
    if (!e.find) return { ok: false, error: `edit ${i + 1} has nothing to find` };
    const at = out.indexOf(e.find); if (at < 0) return { ok: false, error: `edit ${i + 1} does not match the game` };
    if (out.indexOf(e.find, at + 1) >= 0) return { ok: false, error: `edit ${i + 1} matches more than one place` };
    out = out.slice(0, at) + e.replace + out.slice(at + e.find.length);
  }
  return { ok: true, code: out };
}
/** the game file still compiles (a module: its imports set aside, its top-level await allowed) */
export function compiles(code: string): string | null {
  const body = code.replace(/^\s*import\s[^;]*?from\s*["'][^"']+["'];?\s*$/gm, "").replace(/^\s*export\s+default\s+/gm, "const __default = ").replace(/^\s*export\s+(?=(const|let|function|class|async)\b)/gm, "");
  try { new vm.Script(`(async () => {\n${body}\n})`); return null; } catch (e) { return (e as Error).message.slice(0, 200); }
}

export async function editGame(code: string, request: string, o: { kind: "kit" | "config"; title: string; sink: ModelCall[]; signal?: AbortSignal; write?: (system: string, user: string) => Promise<{ edits: CodeEdit[]; said: string }> }): Promise<{ ok: true; code: string; said: string } | { ok: false; error: string }> {
  const write = o.write ?? (hasModel() ? async (system: string, user: string) => (await callTool<{ edits: CodeEdit[]; said: string }>({ system, user, tool: TOOL, maxTokens: 8000, signal: o.signal, meter: { label: "Game change", sink: o.sink } })).input : null);
  if (!write) return { ok: false, error: "Changes by words are not available right now." };
  const docs = o.kind === "config" ? ENGINE_PAGE_DOCS : KIT_GAME_DOCS;
  let user = `ENGINE REFERENCE:\n${docs}\n\nTHE GAME "${o.title}" (the whole file):\n${code}\n\nTHE CREATOR ASKS:\n${request.slice(0, 2000)}`, last = "";
  for (let round = 0; round < 2; round++) {
    const r = await write(EDIT_SYSTEM, user), edits = (r.edits ?? []).filter((e) => e && typeof e.find === "string" && typeof e.replace === "string").slice(0, 12);
    if (!edits.length) { last = "no edits came back"; }
    else { const a = applyEdits(code, edits); if (a.ok) { const bad = compiles(a.code); if (!bad && !a.code.includes("\u2014")) return { ok: true, code: a.code, said: String(r.said || "Done.").replace(/\u2014/g, ",").slice(0, 300) }; last = bad ? `the changed game does not compile: ${bad}` : "a long dash was used"; } else last = a.error; }
    user = `${user}\n\nYOUR LAST EDITS FAILED: ${last}. Send the edits again, each find copied exactly from the file above and matching once.`;
  }
  return { ok: false, error: `The change could not be made safely (${last}). Nothing in the game was changed.` };
}
