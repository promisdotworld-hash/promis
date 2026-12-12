
  /* ----- the look: bloom, grade and vignette -----
     The scene is drawn in high dynamic range with multisampling. Its brightest light (spells, neon, lamps, the sun on water)
     spreads into a soft glow over four blur levels, then the frame gets a light grade and a vignette before tone mapping.
     Off on low quality devices, with { post: false }, and wherever the browser cannot do it. */
  /* The art direction: one word that changes how the whole game is drawn, so two games never share a vibe.
     toon (the default) | clean (bright and soft, cosy and mobile) | ink (thick outlines and flat colour, a comic or a cel cartoon)
     | pixel (big pixels and a dithered palette) | psx (a 1990s console: low resolution, few colours, a little wobble)
     | noir (black and white with only red left in colour) | synth (synthwave: purple shadows, pink and cyan light)
     | painted (a warm storybook grade with soft ink lines, at full resolution). */
  /* anime: speed lines grow with the hero's pace, an impact frame flashes for an instant on a heavy hit (never more than twice a second) */
  const ANIME = { speed: 0, impact: 0, last: -9 };
  if (c.art === "anime") {
    (listeners.hit = listeners.hit || []).push((def, d) => { const t = performance.now() / 1000, hp = (def && def.hp) || 60; if (d >= hp * 0.2 && t - ANIME.last > 0.5) { ANIME.impact = 1; ANIME.last = t; } });
    updates.push((dt) => { const sp = Math.hypot(P.vx || 0, P.vz || 0), want = P.car ? Math.min(1, Math.max(0, (sp - 14) / 14)) : Math.min(1, Math.max(0, (sp - 6.5) / 5)); ANIME.speed += (want - ANIME.speed) * Math.min(1, dt * 5); ANIME.impact = Math.max(0, ANIME.impact - dt * 9); });
  }
  const ART = { toon: 0, pixel: 1, ink: 2, noir: 3, psx: 4, synth: 5, painted: 6, clean: 7, anime: 8, cinematic: 9 }[c.art] || 0;
  const post = (() => {
    if (low || raw.post === false || !renderer.capabilities.isWebGL2) return null;
    try {
      const mk = (samples) => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: samples || 0, depthBuffer: !!samples });
      const main = mk(4), br = mk(), lv = [[mk(), mk()], [mk(), mk()], [mk(), mk()], [mk(), mk()]];
      const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), sc = new THREE.Scene(); quad.frustumCulled = false; sc.add(quad);
      const V = "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }", flat = { depthTest: false, depthWrite: false, toneMapped: false };
      const t = c.world.time, night = t === "night", dusk = t === "dusk";
      const bright = new THREE.ShaderMaterial({ ...flat, uniforms: { src: { value: null }, th: { value: c.world.look === "neon" ? 0.5 : night ? 0.62 : dusk ? 0.9 : 1.25 }, knee: { value: 0.4 } }, vertexShader: V,
        fragmentShader: "uniform sampler2D src; uniform float th; uniform float knee; varying vec2 vUv; void main() { vec3 c = texture2D(src, vUv).rgb; float l = max(c.r, max(c.g, c.b)); float s = clamp(l - th + knee, 0.0, 2.0 * knee); s = s * s / (4.0 * knee + 1e-4); float w = max(s, l - th) / max(l, 1e-4); gl_FragColor = vec4(min(c * w, vec3(6.0)), 1.0); }" });
      const blur = new THREE.ShaderMaterial({ ...flat, uniforms: { src: { value: null }, dir: { value: new THREE.Vector2() } }, vertexShader: V,
        fragmentShader: "uniform sampler2D src; uniform vec2 dir; varying vec2 vUv; void main() { vec3 c = texture2D(src, vUv).rgb * 0.2270; c += (texture2D(src, vUv + dir * 1.3846).rgb + texture2D(src, vUv - dir * 1.3846).rgb) * 0.3162; c += (texture2D(src, vUv + dir * 3.2308).rgb + texture2D(src, vUv - dir * 3.2308).rgb) * 0.0703; gl_FragColor = vec4(c, 1.0); }" });
      const tint = night ? new THREE.Vector3(0.96, 0.99, 1.06) : dusk ? new THREE.Vector3(1.05, 1.0, 0.93) : new THREE.Vector3(1.02, 1.01, 0.98);
      const comp = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { art: { value: ART }, res: { value: new THREE.Vector2(1, 1) }, time: { value: 0 }, speed: { value: 0 }, impact: { value: 0 }, sunUv: { value: new THREE.Vector2(0.5, 0.8) }, rays: { value: 0 }, src: { value: main.texture }, b0: { value: lv[0][1].texture }, b1: { value: lv[1][1].texture }, b2: { value: lv[2][1].texture }, b3: { value: lv[3][1].texture }, k: { value: ({ neon: 1.35, aurora: 1.15, space: 1.2, isles: 0.6, sakura: 0.75, golden: 0.8 })[c.world.look] || (night ? 1.0 : dusk ? 0.75 : 0.5) }, vig: { value: 0.32 }, sat: { value: 1.1 }, tint: { value: tint } }, vertexShader: V,
        fragmentShader: "uniform sampler2D src; uniform sampler2D b0; uniform sampler2D b1; uniform sampler2D b2; uniform sampler2D b3; uniform float k; uniform float vig; uniform float sat; uniform vec3 tint; uniform int art; uniform vec2 res; uniform float time; uniform float speed; uniform float impact; uniform vec2 sunUv; uniform float rays; varying vec2 vUv;\n" + ART_GLSL + CINE_RAYS_GLSL("b1") + "void main() { vec2 uv = vUv; float px = art == 1 ? 4.0 : art == 4 ? 3.0 : 1.0; if (px > 1.0) uv = (floor(vUv * res / px) + 0.5) * px / res; vec3 c = texture2D(src, uv).rgb; vec3 b = texture2D(b0, uv).rgb * 0.4 + texture2D(b1, uv).rgb * 0.3 + texture2D(b2, uv).rgb * 0.2 + texture2D(b3, uv).rgb * 0.18; c += b * k; c += cineRays(uv); float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = max(mix(vec3(l), c, sat), 0.0) * tint; vec2 d = vUv - 0.5; c *= 1.0 - vig * dot(d, d) * 2.2; gl_FragColor = vec4(c, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n gl_FragColor.rgb = artStyle(gl_FragColor.rgb, uv); }" });
      const pass = (mat, target) => { quad.material = mat; renderer.setRenderTarget(target); renderer.render(sc, cam); };
      const size = [1, 1];
      return {
        setSize(W, H) { const pr = renderer.getPixelRatio(), w = Math.max(1, Math.round(W * pr)), hh = Math.max(1, Math.round(H * pr)); comp.uniforms.res.value.set(w, hh); main.setSize(w, hh); br.setSize(Math.max(1, w >> 1), Math.max(1, hh >> 1)); size[0] = w >> 1; size[1] = hh >> 1; let s = 2; for (const [a, b] of lv) { a.setSize(Math.max(1, (w / s) | 0), Math.max(1, (hh / s) | 0)); b.setSize(Math.max(1, (w / s) | 0), Math.max(1, (hh / s) | 0)); s *= 2; } },
        render() {
          renderer.info.autoReset = false; renderer.info.reset(); // the numbers cover the whole frame, not only the last pass
          renderer.setRenderTarget(main); renderer.render(scene, camera);
          bright.uniforms.src.value = main.texture; pass(bright, br);
          let src = br, sw = size[0];
          for (const [a, b] of lv) { blur.uniforms.src.value = src.texture; blur.uniforms.dir.value.set(1 / Math.max(1, sw), 0); pass(blur, a); blur.uniforms.src.value = a.texture; blur.uniforms.dir.value.set(0, 1 / Math.max(1, a.height)); pass(blur, b); src = b; sw = b.width; }
          if (CINE) comp.uniforms.rays.value = CINE.sunScreen(camera, comp.uniforms.sunUv.value); comp.uniforms.time.value = performance.now() / 1000; comp.uniforms.speed.value = ANIME.speed; comp.uniforms.impact.value = ANIME.impact; pass(comp, null);
        },
        get on() { return true; },
      };
    } catch (e) { console.warn("[promis-game] post processing is off", e); return null; }
  })();
