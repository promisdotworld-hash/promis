/* FREE MODE (12 Dec 2026, the owner: "ta av promis spärrarna och låta den skapa ett sånt där bil spel bara för o se vad den gör").
   No engine, no kits, no blueprint: the model writes one complete game as one HTML file, from the creator's words alone, with three.js
   from a CDN and everything else (models, textures, sound) made in code. Admin only while it is an experiment. The file is served from
   promis.world under a sandbox policy (an opaque origin: no cookies, no storage of the site, no access to the app), never inline.
   Then it keeps going (the owner: "fortsätter utveckla på spelet tills de blir mycket mycket mycket bättre"): round after round the model
   plays its own game in its head as a demanding player and art director, fixes what is broken and makes it better, and returns the whole
   file again. Every round runs in its own request (each has the full time limit), started by the round before it. A round whose file is
   broken (cut off, or its script does not parse) is not shown: the last good version stays and the fault goes into the next round. */
import { createHmac, timingSafeEqual } from "node:crypto";
import { streamText, stripFences, modelName, type ModelCall } from "@/lib/anthropic";
import { store } from "@/lib/store";
import { lookAt, lookLine, type Look } from "./free-eyes";
import { shotsAvailable } from "@/lib/shots";

export interface FreeGame { id: string; prompt: string; state: "making" | "improving" | "done" | "failed"; at: string; doneAt?: string; model: string; html?: string; error?: string; ms?: number; usage?: { inputTokens: number; outputTokens: number };
  /** rounds of improvement asked for, and done so far */ rounds?: number; round?: number; notes?: string[]; /** what the last run in a browser showed */ seen?: { errors: string[]; shots: number; ms: number }; fault?: string; origin?: string; roundAt?: string }
export const freeKey = (id: string) => { if (!/^fg_[a-z0-9]{8,24}$/.test(id)) throw new Error("invalid id"); return `free/${id}.json`; };
export const FREE_ROUNDS = () => Math.max(0, Math.min(8, Number(process.env.PROMIS_FREE_ROUNDS ?? 5) || 0));

export const FREE_SYSTEM = `You are the best game developer in the world, with a small studio's taste for feel, juice and visual polish. You write one complete, finished, fun 3D browser game as ONE self-contained HTML file.
Rules of the file:
- Three.js 0.160 only, through an import map: "three": "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js" and "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/". No other libraries, no other network requests.
- No image, model or sound files: every mesh, material, texture (canvas), particle and sound (WebAudio) is made in code. Make them look great: good proportions, bevels, emissive details, real lighting and shadows, post-processing (EffectComposer with UnrealBloomPass and an OutputPass), fog, particles, camera motion, screen effects.
- It must run on a phone and on a computer: on-screen touch controls when the device has touch, keyboard and mouse otherwise; resize correctly; devicePixelRatio capped at 2 (1.5 on phones); a steady frame rate.
- A real game: a title screen with a play button, a clear goal, rising challenge, win and lose, a HUD, a results screen and restart. Make the first ten seconds exciting.
- Original names, characters, vehicles and places only: no real brands, games, films or people.
- Write the whole file. Return only the HTML, starting with <!doctype html>, with no explanation and no code fences.`;

export const IMPROVE_SYSTEM = `${FREE_SYSTEM}
You are now improving a game you already wrote. First play it in your head, second by second, as a demanding player on a phone and on a computer, and as an art director: find every bug (anything that would throw, a control that does nothing on touch, things that fall through the floor or clip, a camera that fights the player, a goal that cannot be reached, a frame-rate killer), fix all of them, then make the game much better: how it looks (models with more detail and character, lighting, materials, effects), how it feels (speed, impact, sound, camera, feedback), what there is to do (content, variety, a rising challenge) and its polish (title, HUD, results). Keep everything that already works. Begin the file with an HTML comment <!-- round notes: ... --> of at most three lines saying what you fixed and improved. Return the whole improved file.`;

/** The script of a file, checked for syntax only (never run): imports and exports are taken out and the rest parsed as an async body. */
export function scriptFault(html: string): string | null {
  const scripts = [...html.matchAll(/<script(?![^>]*type=["']importmap["'])([^>]*)>([\s\S]*?)<\/script>/gi)].map((m) => m[2]).filter((s) => s.trim());
  if (!scripts.length) return "the file has no game script";
  const AsyncFn = Object.getPrototypeOf(async function () {}).constructor as new (body: string) => unknown;
  for (const s of scripts) {
    const body = s.replace(/^\s*import\s+(?:[\s\S]*?\s+from\s+)?["'][^"']+["']\s*;?/gm, "").replace(/^\s*export\s+(default\s+)?/gm, "").replace(/import\.meta/g, "({})");
    try { new AsyncFn(body); } catch (e) { return `the game script does not parse: ${String((e as Error).message).slice(0, 160)}`; }
  }
  return null;
}
const clean = (text: string) => { let html = stripFences(text).trim(); const at = html.search(/<!--\s*round notes|<!doctype html|<html/i); if (at > 0) html = html.slice(at); return html; };
const notesOf = (html: string) => (/<!--\s*round notes:\s*([\s\S]*?)-->/i.exec(html)?.[1] ?? "").replace(/\s+/g, " ").trim().slice(0, 300);

export async function writeFreeGame(prompt: string, o: { sink?: ModelCall[]; signal?: AbortSignal; write?: typeof streamText; current?: string; fault?: string; round?: number; look?: Look | null } = {}): Promise<{ html: string; usage: { inputTokens: number; outputTokens: number } }> {
  const run = o.write ?? streamText, sink = o.sink ?? [];
  const user = o.current
    ? `The game the creator asked for:\n${prompt.slice(0, 4000)}\n\nThis is round ${o.round ?? 1} of improving it.${o.fault ? `\nThe last attempt was not shown because ${o.fault}. Fix that first.` : ""}${o.look ? `\n\n${lookLine(o.look)}` : ""}\n\nYour current game, the whole file:\n${o.current}`
    : `The game the creator asked for:\n${prompt.slice(0, 4000)}\n\nMake it as good as you possibly can.`;
  const r = await run({ system: o.current ? IMPROVE_SYSTEM : FREE_SYSTEM, user, ...(o.look?.shots.length ? { images: o.look.shots.map((x) => ({ mediaType: x.mediaType, data: x.data })) } : {}), maxTokens: 24000, signal: o.signal, meter: { label: o.current ? "Free game round" : "Free game", sink } });
  const html = clean(r.text);
  if (!/<html[\s>]/i.test(html) || !/<script/i.test(html)) throw new Error(r.truncated ? "the game was cut off before it was finished" : "the model did not return a game file");
  if (r.truncated && !/<\/html>\s*$/i.test(html)) throw new Error("the game was cut off before it was finished");
  const f = scriptFault(html); if (f) throw new Error(f);
  return { html, usage: { inputTokens: r.usage.inputTokens, outputTokens: r.usage.outputTokens } };
}

/** The key a round is started with, so only Promis itself can start one. */
const roundKey = (id: string) => createHmac("sha256", process.env.PROMIS_SESSION_SECRET || process.env.PROMIS_PLAY_SECRET || "dev-free-rounds").update(`free-round:${id}`).digest("hex");
export const roundKeyOk = (id: string, k: string | null) => { if (!k) return false; const a = Buffer.from(roundKey(id)), b = Buffer.from(k); return a.length === b.length && timingSafeEqual(a, b); };
type Kick = (id: string, origin?: string) => Promise<void>;
/** Starts the next round in a request of its own. */
export const kickRound: Kick = async (id, origin) => { if (!origin) return; try { await fetch(`${origin}/api/free/${id}/round`, { method: "POST", headers: { "x-free-round": roundKey(id) } }); } catch (e) { console.warn(`[free] could not start the next round of ${id}: ${String(e).slice(0, 120)}`); } };

const add = (a: { inputTokens: number; outputTokens: number } | undefined, b: { inputTokens: number; outputTokens: number }) => ({ inputTokens: (a?.inputTokens ?? 0) + b.inputTokens, outputTokens: (a?.outputTokens ?? 0) + b.outputTokens });

export async function makeFreeGame(id: string, prompt: string, o: { write?: typeof streamText; rounds?: number; origin?: string; kick?: Kick } = {}): Promise<FreeGame> {
  const t0 = Date.now(), rounds = o.rounds ?? FREE_ROUNDS(), base: FreeGame = { id, prompt, state: "making", at: new Date().toISOString(), model: modelName(), rounds, round: 0, notes: [], origin: o.origin };
  await store.putDoc(freeKey(id), base);
  try {
    const { html, usage } = await writeFreeGame(prompt, { write: o.write });
    const next: FreeGame = { ...base, state: rounds > 0 ? "improving" : "done", html, usage, ms: Date.now() - t0, roundAt: new Date().toISOString(), ...(rounds > 0 ? {} : { doneAt: new Date().toISOString() }) };
    await store.putDoc(freeKey(id), next); if (rounds > 0) await (o.kick ?? kickRound)(id, o.origin); return next;
  } catch (e) { const failed: FreeGame = { ...base, state: "failed", error: String((e as Error)?.message ?? e).slice(0, 300), ms: Date.now() - t0 }; await store.putDoc(freeKey(id), failed); return failed; }
}

/** One round: the model improves its game; a good file replaces the shown one, a broken one is noted for the next round. */
export async function improveRound(id: string, o: { write?: typeof streamText; kick?: Kick; look?: ((html: string) => Promise<Look>) | false } = {}): Promise<FreeGame | null> {
  const g = await store.getDoc<FreeGame>(freeKey(id)); if (!g || g.state !== "improving" || !g.html) return g;
  const round = (g.round ?? 0) + 1, t0 = Date.now(); let next: FreeGame;
  /* the eyes: the game is run for real first, and the model gets its pictures and errors */
  let look: Look | null = null; const see = o.look === false ? null : o.look ?? (shotsAvailable() ? (h: string) => lookAt(h) : null);
  if (see) { try { look = await Promise.race([see(g.html), new Promise<null>((r) => setTimeout(() => r(null), 90000))]); } catch (e) { console.warn(`[free] could not run ${id} to look at it: ${String(e).slice(0, 160)}`); } }
  try { const { html, usage } = await writeFreeGame(g.prompt, { write: o.write, current: g.html, fault: g.fault, round, look }); next = { ...g, html, usage: add(g.usage, usage), round, fault: undefined, seen: look ? { errors: look.errors, shots: look.shots.length, ms: look.ms } : undefined, notes: [...(g.notes ?? []), notesOf(html) || `round ${round}`].slice(-8) }; }
  catch (e) { next = { ...g, round, fault: String((e as Error)?.message ?? e).slice(0, 200), notes: [...(g.notes ?? []), `round ${round}: not shown (${String((e as Error)?.message ?? e).slice(0, 80)})`].slice(-8) }; }
  next.ms = (g.ms ?? 0) + (Date.now() - t0); next.roundAt = new Date().toISOString();
  if (round >= (g.rounds ?? 0)) { next.state = "done"; next.doneAt = new Date().toISOString(); }
  await store.putDoc(freeKey(id), next); if (next.state === "improving") await (o.kick ?? kickRound)(id, g.origin); return next;
}

/** The policy a free game is served under: its own opaque origin, scripts and the CDN only. */
export const FREE_CSP = "sandbox allow-scripts allow-pointer-lock allow-popups; default-src 'none'; script-src 'unsafe-inline' https://cdn.jsdelivr.net; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; connect-src https://cdn.jsdelivr.net data: blob:; worker-src blob:; font-src data:";
