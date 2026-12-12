
/* ---------- LOOK-G: a clock tower that works ----------
   The tower had a clock face with plain ticks and two hands, and gear platforms in the shaft, but its walls were still: nothing said this was
   the inside of a machine. This adds the clockwork:
   - the dial carries Roman numerals, a minute ring and a maker's ring (a picture, one draw);
   - a long pendulum hangs under the clock and swings (one rod and one bob, turned each frame);
   - gear trains on the wall at several heights: two or three meshing gears each, turning against each other at speeds by their size, with an
     axle cap, all brass (one geometry per size, drawn as plain meshes so each can turn).
   The works are stepped with the tower's other moving parts (pkTowerStep). Original content only. Never throws. */
let pktDialTex = null;
/** The dial's picture: cream face, a minute ring, Roman numerals. */
function pkTowerDialTex() {
  if (pktDialTex) return pktDialTex; if (typeof document === "undefined") return null;
  try { const S = 512, c = document.createElement("canvas"); c.width = c.height = S; const x = c.getContext("2d"); if (!x) return null; const m = S / 2;
    const gr = x.createRadialGradient(m, m, 10, m, m, m); gr.addColorStop(0, "#fff8e6"); gr.addColorStop(0.8, "#f3e2bc"); gr.addColorStop(1, "#c99a4a"); x.fillStyle = gr; x.fillRect(0, 0, S, S);
    x.strokeStyle = "#2a2016"; x.lineWidth = 6; x.beginPath(); x.arc(m, m, m * 0.94, 0, 6.3); x.stroke(); x.lineWidth = 2; x.beginPath(); x.arc(m, m, m * 0.86, 0, 6.3); x.stroke(); x.beginPath(); x.arc(m, m, m * 0.62, 0, 6.3); x.stroke();
    for (let i = 0; i < 60; i++) { const a = (i / 60) * Math.PI * 2, r0 = m * (i % 5 ? 0.88 : 0.865), r1 = m * 0.93; x.lineWidth = i % 5 ? 2 : 5; x.beginPath(); x.moveTo(m + Math.sin(a) * r0, m - Math.cos(a) * r0); x.lineTo(m + Math.sin(a) * r1, m - Math.cos(a) * r1); x.stroke(); }
    const R = ["XII", "I", "II", "III", "IIII", "V", "VI", "VII", "VIII", "IX", "X", "XI"]; x.fillStyle = "#2a2016"; x.font = "bold 54px Georgia, serif"; x.textAlign = "center"; x.textBaseline = "middle";
    R.forEach((t, i) => { const a = (i / 12) * Math.PI * 2, rr = m * 0.74; x.save(); x.translate(m + Math.sin(a) * rr, m - Math.cos(a) * rr); x.rotate(a); x.fillText(t, 0, 0); x.restore(); });
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2 + Math.PI / 12; x.fillStyle = "#b8923c"; x.beginPath(); x.arc(m + Math.sin(a) * m * 0.52, m - Math.cos(a) * m * 0.52, 7, 0, 6.3); x.fill(); }
    pktDialTex = new THREE.CanvasTexture(c); pktDialTex.colorSpace = THREE.SRGBColorSpace; pktDialTex.anisotropy = 8; } catch (e) { pktDialTex = null; }
  return pktDialTex;
}
/** The tower's clockwork: a pendulum under the clock and gear trains on the wall. o: { cx, cz, R, top, levels, clock: { a, rr, fy } | null }. */
function pkTowerWorks(g, o) {
  const out = { trains: 0, gears: 0, pendulum: false }; if (!g || typeof THREE === "undefined") return out;
  try { const { cx, cz, R, levels } = o, brass = new THREE.MeshStandardMaterial({ color: "#c9a14a", roughness: 0.38, metalness: 0.82 }), dark = new THREE.MeshStandardMaterial({ color: "#7a5a26", roughness: 0.45, metalness: 0.75 });
    brass.userData.craftKind = "brass"; const entry = { works: true, clockTick: true, x: 1e5, z: 1e5, y0: -1e4, y1: -1e4, r: 0, mesh: null, gears: [], pend: null, w: 1.9 };
    const geoBy = new Map(), gearGeo = (r) => { const k = r.toFixed(2); if (!geoBy.has(k)) { const q = typeof pkGearGeo === "function" ? pkGearGeo(r, 0.35, { spokes: r > 1.6, teeth: Math.max(10, Math.round(r * 6)), tooth: Math.max(0.16, r * 0.12) }) : new THREE.CylinderGeometry(r, r, 0.35, 24); q.rotateX(Math.PI / 2); geoBy.set(k, q); } return geoBy.get(k); };
    /* the gear trains: on the wall between the galleries, a few round the shaft, each two or three meshing gears */
    const trains = Math.max(3, Math.min(8, Math.round(levels.length * 1.2)));
    for (let i = 0; i < trains; i++) { const a = (i / trains) * Math.PI * 2 + 0.7, lv = levels[Math.min(levels.length - 1, i % levels.length)], y = lv.y + 4.6, x = cx + Math.cos(a) * (R - 0.45), z = cz + Math.sin(a) * (R - 0.45);
      const train = new THREE.Group(); train.position.set(x, y, z); train.lookAt(cx, y, cz); train.userData.noSolid = true; train.userData.craft = "brass"; train.name = "tower-gear-train";
      const sizes = i % 2 ? [1.6, 0.9] : [2.1, 1.1, 0.7]; let px = -1.4, prev = null;
      sizes.forEach((r, k) => { if (prev) px += prev + r + 0.12; const m = new THREE.Mesh(gearGeo(r), k % 2 ? dark : brass); m.position.set(px, (k % 2 ? 0.6 : -0.2), 0.05 + k * 0.02); m.rotation.z = k * 0.3; m.castShadow = false; m.receiveShadow = true; train.add(m);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.16, r * 0.18, 0.5, 12).rotateX(Math.PI / 2), brass); cap.position.copy(m.position); cap.position.z += 0.2; train.add(cap);
        entry.gears.push({ m, s: (k % 2 ? -1 : 1) * (0.5 / r) }); out.gears++; prev = r; });
      g.add(train); out.trains++; }
    /* the pendulum: hung from under the clock, swinging across the wall */
    if (o.clock) { const { a, rr, fy } = o.clock, px = cx + Math.cos(a) * (R - 1.0), pz = cz + Math.sin(a) * (R - 1.0), deck = levels.length ? levels[levels.length - 1].y : 0, L = Math.min(6, Math.max(3, fy - deck - 1.8)), py = deck + 1.6 + L, pivot = new THREE.Group(); pivot.position.set(px, py, pz); pivot.lookAt(cx, py, cz); pivot.userData.noSolid = true; pivot.name = "tower-pendulum"; pivot.userData.deck = deck; pivot.userData.bobY = py - L;
      /* C19: hung in the clock room itself, its bob 1.6 m over the top deck (before, it hung from under the dial, which reaches below the deck, and swung in the floor beneath) */
      const swing = new THREE.Group(); pivot.add(swing);
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, L, 8), brass); rod.position.y = -L / 2; swing.add(rod);
      const bob = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 0.3, 32).rotateX(Math.PI / 2), brass); bob.position.y = -L; swing.add(bob);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.2, 0.12, 8, 32), dark); ring.position.y = -L; swing.add(ring);
      g.add(pivot); entry.pend = swing; entry.w = Math.sqrt(9.8 / Math.max(2, L)); out.pendulum = true; }
    g.userData.lifts.push(entry); g.userData.works = out;
  } catch (e) { /* the tower still stands */ }
  return out;
}
try { Object.assign(globalThis, { pkTowerWorks, pkTowerDialTex }); } catch (e) {}
