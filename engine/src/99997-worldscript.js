/* ---------- the world script: land written as data (src/lib/visual/worldscript.ts holds this same text) ---------- */
function pkWorldScript(S) {
  var seed = +S.seed || 1, masses = S.masses || [], ops = S.ops || [], VOID = !!S.void, base = isFinite(+S.base) ? +S.base : (VOID ? -80 : 0);
  var BB = new WeakMap(), W0 = !VOID && !S.overhead && S.water && S.water[0], WB = !W0 ? null : (W0.kind === "lake" || W0.kind === "pool") ? { k: 2, x: +W0.x || 0, z: +W0.z || 0, r: W0.r == null ? 20 : +W0.r, level: W0.level == null ? (S.sea == null ? 0 : +S.sea) : +W0.level } : W0.kind === "river" && W0.pts && W0.pts.length > 1 ? { k: 1, pts: W0.pts, r: W0.w == null ? 6 : +W0.w, level: W0.level == null ? 0 : +W0.level } : null;
  function sm(a, b, x) { var t = Math.min(1, Math.max(0, (x - a) / ((b - a) || 1e-9))); return t * t * (3 - 2 * t); }
  function hash(i, j) { var n = Math.sin(i * 127.1 + j * 311.7 + seed * 74.7) * 43758.5453; return n - Math.floor(n); }
  function vn(x, z) { var i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j, u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz); return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v; }
  function fbm(x, z) { return (vn(x, z) * 0.5 + vn(x * 2.1, z * 2.1) * 0.3 + vn(x * 4.3, z * 4.3) * 0.2) * 2 - 1; }
  function dseg(x, z, a, b) { var dx = b[0] - a[0], dz = b[1] - a[1], L = dx * dx + dz * dz || 1e-9, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L)); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); }
  /* a river runs downhill: its level is read from the land along its course with no river in it (every 4 m), and from its higher end it only falls, so it never hangs over a lower floor (live: a canyon river was one flat sheet across terraces, high in the air at the low end) */
  function wlev(x, z) { if (!WB || WB.k !== 1) return WB ? WB.level : 0; var p = WB.pts, i, j, s, t, a, b, e, q, best = 1e9, bs = 0;
    if (!WB.prof) { var L = [0], tot, N, S2 = [], lv = [], m = Infinity; for (i = 1; i < p.length; i++) L.push(L[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); tot = L[L.length - 1]; N = Math.max(2, Math.ceil(tot / 4));
      for (j = 0; j <= N; j++) { s = tot * j / N; i = 1; while (i < L.length - 1 && L[i] < s) i++; t = (s - L[i - 1]) / ((L[i] - L[i - 1]) || 1); a = p[i - 1]; b = p[i]; e = b[0] - a[0]; q = b[1] - a[1]; var ln = Math.hypot(e, q) || 1, cx = a[0] + e * t, cz = a[1] + q * t, off = WB.r * 1.4; S2.push(Math.min(raw(cx, cz, ops.length), raw(cx - q / ln * off, cz + e / ln * off, ops.length), raw(cx + q / ln * off, cz - e / ln * off, ops.length))); } /* the lowest of the middle and both banks: the water stays under the lower bank */
      if (S2[0] >= S2[S2.length - 1]) { for (j = 0; j < S2.length; j++) { m = Math.min(m, S2[j]); lv[j] = m; } } else { for (j = S2.length - 1; j >= 0; j--) { m = Math.min(m, S2[j]); lv[j] = m; } }
      WB.prof = { L: L, tot: tot, N: N, lv: lv }; }
    for (i = 0; i + 1 < p.length; i++) { e = p[i + 1][0] - p[i][0]; q = p[i + 1][1] - p[i][1]; t = Math.max(0, Math.min(1, ((x - p[i][0]) * e + (z - p[i][1]) * q) / ((e * e + q * q) || 1))); s = Math.hypot(x - (p[i][0] + e * t), z - (p[i][1] + q * t)); if (s < best) { best = s; bs = WB.prof.L[i] + (WB.prof.L[i + 1] - WB.prof.L[i]) * t; } }
    s = Math.max(0, Math.min(WB.prof.N, bs / (WB.prof.tot || 1) * WB.prof.N)); j = Math.floor(s); t = s - j; a = WB.prof.lv[j]; b = WB.prof.lv[Math.min(WB.prof.N, j + 1)];
    return Math.min(WB.level, a + (b - a) * t - 0.6); }
  function dline(x, z, p) { if (!p || !p.length) return 1e9; if (p.length === 1) return Math.hypot(x - p[0][0], z - p[0][1]); var d = 1e9; for (var i = 0; i + 1 < p.length; i++) d = Math.min(d, dseg(x, z, p[i], p[i + 1])); return d; }
  function inpoly(x, z, p) { var c = false; for (var i = 0, j = p.length - 1; i < p.length; j = i++) { if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / ((p[j][1] - p[i][1]) || 1e-9) + p[i][0]) c = !c; } return c; }
  function inside(m, x, z) { var mx = +m.x || 0, mz = +m.z || 0, dx = x - mx, dz = z - mz, c = Math.cos(-(m.rot || 0)), s = Math.sin(-(m.rot || 0)), lx = dx * c - dz * s, lz = dx * s + dz * c, r = m.r > 0 ? m.r : 40, wob = 1 + (m.rough || 0) * fbm(Math.atan2(lz, lx) * 1.3 + mx * 0.013, mz * 0.013 + 3.1), d, i, p;
    switch (m.shape) {
      case "ellipse": { var rx = (m.rx > 0 ? m.rx : r) * wob, rz = (m.rz > 0 ? m.rz : r * 0.6) * wob; return (1 - Math.hypot(lx / rx, lz / rz)) * Math.min(rx, rz); }
      case "ring": d = Math.hypot(lx, lz); return Math.min(r * wob - d, d - (m.inner > 0 ? m.inner : r * 0.55));
      case "crescent": return Math.min(r * wob - Math.hypot(lx, lz), Math.hypot(lx - r * 0.5, lz) - (m.inner > 0 ? m.inner : r * 0.78));
      case "strip": p = m.pts && m.pts.length ? m.pts : [[mx - r, mz], [mx + r, mz]]; return (m.w > 0 ? m.w : 14) / 2 * wob - dline(x, z, p);
      case "poly": p = m.pts || []; if (p.length < 3) return -1; d = 1e9; for (i = 0; i < p.length; i++) d = Math.min(d, dseg(x, z, p[i], p[(i + 1) % p.length])); return inpoly(x, z, p) ? d : -d;
      default: return r * wob - Math.hypot(lx, lz);
    } }
  function raw(x, z, upto) { var h, k = 0, i, j, m, d, e, q, y, hh, o, t, n, r, b, bb, wz = 0, a2, o2, m2, w2, wy = 0, q0;
    if (!masses.length) { h = isFinite(+S.ground) ? +S.ground : 2; k = 1; }
    else { h = base; for (i = 0; i < masses.length; i++) { m = masses[i]; d = inside(m, x, z); if (d <= 0) continue; e = Math.max(0.5, m.edge == null ? (VOID ? 1.5 : 10) : +m.edge); q = sm(0, e, d); y = isFinite(+m.y) ? +m.y : 2; hh = VOID ? y - (1 - q) * 0.6 : base + (y - base) * q; if (k === 0 || hh > h) h = hh; if (q > k) k = q; } if (k === 0) return VOID ? -80 : base; }
    n = upto == null ? ops.length : upto;
    for (j = 0; j < n; j++) { o = ops[j]; switch (o.op) {
      case "plateau": d = Math.hypot(x - o.x, z - o.z); h += (o.h == null ? 6 : o.h) * sm(o.r, o.r - Math.max(1, o.edge || o.r * 0.25), d); break;
      case "peak": d = Math.hypot(x - o.x, z - o.z); if (d < o.r) { t = 1 - d / o.r; h += (o.h == null ? 30 : o.h) * t * t * (1 + 0.25 * fbm(x * 0.03, z * 0.03)); } break;
      case "ridge": r = o.w || 30; d = dline(x, z, o.pts); if (d < r) { t = 1 - d / r; h += (o.h == null ? 20 : o.h) * Math.pow(t, 1.4) * (0.8 + 0.3 * fbm(x * 0.02 + 5, z * 0.02)); } break;
      case "crater": d = Math.hypot(x - o.x, z - o.z); h -= (o.depth == null ? 10 : o.depth) * sm(o.r * 0.85, o.r * 0.45, d); b = Math.abs(d - o.r) / (o.rimW || o.r * 0.25); if (b < 1) h += (o.rim == null ? 8 : o.rim) * (1 - b) * (1 - b); break;
      case "basin": d = Math.hypot(x - o.x, z - o.z); if (d < o.r) h -= (o.depth == null ? 5 : o.depth) * sm(o.r, o.r * 0.35, d); break;
      case "cut": r = o.w || 20; d = dline(x, z, o.pts); if (d < r) h -= (o.depth == null ? 10 : o.depth) * sm(r, r * 0.3, d); break;
      case "cliff": t = (x - o.x) * Math.cos(o.dir || 0) + (z - o.z) * Math.sin(o.dir || 0); h += (o.h == null ? 12 : o.h) * sm(-(o.soft || 2), o.soft || 2, t); break;
      case "terrace": t = h / Math.max(0.5, o.step || 4); b = Math.floor(t); h = (b + sm(0.72, 1, t - b)) * Math.max(0.5, o.step || 4); break;
      case "noise": h += (o.amp == null ? 2 : o.amp) * fbm(x / (o.scale || 60), z / (o.scale || 60)); break;
      case "flat": d = Math.hypot(x - o.x, z - o.z); if (d < o.r && o.h != null) h += (o.h - h) * sm(o.r, o.r * 0.6, d); break;
      case "clamp": h = Math.max(o.min == null ? -1e9 : o.min, Math.min(o.max == null ? 1e9 : o.max, h)); break;
      case "ramp": m = o.pts; if (m && m.length > 1) { r = o.w || 7;
        if (o.hs && o.hs.length === m.length) { /* ways with their own profile: a line of points, each with its height (a switchback up a rise). All the ways of a place are laid at once, at the first of them: the land takes the height of the nearest point of the nearest way, so one way never cuts another's tread */
          if (wz) break; wz = 1; d = 1e9; y = 0;
          for (a2 = j; a2 < n; a2++) { o2 = ops[a2]; m2 = o2.pts; if (o2.op !== "ramp" || !o2.hs || !m2 || o2.hs.length !== m2.length) continue; w2 = o2.w || 7; bb = BB.get(o2); if (!bb) { bb = [1e9, 1e9, -1e9, -1e9]; for (i = 0; i < m2.length; i++) { bb[0] = Math.min(bb[0], m2[i][0] - w2); bb[1] = Math.min(bb[1], m2[i][1] - w2); bb[2] = Math.max(bb[2], m2[i][0] + w2); bb[3] = Math.max(bb[3], m2[i][1] + w2); } BB.set(o2, bb); }
            if (x < bb[0] || x > bb[2] || z < bb[1] || z > bb[3]) continue;
            for (i = 0; i + 1 < m2.length; i++) { e = m2[i + 1][0] - m2[i][0]; q = m2[i + 1][1] - m2[i][1]; t = Math.max(0, Math.min(1, ((x - m2[i][0]) * e + (z - m2[i][1]) * q) / ((e * e + q * q) || 1))); b = Math.hypot(x - (m2[i][0] + e * t), z - (m2[i][1] + q * t)); if (b < d) { d = b; y = o2.hs[i] + (o2.hs[i + 1] - o2.hs[i]) * t; r = w2; } } }
          if (d < r) { wy = sm(r, r * 0.55, d); h += (y - h) * wy; }
        } else { e = m[1][0] - m[0][0]; q = m[1][1] - m[0][1]; y = e * e + q * q || 1; t = Math.max(0, Math.min(1, ((x - m[0][0]) * e + (z - m[0][1]) * q) / y)); d = Math.hypot(x - (m[0][0] + e * t), z - (m[0][1] + q * t)); if (d < r) h += ((o.min || 0) + ((o.max || 0) - (o.min || 0)) * t - h) * sm(r, r * 0.55, d); } } break;
      case "smooth": r = o.r || 6; h = (h * 2 + raw(x + r, z, j) + raw(x - r, z, j) + raw(x, z + r, j) + raw(x, z - r, j)) / 6; break;
    } }
    /* the bed of the place's water (the first lake, pool or river, the one the engine fills): the land dips under it, and where the land stood above it a bank no steeper than a hero walks leads down to it (a river laid under a mesa was a slot with walls 20 m high) */
    if (upto == null && WB) { q0 = h; if (WB.k === 1) { d = dline(x, z, WB.pts); e = WB.r * 1.6; if (d < e + 10) wz = wlev(x, z); if (d < e) h = Math.min(h, wz - 1.4 * (1 - d / e) + (d / e) * 0.8); else if (d < e + 10) { q = wz + 0.8 + (d - e) * 0.55; y = h - q; t = Math.min(3, (d - e) * 0.5); if (y > t) h = y > t * 2 ? q : q + t * (1 - (y - t) / (t || 1)); } /* a floor within three metres of the shore's line is left as it lies (a house's levelled lot holds there); W10b: a shore ten metres wide and no more: beyond it the land is its own (the bank ran on up at one grade and a canyon became a valley with no wall, no terrace and no level lot) */ } else { d = Math.hypot(x - WB.x, z - WB.z); e = WB.r * 1.25; if (d < e) h = Math.min(h, WB.level - 1.6 * (1 - d / e) - 0.2 + (d / e) * 1.2); else if (d < e + 10) { q = WB.level + 1 + (d - e) * 0.55; y = h - q; t = Math.min(3, (d - e) * 0.5); if (y > t) h = y > t * 2 ? q : q + t * (1 - (y - t) / (t || 1)); } } if (wy && d >= e) h += (q0 - h) * wy; /* W10b: a way laid over the shore keeps its own height there (the shore's line cut a step of two metres into it) */ }
    return h; }
  return {
    height: function (x, z) { var h = raw(x, z); return isFinite(h) ? h : 0; },
    riverLevel: function (x, z) { return WB && WB.k === 1 ? wlev(x, z) : WB ? WB.level : null; },
    land: function (x, z) { if (!masses.length) return true; for (var i = 0; i < masses.length; i++) if (inside(masses[i], x, z) > 0) return true; return false; },
    wet: function (x, z) { if (S.sea != null && !S.overhead && raw(x, z) < S.sea + 0.2) return true; if (!WB) return false; return WB.k === 1 ? dline(x, z, WB.pts) < WB.r * 1.3 : Math.hypot(x - WB.x, z - WB.z) < WB.r * 1.15; }
  };
}
