/* CODER2: the errors a game's own code reported in the player's browser (promis-play-error from engine/src/99999k-play-api.js), kept for
   the Lab's small "game code" panel: the same error once, newest last, at most 20; the panel sends them to /api/creation/[id]/code-fix. */
export interface PlayErr { kind: string; where: string; message: string; n: number }

/** Adds one reported error (a message's data) to the list; returns the same list when it is not a game-code error. */
export function collectPlayError(list: PlayErr[], d: unknown): PlayErr[] {
  const o = (d ?? {}) as Record<string, unknown>;
  if (o.type !== "promis-play-error" || typeof o.message !== "string") return list;
  const kind = String(o.kind ?? "runtime").slice(0, 20), where = String(o.where ?? "").slice(0, 60), message = String(o.message).split("\n")[0].slice(0, 300);
  const i = list.findIndex((e) => e.kind === kind && e.where === where && e.message === message);
  if (i >= 0) { const next = list.slice(); next[i] = { ...next[i], n: next[i].n + 1 }; return next; }
  return [...list, { kind, where, message, n: 1 }].slice(-20);
}

/** One line for the panel: how many errors and the latest, in plain words. */
export function panelLine(list: PlayErr[]): string {
  if (!list.length) return "";
  const last = list[list.length - 1], total = list.reduce((a, e) => a + e.n, 0);
  return `${total} error${total > 1 ? "s" : ""} in the game's code. Latest${last.where ? ` (${last.where})` : ""}: ${last.message}`.slice(0, 220);
}
