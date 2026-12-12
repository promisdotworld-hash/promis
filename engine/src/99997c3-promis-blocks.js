
/* ---------- STAGE-C: toolbox blocks (Promis.tower, Promis.planet, Promis.flight, Promis.blast, Promis.aura) ----------
   The owner's direction: never templates, only quality and creativity. These are building blocks an AI game coder combines freely in each
   game's own code (a race up a tower, a ki fight on a planet, a flying duel inside a clock tower). The stage presets (src/lib/stage/arena.ts,
   planet.ts, tower.ts) are only one way of using them. Every block takes plain parameters, adds what it makes to the scene and the physics it
   is given, and returns a handle with step(dt) to call each frame and remove() to take it away. Original content only. */
(function () {
  const root = typeof globalThis !== "undefined" ? globalThis : window, P = (root.Promis = root.Promis || {});
  const rnd0 = (seed) => { let s = (seed >>> 0) || 7; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };
  const addSolids = (phys, list, owner) => { if (!phys || !phys.add) return 0; let n = 0; for (const s of list || []) { try { phys.add(s[0], s[1], s[2], s[3], s[4], s[5], owner); n++; } catch (e) { /* one solid less */ } } return n; };

  /** The default climb inside a tower: a spiral of 2 m gear steps up to floor 4, a bridge from the spiral to the gallery on each floor it passes,
      bridges across the top floors, and a steam vent on a small plate by the gallery on each floor below the top. The same layout as
      src/lib/stage/tower.ts towerPlan, so a world planned on the server and one built by a game's code climb alike. */
  function pkTowerLayout(o) { const R = o.radius || 24, levels = Math.max(3, Math.min(9, o.floors || 5)), lv = Array.from({ length: levels }, (_, k) => (k + 1) * 8), edge = R - 5, a0 = o.angle != null ? o.angle : 0.3, r1 = (v) => Math.round(v * 10) / 10;
    const gears = [], bridges = [], vents = [], upTo = lv[Math.min(3, levels - 2)], steps = Math.round(upTo / 2); let a = a0;
    if (o.platforms !== false) for (let i = 1; i <= steps; i++) { a += 0.62; const y = i * 2; gears.push({ x: r1(Math.cos(a) * 9), z: r1(Math.sin(a) * 9), y, r: 2.6, ...(i % 3 === 2 && !lv.includes(y) ? { spin: o.spin != null ? o.spin : 0.45 } : {}) }); if (lv.includes(y)) bridges.push({ a: [r1(Math.cos(a) * 11.4), r1(Math.sin(a) * 11.4)], b: [r1(Math.cos(a) * (edge + 0.6)), r1(Math.sin(a) * (edge + 0.6))], y, w: 2.6 }); }
    for (const k of [levels - 2, levels - 1]) { if (lv[k] <= upTo) continue; const ac = a0 + k * 1.1; bridges.push({ a: [r1(Math.cos(ac) * (edge + 0.6)), r1(Math.sin(ac) * (edge + 0.6))], b: [r1(-Math.cos(ac) * (edge + 0.6)), r1(-Math.sin(ac) * (edge + 0.6))], y: lv[k], w: 3 }); }
    if (o.vents !== false) for (let k = 0; k < levels - 1; k++) { const av = a0 + 3.4 + k * 1.9, rv = edge - 2.4, x = r1(Math.cos(av) * rv), z = r1(Math.sin(av) * rv), y0 = k === 0 ? 0 : lv[k - 1]; if (k > 0) gears.push({ x, z, y: y0, r: 2.2 }); vents.push({ x, z, y0, y1: lv[k] }); }
    return { gears, bridges, vents, levels, top: lv[levels - 1] }; }

  /**
   * Promis.tower.build: the inside of a tall round tower, climbed upward.
   * @param {object} o
   * @param {THREE.Scene} o.scene where it is drawn
   * @param {object} [o.phys] the physics world (kit.physics); its solids (galleries, bridges, gears, the wall) are added to it
   * @param {object} [o.ctl] the hero's controller; with it, lifts carry, gears turn the rider, vents throw the hero up
   * @param {number} [o.floors=5] floors above the ground floor (3 to 9), 8 m apart
   * @param {number} [o.radius=24] inner radius of the wall in metres
   * @param {"brass"|"stone"|"brick"|"iron"|"wood"} [o.style="stone"] what the wall and galleries are made of
   * @param {boolean} [o.clock=false] a great clock face high on the wall, its hands turning
   * @param {Array|false} [o.platforms] gear platforms [{x,z,y,r,spin}] (spin in rad/s turns the rider); default a spiral up the shaft; false for none
   * @param {Array|false} [o.vents] steam vents [{x,z,y0,y1}] that throw the hero from y0 up past y1; default one per floor; false for none
   * @param {Array} [o.bridges] bridges [{a:[x,z], b:[x,z], y, w}]; default from the spiral to the galleries and across the top
   * @param {number} [o.x=0] @param {number} [o.z=0] the tower's centre
   * @param {function} [o.heightAt] the ground height (x, z) under the tower; default 0
   * @returns {{group: THREE.Group, levels: {y:number,w:number}[], top: number, floorOf: (y:number)=>number, step: (dt:number)=>void, remove: ()=>void, stats: object}}
   */
  P.tower = { layout: pkTowerLayout, build(o = {}) {
    const def = pkTowerLayout(o), ho = { kind: "tower", x: o.x || 0, z: o.z || 0, r: o.radius || 24, mat: o.style || o.mat || "stone", levels: def.levels, clock: !!o.clock, gears: Array.isArray(o.platforms) ? o.platforms : def.gears, vents: Array.isArray(o.vents) ? o.vents : def.vents, bridges: Array.isArray(o.bridges) ? o.bridges : def.bridges };
    const H = typeof o.heightAt === "function" ? o.heightAt : () => 0, g = bpwHollowTower({ hollow: ho }, H); if (o.scene) o.scene.add(g); const solids = addSolids(o.phys, g.userData.solids, g);
    const run = o.ctl && typeof bpwLiftRun === "function" ? bpwLiftRun(g.userData.lifts, o.ctl) : null;
    return { group: g, levels: g.userData.levels, top: g.userData.top, floorOf: (y) => pkTowerFloorOf(ho, y), step: (dt) => { if (run) run(dt); }, remove: () => { if (g.parent) g.parent.remove(g); }, stats: { ...g.userData.stats, solidsAdded: solids } }; } };

  const PLANET = { dunes: ["#c4673f", "#7e3b2b"], craters: ["#8d8f94", "#4a4c52"], crystal: ["#4b3f6e", "#2c2546"], ice: ["#cfe6f2", "#8fb3c9"], lava: ["#2b2523", "#141110"] };
  /**
   * Promis.planet.build: the surface of another world with its sky.
   * @param {object} o
   * @param {THREE.Scene} o.scene
   * @param {object} [o.phys] the physics world: the ground is added as walkable land; with o.gravity its gravity is set
   * @param {"dunes"|"craters"|"crystal"|"ice"|"lava"} [o.ground="dunes"] the kind of ground
   * @param {number} [o.size=400] the width of the ground in metres
   * @param {number} [o.seed=1]
   * @param {{planet?: boolean|string, moons?: number, stars?: boolean}} [o.sky] a great planet (true or a colour), moons, stars
   * @param {number} [o.gravity] metres per second squared (26 is Promis's normal; 11 a moon)
   * @param {string[]} [o.colors] [low, high] ground colours; default by kind
   * @returns {{ground: THREE.Mesh, heightAt: (x:number,z:number)=>number, sky: THREE.Group, spires: number, step: (dt:number)=>void, remove: ()=>void}}
   */
  P.planet = { build(o = {}) {
    const kind = PLANET[o.ground] ? o.ground : "dunes", size = o.size || 400, R = rnd0(o.seed || 1), C = o.colors || PLANET[kind], half = size / 2;
    const craters = kind === "dunes" || kind === "lava" ? [] : Array.from({ length: 12 }, () => ({ x: (R() - 0.5) * size * 0.85, z: (R() - 0.5) * size * 0.85, r: 6 + R() * 20, d: 1.5 + R() * 4 }));
    const ph = R() * 10, heightAt = (x, z) => { let h = Math.sin(x * 0.021 + ph) * Math.cos(z * 0.017 - ph) * (kind === "dunes" ? 4 : 1.2) + Math.sin(x * 0.07 + z * 0.05) * (kind === "dunes" ? 1.1 : 0.4);
      for (const c of craters) { const d = Math.hypot(x - c.x, z - c.z) / c.r; if (d < 1) h -= c.d * (1 - d * d); else if (d < 1.4) h += c.d * 0.35 * (1 - (d - 1) / 0.4); }
      const e = Math.max(Math.abs(x), Math.abs(z)) / half; if (e > 0.8) h += (e - 0.8) * 120; return h; };
    const N = 120, geo = new THREE.PlaneGeometry(size, size, N, N); geo.rotateX(-Math.PI / 2); const pos = geo.attributes.position, col = [], lo = new THREE.Color(C[0]), hi = new THREE.Color(C[1]), t = new THREE.Color();
    for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), z = pos.getZ(i), h = heightAt(x, z); pos.setY(i, h); t.copy(lo).lerp(hi, Math.max(0, Math.min(1, 0.5 - h * 0.08 + (R() - 0.5) * 0.12))); col.push(t.r, t.g, t.b); }
    geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); geo.computeVertexNormals();
    const ground = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: kind !== "dunes" && kind !== "ice" })); ground.name = "planet-ground"; ground.receiveShadow = true; ground.heightAt = heightAt; if (o.scene) o.scene.add(ground);
    if (o.phys && o.phys.add) { try { o.phys.add(ground); } catch (e) {} if (o.gravity) o.phys.gravity = o.gravity; }
    let spires = 0; if (kind === "crystal" || kind === "ice") { const mat = new THREE.MeshStandardMaterial({ color: kind === "crystal" ? "#9fd8e8" : "#dff2fb", emissive: kind === "crystal" ? "#6a4fd0" : "#000000", emissiveIntensity: kind === "crystal" ? 0.35 : 0, roughness: 0.2, metalness: 0.1, flatShading: true }), sp = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1, 5), mat, 60), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3();
      for (let i = 0; i < 60; i++) { const x = (R() - 0.5) * size * 0.8, z = (R() - 0.5) * size * 0.8; if (Math.hypot(x, z) < 14) continue; const h = 3 + R() * 10, r = 0.6 + R() * 1.4; E.set((R() - 0.5) * 0.4, R() * 6, (R() - 0.5) * 0.4); Q.setFromEuler(E); M.compose(V.set(x, heightAt(x, z) + h / 2 - 0.4, z), Q, S.set(r, h, r)); sp.setMatrixAt(spires++, M); if (o.phys && o.phys.add) try { o.phys.add(x, heightAt(x, z), z, r * 1.2, h, r * 1.2, ground); } catch (e) {} }
      sp.count = spires; sp.name = "planet-spires"; ground.add(sp); }
    const sky = new THREE.Group(); sky.name = "planet-sky"; const s = o.sky || { planet: true, moons: 2, stars: kind === "craters" || kind === "crystal" };
    if (s.stars) { const n = 1200, sg = new THREE.BufferGeometry(), sp2 = []; for (let i = 0; i < n; i++) { const u = R() * 2 - 1, a = R() * 6.2832, r = 900, k = Math.sqrt(1 - u * u); sp2.push(Math.cos(a) * k * r, Math.abs(u) * r * 0.9 + 20, Math.sin(a) * k * r); } sg.setAttribute("position", new THREE.Float32BufferAttribute(sp2, 3)); sky.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: "#ffffff", size: 1.6, sizeAttenuation: false, fog: false }))); }
    if (s.planet) { const pl = new THREE.Mesh(new THREE.SphereGeometry(150, 40, 20), new THREE.MeshBasicMaterial({ color: typeof s.planet === "string" ? s.planet : "#c98b5a", fog: false })); pl.position.set(-420, 230, -620); sky.add(pl); const ring = new THREE.Mesh(new THREE.RingGeometry(190, 260, 64), new THREE.MeshBasicMaterial({ color: "#e8d2b0", transparent: true, opacity: 0.5, side: THREE.DoubleSide, fog: false })); ring.position.copy(pl.position); ring.rotation.set(1.2, 0.3, 0.2); sky.add(ring); }
    for (let i = 0; i < (s.moons || 0); i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(18 + i * 9, 24, 12), new THREE.MeshBasicMaterial({ color: ["#d8d4cc", "#b7c4d8", "#e0b58a"][i % 3], fog: false })); m.position.set(300 + i * 160, 180 + i * 60, -500 + i * 220); sky.add(m); }
    if (o.scene) o.scene.add(sky);
    return { ground, heightAt, sky, spires, step: () => {}, remove: () => { if (ground.parent) ground.parent.remove(ground); if (sky.parent) sky.parent.remove(sky); } }; } };

  /**
   * Promis.flight.enable: free flight for any hero on foot. Hold jump in the air to take off; hold jump to rise, the dive key to sink; landing ends it.
   * @param {object} o
   * @param {object} o.ctl the hero's controller (ctl.body, ctl.input)
   * @param {number} [o.rise=9] climb speed m/s while jump is held
   * @param {number} [o.dive=12] sink speed m/s while the dive key is held
   * @param {number} [o.ceiling=60] the highest height above the take-off ground
   * @param {number} [o.hold=0.3] seconds jump must be held in the air to take off
   * @param {string} [o.jumpKey="Space"] @param {string} [o.diveKey="KeyC"]
   * @param {number} [o.gravity=26] the world's gravity, cancelled while flying
   * @returns {{state: {flying: boolean, takeoffs: number}, step: (dt:number)=>void, land: ()=>void, remove: ()=>void}}
   */
  P.flight = { enable(o = {}) {
    const ctl = o.ctl, st = { flying: false, takeoffs: 0, held: 0, base: 0 }, rise = o.rise || 9, dive = o.dive || 12, ceil = o.ceiling || 60, hold = o.hold != null ? o.hold : 0.3, J = o.jumpKey || "Space", D = o.diveKey || "KeyC", G = o.gravity || 26;
    const down = (k) => !!(ctl && ctl.input && ctl.input.down && ctl.input.down(k)); let on = true;
    return { state: st, land() { st.flying = false; }, remove() { on = false; st.flying = false; },
      step(dt) { if (!on || !ctl || !ctl.body) return; const b = ctl.body; dt = Math.min(0.05, dt || 0.016);
        if (b.onGround) { st.flying = false; st.held = 0; st.base = b.y; return; }
        if (down(J)) st.held += dt; else st.held = 0;
        if (!st.flying && st.held > hold) { st.flying = true; st.takeoffs++; }
        if (st.flying) { const want = down(J) ? rise : down(D) ? -dive : 0; b.vy += (want - b.vy) * Math.min(1, dt * 6) + G * dt; /* gravity cancelled, the speed eased to the wish */ if (b.y > st.base + ceil) { b.y = st.base + ceil; b.vy = Math.min(0, b.vy); } } } }; } };

  /**
   * Promis.blast: glowing energy shots and beams.
   * fire(o): a ball of energy from o.from along o.dir; it flies until it hits a target, the ground or its range.
   * @param {object} o
   * @param {THREE.Scene} o.scene
   * @param {{x:number,y:number,z:number}} o.from @param {{x:number,y:number,z:number}} o.dir (normalised for you)
   * @param {string} [o.color="#7fd6ff"] @param {number} [o.speed=40] @param {number} [o.size=0.45] @param {number} [o.range=80]
   * @param {number} [o.charge=0] 0 to 1: a charged shot is bigger, faster and harder
   * @param {number} [o.damage=40] @param {Array<{x:number,y:number,z:number,r?:number,hit?:(dmg:number,shot:object)=>void}>} [o.targets]
   * @param {(x:number,z:number)=>number} [o.heightAt] the ground; a shot that meets it bursts
   * beam(o): a held beam from o.from along o.dir, o.length long, o.width wide, for o.duration seconds; same targets and damage per second.
   * step(dt): moves every shot and beam (call once a frame). count(): live shots and beams.
   */
  const live = []; P.blast = {
    fire(o = {}) { const d = o.dir || { x: 0, y: 0, z: 1 }, L = Math.hypot(d.x, d.y, d.z) || 1, c = Math.max(0, Math.min(1, o.charge || 0)), size = (o.size || 0.45) * (1 + c * 1.6), speed = (o.speed || 40) * (1 + c * 0.4), color = o.color || "#7fd6ff";
      const m = new THREE.Mesh(new THREE.SphereGeometry(size, 16, 12), new THREE.MeshBasicMaterial({ color, toneMapped: false })), halo = new THREE.Mesh(new THREE.SphereGeometry(size * 1.9, 16, 12), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.3, depthWrite: false, toneMapped: false })); m.add(halo); m.position.set(o.from.x, o.from.y, o.from.z); if (o.scene) o.scene.add(m);
      const s = { kind: "shot", m, v: { x: (d.x / L) * speed, y: (d.y / L) * speed, z: (d.z / L) * speed }, left: o.range || 80, dmg: (o.damage || 40) * (1 + c * 1.5), size, targets: o.targets || [], heightAt: o.heightAt, alive: true, hits: 0 }; live.push(s); return s; },
    beam(o = {}) { const d = o.dir || { x: 0, y: 0, z: 1 }, L = Math.hypot(d.x, d.y, d.z) || 1, u = { x: d.x / L, y: d.y / L, z: d.z / L }, len = o.length || 40, w = o.width || 0.8, color = o.color || "#9fe8ff";
      const core = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.45, w * 0.45, len, 12, 1, true), new THREE.MeshBasicMaterial({ color: "#ffffff", toneMapped: false })), glow = new THREE.Mesh(new THREE.CylinderGeometry(w, w, len, 16, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })); const g = new THREE.Group(); g.add(core); g.add(glow);
      g.position.set(o.from.x + u.x * len / 2, o.from.y + u.y * len / 2, o.from.z + u.z * len / 2); g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(u.x, u.y, u.z)); if (o.scene) o.scene.add(g);
      const s = { kind: "beam", m: g, from: { ...o.from }, u, len, w, t: o.duration || 1.2, dps: o.damage || 120, targets: o.targets || [], alive: true, hits: 0 }; live.push(s); return s; },
    step(dt) { dt = Math.min(0.05, dt || 0.016); for (const s of live) { if (!s.alive) continue;
      if (s.kind === "shot") { const p = s.m.position; p.x += s.v.x * dt; p.y += s.v.y * dt; p.z += s.v.z * dt; s.left -= Math.hypot(s.v.x, s.v.y, s.v.z) * dt; s.m.rotation.y += dt * 8;
        for (const t of s.targets) if (Math.hypot(p.x - t.x, p.y - t.y, p.z - t.z) < (t.r || 0.9) + s.size) { if (t.hit) t.hit(s.dmg, s); s.hits++; s.left = 0; break; }
        if (s.heightAt && p.y < s.heightAt(p.x, p.z)) s.left = 0; if (s.left <= 0) { s.alive = false; if (s.m.parent) s.m.parent.remove(s.m); } }
      else { s.t -= dt; s.m.children[1].material.opacity = 0.35 + Math.random() * 0.2; for (const t of s.targets) { const dx = t.x - s.from.x, dy = t.y - s.from.y, dz = t.z - s.from.z, along = dx * s.u.x + dy * s.u.y + dz * s.u.z; if (along < 0 || along > s.len) continue; const off = Math.hypot(dx - s.u.x * along, dy - s.u.y * along, dz - s.u.z * along); if (off < s.w + (t.r || 0.9)) { if (t.hit) t.hit(s.dps * dt, s); s.hits++; } }
        if (s.t <= 0) { s.alive = false; if (s.m.parent) s.m.parent.remove(s.m); } } }
      for (let i = live.length - 1; i >= 0; i--) if (!live[i].alive) live.splice(i, 1); },
    count: () => live.length };

  /**
   * Promis.aura.charge: a ki aura round a figure while it charges: a flickering shell of light and rising sparks.
   * @param {object} o @param {THREE.Object3D} o.target the figure @param {string} [o.color="#ffd54a"] @param {number} [o.size=1.4] the figure's height scale
   * @returns {{on: (yes:boolean)=>void, level: number, step: (dt:number)=>void, remove: ()=>void}} level rises 0 to 1 while on
   */
  P.aura = { charge(o = {}) { const g = new THREE.Group(), color = o.color || "#ffd54a", k = o.size || 1.4; g.name = "ki-aura";
    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.8 * k, 18, 14), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false, toneMapped: false, side: THREE.DoubleSide })); shell.scale.set(1, 1.6, 1); shell.position.y = 0.9 * k; g.add(shell);
    const sparks = []; for (let i = 0; i < 14; i++) { const sp = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.4, 0.06), shell.material.clone()); sp.userData.a = i * 0.45; sp.userData.y = (i / 14) * 2.2 * k; g.add(sp); sparks.push(sp); }
    if (o.target) o.target.add(g); const h = { level: 0, onNow: false, on(yes) { h.onNow = !!yes; }, remove() { if (g.parent) g.parent.remove(g); },
      step(dt) { dt = Math.min(0.05, dt || 0.016); h.level = Math.max(0, Math.min(1, h.level + (h.onNow ? dt * 0.8 : -dt * 2))); const f = h.onNow ? 0.25 + Math.random() * 0.15 : h.level * 0.2; shell.material.opacity = f; shell.scale.set(1 + h.level * 0.3, 1.6 + h.level * 0.4, 1 + h.level * 0.3);
        for (const sp of sparks) { sp.userData.y += dt * (3 + h.level * 4); if (sp.userData.y > 2.4 * k) sp.userData.y = 0; sp.userData.a += dt * 2; sp.position.set(Math.cos(sp.userData.a) * 0.7 * k, sp.userData.y, Math.sin(sp.userData.a) * 0.7 * k); sp.material.opacity = h.onNow ? 0.8 : h.level * 0.6; } } }; return h; } };
})();
