/* PROMIS-GAME: what a shared world plays together, beyond the players and the foes (99999f-session.js) and the rules' own things
   (99999g-rules.js): the first play (what one gathers or beats is gathered and beaten for all), the vehicles and rides (the one who drives
   says where it is; the others see it go), and the hero's powers (a bolt, a fireball, a quake cast by one is seen by all; only the caster's
   own copy does harm, through the host as every blow does).
   pkSharedPlay({ session, play(), mine(), setFar(id, x, y, z, yaw, on), echo(kind, color, x, y, z, yaw) }) -> { cast(slot), update(dt), dispose() } */
const PKSP = { hz: 10, kinds: ["fireball", "ice", "arrow", "lightning", "spin", "heavy", "quake"] };
function pkSharedPlay(o) { const S = o.session; if (!S || !S.onMessage || !S.send) return null; let acc = 0, was = null, fpKey = "", disposed = false, askT = 0; const num = (v) => (Number.isFinite(+v) ? +v : 0), idx = (a) => (Array.isArray(a) ? a.slice(0, 64).map((i) => i | 0).filter((i) => i >= 0 && i < 64) : []);
  const fp = () => { const p = o.play && o.play(); return p && p.net ? p.net : null; };
  S.onMessage("fp", (d) => { const n = fp(); if (n && d) n.take([idx(d.i), idx(d.f)]); });
  S.onMessage("fq", () => { const n = fp(); if (n && S.on) { const a = n.get(); if (a[0].length || a[1].length) S.send("fp", { i: a[0], f: a[1] }); } }); /* a newcomer asks how the first play stands */
  S.onMessage("v", (d, p) => { if (!d || typeof d.id !== "string" || !o.setFar) return; o.setFar(d.id.slice(0, 40), num(d.x), num(d.y), num(d.z), num(d.w), !d.end, p && p.id); });
  S.onMessage("pw", (d) => { if (!d || !PKSP.kinds.includes(d.k) || !o.echo) return; try { o.echo(d.k, typeof d.c === "string" && /^#[0-9a-f]{3,8}$/i.test(d.c) ? d.c : "#ffffff", num(d.x), num(d.y), num(d.z), num(d.w)); } catch (e) {} });
  let peers = 0;
  return {
    /** The hero cast a power: the others see it from where he stands. */
    cast(s, b, yaw) { if (disposed || !S.on || !s || !b || !PKSP.kinds.includes(s.kind)) return false; S.send("pw", { k: s.kind, c: String(s.color || "#ffffff").slice(0, 9), x: +num(b.x).toFixed(1), y: +num(b.y).toFixed(1), z: +num(b.z).toFixed(1), w: +num(yaw).toFixed(2) }); return true; },
    update(dt) { if (disposed || !S.on) return; const n = fp(), np = S.peers ? S.peers().length : 0;
      if (np > peers) { askT = 0.6; fpKey = ""; } peers = np; if (askT > 0 && (askT -= dt) <= 0) S.send("fq", {});
      if (n && np) { const a = n.get(), k = a[0].join(",") + "|" + a[1].join(","); if (k !== fpKey) { fpKey = k; if (a[0].length || a[1].length) S.send("fp", { i: a[0], f: a[1] }); } }
      acc += dt; if (acc >= 1 / PKSP.hz) { acc = 0; const m = o.mine && o.mine(); if (m && np) { S.send("v", { id: String(m.id), x: +num(m.x).toFixed(2), y: +num(m.y).toFixed(2), z: +num(m.z).toFixed(2), w: +num(m.yaw).toFixed(2) }); was = m; } else if (was) { if (np) S.send("v", { id: String(was.id), x: +num(was.x).toFixed(2), y: +num(was.y).toFixed(2), z: +num(was.z).toFixed(2), w: +num(was.yaw).toFixed(2), end: 1 }); was = null; } } },
    dispose() { disposed = true; } }; }
