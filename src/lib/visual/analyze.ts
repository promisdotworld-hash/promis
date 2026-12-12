/**
 * Reading a reference image. Two sources, kept apart:
 *  - measured: the palette, brightness, saturation and contrast are computed from the pixels (k-means in RGB), so they are observed facts;
 *  - interpreted: style, shape language, materials, lighting, environment, mood and spatial layout are read by a vision model, each with a
 *    confidence, and every spatial element says whether it is seen in the picture or only inferred.
 * Several references are merged by role: a lighting reference controls lighting, an architecture reference controls buildings, and so on,
 * so incompatible styles are never averaged into a hybrid. Conflicts are reported.
 */
import { createHash } from "node:crypto";
import { callTool, type ModelCall } from "@/lib/anthropic";
import { VisualAnalysis, type Reference, type Role } from "./schema";

export interface ImageIn { mime: "image/png" | "image/jpeg" | "image/webp"; base64: string; role?: Role; name?: string; source?: Reference["source"]; rights?: Reference["rights"] }
export interface Measured { palette: { hex: string; share: number }[]; brightness: number; saturation: number; contrast: number; temperature: "warm" | "neutral" | "cool"; width: number; height: number }

const toHex = (r: number, g: number, b: number) => "#" + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");
const hsl = (r: number, g: number, b: number) => { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn; const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1)); return { s, l }; };

/** k-means over pixels (deterministic seeds: evenly spread over the sorted luminance), returns colours by share. */
export function kmeans(px: Uint8Array | Buffer, channels: number, k = 8, iters = 12): { hex: string; share: number; rgb: [number, number, number] }[] {
  const n = Math.floor(px.length / channels); if (!n) return []; const pts: [number, number, number][] = []; for (let i = 0; i < n; i++) pts.push([px[i * channels], px[i * channels + 1], px[i * channels + 2]]);
  const sorted = [...pts].sort((a, b) => a[0] + a[1] + a[2] - (b[0] + b[1] + b[2])); let C = Array.from({ length: k }, (_, i) => [...sorted[Math.floor(((i + 0.5) / k) * (n - 1))]] as [number, number, number]);
  const lab = new Int32Array(n);
  for (let it = 0; it < iters; it++) { const sum = C.map(() => [0, 0, 0, 0]); for (let i = 0; i < n; i++) { let best = 0, bd = Infinity; for (let c = 0; c < k; c++) { const d = (pts[i][0] - C[c][0]) ** 2 + (pts[i][1] - C[c][1]) ** 2 + (pts[i][2] - C[c][2]) ** 2; if (d < bd) { bd = d; best = c; } } lab[i] = best; const s = sum[best]; s[0] += pts[i][0]; s[1] += pts[i][1]; s[2] += pts[i][2]; s[3]++; }
    C = C.map((c, j) => (sum[j][3] ? [sum[j][0] / sum[j][3], sum[j][1] / sum[j][3], sum[j][2] / sum[j][3]] : c) as [number, number, number]); }
  const count = new Array(k).fill(0); for (let i = 0; i < n; i++) count[lab[i]]++;
  return C.map((c, j) => ({ hex: toHex(...c), share: +(count[j] / n).toFixed(3), rgb: c })).filter((c) => c.share > 0.005).sort((a, b) => b.share - a.share);
}

/** Measures an image's colour from its pixels. Needs sharp (it ships with Next); without it, returns null and the model's palette is used. */
export async function measure(img: ImageIn): Promise<Measured | null> {
  type Raw = { data: Buffer; info: { width: number; height: number; channels: number } };
  type Sharp = (b: Buffer) => { resize: (w: number, h: number, o?: object) => { removeAlpha: () => { raw: () => { toBuffer: (o: { resolveWithObject: true }) => Promise<Raw> } } }; metadata: () => Promise<{ width?: number; height?: number }> };
  let sharp: Sharp | null = null; try { sharp = ((await import("sharp")) as unknown as { default: Sharp }).default; } catch { return null; }
  if (!sharp) return null;
  const buf = Buffer.from(img.base64, "base64"), meta = await sharp(buf).metadata(), { data, info } = await sharp(buf).resize(96, 96, { fit: "inside" }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const pal = kmeans(data, info.channels, 8); let L = 0, S = 0, L2 = 0, warm = 0; const n = data.length / info.channels;
  for (let i = 0; i < n; i++) { const r = data[i * info.channels], g = data[i * info.channels + 1], b = data[i * info.channels + 2], h = hsl(r, g, b); L += h.l; L2 += h.l * h.l; S += h.s; warm += (r - b) / 255; }
  const mean = L / n, sd = Math.sqrt(Math.max(0, L2 / n - mean * mean)), w = warm / n;
  return { palette: pal.map(({ hex, share }) => ({ hex, share })), brightness: +mean.toFixed(3), saturation: +(S / n).toFixed(3), contrast: +Math.min(1, sd * 3).toFixed(3), temperature: w > 0.06 ? "warm" : w < -0.06 ? "cool" : "neutral", width: meta.width || info.width, height: meta.height || info.height };
}

const SYSTEM = `You are the art director of a game studio, reading a reference image so a 3D game world can be built in its visual language.
Describe what you SEE. Mark each spatial element "observed" if it is visible, "inferred" if it is implied but not shown. Never claim certainty you
do not have: list what one image cannot tell (hidden sides, exact materials, scale) in "uncertain". Give colours as #rrggbb taken from the image.
Style attributes are weights from 0 to 1 for words like anime, cel-shaded, painterly, photorealistic, low-poly, voxel, pixel, retro, cartoon,
watercolor, comic, cinematic, surreal, industrial, cozy (use the words that apply). Mood is the same for cozy, mysterious, epic, dreamlike,
melancholic, playful, dangerous, futuristic, nostalgic, magical, oppressive, peaceful. List in "objects" every distinct thing a builder would
have to make for this world (each building, vehicle, creature and object that the picture actually shows), with where it belongs. Do not name real
people or brands you were not told.`;

const ENUM = (v: string[]) => ({ type: "string", enum: v });
const HEXES = { type: "array", items: { type: "string" }, maxItems: 5 };
const TOOL = { name: "visual_analysis", description: "The structured reading of the reference image.", input_schema: { type: "object", required: ["style", "color", "shape", "lighting", "environment", "mood", "spatial", "uncertain"], properties: {
  style: { type: "object", properties: { summary: { type: "string" }, attributes: { type: "object", additionalProperties: { type: "number" } }, fidelity: ENUM(["stylized", "stylized realistic", "realistic"]), dimension: ENUM(["2d", "2.5d", "3d"]), confidence: { type: "number" } } },
  color: { type: "object", properties: { primary: HEXES, secondary: HEXES, accent: HEXES, shadow: HEXES, highlight: HEXES, fog: HEXES, sky: HEXES, saturation: { type: "number" }, contrast: { type: "number" }, brightness: { type: "number" }, temperature: ENUM(["warm", "neutral", "cool"]) } },
  shape: { type: "object", properties: { rounded: { type: "number" }, chunky: { type: "number" }, organic: { type: "number" }, exaggeration: { type: "number" }, detail: { type: "number" }, edges: ENUM(["soft", "crisp", "outlined"]), notes: { type: "string" } } },
  materials: { type: "array", maxItems: 10, items: { type: "object", properties: { name: { type: "string" }, look: { type: "string" }, confidence: { type: "number" } } } },
  lighting: { type: "object", properties: { time: ENUM(["dawn", "day", "golden", "dusk", "night"]), sunAzimuth: { type: "number" }, sunElevation: { type: "number" }, softness: { type: "number" }, rim: { type: "number" }, scattering: { type: "number" }, emissive: { type: "number" }, grading: { type: "string" }, confidence: { type: "number" } } },
  environment: { type: "object", properties: { terrain: ENUM(["flat", "hills", "mountains", "valley", "island", "coast", "canyon", "urban", "interior"]), biomes: { type: "array", items: { type: "string" } }, vegetation: { type: "array", items: { type: "string" } }, architecture: { type: "array", items: { type: "string" } }, water: ENUM(["none", "river", "lake", "sea", "waterfall", "pond"]), paths: { type: "boolean" }, landmarks: { type: "array", items: { type: "string" } }, props: { type: "array", items: { type: "string" } }, sky: { type: "string" }, weather: ENUM(["clear", "clouds", "rain", "snow", "fog", "storm"]), density: { type: "number" } } },
  mood: { type: "object", additionalProperties: { type: "number" } },
  characters: { type: "array", maxItems: 4, items: { type: "object", properties: { silhouette: { type: "string" }, proportions: { type: "string" }, clothing: { type: "string" }, colors: HEXES, rendering: { type: "string" } } } },
  spatial: { type: "object", properties: { camera: { type: "object", properties: { height: ENUM(["ground", "eye", "elevated", "aerial"]), fov: ENUM(["narrow", "normal", "wide"]) } }, elements: { type: "array", maxItems: 20, items: { type: "object", properties: { what: { type: "string" }, kind: ENUM(["terrain", "vegetation", "building", "water", "landmark", "prop", "character", "sky", "path"]), layer: ENUM(["foreground", "midground", "background"]), x: { type: "number", description: "-1 left .. 1 right" }, scale: ENUM(["small", "medium", "large", "huge"]), provenance: ENUM(["observed", "inferred"]) } } }, traversable: { type: "array", items: { type: "string" } } } },
  objects: { type: "array", maxItems: 24, description: "Every distinct object seen or plainly implied, the important ones first. Buildings, vehicles, props, distinctive plants (palm, bamboo), landmarks, furniture and machines for interiors.", items: { type: "object", required: ["name", "kind", "placement"], properties: { name: { type: "string", description: "a few words: 'pirate ship', 'wooden dock', 'palm tree'" }, kind: ENUM(["building", "prop", "vehicle", "vegetation", "landmark", "creature", "character", "furniture", "machine", "light"]), placement: ENUM(["water", "shore", "cliff", "plaza", "path", "forest", "field", "village", "wall", "floor", "corner", "ceiling", "anywhere"]), count: { type: "number", description: "how many a world of this kind should have" }, size: { type: "number", description: "its largest dimension in metres (a console 4 m long and 1.2 m tall is 4)" }, prominence: { type: "number" }, at: { ...ENUM(["center", "back", "left", "right", "front", "sides", "corners", "around", "anywhere"]), description: "indoors: where it stands as seen from the camera. back = against the far wall, sides = rows along both side walls, center = in the middle of the room" }, look: { type: "string", description: "how it looks: shape, colours, materials" }, provenance: ENUM(["observed", "inferred"]) } } },
  interior: { type: "object", description: "only for an interior", properties: { rooms: { type: "number" }, kind: ENUM(["bunker", "lab", "datahall", "industrial", "house", "castle", "shop", "station"]), ceiling: { type: "number" }, floor: { type: "string" }, walls: { type: "string" } } },
  uncertain: { type: "array", items: { type: "string" } },
} } };

/** No picture, only words: the art director imagines the reference the creator describes and reads it the same way. Every element is
    marked inferred (nothing was seen), and the palette is chosen, not measured. Used by the Creation Director for "create a world like...". */
export async function analyzeText(prompt: string, o: { sink: ModelCall[]; signal?: AbortSignal; call?: typeof callTool }): Promise<VisualAnalysis> {
  const r = await (o.call ?? callTool)<Record<string, unknown>>({ system: SYSTEM.replace("reading a reference image", "imagining the reference image a creator describes in words"), user: `There is no image. Imagine the key art for this request as one finished painting and read it as you would a reference: every object it would show, the palette, the light, the land, the water, the buildings, the layout, the camera. Mark everything as inferred. The request: ${prompt.slice(0, 6000)}`, tool: TOOL, maxTokens: 5000, signal: o.signal, meter: { label: "Imagine the world", sink: o.sink } });
  const a = VisualAnalysis.parse(r.input); a.uncertain = [...a.uncertain, "Read from words only: no reference image was given."].slice(0, 12); return a;
}

/** Reads one image with the vision model and folds in the measured colour. Model calls are metered into sink. */
export async function analyzeImage(img: ImageIn, o: { sink: ModelCall[]; signal?: AbortSignal; note?: string; call?: typeof callTool }): Promise<VisualAnalysis> {
  const m = await measure(img).catch(() => null);
  const r = await (o.call ?? callTool)<Record<string, unknown>>({ system: SYSTEM, user: `Read this reference${img.role ? ` (its role: ${img.role})` : ""}.${o.note ? ` The creator says: ${o.note}` : ""}${m ? ` Measured from its pixels: brightness ${m.brightness}, saturation ${m.saturation}, contrast ${m.contrast}, ${m.temperature}; palette ${m.palette.slice(0, 6).map((p) => p.hex).join(" ")}.` : ""}`, images: [{ mediaType: img.mime === "image/webp" ? "image/png" : img.mime, data: img.base64 }], tool: TOOL, maxTokens: 5000, signal: o.signal, meter: { label: "Read the reference", sink: o.sink } });
  const a = VisualAnalysis.parse(r.input);
  if (m) { a.color.measured = m.palette; a.color.brightness = m.brightness; a.color.saturation = m.saturation; a.color.contrast = m.contrast; a.color.temperature = m.temperature; }
  return a;
}

export const sha = (b64: string) => createHash("sha256").update(Buffer.from(b64, "base64")).digest("hex");

/** What each role controls in the merged analysis. A reference without a role, or the only one, controls everything. */
const CONTROLS: Record<Role, (keyof VisualAnalysis)[]> = { world: ["style", "color", "shape", "materials", "lighting", "environment", "mood", "spatial", "uncertain"], character: ["characters"], architecture: ["shape", "materials"], lighting: ["lighting"], ui: [], palette: ["color"], object: ["materials"], brand: ["color"] };

/** Merges analyses by role. Returns the merged view and the conflicts found (e.g. a realistic and a cartoon reference). */
export function mergeAnalyses(list: { role: Role; a: VisualAnalysis }[]): { merged: VisualAnalysis; conflicts: string[] } {
  if (!list.length) throw new Error("no reference");
  const base = list.find((x) => x.role === "world") ?? list[0], merged: VisualAnalysis = JSON.parse(JSON.stringify(base.a)), conflicts: string[] = [];
  for (const x of list) { if (x === base) continue; for (const k of CONTROLS[x.role] ?? []) (merged as Record<string, unknown>)[k] = JSON.parse(JSON.stringify(x.a[k])); }
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) { const a = list[i].a.style.fidelity, b = list[j].a.style.fidelity; if (a !== b) conflicts.push(`The ${list[i].role} reference is ${a} and the ${list[j].role} reference is ${b}: each controls only its own part (${list[i].role}: ${CONTROLS[list[i].role].join(", ") || "nothing"}; ${list[j].role}: ${CONTROLS[list[j].role].join(", ") || "nothing"}).`); }
  return { merged, conflicts };
}
