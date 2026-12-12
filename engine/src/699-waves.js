  /* ----- waves -----
     The survivor loop (horde, roguelite, arena defence): foes come in waves that grow, from all sides, and hunt the player. A wave is
     over when every foe in it is down; then the player picks one of three upgrades and the next wave comes after a short breather.
     Every fifth wave can bring a boss. Reaching the last wave wins; the best wave reached is kept.
     waves: { monsters: [ids], boss, first (foes in wave 1), grow (more per wave), rest (seconds between), count (waves to win, 0 is endless),
              picks (true: an upgrade after each wave), radius (how far out they appear) } */
  const waves = (() => {
    const W = c.waves; if (!W || !W.monsters || !W.monsters.length) return { tick() {}, state: null };
    const ids = W.monsters.filter((id) => c.monsters[id]); if (!ids.length) return { tick() {}, state: null };
    const KEY = "pg-waves:" + (c.title || "") + ":" + (c.seed || 0); let best = 0; try { best = +localStorage.getItem(KEY) || 0; } catch (e) {}
    const st = { wave: 0, alive: [], queue: [], rest: Math.max(2, W.rest != null ? W.rest : 5), state: "rest", picking: false, won: false, best };
    const bar = topLine("pg-wave");
    if (!document.getElementById("pg-wv-css")) { const s = h("style"); s.id = "pg-wv-css"; s.textContent = `.pg-wave{position:absolute;left:50%;top:14px;transform:translateX(-50%);padding:6px 16px;border-radius:999px;background:#000b;color:#fff;font:700 14px/1.2 var(--pg-font,system-ui);letter-spacing:.02em;pointer-events:none;white-space:nowrap}.pg-wave b{color:var(--pg-accent,#ffd24a)}.pg-pick{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:10px 0}.pg-pick button{padding:14px 10px;text-align:left;line-height:1.3}.pg-pick button b{display:block;font-size:15px;margin-bottom:4px}`; document.head.appendChild(s); }
    /* the upgrades a run is built from: each makes the next wave a little easier to face */
    const UP = [
      { id: "dmg", name: "Sharper", text: "+15% damage", use: () => { bonus.damage += Math.max(1, wOf().damage * 0.15); } },
      { id: "hp", name: "Tougher", text: "+20 max health, healed", use: () => { bonus.hp = (bonus.hp || 0) + 20; P.hp = maxHp(); } },
      { id: "spd", name: "Swifter", text: "+8% move speed", use: () => { c.player.speed *= 1.08; } },
      { id: "rate", name: "Faster hands", text: "+12% attack speed", use: () => { for (const w of Object.values(c.weapons)) w.speed = (w.speed || 1) * 1.12; } },
      { id: "armor", name: "Hide", text: "+3 defense", use: () => { bonus.defense = (bonus.defense || 0) + 3; } },
      { id: "mana", name: "Deep well", text: "+15 max mana, refilled", use: () => { bonus.mp = (bonus.mp || 0) + 15; P.mp = maxMp(); } },
      { id: "mend", name: "Second wind", text: "Heal to full", use: () => { P.hp = maxHp(); P.mp = maxMp(); } },
      { id: "cool", name: "Focus", text: "Skills cost 15% less", use: () => { for (const k of Object.values(c.skills)) k.cost = Math.max(0, Math.round((k.cost || 0) * 0.85)); } } ];
    const show = () => { const left = st.alive.filter((m) => m.alive).length + st.queue.length; bar.hidden = !started || st.won; bar.innerHTML = st.state === "fight" ? `Wave <b>${st.wave}</b>${W.count ? " of " + W.count : ""} · ${left} left` : st.wave ? `Wave <b>${st.wave}</b> cleared · next in ${Math.ceil(st.rest)}` : `First wave in ${Math.ceil(st.rest)}`; };
    const spot = () => { const r0 = W.radius || 22; for (let t = 0; t < 40; t++) { const a = rand() * TAU, r = r0 * (0.8 + rand() * 0.5), x = clamp(P.x + Math.cos(a) * r, 4, N - 4), z = clamp(P.z + Math.sin(a) * r, 4, N - 4), y = world.ground(x, z, 200); if (y > world.seaY + 0.2 && world.walkable(x, z, y)) return [x, z]; } return null; };
    const start = () => { st.wave++; st.state = "fight"; st.alive = []; const n = Math.round((W.first || 6) + (st.wave - 1) * (W.grow || 3)); for (let i = 0; i < n; i++) st.queue.push(ids[(i + st.wave) % ids.length]); if (W.boss && c.monsters[W.boss] && st.wave % 5 === 0) st.queue.push(W.boss); say(`Wave ${st.wave}!`, true); sfx("quest"); shake = Math.max(shake, 0.2); emit("wave", st.wave); };
    const pickHtml = () => { const pool = UP.slice().sort(() => rand() - 0.5).slice(0, 3); st.offer = pool; return `<h2>Wave ${st.wave} cleared</h2><p>Choose one.</p><div class="pg-pick">${pool.map((u, i) => `<button data-wv-pick="${i}"><b>${esc(u.name)}</b>${esc(u.text)}</button>`).join("")}</div>`; };
    panel.addEventListener("click", (e) => { if (panelKind !== "waves") return; const b = e.target.closest("[data-wv-pick]"); if (!b || !st.offer) return; const u = st.offer[+b.dataset.wvPick]; if (u) { u.use(); say(u.name + ": " + u.text); sfx("level"); ring(P.x, P.y, P.z, 3, c.theme.accent, 0.6); } st.offer = null; st.picking = false; closePanel(); dirty = true; });
    return { state: st,
      tick(dt) { if (!started || st.won) { bar.hidden = true; return; }
        if (P.dead) { if (st.wave > st.best) { st.best = st.wave; try { localStorage.setItem(KEY, String(st.best)); } catch (e) {} } return; }
        if (st.picking && panelKind !== "waves") { st.picking = false; st.offer = null; } /* closed without choosing: the run goes on without that upgrade */
        if (st.state === "rest") { if (!st.picking) st.rest -= dt; if (st.rest <= 0) start(); }
        else { /* foes come in over a couple of seconds, not all at once on top of the player */
          if (st.queue.length && rand() < dt * 6) { const s = spot(); if (s) { const id = st.queue.shift(), m = addMonster(c.monsters[id], s[0], s[1]); m.hunt = true; m.once = true; m.hot = true; m.state = "chase"; st.alive.push(m); burst(s[0], world.ground(s[0], s[1], 200) + 0.6, s[1], "#ff6a3a", 10, 3); } }
          if (!st.queue.length && st.alive.every((m) => !m.alive)) { emit("waveclear", st.wave); if (st.wave > st.best) { st.best = st.wave; try { localStorage.setItem(KEY, String(st.best)); } catch (e) {} }
            if (W.count && st.wave >= W.count) { st.won = true; sfx("level"); showOver(W.title || "You held out", W.text || `All ${W.count} waves beaten.`, "Keep going", () => {}); return; }
            st.state = "rest"; st.rest = Math.max(2, W.rest != null ? W.rest : 5); gainXp(10 + st.wave * 4); if (W.picks !== false) { st.picking = true; openPanel("waves", pickHtml()); } } }
        show(); } };
  })();
