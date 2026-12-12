/* LOOK-C: one concept key-art picture per world, drawn from its art bible by the cheapest good picture maker Promis already uses (fal
   nano-banana, about 0.04 USD), kept in the store and cached by theme and subject, so the same idea in the same look is drawn once. The art
   critic (src/lib/quality/art-critic.ts) shows it to the model next to the built world: "make it look like this". One step per call, never
   long: start, then poll; a picture that fails leaves the world as it is (the critic then judges against the bible alone). */
import crypto from "node:crypto";
import { startSheetPicture, pollPicture, falOn } from "@/lib/creation/fal3d";
import type { ArtBible } from "./art";

type Env = Record<string, string | undefined>;
export const KEY_ART_USD = 0.04, KEY_ART_MODEL = "fal-ai/nano-banana";
export interface KeyArtIO { getDoc: (k: string) => Promise<{ base64?: string; url?: string } | null>; putDoc: (k: string, d: unknown) => Promise<void> }

const subjectOf = (words: string) => String(words || "").toLowerCase().replace(/[^a-z0-9åäö ]+/g, " ").replace(/\b(a|an|the|with|and|of|in|on|game|make|me|i|want)\b/g, " ").replace(/\s+/g, " ").trim().slice(0, 200);
/** Where the picture is kept: one doc per theme and subject (the cache: the same idea in the same look is never drawn twice). */
export const keyArtKey = (art: Pick<ArtBible, "theme" | "time">, words: string) => `art/key/${crypto.createHash("sha256").update(`${art.theme}|${art.time}|${subjectOf(words)}`).digest("hex").slice(0, 32)}.json`;

/** What the picture asks for: one wide establishing shot of the world, in its palette, materials and light, with its landmarks in view. */
export function keyArtPrompt(art: ArtBible, words: string): string {
  const light = art.time === "night" ? "at night, moonlit" : art.time === "dusk" ? "at dusk" : art.time === "golden" ? "in warm golden-hour light" : art.time === "overcast" ? "under an overcast sky" : "in bright clear daylight";
  return [`Concept key art for an original 3D video game world, one wide cinematic establishing shot ${light}.`, `The world: ${String(words).replace(/\u2014/g, ",").slice(0, 500)}.`,
    `Mood: ${art.mood}. Palette: ${art.palette.map((c) => `${c.role} ${c.hex}`).join(", ")}.`, `Materials: ground of ${art.materials.ground}, walls of ${art.materials.wall}, roofs of ${art.materials.roof}, accents of ${art.materials.accent}.`,
    `Shape language: ${art.shapes}. In view: ${art.landmarks.join(", ")}.`, `Stylised high quality game art, rich layered detail, strong silhouettes, depth with foreground, middle ground and background, readable composition. No text, no logos, no interface, no existing characters.`].join(" ").slice(0, 2400);
}

/** One step of the picture: wanted (or cached), drawing (polled), done or failed. Never throws. */
export async function stepKeyArt(art: ArtBible, words: string, io: KeyArtIO, env: Env, f: typeof fetch): Promise<NonNullable<ArtBible["keyArt"]>> {
  const k0 = art.keyArt ?? { prompt: keyArtPrompt(art, words), model: KEY_ART_MODEL, usd: 0, state: "wanted" as const }, doc = keyArtKey(art, words);
  if (k0.state === "done" || k0.state === "failed") return k0;
  try {
    if (k0.state === "wanted") {
      const kept = await io.getDoc(doc).catch(() => null); if (kept?.base64) return { ...k0, doc, url: kept.url, cached: true, usd: 0, state: "done" };
      if (!falOn(env)) return { ...k0, state: "failed" };
      const job = await startSheetPicture(k0.prompt, env, f); return { ...k0, job, usd: KEY_ART_USD, state: "drawing" };
    }
    const r = await pollPicture(String(k0.job ?? ""), env, f); if (!r.done) return k0;
    const res = await f(r.url); if (!res.ok) return { ...k0, state: "failed" }; const buf = Buffer.from(await res.arrayBuffer()); if (buf.length < 1000 || buf.length > 6_000_000) return { ...k0, state: "failed" };
    await io.putDoc(doc, { base64: buf.toString("base64"), url: r.url, bytes: buf.length, at: new Date().toISOString() });
    return { ...k0, doc, url: r.url, job: undefined, state: "done" };
  } catch { return { ...k0, state: "failed" }; }
}

/** The kept picture, as the critic sends it to the model (base64), or null. */
export async function keyArtImage(art: ArtBible | null | undefined, io: KeyArtIO, words = ""): Promise<{ mediaType: "image/png" | "image/jpeg"; data: string } | null> {
  if (!art) return null; const doc = art.keyArt?.doc ?? (words ? keyArtKey(art, words) : null); if (!doc) return null; /* a later version written before the picture landed still finds it: the key is the theme and the words */
  const d = await io.getDoc(doc).catch(() => null); if (!d?.base64) return null;
  return { mediaType: d.base64.startsWith("/9j/") ? "image/jpeg" : "image/png", data: d.base64 };
}
