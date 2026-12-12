  /* ----- the farm -----
     A field of plots by a place in the world. Walk up to a plot and press E: plant the chosen seed, water it, watch it come up in
     stages, harvest it when it is ripe. Crops go to the bag and are sold at the shipping bin, where seeds are chosen and more land is
     bought. Growing goes on while the player is away, as on any farm game: a watered crop grows at full pace, a dry one slowly.
     farm: { at, x, z, plots, max, cols, landCost, crops: { id: { name, color, grow (seconds), seed (cost), sell, xp, shape } },
             bin: { x, z }, goal: { gold, text } } */
  const farm = (() => {
    const F = c.farm; if (!F || !F.crops || !Object.keys(F.crops).length) return { tick() {}, near: () => null, use() { return false; }, plots: [], state: null };
    const l = world.landmarks.find((q) => q.id === F.at) || world.spawn, colsW = Math.max(2, Math.min(10, F.cols || 6)), rowsW = Math.ceil(Math.max(3, Math.min(60, F.max || 36)) / colsW);
    /* the field goes where the land is free: open, dry and fairly flat ground next to the place, never under a house or in a pond */
    const DS = world.dress || {}, boxes = [...(DS.houses || []), ...(DS.lots || [])].map((b) => [b.x - 1.5, b.z - 1.5, b.x + (b.w || 4) + 1.5, b.z + (b.d || 4) + 1.5]);
    for (const wl of DS.walls || []) { const L = Math.hypot(wl.bx - wl.ax, wl.bz - wl.az); for (let t = 0; t <= L; t += 2) { const x = wl.ax + ((wl.bx - wl.ax) * t) / Math.max(L, 0.01), z = wl.az + ((wl.bz - wl.az) * t) / Math.max(L, 0.01); boxes.push([x - 1.2, z - 1.2, x + 1.2, z + 1.2]); } }
    /* each plot needs its own patch of open, dry, fairly flat ground: never under a house, on a wall, on a road or in a pond. The field
       goes where the most plots fit, next to the place; a plot that would land on something is simply not there. */
    const plotFree = (x, z) => { if (x < 4 || z < 4 || x > N - 4 || z > N - 4) return false; for (const b of boxes) if (b[0] < x + 1.3 && b[2] > x - 1.3 && b[1] < z + 1.3 && b[3] > z - 1.3) return false; let lo = 1e9, hi = -1e9;
      for (const [dx, dz] of [[-1.2, -1.2], [1.2, -1.2], [-1.2, 1.2], [1.2, 1.2], [0, 0]]) { const px = x + dx, pz = z + dz; if (world.blockedAt(px, pz) || (world.isRoad && world.isRoad(px, pz))) return false; const y = world.H(px, pz); if (y < world.seaY + 0.4 || world.solid(px, y + 1.2, pz) || world.solid(px, y + 2.6, pz)) return false; lo = Math.min(lo, y); hi = Math.max(hi, y); } return hi - lo < 0.9; };
    const MAXP = Math.max(3, Math.min(60, F.max || 36)), spotsAt = (x0, z0) => { const out = []; for (let i = 0; i < MAXP; i++) { const x = x0 + (i % colsW) * 2.7, z = z0 + Math.floor(i / colsW) * 2.7; if (plotFree(x, z)) out.push([i, x, z]); } return out; };
    let ox = l.x + 0.5 + (F.x != null ? F.x : 9), oz = l.z + 0.5 + (F.z != null ? F.z : 0), best = spotsAt(ox, oz), bestD = 0;
    if (best.length < MAXP) for (let r = 5; r <= 42; r += 3) for (let a = 0; a < 16; a++) { const x = l.x + Math.cos((a / 16) * Math.PI * 2) * r - colsW * 1.35, z = l.z + Math.sin((a / 16) * Math.PI * 2) * r - rowsW * 1.35, sp = spotsAt(x, z); if (sp.length > best.length + (r - bestD) * 0.15) { best = sp; ox = x; oz = z; bestD = r; } }
    const FREE = best;
    const CROPS = Object.entries(F.crops).map(([id, k]) => {
      const name = k.name || id, shape = k.shape || (/corn|wheat|sunflower|rice|barley|oat|bamboo|sugar/i.test(name) ? "tall" : /carrot|beet|potato|radish|turnip|onion|garlic|parsnip/i.test(name) ? "root" : /berr|tomato|pepper|grape|bean|pea/i.test(name) ? "bush" : "round");
      const out = { id, name, shape, color: k.color || "#ff8a2a", grow: Math.max(8, k.grow || 40), seed: Math.max(0, k.seed != null ? k.seed : 5), sell: Math.max(1, k.sell || 12), xp: k.xp || 6, level: k.level || 1 };
      if (!c.items[id]) c.items[id] = { name, kind: "material", value: out.sell, color: out.color, desc: `Grown on your farm. Sells for ${out.sell}.` }; return out; });
    const byId = Object.fromEntries(CROPS.map((k) => [k.id, k])), cols = colsW, MAX = Math.max(3, Math.min(60, F.max || 36)), GAP = 2.7, SZ = 2.2;
    const KEY = "pg-farm:" + (c.title || "") + ":" + (c.seed || 0);
    const st = { owned: Math.max(1, Math.min(MAX, F.plots || 9)), bought: 0, pick: CROPS[0].id, earned: 0, won: false };
    const soilM = new THREE.MeshStandardMaterial({ color: "#6b4a2e", roughness: 1 }), wetM = new THREE.MeshStandardMaterial({ color: "#3e2a1a", roughness: 0.7 }), lockM = new THREE.MeshStandardMaterial({ color: "#8a7a5a", roughness: 1, transparent: true, opacity: 0.45 });
    const leafM = new THREE.MeshStandardMaterial({ color: "#4caf3a", roughness: 0.8 }), stemM = new THREE.MeshStandardMaterial({ color: "#7bbf42", roughness: 0.8 });
    const G = { soil: new THREE.BoxGeometry(SZ, 0.34, SZ), row: new THREE.BoxGeometry(SZ * 0.9, 0.1, 0.22), mound: new THREE.SphereGeometry(0.14, 8, 6), cone: new THREE.ConeGeometry(0.09, 0.42, 6), ball: new THREE.SphereGeometry(0.3, 14, 10), stalk: new THREE.CylinderGeometry(0.035, 0.05, 1.5, 6), head: new THREE.CylinderGeometry(0.09, 0.07, 0.42, 8), leaf: new THREE.SphereGeometry(0.22, 8, 6) };
    const colM = new Map(), mOf = (hex) => { if (!colM.has(hex)) colM.set(hex, new THREE.MeshStandardMaterial({ color: hex, roughness: 0.6 })); return colM.get(hex); };
    const plots = [], root = new THREE.Group(); scene.add(root);
    for (const [i, x, z] of FREE) { const y = world.ground(x, z, 200);
      const g = new THREE.Group(); g.position.set(x, y, z); const soil = new THREE.Mesh(G.soil, soilM); soil.position.y = 0.02; soil.receiveShadow = true; g.add(soil);
      for (const dz of [-0.6, 0, 0.6]) { const r = new THREE.Mesh(G.row, soilM); r.position.set(0, 0.22, dz); g.add(r); }
      const crop = new THREE.Group(); crop.position.y = 0.22; g.add(crop); root.add(g); plots.push({ i: plots.length, x, z, y, g, soil, crop, kind: null, p: 0, wet: false, stage: -1, sway: rand() * 6 }); }
    /* one crop's look at one stage: a seed mound, a sprout, a young plant, and the ripe crop in its own colour and shape */
    const dress = (pl) => { const k = pl.kind && byId[pl.kind], s = !k ? -1 : pl.p >= 1 ? 3 : pl.p >= 0.45 ? 2 : pl.p >= 0.08 ? 1 : 0; if (s === pl.stage) return; pl.stage = s; const cr = pl.crop; while (cr.children.length) cr.remove(cr.children[0]); if (!k) return;
      const spots = [[-0.55, -0.6], [0.55, -0.6], [-0.55, 0], [0.55, 0], [-0.55, 0.6], [0.55, 0.6]], add = (geo, m, x, y, z, sx = 1, sy = 1, sz = 1, rx = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.rotation.x = rx; o.castShadow = true; cr.add(o); return o; };
      for (const [x, z] of spots) {
        if (s === 0) add(G.mound, soilM, x, 0.04, z, 1, 0.5, 1);
        else if (s === 1) { add(G.cone, leafM, x - 0.05, 0.16, z, 0.8, 0.8, 0.8, 0.3); add(G.cone, leafM, x + 0.05, 0.16, z, 0.8, 0.8, 0.8, -0.3); }
        else if (k.shape === "tall") { const hgt = s === 2 ? 0.55 : 1; add(G.stalk, stemM, x, 0.75 * hgt, z, 1, hgt, 1); add(G.leaf, leafM, x + 0.08, 0.6 * hgt, z, 0.5, 0.9 * hgt, 0.25); if (s === 3) add(G.head, mOf(k.color), x, 1.55, z); }
        else if (k.shape === "root") { for (const a of [-0.35, 0, 0.35]) add(G.cone, leafM, x + Math.sin(a) * 0.08, s === 2 ? 0.22 : 0.3, z, 1, s === 2 ? 0.9 : 1.3, 1, a); if (s === 3) add(G.ball, mOf(k.color), x, 0.02, z, 0.42, 0.32, 0.42); }
        else if (k.shape === "bush") { add(G.leaf, leafM, x, s === 2 ? 0.18 : 0.3, z, s === 2 ? 1 : 1.5, s === 2 ? 0.8 : 1.2, s === 2 ? 1 : 1.5); if (s === 3) for (const [a, b, cc] of [[0.18, 0.35, 0.1], [-0.15, 0.42, -0.12], [0.05, 0.5, 0.2], [-0.2, 0.3, 0.15]]) add(G.mound, mOf(k.color), x + a, b, z + cc, 0.55, 0.55, 0.55); }
        else { add(G.leaf, leafM, x, 0.1, z, s === 2 ? 1.1 : 1.6, 0.45, s === 2 ? 1.1 : 1.6); if (s === 3) add(G.ball, mOf(k.color), x, 0.28, z, 1, 0.8, 1); }
      } };
    const soilOf = (pl, i) => { pl.soil.material = i >= st.owned ? lockM : pl.wet && pl.kind ? wetM : soilM; for (const r of pl.g.children) if (r.geometry === G.row) r.visible = i < st.owned; };
    const save = () => { if (window.__pgFresh) return; try { localStorage.setItem(KEY, JSON.stringify({ v: 1, at: Date.now(), st, plots: plots.map((p) => [p.kind, +p.p.toFixed(4), p.wet ? 1 : 0]) })); } catch (e) {} };
    try { const s = JSON.parse(localStorage.getItem(KEY) || "null"); if (s && s.v === 1) { Object.assign(st, s.st || {}); const away = Math.min(7 * 86400, Math.max(0, (Date.now() - (s.at || Date.now())) / 1000)); (s.plots || []).forEach((q, i) => { const pl = plots[i]; if (!pl || !q || !q[0] || !byId[q[0]]) return; pl.kind = q[0]; pl.wet = !!q[2]; pl.p = Math.min(1, q[1] + (away * (pl.wet ? 0.8 : 0.3)) / byId[pl.kind].grow); }); } } catch (e) {}
    plots.forEach((pl, i) => { dress(pl); soilOf(pl, i); });
    /* FarmVille's look: a white picket fence round the field, a red barn with white trim, hay bales, and a pen where the farm's
       animals (peaceful creatures of the game) wander. */
    if (F.fences && plots.length) { let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (const pl of plots) { x0 = Math.min(x0, pl.x); z0 = Math.min(z0, pl.z); x1 = Math.max(x1, pl.x); z1 = Math.max(z1, pl.z); } x0 -= 1.9; z0 -= 1.9; x1 += 1.9; z1 += 1.9;
      const white = new THREE.MeshStandardMaterial({ color: "#f4f1ea", roughness: 0.7 }), post = new THREE.BoxGeometry(0.14, 0.95, 0.14), posts = [], rails = [], gap = [(x0 + x1) / 2, z0];
      const side = (ax, az, bx, bz) => { const L = Math.hypot(bx - ax, bz - az), n2 = Math.max(1, Math.round(L / 1.4)); for (let i = 0; i <= n2; i++) { const x = ax + ((bx - ax) * i) / n2, z = az + ((bz - az) * i) / n2; if (Math.hypot(x - gap[0], z - gap[1]) < 1.6) continue; posts.push([x, z]); if (i < n2) { const mx = ax + ((bx - ax) * (i + 0.5)) / n2, mz = az + ((bz - az) * (i + 0.5)) / n2; if (Math.hypot(mx - gap[0], mz - gap[1]) > 1.6) rails.push([mx, mz, Math.atan2(bx - ax, bz - az), L / n2]); } } };
      side(x0, z0, x1, z0); side(x1, z0, x1, z1); side(x1, z1, x0, z1); side(x0, z1, x0, z0);
      const pm = new THREE.InstancedMesh(post, white, posts.length), rm = new THREE.InstancedMesh(new THREE.BoxGeometry(0.06, 0.09, 1), white, rails.length * 2), M4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sv = new THREE.Vector3(), tv = new THREE.Vector3();
      posts.forEach(([x, z], i) => pm.setMatrixAt(i, M4.makeTranslation(x, world.ground(x, z, 200) + 0.45, z))); let ri = 0; for (const [x, z, a, l] of rails) { const y = world.ground(x, z, 200); for (const hh of [0.38, 0.72]) rm.setMatrixAt(ri++, M4.compose(tv.set(x, y + hh, z), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), a), sv.set(1, 1, l))); }
      pm.castShadow = rm.castShadow = true; pm.computeBoundingSphere(); rm.computeBoundingSphere(); root.add(pm, rm); }
    if (F.barn && plots.length) { const bx0 = plots[0].x - 9, bz0 = plots[0].z + 2, by = world.ground(bx0, bz0, 200), barn = new THREE.Group(); barn.position.set(bx0, by, bz0); barn.rotation.y = Math.PI / 2;
      const red = new THREE.MeshStandardMaterial({ color: "#b8322a", roughness: 0.75 }), trimW = new THREE.MeshStandardMaterial({ color: "#f4f1ea", roughness: 0.7 }), roofM = new THREE.MeshStandardMaterial({ color: "#4a4e57", roughness: 0.8 });
      const body = new THREE.Mesh(new THREE.BoxGeometry(5.5, 3.6, 7), red); body.position.y = 1.8; barn.add(body); const sh = new THREE.Shape(); sh.moveTo(-3.1, 0); sh.lineTo(0, 2.4); sh.lineTo(3.1, 0); sh.lineTo(-3.1, 0); const roofG = new THREE.ExtrudeGeometry(sh, { depth: 7.4, bevelEnabled: false }); roofG.translate(0, 0, -3.7); const rf = new THREE.Mesh(roofG, roofM); rf.position.y = 3.6; barn.add(rf);
      const gable = new THREE.Mesh(new THREE.ExtrudeGeometry((() => { const g5 = new THREE.Shape(); g5.moveTo(-2.75, 0); g5.lineTo(0, 2.1); g5.lineTo(2.75, 0); g5.lineTo(-2.75, 0); return g5; })(), { depth: 7, bevelEnabled: false }).translate(0, 0, -3.5), red); gable.position.y = 3.6; barn.add(gable);
      const door = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.6, 0.08), red); door.position.set(0, 1.3, 3.53); barn.add(door); for (const [w0, h0, x, y, rz] of [[2.8, 0.16, 0, 2.6, 0], [2.8, 0.16, 0, 0.05, 0], [0.16, 2.6, -1.3, 1.3, 0], [0.16, 2.6, 1.3, 1.3, 0], [3.6, 0.14, 0, 1.3, 0.79], [3.6, 0.14, 0, 1.3, -0.79]]) { const t2 = new THREE.Mesh(new THREE.BoxGeometry(w0, h0, 0.06), trimW); t2.position.set(x, y, 3.6); t2.rotation.z = rz; barn.add(t2); }
      const loft = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.1, 0.06), trimW); loft.position.set(0, 4.35, 3.55); barn.add(loft); barn.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); scene.add(barn);
      const hay = new THREE.MeshStandardMaterial({ color: "#e2bf5a", roughness: 0.95 }); for (const [dx, dz] of [[3.2, 4.6], [4.4, 4.2], [3.8, 5.6]]) { const x = bx0 + dx, z = bz0 + dz, hb = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 1.1, 14), hay); hb.rotation.z = Math.PI / 2; hb.position.set(x, world.ground(x, z, 200) + 0.55, z); hb.castShadow = true; scene.add(hb); }
      /* the farm's animals live in a pen by the barn */
      for (const m of M) if (m.alive && !(m.def.aggro > 0)) { m.hx = bx0 + (rand() - 0.5) * 6; m.hz = bz0 - 7 + (rand() - 0.5) * 5; m.x = m.tx = m.hx; m.z = m.tz = m.hz; m.y = world.ground(m.x, m.z, 200); } }
    /* nothing of the world's dressing grows through the field: trees, rocks and grass inside it are taken out once the library is in */
    const clearField = () => { const x0 = ox - 2.2, z0 = oz - 2.2, x1 = ox + colsW * 2.7 + 0.6, z1 = oz + rowsW * 2.7 + 0.6, M4 = new THREE.Matrix4(), Z = new THREE.Matrix4().makeScale(0, 0, 0), v = new THREE.Vector3();
      const ims = []; for (const k of (dressed && dressed.chunks) || []) for (const grp of [k.hi, k.lo, k.proxy]) if (grp) ims.push(...grp.children); scene.traverse((o) => { if (o.userData && o.userData.grass) ims.push(o); });
      for (const im of ims) { if (!im.isInstancedMesh) continue; let hit = false; for (let i = 0; i < im.count; i++) { im.getMatrixAt(i, M4); v.setFromMatrixPosition(M4); if (v.x > x0 && v.x < x1 && v.z > z0 && v.z < z1 && plots.some((pl) => Math.abs(pl.x - v.x) < 1.7 && Math.abs(pl.z - v.z) < 1.7)) { im.setMatrixAt(i, Z); hit = true; } } if (hit) { im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); } } };
    (listeners.dressed = listeners.dressed || []).push(() => setTimeout(clearField, 0)); clearField();
    /* the shipping bin: sell what was grown, pick the seed to sow, buy more land */
    const bx = ox + (F.bin && F.bin.x != null ? F.bin.x : -2.6), bz = oz + (F.bin && F.bin.z != null ? F.bin.z : -2.6);
    if (bx > 3 && bz > 3 && bx < N - 3 && bz < N - 3) placeModel(F.bin && F.bin.model ? F.bin.model : "lib:props/Crate_Wooden", bx, bz, { height: 1.1, yaw: 0.4 });
    const landCost = () => Math.round((F.landCost || 60) * Math.pow(1.6, st.bought));
    const binHtml = (msg = "") => { const have = CROPS.filter((k) => P.inv[k.id] > 0), worth = have.reduce((a, k) => a + P.inv[k.id] * k.sell, 0);
      return `<h2>${esc(F.binName || "Shipping bin")}</h2><p>${have.length ? have.map((k) => `${esc(k.name)} ×${P.inv[k.id]}`).join(" · ") : "Nothing to sell yet. Harvest ripe crops and bring them here."}</p>
        <div class="pg-ch-row"><button data-fm="sell"${worth ? "" : " disabled"}>Sell all · ${worth}</button>${st.owned < plots.length ? `<button data-fm="land"${P.gold >= landCost() ? "" : " disabled"}>More land · ${landCost()}</button>` : ""}</div>
        <p>Seed to sow:</p><div class="pg-ch-row">${CROPS.map((k) => `<button data-fm-seed="${k.id}"${st.pick === k.id ? ' class="on"' : ""}${P.level >= k.level ? "" : " disabled"}>${esc(k.name)} · ${k.seed} · ${k.grow < 90 ? k.grow + "s" : Math.round(k.grow / 60) + "m"}${P.level >= k.level ? "" : " · level " + k.level}</button>`).join("")}</div>
        <p class="pg-ch-msg">${esc(msg || `You have ${P.gold} coins.`)}</p><div class="pg-ch-row"><button data-x="close">Close</button></div>`; };
    let binOpen = false; const showBin = (m) => { binOpen = true; openPanel("farm", binHtml(m)); };
    panel.addEventListener("click", (e) => { if (panelKind !== "farm") return; const b = e.target.closest("button"); if (!b) return;
      if (b.dataset.fm === "sell") { let got = 0; for (const k of CROPS) { const n = P.inv[k.id] || 0; if (n) { got += n * k.sell; delete P.inv[k.id]; } } if (got) { P.gold += got; st.earned += got; dirty = true; audio.play("coin", { vol: 0.8 }); burst(P.x, P.y + 1.4, P.z, "#ffd24a", 22, 5); floatAt(P.x, P.y + 2.3, P.z, "+" + got, "crit"); emit("sell", got); save(); } showBin(got ? `Sold for ${got} coins.` : ""); }
      else if (b.dataset.fm === "land") { const cost = landCost(); if (P.gold < cost) return showBin("Not enough coins."); P.gold -= cost; st.bought++; const from = st.owned; st.owned = Math.min(plots.length, st.owned + Math.max(3, cols / 2 | 0)); for (let i = from; i < st.owned; i++) { soilOf(plots[i], i); ring(plots[i].x, plots[i].y + 0.3, plots[i].z, 1.4, c.theme.accent, 0.6); } dirty = true; audio.play("earth", { vol: 0.7 }); save(); showBin(`The farm grows: ${st.owned} plots.`); }
      else if (b.dataset.fmSeed) { st.pick = b.dataset.fmSeed; save(); showBin(`Sowing ${byId[st.pick].name} now.`); } });
    const plotNear = () => { if (P.dead || P.car) return null; let best = null, bd = 1.9; for (let i = 0; i < st.owned && i < plots.length; i++) { const pl = plots[i], d = Math.max(Math.abs(pl.x - P.x), Math.abs(pl.z - P.z)); if (d < bd) { bd = d; best = pl; } } return best; };
    const binNear = () => !P.dead && !P.car && Math.hypot(bx - P.x, bz - P.z) < 2.6;
    const near = () => plotNear() || (binNear() ? "bin" : null);
    /* E on a plot does the one thing it needs: sow, water or harvest */
    const use = () => { if (binNear() && !plotNear()) { showBin(); return true; } const pl = plotNear(); if (!pl) return false; const k = pl.kind && byId[pl.kind];
      if (!k) { const s = byId[st.pick]; if (P.level < s.level) { say(`${s.name} needs level ${s.level}. Pick another seed at the bin.`); return true; } if (P.gold < s.seed) { say(`${s.name} seed costs ${s.seed}. Sell crops at the bin.`); return true; } P.gold -= s.seed; pl.kind = s.id; pl.p = 0; pl.wet = false; dirty = true; audio.play("earth", { at: pl, vol: 0.7 }); burst(pl.x, pl.y + 0.4, pl.z, "#8a5a32", 10, 2); if (pc.act) pc.act("open"); }
      else if (pl.p >= 1) { if (pc.act) pc.act("open"); pl.kind = null; pl.p = 0; pl.wet = false; give(k.id, 6, true); floatAt(pl.x, pl.y + 1.6, pl.z, `+6 ${k.name}`, "xp"); gainXp(k.xp); audio.play("chest", { at: pl, vol: 0.6 }); shine(pl.x, pl.y + 0.8, pl.z, k.color, 16, 2.4, 0.3, 0.7, 1.5); emit("harvest", k.id); }
      else if (!pl.wet) { pl.wet = true; audio.play("potion", { at: pl, vol: 0.7 }); shine(pl.x, pl.y + 0.9, pl.z, "#7fd8ff", 18, 1.6, 0.22, 0.6, -2); }
      else { say(`${k.name}: ${Math.round(pl.p * 100)}% grown${pl.p < 1 ? ", " + Math.ceil(((1 - pl.p) * k.grow) / 1) + "s to go" : ""}.`); return true; }
      soilOf(pl, pl.i); dress(pl); save(); return true; };
    const hint = h("div", "pg-farm-hint"); hint.hidden = true; ui.appendChild(hint);
    if (!document.getElementById("pg-fm-css")) { const s = h("style"); s.id = "pg-fm-css"; s.textContent = `.pg-farm-hint{position:absolute;left:50%;bottom:96px;transform:translateX(-50%);padding:7px 14px;border-radius:999px;background:#000a;color:#fff;font:600 13px/1.2 var(--pg-font,system-ui);pointer-events:none;white-space:nowrap}.pg-farm-hint b{color:var(--pg-accent,#ffd24a)}`; document.head.appendChild(s); }
    let saveT = 0, last = "";
    return { plots, state: st, near, use, bin: { x: bx, z: bz }, origin: { x: ox, z: oz, plots: FREE.length },
      tick(dt, now) { let changed = false; if (c.view === "click") { if (P.goal && P.goal.x != null) st.wasGoal = [P.goal.x, P.goal.z]; else if (st.wasGoal) { const pl = plotNear(), wg = st.wasGoal; st.wasGoal = null; if (pl && Math.abs(pl.x - wg[0]) < 1.5 && Math.abs(pl.z - wg[1]) < 1.5) use(); else if (Math.hypot(bx - wg[0], bz - wg[1]) < 2.2 && binNear()) use(); } } /* clicked on a plot: walk there and tend it, as in FarmVille */ if (!st.init) { st.init = true; const g0 = F.gold != null ? F.gold : 40; if (P.gold < g0) { P.gold = g0; dirty = true; } save(); } /* a new farmer starts with coins for the first seeds */
        for (let i = 0; i < plots.length; i++) { const pl = plots[i]; if (!pl.kind) continue; const k = byId[pl.kind]; if (pl.p < 1) { const before = pl.stage; pl.p = Math.min(1, pl.p + (dt * (pl.wet ? 1 : 0.3)) / k.grow); dress(pl); if (pl.stage !== before) { if (pl.stage < 3) { pl.wet = false; soilOf(pl, i); } else { soilOf(pl, i); shine(pl.x, pl.y + 1, pl.z, k.color, 10, 1.5, 0.25, 0.6, 1); } changed = true; } }
          if (pl.stage >= 2 && pl.crop.children.length) pl.crop.rotation.z = Math.sin(now / 900 + pl.sway) * 0.03; }
        if (changed || (saveT += dt) > 10) { saveT = 0; save(); }
        const n = panelKind ? null : near(); let txt = "";
        if (n === "bin") txt = `<b>E</b> ${esc(F.binName || "Shipping bin")}: sell, seeds, land`;
        else if (n) { const k = n.kind && byId[n.kind]; txt = !k ? `<b>E</b> plant ${esc(byId[st.pick].name)} · ${byId[st.pick].seed}` : n.p >= 1 ? `<b>E</b> harvest ${esc(k.name)}` : !n.wet ? `<b>E</b> water ${esc(k.name)}` : `${esc(k.name)} · ${Math.round(n.p * 100)}%`; }
        if (txt !== last) { last = txt; hint.innerHTML = txt; hint.hidden = !txt; }
        if (F.goal && F.goal.gold && !st.won && P.gold >= F.goal.gold) { st.won = true; save(); sfx("level"); showOver(F.goal.title || "Your farm made it", F.goal.text || `You reached ${F.goal.gold} coins.`, "Keep farming", () => {}); emit("farmgoal", F.goal.gold); } } };
  })();
