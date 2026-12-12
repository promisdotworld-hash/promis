import { store } from "@/lib/store";
import { freeKey, FREE_CSP, type FreeGame } from "@/lib/creation/free-game";

export const dynamic = "force-dynamic";
const url = (r: Request) => new URL(r.url);
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] as string);
const page = (title: string, line: string, wait: boolean) => `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${wait ? '<meta http-equiv="refresh" content="6">' : ""}<title>${esc(title)}</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#07070b;color:#e8e8f0;font:16px/1.5 system-ui,sans-serif;text-align:center;padding:24px}p{max-width:520px;opacity:.8}</style></head><body><div><h1>${esc(title)}</h1><p>${esc(line)}</p></div></body></html>`;

/** A free game: while it is being written a page that waits; then the game itself, sandboxed on its own opaque origin. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params; let key = ""; try { key = freeKey(id); } catch { return new Response("Not found", { status: 404 }); }
  const g = await store.getDoc<FreeGame>(key);
  if (!g) return new Response(page("Starting", "Your game is about to be written. This page refreshes by itself.", true), { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
  if (g.state === "making") { const s = Math.round((Date.now() - Date.parse(g.at)) / 1000); return new Response(page("Writing your game", `The model is writing the whole game from your words: "${g.prompt.slice(0, 160)}". ${s} s so far, usually a few minutes. This page refreshes by itself.`, true), { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } }); }
  if (url(_req).searchParams.has("status")) return Response.json({ state: g.state, round: g.round ?? 0, rounds: g.rounds ?? 0, notes: g.notes ?? [], fault: g.fault ?? null, seen: g.seen ?? null, error: g.error ?? null, model: g.model }, { headers: { "cache-control": "no-store" } });
  if (g.state === "failed" || !g.html) return new Response(page("It did not finish", g.error ?? "The model gave no game.", false), { status: 500, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
  const html = g.state === "improving" ? g.html.replace(/<\/body>/i, `<div style="position:fixed;left:50%;bottom:10px;transform:translateX(-50%);z-index:2147483647;padding:6px 12px;border-radius:999px;background:rgba(0,0,0,.55);color:#fff;font:12px system-ui,sans-serif;pointer-events:none">Getting better: round ${(g.round ?? 0) + 1} of ${g.rounds ?? 0} is being made. Reload for the newest version.</div></body>`) : g.html;
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "content-security-policy": FREE_CSP, "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", "cache-control": "private, max-age=60" } });
}
