/* The art styles' shader code, shared by the game engine and the kit (see 68-look.js for what each style is). */
const ART_GLSL = `float aL(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); } float aH(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  float aBayer(vec2 p) { vec2 q = mod(floor(p), 4.0); int i = int(q.x + q.y * 4.0); float m[16]; m[0]=0.0; m[1]=8.0; m[2]=2.0; m[3]=10.0; m[4]=12.0; m[5]=4.0; m[6]=14.0; m[7]=6.0; m[8]=3.0; m[9]=11.0; m[10]=1.0; m[11]=9.0; m[12]=15.0; m[13]=7.0; m[14]=13.0; m[15]=5.0; for (int j = 0; j < 16; j++) if (j == i) return m[j] / 16.0 - 0.5; return 0.0; }
  vec3 aTex(vec2 uv) { vec3 c = texture2D(src, uv).rgb; return c / (c + vec3(1.0)); }
  vec3 artStyle(vec3 c, vec2 uv) {
    if (art == 8) { /* anime: hard cel bands that keep each colour's hue, a bold ink line round every form, clean saturated colour,
       speed lines from the edges when the hero runs fast and a stark impact frame on a heavy hit */
      vec2 e = 2.0 / res; float l0 = aL(aTex(uv)); float g = 0.0; for (int i = 0; i < 8; i++) { float a = float(i) * 0.785398; g = max(g, abs(aL(aTex(uv + vec2(cos(a), sin(a)) * e)) - l0)); }
      float l = aL(c); float band = l < 0.14 ? 0.72 : l < 0.45 ? 0.88 : l < 0.8 ? 1.0 : 1.1; vec3 hue = c / max(l, 0.04); vec3 f = clamp(hue * clamp(l, 0.17, 0.95) * band, 0.0, 1.0); f = mix(vec3(aL(f)), f, 1.12);
      f *= 1.0 - smoothstep(0.13, 0.28, g) * 0.8; /* a line where a form ends, not on every fleck of a texture */
      vec2 d = uv - 0.5; float r = length(d), ang = atan(d.y, d.x); float ln = step(0.82, fract(sin(floor(ang * 38.0) * 91.7 + floor(time * 14.0) * 3.1) * 43758.5)) * smoothstep(0.28, 0.62, r); f = mix(f, vec3(1.0), ln * speed * 0.55);
      if (impact > 0.0) { float s = step(0.5, aL(f)); vec3 frame = mix(vec3(0.04, 0.02, 0.08), vec3(1.0, 0.97, 0.9), s); float burst = step(0.7, fract(sin(floor(ang * 22.0) * 57.3) * 4375.5)) * smoothstep(0.05, 0.5, r); frame = mix(frame, vec3(1.0, 0.3, 0.25), burst * 0.6); f = mix(f, frame, impact); }
      return f; }
    if (art == 9) { /* cinematic: a gentle film curve and fuller colour after AgX, never stylised */ float l = aL(c); vec3 g = mix(vec3(l), c, 1.08 + 0.3 * smoothstep(0.12, 0.5, l)); g = clamp(g, 0.0, 1.0); /* colour is deepened in the light, left alone in the shade */ g = mix(g, g * g * (3.0 - 2.0 * g), 0.5); return g; }
    if (art == 1) { /* front W12: pixel art reads as flat colour areas with a crisp edge: more levels and only a faint dither (the old full-strength 4x4 dither at 6 levels turned every surface into a checkerboard mosaic) */ float lv = 9.0; return floor(c * lv + (aBayer(gl_FragCoord.xy) - 0.5) * 0.22 + 0.5) / lv; }
    if (art == 4) { float lv = 14.0; vec3 q = floor(c * lv + aBayer(gl_FragCoord.xy / 3.0) * 0.8 + 0.5) / lv; return q * 0.96 + 0.02; }
    if (art == 2) { vec2 e = 1.5 / res; float g = 0.0; float l0 = aL(aTex(uv)); for (int i = 0; i < 4; i++) { vec2 o = i == 0 ? vec2(e.x, 0.0) : i == 1 ? vec2(-e.x, 0.0) : i == 2 ? vec2(0.0, e.y) : vec2(0.0, -e.y); g += abs(aL(aTex(uv + o)) - l0); } float lv = 8.0; vec3 f = floor(c * lv + 0.5) / lv; f = mix(f, c, 0.6); return f * (1.0 - smoothstep(0.08, 0.2, g)) * vec3(1.02, 1.0, 0.96); }
    if (art == 3) { float l = aL(c); vec3 g = vec3(smoothstep(0.08, 0.9, l)); float red = smoothstep(0.25, 0.5, c.r - max(c.g, c.b)); return mix(g, c * vec3(1.2, 0.85, 0.85), red); } /* no film grain: the picture stays clean */
    if (art == 5) { float l = aL(c); vec3 sh = vec3(0.16, 0.04, 0.3), hi = vec3(1.0, 0.45, 0.85); vec3 g = mix(c * vec3(0.9, 0.72, 1.25) + sh * 0.22 * (1.0 - l), c, smoothstep(0.0, 0.6, l)); /* SURFACE: the shadows lean purple but keep their grain (it was one flat purple under mid grey) */ g = mix(g, g * hi * 1.4 + vec3(0.0, 0.12, 0.18), smoothstep(0.65, 1.0, l) * 0.5); return g; } /* no scanlines: the glow carries the look, the picture stays sharp */
    if (art == 6) { /* painted: a storybook grade at full resolution. Warm lit sides, cool soft shadows, richer colour, a faint ink line where forms meet and a large, still paper tone. No blur, no banding and no per-pixel grain, so nothing ever looks low resolution. */
      vec2 e = 1.0 / res; float l0 = aL(aTex(uv)); float g = abs(aL(aTex(uv + vec2(e.x, 0.0))) - l0) + abs(aL(aTex(uv + vec2(0.0, e.y))) - l0);
      float l = aL(c); vec3 m = mix(vec3(l), c, 1.18); m = mix(m * vec3(0.9, 0.95, 1.08), m * vec3(1.05, 1.01, 0.93), smoothstep(0.15, 0.75, l)); m = m * 0.97 + vec3(0.025, 0.02, 0.01);
      vec2 q = gl_FragCoord.xy / 220.0, f = fract(q), w = f * f * (3.0 - 2.0 * f); vec2 i0 = floor(q); float n = mix(mix(aH(i0), aH(i0 + vec2(1.0, 0.0)), w.x), mix(aH(i0 + vec2(0.0, 1.0)), aH(i0 + vec2(1.0, 1.0)), w.x), w.y);
      return m * (1.0 - smoothstep(0.06, 0.22, g) * 0.28) * (0.985 + 0.03 * n); }
    if (art == 7) { vec3 g = c * 0.9 + 0.08; float l = aL(g); g = mix(vec3(l), g, 1.12); return g * vec3(1.0, 1.0, 1.02); }
    return c; }
`;
const ART_IDS = { toon: 0, pixel: 1, ink: 2, noir: 3, psx: 4, synth: 5, painted: 6, clean: 7, anime: 8, cinematic: 9 };
