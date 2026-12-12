/* ---------- one mute for everything the game plays ----------
   The world panel's Mute and volume (and M in the game) reach every sound, not only the sound engine: music and sound effects played as audio
   elements, the car's engine, ambient loops and every Web Audio context the game makes. Muted, each audio element is muted and each context is
   held suspended (a gesture that would wake it is ignored while muted); unmuted, they come back. The choice is kept (localStorage
   promis-sound, the same key the sound engine and the Lab use). */
const pkMute = (() => {
  const KEY = "promis-sound"; let st = { vol: 0.8, mute: false };
  try { const s = typeof localStorage !== "undefined" && localStorage.getItem(KEY); if (s) st = { ...st, ...JSON.parse(s) }; } catch (e) {}
  const els = new Set(), ctxs = new Set(), gates = new Set();
  /* silent when muted or when the volume is all the way down */
  const quiet = () => !!st.mute || !(st.vol > 0.005);
  const applyEl = (el) => { try { el.muted = quiet(); } catch (e) {} };
  const applyGate = (g) => { try { g.gain.value = quiet() ? 0 : 1; } catch (e) {} };
  const applyCtx = (c) => { try { if (quiet()) { if (c.state === "running" && c.__pkSuspend) c.__pkSuspend.call(c).catch(() => {}); } else if (c.state === "suspended" && c.__pkResume) c.__pkResume.call(c).catch(() => {}); } catch (e) {} };
  const applyAll = () => { for (const el of els) applyEl(el); for (const c of ctxs) applyCtx(c); for (const g of gates) applyGate(g);
    try { if (typeof document !== "undefined") for (const el of document.querySelectorAll("audio,video")) { els.add(el); applyEl(el); } } catch (e) {} };
  try {
    if (typeof HTMLMediaElement !== "undefined" && !HTMLMediaElement.prototype.__pkMuteHooked) { const P = HTMLMediaElement.prototype, play0 = P.play; P.__pkMuteHooked = true;
      P.play = function (...a) { els.add(this); applyEl(this); return play0.apply(this, a); }; }
    /* media that starts by itself (autoplay) never calls play(): catch its play event */
    if (typeof document !== "undefined") document.addEventListener("play", (e) => { const el = e && e.target; if (el && typeof el.muted === "boolean") { els.add(el); applyEl(el); } }, true);
    /* every sound that reaches the speakers passes one gate per context, so nothing gets out while muted, even a context made before this
       ran or woken by its own resume */
    if (typeof AudioNode !== "undefined" && !AudioNode.prototype.__pkMuteHooked) { const N = AudioNode.prototype, connect0 = N.connect; N.__pkMuteHooked = true;
      const gateOf = (c) => { if (c.__pkGate) return c.__pkGate; const g = c.createGain(); connect0.call(g, c.destination); c.__pkGate = g; gates.add(g); applyGate(g); return g; };
      N.connect = function (dst, ...a) { try { if (dst && typeof AudioDestinationNode !== "undefined" && dst instanceof AudioDestinationNode && this.context && this !== this.context.__pkGate && !(typeof OfflineAudioContext !== "undefined" && this.context instanceof OfflineAudioContext)) { connect0.call(this, gateOf(this.context), ...a); return dst; } } catch (e) {} return connect0.call(this, dst, ...a); }; }
    for (const name of ["AudioContext", "webkitAudioContext"]) { const AC = typeof globalThis[name] === "function" ? globalThis[name] : null; if (!AC || AC.__pkMuteHooked) continue;
      const R = AC.prototype.resume, S = AC.prototype.suspend;
      class Hooked extends AC { constructor(...a) { super(...a); this.__pkResume = R; this.__pkSuspend = S; ctxs.add(this); if (quiet()) applyCtx(this); } resume() { if (quiet()) return Promise.resolve(); return R.call(this); } }
      Hooked.__pkMuteHooked = true; try { globalThis[name] = Hooked; } catch (e) {} }
  } catch (e) {}
  const set = (o) => { if (typeof o.vol === "number") st.vol = Math.max(0, Math.min(1, o.vol)); if (typeof o.mute === "boolean") st.mute = o.mute; try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) {} applyAll(); };
  if (typeof addEventListener === "function") {
    addEventListener("message", (e) => { const d = e && e.data; if (d && d.type === "promis-sound") set(d); });
    /* M mutes and unmutes, anywhere in the game (not while typing in a field) */
    addEventListener("keydown", (e) => { if (!e || e.code !== "KeyM" || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return; const t = e.target, tag = t && t.tagName; if (tag === "INPUT" || tag === "TEXTAREA" || (t && t.isContentEditable)) return;
      const m = !st.mute; set({ mute: m }); try { postMessage({ type: "promis-sound", vol: st.vol, mute: m }, "*"); } catch (er) {} try { if (parent && parent !== globalThis) parent.postMessage({ type: "promis-sound-changed", vol: st.vol, mute: m }, "*"); } catch (er) {} }, true);
  }
  return { get muted() { return st.mute; }, get volume() { return st.vol; }, set, tracked: () => ({ elements: els.size, contexts: ctxs.size, gates: gates.size }), gateOpen: () => [...gates].map((g) => g.gain.value) };
})();
try { (globalThis.__pkTest ||= {}).mute = pkMute; } catch (e) {}
