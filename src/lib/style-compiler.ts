/**
 * Style compiler: turns an art direction in words into what the engine draws with: the engine look, lighting, post, materials,
 * geometry, animation language, effects, the kind of nature and the interface. One rule above all: a style changes how the world
 * is drawn, never what is in it. Every style gets the same world features (wind, moving clouds, water, vegetation, atmosphere,
 * daylight, ambient sound); tests/style-compiler.test.ts fails if a style drops one.
 * Every style says how the engine supports it today: "native" (the engine has this look), or "approximated" (drawn with the
 * nearest look the engine has, and the gap is named). Pure, no model call.
 */
export const WORLD_FEATURES = ["wind", "clouds", "water", "vegetation", "atmosphere", "daylight", "ambience"] as const;
export type WorldFeature = (typeof WORLD_FEATURES)[number];
export type EngineArt = "toon" | "pixel" | "ink" | "noir" | "psx" | "synth" | "painted" | "clean" | "anime" | "cinematic";

export interface CompiledStyle {
  id: string; name: string; support: "native" | "approximated"; gap: string;
  engineArt: EngineArt; lighting: string; post: { bloom: number; exposure: number; outline: boolean; grain: number };
  materials: string; geometry: string; animation: string; vfx: string; nature: "anime" | "library" | "voxel" | "lowpoly"; ui: string; palette: string;
  world: Record<WorldFeature, true>;
}

type Def = Omit<CompiledStyle, "id" | "world"> & { words: RegExp };
const W = (): Record<WorldFeature, true> => Object.fromEntries(WORLD_FEATURES.map((f) => [f, true])) as Record<WorldFeature, true>;

/* the order matters: the first style whose words match wins, so specific styles come before broad ones */
const STYLES: Record<string, Def> = {
  "anime-painted": { name: "Hand-painted anime", words: /\b(hand[- ]painted anime|ghibli|painted anime|anime landscape)\b/i, support: "approximated", gap: "Drawn with the anime look; the painted brush texture on the land is not built.", engineArt: "anime", lighting: "soft warm sun, bright sky, light shadows", post: { bloom: 0.55, exposure: 1.08, outline: true, grain: 0 }, materials: "flat banded shading, painted textures", geometry: "soft round forms, big leaf clumps", animation: "expressive, held poses, smears on fast moves", vfx: "bold shapes, speed lines, impact frames", nature: "anime", ui: "rounded, brush lettering", palette: "saturated greens and blues, warm highlights" },
  anime: { name: "Anime cel-shaded", words: /\b(anime|manga|shonen|shounen|cel[- ]?shad\w*|naruto|dragon ?ball|dbz|one piece|jujutsu|demon slayer)\b/i, support: "native", gap: "", engineArt: "anime", lighting: "strong key light, crisp cel bands", post: { bloom: 0.6, exposure: 1.05, outline: true, grain: 0 }, materials: "two or three tone bands, outlines", geometry: "clean silhouettes, round trees, rock spires", animation: "snappy anticipation, holds, aura", vfx: "speed lines, impact frames, ki auras, beams", nature: "anime", ui: "bold angled panels, comic lettering", palette: "high saturation, clean sky blue" },
  photoreal: { name: "Photorealistic", words: /\b(photo[- ]?real\w*|realistic|hyper[- ]?real|lifelike|unreal engine 5|ue5|next[- ]gen)\b/i, support: "approximated", gap: "Drawn with the cinematic look (physically based light, AgX, sky light); film-grade geometry, scanned assets and path tracing need a native engine adapter, which is planned.", engineArt: "cinematic", lighting: "physical sun and sky, image based light", post: { bloom: 0.25, exposure: 1, outline: false, grain: 0.02 }, materials: "PBR, roughness and normal detail", geometry: "dense, bevelled, real proportions", animation: "weighty, motion matched", vfx: "volumetric smoke, sparks, debris", nature: "library", ui: "thin, minimal, diegetic where possible", palette: "natural" },
  cinematic: { name: "Cinematic realism", words: /\b(cinematic|filmic|movie[- ]like|aaa|premium)\b/i, support: "native", gap: "", engineArt: "cinematic", lighting: "sun-drawn sky with environment light, light shafts", post: { bloom: 0.35, exposure: 1, outline: false, grain: 0.01 }, materials: "PBR", geometry: "detailed", animation: "weighty", vfx: "light shafts, smoke", nature: "library", ui: "clean, minimal", palette: "graded, natural" },
  n64: { name: "Nintendo 64-inspired retro 3D", words: /\b(n64|nintendo 64|64-?style|retro 3d|banjo|mario 64)\b/i, support: "approximated", gap: "Drawn with the toon look and low geometry; 3-point texture filtering and the console's fog curve are not reproduced.", engineArt: "toon", lighting: "flat bright sun, vertex light", post: { bloom: 0.2, exposure: 1.05, outline: false, grain: 0 }, materials: "blurry low resolution textures, vertex colour", geometry: "low poly, chunky", animation: "bouncy, exaggerated", vfx: "simple sprites", nature: "lowpoly", ui: "chunky rounded, primary colours", palette: "primary, saturated" },
  ps1: { name: "PlayStation 1-inspired retro", words: /\b(ps1|psx|playstation 1|ps one|low[- ]?fi 3d)\b/i, support: "native", gap: "", engineArt: "psx", lighting: "hard, dim", post: { bloom: 0.1, exposure: 1, outline: false, grain: 0.05 }, materials: "wobbling, unfiltered textures", geometry: "low poly, jitter", animation: "stiff, few frames", vfx: "sprites", nature: "lowpoly", ui: "pixel font", palette: "muted" },
  pixel: { name: "Pixel art", words: /\b(pixel[- ]?art|8[- ]?bit|16[- ]?bit|pixelated)\b/i, support: "native", gap: "", engineArt: "pixel", lighting: "flat", post: { bloom: 0, exposure: 1, outline: false, grain: 0 }, materials: "few colours, no filtering", geometry: "blocky", animation: "few frames, snappy", vfx: "pixel bursts", nature: "lowpoly", ui: "pixel font", palette: "limited palette" },
  voxel: { name: "Voxel", words: /\b(voxel|minecraft|blocky|cube world)\b/i, support: "native", gap: "", engineArt: "clean", lighting: "sun with soft ambient occlusion", post: { bloom: 0.2, exposure: 1, outline: false, grain: 0 }, materials: "flat cubes", geometry: "voxels", animation: "simple", vfx: "cube particles", nature: "voxel", ui: "blocky", palette: "earthy" },
  isometric: { name: "Isometric", words: /\b(isometric|iso[- ]?view|diorama)\b/i, support: "approximated", gap: "The camera is set to an isometric angle; tile-based iso art is not built.", engineArt: "clean", lighting: "soft top light", post: { bloom: 0.2, exposure: 1.05, outline: false, grain: 0 }, materials: "clean", geometry: "tidy, readable from above", animation: "clear", vfx: "small, readable", nature: "lowpoly", ui: "flat cards", palette: "pastel or bold" },
  lowpoly: { name: "Low-poly", words: /\b(low[- ]?poly|flat[- ]?shaded|faceted)\b/i, support: "native", gap: "", engineArt: "toon", lighting: "soft sun", post: { bloom: 0.3, exposure: 1.05, outline: false, grain: 0 }, materials: "flat colour", geometry: "faceted", animation: "clean", vfx: "shapes", nature: "lowpoly", ui: "flat", palette: "harmonious flats" },
  comic: { name: "Comic book", words: /\b(comic[- ]?book|comic|graphic novel|ink(ed)?|borderlands)\b/i, support: "native", gap: "", engineArt: "ink", lighting: "hard shadow shapes", post: { bloom: 0.1, exposure: 1, outline: true, grain: 0 }, materials: "inked edges, halftone", geometry: "bold", animation: "punchy", vfx: "onomatopoeia, speed lines", nature: "library", ui: "panels and speech bubbles", palette: "bold primaries" },
  watercolor: { name: "Watercolor", words: /\b(water ?colou?r|aquarelle|storybook)\b/i, support: "approximated", gap: "Drawn with the painted look; paper texture and pigment bleeding are not built.", engineArt: "painted", lighting: "soft, diffuse", post: { bloom: 0.3, exposure: 1.1, outline: false, grain: 0.02 }, materials: "painted, soft edges", geometry: "soft", animation: "gentle", vfx: "soft splashes", nature: "library", ui: "hand lettered, paper", palette: "washed pastels" },
  "dark-fantasy": { name: "Dark fantasy", words: /\b(dark fantasy|grimdark|souls[- ]?like|gothic|elden ring|bloodborne)\b/i, support: "native", gap: "", engineArt: "cinematic", lighting: "low sun or night, fog, fire light", post: { bloom: 0.35, exposure: 0.92, outline: false, grain: 0.03 }, materials: "worn stone, rust, cloth", geometry: "heavy, ruined", animation: "weighty, deliberate", vfx: "embers, fog, blood-red magic", nature: "library", ui: "serif, thin gold lines", palette: "desaturated, ember accents" },
  scifi: { name: "Sci-fi", words: /\b(sci[- ]?fi|science fiction|space ?ship|starship|cyber\w*|futuristic)\b/i, support: "native", gap: "", engineArt: "cinematic", lighting: "cool key, emissive accents", post: { bloom: 0.5, exposure: 1, outline: false, grain: 0.01 }, materials: "metal, glass, emissive panels", geometry: "hard surface, panels", animation: "precise", vfx: "holograms, lasers", nature: "library", ui: "thin lines, monospace, holographic", palette: "cool with neon accent" },
  horror: { name: "Horror", words: /\b(horror|scary|creepy|survival horror|haunted)\b/i, support: "native", gap: "", engineArt: "noir", lighting: "darkness, a torch, flicker", post: { bloom: 0.15, exposure: 0.8, outline: false, grain: 0.06 }, materials: "damp, dirty", geometry: "cramped", animation: "slow, sudden", vfx: "dust, flicker", nature: "library", ui: "minimal, scratchy", palette: "near black, sick greens" },
  retrofuturism: { name: "Retro-futurism", words: /\b(retro[- ]?futur\w*|synthwave|outrun|vaporwave|80s future|atompunk)\b/i, support: "native", gap: "", engineArt: "synth", lighting: "sunset gradient, neon", post: { bloom: 0.7, exposure: 1.05, outline: false, grain: 0.02 }, materials: "chrome, neon", geometry: "streamlined", animation: "smooth", vfx: "neon trails", nature: "library", ui: "chrome lettering, scanlines", palette: "magenta, cyan, purple" },
  industrial: { name: "Industrial", words: /\b(industrial|factory|warehouse|mining (lab|farm|rig)|data ?cent(er|re)|server room|bunker|workshop|blockchain lab\w*)\b/i, support: "native", gap: "", engineArt: "cinematic", lighting: "overhead strip lights, cool fill, warm task lights", post: { bloom: 0.45, exposure: 1, outline: false, grain: 0.01 }, materials: "concrete, painted steel, corrugated metal, rubber, LEDs", geometry: "hard surface, modular", animation: "mechanical: fans, pumps, blinking status", vfx: "heat shimmer, steam, sparks", nature: "library", ui: "dashboard: dense numbers, charts, status lights", palette: "concrete grey, safety yellow, status green and red, cyan accents" },
  clay: { name: "Clay-inspired", words: /\b(clay|claymation|plasticine|stop[- ]?motion)\b/i, support: "approximated", gap: "Drawn with the clean look and soft forms; fingerprint texture and stop-motion timing are not built.", engineArt: "clean", lighting: "soft studio light", post: { bloom: 0.2, exposure: 1.05, outline: false, grain: 0 }, materials: "matte, soft", geometry: "rounded, lumpy", animation: "stepped, on twos", vfx: "chunky", nature: "lowpoly", ui: "playful", palette: "warm pastels" },
  minimal: { name: "Minimalist", words: /\b(minimal\w*|abstract|geometric|monument valley)\b/i, support: "native", gap: "", engineArt: "clean", lighting: "soft, even", post: { bloom: 0.2, exposure: 1.05, outline: false, grain: 0 }, materials: "flat colour", geometry: "pure shapes", animation: "smooth, eased", vfx: "subtle", nature: "lowpoly", ui: "very sparse", palette: "two or three colours" },
  noir: { name: "Noir", words: /\b(noir|black and white|monochrome)\b/i, support: "native", gap: "", engineArt: "noir", lighting: "hard key, deep shadow", post: { bloom: 0.1, exposure: 0.95, outline: false, grain: 0.05 }, materials: "contrasty", geometry: "urban", animation: "measured", vfx: "rain, smoke", nature: "library", ui: "typewriter", palette: "black and white" },
  cartoon: { name: "Cartoon 3D", words: /\b(cartoon|pixar|stylized|stylised|family|cute|toon)\b/i, support: "native", gap: "", engineArt: "toon", lighting: "bright sun, soft shadow", post: { bloom: 0.35, exposure: 1.08, outline: false, grain: 0 }, materials: "smooth, saturated", geometry: "rounded, exaggerated proportions", animation: "squash and stretch", vfx: "stars, puffs", nature: "library", ui: "rounded, friendly", palette: "bright" },
};

const pick = (text: string) => Object.entries(STYLES).find(([, d]) => d.words.test(text));

/** The style for a request or an art direction ("an anime action RPG", "a photorealistic city"). Unknown words get the cartoon look. */
export function compileStyle(text: string, fallback: keyof typeof STYLES = "cartoon"): CompiledStyle {
  const hit = pick(text || ""), [id, d] = hit || [fallback, STYLES[fallback]];
  const { words: _w, ...rest } = d; void _w;
  return { id, ...rest, world: W() };
}

/** The id of the style a text names, or null when it names none. */
export const matchStyle = (text: string): string | null => pick(text || "")?.[0] ?? null;

/** A style by its id (as stored in Project DNA v2). */
export function styleById(id: string): CompiledStyle { const d = STYLES[id] || STYLES.cartoon, { words: _w, ...rest } = d; void _w; return { id: STYLES[id] ? id : "cartoon", ...rest, world: W() }; }

/** Every style the compiler knows, for the docs and the tests. */
export const STYLE_IDS = Object.keys(STYLES);

/** What a game writer is told about the look: the engine art id, how to light it, and that the world keeps every feature. */
export function styleBrief(s: CompiledStyle): string {
  return [`LOOK: ${s.name} (${s.support}${s.gap ? `: ${s.gap}` : ""}). Stage art "${s.engineArt}". Lighting: ${s.lighting}. Materials: ${s.materials}. Geometry: ${s.geometry}. Animation: ${s.animation}. Effects: ${s.vfx}. Interface: ${s.ui}. Palette: ${s.palette}.`,
    `${s.nature === "anime" ? "Nature from kit.animeTrees and kit.rockSpires (never the realistic library trees). " : ""}The look changes how the world is drawn, never what is in it: keep wind, moving clouds, water, vegetation, atmosphere, the hour of the day and ambient sound in this style too.`].join(" ");
}
