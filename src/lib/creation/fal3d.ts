import { noteTripoError } from "@/lib/assets/tripo-credit";
import { gatedPicture } from "@/lib/assets/picture-gate";
/**
 * The fal and Tripo 3D makers, in one place for every part of Promis that makes models: the visual world producer, the game Models
 * step and the Creation Director. Jobs are strings ("fal|app|status|response" or "tripo|task") so they can be stored and polled later.
 * The keys stay on the server and are read from env.
 */
type Env = Record<string, string | undefined>;
export interface MakerJob { provider: string; hero?: boolean; /** a person or creature (rigged, a little more detail) */ figure?: boolean; /** the most faces the model may have (Tripo face_limit) */ faces?: number }
/** Made models kept light for the browser: things and buildings about 12k faces, people and creatures 20k, the hero 30k (Tripo face_limit). */
export const FACES = { thing: 12000, figure: 40000, hero: 60000 } as const; /* CHAR-Q: the showcase heroes (Kaizen, Shattermoon, Spellshot) were made at 40k to 80k faces and thinned after; at 20k Tripo itself thinned the face away */
export const facesFor = (g: MakerJob) => Math.round(Math.max(500, Math.min(200000, g.faces ?? (g.hero ? FACES.hero : g.figure ? FACES.figure : FACES.thing))));
export const FAL = { draw: "fal-ai/nano-banana", picture: "fal-ai/nano-banana/edit", trellis: "fal-ai/trellis", hunyuan3d: "fal-ai/hunyuan3d-v3/image-to-3d", trellis2: "fal-ai/trellis-2", cutout: "fal-ai/birefnet/v2" } as const;
export const TRIPO = "https://openapi.tripo3d.ai/v3";
/** Promis does not use fal any more (25 Nov 2026): every model is made by Tripo. Any call that is left throws before it can cost anything. */
/** fal makes the things round about (crates, houses, plants): cheap and fast. On when its key is set; PROMIS_FAL=off turns it off (all by Tripo). */
export const falOn = (env: Env) => !!env.FAL_KEY && env.PROMIS_FAL !== "off";
/** FALFIG: figures made at fal, never Tripo (the test tier sets PROMIS_FIGURE_MAKER=fal): the picture by nano-banana, the hero's model by
    Hunyuan3D v3 (about 0.375 USD), every other figure, creature and vehicle by Trellis (about 0.02 USD), all rigged in house. */
export const falFigures = (env: Env) => env.PROMIS_FIGURE_MAKER === "fal" && falOn(env);
export const FAL_HERO_MODEL_USD = 0.375, FAL_FIGURE_MODEL_USD = 0.02;
export const FAL_OFF = false;
/** FIX-COMP: what fal said, said truly. Only a real empty balance is called one; a locked account, a bad key, a rate limit or a wrong
    input says so, with fal's own words (live, every refusal read "no balance left" while the owner's account had credits). */
export function falRefusal(status: number, detail: unknown): string {
  const d = (typeof detail === "string" ? detail : detail ? JSON.stringify(detail) : "").replace(/\s+/g, " ").slice(0, 160), said = d ? ` (fal said: ${d})` : ` (HTTP ${status})`;
  if (/exhausted balance|insufficient (balance|credit|funds)|out of credits|balance is (too )?low/i.test(d)) return `fal: the account has no balance left, top it up at fal.ai${said}`;
  if (/locked/i.test(d)) return `fal: the account is locked${said}`;
  if (status === 401 || /invalid (api )?key|unauthori[sz]ed|no such key|authentication/i.test(d)) return `fal: the key was refused; check FAL_KEY on this deployment${said}`;
  if (status === 429 || /rate limit|too many/i.test(d)) return `fal is busy right now; try again in a minute${said}`;
  if (status === 404) return `fal: no such model (${status})${said}`;
  if (status === 422) return `fal: the model refused the input${said}`;
  return `fal did not take the job${said}`;
}
export async function falQueue(app: string, input: object, env: Env, f: typeof fetch) { if (!falOn(env)) throw new Error(`Promis does not use fal here (${app})`); const r = await f(`https://queue.fal.run/${app}`, { method: "POST", headers: { authorization: `Key ${env.FAL_KEY}`, "content-type": "application/json" }, body: JSON.stringify(input) }); const j = (await r.json().catch(() => null)) as { request_id?: string; status_url?: string; response_url?: string; detail?: unknown } | null; if (!j?.request_id) { const d = typeof j?.detail === "string" ? j.detail : ""; throw new Error(falRefusal(r.status, j?.detail)); } return `fal|${app}|${j.status_url}|${j.response_url}`; }
export async function falPoll(job: string, env: Env, f: typeof fetch): Promise<{ done: false } | { done: true; result: Record<string, unknown> }> { const [, , status, response] = job.split("|"), H = { authorization: `Key ${env.FAL_KEY}` }; const s = (await (await f(status, { headers: H })).json().catch(() => ({}))) as { status?: string };
  if (s.status === "COMPLETED") return { done: true, result: (await (await f(response, { headers: H })).json()) as Record<string, unknown> }; if (s.status && !["IN_QUEUE", "IN_PROGRESS"].includes(s.status)) throw new Error(`the maker stopped: ${s.status}`); return { done: false }; }
export const urlOf = (r: Record<string, unknown>): string | undefined => { const x = r as { images?: { url?: string }[]; image?: { url?: string }; model_glb?: { url?: string }; model_mesh?: { url?: string }; model_urls?: { glb?: { url?: string } } }; return x.images?.[0]?.url ?? x.image?.url ?? x.model_glb?.url ?? x.model_urls?.glb?.url ?? x.model_mesh?.url; };

const tripoModel = (p: string) => (p === "tripoP2" ? "P2-20260801" : "v3.1-20260211");
/** CHAR-Q: how the showcase figures were made: Tripo's detailed texture (and detailed geometry on v3.1). A figure made at the standard texture
    reads blurry, its face smudged. PROMIS_FIGURE_DETAIL=off goes back to standard. */
export const figureDetail = (g: MakerJob, p: string, env: Env = process.env): Record<string, string> => (env.PROMIS_FIGURE_DETAIL === "off" || !(g.figure || g.hero) ? {} : env.PROMIS_FIGURE_DETAIL === "max" && p !== "tripoP2" ? { texture_quality: "detailed", geometry_quality: "detailed" } : { texture_quality: "detailed" }); /* detailed geometry (+0.20 USD a figure, Tripo's price list) only with PROMIS_FIGURE_DETAIL=max */
const tripoOf = (p: string) => (p === "tripoP2" ? "tripoP2" : "tripoV31"); /* every maker the plans name (trellis, hunyuan3d...) is Tripo now */
async function tripoTask(path: string, body: object, env: Env, f: typeof fetch): Promise<string> {
  const r = await f(`${TRIPO}${path}`, { method: "POST", headers: { authorization: `Bearer ${env.TRIPO_API_KEY}`, "content-type": "application/json" }, body: JSON.stringify(body) }), j = (await r.json().catch(() => null)) as { code?: number; message?: string; data?: { task_id?: string } } | null;
  if (j?.code === 0 && j.data?.task_id) return j.data.task_id; await noteTripoError(j?.message).catch(() => false); /* LF4: remembered once, so the next plan sets no money aside for Tripo */ throw new Error(j?.code === 2000 || r.status === 429 ? "Tripo is busy; tried again shortly" : `Tripo did not take the model (${j?.message ?? r.status})`); }
/** Makes a model from words with Tripo (text to model): no picture to draw first, nothing else to pay. */
export async function startModelFromWords(g: MakerJob, prompt: string, env: Env, f: typeof fetch): Promise<{ job: string; provider: string }> {
  if (!env.TRIPO_API_KEY) throw new Error("Making models is not connected on this deployment. Missing: TRIPO_API_KEY.");
  const p = tripoOf(g.provider); return { job: `tripo|${await tripoTask("/generation/text-to-model", { prompt: prompt.slice(0, 1000), model: tripoModel(p), texture: true, pbr: true, face_limit: facesFor(g) }, env, f)}`, provider: p }; }
/** Makes a model from a picture with Tripo (image to model). */
export async function startModel(g: MakerJob, picture: string, env: Env, f: typeof fetch): Promise<{ job: string; provider: string }> {
  if (!env.TRIPO_API_KEY) throw new Error("Making models is not connected on this deployment. Missing: TRIPO_API_KEY.");
  const p = tripoOf(g.provider), H = { authorization: `Bearer ${env.TRIPO_API_KEY}` }, img = Buffer.from(await (await f(picture)).arrayBuffer()), fd = new FormData(); fd.append("file", new Blob([new Uint8Array(img)], { type: "image/png" }), "reference.png");
  const up = (await (await f(`${TRIPO}/files`, { method: "POST", headers: H, body: fd })).json().catch(() => null)) as { data?: { file_token?: string } } | null; if (!up?.data?.file_token) throw new Error("Tripo did not take the picture");
  return { job: `tripo|${await tripoTask("/generation/image-to-model", { input: up.data.file_token, model: tripoModel(p), texture: true, pbr: true, face_limit: facesFor(g), ...figureDetail(g, p, env) }, env, f)}`, provider: p }; }
/** Starts a Tripo model from a picture held here (not at a URL). */
export async function startModelFromPng(g: MakerJob, png: Buffer, env: Env, f: typeof fetch): Promise<{ job: string; provider: string }> {
  if (!env.TRIPO_API_KEY) throw new Error("Making models is not connected on this deployment. Missing: TRIPO_API_KEY.");
  const p = tripoOf(g.provider), fd = new FormData(); fd.append("file", new Blob([new Uint8Array(png)], { type: "image/png" }), "reference.png");
  const up = (await (await f(`${TRIPO}/files`, { method: "POST", headers: { authorization: `Bearer ${env.TRIPO_API_KEY}` }, body: fd })).json().catch(() => null)) as { data?: { file_token?: string } } | null; if (!up?.data?.file_token) throw new Error("Tripo did not take the picture");
  return { job: `tripo|${await tripoTask("/generation/image-to-model", { input: up.data.file_token, model: tripoModel(p), texture: true, pbr: true, face_limit: facesFor(g), ...figureDetail(g, p, env) }, env, f)}`, provider: p }; }
/** A figure's picture by OpenAI's image model (as Shattermoon's and Kaizen's heroes were drawn), when its key is set; PROMIS_FIGURE_PICTURE=tripo keeps Tripo's own. */
export const openaiPictures = (env: Env) => !!env.OPENAI_API_KEY && env.PROMIS_FIGURE_PICTURE !== "tripo" && env.PROMIS_FIGURE_PICTURE !== "fal" /* TESTMODE: "fal" draws with fal's artist */;
export const OPENAI_PICTURE_USD = 0.07; /* one medium picture, an upper estimate, not a measured bill */
/** CHAR-Q: upper estimates, not measured bills: a figure's picture drawn at high quality, and Tripo's detailed texture and geometry on top of its model */
export const OPENAI_PICTURE_HIGH_USD = 0.25, FIGURE_DETAIL_USD = 0.1, FIGURE_GEOMETRY_USD = 0.2; /* Tripo's list: detailed texture +10 credits, detailed geometry +20 (1 USD = 100 credits) */
export const figureDetailUsd = (env: Env = process.env) => (env.PROMIS_FIGURE_DETAIL === "off" ? 0 : FIGURE_DETAIL_USD + (env.PROMIS_FIGURE_DETAIL === "max" ? FIGURE_GEOMETRY_USD : 0));
/** the hero's picture is drawn at high quality (it is looked at all game), every other figure's at medium */
const pictureQ = (env: Env, hero?: boolean): "medium" | "high" => (hero && env.PROMIS_FIGURE_DETAIL !== "off" ? "high" : "medium");
export const figurePictureUsd = (env: Env = process.env, hero = false) => (openaiPictures(env) ? (pictureQ(env, hero) === "high" ? OPENAI_PICTURE_HIGH_USD : OPENAI_PICTURE_USD) : !!env.FAL_KEY && env.PROMIS_FAL !== "off" && env.PROMIS_FIGURE_PICTURE !== "tripo" ? figureDrawUsd(env) : TRIPO_PICTURE_USD);
export async function openaiPicture(prompt: string, env: Env, f: typeof fetch, o: { size?: string; transparent?: boolean; quality?: "low" | "medium" | "high" } = {}): Promise<Buffer> {
  const r = await f("https://api.openai.com/v1/images/generations", { method: "POST", headers: { authorization: `Bearer ${env.OPENAI_API_KEY}`, "content-type": "application/json" }, body: JSON.stringify({ model: env.PROMIS_IMAGE_MODEL || "gpt-image-2.5-flare" /* the same model Promis draws its covers and references with */, prompt: prompt.slice(0, 3000), size: o.size ?? "1024x1536", quality: o.quality ?? "medium", background: o.transparent ? "transparent" : "opaque", output_format: "png", n: 1 }) });
  const j = (await r.json().catch(() => null)) as { data?: { b64_json?: string }[] } | null; if (!r.ok || !j?.data?.[0]?.b64_json) throw new Error(`OpenAI gave no picture (${r.status}${(j as { error?: { code?: string; message?: string } } | null)?.error ? `: ${String((j as { error: { code?: string; message?: string } }).error.code ?? (j as { error: { message?: string } }).error.message ?? "").slice(0, 80)}` : ""})`); return Buffer.from(j.data[0].b64_json, "base64"); }
/** A Trellis model from a picture held here (one cell of an object sheet). When Trellis fails later, Tripo makes the thing from its words. */
export async function trellisFromPng(g: MakerJob, png: Buffer, words: string, env: Env, f: typeof fetch, o: { imageUrl?: string } = {}): Promise<{ job: string; provider: string }> {
  const q = await falQueue(FAL.trellis, { image_url: o.imageUrl ?? `data:image/png;base64,${png.toString("base64")}` }, env, f), [, , status, response] = q.split("|"); return { job: `falmodel|x|${status}|${response}|${b64(words.slice(0, 1000))}|${facesFor(g)}`, provider: "trellis" }; }
/** The background of a picture taken away by fal's BiRefNet (asked for and answered in one call). Returns the cut-out's address. */
export async function cutout(png: Buffer, env: Env, f: typeof fetch): Promise<string> {
  if (!falOn(env)) throw new Error("fal is not connected"); const r = await f(`https://fal.run/${FAL.cutout}`, { method: "POST", headers: { authorization: `Key ${env.FAL_KEY}`, "content-type": "application/json" }, body: JSON.stringify({ image_url: `data:image/png;base64,${png.toString("base64")}` }) });
  const u = urlOf(((await r.json().catch(() => null)) ?? {}) as Record<string, unknown>); if (!r.ok || !u) throw new Error("the cut-out was not made"); return u; }
/** One picture asked of fal's quick artist and waited for (the sheet of things, when OpenAI is not connected): a job to poll. */
export async function startSheetPicture(prompt: string, env: Env, f: typeof fetch): Promise<string> { return falQueue(FAL.draw, { prompt: prompt.slice(0, 3000), num_images: 1, output_format: "png" }, env, f); }
export async function pollPicture(job: string, env: Env, f: typeof fetch): Promise<{ done: false } | { done: true; url: string }> { const r = await falPoll(job, env, f); if (!r.done) return { done: false }; const u = urlOf(r.result); if (!u) throw new Error("the sheet was not drawn"); return { done: true, url: u }; }
/** A thing round about, made cheaply: fal draws it, then Trellis makes the model from the drawing. Anything that goes wrong on the way is made by Tripo from words instead. */
export const CHEAP_USD = 0.06; /* the drawing (0.04) and the Trellis model (0.02) */
export async function startCheap(g: MakerJob, picturePrompt: string, words: string, env: Env, f: typeof fetch): Promise<{ job: string; provider: string }> {
  const q = await falQueue(FAL.draw, { prompt: picturePrompt.slice(0, 1400), num_images: 1, output_format: "png" }, env, f), [, , status, response] = q.split("|");
  return { job: `falpic|x|${status}|${response}|${b64(words.slice(0, 1000))}|${facesFor(g)}`, provider: "trellis" }; }
/** What Tripo charges for one picture (text to image): 20 credits in its own example, about 0.20 USD. */
export const TRIPO_PICTURE_USD = 0.2;
/** A figure (a hero, a villager, a foe) is drawn first and made from the picture: words alone give Tripo a blank mannequin head. */
export const isFigure = (kind3d: string) => kind3d === "character" || kind3d === "creature";
/** What the picture of a figure asks for: the figure in the world's look, whole, front on, a real face, legs free, arms clear for the rig. */
/** 12 Dec 2026, the owner: a "shonen anime" hero came out as a famous anime fighter (orange gi, blue undershirt and wristbands). A figure
 *  is always Promis's own: the outfits, colours and names that make a famous character are swapped before the picture is asked for, and
 *  the picture is told the figure is original. */
const ICONIC: [RegExp, string][] = [
  [/\b(goku|kakarot|vegeta|gohan|saiyan|kamehameha|naruto|sasuke|sharingan|luffy|straw ?hat|ichigo|zoro|tanjiro|nezuko|eren|levi|pikachu|ash ketchum|cloud strife|sephiroth|link|zelda|mario|luigi|sonic|master chief|kratos|spider-?man|batman|superman)\b/gi, "an original hero"],
  [/\borange(?:[- ]and[- ]blue)? (?:martial[- ]arts? |training |fighting )?(?:gi|dogi|uniform|jumpsuit|tracksuit|outfit)\b/gi, "a teal and slate training outfit"],
  [/\b(?:blue|navy) (undershirt|wristbands?|wrist ?bands?|sash|belt|boots)\b/gi, "charcoal $1"],
  [/\bheadband with a (?:metal )?(?:plate|leaf symbol)\b/gi, "a plain cloth headband"],
];
export const originalLook = (desc: string) => ICONIC.reduce((d, [re, to]) => d.replace(re, to), String(desc));
const ORIGINAL = " An original character designed for this game alone: it must not resemble any existing anime, manga, game or film character (no famous outfit, colour scheme, hairstyle, symbol or face).";
/** 12 Dec 2026, the owner ("vad fan hände med min karaktär"): a hero described by what it does (gliding, flying, fighting) was drawn in that
 *  action, crouched with its arms out, and the rig then moved a crooked body. The figure is drawn standing still: what it does is left out
 *  of its picture, wings and capes rest folded. */
const ACTION = /\b(gliding|glides?|flying|flies|soaring|running|runs|sprinting|jumping|jumps|leaping|leaps|crouch\w*|kneel\w*|squatt\w*|fighting|attacking|swinging|casting|charging|mid-?air|in flight|in mid flight|action pose|dynamic pose|battle stance|fighting stance|wings? (?:spread|outstretched|open)|(?:spread|outstretched|open) wings?|arms? (?:outstretched|spread|raised))\b/gi;
export const stillPose = (desc: string) => String(desc).replace(ACTION, "").replace(/\s{2,}/g, " ").replace(/\s+([,.;])/g, "$1").trim() + (/\b(wings?|cape|cloak|glider)\b/i.test(desc) ? ", wings or cape folded and resting behind the back" : "");
export const figurePicturePrompt = (desc: string, brief = "", creature = false) => figurePicturePrompt0((creature ? (x: string) => x : stillPose)(originalLook(desc)).replace(/[.\s]+$/, "") + (creature ? "" : "." + ORIGINAL.replace(/\.$/, "")), originalLook(brief), creature); /* the originality line rides with the description, early in the prompt, so no cut at the provider's length drops it */
const figurePicturePrompt0 = (desc: string, brief = "", creature = false) => `${creature ? "One game creature" : "One game character standing perfectly still and upright, legs straight, both feet flat on the ground"}, full body from head to feet, seen straight from the front, standing, ${creature ? "its legs and head clearly drawn" : "in a relaxed A-pose: both arms angled down and out from the body with a clear gap between each arm and the body (never straight out to the sides, never a T-pose), empty hands, a real face with eyes, eyebrows, a nose and a mouth, hair or headwear, clothes that leave the legs free"}: ${desc}. In this look: ${brief.slice(0, 380)}. Standing on nothing (bare feet or shoes on empty background, no base or circle under them), the body alone with no effects around it. Plain light background, nothing else in the picture, no text. ${/\b(realistic|photo-?real\w*|lifelike|gritty|hyper-?real\w*)\b/i.test(brief) ? "Rendered as a polished high-end 3D game character model at a high level of detail: sculpted forms, a crisp detailed face, clean readable materials, fine stitching, trims and buckles" : "A polished stylized 3D game hero as in a top modern stylized action game: slightly heroic proportions, slightly larger head, hands and feet, bold silhouette, large clean shapes, no thin fiddly parts, hand-painted textures, a crisp expressive face"}, soft even studio light with no harsh shadows. --no base, pedestal, platform, stand, disc or magic circle under the feet, effects, aura, swirls, sparks, particles or floating shapes around the figure, T-pose, arms straight out, crouching, bent knees, action pose, leaning, flying, spread wings, blank face, mannequin, hood over the face, mask, weapon, scenery, cropped feet, blurry, low detail`.slice(0, 1500);
const b64 = (t: string) => Buffer.from(t, "utf8").toString("base64url"), unb64 = (t: string) => Buffer.from(t, "base64url").toString("utf8");
/** Starts the picture of a figure (Tripo text to image). The job carries the words to fall back on, so a failed picture still gives a model. */
export async function startPicture(g: MakerJob, prompt: string, fallbackWords: string, env: Env, f: typeof fetch, o: { creature?: boolean } = {}): Promise<{ job: string; provider: string }> {
  if (!env.TRIPO_API_KEY) throw new Error("Making models is not connected on this deployment. Missing: TRIPO_API_KEY.");
  const p = tripoOf(g.provider), task = await tripoTask("/generation/text-to-image", { prompt: prompt.slice(0, 1200), model: "seedream_v5", size: "2K", output_format: "png", template: "figure" } /* the t_pose template drew heroes with their arms straight out: over a cape the rigger saw no arms and the hero stood in a T for good */, env, f);
  return { job: `tripoimg|${task}|${p}|${b64(fallbackWords.slice(0, 1000))}|${facesFor({ figure: true, ...g })}`, provider: p }; } /* the faces ride along: the model is started from the picture later */
/** What draws a figure's picture: OpenAI's image model, else fal's nano-banana-pro, else (neither connected) Tripo's own. */
export const FIGURE_DRAW = "fal-ai/nano-banana-pro";
/** TESTMODE: the figure's artist at fal. Only the plain nano-banana may stand in for the pro one (PROMIS_FIGURE_DRAW, set by the test tier). */
export const NANO_BANANA_USD = 0.04;
export const figureDraw = (env: Env = process.env) => (env.PROMIS_FIGURE_DRAW === "fal-ai/nano-banana" ? "fal-ai/nano-banana" : FIGURE_DRAW);
export const figureDrawUsd = (env: Env = process.env) => (figureDraw(env) === FIGURE_DRAW ? BANANA_PRO_USD : NANO_BANANA_USD);
export const figureArtist = (env: Env): "openai" | "banana" | "tripo" => (openaiPictures(env) ? "openai" : falOn(env) && env.PROMIS_FIGURE_PICTURE !== "tripo" ? "banana" : "tripo");
export const BANANA_PRO_USD = 0.15; /* one picture, an upper estimate, not a measured bill */
/** From a figure's picture to its model: Tripo; when Tripo will not take it, fal's Hunyuan3D v3. Never from words. */
async function figureModel(fg: MakerJob, pic: { url?: string; png?: Buffer }, env: Env, f: typeof fetch): Promise<{ job: string; provider: string }> {
  if (falFigures(env)) { /* FALFIG: never Tripo; the hero (asked for with the hero's face count) by Hunyuan3D, the rest by Trellis */ const hero = !!fg.hero || (fg.faces ?? 0) >= FACES.hero, img = pic.url ?? `data:image/png;base64,${pic.png!.toString("base64")}`;
    const q = await falQueue(hero ? FAL.hunyuan3d : FAL.trellis, hero ? { input_image_url: img } : { image_url: img }, env, f), [, , status, response] = q.split("|"); return { job: `falmodel|x|${status}|${response}||${facesFor(fg)}`, provider: hero ? "hunyuan3d" : "trellis" }; }
  try { return pic.png ? await startModelFromPng(fg, pic.png, env, f) : await startModel(fg, pic.url!, env, f); }
  catch (e) { if (/busy/i.test((e as Error).message) || !falOn(env) || env.PROMIS_FIGURE_FALLBACK === "none" /* TESTMODE: no dearer maker; the figure stays the engine's own */) throw e; const q = await falQueue(FAL.hunyuan3d, { input_image_url: pic.url ?? `data:image/png;base64,${pic.png!.toString("base64")}` }, env, f), [, , status, response] = q.split("|"); return { job: `falmodel|x|${status}|${response}||${facesFor(fg)}`, provider: "hunyuan3d" }; } }
/** A figure (the hero, a person, a foe) is always drawn first: a strong picture, front on, in an A-pose, in the world's look, with a clear face.
    Its model is made from that picture. There is no way from words straight to a figure's model: a failed picture fails the figure (it is tried once more). */
export async function startFigure(g: MakerJob, picturePrompt: string, _words: string, env: Env, f: typeof fetch, o: { creature?: boolean; /** the kept picture of this figure in this style (src/lib/assets/picture-cache.ts): asked before drawing, told after a picture passed */ pictures?: { get(): Promise<Buffer | null>; put(png: Buffer): Promise<void> } } = {}): Promise<{ job: string; provider: string; picture: boolean; usd?: number; note?: string }> {
  const fg = { ...g, figure: true }, who = figureArtist(env);
  if (who === "openai" && o.pictures) { const kept = await o.pictures.get().catch(() => null); if (kept) return { ...(await figureModel(fg, { png: kept }, env, f)), picture: true, usd: 0, note: "picture from the cache: not drawn again" }; }
  let note: string | undefined; if (who === "openai") { let png: Buffer | null = null; let drawn = 1; try { const g2 = await gatedPicture((p) => openaiPicture(p, env, f, { quality: pictureQ(env, g.hero) } /* CHAR-Q: the model can only be as good as its picture */), picturePrompt, env); png = g2.png; drawn = g2.drawn; if (g2.why) note = g2.why.slice(0, 140); if (g2.ok && o.pictures) await o.pictures.put(g2.png).catch(() => {}); /* judged before the model is paid for: a bad picture is drawn once more */ } catch (e) { png = null; note = (e as Error).message.slice(0, 140); /* said in the log, so a wrong model name or an empty account is seen at once */ if (/refused/.test(note)) throw e; } if (png) return { ...(await figureModel(fg, { png }, env, f)), picture: true, usd: figurePictureUsd(env, g.hero) * drawn, note }; }
  if (who !== "tripo" && falOn(env)) { const q = await falQueue(figureDraw(env), { prompt: picturePrompt.slice(0, 3000), num_images: 1, output_format: "png", aspect_ratio: "2:3" }, env, f), [, , status, response] = q.split("|"); return { job: `falfig|x|${status}|${response}|${tripoOf(g.provider)}|${facesFor(fg)}`, provider: tripoOf(g.provider), picture: true, note }; }
  return { ...(await startPicture(fg, picturePrompt, "", env, f, o)), picture: true, note }; }
/** One step of a picture job: drawn, the model is started from it (the job moves on); failed, the model is made from the words instead. */
async function stepPicture(job: string, env: Env, f: typeof fetch): Promise<{ done: false; job?: string; picture?: string; usd?: number; provider?: string }> {
  const [, task, p, words, fc] = job.split("|"), faces = Number(fc) || FACES.figure, fallback = async (): Promise<never> => { void words; throw new Error("the figure's picture could not be made into a model"); }; /* never from words */
  const r = (await (await f(`${TRIPO}/tasks/${task}`, { headers: { authorization: `Bearer ${env.TRIPO_API_KEY}` } })).json().catch(() => null)) as { data?: { status?: string; output?: { generated_image_url?: string; image_url?: string } } } | null, st = r?.data?.status, url = r?.data?.output?.generated_image_url ?? r?.data?.output?.image_url;
  if (st === "success" && url) { try { return { done: false, job: (await startModel({ provider: p, faces }, url, env, f)).job, picture: url, usd: TRIPO_PICTURE_USD }; } catch (e) { if (/busy/i.test((e as Error).message)) return { done: false }; console.warn("[tripo] model from picture refused:", (e as Error).message.slice(0, 300)); /* 12 Dec 2026: the real reason, for us, in the logs (credits, limits) */ if (falOn(env)) { const q = await falQueue(FAL.hunyuan3d, { input_image_url: url }, env, f), [, , status, response] = q.split("|"); return { done: false, job: `falmodel|x|${status}|${response}||${faces}`, provider: "hunyuan3d", picture: url, usd: TRIPO_PICTURE_USD }; } return fallback(); } }
  if (st && !["queued", "running", "success", "unknown"].includes(st)) return fallback(); /* the picture failed: made from words, nothing lost */
  return { done: false }; }
export async function pollModel(job: string, env: Env, f: typeof fetch): Promise<{ done: false; job?: string; picture?: string; usd?: number; provider?: string } | { done: true; url: string }> {
  if (job.startsWith("tripoimg|")) return stepPicture(job, env, f);
  if (job.startsWith("falfig|")) { const [, , , , p, fc] = job.split("|"), r = await falPoll(job, env, f); if (!r.done) return { done: false }; const url = urlOf(r.result); if (!url) throw new Error("the figure's picture was not drawn");
    const m = await figureModel({ provider: p, faces: Number(fc) || FACES.figure, figure: true }, { url }, env, f); return { done: false, job: m.job, provider: m.provider, picture: url, usd: figureDrawUsd(env) }; }
  if (job.startsWith("falpic|") || job.startsWith("falmodel|")) { const [kind, , , , words, fc] = job.split("|"), faces = Number(fc) || FACES.thing, byTripo = async () => { if (!words) throw new Error("the figure's model could not be made from its picture"); if (falFigures(env)) throw new Error("fal could not make it: it stays the engine's own (no Tripo in fal mode)"); const m = await startModelFromWords({ provider: "tripoV31", faces }, unb64(words), env, f); return { done: false as const, job: m.job, provider: m.provider }; };
    let r; try { r = await falPoll(job, env, f); } catch { return byTripo(); } if (!r.done) return { done: false }; const url = urlOf(r.result); if (!url) return byTripo();
    if (kind === "falmodel") return { done: true, url };
    try { const q = await falQueue(FAL.trellis, { image_url: url }, env, f), [, , status, response] = q.split("|"); return { done: false, job: `falmodel|x|${status}|${response}|${words}|${fc}`, picture: url, usd: 0.04 }; } catch { return { ...(await byTripo()), usd: 0.04 }; } }
  if (job.startsWith("tripo|")) { const r = (await (await f(`${TRIPO}/tasks/${job.slice(6)}`, { headers: { authorization: `Bearer ${env.TRIPO_API_KEY}` } })).json().catch(() => null)) as { data?: { status?: string; output?: { pbr_model?: string; model?: string; model_url?: string } } } | null; const st = r?.data?.status; if (st === "success") { const u = r!.data!.output?.pbr_model ?? r!.data!.output?.model ?? r!.data!.output?.model_url /* the v3 API answers model_url */; if (!u) throw new Error("Tripo gave no model"); return { done: true, url: u }; } if (st && !["queued", "running"].includes(st)) throw new Error(`Tripo: ${st}`); return { done: false }; }
  throw new Error("this model was started with fal, which Promis no longer uses: it is made again by Tripo");
}
