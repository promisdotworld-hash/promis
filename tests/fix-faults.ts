// @ts-nocheck
/* The fixer: the count of things a plan set down without a reason (shared by the fix-*.test.ts files). */
import { evalScript, strictWalk } from "@/lib/visual/worldscript";
import { enclosureOf } from "@/lib/visual/worldscript-traits";

const xz = (p) => (Array.isArray(p) ? [p[0], p[1]] : [p.x, p.z]);
export function faults(bp, script) { const out = { bridges: 0, plants: 0, houses: 0, paths: 0, why: [] }; if (!script || script.rooms?.length) return out; const ev = evalScript(script), W = strictWalk(script), enc = enclosureOf(script), half = script.size / 2;
  const dry = (x, z) => ev.land(x, z) && !ev.wet(x, z), steep = (x, z) => Math.abs(ev.height(x + 1, z) - ev.height(x - 1, z)) > 2.4 || Math.abs(ev.height(x, z + 1) - ev.height(x, z - 1)) > 2.4, outside = (x, z, pad = 0) => !!enc && Math.hypot(x - enc.x, z - enc.z) > enc.r / 0.8 + pad;
  const decks = bp.structures.filter((s) => s.kind === "bridge"), onDeck = (x, z) => decks.some((b) => Math.hypot(x - b.x, z - b.z) <= (b.span || 8) / 2 + 3);
  for (const b of decks) { const span = b.span || 8, c = Math.cos(b.yaw || 0), s = -Math.sin(b.yaw || 0), ha = ev.height(b.x - c * span / 2, b.z - s * span / 2), hb = ev.height(b.x + c * span / 2, b.z + s * span / 2), low = Math.min(ha, hb), high = Math.max(ha, hb); let reason = false, hill = false; for (const t of [-0.3, -0.15, 0, 0.15, 0.3]) { const x = b.x + c * span * t, z = b.z + s * span * t; if (!dry(x, z)) { reason = true; continue; } const h = ev.height(x, z); if (h > high + 2.5) hill = true; if (h < low - 2) reason = true; } if (hill) reason = false; if (!reason) { out.bridges++; out.why.push(`bridge ${b.id} over nothing at ${Math.round(b.x)},${Math.round(b.z)}`); } }
  for (const v of bp.vegetation) for (const p of v.spots || []) { const [x, z] = xz(p); if (Math.abs(x) > half || Math.abs(z) > half || !dry(x, z) || steep(x, z) || outside(x, z)) { out.plants++; if (out.why.length < 12) out.why.push(`plant ${v.kind} at ${Math.round(x)},${Math.round(z)}`); } }
  for (const s of bp.structures) { if (s.kind === "bridge" || /^lm-|wall|gate|tower|pier|quay|dock/.test(String(s.id) + " " + s.kind)) continue; if (!dry(s.x, s.z) || steep(s.x, s.z) || outside(s.x, s.z)) { out.houses++; if (out.why.length < 12) out.why.push(`${s.kind} ${s.id} at ${Math.round(s.x)},${Math.round(s.z)}`); } }
  for (const p of bp.paths) { const pts = (p.points || []).map(xz); let air = 0; for (const [x, z] of pts) if (!dry(x, z) && !onDeck(x, z)) air++; if (air > Math.max(1, pts.length * 0.15)) { out.paths++; if (out.why.length < 12) out.why.push(`path ${p.kind || ""} with ${air} of ${pts.length} points off the land`); } }
  return out; }

