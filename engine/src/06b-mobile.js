/* ---------- a phone holds less (12 Dec 2026, the owner: the Lab crashed on a phone while a world was built) ----------
   A phone's browser closes the tab when the world's pictures fill its memory: a made model brings textures of 2048 pixels, a world many
   of them. On a phone every model's textures are drawn again at most 512 pixels across as it comes in (a sixteenth of the memory, sharp
   enough on a small screen), and the stage draws no shadow maps. Computers are untouched. */
const PK_SMALL = (() => { try { return typeof navigator !== "undefined" && /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent || "") && Math.min(screen.width, screen.height) < 900; } catch (e) { return false; } })();
/* A strong phone (12 Dec 2026): an iPhone with the Dynamic Island screen sizes (14 Pro and later: 393x852, 402x874, 420x912, 430x932,
   440x956) or a phone that says it has 8 GB or more. It draws sharper (1.5 pixels per point) and with multisampled edges. */
const PK_STRONG = (() => { try { if (!PK_SMALL) return false; const a = Math.min(screen.width, screen.height), b = Math.max(screen.width, screen.height), ios = /iPhone/.test(navigator.userAgent || "");
  if (ios) return [[393, 852], [402, 874], [420, 912], [430, 932], [440, 956]].some(([w, h]) => a === w && b === h); return (navigator.deviceMemory || 0) >= 8 && (navigator.hardwareConcurrency || 0) >= 8; } catch (e) { return false; } })();
const PK_TEX_MAX = PK_SMALL ? 1024 : 0; /* 12 Dec 2026: 1024 on phones (512 while the real crash was not yet found) */
function pkShrinkTextures(root) {
  if (!PK_TEX_MAX || !root || typeof document === "undefined") return 0; const seen = new Set(); let n = 0;
  root.traverse((o) => { if (!o.isMesh) return; for (const m of [].concat(o.material)) { if (!m) continue; for (const k of ["map", "normalMap", "roughnessMap", "metalnessMap", "emissiveMap", "aoMap", "alphaMap"]) {
    const t = m[k]; if (!t || seen.has(t)) continue; seen.add(t); const im = t.image, w = (im && (im.width || im.videoWidth)) || 0, h = (im && (im.height || im.videoHeight)) || 0; if (!w || !h || Math.max(w, h) <= PK_TEX_MAX) continue;
    try { const s = PK_TEX_MAX / Math.max(w, h), c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w * s)); c.height = Math.max(1, Math.round(h * s)); c.getContext("2d").drawImage(im, 0, 0, c.width, c.height); if (im.close) im.close(); t.image = c; t.needsUpdate = true; n++; } catch (e) { /* a picture that cannot be drawn again stays as it is */ } } } });
  return n;
}
/* What the world was doing, told to the Lab on a phone: a tab that runs out of memory closes with no error, and the Lab keeps the last of these
   so the next visit reports where it died. Sent every two seconds while the world runs, with what the renderer holds. */
let pkCrumbLast = "", pkCrumbInfo = null;
function pkCrumbOut(s) { if (!PK_SMALL) return; try { if (s) pkCrumbLast = s; const L = globalThis.PROMIS_LOAD, i = pkCrumbInfo && pkCrumbInfo.info, m = i ? `tex=${i.memory.textures} geo=${i.memory.geometries} calls=${i.render.calls} tris=${i.render.triangles}` : ""; parent.postMessage({ promisCrumb: `${pkCrumbLast} models=${L ? `${L.done}/${L.want}` : "?"} ${m}`.trim() }, "*"); } catch (e) {} }
if (PK_SMALL && typeof setInterval === "function") setInterval(() => pkCrumbOut(""), 2000);
try { (globalThis.__pkTest ||= {}).mobile = { small: PK_SMALL, strong: PK_STRONG, max: PK_TEX_MAX, shrink: pkShrinkTextures }; } catch (e) {}
