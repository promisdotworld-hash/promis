import { store } from "./store";
import type { PublishedSite } from "./sites";
import { readManifest } from "./game-models";

/**
 * Covers: one picture per published game, drawn once by the image model and kept, so the showcase shows a still image
 * instead of running every game live inside the page. It is drawn from what the game already is: its name, its description,
 * its world style and the hero it is played as. No text is drawn into it; the card puts the name over it.
 */
export interface Cover { base64: string; type: string; at: string; usd: number }
type CoverState = { state: "making" | "failed" | "done"; at: string; error?: string };
type Env = Record<string, string | undefined>;

const key = (slug: string) => `covers/${slug}.json`, stateKey = (slug: string) => `covers/${slug}.state.json`;
/** The image model's list price for one medium 1536x1024 picture, as an estimate until the bill confirms it. */
export const COVER_USD = 0.06;
const clean = (s: string, n: number) => s.replace(/\s+/g, " ").replace(/[<>]/g, "").trim().slice(0, n);

export const isGame = (site: Pick<PublishedSite, "files">) => !!site.files["play.html"];
export async function readCover(slug: string): Promise<Cover | null> { const c = await store.getDoc<Cover>(key(slug)).catch(() => null); return c?.base64 ? c : null; }
export async function coverSlugs(): Promise<Set<string>> { const ks = await store.listDocs("covers/").catch(() => [] as string[]); return new Set(ks.map((k) => /covers\/([^/]+)\.json$/.exec(k)?.[1]).filter((s): s is string => !!s && !s.endsWith(".state"))); }

/** The words for one cover. Everything but the game's own name, description, world and hero is fixed here. */
export function coverPrompt(site: Pick<PublishedSite, "name" | "files">): string {
  const html = site.files["index.html"] ?? "", play = site.files["play.html"] ?? "";
  const description = clean((/<meta[^>]+name=["']description["'][^>]+content=["']([^"']{0,400})/i.exec(html)?.[1] ?? /<meta[^>]+name=["']description["'][^>]+content=["']([^"']{0,400})/i.exec(play)?.[1] ?? "").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'"), 320);
  const gameJs = Object.entries(site.files).find(([p]) => /(^|\/)game\.js$/.test(p))?.[1] ?? null, man = readManifest(gameJs);
  const hero = man?.models.find((m) => m.hero) ?? man?.models.find((m) => m.kind === "character"), style = man?.style;
  return [
    `Cover art for an original video game called "${clean(site.name, 60)}".`,
    description ? `The game: ${description}.` : "",
    hero ? `In the middle of it: ${clean(hero.subject, 260)}, in action, seen from a low three-quarter angle.` : "In the middle of it: the hero of the game, in action, seen from a low three-quarter angle.",
    style ? `The world: ${clean(style.world, 300)}. Colours: ${clean(style.palette, 200)}. Materials: ${clean(style.materials, 160)}. Shapes: ${clean(style.shapes, 160)}. ${clean(style.light, 160)}.` : "",
    "Stylised 3D game render that looks like a perfect moment from inside the game itself: crisp, clean, bright and inviting, one clear focal point, a strong silhouette, real depth with a readable background.",
    "Composed for a wide 3:2 frame, the subject a little above the centre and calm, uncluttered space along the bottom edge.",
    "No text, no letters, no numbers, no logo, no interface, no watermark, no frame. Original characters and places only.",
  ].filter(Boolean).join(" ");
}

/**
 * Draw and keep the cover for one published game, once. A cover being drawn is not started again for three minutes, and one that
 * failed is not tried again for a day, so a page that asks often never pays twice.
 */
export async function makeCover(site: Pick<PublishedSite, "slug" | "name" | "files">, o: { env?: Env; fetcher?: typeof fetch; force?: boolean } = {}): Promise<{ ok: true; cover: Cover } | { ok: false; error: string }> {
  const env = o.env ?? process.env, f = o.fetcher ?? fetch;
  if (!env.OPENAI_API_KEY) return { ok: false, error: "No image model is connected." };
  if (!isGame(site)) return { ok: false, error: "Only games get a cover." };
  if (!o.force) { const have = await readCover(site.slug); if (have) return { ok: true, cover: have }; const st = await store.getDoc<CoverState>(stateKey(site.slug)).catch(() => null), age = st ? Date.now() - Date.parse(st.at) : Infinity; if (st && ((st.state === "making" && age < 180_000) || (st.state === "failed" && age < 86_400_000))) return { ok: false, error: st.error || "A cover is already being drawn." }; }
  await store.putDoc(stateKey(site.slug), { state: "making", at: new Date().toISOString() } satisfies CoverState);
  const fail = async (error: string) => { await store.putDoc(stateKey(site.slug), { state: "failed", at: new Date().toISOString(), error } satisfies CoverState).catch(() => {}); return { ok: false as const, error }; };
  let img: { data?: { b64_json?: string }[]; error?: { code?: string } } | null = null, status = 0;
  try { const r = await f("https://api.openai.com/v1/images/generations", { method: "POST", headers: { authorization: `Bearer ${env.OPENAI_API_KEY}`, "content-type": "application/json" }, body: JSON.stringify({ model: env.PROMIS_IMAGE_MODEL || "gpt-image-2.5-flare", prompt: coverPrompt(site), size: "1536x1024", quality: "medium", output_format: "webp", output_compression: 82, n: 1 }) }); status = r.status; img = await r.json().catch(() => null); }
  catch { return fail("The image model could not be reached."); }
  const b64 = img?.data?.[0]?.b64_json; if (!b64) return fail(img?.error?.code === "moderation_blocked" || img?.error?.code === "content_policy_violation" ? "The image model would not draw this cover." : `The image model did not return a picture (${status}).`);
  const cover: Cover = { base64: b64, type: "image/webp", at: new Date().toISOString(), usd: COVER_USD };
  await store.putDoc(key(site.slug), cover); await store.putDoc(stateKey(site.slug), { state: "done", at: cover.at } satisfies CoverState);
  return { ok: true, cover };
}
