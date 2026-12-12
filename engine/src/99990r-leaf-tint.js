/* ---------- leaves in the season the words name (12 Dec 2026: an autumn world showed green trees, the reused tree models keep their own colours) ----------
   bp.leafTint = [leaf, dark]: every green on the world's plants turns to that colour in the shader, after texture, vertex and instance
   colours are applied, so textured leaves, painted leaves and per-tree tints all turn alike. Light and shade are kept; bark, rock and
   flowers are not green and stay as made. Runs as the plants arrive (models load late), each material once. */
function pkLeafTint(o = {}) {
  const { bp, objects, stage } = o; if (!bp || !Array.isArray(bp.leafTint) || !objects || !stage || !stage.loop) return null;
  const uA = { value: new THREE.Color(bp.leafTint[0]) }, uB = { value: new THREE.Color(bp.leafTint[1] || bp.leafTint[0]) }; let n = 0;
  const hook = (mat) => { if (!mat || mat.userData.leafTint || !mat.isMaterial || mat.isShaderMaterial) return; mat.userData.leafTint = 1; const prev = mat.onBeforeCompile;
    mat.onBeforeCompile = (sh, r) => { if (prev) prev.call(mat, sh, r); sh.uniforms.pkLeafA = uA; sh.uniforms.pkLeafB = uB;
      sh.fragmentShader = "uniform vec3 pkLeafA;\nuniform vec3 pkLeafB;\n" + sh.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>
  { vec3 c = diffuseColor.rgb; float gr = c.g - max(c.r, c.b); float k = smoothstep(0.004, 0.05, gr); float l = dot(c, vec3(0.299, 0.587, 0.114));
    vec3 leaf = mix(pkLeafB, pkLeafA, clamp(l * 6.0, 0.0, 1.0)) * (0.85 + l * 3.5); diffuseColor.rgb = mix(c, leaf, k); }`); };
    const key = mat.customProgramCacheKey ? mat.customProgramCacheKey.bind(mat) : () => ""; mat.customProgramCacheKey = () => key() + "|pkLeaf"; mat.needsUpdate = true; n++; };
  const pass = () => { for (const [k, g] of objects) { if (!String(k).startsWith("veg:") || !g || !g.traverse) continue; g.traverse((m) => { if (m.isMesh) for (const mat of Array.isArray(m.material) ? m.material : [m.material]) hook(mat); }); } };
  const t0 = performance.now(); let next = 0; pass(); stage.loop(() => { const t = (performance.now() - t0) / 1000; if (t < next || t > 120) return; next = t + 1.5; pass(); }); /* wall time: a slow phone still gets its leaves turned */
  return { get tinted() { return n; }, pass };
}
try { (globalThis.__pkTest ||= {}).leafTint = pkLeafTint; } catch (e) {}
