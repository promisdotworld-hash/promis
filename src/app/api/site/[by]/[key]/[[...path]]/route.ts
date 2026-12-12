import { isHomeStub } from "@/lib/validate";
import { repairWorldHeader } from "@/lib/visual/world";
import { withLoaderWait } from "@/lib/loader-wait";
import { sites, siteTag } from "@/lib/sites";
import { store } from "@/lib/store";
import { brokenFile, repairFiles } from "@/lib/edits";
import { readModelFile } from "@/lib/game-models";
import { readPaint } from "@/lib/visual/paint";
import { classifyHost } from "@/lib/hosts";
import { handleCloud, siteConfig } from "@/lib/cloud";
import { verifyPage } from "@/lib/verify";
import { ENGINE_RUNTIME } from "@/lib/engine";
import { publicTalk } from "@/lib/creation/talk-public";
import { PUBLIC_TALK_RELAY } from "@/lib/creation/talk";
import { sitePlay, PUBLIC_PLAY_RELAY } from "@/lib/play/site";

export const dynamic = "force-dynamic";
const TYPES: Record<string, string> = { html: "text/html; charset=utf-8", css: "text/css; charset=utf-8", js: "text/javascript; charset=utf-8", svg: "image/svg+xml", json: "application/json", webmanifest: "application/manifest+json", txt: "text/plain; charset=utf-8" };
const page = (title: string, text: string, status: number) => new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title}</title><style>html,body{height:100%;margin:0}body{display:grid;place-items:center;background:#050505;color:#e8e8e8;font:15px/1.6 ui-sans-serif,system-ui,sans-serif;text-align:center;padding:2rem}h1{font-weight:500;font-size:1.25rem;margin:0 0 .5rem}p{color:#8a8a8a;margin:0}</style></head><body><main><h1>${title}</h1><p>${text}</p></main></body></html>`, { status, headers: { "content-type": TYPES.html, "cache-control": "no-store" } });

/**
 * Serves published sites. Only reachable through the middleware rewrite for a site host: the host is checked again here,
 * so generated pages can never be served on the app's own origin.
 */
async function serve(req: Request, { params }: { params: Promise<{ by: string; key: string; path?: string[] }> }) {
  const { by, key, path = [] } = await params;
  const kind = classifyHost(req.headers.get("host")); // the real host only: a forwarded header is client controlled
  if (kind.type !== "site" || kind.by !== by || kind.key !== key) return new Response("Not found", { status: 404 });
  const slug = by === "s" ? key : (await sites.domain(key))?.slug;
  const site = slug ? await sites.get(slug) : null;
  if (!site) return page("Nothing is published here", by === "s" ? "This address is free, or the site was unpublished." : "This domain is not connected to a published site.", 404);

  let rel = path.join("/");
  try { rel = decodeURIComponent(rel); } catch { return new Response("Bad request", { status: 400 }); }
  if (rel.includes("..") || rel.includes("\\")) return new Response("Bad request", { status: 400 });
  // Promis Cloud: the site's own backend. Everything else on a site is a static file.
  /* the people of a published world talk to its players (the page relays the game's promis-talk here) */
  if (rel === "api/talk") return publicTalk(req, site);
  /* what a visitor wins in a published world is kept by the authority, under this world's own game and this site's own visitor cookie */
  if (rel.startsWith("api/play/")) return sitePlay(req, site, rel.slice(9));
  if (rel === "api" || rel.startsWith("api/")) return handleCloud(req, site, (req.headers.get("host") ?? "").toLowerCase(), rel.slice(4));
  if (req.method !== "GET" && req.method !== "HEAD") return new Response("Method not allowed", { status: 405, headers: { allow: "GET, HEAD" } });
  // The verification page is written by Promis from what the chain says. A site cannot replace it.
  if (rel === "verify" || rel === "verify/") return verifyPage(site, siteConfig(site) as never, (req.headers.get("host") ?? "").toLowerCase());
  /* a painted world's painting, its depth and where its first view is, kept with the project */
  { const pf = /^assets\/paint\/((?:p\d{1,2}-)?(?:pano\.jpg|depth\.png|meta\.json))$/.exec(rel); if (pf) { const got = await readPaint(site.projectId, pf[1]).catch(() => null); return got ? new Response(req.method === "HEAD" ? null : new Uint8Array(got.buf), { headers: { "content-type": got.mime, "cache-control": "public, max-age=300" } }) : new Response("Not found", { status: 404 }); } }
  { const own = /^assets\/3d\/([a-z0-9][a-z0-9-]{0,39}\.glb)$/.exec(rel); if (own) { const glb = await readModelFile(site.projectId, own[1]).catch(() => null); return glb ? new Response(req.method === "HEAD" ? null : new Uint8Array(glb), { headers: { "content-type": "model/gltf-binary", "cache-control": "public, max-age=300" } }) : new Response("Not found", { status: 404 }); } } // a game's own generated models are kept beside the project, not inside its text files
  const home = isHomeStub(site.files["index.html"]) && site.files["play.html"] != null ? "play.html" : "index.html"; // a game without its marketing site opens on the game
  const candidates = rel === "" ? [home] : [rel, `${rel}.html`, `${rel.replace(/\/$/, "")}/index.html`];
  const file = candidates.find((c) => Object.prototype.hasOwnProperty.call(site.files, c));
  // A file an earlier build saved broken (edit notes in place of the stylesheet) is served as it was meant to be, mended from the project's earlier versions.
  if (file && brokenFile(file, site.files[file])) { const full = await store.getProject(site.projectId, site.ownerId, true).catch(() => null); const older = (full?.versions ?? []).filter((v) => v.n <= site.version && v.files).sort((a, b) => b.n - a.n).map((v) => v.files).filter((f) => f !== undefined); const mended = repairFiles({ [file]: site.files[file] }, older.filter((f) => f[file] !== site.files[file])).files[file]; site.files = { ...site.files, [file]: mended }; }
  // The CDN serves every file and is purged by tag when the site is published again, so traffic to a live site does not
  // reach this function or the database. The CDN lifetime is bounded (an hour for pages) in case a purge is ever missed. Browsers always revalidate pages and keep assets briefly.
  const head = { "x-content-type-options": "nosniff", "referrer-policy": "strict-origin-when-cross-origin", "x-promis-version": String(site.version), "vercel-cache-tag": siteTag(site.slug) };
  if (!file) {
    const nf = site.files["404.html"];
    return nf ? new Response(req.method === "HEAD" ? null : nf, { status: 404, headers: { ...head, "content-type": TYPES.html, "cache-control": "no-store" } }) : page("Not found", "This page does not exist.", 404);
  }
  const ext = file.slice(file.lastIndexOf(".") + 1);
  // Pages report a visit to the site's own backend, so the creator sees real numbers even though the CDN serves the page. No cookie, nothing stored about the visitor.
  const body = ext === "html" ? withLoaderWait(site.files[file]).replace(/<\/body>(?![\s\S]*<\/body>)/i, `<script>try{navigator.sendBeacon("/api/hit",location.pathname)}catch(e){}</script>${PUBLIC_PLAY_RELAY}${PUBLIC_TALK_RELAY}</body>`) : /(^|\/)promis-game\.js$/.test(file) ? ENGINE_RUNTIME : file === "assets/js/game.js" ? repairWorldHeader(site.files[file]) : site.files[file]; // the game engine is always the current one (and a world whose name once broke its first line plays again), so every published game gets engine fixes without being built again
  return new Response(req.method === "HEAD" ? null : body, { headers: { ...head, "content-type": TYPES[ext] ?? "application/octet-stream", "cache-control": ext === "html" ? "public, max-age=0, must-revalidate" : "public, max-age=300", "vercel-cdn-cache-control": ext === "html" ? "public, max-age=3600" : "public, max-age=86400" } });
}
export const GET = serve, HEAD = serve, POST = serve, PUT = serve, PATCH = serve, DELETE = serve;
