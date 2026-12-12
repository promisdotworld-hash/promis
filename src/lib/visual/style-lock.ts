/**
 * Promis Style Lock: the approved design language of a world, made from the reference analysis. Every later generation (characters,
 * buildings, trees, rocks, props, weapons, UI, VFX) is told the lock's brief, and every result can be checked against it: a house that comes
 * back as realistic European stone in an anime village is found by its distance from the lock, and sent back for regeneration.
 * The lock is not a cage: exceptions can be allowed (a realistic object on purpose), and the style can be changed deliberately, which
 * writes a new lock and keeps the scene and game data.
 */
import { compileStyle, styleById } from "@/lib/style-compiler";
import type { StyleLock, VisualAnalysis } from "./schema";

type RGB = [number, number, number];
export const rgb = (h: string): RGB => { const v = parseInt(h.slice(1), 16); return [(v >> 16) & 255, (v >> 8) & 255, v & 255]; };
export const hexOf = (c: RGB) => "#" + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");
/** CIE Lab, for distances that match how different colours look */
export function lab([r, g, b]: RGB): RGB { const f = (c: number) => { c /= 255; return c > 0.04045 ? ((c + 0.055) / 1.055) ** 2.4 : c / 12.92; }; const R = f(r), G = f(g), B = f(b); let x = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047, y = R * 0.2126 + G * 0.7152 + B * 0.0722, z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883; const t = (v: number) => (v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116); x = t(x); y = t(y); z = t(z); return [116 * y - 16, 500 * (x - y), 200 * (y - z)]; }
export const deltaE = (a: string, b: string) => { const p = lab(rgb(a)), q = lab(rgb(b)); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
const hsv = (h: string) => { const [r, g, b] = rgb(h).map((v) => v / 255); const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; let hu = 0; if (d) hu = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return { h: (hu * 60 + 360) % 360, s: mx ? d / mx : 0, v: mx }; };
const mix = (a: string, b: string, t: number) => { const p = rgb(a), q = rgb(b); return hexOf([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t]); };

/** Picks the colour in the list closest to a hue band and saturation, or a default. */
function pick(cols: string[], test: (c: { h: number; s: number; v: number }, hex: string) => number, fallback: string): string { let best = fallback, bs = 0; for (const c of cols) { const sc = test(hsv(c), c); if (sc > bs) { bs = sc; best = c; } } return best; }
const band = (h: number, lo: number, hi: number) => (lo <= hi ? h >= lo && h <= hi : h >= lo || h <= hi);

/** The palette tokens a world is built with, from the measured colours first (observed), then the colours the model read. */
export function paletteTokens(a: VisualAnalysis): StyleLock["palette"] {
  const share = new Map(a.color.measured.map((m) => [m.hex, m.share])), measured = a.color.measured.map((m) => m.hex), all = [...measured, ...a.color.primary, ...a.color.secondary, ...a.color.accent, ...a.color.highlight, ...a.color.sky, ...a.color.fog, ...a.color.shadow];
  /* foliage is the green that covers the most of the picture (measured share), not the brightest one: a forest reads by its mass */
  const greens = all.filter((c) => { const v = hsv(c); return band(v.h, 65, 150) && v.s > 0.22; }); /* true greens: teal and turquoise are water, not grass */
  /* a painting shades its greens dark; a lit 3D canopy needs its mid tone, so the chosen green is lifted to a value a toon light can carry */
  const lift = (h: string, vMin: number, sMin: number) => { const c = hsv(h), v = Math.max(vMin, c.v), sat = Math.max(sMin, c.s), f = (n: number) => { const k = (n + c.h / 60) % 6; return v - v * sat * Math.max(0, Math.min(k, 4 - k, 1)); }; return hexOf([f(5) * 255, f(3) * 255, f(1) * 255]); };
  const byMass = [...greens].sort((x, y) => (share.get(y) ?? 0.02) * (0.35 + hsv(y).v) - (share.get(x) ?? 0.02) * (0.35 + hsv(x).v)), foliage = byMass.length ? lift(byMass[0], 0.52, 0.45) : "#4f9a3c";
  const grass = byMass.length ? lift([...greens].sort((x, y) => hsv(y).v * (share.get(y) ?? 0.02) - hsv(x).v * (share.get(x) ?? 0.02))[0], 0.62, 0.42) : null;
  const sky = a.color.sky.find((c) => band(hsv(c).h, 185, 250) && hsv(c).v > 0.45) ?? a.color.sky.find((c) => hsv(c).v > 0.45) ?? pick(all, (c) => (band(c.h, 185, 250) ? c.v * (0.5 + c.s * 0.5) : 0), a.lighting.time === "night" ? "#1a2240" : "#8ec9f0");
  /* water is the most present cyan-to-blue that is not the sky itself */
  const water = pick(all.filter((c) => deltaE(c, sky) > 12), (c, hx) => (band(c.h, 155, 225) ? (c.s * c.v + 0.1) * (0.4 + (share.get(hx) ?? 0.03) * 6) : 0), mix(sky, "#1d6f9a", 0.5));
  const ground = pick(all, (c) => (band(c.h, 20, 60) && c.s < 0.65 && c.v > 0.3 ? 1 - Math.abs(c.v - 0.65) : 0), mix(foliage, "#b89a6a", 0.6));
  const rock = pick(all, (c) => (c.s < 0.25 && c.v > 0.25 && c.v < 0.8 ? 1 - c.s : 0), "#8a8580");
  const roof = pick([...a.color.accent, ...all], (c) => ((band(c.h, 340, 25) || band(c.h, 160, 200)) && c.s > 0.35 ? c.s : 0), "#c0453a");
  const wall = pick(all, (c) => (c.s < 0.3 && c.v > 0.7 ? c.v : 0), "#efe6d6");
  const wood = pick(all, (c) => (band(c.h, 10, 40) && c.s > 0.35 && c.v < 0.6 ? c.s : 0), "#7a4b2a");
  const accent = a.color.accent[0] ?? pick(all, (c) => c.s * c.v, "#ff7a2a"), sun = a.color.highlight[0] ?? (a.lighting.time === "golden" || a.lighting.time === "dusk" ? "#ffcf8a" : "#fff6e0");
  const blossom = pick(all, (c) => (band(c.h, 300, 355) && c.v > 0.7 && c.s > 0.12 ? c.v * c.s + 0.2 : 0), "#f5b6cf");
  return { blossom, grass: grass ?? ground, ground, foliage, foliageDark: mix(foliage, "#0b2a1a", 0.35), rock, roof, wall, wood, water, sky, skyLow: a.color.sky[1] ?? mix(sky, "#ffffff", 0.45), fog: a.color.fog[0] ?? mix(sky, "#ffffff", 0.3), accent, sun };
}

const top = (r: Record<string, number>, n: number) => Object.entries(r).sort((x, y) => y[1] - x[1]).slice(0, n).map(([k]) => k);

/** The lock a world is built with. Its id is stable for the same analysis. */
/** DETEMPLATE-2: a designed world's compiled style comes from the renderer its design picked (a technique map), never from words in a sentence */
const BY_RENDERER: Record<string, string> = { painted: "watercolor", toon: "cartoon", lowpoly: "lowpoly", realistic: "photoreal", cyberpunk: "retrofuturism", pixel: "pixel", voxel: "voxel", watercolor: "watercolor", clay: "clay", gothic: "dark-fantasy", candy: "cartoon", scifi: "scifi", alien: "scifi", anime: "anime", comic: "comic", retro: "n64" };
export function lockFrom(a: VisualAnalysis, o: { exceptions?: StyleLock["exceptions"]; prompt?: string; /** DETEMPLATE-2 */ renderer?: string } = {}): StyleLock {
  const styleWords = top(a.style.attributes, 5), text = `${o.prompt ?? ""} ${styleWords.join(" ")} ${a.style.summary}`, byR = o.renderer ? BY_RENDERER[o.renderer] : undefined, cs = byR ? styleById(byR) : compileStyle(text), palette = paletteTokens(a);
  const forbidden: string[] = []; if (a.style.fidelity === "stylized") forbidden.push("photorealistic textures", "realistic proportions"); if (a.style.fidelity === "realistic") forbidden.push("cartoon proportions", "flat toon shading");
  if ((a.style.attributes.anime ?? 0) > 0.5) forbidden.push("western realistic architecture", "generic low-poly"); if (a.shape.rounded > 0.65) forbidden.push("sharp angular silhouettes"); if (a.shape.rounded < 0.35) forbidden.push("blobby rounded shapes");
  const rules = [
    `Style: ${a.style.summary || styleWords.join(", ")}.`, `Fidelity: ${a.style.fidelity}.`,
    `Shapes: ${a.shape.rounded > 0.6 ? "rounded, soft" : a.shape.rounded < 0.4 ? "angular, crisp" : "balanced"}, ${a.shape.chunky > 0.6 ? "chunky" : "delicate"}, ${a.shape.detail > 0.6 ? "richly detailed" : a.shape.detail < 0.35 ? "simple, few details" : "moderate detail"}, ${a.shape.edges} edges.`,
    `Palette: ${Object.entries(palette).slice(0, 9).map(([k, v]) => `${k} ${v}`).join(", ")}.`,
    `Materials: ${a.materials.slice(0, 5).map((m) => m.look || m.name).join("; ") || "as in the reference"}.`,
    `Light: ${a.lighting.time}, ${a.lighting.softness > 0.6 ? "soft" : "hard"} shadows${a.lighting.rim > 0.5 ? ", strong rim light" : ""}${a.lighting.grading ? `, ${a.lighting.grading}` : ""}.`,
    ...(a.environment.architecture.length ? [`Architecture: ${a.environment.architecture.slice(0, 4).join(", ")}.`] : []),
  ];
  const brief = `${rules.join(" ")} Never: ${forbidden.join(", ") || "anything outside this style"}.`.slice(0, 1200);
  const id = "lock_" + Buffer.from(brief).toString("base64").replace(/[^a-z0-9]/gi, "").slice(-12);
  return { id, approvedAt: null, engineArt: cs.engineArt, styleId: cs.id, palette, shape: { rounded: a.shape.rounded, chunky: a.shape.chunky, detail: a.shape.detail, edges: a.shape.edges }, rules, forbidden, exceptions: o.exceptions ?? [], brief };
}

/** The prompt for one asset of the world, in the lock's language. Kind is what it is (a house, a tree, a hero). */
export const assetPrompt = (lock: StyleLock, kind: string, subject: string) => `${subject}. A single ${kind} for a game, isolated, full view, neutral background. ${lock.brief}`.slice(0, 1600);

export interface LockCheck { distance: number; ok: boolean; reasons: string[] }
/**
 * How far something (its own analysis: a rendered capture of the world, or a picture of one generated asset) strays from the lock.
 * 0 is identical; above 0.35 it does not belong. Measured parts: palette (Lab distance of each lock colour to the nearest colour of the
 * thing), fidelity, shape. Words the lock forbids that appear in its description count too. An allowed exception is never flagged.
 */
export function checkAgainstLock(lock: StyleLock, a: VisualAnalysis, what = "", o: { usePalette?: boolean } = {}): LockCheck {
  if (lock.exceptions.some((e) => what && what.toLowerCase().includes(e.what.toLowerCase()))) return { distance: 0, ok: true, reasons: ["an allowed exception"] };
  const reasons: string[] = []; let d = 0;
  const cols = [...a.color.measured.map((m) => m.hex), ...a.color.primary, ...a.color.secondary];
  if (o.usePalette !== false && cols.length) { const keys = ["foliage", "ground", "sky", "roof", "wall"] as const, dist = keys.map((k) => Math.min(...cols.map((c) => deltaE(lock.palette[k], c)))), avg = dist.reduce((x, y) => x + y, 0) / dist.length; const pd = Math.min(1, Math.max(0, (avg - 12) / 40)); d += pd * 0.4; if (pd > 0.3) reasons.push(`palette strays (average colour distance ${avg.toFixed(0)})`); }
  const fid = ["stylized", "stylized realistic", "realistic"], fd = Math.abs(fid.indexOf(a.style.fidelity) - fid.indexOf(lockFidelity(lock))) / 2; d += fd * 0.35; if (fd > 0) reasons.push(`fidelity is ${a.style.fidelity}, the lock is ${lockFidelity(lock)}`);
  const sd = (Math.abs(a.shape.rounded - lock.shape.rounded) + Math.abs(a.shape.chunky - lock.shape.chunky)) / 2; d += sd * 0.25; if (sd > 0.3) reasons.push(`shapes are ${a.shape.rounded > lock.shape.rounded ? "rounder" : "more angular"} than the lock`);
  const text = `${a.style.summary} ${Object.keys(a.style.attributes).join(" ")} ${what}`.toLowerCase(); for (const f of lock.forbidden) { const w = f.toLowerCase().split(" ").filter((x) => x.length > 4); if (w.length && w.every((x) => text.includes(x))) { d += 0.15; reasons.push(`shows what the lock forbids: ${f}`); } }
  d = +Math.min(1, d).toFixed(3); return { distance: d, ok: d <= 0.35, reasons };
}
const lockFidelity = (lock: StyleLock) => (lock.rules.find((r) => r.startsWith("Fidelity:")) || "Fidelity: stylized.").replace(/^Fidelity: /, "").replace(/\.$/, "");
