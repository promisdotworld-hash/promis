
  /* ----- audio: recorded sounds, music and the sound of the place -----
     Sounds come from the Promis sound library (CC0, see library/sound/CREDITS.txt): footsteps by surface, blades, blows,
     guns, spells by element, creatures by kind, coins, doors and chests. Each plays a variant at a slightly different pitch,
     panned and quieter with distance. Music follows the moment: exploring, a fight, a town, the dark. Ambience follows the
     place and the hour. Until a sound has loaded, or if the library cannot be reached, the old synthesised sound plays. */
  const audio = (() => {
    const BASE = typeof raw.sounds === "string" && /^https:\/\/[^\s"'<>]+\/$/.test(raw.sounds) ? raw.sounds : c.libraryBase + "sound/", off = raw.sounds === false;
    const bank = {}, want = new Set(), last = {}; let bus = null, sfxBus = null, ready = false, music = null, amb = null, fightT = 0, lastFoe = 0; const tracks = {};
    const MUSIC = Object.assign({ explore: c.world.time === "night" || c.world.time === "dusk" ? "dark" : c.style === "shooter" ? "action" : "overworld", fight: c.style === "shooter" ? "battle" : "battle", town: "town", inside: "town", night: "dark", dungeon: "dungeon" }, raw.music && typeof raw.music === "object" ? raw.music : {});
    const load = (name, n) => { for (let i = 0; i < n; i++) fetch(`${BASE}${name}_${i}.mp3`).then((r) => (r.ok ? r.arrayBuffer() : null)).then((b) => b && new Promise((ok, no) => ac.decodeAudioData(b, ok, no))).then((buf) => { if (buf) (bank[name] = bank[name] || []).push(buf); }).catch(() => {}); };
    const start = () => { if (off || !ac || bus) return; bus = ac.createGain(); bus.connect(ac.destination); sfxBus = ac.createGain(); sfxBus.gain.value = 0.8; sfxBus.connect(bus);
      fetch(BASE + "bank.json").then((r) => r.json()).then((B) => { ready = true; for (const [k, n] of Object.entries(B)) if (n > 0) load(k, n); else tracks[k] = true; }).catch(() => {}); };
    /** Where a sound comes from: quieter with distance, to the left or right of the camera. */
    const place = (at) => { if (!at) return [1, 0]; const dx = at.x - camera.position.x, dy = (at.y || 0) - camera.position.y, dz = at.z - camera.position.z, d = Math.hypot(dx, dy, dz); if (d > 70) return null; const e = camera.matrixWorld.elements, l = Math.max(0.001, d); return [1 / (1 + Math.pow(d / 9, 1.5)), clamp((dx * e[0] + dy * e[1] + dz * e[2]) / l, -1, 1) * Math.min(1, d / 3) * 0.8]; };
    /** Plays one variant of a sound. Says false when it has not loaded, so the caller can fall back. */
    const play = (name, o = {}) => { if (!sound || !bus || ac.state === "closed") return false; const list = bank[name]; if (!list || !list.length) return false; const p = place(o.at); if (!p) return true; const now = ac.currentTime;
      if (o.gap && last[name] && now - last[name] < o.gap) return true; last[name] = now;
      try { const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = list[(Math.random() * list.length) | 0]; s.playbackRate.value = (o.rate || 1) * (1 + (Math.random() - 0.5) * (o.jitter ?? 0.1)); g.gain.value = (o.vol ?? 1) * p[0];
        let out = g; if (p[1] && ac.createStereoPanner) { const pn = ac.createStereoPanner(); pn.pan.value = p[1]; g.connect(pn); out = pn; } out.connect(sfxBus); s.connect(g); s.start(now + (o.delay || 0)); } catch (e) {} return true; };
    /** A looping track on an audio element, faded in and out: music and ambience stream rather than sitting decoded in memory. */
    const loop = (name, vol) => { const el = new Audio(); el.crossOrigin = "anonymous"; el.src = BASE + name + ".mp3"; el.loop = true; el.preload = "auto"; let g = null; try { const src = ac.createMediaElementSource(el); g = ac.createGain(); g.gain.value = 0; src.connect(g).connect(bus); } catch (e) { el.volume = 0; } const t = { name, el, g, v: 0, want: vol, on: true }; el.play().catch(() => {}); return t; };
    const fade = (t, dt, rate) => { if (!t) return; t.v += clamp((t.on ? t.want : 0) - t.v, -dt * rate, dt * rate); if (t.g) t.g.gain.value = t.v * (sound ? 1 : 0); else t.el.volume = clamp(t.v * (sound ? 1 : 0), 0, 1); };
    const old = [];
    const swap = (cur, name, vol) => { if (cur && cur.name === name) { cur.want = vol; return cur; } if (cur) { cur.on = false; old.push(cur); } return name && tracks[name] ? loop(name, vol) : null; };
    /** Every frame: which music and which ambience fit the moment. */
    const update = (dt) => { if (!bus) return; if (!ready) return;
      const near = M.some((m) => m.alive && m.hot && Math.abs(m.x - P.x) < 34 && Math.abs(m.z - P.z) < 34); if (near) { fightT = 5; lastFoe = 0; } else fightT = Math.max(0, fightT - dt);
      const inR = ROOMS.find((R) => P.y > R.y0 - 1 && P.y < R.y0 + 12 && Math.abs(P.x - R.cx) < R.w / 2 + 1 && Math.abs(P.z - R.cz) < R.d / 2 + 3), inside = !!inR, deep = !!(inR && inR.dung), lm = world.landmarks.find((l) => Math.hypot(l.x - P.x, l.z - P.z) < l.r), town = lm && /village|market|castle|camp/.test(lm.type || ""), dark = c.world.time === "night";
      const tune = deep ? MUSIC.dungeon : MUSIC[fightT > 0 ? "fight" : inside ? "inside" : town ? "town" : dark ? "night" : "explore"]; music = swap(music, tune === "none" ? "" : tune, deep ? 0.36 : fightT > 0 ? 0.42 : inside ? 0.18 : 0.3); /* a dungeon has its own music, fight or not */
      const ab = deep ? "amb_cave" : inside ? "" : dark ? "amb_night" : c.world.time === "dusk" ? "amb_night" : "amb_day"; amb = swap(amb, ab, 0.35);
      fade(music, dt, 0.35); fade(amb, dt, 0.5); for (let i = old.length - 1; i >= 0; i--) { fade(old[i], dt, 0.35); if (old[i].v <= 0.001) { old[i].el.pause(); old[i].el.src = ""; old.splice(i, 1); } }
      bus.gain.value = sound ? 1 : 0; };
    /* the sound a creature makes, by its kind */
    const voiceOf = (def) => { const s = def.shape || ""; return /slime|blob|ooze/.test(s) ? "slime" : /spider|beetle|crawler|insect/.test(s) ? "bite" : /bat|wisp|fly|ghost|moth/.test(s) ? "shade" : /dragon|quadruped|wolf|bear/.test(s) || def.boss ? "roar" : /brute|golem|giant|ogre/.test(s) || (def.scale || 1) > 1.6 ? "ogre" : "beast"; };
    /* the element a spell sounds like, from its effect or its colour */
    const elementOf = (effect, color) => { if (effect === "burn") return "fire"; if (effect === "freeze") return "ice"; if (effect === "stun") return "zap"; if (effect === "poison") return "water"; const k = color && color.isColor ? color : col(color, "#88aaff"), hsl = {}; k.getHSL(hsl); const h = hsl.h * 360; return hsl.s < 0.2 ? "wind" : h < 45 || h > 330 ? "fire" : h < 75 ? "earth" : h < 165 ? "earth" : h < 205 ? "ice" : h < 255 ? "water" : "zap"; };
    return { start, play, update, voiceOf, elementOf, get on() { return !!bus && ready; }, get loaded() { return Object.keys(bank).length; }, get music() { return music ? music.name : ""; }, get ambience() { return amb ? amb.name : ""; } };
  })();
