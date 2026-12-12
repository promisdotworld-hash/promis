/* ---------- the authority, from inside a world ----------
   What a player wins is kept by the server, not by the page: pkAuthority() is the world's one way to it. In the Lab and in a published
   page the world runs in a frame with no cookies of its own, so it asks its page (promis-play-call) and the page calls /api/play and
   answers (promis-play-reply); a world that is its own page calls /api/play on its own address. The calls are the authority's own
   (GET state, POST start, POST finish, POST craft, GET save, POST save). Where no authority answers (offline, a page without the relay, a deployment
   without the play secret) the world still pays, on this device only, and says so: online is false and what is won is kept in
   localStorage when that is open. Nothing here decides an amount when the authority is there: the server does. */
function pkAuthority(o = {}) {
  const calls = new Map(), subs = []; let seq = 0, online = null, state = null, ticket = null, local = 0, disposed = false; const key = "promis:coins:" + String(o.world || "world");
  const none = () => ({ ok: false, status: 0, data: null, failure: { error: "No answer", code: "no-answer" } });
  const framed = () => { if (o.post) return true; try { return typeof window !== "undefined" && !!window.parent && window.parent !== window; } catch (e) { return true; } };
  const viaFrame = (call, req) => new Promise((res) => { const id = "pa" + (++seq) + "-" + Math.random().toString(36).slice(2, 8), t = setTimeout(() => { calls.delete(id); res(none()); }, o.timeout || 5000); calls.set(id, (m) => { clearTimeout(t); res(m); }); try { (o.post || ((m) => window.parent.postMessage(m, "*")))({ type: "promis-play-call", id, call, req: req || null }); } catch (e) { clearTimeout(t); calls.delete(id); res(none()); } });
  const viaFetch = async (call, req) => { const [m, a] = call.split(" "); try { const r = await (o.fetch || fetch)("/api/play/" + a, m === "GET" ? { credentials: "same-origin" } : { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify(req || {}) }), j = await r.json().catch(() => null); return { ok: !!r.ok, status: r.status, data: r.ok ? j : null, failure: r.ok ? null : j }; } catch (e) { return none(); } };
  const onMsg = (e) => { const d = e && e.data; if (!d || d.type !== "promis-play-reply") return; const f = calls.get(d.id); if (f) { calls.delete(d.id); f(d); } };
  try { window.addEventListener("message", onMsg); } catch (e) {}
  const ask = (call, req) => (disposed ? Promise.resolve(none()) : framed() ? viaFrame(call, req) : viaFetch(call, req));
  const tell = () => { for (const f of subs) try { f(api); } catch (e) {} };
  try { local = Math.max(0, Math.floor(+localStorage.getItem(key) || 0)); } catch (e) { local = 0; }
  const api = {
    /** null until asked, then whether the authority answers */ get online() { return online; }, get state() { return state; }, get ticket() { return ticket; },
    /** the coins to show: the server's when it answers, this device's otherwise */ get coins() { return online && state && state.currencies ? Math.floor(+state.currencies.coins || +state.currencies[Object.keys(state.currencies)[0]] || 0) : local; },
    /** deliver a reply by hand (a host that carries messages itself) */ hear: (d) => onMsg({ data: d }),
    async load() { const r = await ask("GET state"); online = !!(r && r.ok && r.data); if (online) state = r.data; tell(); return online; },
    /** a game begins: the server signs a ticket for it (what it can pay at most, and since when) */
    async begin() { if (online === null) await api.load(); if (!online) return false; const r = await ask("POST start", { seed: "g-" + Date.now().toString(36) }); ticket = r && r.ok && r.data ? r.data.ticket : null; return !!ticket; },
    /** the game was won: the server pays (once per ticket, never faster than a game can be won); where there is none, this device keeps a small sum */
    async won(report) { const foes = Math.max(0, Math.min(12, Math.round((report && +report.foes) || 0)));
      if (online && ticket) { const t = ticket; ticket = null; const r = await ask("POST finish", { ticket: t, report: { rooms: 1, foes, boss: true } }); if (r && r.ok && r.data) { state = r.data.state || state; tell(); return { ok: true, online: true, pay: (r.data.payout && r.data.payout.pay) || 0, points: (r.data.payout && r.data.payout.points) || 0, repeat: !!r.data.repeat }; } return { ok: false, online: true, pay: 0, code: (r && r.failure && r.failure.code) || "no-answer" }; }
      const pay = 15; local += pay; try { localStorage.setItem(key, String(local)); } catch (e) {} tell(); return { ok: true, online: false, pay, points: 0, repeat: false }; },
    async craft(recipe) { if (!online) return { ok: false, online: false, code: "offline" }; const k = Array.from({ length: 16 }, () => "abcdefghijklmnopqrstuvwxyz0123456789"[Math.floor(Math.random() * 36)]).join(""), r = await ask("POST craft", { recipe: String(recipe), key: k }); if (r && r.ok && r.data) { state = r.data.state || state; tell(); return { ok: true, online: true, made: r.data.made }; } return { ok: false, online: true, code: (r && r.failure && r.failure.code) || "no-answer" }; },
    /** the player's game in this world, kept by the server so another device takes it up: false where no authority answers (the device keeps its own) */
    async save(sig, data) { if (!online) return false; let body; try { body = JSON.stringify(data || {}); } catch (e) { return false; } if (body.length > 5000) return false; const r = await ask("POST save", { sig: String(sig).slice(0, 80), data: JSON.parse(body) }); return !!(r && r.ok); },
    /** the game the server keeps for this player in this world: { sig, data, at } or null */
    async saved() { if (online === null) await api.load(); if (!online) return null; const r = await ask("GET save"); const v = r && r.ok && r.data ? r.data.save : null; return v && typeof v === "object" && v.data && typeof v.data === "object" ? v : null; },
    onChange(f) { subs.push(f); return () => { const i = subs.indexOf(f); if (i >= 0) subs.splice(i, 1); }; },
    dispose() { disposed = true; try { window.removeEventListener("message", onMsg); } catch (e) {} calls.clear(); subs.length = 0; } };
  return api;
}
