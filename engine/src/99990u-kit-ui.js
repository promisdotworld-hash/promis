/* ---------- the kit's key strip and the one-panel rule (front UX) ----------
   A world that plays as a kit (bp.kit) shows what its keys do in a short strip at the bottom left when it starts. The strip fades after
   8 s of play and comes back on "?" (and on H when the kit does not use H itself). On touch screens the kit's main actions (keys marked tap)
   are buttons that send the key. Kits that draw their own goal (a race, a horde, towers, a royale, a lane battle, a duel, a course, a raid,
   a haunted house) own the goal panel: the world's own quest box and the rules card stand down while they run. */
const PK_KIT_OWN_GOAL = { kart: 1, "anime-arena": 1, obby: 1, horde: 1, towers: 1, royale: 1, moba: 1, horror: 1, dungeon: 1, stealth: 1, soccer: 1, builder: 1, flight: 1, survival: 1, puzzle: 1, rhythm: 1, footrace: 1, fishing: 1 };
/** True while a kit draws its own goal panel: the world's quest box and the rules card hide. */
function pkKitOwnsGoal() { return !!(globalThis.__pkKitHud || globalThis.__pkPlayHud); } /* MAIN: a game's own code that runs owns the screen too */
try { globalThis.pkKitOwnsGoal = pkKitOwnsGoal; } catch (e) {}
/** closer 8: the codes a kit claims from its key list ("E", "B N", "1 to 5", "Q W E R", a code). While a kit claims a key, the world's own action on it stands down. */
function pkKitClaimCodes(keys) { const out = new Set(), one = (t) => { if (/^[A-Z]$/.test(t)) out.add("Key" + t); else if (/^[0-9]$/.test(t)) out.add("Digit" + t); else if (t === "Tab") out.add("Tab"); };
  for (const k of keys || []) { if (!k) continue; if (k.code) out.add(k.code); const txt = String(k.key || ""); if (/(Ctrl|Click|Shift|Space|W A S D|W S|A D)/.test(txt) && !/^[A-Z0-9 ]+$/.test(txt)) continue;
    const r = txt.match(/^([0-9]) to ([0-9])$/); if (r) { const a = +r[1], b = +r[2] === 0 ? 10 : +r[2]; for (let i = a; i <= b; i++) out.add("Digit" + (i % 10)); continue; }
    if (/^[A-Z0-9](\s[A-Z0-9])*$/.test(txt)) for (const t of txt.split(/\s+/)) one(t); }
  return out; }
/** True while the running kit claims this KeyboardEvent.code. */
function pkKitClaims(code) { const c = globalThis.__pkKitClaims; return !!(c && code && c.has(code)); }
function pkKitUi(o = {}) {
  const bp = o.bp || {}, keys = Array.isArray(bp.kitKeys) ? bp.kitKeys.filter((k) => k && k.key && k.does).slice(0, 10) : [];
  globalThis.__pkPlayHud = false; /* MAIN: set again by pkRunPlay once this world's own code runs */
  try { if (typeof pkPlayOwnsScreen === "function") pkPlayOwnsScreen(false); } catch (e) {}
  globalThis.__pkKitHud = bp.kit && PK_KIT_OWN_GOAL[bp.kit] ? bp.kit : null; /* each world sets it anew: a rebuilt or other world never inherits it */
  globalThis.__pkKitHealth = bp.kit === "anime-arena" || bp.kit === "kart"; /* LF7: a race has no hearts: the karts never take damage, so no health panel */ /* LF2: a kit that draws its own health bars; set anew for each world like the goal */
  globalThis.__pkKitKeys = !!(bp.kit && keys.length);
  globalThis.__pkKitClaims = bp.kit ? pkKitClaimCodes(keys) : null;
  if (!bp.kit) return null;
  const doc = typeof document !== "undefined" && document.body ? document : null, touch = !!(o.touch || (o.input && o.input.touch));
  const FADE_AFTER = 8, FADE_FOR = 0.6, usesH = keys.some((k) => /(^|\s)H(\s|$)/.test(k.key) || k.code === "KeyH");
  let shown = 0, t = 0, opacity = keys.length ? 1 : 0, el = null, btn = null, taps = null, gone = false;
  const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
  if (doc && keys.length) {
    el = doc.createElement("div"); el.className = "pk-kit-keys"; /* 12 Dec 2026, the owner: no how-to-play text on a phone, the buttons say it */
    /* bottom left, under the hearts and away from every goal panel (those stand top right, top centre, or the farm and western line at bottom 96 px) */
    el.style.cssText = "position:fixed;left:16px;bottom:calc(env(safe-area-inset-bottom,0px) + 18px);z-index:9;max-width:min(30vw,360px);max-height:64px;overflow:hidden;display:flex;flex-wrap:wrap;gap:4px 10px;padding:7px 11px;border-radius:12px;background:rgba(10,12,18,.58);backdrop-filter:blur(6px);color:#fff;font:600 11px/1.35 system-ui,-apple-system,sans-serif;text-shadow:0 1px 2px #0008;pointer-events:none;transition:opacity .6s";
    el.innerHTML = keys.map((k) => `<span><b style="display:inline-block;min-width:14px;padding:0 5px;margin-right:4px;border-radius:5px;background:#ffffff26;font-weight:700">${esc(k.key)}</b>${esc(k.does)}</span>`).join("");
    doc.body.appendChild(el); if (touch) el.style.setProperty("display", "none", "important"); /* inline display:flex beat the hidden attribute */
    btn = doc.createElement("button"); btn.type = "button"; btn.className = "pk-kit-help"; btn.textContent = "?"; btn.title = usesH ? "Keys (?)" : "Keys (? or H)";
    btn.style.cssText = "position:fixed;left:16px;bottom:calc(env(safe-area-inset-bottom,0px) + 18px);z-index:9;width:26px;height:26px;border-radius:50%;border:1px solid #fff4;background:rgba(10,12,18,.58);color:#fff;font:700 13px system-ui,sans-serif;cursor:pointer;opacity:0;pointer-events:none;transition:opacity .4s";
    btn.addEventListener("click", (e) => { e.preventDefault(); show(); }); doc.body.appendChild(btn); if (touch) btn.style.setProperty("display", "none", "important"); /* no "?" on a phone either */
    const main = keys.filter((k) => k.tap && k.code).slice(0, 5);
    if (touch && main.length) {
      taps = doc.createElement("div"); taps.className = "pk-kit-taps";
      taps.style.cssText = "position:fixed;right:16px;bottom:calc(env(safe-area-inset-bottom,0px) + 116px);z-index:9;display:grid;grid-template-columns:repeat(" + (main.every((k) => k.label && String(k.label).length <= 2) ? main.length : Math.min(2, main.length)) + ",62px);gap:8px"; /* 12 Dec 2026: right side above Jump, by the thumb, never over the stick */
      for (const k of main) { const b = doc.createElement("button"); b.type = "button"; if (k.label) b.textContent = String(k.label).slice(0, 10); else { const w = k.does.split(/[,(]/)[0].trim().replace(/^(?:build|make|place|use|take|pick)\s+(?:a|an|the|your)\s+/i, "").split(/\s+/); const t = (w.length > 1 && w[0].length <= 4 ? w.slice(0, 2).join(" ") : w[0]); b.textContent = t.charAt(0).toUpperCase() + t.slice(1, 12); } b.dataset.code = k.code;
        b.style.cssText = "width:62px;height:62px;padding:0 4px;border-radius:50%;border:1px solid #fff5;background:rgba(0,0,0,.38);color:#fff;font:700 11px/1.1 system-ui,sans-serif;touch-action:none;text-align:center";
        const send = (type) => { try { dispatchEvent(new KeyboardEvent(type, { code: k.code, key: k.code.replace(/^Key|^Digit/, ""), bubbles: true })); } catch (e) {} };
        b.addEventListener("pointerdown", (e) => { e.preventDefault(); send("keydown"); }); b.addEventListener("pointerup", (e) => { e.preventDefault(); send("keyup"); }); b.addEventListener("pointerleave", () => send("keyup"));
        taps.appendChild(b); }
      doc.body.appendChild(taps);
    }
  }
  const paint = () => { if (el) el.style.opacity = String(opacity); if (btn) { const off = opacity < 0.05; btn.style.opacity = off ? "1" : "0"; btn.style.pointerEvents = off ? "auto" : "none"; } };
  function show() { shown = t; opacity = keys.length ? 1 : 0; paint(); }
  const onKey = (e) => { if (!e || e.repeat) return; const tg = e.target; if (tg && (tg.tagName === "INPUT" || tg.tagName === "TEXTAREA")) return; if (e.code === "Slash" || e.key === "?" || (!usesH && e.code === "KeyH")) show(); };
  if (typeof addEventListener === "function") addEventListener("keydown", onKey);
  paint();
  return {
    keys, el, button: btn, taps,
    /** game time moves the fade; the strip stays 8 s, then fades out in 0.6 s */
    tick(dt) { if (gone) return; t += Math.max(0, +dt || 0); const age = t - shown, k = age <= FADE_AFTER ? 1 : Math.max(0, 1 - (age - FADE_AFTER) / FADE_FOR); if (Math.abs(k - opacity) > 0.001) { opacity = keys.length ? k : 0; paint(); } },
    show, visible: () => opacity > 0.05, opacity: () => opacity, usesH,
    dispose() { gone = true; try { removeEventListener("keydown", onKey); } catch (e) {} for (const x of [el, btn, taps]) if (x && x.parentNode) x.parentNode.removeChild(x); if (globalThis.__pkKitHud === bp.kit) globalThis.__pkKitHud = null; globalThis.__pkKitKeys = false; globalThis.__pkKitClaims = null; },
  };
}
