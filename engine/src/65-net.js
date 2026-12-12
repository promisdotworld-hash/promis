
  /* ----- multiplayer -----
     Players in a room talk to each other directly (WebRTC data channels). The server only introduces them.
     One player is the host: the one with the lowest id. The host thinks for the monsters and everybody else follows,
     so all players see the same fight. If the host leaves, the next lowest id takes over.
     Nothing here is proof against a player who changes their own copy of the game. */
  const baseMonsters = M.length; let ready = [], partyEl = null, chatEl = null;
  const net = { on: false, host: true, hostId: "", id: "", name: "", room: "", peers: new Map(), out: [], t: 0, mt: 0, fails: 0, timer: null,
    list: () => ready,
    send(id, msg) { const r = net.peers.get(id); if (r && r.ok && r.dc && r.dc.readyState === "open") { try { r.dc.send(JSON.stringify(msg)); } catch (e) {} } },
    all(msg) { const s = JSON.stringify(msg); for (const r of ready) if (r.dc.readyState === "open") { try { r.dc.send(s); } catch (e) {} } },
    toHost(msg) { net.send(net.hostId, msg); },
    strike(r, dmg) { net.send(r.id, { t: "d", a: Math.round(dmg), pvp: 1 }); floatAt(r.x, r.y + 2.1, r.z, Math.round(dmg), ""); },
    elect() { ready = [...net.peers.values()].filter((r) => r.ok); const ids = [net.id, ...ready.map((r) => r.id)].sort(), was = net.host; net.hostId = ids[0]; net.host = net.hostId === net.id; if (net.host && !was) for (const m of M) { m.atk = rand() * m.def.rate; m.rx = undefined; } dirty = true; },
    drop(r) { if (!net.peers.has(r.id)) return; net.peers.delete(r.id); try { r.pc.close(); } catch (e) {} if (r.c) scene.remove(r.c.group); if (r.label) r.label.remove(); if (r.ok) say(`${r.name} left`); net.elect(); },
    signal(to, desc) { net.out.push({ to, d: JSON.stringify(desc) }); clearTimeout(net.timer); net.timer = setTimeout(net.poll, 50); },
    connect(p) {
      const pc = new RTCPeerConnection({ iceServers: [{ urls: "stun:stun.l.google.com:19302" }] }), r = { remote: true, id: p.id, name: str(p.name, "Player", 24), pc, dc: null, ok: false, x: 0, y: 0, z: 0, yaw: 0, tx: 0, ty: 0, tz: 0, tyaw: 0, mv: 0, sw: 0, ca: 0, hp: 1, mhp: 1, lv: 1, w: "", dead: false, frags: 0, round: 1, car: -1, c: null, label: null, seen: false, at: performance.now() };
      net.peers.set(p.id, r);
      const wire = (dc) => { r.dc = dc; dc.onopen = () => { r.ok = true; net.elect(); say(`${r.name} joined`, true); net.send(r.id, { t: "hi", n: net.name });
          if (net.host) net.send(r.id, { t: "sync", e: [...edits].slice(-3000), sp: M.slice(baseMonsters).map((m) => ({ id: m.def.id, x: m.hx, z: m.hz })), dead: M.map((m, i) => (m.alive ? -1 : i)).filter((i) => i >= 0), day: dayT }); };
        dc.onmessage = (e) => { let d = null; try { d = JSON.parse(e.data); } catch (er) {} if (d && typeof d === "object") { try { net.handle(r, d); } catch (er) { console.error("[promis-game] net", er); } } }; dc.onclose = () => net.drop(r); };
      pc.onconnectionstatechange = () => { if (pc.connectionState === "failed" || pc.connectionState === "closed") net.drop(r); };
      const iceDone = () => new Promise((res) => { if (pc.iceGatheringState === "complete") return res(); const t = setTimeout(res, 2500); pc.addEventListener("icegatheringstatechange", () => { if (pc.iceGatheringState === "complete") { clearTimeout(t); res(); } }); });
      r.offer = async () => { wire(pc.createDataChannel("game")); await pc.setLocalDescription(await pc.createOffer()); await iceDone(); net.signal(r.id, pc.localDescription); };
      r.answer = async (desc) => { if (desc.type === "offer") { pc.ondatachannel = (e) => wire(e.channel); await pc.setRemoteDescription(desc); await pc.setLocalDescription(await pc.createAnswer()); await iceDone(); net.signal(r.id, pc.localDescription); } else if (pc.signalingState === "have-local-offer") await pc.setRemoteDescription(desc); };
      if (net.id < p.id) r.offer().catch(() => net.drop(r));
      return r;
    },
    async poll() {
      clearTimeout(net.timer); const send = net.out.splice(0); let wait = 8000;
      try {
        const res = await fetch(c.multiplayer.signal, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ room: net.room || c.multiplayer.room, id: net.id, name: net.name, max: c.multiplayer.max, send }) }), j = await res.json();
        if (!res.ok) throw new Error(j.error || "room unavailable");
        if (!net.on) { net.on = true; net.room = j.room; net.elect(); say(`Online in ${j.room}. Press Enter to chat.`, true); emit("online", j.room); }
        net.fails = 0; const now = performance.now();
        for (const p of j.peers || []) if (p.id !== net.id && !net.peers.has(p.id) && net.peers.size < 11) net.connect(p);
        for (const m of j.msgs || []) { const r = net.peers.get(m.from) || net.connect({ id: m.from, name: "Player" }); let d = null; try { d = JSON.parse(m.d); } catch (e) {} if (d && d.type) r.answer(d).catch(() => net.drop(r)); }
        for (const r of [...net.peers.values()]) if (!r.ok && now - r.at > 25000) net.drop(r); // never got through (strict networks)
        if ([...net.peers.values()].some((r) => !r.ok) || net.out.length) wait = 1500;
      } catch (e) { net.out.unshift(...send); if (++net.fails === 3 && !net.on) say("Multiplayer is not reachable here. Playing alone."); wait = net.fails > 5 ? 30000 : 4000; }
      net.timer = setTimeout(net.poll, wait);
    },
    start() {
      if (typeof RTCPeerConnection !== "function" || typeof fetch !== "function") return say("This browser cannot join other players.");
      net.id = Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => b.toString(16).padStart(2, "0")).join(""); net.hostId = net.id;
      const w = window.Promis && window.Promis.account; net.name = w && window.Promis.short ? window.Promis.short(w) : `${c.player.name} ${net.id.slice(0, 3)}`;
      partyEl = add("div", "pg-party"); chatEl = add("div", "pg-chat", `<input maxlength="140" placeholder="Say something, Enter to send" aria-label="Chat">`); chatEl.hidden = true;
      const inp = chatEl.firstChild; inp.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Enter") { const t = inp.value.trim().slice(0, 140); if (t) { net.all({ t: "c", m: t }); say(`${net.name}: ${t}`); } inp.value = ""; chatEl.hidden = true; inp.blur(); } else if (e.key === "Escape") { chatEl.hidden = true; inp.blur(); } });
      window.addEventListener("pagehide", () => { try { navigator.sendBeacon(c.multiplayer.signal, new Blob([JSON.stringify({ room: net.room, id: net.id, leave: true })], { type: "application/json" })); } catch (e) {} });
      net.poll();
    },
    chat() { if (!chatEl) return; chatEl.hidden = false; if (document.pointerLockElement) document.exitPointerLock(); chatEl.firstChild.focus(); },
    handle(r, d) {
      const t = d.t, fromHost = r.id === net.hostId;
      if (t === "p") { r.tx = +d.x || 0; r.ty = +d.y || 0; r.tz = +d.z || 0; r.tyaw = +d.w || 0; if (!r.seen) { r.seen = true; r.x = r.tx; r.y = r.ty; r.z = r.tz; r.yaw = r.tyaw; } r.mv = clamp(+d.m || 0, 0, 1.3); if (d.s) r.sw = 1; if (d.c) r.ca = 1; r.hp = +d.h || 0; r.mhp = Math.max(1, +d.mh || 1); r.lv = d.l | 0; r.dead = !!d.d; r.frags = d.f | 0; r.round = d.rd | 0 || 1; r.car = Number.isInteger(d.cr) ? d.cr : -1; if (d.wp !== r.w && c.weapons[d.wp]) { r.w = d.wp; if (r.c) r.c.setWeapon(c.weapons[r.w]); } }
      else if (t === "m" && fromHost && Array.isArray(d.r)) { for (const row of d.r) { const m = M[row[0]]; if (!m) continue; m.rx = row[1] / 10; m.rz = row[2] / 10; m.ryaw = row[3] / 100; m.rhp = row[4]; const f = row[5]; m.ralive = !!(f & 1); m.rmv = f & 2 ? 1 : 0; if (f & 4 && !m.rswing) m.swing = 1; m.rswing = !!(f & 4); m.hot = !!(f & 8); } }
      else if (t === "h" && net.host) { const m = M[d.i | 0]; if (m) applyHit(m, clamp(Math.round(+d.d) || 1, 1, 1e6), EFFECTS.includes(d.e) ? d.e : "none", r.id); }
      else if (t === "k" && fromHost) { const m = M[d.i | 0]; if (m && !m.paid) { m.paid = true; fell(m); if (d.by === net.id) reward(m, false); else if (dist(m, P) < 40 && !P.dead) reward(m, true); } }
      else if (t === "d") { if (d.pvp && (!c.pvp || world.inLandmark(P.x, P.z, 0) && Math.hypot(P.x - world.spawn.x, P.z - world.spawn.z) < world.spawn.r)) return; if (!d.pvp && !fromHost) return; hurtPlayer(clamp(+d.a || 0, 0, 1e6), d.pvp ? null : M[d.i | 0] || null, d.pvp ? r.id : ""); }
      else if (t === "pk") { if (d.by === net.id) { P.frags++; say(`You took down ${str(d.n, "a player", 24)}`, true); dirty = true; } else say(`${str(d.n, "A player", 24)} is down`); }
      else if (t === "tr" && Array.isArray(d.a) && Array.isArray(d.b) && tracers.length < 60) { tracer(new THREE.Vector3(+d.a[0], +d.a[1], +d.a[2]), new THREE.Vector3(+d.b[0], +d.b[1], +d.b[2])); if (Math.hypot(d.a[0] - P.x, d.a[2] - P.z) < 60) sfx("shot"); }
      else if (t === "s" && Array.isArray(d.p) && shots.length < 80) shoot("v", +d.p[0], +d.p[1], +d.p[2], new THREE.Vector3(+d.p[3], +d.p[4], +d.p[5]), clamp(+d.sp || 20, 5, 60), 0, hex(col(d.c, "#ffffff")), { size: clamp(+d.z || 0.2, 0.1, 1) });
      else if (t === "f" && Array.isArray(d.p)) { ring(+d.p[0], +d.p[1], +d.p[2], clamp(+d.r || 3, 1, 16), hex(col(d.c, "#ffffff"))); burst(+d.p[0], +d.p[1] + 0.4, +d.p[2], hex(col(d.c, "#ffffff")), 10, 6); }
      else if (t === "b" && world.blocks && Array.isArray(d.p)) { const [x, y, z, id] = d.p.map((n) => n | 0); if (id === 0 || world.palette[id]) editBlock(x, y, z, id, true); }
      else if (t === "c") say(`${r.name}: ${str(d.m, "", 140)}`);
      else if (t === "hi") r.name = str(d.n, r.name, 24);
      else if (t === "sp" && fromHost && c.monsters[d.id]) addMonster(c.monsters[d.id], clamp(+d.x || 0, 3, N - 3), clamp(+d.z || 0, 3, N - 3));
      else if (t === "sync" && fromHost) { if (world.blocks) for (const [k, id] of d.e || []) { const [x, y, z] = String(k).split(",").map(Number); if (id === 0 || world.palette[id]) world.setB(x, y, z, id); } for (const s of d.sp || []) if (c.monsters[s.id] && M.length < 200) addMonster(c.monsters[s.id], +s.x, +s.z); for (const i of d.dead || []) if (M[i]) fell(M[i]); if (Number.isFinite(d.day)) dayT = d.day; }
    },
    /** A guest shows a monster where the host says it is. */
    follow(m, dt, d) {
      if (m.ralive === true && !m.alive) { m.alive = true; m.paid = false; m.hp = m.def.hp; m.x = m.rx; m.z = m.rz; if (m.c) { scene.remove(m.c.group); m.c = null; } }
      else if (m.ralive === false && m.alive && m.c) fell(m);
      if (!m.alive) { if (m.c) { if (m.c.dead > 0 && m.c.dead < 3) m.c.animate(dt, 0, 0, 0); else m.c.group.visible = false; } return; }
      if (d > 110) { if (m.c) m.c.group.visible = false; return; }
      const cr = body(m), k = Math.min(1, dt * 10); cr.group.visible = true;
      if (m.rx !== undefined) { m.x = lerp(m.x, m.rx, k); m.z = lerp(m.z, m.rz, k); m.yaw = turn(m.yaw, m.ryaw, k); m.hp = m.rhp; }
      m.y = lerp(m.y, world.ground(m.x, m.z, m.y), Math.min(1, dt * 14)); m.swing = Math.max(0, m.swing - dt * 2.6);
      cr.group.position.set(m.x, m.y + cr.hover, m.z); cr.group.rotation.y = m.yaw; if (d < 60) cr.animate(dt, m.rmv || 0, m.swing, 0);
    },
    tick(dt) {
      if ((net.t += dt) >= 0.1) { net.t = 0; net.all({ t: "p", x: +P.x.toFixed(2), y: +P.y.toFixed(2), z: +P.z.toFixed(2), w: +facing().toFixed(2), m: +P.moving.toFixed(1), s: P.swing > 0.7 ? 1 : 0, c: P.cast > 0.7 ? 1 : 0, h: Math.ceil(P.hp), mh: maxHp(), l: P.level, d: P.dead ? 1 : 0, wp: P.weapon, f: P.frags, rd: P.round, cr: P.car ? CARS.indexOf(P.car) : -1 }); }
      if (net.host && ready.length && (net.mt += dt) >= 0.15) { net.mt = 0; const rows = []; M.forEach((m, i) => { if (!m.c && m.alive) return; if (Math.min(dist(m, P), ...ready.map((r) => dist(m, r))) > 110) return; rows.push([i, Math.round(m.x * 10), Math.round(m.z * 10), Math.round(m.yaw * 100), Math.ceil(m.hp), (m.alive ? 1 : 0) | (m.moving ? 2 : 0) | (m.swing > 0.6 ? 4 : 0) | (m.hot ? 8 : 0)]); }); if (rows.length) net.all({ t: "m", r: rows }); }
      const k = Math.min(1, dt * 12);
      for (const r of ready) { if (!r.seen) continue; r.x = lerp(r.x, r.tx, k); r.y = lerp(r.y, r.ty, k); r.z = lerp(r.z, r.tz, k); r.yaw = turn(r.yaw, r.tyaw, k); r.sw = Math.max(0, r.sw - dt * 3); r.ca = Math.max(0, r.ca - dt * 2.2);
        const d = dist(r, P); if (d > 120) { if (r.c) r.c.group.visible = false; continue; }
        if (r.c && r.c.waiting && c.player.model) { const e = MODELS.get(c.player.model.url); if (e && (e.gltf || e.failed)) { scene.remove(r.c.group); r.c = null; } } /* a rival drawn before the hero model was in gets the model now */
        if (!r.c) { const hue = (hashStr(r.id) % 360) / 360, tint = new THREE.Color().setHSL(hue, 0.55, 0.45); r.c = makeCreature({ shape: c.player.shape, model: c.player.model, colors: { ...c.player.colors, body: tint }, features: c.player.features }); r.c.setWeapon(c.weapons[r.w] || wOf()); r.c.group.userData.player = r; scene.add(r.c.group); }
        const rc = r.car >= 0 ? CARS[r.car] : null; if (r.was && r.was !== rc) r.was.taken = false; r.was = rc; if (rc) { rc.taken = true; rc.x = r.x; rc.z = r.z; rc.y = r.y; rc.yaw = r.yaw; }
        r.c.group.visible = !rc; r.c.group.position.set(r.x, r.y, r.z); r.c.group.rotation.y = r.yaw; if (r.dead && !r.c.dead) r.c.dead = 0.001; else if (!r.dead && r.c.dead) { r.c.dead = 0; r.c.parts.root.rotation.z = 0; r.c.group.scale.setScalar(1); } r.c.animate(dt, r.mv, r.sw, r.ca); }
    },
    labels() { for (const r of ready) { if (!r.seen || dist(r, P) > 46) { if (r.label) r.label.style.display = "none"; continue; } if (!r.label) { r.label = h("div", "pg-label pl", `<span></span><div class="pg-bar pg-hp"><i></i></div>`); labels.appendChild(r.label); } r.label.firstChild.textContent = `${r.name} · ${r.lv}`; r.label.querySelector("i").style.transform = `scaleX(${clamp(r.hp / r.mhp, 0, 1)})`; place2d(r.label, r.x, r.y + 2.25, r.z); } },
    hud() { if (partyEl) partyEl.innerHTML = ready.length ? ready.slice(0, 8).map((r) => `<div><b>${esc(r.name)}</b> ${c.mode ? r.frags + " · " : ""}${r.dead ? "down" : Math.round((r.hp / r.mhp) * 100) + "%"}${r.id === net.hostId ? " · host" : ""}</div>`).join("") : `<div>Room ${esc(net.room)}: nobody else here yet</div>`; },
  };
