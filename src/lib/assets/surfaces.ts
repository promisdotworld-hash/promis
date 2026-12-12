import { LIBRARY, type LibItem } from "./library";

/**
 * SURFACE (2 Dec 2026, docs/loop/SURFACE.md): every ground, street, floor, wall, facade and roof of a world gets a real PBR surface from the
 * CC0 library (Poly Haven and ambientCG textures in public/assetlib/t: colour, normal and roughness maps), picked from the world's OWN words:
 * its design (GDD), its art bible and the space the design built. Nothing here is a template: the same city can be wet asphalt and
 * brutalist concrete for one design and cobblestone and old brick for another, because the words choose. The engine
 * (engine/src/99997b-surface.js) draws the maps in world space (no unwrapping), tinted toward the world's palette, with puddles when it rains.
 * Cel, flat and meme looks keep their own painted shading (a photo texture under a toon ramp reads as noise).
 */
export type SurfaceRole = "ground" | "street" | "floor" | "wall" | "facade" | "roof";
export interface Surface { id: string; c: string; n?: string; r?: string; tint: string; scale: number; strength: number }
export interface Surfaces { v: 1; by: "words"; wet: boolean; ground?: Surface; street?: Surface; floor?: Surface; wall?: Surface; facade?: Surface; roof?: Surface; missing: SurfaceRole[] }

/* the catalogue types a role reads (the first one fits best) and its tile size in metres */
const ROLE: Record<SurfaceRole, { types: string[]; scale: number; strength: number }> = {
  ground: { types: ["ground"], scale: 5, strength: 0.85 },
  street: { types: ["ground"], scale: 4, strength: 0.9 },
  floor: { types: ["floor", "ground"], scale: 2.5, strength: 0.85 },
  wall: { types: ["wall", "floor"], scale: 3, strength: 0.75 },
  facade: { types: ["wall"], scale: 4, strength: 0.55 },
  roof: { types: ["wall", "floor"], scale: 4, strength: 0.7 },
};
/* words that point a role at a surface, beyond the catalogue's own subject words (English and Swedish) */
const HINTS: [RegExp, string[], SurfaceRole[]?][] = [
  [/\b(asfalt\w*|asphalt|tarmac|street|gata|gator|road|väg)\b/i, ["asphalt"]],
  [/\b(wet|rain\w*|regn\w*|blöt\w*|puddle\w*|pöl\w*|storm\w*)\b/i, ["wet"]],
  [/\b(marble|marmor\w*|lobby|bank\w*|palace|palats)\b/i, ["tiles", "floor pattern"], ["floor"]],
  [/\b(tower\w*|torn\w*|city|cities|stad\w*|block|kvarter\w*|skyscraper\w*|downtown|metropol\w*|megacity|cyberpunk|neon)\b/i, ["concrete", "brutalist", "panels"], ["facade", "roof", "wall"]],
  [/\b(concrete|betong|brutalis\w*|bunker|garage|parking)\b/i, ["concrete"]],
  [/\b(factory|fabrik\w*|warehouse|lager\w*|industr\w*|plant|verkstad)\b/i, ["factory", "industrial", "warehouse"]],
  [/\b(server\w*|data ?cent\w*|lab\w*|station|ship|skepp|space|rymd\w*|sci-?fi|hull|reactor)\b/i, ["sci fi", "panels", "metal plate"]],
  [/\b(steel|stål|metal\w*|metall\w*|chrome|krom)\b/i, ["metal"]],
  [/\b(rust\w*|rost\w*|corrod\w*|slum\w*|shack|junk\w*|skrot\w*)\b/i, ["rust", "corrugated"]],
  [/\b(brick|tegel|alley|gränd\w*|backstreet)\b/i, ["brick", "alley"]],
  [/\b(cobble\w*|kullersten|medieval|medeltid\w*|village|by|town square|torg)\b/i, ["cobblestone", "medieval"]],
  [/\b(wood\w*|trä|planks?|plank\w*|cabin|stuga|tavern|krog)\b/i, ["wood", "planks"]],
  [/\b(office|kontor\w*|home|hem|house|hus|apartment|lägenhet|hotel\w*)\b/i, ["plaster", "laminate"]],
  [/\b(hospital|sjukhus|asylum|abandoned|övergiv\w*|horror|skräck\w*)\b/i, ["worn", "old"]],
  [/\b(desert|öken|dune\w*|sand\w*|beach|strand)\b/i, ["sand", "desert", "beach"]],
  [/\b(snow\w*|snö\w*|winter|vinter\w*|arctic|ice|is)\b/i, ["snow", "ice"]],
  [/\b(forest|skog\w*|jungle|djungel|swamp|träsk)\b/i, ["forest", "mud"]],
  [/\b(lava|magma|volcan\w*|vulkan\w*|hell|helvete)\b/i, ["lava"]],
  [/\b(moon|måne\w*|lunar|crater|krater|asteroid)\b/i, ["moon", "crater"]],
  [/\b(candy|candies|godis\w*|lollipops?)\b/i, ["candy"]] /* NO-CANDY: "sweet" or "sugar" alone is not a candy floor */,
  [/\b(grass\w*|gräs\w*|meadow|äng\w*|park|lawn)\b/i, ["grass"]],
  [/\b(rock\w*|klipp\w*|cliff|mountain\w*|berg\w*|cave|grott\w*)\b/i, ["rock", "rocky"]],
];
/** DETEMPLATE: the hints that turn a PLACE into a material ("bank" to marble, "city" to concrete, "lab" to sci-fi panels, "village" to cobble):
    content choices. A designed world names its own materials (GDD art.materials and its spaces' looks), so these are skipped for it;
    the hints that name a material itself (asphalt, wet, steel, brick, wood, sand, snow, lava, rock, grass) still help match the library. */
const PLACE_HINT = (re: RegExp) => /lobby|tower|factory|server|cobble|office|hospital|forest|moon/.test(re.source);
const words = (s: string) => new Set(String(s || "").toLowerCase().split(/[^\p{L}\p{N}-]+/u).filter((w) => w.length > 1));
const hex = (s: unknown, d: string) => (typeof s === "string" && /^#[0-9a-f]{6}$/i.test(s) ? s.toLowerCase() : d);

/** How well one texture fits a role and a world's words (0: not at all). */
export function surfaceScore(t: LibItem, role: SurfaceRole, text: string, styleTags: string[] = [], designed = false): number {
  const R = ROLE[role], ti = R.types.indexOf(t.type); if (ti < 0) return 0;
  const sub = words(t.subject), w = words(text); let s = ti === 0 ? 1 : 0.4;
  for (const x of sub) if (w.has(x)) s += 2;
  for (const [re, hint, only] of HINTS) if ((!only || only.includes(role)) && !(designed && PLACE_HINT(re)) && re.test(text)) for (const h of hint) if (String(t.subject).toLowerCase().includes(h) || t.id.includes(h.split(" ")[0])) s += 1.6;
  for (const st of styleTags) if (t.styles.includes(st)) s += 0.6;
  if (/\bwet\b/.test(t.subject) && !/\b(wet|rain\w*|regn\w*|blöt\w*|storm\w*|puddle\w*)\b/i.test(text)) s -= 3; /* a dry world never gets the wet asphalt */
  return Math.max(0, s);
}

/** The best surface for each role a world has, from its words. `roles` lists what the built space has (a city: ground, street, facade,
    roof; an inside: floor, wall, roof; open land: ground). A role no texture fits well is listed in `missing` (a made texture can fill it). */
export function pickSurfaces(o: { text: string; roles: SurfaceRole[]; palette?: Record<string, unknown> | null; styleTags?: string[]; look?: string | null; weather?: string | null; /** DETEMPLATE: the text is a design's own materials: no place-to-material hints */ designed?: boolean }): Surfaces | null {
  if (o.look && /^(toon|flat|meme)$/.test(o.look)) return null; /* painted looks keep their own shading */
  const P = o.palette || {}, text = `${o.text} ${o.weather ?? ""}`, tex = LIBRARY.filter((x) => x.kind === "texture" && x.maps?.c);
  const wet = /\b(wet|rain\w*|regn\w*|blöt\w*|storm\w*|puddle\w*|pöl\w*|monsoon|downpour|skyfall)\b/i.test(text);
  const tintOf: Record<SurfaceRole, string> = { ground: hex(P.ground, "#808080"), street: hex(P.ground, "#606060"), floor: hex(P.ground, "#909090"), wall: hex(P.wall ?? P.rock, "#a0a0a0"), facade: hex(P.rock ?? P.wall, "#707070"), roof: hex(P.roof ?? P.rock, "#707070") };
  const out: Surfaces = { v: 1, by: "words", wet, missing: [] }, used = new Set<string>();
  for (const role of o.roles) {
    const ranked = tex.map((t) => ({ t, s: surfaceScore(t, role, text, o.styleTags, !!o.designed) - (used.has(t.id) ? 1.2 : 0) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s || a.t.id.localeCompare(b.t.id));
    const best = ranked[0]; if (!best || best.s < 2) { out.missing.push(role); continue; }
    used.add(best.t.id); const R = ROLE[role];
    out[role] = { id: best.t.id, c: best.t.maps!.c!, n: best.t.maps!.n, r: best.t.maps!.r, tint: tintOf[role], scale: R.scale, strength: R.strength };
  }
  return out.ground || out.street || out.floor || out.wall || out.facade || out.roof ? out : { ...out, missing: o.roles };
}

/** The roles a built space has, from its blueprint (the space builder's stage and frame). */
export function surfaceRoles(bp: { mode?: string; interior?: unknown; frame?: { kind?: string } | null; city?: unknown }): SurfaceRole[] {
  if (bp.mode === "interior" || bp.interior) return ["floor", "wall", "roof"];
  if ((bp.frame && bp.frame.kind === "city") || bp.city) return ["street", "ground", "facade", "roof"];
  return ["ground", "wall"];
}
