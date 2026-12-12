  /* ----- portals and the saga -----
     A saga is one adventure across several worlds, each its own page: c.saga names it. Level, experience, gold, the bag, what is worn
     and every quest's state travel with the player from world to world (kept under "pg-saga:<saga>"), while each world keeps its own
     map, people and monsters. A portal (world.portals) is a standing ring of light that leads to another world's page; it can stay
     sealed until a quest is done (need). Arriving through a portal puts the player beside the portal that leads back.
     world.portals: up to 8 of { at (landmark id), x, z, to ("other-world.html"), name, color, need (quest id) } */
  const SAGA_KEY = c.saga ? "pg-saga:" + c.saga : "", page = () => (location.pathname.split("/").pop() || "index.html");
  let sagaQ = {};
  const sagaOut = () => { if (!SAGA_KEY || window.__pgFresh) return; try { const old = JSON.parse(localStorage.getItem(SAGA_KEY) || "null") || {}, q = { ...(old.q || {}) }; for (const k of Object.keys(Q)) q[k] = { s: Q[k].s, n: Q[k].n }; sagaQ = q;
    localStorage.setItem(SAGA_KEY, JSON.stringify({ v: 1, at: Date.now(), level: P.level, xp: P.xp, gold: P.gold, inv: P.inv, weapon: P.weapon, armor: P.armor, trinket: P.trinket, kills: P.kills, q, worlds: { ...(old.worlds || {}), [page()]: Date.now() } })); } catch (e) {} };
  /** Brings the saga's progress into this world. True when there was any. */
  const sagaIn = () => { if (!SAGA_KEY) return false; let s = null; try { s = JSON.parse(localStorage.getItem(SAGA_KEY) || "null"); } catch (e) {} if (!s || s.v !== 1) return false;
    for (const k of ["level", "xp", "gold", "kills"]) if (Number.isFinite(s[k])) P[k] = s[k];
    P.inv = {}; for (const k of Object.keys(s.inv || {})) if ((c.items[k] || c.weapons[k]) && s.inv[k] > 0) P.inv[k] = s.inv[k] | 0;
    if (c.weapons[s.weapon]) P.weapon = s.weapon; P.inv[P.weapon] = P.inv[P.weapon] || 1; P.armor = c.items[s.armor] ? s.armor : ""; P.trinket = c.items[s.trinket] ? s.trinket : "";
    sagaQ = s.q || {}; for (const k of Object.keys(sagaQ)) if (c.quests[k] && ["active", "ready", "done"].includes(sagaQ[k].s)) Q[k] = { s: sagaQ[k].s, n: sagaQ[k].n | 0 };
    P.level = clamp(P.level | 0, 1, 999); P.hp = maxHp(); P.mp = maxMp(); return true; };
  const doneQ = (id) => (Q[id] && Q[id].s === "done") || (sagaQ[id] && sagaQ[id].s === "done");

  const PORTALS = (c.world.portals || []).map((v) => { const l = world.landmarks.find((q) => q.id === v.at) || world.spawn; if (!l) return null; const x = l.x + 0.5 + v.x, z = l.z + 0.5 + v.z, y = world.ground(x, z, 200);
    const color = col(v.color, "#8a6cff"), g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = v.yaw != null ? v.yaw : Math.atan2(l.x + 0.5 - x, l.z + 0.5 - z);
    const stone = new THREE.MeshStandardMaterial({ color: col("#6e6a80"), roughness: 0.85 }), glow = new THREE.MeshBasicMaterial({ color, toneMapped: false });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.7, 0.26, 12, 48), stone); ring.position.y = 2.05; ring.castShadow = true; g.add(ring);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.48, 0.06, 8, 64), glow); rim.position.y = 2.05; g.add(rim);
    for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.5, 0.9), stone); p.position.set(s * 1.55, 0.25, 0); p.castShadow = true; g.add(p); }
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1.46, 48), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { t: { value: 0 }, c: { value: color.clone() }, on: { value: 1 } },
      vertexShader: "varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: "varying vec2 vU; uniform float t; uniform vec3 c; uniform float on; void main(){ vec2 p = vU - 0.5; float r = length(p) * 2.0, a = atan(p.y, p.x); float s = sin(a * 5.0 + r * 9.0 - t * 2.6) * 0.5 + 0.5, s2 = sin(a * 3.0 - r * 14.0 + t * 1.7) * 0.5 + 0.5; vec3 col = mix(c * 0.35, c * 1.6 + vec3(0.25), pow(s * s2, 1.5)); col += vec3(1.0) * pow(1.0 - r, 6.0) * 0.8; float al = smoothstep(1.0, 0.82, r) * mix(0.25, 0.92, on); gl_FragColor = vec4(col * mix(0.35, 1.0, on), al); }" }));
    disc.position.y = 2.05; g.add(disc); const light = new THREE.PointLight(color, 2.2, 9, 2); light.position.y = 2; g.add(light); scene.add(g);
    return { v, x, y, z, g, disc, light, color, warned: 0 }; }).filter(Boolean);
  let portalGo = null;
  const portals = { list: PORTALS, sagaOut, sagaIn, doneQ,
    /** Places the player beside the portal that leads back to the world they came from. */
    arrive() { let a = null; try { a = JSON.parse(sessionStorage.getItem("pg-arrive") || "null"); sessionStorage.removeItem("pg-arrive"); } catch (e) {} if (!a || a.saga !== c.saga) return false;
      const back = PORTALS.find((p) => p.v.to.split("/").pop() === a.from) || PORTALS[0]; if (!back) return false; const fx = Math.sin(back.g.rotation.y), fz = Math.cos(back.g.rotation.y);
      P.x = back.x + fx * 3.2; P.z = back.z + fz * 3.2; P.y = world.ground(P.x, P.z, 200); P.yaw = Math.atan2(fx, fz); say(c.world.name || c.title, true); for (let n = 0; n < 30; n++) GLOW.emit(P.x + (rand() - 0.5) * 1.5, P.y + rand() * 2, P.z + (rand() - 0.5) * 1.5, 0, 1.5, 0, back.color, 0.3, 1); return true; },
    tick(dt) { const t = performance.now() / 1000;
      for (const p of PORTALS) { const open = !p.v.need || doneQ(p.v.need); p.disc.material.uniforms.t.value = t; p.disc.material.uniforms.on.value = open ? 1 : 0; p.light.intensity = open ? 2 + Math.sin(t * 3) * 0.5 : 0.5;
        const d = Math.hypot(p.x - P.x, p.z - P.z); if (d < 30 && open && rand() < dt * 18) { const a = rand() * TAU; GLOW.emit(p.x + Math.cos(a) * 1.4, p.y + 0.6 + rand() * 2.6, p.z + Math.sin(a) * 1.4, 0, 0.8, 0, p.color, 0.22, 1.2); }
        if (!started || P.dead || portalGo || d > 1.5 || Math.abs(p.y - P.y) > 3) continue;
        if (!open) { if (t - p.warned > 4) { p.warned = t; const q = c.quests[p.v.need]; say(`The portal is sealed. ${p.v.hint || (q ? "Finish: " + q.title : "Not yet.")}`, true); } continue; }
        portalGo = p; sfx("quest"); save(); sagaOut(); try { sessionStorage.setItem("pg-arrive", JSON.stringify({ saga: c.saga, from: page() })); } catch (e) {}
        const f = h("div"); f.style.cssText = "position:fixed;inset:0;z-index:99;pointer-events:none;opacity:0;transition:opacity .7s;background:radial-gradient(circle," + "#" + p.color.getHexString() + " 0%,#000 70%)"; document.body.appendChild(f); requestAnimationFrame(() => (f.style.opacity = "1"));
        say(`Into ${p.v.name || "the portal"}…`, true); setTimeout(() => { location.href = p.v.to; }, 750); } } };
