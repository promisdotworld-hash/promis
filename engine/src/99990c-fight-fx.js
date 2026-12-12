/* ---------- the fight reads like a game, for any foe that is not one of kit.foes ----------
   pkFightFx(scene, ground) gives the first play's foes (and anything else hand-made) what kit.foes gives its own: a small health bar over a
   hurt foe that fades a few seconds after the last blow, the damage rising off it as a number, a death that is seen (it tips over, then sinks
   and fades) and a little burst of coins. Everything is recycled from small pools, so a long fight leaves nothing behind. */
function pkFightFx(scene, ground) {
  const gnd = ground || (() => 0), bars = new Map(), nums = [], coins = [], dying = [];
  const barOf = (f) => { let m = bars.get(f); if (m) return m; const c = document.createElement("canvas"); c.width = 64; c.height = 10; const t = new THREE.CanvasTexture(c);
    m = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true })); m.renderOrder = 20; m.userData.c = c; m.userData.t = 0; scene.add(m); bars.set(f, m); return m; };
  const paint = (m, k) => { const c = m.userData.c, x = c.getContext && c.getContext("2d"); if (!x) return; x.clearRect(0, 0, 64, 10); x.fillStyle = "rgba(10,10,14,.78)"; x.fillRect(0, 0, 64, 10); x.fillStyle = k > 0.5 ? "#7be36b" : k > 0.25 ? "#ffcc33" : "#ff5a4a"; x.fillRect(2, 2, Math.round(60 * Math.max(0, k)), 6); m.material.map.needsUpdate = true; };
  const dropBar = (f) => { const m = bars.get(f); if (!m) return; scene.remove(m); m.material.map.dispose(); m.material.dispose(); bars.delete(f); };
  const numAt = (x, y, z, n, col) => { let q = nums.find((e) => e.t <= 0); if (!q) { if (nums.length >= 24) return; const c = document.createElement("canvas"); c.width = 64; c.height = 32; const tx = new THREE.CanvasTexture(c); q = { m: new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, depthTest: false, transparent: true })), c, t: 0 }; q.m.renderOrder = 21; q.m.scale.set(0.9, 0.45, 1); scene.add(q.m); nums.push(q); }
    const g = q.c.getContext && q.c.getContext("2d"); if (g) { g.clearRect(0, 0, 64, 32); g.font = "800 24px system-ui,sans-serif"; g.textAlign = "center"; g.lineWidth = 5; g.strokeStyle = "rgba(0,0,0,.75)"; g.strokeText(String(n), 32, 24); g.fillStyle = col || "#fff3c4"; g.fillText(String(n), 32, 24); q.m.material.map.needsUpdate = true; }
    q.m.position.set(x + (Math.random() - 0.5) * 0.4, y, z + (Math.random() - 0.5) * 0.4); q.t = 0.9; q.m.visible = true; };
  let CG = null, CM = null; const coinBurst = (x, z, n = 4) => { if (!CG) { CG = new THREE.CylinderGeometry(0.11, 0.11, 0.03, 10); CM = new THREE.MeshStandardMaterial({ color: "#ffcc33", emissive: "#a06a00", emissiveIntensity: 0.5, metalness: 0.6, roughness: 0.35 }); }
    for (let i = 0; i < n; i++) { let q = coins.find((c) => c.t <= 0); if (!q) { if (coins.length >= 40) break; q = { m: new THREE.Mesh(CG, CM), t: 0 }; coins.push(q); scene.add(q.m); } const a = Math.random() * Math.PI * 2, s = 1.5 + Math.random() * 2; q.vx = Math.cos(a) * s; q.vz = Math.sin(a) * s; q.vy = 4 + Math.random() * 2; q.m.position.set(x, gnd(x, z) + 0.6, z); q.t = 2.2; q.m.visible = true; } };
  return {
    /** A blow landed on f ({ x, z, y?, h }): the bar shows its share left (hp / max) and the damage rises off it. */
    hit(f, hp, max, amount, h = 1.8) { const m = barOf(f); m.scale.set(Math.max(0.9, h * 0.55), Math.max(0.14, h * 0.085), 1); paint(m, hp / (max || 1)); m.userData.t = 3; m.visible = true; if (amount) numAt(f.x, (f.y ?? gnd(f.x, f.z)) + h * 1.05, f.z, amount); },
    /** f died: its group g tips over, then sinks and fades; coins pop out. done() is called once it is gone. */
    die(f, g, h = 1.8, n = 4, done) { dropBar(f); coinBurst(f.x, f.z, n); if (g) dying.push({ g, h, t: 0, y: g.position.y, s: g.scale.x, rz: g.rotation.z, done }); },
    update(dt) { for (const [f, m] of bars) { m.userData.t -= dt; m.visible = m.userData.t > 0; const y = (f.y ?? gnd(f.x, f.z)) + (f.h || 1.8) * 1.2; m.position.set(f.x, y, f.z); if (m.material) m.material.opacity = Math.min(1, m.userData.t * 2); }
      for (const q of nums) if (q.t > 0) { q.t -= dt; q.m.position.y += dt * 1.4; q.m.material.opacity = Math.min(1, q.t * 2); if (q.t <= 0) q.m.visible = false; }
      for (const q of coins) if (q.t > 0) { q.t -= dt; q.vy -= 16 * dt; q.m.position.x += q.vx * dt; q.m.position.z += q.vz * dt; q.m.position.y += q.vy * dt; const gy = gnd(q.m.position.x, q.m.position.z) + 0.05; if (q.m.position.y < gy) { q.m.position.y = gy; q.vy *= -0.3; q.vx *= 0.6; q.vz *= 0.6; } q.m.rotation.x += dt * 9; if (q.t <= 0) q.m.visible = false; }
      for (let i = dying.length - 1; i >= 0; i--) { const d = dying[i]; d.t += dt; const T = d.t; d.g.rotation.z = d.rz + Math.min(1, T / 0.4) * Math.PI / 2 * 0.92; /* it tips over */
        if (T > 1.1) { const k = Math.min(1, (T - 1.1) / 1.5); d.g.position.y = d.y - k * d.h * 0.45; d.g.scale.setScalar(d.s * Math.max(0.001, 1 - k * 0.9)); } /* then sinks and fades out */
        if (T > 2.6) { d.g.visible = false; dying.splice(i, 1); if (d.done) d.done(); } } },
    get counts() { return { bars: bars.size, nums: nums.length, coins: coins.length, dying: dying.length }; },
    dispose() { for (const f of [...bars.keys()]) dropBar(f); for (const q of nums) { scene.remove(q.m); q.m.material.map.dispose(); q.m.material.dispose(); } nums.length = 0; for (const q of coins) scene.remove(q.m); coins.length = 0; if (CG) { CG.dispose(); CM.dispose(); } dying.length = 0; } };
}
