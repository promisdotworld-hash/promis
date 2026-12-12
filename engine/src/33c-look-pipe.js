
/* ----- LOOK-A: the cinematic picture for every world -----
   Owner, live: "vi måste öka kvaliten som fan overall ... dehär känns väldigt billigt". The worlds were lit flat: one sun and a hemisphere,
   no light from the sky on materials (only the cinematic art had it), no contact shadow where a thing meets the ground or a wall meets a
   floor, the same colour curve for every style, and a plain two-colour sky. This file is the shared part of the stage's picture:
   - PK_GRADE: a colour grade per style (contrast, saturation, warmth, lift and gain), how much ambient occlusion it takes, how strongly the
     sky lights its materials. Toon and anime keep clean flat colour with a light AO; realistic and painted get rich light.
   - pkPostPlan: which passes a frame draws at a quality setting ("light" draws no AO and no bloom, "balanced" a quarter-size AO, "lush" a
     half-size AO): the pass count a test holds and the frame budget follows.
   - PK_AO_FS and PK_AO_BLUR_FS: screen-space ambient occlusion from the depth alone (a hemisphere of twelve samples round each pixel in view
     space, fading with distance, never on the sky) and a depth-aware blur, so corners, feet, the foot of a wall and the underside of a ledge
     darken as they do in real light.
   - PK_GRADE_GLSL: the grade, after the film curve and before the art style.
   - PK_SKY_FS: a real sky for the stages that are not cinematic: the gradient, a sun disc with its glow, soft drifting clouds, a haze at the
     horizon in the fog colour, and stars only at night.
   - pkSkyEnv: the same sky as an environment map, so every PBR material in the world is lit by the colour of its sky. */

const PK_GRADE = {
  /* con: contrast, sat: saturation, warm: + warm / - cool, lift: shadow lift, gain: highlight gain, ao: occlusion strength (0 none),
     rad: occlusion radius in metres, env: how strongly the sky lights PBR materials */
  toon: { con: 1.07, sat: 1.08, warm: 0.15, lift: 0.01, gain: 1.0, ao: 0.62, rad: 1.1, env: 0.16 },
  anime: { con: 1.05, sat: 1.06, warm: 0.1, lift: 0.01, gain: 1.0, ao: 0.5, rad: 1.0, env: 0.14 },
  clean: { con: 1.1, sat: 1.06, warm: 0.12, lift: 0.006, gain: 1.0, ao: 0.72, rad: 1.2, env: 0.2 },
  cinematic: { con: 1.1, sat: 1.04, warm: 0.2, lift: 0.006, gain: 1.02, ao: 0.78, rad: 1.4, env: 0.55 },
  painted: { con: 1.05, sat: 1.06, warm: 0.3, lift: 0.016, gain: 1.0, ao: 0.66, rad: 1.6, env: 0.22 },
  ink: { con: 1.12, sat: 0.95, warm: 0.05, lift: 0.0, gain: 1.0, ao: 0.6, rad: 1.0, env: 0.15 },
  noir: { con: 1.18, sat: 1.0, warm: 0.0, lift: 0.0, gain: 1.0, ao: 0.8, rad: 1.4, env: 0.18 },
  synth: { con: 1.1, sat: 1.12, warm: -0.15, lift: 0.01, gain: 1.02, ao: 0.66, rad: 1.2, env: 0.25 },
  pixel: { con: 1.0, sat: 1.0, warm: 0.0, lift: 0.0, gain: 1.0, ao: 0, rad: 1.0, env: 0.12 },
  psx: { con: 1.0, sat: 0.98, warm: 0.05, lift: 0.0, gain: 1.0, ao: 0, rad: 1.0, env: 0.1 },
};
/* a style's own leaning on top of its art: the candy pastel stays bright and soft, the gothic cold and deep, the cyberpunk saturated and cool */
const PK_GRADE_STYLE = {
  candy: { sat: 1.12, warm: 0.1, lift: 0.03, con: 1.0 }, gothic: { sat: 0.86, warm: -0.25, con: 1.16, lift: 0.0 }, cyberpunk: { sat: 1.18, warm: -0.3, con: 1.12 },
  alien: { sat: 1.1, warm: 0.25, con: 1.1 }, scifi: { sat: 0.98, warm: -0.15, con: 1.08 }, realistic: { sat: 1.02, warm: 0.12, con: 1.1 }, watercolor: { sat: 1.0, con: 0.98, lift: 0.04 },
  clay: { sat: 1.1, warm: 0.2, con: 1.02 }, steampunk: { sat: 1.05, warm: 0.4, con: 1.1 }, lowpoly: { sat: 1.08, con: 1.06 },
};
/* the art bible's mood words (LOOK-C, src/lib/visual/art.ts) bend the grade: each adds to contrast, saturation, warmth and lift */
const PK_MOOD = [[/\b(dark|grim|eerie|uneasy|tense|haunted|gloom\w*|dread|sinister)\b/i, { con: 0.06, sat: -0.08, warm: -0.15, lift: -0.004 }], [/\b(overcast|grey|gray|misty|foggy)\b/i, { con: -0.03, sat: -0.06, warm: -0.05 }],
  [/\b(warm|cozy|cosy|inviting|lamplight|golden|sunset|storybook)\b/i, { warm: 0.15, lift: 0.006 }], [/\b(hot|fiery|scorch\w*|dramatic|dangerous)\b/i, { con: 0.05, warm: 0.12 }],
  [/\b(cold|icy|crisp|clinical|sterile|cool)\b/i, { warm: -0.15, con: 0.02 }], [/\b(bright|sunny|playful|cheerful|saturated|whimsical|sweet)\b/i, { sat: 0.06, lift: 0.008 }],
  [/\b(dreamy|soft|magical|ethereal|otherworldly|mysterious)\b/i, { con: -0.03, lift: 0.01, sat: 0.02 }], [/\b(electric|neon|dense|layered)\b/i, { sat: 0.06, con: 0.04 }]];
/** The grade of a world: its art, its style's leaning, its saturation, and the art bible's mood and theme when it has one. */
function pkGradeOf(art, style, sat, bible) { const g = { ...(PK_GRADE[art] || PK_GRADE.clean), ...(PK_GRADE_STYLE[style] || (bible && PK_GRADE_STYLE[bible.theme]) || {}) };
  const bs = bible && bible.light && typeof bible.light.saturation === "number" ? bible.light.saturation : null; const s0 = bs != null ? bs : sat;
  if (typeof s0 === "number" && s0 > 0) g.sat = g.sat * (0.7 + 0.3 * s0);
  const mood = String((bible && bible.mood) || ""); for (const [re, d] of PK_MOOD) if (re.test(mood)) for (const k in d) g[k] += d[k];
  g.con = Math.max(0.9, Math.min(1.28, g.con)); g.sat = Math.max(0.6, Math.min(1.4, g.sat)); g.warm = Math.max(-0.5, Math.min(0.6, g.warm)); g.lift = Math.max(-0.01, Math.min(0.05, g.lift));
  /* the bloom glows in the world's accent colour: neon blooms neon, lava blooms orange, candy blooms pink */
  const acc = bible && Array.isArray(bible.palette) ? bible.palette.find((c) => c && c.role === "accent") : null; g.bloomTint = acc && /^#[0-9a-f]{6}$/i.test(acc.hex) ? acc.hex : null;
  return g; }
/** The light the bible asks for, on the stage: the sun's colour on the sun and in the sky, the hemisphere's ground from the ground colour. */
function pkLightFromBible(bible, o) { if (!bible) return; try { const L = bible.light || {}; if (L.sunColor && o.sun) { o.sun.color.set(L.sunColor); if (o.skyU) o.skyU.sunCol.value.set(L.sunColor); }
    const pal = Array.isArray(bible.palette) ? bible.palette : [], gr = pal.find((c) => c && c.role === "ground"), sk = pal.find((c) => c && c.role === "sky");
    if (o.hemi && gr) o.hemi.groundColor.set(gr.hex).multiplyScalar(0.55); /* the bounce from the ground is the ground's own colour, darker */
    if (o.hemi && sk) o.hemi.color.set(sk.hex).lerp(new THREE.Color("#ffffff"), 0.75); } catch (e) { /* the stage keeps its own light */ } }

/** The passes one frame draws at a quality setting, for the given grade: the frame budget and its test read this. */
function pkPostPlan(q, grade) { const ao = q !== "light" && grade && grade.ao > 0, bloom = q !== "light", P = ["scene"]; if (ao) P.push("ao", "ao-blur-h", "ao-blur-v"); if (bloom) P.push("bloom-h", "bloom-v"); P.push("composite"); return { passes: P, ao, aoScale: q === "lush" ? 2 : 4, bloom }; }

const PK_AO_FS = `uniform sampler2D dep; uniform mat4 pInv; uniform mat4 proj; uniform float rad; varying vec2 vUv;
vec3 vpos(vec2 uv) { float d = texture2D(dep, uv).x; vec4 c = vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); vec4 v = pInv * c; return v.xyz / v.w; }
void main() { float d = texture2D(dep, vUv).x; if (d >= 0.99999) { gl_FragColor = vec4(1.0); return; }
  vec3 p = vpos(vUv); vec3 n = normalize(cross(dFdx(p), dFdy(p))); if (dot(n, p) > 0.0) n = -n;
  vec3 t = normalize(abs(n.y) < 0.9 ? cross(n, vec3(0.0, 1.0, 0.0)) : cross(n, vec3(1.0, 0.0, 0.0))); vec3 b = cross(n, t);
  float h = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) * 6.2831; float R = rad * clamp(-p.z / 6.0, 0.6, 2.2); float occ = 0.0;
  for (int i = 0; i < 12; i++) { float fi = float(i), a = h + fi * 2.39996, r = (fi + 0.5) / 12.0;
    vec3 sp = p + (t * cos(a) * r + b * sin(a) * r + n * (0.12 + 0.55 * r)) * R; vec4 q = proj * vec4(sp, 1.0); vec2 su = q.xy / q.w * 0.5 + 0.5;
    if (su.x < 0.0 || su.x > 1.0 || su.y < 0.0 || su.y > 1.0) continue; float sz = vpos(su).z; float range = smoothstep(0.0, 1.0, R / max(0.001, abs(p.z - sz)));
    occ += (sz >= sp.z + 0.03 * R ? 1.0 : 0.0) * range; }
  float ao = 1.0 - occ / 12.0; ao = mix(1.0, ao, smoothstep(140.0, 60.0, -p.z)); gl_FragColor = vec4(vec3(ao), 1.0); }`;
const PK_AO_BLUR_FS = `uniform sampler2D src; uniform sampler2D dep; uniform vec2 dir; varying vec2 vUv;
void main() { float d0 = texture2D(dep, vUv).x, s = 0.0, w = 0.0; for (int i = -3; i <= 3; i++) { vec2 u = vUv + dir * float(i); float dd = texture2D(dep, u).x; float k = exp(-abs(dd - d0) * 6000.0) * (1.0 - abs(float(i)) * 0.12); s += texture2D(src, u).r * k; w += k; } gl_FragColor = vec4(vec3(s / max(w, 0.0001)), 1.0); }`;
const PK_GRADE_GLSL = `vec3 pkGrade(vec3 g, vec4 G1, vec2 G2) { float L = dot(g, vec3(0.2126, 0.7152, 0.0722)); g = mix(vec3(L), g, G1.y); g = (g - 0.5) * G1.x + 0.5; g += G1.z * vec3(0.03, 0.006, -0.03); g = g * G2.y + vec3(G1.w); return clamp(g, 0.0, 1.0); }
`;

const PK_SKY_FS = `uniform vec3 top; uniform vec3 bot; uniform vec3 sunDir; uniform vec3 sunCol; uniform float night; uniform float tm; uniform float cloud; varying vec3 vP;
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), u.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), u.x), u.y); }
float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * n2(p); p *= 2.03; a *= 0.5; } return s; }
void main() { vec3 d = normalize(vP); float t = smoothstep(-0.05, 0.6, d.y); vec3 c = mix(bot, top, pow(t, 0.8));
  float sd = max(dot(d, normalize(sunDir)), 0.0); c += sunCol * (pow(sd, 900.0) * 6.0 * (1.0 - night) + pow(sd, 18.0) * 0.28 + pow(sd, 3.0) * 0.08);
  if (d.y > 0.0) { vec2 cp = d.xz / (d.y + 0.18) * 1.6 + vec2(tm * 0.006, tm * 0.002); float cl = smoothstep(0.52, 0.8, fbm(cp)) * cloud * smoothstep(0.0, 0.25, d.y);
    vec3 cc = mix(vec3(1.0), sunCol, 0.25) * (0.85 + 0.25 * sd); c = mix(c, mix(cc, bot, 0.25 + night * 0.6), cl * (1.0 - night * 0.6)); }
  if (night > 0.5 && d.y > 0.0) { vec2 g = floor(d.xz / (d.y + 0.3) * 260.0); float s = step(0.9965, h2(g)); c += vec3(s) * smoothstep(0.0, 0.3, d.y) * 0.9; }
  c = mix(c, bot, smoothstep(0.18, 0.0, abs(d.y)) * 0.55); gl_FragColor = vec4(c, 1.0);
#include <colorspace_fragment>
}`;

/** The sky as an environment map: every PBR material is lit by the colour of the sky it stands under. Returns the render target, or null. */
function pkSkyEnv(renderer, scene, skyMat, strength) {
  try { if (typeof THREE.PMREMGenerator !== "function") return null; const pm = new THREE.PMREMGenerator(renderer), s = new THREE.Scene(), m = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), skyMat); s.add(m);
    const u = skyMat.uniforms, bot0 = u && u.bot ? u.bot.value.clone() : null; if (bot0 && u.top) u.bot.value = bot0.clone().lerp(new THREE.Color("#8a7a62"), 0.45); /* the bounce from below is warm earth, so a road under a blue sky is not lit blue */
    const rt = pm.fromScene(s, 0.03); if (bot0) u.bot.value = bot0; scene.environment = rt.texture; scene.environmentIntensity = strength; pm.dispose(); m.geometry.dispose(); return rt; } catch (e) { return null; } }
