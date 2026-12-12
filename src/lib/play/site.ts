/* The authority on a published world's own address: /api/play/<action> there is this. The visitor is known by a cookie this site sets for
   itself (a random id signed with the play secret, HttpOnly, for /api/play only): never a Promis session, which a site cannot see. The
   world's game is its project's (worldGameId), so what a visitor wins on the published world is kept on the server under that game. */
import crypto from "node:crypto";
import { playCall } from "./service";
import { storeDb } from "./db";
import { playSecret } from "./core";
import { worldGameId } from "./games";
import type { Db } from "./types";

const NAME = /^[a-z0-9-]{1,40}$/, MAX = 8000, COOKIE = "pp_v";
const sign = (id: string, secret: string) => crypto.createHmac("sha256", secret).update(`visitor|${id}`).digest("hex").slice(0, 32);
/** The visitor id a cookie value carries, or null when it is not one this deployment signed. */
export function readVisitor(value: string | undefined, secret: string): string | null { if (!value || !secret) return null; const [id, mac] = value.split("."); if (!id || !mac || !/^[a-f0-9]{24}$/.test(id)) return null; const want = sign(id, secret); return mac.length === want.length && crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(want)) ? id : null; }
export const mintVisitor = (secret: string) => { const id = crypto.randomBytes(12).toString("hex"); return { id, value: `${id}.${sign(id, secret)}` }; };
const cookieOf = (req: Request) => { const m = new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`).exec(req.headers.get("cookie") ?? ""); return m ? m[1] : undefined; };
const json = (status: number, body: Record<string, unknown>, cookie?: string) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...(cookie ? { "set-cookie": cookie } : {}) } });

export async function sitePlay(req: Request, site: { projectId: string }, action: string, o: { db?: Db; env?: Record<string, string | undefined>; now?: number } = {}): Promise<Response> {
  if (!NAME.test(action)) return json(404, { error: "Not found", code: "not-found" }); const method = req.method === "GET" ? "GET" : req.method === "POST" ? "POST" : null; if (!method) return json(405, { error: "Not allowed", code: "method" });
  const secret = playSecret(o.env); if (!secret) return json(503, { error: "Play is not set up on this deployment.", code: "not-configured" });
  let id = readVisitor(cookieOf(req), secret), set: string | undefined; if (!id) { const v = mintVisitor(secret); id = v.id; set = `${COOKIE}=${v.value}; Path=/api/play; Max-Age=31536000; HttpOnly; SameSite=Lax; Secure`; }
  const ip = crypto.createHash("sha256").update((req.headers.get("x-real-ip") || (req.headers.get("x-forwarded-for") ?? "").split(",")[0] || "unknown").trim()).digest("hex").slice(0, 24);
  let body: unknown = null; if (method === "POST") { if (Number(req.headers.get("content-length") || 0) > MAX) return json(413, { error: "Too large", code: "too-large" }); const text = await req.text().catch(() => ""); if (text.length > MAX) return json(413, { error: "Too large", code: "too-large" }); try { body = text ? JSON.parse(text) : {}; } catch { return json(400, { error: "Invalid request", code: "bad-request" }); } }
  const q = method === "GET" ? Object.fromEntries([...new URL(req.url).searchParams].slice(0, 8).map(([k, v]) => [k.slice(0, 20), v.slice(0, 60)])) : {};
  const r = await playCall(worldGameId(site.projectId), action, method, body, q, { id: `site-visitor:${id}`, guest: true, ip }, { db: o.db ?? storeDb, env: o.env, now: o.now }); return json(r.status, r.body, set);
}
/** What a world may ask of the authority from inside its frame, and nothing else. */
export const PLAY_CALLS = ["GET state", "GET catalog", "POST start", "POST finish", "POST craft", "GET save", "POST save"] as const;
/** In a published page: the world in its frame asks (promis-play-call), the page calls this site's own /api/play and answers (promis-play-reply). */
export const PUBLIC_PLAY_RELAY = `<script>(function(){var OK=${JSON.stringify(PLAY_CALLS)};addEventListener("message",function(e){var d=e.data;if(!d||d.type!=="promis-play-call"||OK.indexOf(d.call)<0)return;var src=e.source||window,p=String(d.call).split(" "),get=p[0]==="GET";fetch("/api/play/"+p[1],get?{credentials:"same-origin"}:{method:"POST",credentials:"same-origin",headers:{"content-type":"application/json"},body:JSON.stringify(d.req||{}).slice(0,6000)}).then(function(r){return r.json().then(function(j){return{ok:r.ok,status:r.status,j:j}})}).then(function(x){src.postMessage({type:"promis-play-reply",id:d.id,ok:x.ok,status:x.status,data:x.ok?x.j:null,failure:x.ok?null:x.j},"*")}).catch(function(){src.postMessage({type:"promis-play-reply",id:d.id,ok:false,status:0,data:null,failure:{error:"No answer",code:"no-answer"}},"*")})})})();</script>`;
