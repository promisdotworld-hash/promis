/* ---------- front S: the screen in the world's render style ----------
   bp.render (src/lib/visual/style.ts) names the style. The stage is already made with the style's post art (32-art.js: toon, pixel, ink,
   noir, psx, synth, painted, clean, anime, cinematic); pkStyleWorld adds what the post pass does not: a lower pixel ratio for pixel and
   retro looks (globalThis.__PK_PIXEL_SCALE, honoured by the stage's resolution loop), a CSS colour treatment (saturation, contrast, a
   paper tint), and flat shading on the ENGINE's own meshes for low-poly and voxel. Made models are never touched: their materials and
   colours stay as they were made. */
function pkStyleWorld(o) { const bp = o.bp, R = bp && bp.render; if (!R) return null; const el = o.renderer && o.renderer.domElement, sc = R.screen || {};
  if (sc.pixel && o.renderer) { /* S1c: the pixel size is set by a target picture width (0.28 gives about 480 pixels across), not as a fixed ratio: a fixed 0.28 made a 640-wide view 179 pixels across and unreadable */ const cw = (el && el.clientWidth) || (typeof innerWidth === "number" ? innerWidth : 1280) || 1280, ratio = Math.min(1, Math.max(0.2, (sc.pixel * 1700) / cw)); globalThis.__PK_PIXEL_SCALE = ratio; o.renderer.setPixelRatio(ratio); if (el) el.style.imageRendering = "pixelated"; try { dispatchEvent(new Event("resize")); } catch (_) {} } else globalThis.__PK_PIXEL_SCALE = 0;
  if (el) { const sat = bp.style && isFinite(+bp.style.saturation) ? +bp.style.saturation : 1, parts = []; if (Math.abs(sat - 1) > 0.02) parts.push(`saturate(${sat.toFixed(2)})`); if (sc.contrast) parts.push(`contrast(${(+sc.contrast).toFixed(2)})`); if (sc.tint) parts.push("sepia(0.12)"); el.style.filter = parts.join(" "); }
  if (R.flat && o.scene) o.scene.traverse((m) => { if (!m.isMesh || isMade(m)) return; const mats = Array.isArray(m.material) ? m.material : [m.material]; for (const q of mats) if (q && "flatShading" in q && !q.flatShading) { q.flatShading = true; q.needsUpdate = true; } });
  function isMade(m) { for (let p = m; p; p = p.parent) if (p.userData && (p.userData.made || p.userData.ref)) return true; return false; }
  return { pixel: sc.pixel || 0, filter: el ? el.style.filter : "" }; }
try { Object.assign((globalThis.__pkTest ||= {}), { styleWorld: (o) => pkStyleWorld(o) }); } catch (_) {}
