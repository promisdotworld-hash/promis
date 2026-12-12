/* ---------- a shared world: kit.session ----------
   Players of one engine world see each other, fight the same foes and share what changes in the world. Three parts, each on its own:
   - a transport: who is in the room and how a message reaches them. The one here is peer to peer (WebRTC data channels; the server only
     introduces the browsers through /api/room, as the template games do). Any object with start(me, on), send(to, msg), stop() can take its
     place: a room server later, a transport in memory in the tests.
   - the session (pkSessionCore): names, the host (the lowest id present, handed over when it leaves), messages by type, and a small shared
     map every player holds a copy of (the host's write wins; a guest asks the host).
   - the world's side (pkSession): the other players as real animated figures, the foes thought for by the host and followed by the guests,
     blows sent to whoever they land on.
   Nothing here is proof against a player who changes their own copy: what is worth something is kept by the server, not by this. */
const PKS = { hz: 12, foeHz: 8, delay: 0.14, v: 1 };
/** The host of a room: the lowest id of those present. */
function pksElect(ids) { let best = ""; for (const k of ids) if (k && (!best || k < best)) best = k; return best; }
/** The name of a world's room (the server keeps rooms apart per project): the first place is "world", the next ones "place2", "place3". */
function pksRoom(place) { const n = Math.max(1, Math.min(99, Math.floor(+place || 1))); return n === 1 ? "world" : "place" + n; }
/** What was heard of a far player, played back a moment late so it moves smoothly between what arrived: push(t, {x, y, z, yaw, ...}), at(t). */
function pksBuffer(delay = PKS.delay, keep = 1.2) { const q = []; const lerpA = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
  return { get n() { return q.length; }, last: () => q[q.length - 1] || null,
    push(t, s) { if (q.length && t < q[q.length - 1].t) t = q[q.length - 1].t; q.push({ ...s, t }); while (q.length > 2 && q[1].t < t - keep) q.shift(); },
    at(t) { if (!q.length) return null; const T = t - delay; if (T <= q[0].t) return q[0]; const L = q[q.length - 1]; if (T >= L.t) return L; /* nothing newer has come: it holds where it was last heard */
      for (let i = q.length - 2; i >= 0; i--) { const a = q[i]; if (a.t > T) continue; const b = q[i + 1], k = (T - a.t) / Math.max(1e-6, b.t - a.t); if (Math.hypot(b.x - a.x, b.z - a.z) > 14) return b; /* a jump (a respawn, a door): no gliding across the map */
        return { ...b, x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k, yaw: lerpA(a.yaw, b.yaw, k), t: T }; } return L; } }; }
/** How the engine reaches the room server: straight to /api/room on a published game, through the page that holds the frame in the Lab
    (a sandboxed frame has no origin of its own, so the Lab asks for it). */
function pksSignal(url = "/api/room") { const framed = typeof location !== "undefined" && (location.origin === "null" || location.protocol === "about:" || location.protocol === "data:") && typeof parent !== "undefined" && parent !== globalThis;
  if (!framed) return async (body) => { const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }), j = await r.json(); if (!r.ok) throw new Error(j.error || "room unavailable"); return j; };
  let seq = 0; const wait = new Map(); addEventListener("message", (e) => { const d = e.data; if (!d || d.type !== "promis-room-reply" || !wait.has(d.id)) return; const w = wait.get(d.id); wait.delete(d.id); clearTimeout(w.t); if (d.ok) w.res(d.body); else w.rej(new Error(d.error || "room unavailable")); });
  return (body) => new Promise((res, rej) => { const id = ++seq; wait.set(id, { res, rej, t: setTimeout(() => { wait.delete(id); rej(new Error("no answer")); }, 9000) }); try { parent.postMessage({ type: "promis-room", id, body }, "*"); } catch (e) { wait.delete(id); rej(e); } }); }
/** The peer to peer transport: the room server says who is there and passes the few messages two browsers need to reach each other. */
function pksWebRTC(o = {}) { const signal = o.signal || pksSignal(o.url), peers = new Map(), out = []; let me = null, on = null, timer = null, fails = 0, room = "", stopped = false, said = false;
  const drop = (r) => { if (peers.get(r.id) !== r) return; peers.delete(r.id); try { r.pc.close(); } catch (e) {} if (r.ok && on) on.onLeave(r.id); };
  const sig = (to, desc) => { out.push({ to, d: JSON.stringify(desc) }); clearTimeout(timer); timer = setTimeout(poll, 50); };
  const connect = (p) => { const pc = new RTCPeerConnection({ iceServers: o.ice || [{ urls: "stun:stun.l.google.com:19302" }] }), r = { id: p.id, pc, dc: null, ok: false, at: performance.now() }; peers.set(p.id, r);
    const wire = (dc) => { r.dc = dc; dc.onopen = () => { r.ok = true; if (on) on.onPeer(r.id); }; dc.onmessage = (e) => { let d = null; try { d = JSON.parse(e.data); } catch (er) {} if (d && typeof d === "object" && on) { try { on.onMessage(r.id, d); } catch (er) { console.error("[promis-game] session", er); } } }; dc.onclose = () => drop(r); };
    pc.onconnectionstatechange = () => { if (pc.connectionState === "failed" || pc.connectionState === "closed") drop(r); };
    const iceDone = () => new Promise((res) => { if (pc.iceGatheringState === "complete") return res(); const t = setTimeout(res, 2500); pc.addEventListener("icegatheringstatechange", () => { if (pc.iceGatheringState === "complete") { clearTimeout(t); res(); } }); });
    r.offer = async () => { wire(pc.createDataChannel("game")); await pc.setLocalDescription(await pc.createOffer()); await iceDone(); sig(r.id, pc.localDescription); };
    r.answer = async (desc) => { if (desc.type === "offer") { pc.ondatachannel = (e) => wire(e.channel); await pc.setRemoteDescription(desc); await pc.setLocalDescription(await pc.createAnswer()); await iceDone(); sig(r.id, pc.localDescription); } else if (pc.signalingState === "have-local-offer") await pc.setRemoteDescription(desc); };
    if (me.id < p.id) r.offer().catch(() => drop(r)); return r; };
  async function poll() { clearTimeout(timer); if (stopped) return; const send = out.splice(0); let wait = 8000;
    try { const j = await signal({ room: room || me.room, id: me.id, name: me.name, max: me.max, send }); if (stopped) return; if (!room) { room = j.room; if (on && on.onRoom) on.onRoom(room); } fails = 0; const now = performance.now();
      for (const p of j.peers || []) if (p.id !== me.id && !peers.has(p.id) && peers.size < 11) connect(p);
      for (const m of j.msgs || []) { const r = peers.get(m.from) || connect({ id: m.from }); let d = null; try { d = JSON.parse(m.d); } catch (e) {} if (d && d.type) r.answer(d).catch(() => drop(r)); }
      for (const r of [...peers.values()]) if (!r.ok && now - r.at > 25000) drop(r); /* never got through (a strict network, no relay) */
      if ([...peers.values()].some((r) => !r.ok) || out.length) wait = 1500; }
    catch (e) { out.unshift(...send); if (++fails === 3 && !said) { said = true; if (on && on.onError) on.onError("The room cannot be reached here. Playing alone."); } wait = fails > 5 ? 30000 : 4000; }
    timer = setTimeout(poll, wait); }
  return { kind: "webrtc", get room() { return room; },
    start(m, cb) { me = m; on = cb; stopped = false; if (typeof RTCPeerConnection !== "function" || typeof fetch !== "function") { if (cb.onError) cb.onError("This browser cannot join other players."); return; }
      addEventListener("pagehide", () => { try { signal({ room, id: me.id, leave: true }).catch(() => {}); } catch (e) {} }); poll(); },
    send(to, msg) { const r = peers.get(to); if (r && r.ok && r.dc && r.dc.readyState === "open") { try { r.dc.send(JSON.stringify(msg)); } catch (e) {} } },
    stop() { stopped = true; clearTimeout(timer); try { if (room && me) signal({ room, id: me.id, leave: true }).catch(() => {}); } catch (e) {} for (const r of [...peers.values()]) { peers.delete(r.id); try { r.pc.close(); } catch (e) {} } room = ""; } }; }

/** The session itself, on any transport: who is here, who hosts, messages by type, and the shared map.
    pkSessionCore({ transport, name, id }) -> { join(room, name), leave(), peers(), host, hostId, send(to, type, data), all(type, data), on(type, fn),
    shared(key) / shared(key, value), sharedAll(), onChange(fn), onHost(fn), onPeers(fn) } */
function pkSessionCore(o = {}) { const T = o.transport, peers = new Map(), handlers = new Map(), shared = new Map(), changeFns = [], hostFns = [], peerFns = [];
  const rid = () => { const b = new Uint8Array(6); if (typeof crypto !== "undefined" && crypto.getRandomValues) crypto.getRandomValues(b); else for (let i = 0; i < 6; i++) b[i] = Math.floor(Math.random() * 256); return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join(""); };
  const S = { id: o.id || rid(), name: String(o.name || "Player").slice(0, 24), room: "", on: false, hostId: "", host: true, error: "" }; S.hostId = S.id;
  const emit = (fns, ...a) => { for (const f of [...fns]) try { f(...a); } catch (e) { console.error("[promis-game] session", e); } };
  const elect = () => { const was = S.hostId; S.hostId = pksElect([S.id, ...peers.keys()]); S.host = S.hostId === S.id; if (was !== S.hostId) emit(hostFns, S.host, S.hostId, was); };
  const raw = (to, d) => T.send(to, d), put = (k, v, n, from) => { const c = shared.get(k); if (c && c.n >= n) return false; shared.set(k, { v, n }); emit(changeFns, k, v, from); return true; };
  const whole = () => ({ t: "ss", m: [...shared].map(([k, c]) => [k, c.v, c.n]) });
  const handle = (from, d) => { const p = peers.get(from); if (!p) return; const t = d.t;
    if (t === "hi") { p.name = String(d.n || "Player").replace(/[\u0000-\u001f<>]/g, "").slice(0, 24); emit(peerFns, "name", p); }
    else if (t === "s") { if (from === S.hostId && typeof d.k === "string") put(d.k.slice(0, 80), d.v, +d.n || 1, from); }
    else if (t === "sr") { if (S.host && typeof d.k === "string") api.shared(d.k.slice(0, 80), d.v); } /* a guest asks; the host writes and tells everyone */
    else if (t === "ss") { if ((from === S.hostId || S.host) && Array.isArray(d.m)) for (const row of d.m.slice(0, 500)) if (Array.isArray(row) && typeof row[0] === "string") put(row[0].slice(0, 80), row[1], +row[2] || 1, from); } /* the whole map, from the host or from the one who hosted before: the newer write of each key stays */
    else for (const f of handlers.get(t) || []) try { f(d, p); } catch (e) { console.error("[promis-game] session", e); } };
  const api = { get id() { return S.id; }, get name() { return S.name; }, get room() { return S.room; }, get joined() { return S.on; }, get host() { return S.host; }, get hostId() { return S.hostId; }, get error() { return S.error; }, transport: T,
    /** Enter a room. */ join(room, name) { if (S.on) return api; if (name) S.name = String(name).slice(0, 24); S.on = true; S.error = "";
      T.start({ id: S.id, name: S.name, room: String(room || "world"), max: o.max || 8 }, {
        onRoom(r) { S.room = r; },
        onPeer(id, name) { const wasHost = S.host; peers.set(id, { id, name: name || "Player", at: performance.now() }); raw(id, { t: "hi", n: S.name, v: PKS.v }); elect(); if (wasHost) raw(id, whole()); emit(peerFns, "join", peers.get(id), wasHost); },
        onLeave(id) { const p = peers.get(id); if (!p) return; peers.delete(id); elect(); emit(peerFns, "leave", p); },
        onMessage: handle, onError(m) { S.error = String(m); emit(peerFns, "error", { id: "", name: S.error }); } }); return api; },
    /** Leave it (the copy of the shared map stays, for a return). */ leave() { if (!S.on) return; S.on = false; try { T.stop(); } catch (e) {} const gone = [...peers.values()]; peers.clear(); elect(); for (const p of gone) emit(peerFns, "leave", p); },
    peers: () => [...peers.values()], peer: (id) => peers.get(id) || null,
    /** A message of a type to one player, to the host, or to all. */ send(to, t, d = {}) { raw(to, { ...d, t }); }, toHost(t, d = {}) { if (!S.host) raw(S.hostId, { ...d, t }); }, all(t, d = {}) { const m = { ...d, t }; for (const id of peers.keys()) raw(id, m); },
    on(t, f) { if (!handlers.has(t)) handlers.set(t, []); handlers.get(t).push(f); return () => { const a = handlers.get(t), i = a.indexOf(f); if (i >= 0) a.splice(i, 1); }; },
    /** The shared map: shared(key) reads; shared(key, value) writes it for everyone. The host's write is the truth; a guest's write is asked of the host and lands when the host says so. */
    shared(k, v) { k = String(k).slice(0, 80); if (arguments.length < 2) { const c = shared.get(k); return c ? c.v : undefined; } if (!S.host) { raw(S.hostId, { t: "sr", k, v }); return v; } const n = (shared.get(k) ? shared.get(k).n : 0) + 1; shared.set(k, { v, n }); emit(changeFns, k, v, S.id); const m = { t: "s", k, v, n }; for (const id of peers.keys()) raw(id, m); return v; },
    sharedAll: () => Object.fromEntries([...shared].map(([k, c]) => [k, c.v])),
    onChange(f) { changeFns.push(f); return () => { const i = changeFns.indexOf(f); if (i >= 0) changeFns.splice(i, 1); }; }, onHost(f) { hostFns.push(f); }, onPeers(f) { peerFns.push(f); },
    /** What the one who hosted hands the next host when a newcomer with a lower id takes over (the session's part: the shared map). */ handOver(to) { raw(to, whole()); } };
  return api; }

/** The world's side of a session. Started by the world when its life says rules.multiplayer (true, or { max }), or when the page asks for it. */
/** Where the online pill's top edge goes: 8 px under the goal card when there is one, else where the card starts; never down into the ability bar. */
function pksPillTop(cardBottom, viewH) { const top = cardBottom > 0 ? cardBottom + 8 : 84; return Math.round(Math.max(84, Math.min(top, viewH - 150))); }
function pkSession(kit, o) { const { api, bp, stage, scene, ctl } = o, opts = o.opts || {}, rules = () => (bp.life && bp.life.rules && bp.life.rules.multiplayer) || null;
  const core = pkSessionCore({ transport: opts.transport || pksWebRTC({ url: opts.url }), name: opts.name, id: opts.id, max: (typeof rules() === "object" && rules() && rules().max) || opts.max || 8 });
  const far = new Map(), now = () => performance.now() / 1000, heroRef = bp.hero && bp.hero.asset && (bp.hero.asset.route === "library" || (bp.hero.asset.route === "generate" && bp.hero.asset.ref)) ? bp.hero.asset.ref : undefined;
  let away = false, acc = 0, facc = 0, aseq = 0, aname = "", wrapped = null, disposed = false, checkT = 0, lastAlive = [], label = null;
  /* a small line that says who is here */
  const el = typeof document !== "undefined" ? document.createElement("div") : null; if (el) { el.className = "pk-online"; el.style.cssText = "position:fixed;left:16px;top:84px;z-index:8;padding:6px 12px;border-radius:999px;background:#000a;color:#fff;font:600 12px/1.4 system-ui,-apple-system,sans-serif;pointer-events:none;display:none"; document.body.appendChild(el); }
  /* the pill sits on the left edge under the goal card (or where the card would be): the top row and the top centre are the host page's, the
     bottom left is the ability bar's, the bottom centre the powers', the right side the quests' */
  const say = () => { if (!el) return; { const card = document.querySelector && document.querySelector(".pk-play"), rb = card && card.getBoundingClientRect ? card.getBoundingClientRect() : null; el.style.top = pksPillTop(rb && rb.height > 0 ? rb.bottom : 0, typeof innerHeight === "number" ? innerHeight : 720) + "px"; } const n = core.peers().length; el.style.display = core.joined ? "block" : "none"; el.textContent = core.error ? core.error : n ? `Online: you and ${core.peers().map((p) => p.name).join(", ")}${core.host ? " (you host)" : ""}` : "Online: waiting for other players"; };
  const tag = (name) => { const c = document.createElement("canvas"); c.width = 256; c.height = 48; const x = c.getContext("2d"); if (x) { x.font = "bold 26px system-ui, sans-serif"; x.textAlign = "center"; x.lineWidth = 5; x.strokeStyle = "rgba(0,0,0,.75)"; x.fillStyle = "#fff"; x.strokeText(name, 128, 34); x.fillText(name, 128, 34); } const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthTest: false, depthWrite: false })); m.renderOrder = 22; m.scale.set(2.4, 0.45, 1); m.userData.name = name; return m; };
  const drop = (m) => { if (!m) return; scene.remove(m); if (m.material) { if (m.material.map) m.material.map.dispose(); m.material.dispose(); } };
  const meet = (p) => { if (far.has(p.id)) return far.get(p.id); const r = { id: p.id, name: p.name, buf: pksBuffer(), ch: null, tag: null, aseq: 0, body: { id: p.id, x: 0, y: 0, z: 0, r: 0.35, dead: true }, st: null }; far.set(p.id, r);
    kit.character({ model: heroRef, height: bp.hero.height }).then((ch) => { if (!far.has(p.id) || far.get(p.id) !== r || disposed) return; r.ch = ch; ch.group.visible = false; scene.add(ch.group); ch.group.userData.farPlayer = p.id; }).catch(() => {}); return r; };
  const part = (id) => { const r = far.get(id); if (!r) return; far.delete(id); if (r.ch) scene.remove(r.ch.group); drop(r.tag); };
  /* the foes: the host thinks for them, the guests follow */
  const foes = () => (api.life && api.life.foes) || null;
  /* a foe the world's rules spawned is known by its thing's id (two players' lists may hold those in another order); the world's own foes by their place in the list */
  const keyOf = (f, i) => (f && f.rule && f.rule.id != null ? ":" + f.rule.id : i), byKey = (list, k) => { if (typeof k === "string") { const id = k.slice(1); return list.find((f) => f.rule && String(f.rule.id) === id) || null; } const f = list[k | 0]; return f && !f.rule ? f : null; };
  const hook = { get guest() { return core.joined && !core.host; }, bodies: () => { const a = []; for (const r of far.values()) if (!r.body.dead) a.push(r.body); return a; }, down: () => false,
    hurt(id, amount, x, z) { core.send(id, "hd", { a: Math.round(amount), x: +(+x || 0).toFixed(1), z: +(+z || 0).toFixed(1) }); },
    hit(i, amount, heavy, fx, fz) { const l0 = foes(); if (i >= 0 && l0) core.toHost("fh", { i: keyOf(l0[i], i), d: Math.round(amount), hv: heavy ? 1 : 0, x: fx == null ? null : +fx.toFixed(1), z: fz == null ? null : +fz.toFixed(1) }); } };
  const rows = (list) => list.map((f, i) => [keyOf(f, i), Math.round(f.x * 10), Math.round(f.z * 10), Math.round((f.yaw || 0) * 100), Math.max(0, Math.round(f.hp)), (f.alive ? 1 : 0) | (f._mv ? 2 : 0) | (f.state === "wind" ? 4 : 0) | (f.state === "strike" ? 8 : 0) | (f.state !== "idle" ? 16 : 0)]);
  const takeRows = (list, r, whole) => { for (const row of r) { if (!Array.isArray(row)) continue; const f = byKey(list, row[0]); if (!f) continue; const fl = row[5] | 0, alive = !!(fl & 1); if (!alive && f.alive) f.netKill(); else if (alive && !f.alive) f.netRevive(row[4]);
      if (whole) { f.x = row[1] / 10; f.z = row[2] / 10; f.yaw = row[3] / 100; if (f.alive) f.hp = Math.max(1, row[4]); f.net = null; } else f.net = { x: row[1] / 10, z: row[2] / 10, yaw: row[3] / 100, hp: row[4], mv: !!(fl & 2), wind: !!(fl & 4), strike: !!(fl & 8), seen: !!(fl & 16) }; } };
  core.on("p", (d, p) => { const s = d.s; if (!Array.isArray(s) || s.length < 6 || !s.slice(0, 5).every(Number.isFinite)) return; const r = meet(p), fl = s[5] | 0; r.st = { mv: Math.max(0, Math.min(1.5, s[4])), fl, hearts: s[8] | 0 }; r.buf.push(now(), { x: s[0], y: s[1], z: s[2], yaw: s[3] }); r.body.dead = !!(fl & 16); if ((s[6] | 0) !== r.aseq) { r.aseq = s[6] | 0; r.act = typeof s[7] === "string" ? s[7].slice(0, 24) : ""; } });
  core.on("f", (d, p) => { const list = foes(); if (list && p.id === core.hostId && !core.host && Array.isArray(d.r)) takeRows(list, d.r.slice(0, 200), false); });
  core.on("fs", (d) => { const list = foes(); if (list && core.host && Array.isArray(d.r)) takeRows(list, d.r.slice(0, 200), true); }); /* the one who hosted before hands over how the fight stands */
  core.on("fk", (d, p) => { const list = foes(), f = list && byKey(list, d.i); if (f && p.id === core.hostId && !core.host) f.netKill(); });
  core.on("fh", (d, p) => { const list = foes(), f = list && byKey(list, d.i); if (!f || !core.host || !f.alive) return; const r = far.get(p.id), amount = Math.max(1, Math.min(1e5, Math.round(+d.d) || 1)); f.hurt(amount, Number.isFinite(d.x) ? d.x : r ? r.body.x : undefined, Number.isFinite(d.z) ? d.z : r ? r.body.z : undefined, !!d.hv); f.lastBy = p.id; });
  core.on("hd", (d, p) => { if (p.id !== core.hostId) return; const h = api.play && api.play.health; if (h && h.hurt) h.hurt((+d.a || 0) >= 14 ? 2 : 1, +d.x || 0, +d.z || 0); });
  core.onPeers((what, p, wasHost) => { if (what === "join") { meet(p); const list = foes(); if (wasHost && !core.host && list) core.send(core.hostId, "fs", { r: rows(list) }); /* a newcomer with a lower id hosts from now on: it is told how the fight stands */ } else if (what === "leave") part(p.id); else if (what === "name") { const r = far.get(p.id); if (r) { r.name = p.name; drop(r.tag); r.tag = null; } } say(); });
  core.onHost((host) => { const list = foes(); if (host && list) for (const f of list) { f.net = null; f._tgt = null; f.att = null; if (f.alive && f.state !== "idle") f.state = "engage"; if (f.warn) f.warn.visible = false; } lastAlive = list ? list.map((f) => f.alive) : []; say(); });
  const mine = () => { const b = ctl.body, h = api.hero, fl = (!b.onGround && !ctl.swimming ? 1 : 0) | (ctl.swimming ? 2 : 0) | (ctl.climbing ? 4 : 0) | (ctl.seated ? 8 : 0) | (ctl.sprinting ? 32 : 0) | (api.play && api.play.down ? 16 : 0), hp = api.play && api.play.health ? api.play.health.hearts : 0;
    return [+b.x.toFixed(2), +b.y.toFixed(2), +b.z.toFixed(2), +((h && h.group ? h.group.rotation.y : ctl.yaw) || 0).toFixed(2), +Math.min(1.5, (ctl.moving || 0) * (ctl.sprinting ? 1.4 : 1)).toFixed(2), fl, aseq, aname, hp]; };
  const off = stage.loop((dt) => { if (disposed) return; dt = Math.min(dt, 0.1);
    /* on or off as the world's rules say (the assistant can turn it on live) */ checkT -= dt; if (checkT <= 0) { checkT = 1; const want = (!!rules() || !!opts.on) && !away; /* a player who left stays out until they join again */ if (want && !core.joined) { core.join(opts.room || pksRoom(bp.place || 1), opts.name); say(); } else if (!want && core.joined) { core.leave(); say(); } }
    if (!core.joined) return;
    /* what this player's own figure does, so the others can show it: the one-shot clips (a blow, a spell, a hurt) are counted as they are asked for */
    { const h = api.hero; if (h && h.act && h.act !== wrapped) { const act0 = h.act.bind(h); wrapped = h.act = (name, ...a) => { const ok = act0(name, ...a); if (ok !== false) { aseq = (aseq + 1) % 100000; aname = String(name); } return ok; }; } }
    /* players are solid to each other: this player's body steps out of every other player's (each does the same on his own screen, so they meet and stop, never pass through) */
    { const b = ctl && ctl.body; if (b && !(api.hero && api.hero.group && api.hero.group.visible === false)) for (const r of far.values()) { const o2 = r.body; if (!o2 || o2.dead || !r.ch || !r.ch.group.visible) continue; if (Math.abs((o2.y || 0) - (b.y || 0)) > 1.6) continue; const dx = b.x - o2.x, dz = b.z - o2.z, d = Math.hypot(dx, dz), R = 0.75; if (d < R) { const nx = d > 1e-3 ? dx / d : 1, nz = d > 1e-3 ? dz / d : 0, k = Math.min(1, dt * 10); b.x += nx * (R - d) * k; b.z += nz * (R - d) * k; /* eased out, so the far player's slight lag never makes the two of them shake */ const vn = (b.vx || 0) * nx + (b.vz || 0) * nz; if (vn < 0) { b.vx -= vn * nx; b.vz -= vn * nz; } } } }
    acc += dt; if (acc >= 1 / PKS.hz) { acc = 0; if (core.peers().length) core.all("p", { s: mine() }); }
    const list = foes(); if (list) { if (list.__net !== hook) { list.__net = hook; lastAlive = list.map((f) => f.alive); }
      if (core.host && core.peers().length) { for (let i = 0; i < list.length; i++) { const f = list[i]; if (lastAlive[i] && !f.alive) core.all("fk", { i: keyOf(f, i) }); lastAlive[i] = f.alive; }
        facc += dt; if (facc >= 1 / PKS.foeHz) { facc = 0; for (const f of list) { f._mv = Math.hypot(f.x - (f._px ?? f.x), f.z - (f._pz ?? f.z)) > 0.03; f._px = f.x; f._pz = f.z; } const r = rows(list); for (let i = 0; i < r.length; i += 60) core.all("f", { r: r.slice(i, i + 60) }); } } }
    /* the others, a moment behind what was last heard of them, moving between */
    const t = now(); for (const r of far.values()) { const s = r.buf.at(t); if (!s || !r.ch) continue; const g = r.ch.group, st = r.st || { mv: 0, fl: 0 }; g.visible = true; g.position.set(s.x, s.y, s.z); g.rotation.y = s.yaw; g.rotation.x = st.fl & 16 ? -Math.PI / 2 : 0; /* one who is down lies down */ r.body.x = s.x; r.body.y = s.y; r.body.z = s.z;
      if (r.act != null) { if (r.act) { r.lastClip = r.act; if (r.ch.act) r.ch.act(r.act, 1); } r.act = null; } r.ch.animate(dt, st.mv, 0, 0, { air: !!(st.fl & 1), swim: !!(st.fl & 2), climb: !!(st.fl & 4), drive: !!(st.fl & 8), speed: st.mv * 8 });
      if (!r.tag) { r.tag = tag(r.name); scene.add(r.tag); } r.tag.position.set(s.x, s.y + (bp.hero.height || 1.8) + 0.45, s.z); } });
  const pub = { core, get on() { return core.joined; }, get host() { return core.host; }, get id() { return core.id; }, peers: () => core.peers(), players: () => [...far.values()].map((r) => ({ id: r.id, name: r.name, x: r.body.x, y: r.body.y, z: r.body.z, state: r.st, down: !!(r.st && r.st.fl & 16), shown: !!(r.ch && r.ch.group.visible), clip: r.lastClip })), figure: (id) => (far.get(id) || {}).ch || null,
    /** The world's shared state: shared(key) reads, shared(key, value) writes for everyone; onChange(fn(key, value, from)). */ shared: (...a) => core.shared(...a), sharedAll: () => core.sharedAll(), onChange: (f) => core.onChange(f),
    /** A message of the game's own, to everyone: send(type, data); onMessage(type, fn(data, peer)). Types of one or two letters are the session's own. */ send: (t, d) => core.all("g:" + t, d), onMessage: (t, f) => core.on("g:" + t, f),
    join: (room, name) => { opts.on = true; away = false; if (room) opts.room = room; if (name) opts.name = name; checkT = 0; return pub; }, leave: () => { opts.on = false; away = true; if (core.joined) core.leave(); say(); },
    dispose() { if (disposed) return; disposed = true; try { off && off(); } catch (e) {} if (core.joined) core.leave(); for (const id of [...far.keys()]) part(id); const list = foes(); if (list && list.__net === hook) list.__net = null; if (el) el.remove(); } };
  return pub; }
