/* ---------- a safe start (12 Dec 2026, the owner: "jag hamnade mitt i en vulkan") ----------
   A world begins where the hero can stand and look around: never in lava, a hazard or deep water, never on a steep slope or a peak.
   If the planned start is unsafe, the nearest safe, level place is used instead, far enough from every danger, and the hero faces the
   nearest danger from there, so the volcano is seen first, from a distance. */
function pkSafeSpawn(bp, H) {
  try {
    const sp = bp && bp.spawn; if (!sp || typeof H !== "function") return null;
    const script = bp.terrain && bp.terrain.format && bp.terrain.format.script, zones = [], size = +bp.size || +(script && script.size) || 200, half = size / 2 - 8;
    for (const w of (script && script.water) || []) { if (w.kind !== "lava") continue; if (Array.isArray(w.pts) && w.pts.length) { for (let i = 0; i < w.pts.length; i++) { const a = w.pts[i], b = w.pts[i + 1] || a; for (let k = 0; k <= 4; k++) zones.push({ x: a.x + (b.x - a.x) * k / 4, z: a.z + (b.z - a.z) * k / 4, r: (+w.w || +w.r || 6) }); } } else if (Number.isFinite(+w.x)) zones.push({ x: +w.x, z: +w.z, r: +w.r || 10 }); }
    const life = bp.life || {}; for (const h of (life.hazards || bp.hazards || [])) if (h && Number.isFinite(+h.x) && !h.heal && h.kind !== "spring") zones.push({ x: +h.x, z: +h.z, r: +h.r || 8 });
    const level = bp.water && Number.isFinite(+bp.water.level) ? +bp.water.level : -1e9, MARGIN = 16;
    const safe = (x, z) => { if (Math.abs(x) > half || Math.abs(z) > half) return false; const y = H(x, z); if (!Number.isFinite(y) || y < level + 0.4) return false;
      for (const zn of zones) if (Math.hypot(x - zn.x, z - zn.z) < zn.r + MARGIN) return false;
      let hi = y, lo = y; for (let a = 0; a < 8; a++) { const t = (a / 8) * Math.PI * 2, v = H(x + Math.cos(t) * 4, z + Math.sin(t) * 4); hi = Math.max(hi, v); lo = Math.min(lo, v); } return hi - lo < 2.2; };
    let at = null; if (safe(sp.x, sp.z)) at = { x: sp.x, z: sp.z };
    for (let r = 6; !at && r < half; r += 6) for (let i = 0, n = Math.max(8, Math.round(r / 3)); i < n && !at; i++) { const t = (i / n) * Math.PI * 2, x = sp.x + Math.cos(t) * r, z = sp.z + Math.sin(t) * r; if (safe(x, z)) at = { x, z }; }
    if (!at) return null;
    const moved = at.x !== sp.x || at.z !== sp.z; let near = null, nd = 1e9; for (const zn of zones) { const d = Math.hypot(zn.x - at.x, zn.z - at.z); if (d < nd) { nd = d; near = zn; } }
    if (moved) { sp.x = +at.x.toFixed(2); sp.z = +at.z.toFixed(2); }
    if (near && nd < 90 && (moved || !sp.yaw)) sp.yaw = Math.atan2(near.x - at.x, near.z - at.z); /* the hero looks at the lava from a safe place (a start with no facing of its own) */
    return { moved, zones: zones.length };
  } catch (e) { return null; }
}
try { (globalThis.__pkTest ||= {}).safeSpawn = pkSafeSpawn; } catch (e) {}
