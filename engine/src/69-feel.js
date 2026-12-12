
  /* ----- how guns and movement feel -----
     Recoil that kicks the view along a pattern and settles back, spread that blooms with movement and sustained fire and
     tightens when aiming down sights, a weapon in the hand that sways, bobs, kicks, reloads and lowers when sprinting,
     a muzzle flash that lights the room, shells that eject and bounce, hit markers, a kill feed and layered gun sounds.
     In first person the player can also crouch (C) and slide (C while sprinting). */
  const feel = (() => {
    const anyGun = Object.values(c.weapons).some((w) => w.cls === "gun");
    const RECOIL = { pistol: [0.028, 0.008, 1], smg: [0.011, 0.009, 0.5], rifle: [0.017, 0.008, 0.7], shotgun: [0.07, 0.015, 1.4], sniper: [0.1, 0.012, 1.6] };
    const SOUND = { pistol: [5200, 0.11, 150, 0.3, 0], smg: [4200, 0.08, 120, 0.24, 0.1], rifle: [3800, 0.14, 95, 0.3, 0.25], shotgun: [2600, 0.22, 70, 0.42, 0.45], sniper: [6500, 0.2, 60, 0.42, 0.8] };
    const rec = { p: 0, y: 0, tp: 0, ty: 0, n: 0, since: 9 }, vs = { sx: 0, sy: 0, kick: 0, t: 0, ly: fp.yaw, lp: fp.pitch, land: 0, air: false, ads: 0, sprint: 0, roll: 0, bob: 0 };
    let heat = 0, slide = null, crouch = 0, cWas = false, fovAdd = 0, flashT = 0;

    // ---------- interface: crosshair, hit marker, kill feed, scope ----------
    if (!document.getElementById("pg-feel-css")) { const s = h("style"); s.id = "pg-feel-css"; s.textContent = `.pg-cross.fx{background:none;opacity:1;mix-blend-mode:normal;width:0;height:0;margin:0}.pg-cross.fx i{position:absolute;background:#fff;box-shadow:0 0 2px #000c;border-radius:1px}.pg-cross.fx i:nth-child(1),.pg-cross.fx i:nth-child(2){width:2px;height:7px;left:-1px}.pg-cross.fx i:nth-child(3),.pg-cross.fx i:nth-child(4){height:2px;width:7px;top:-1px}.pg-cross.fx i:nth-child(1){bottom:var(--g)}.pg-cross.fx i:nth-child(2){top:var(--g)}.pg-cross.fx i:nth-child(3){right:var(--g)}.pg-cross.fx i:nth-child(4){left:var(--g)}.pg-cross.fx b{position:absolute;width:2px;height:2px;left:-1px;top:-1px;background:#fff;border-radius:50%}.pg-cross.fx.ads i{display:none}.pg-cross.fx.ads b{width:5px;height:5px;left:-2.5px;top:-2.5px;background:#ff3b30;box-shadow:0 0 6px #ff3b30}
.pg-hm{position:absolute;left:50%;top:50%;width:0;height:0;opacity:0;pointer-events:none;transition:opacity .18s}.pg-hm i{position:absolute;width:2px;height:9px;background:#fff;box-shadow:0 0 3px #000;left:-1px;top:-4.5px}.pg-hm i:nth-child(1){transform:rotate(45deg) translateY(-10px)}.pg-hm i:nth-child(2){transform:rotate(135deg) translateY(-10px)}.pg-hm i:nth-child(3){transform:rotate(225deg) translateY(-10px)}.pg-hm i:nth-child(4){transform:rotate(315deg) translateY(-10px)}.pg-hm.on{opacity:1;transition:none}.pg-hm.head i{background:#ffd23d;height:12px}.pg-hm.kill i{background:#ff3b3b;height:13px}
.pg-feed{position:absolute;right:18px;top:214px;display:flex;flex-direction:column;align-items:flex-end;gap:4px;pointer-events:none;font:600 12px/1.2 var(--pg-font,system-ui)}.pg-feed div{padding:5px 9px;border-radius:7px;background:var(--pg-panel,#000a);color:var(--pg-text,#fff);animation:pg-feed 4s forwards}.pg-feed b{color:var(--pg-accent,#fff)}.pg-feed small{opacity:.65;margin-left:6px}@keyframes pg-feed{0%{opacity:0;transform:translateX(12px)}6%,80%{opacity:1;transform:none}100%{opacity:0}}
.pg-scope{position:absolute;inset:0;pointer-events:none;opacity:0;transition:opacity .12s;background:radial-gradient(circle at center,transparent 0 min(30vh,30vw),#000 calc(min(30vh,30vw) + 1px));}.pg-scope.on{opacity:1}.pg-scope:before,.pg-scope:after{content:"";position:absolute;background:#000c;left:50%;top:50%}.pg-scope:before{width:1px;height:60vh;transform:translate(-50%,-50%)}.pg-scope:after{height:1px;width:60vw;transform:translate(-50%,-50%)}`; document.head.appendChild(s); }
    const scope = add("div", "pg-scope"), hm = add("div", "pg-hm", "<i></i><i></i><i></i><i></i>"), feed = add("div", "pg-feed");
    if (first) { cross.classList.add("fx"); cross.innerHTML = "<i></i><i></i><i></i><i></i><b></b>"; }
    let hmT = 0;

    // ---------- muzzle flash, light and shells ----------
    let flash = null, light = null; const shells = [];
    if (anyGun) {
      const cv2 = document.createElement("canvas"); cv2.width = cv2.height = 64; const x = cv2.getContext("2d"), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, "rgba(255,255,240,1)"); g.addColorStop(0.25, "rgba(255,210,120,.9)"); g.addColorStop(1, "rgba(255,120,30,0)"); x.fillStyle = g; x.beginPath(); for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU, r = i % 2 ? 12 : 32; x.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r); } x.closePath(); x.fill();
      const tex = new THREE.CanvasTexture(cv2), mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide, color: new THREE.Color(3, 2.4, 1.6) });
      flash = new THREE.Group(); const face = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.34), mat); flash.add(face); for (const r of [0, Math.PI / 2]) { const side = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.5), mat); side.rotation.set(Math.PI / 2, 0, r); side.position.z = 0.2; flash.add(side); } flash.visible = false; flash.renderOrder = 5;
      light = new THREE.PointLight(0xffc27a, 0, 9, 2); scene.add(light);
      const sg = new THREE.BoxGeometry(0.022, 0.022, 0.06), brass = new THREE.MeshStandardMaterial({ color: "#d4a640", metalness: 0.8, roughness: 0.3 }), red = new THREE.MeshStandardMaterial({ color: "#b3261e", roughness: 0.5 });
      for (let i = 0; i < 24; i++) { const m = new THREE.Mesh(sg, brass); m.visible = false; scene.add(m); shells.push({ m, brass, red, t: 0, vx: 0, vy: 0, vz: 0, bounced: false }); }
    }
    const tipPos = (out) => { if (first && vm && vm.userData.tip) vm.userData.tip.getWorldPosition(out); else if (pc.tip) pc.tip.getWorldPosition(out); else out.set(P.x, P.y + 1.4, P.z); return out; };
    const tv = new THREE.Vector3(), tv2 = new THREE.Vector3();

    // ---------- sound ----------
    let noise = null;
    const noiseBuf = () => { if (noise) return noise; const n = ac.sampleRate, b = ac.createBuffer(1, n, n), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; return (noise = b); };
    const burstNoise = (t, f0, f1, dur, vol, type = "lowpass") => { const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noiseBuf(); f.type = type; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(60, f1), t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur); s.connect(f).connect(g).connect(ac.destination); s.start(t, Math.random() * 0.6); s.stop(t + dur + 0.05); };
    const thump = (t, f, dur, vol, type = "sine") => { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(Math.max(30, f * 0.35), t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur + 0.02); };
    const play = (fn) => { if (!sound || !ac) return; try { fn(ac.currentTime); } catch (e) {} };
    const gunSound = (w) => { if (audio.play(w.sound || (w.kind === "shotgun" || w.kind === "sniper" || w.kind === "rifle" ? "gun_heavy" : "gun_light"), { vol: 0.7, jitter: 0.08 })) { const k = SOUND[w.kind] || SOUND.rifle; play((t) => thump(t, k[2], 0.12, k[3] * 0.3)); return; } play((t) => { const k = SOUND[w.kind] || SOUND.rifle, v = 0.9 + Math.random() * 0.2; burstNoise(t, k[0] * v, 400, k[1], k[3]); thump(t, k[2] * v, 0.14, k[3] * 0.5); burstNoise(t, 7000, 2500, 0.02, k[3] * 0.5, "highpass"); if (k[4]) burstNoise(t + 0.03, 900, 200, k[4], k[3] * 0.22); }); };
    const click = (t, f, vol = 0.12) => { burstNoise(t, f, f * 0.6, 0.025, vol, "bandpass"); };

    // ---------- shooting ----------
    const shot = (w) => {
      gunSound(w); const r = RECOIL[w.kind] || RECOIL.rifle; vs.kick = Math.min(1.6, vs.kick + r[2]); heat = Math.min(1.6, heat + (w.kind === "smg" ? 0.16 : 0.28)); flashT = 0.05;
      if (flash) { const tip = first && vm ? vm.userData.tip : pc.tip; if (tip && flash.parent !== tip) tip.add(flash); flash.visible = !!tip; flash.rotation.z = Math.random() * TAU; flash.scale.setScalar((0.8 + Math.random() * 0.5) * (w.kind === "shotgun" ? 1.5 : w.kind === "pistol" ? 0.8 : 1)); }
      if (light) { tipPos(light.position); light.intensity = w.kind === "shotgun" || w.kind === "sniper" ? 9 : 6; }
      if (shells.length) { const s = shells.find((q) => !q.m.visible) || shells[0], base = tipPos(tv), yaw = first ? fp.yaw + Math.PI : P.yaw, rx = Math.cos(yaw), rz = -Math.sin(yaw), fx = Math.sin(yaw), fz = Math.cos(yaw);
        s.m.material = w.kind === "shotgun" ? s.red : s.brass; s.m.scale.setScalar(w.kind === "shotgun" ? 1.8 : w.kind === "sniper" ? 1.5 : 1); s.m.position.set(base.x - fx * 0.18 - rx * 0.05, base.y + 0.02, base.z - fz * 0.18 - rz * 0.05); s.vx = -rx * (1.6 + Math.random()) - fx * 0.3 + P.vx; s.vy = 1.8 + Math.random(); s.vz = -rz * (1.6 + Math.random()) - fz * 0.3 + P.vz; s.t = 0; s.bounced = false; s.m.visible = true; s.spin = (Math.random() - 0.5) * 30; }
    };
    const kick = (w) => { const r = RECOIL[w.kind] || RECOIL.rifle, ads = zoom ? 0.7 : 1, crouched = crouch > 0.5 ? 0.8 : 1; rec.tp = Math.min(0.38, rec.tp + r[0] * ads * crouched); rec.ty += (Math.sin(rec.n * 0.9) * 0.7 + (Math.random() - 0.5)) * r[1] * ads; rec.n++; rec.since = 0; shake = Math.max(shake, w.kind === "shotgun" || w.kind === "sniper" ? 0.08 : 0.03); };
    const spread = (w) => w.spread * (zoom ? (w.kind === "sniper" ? 0.05 : 0.35) : 1) * (1 + Math.min(1.3, P.moving) * 1.2 + (P.onGround ? 0 : 2.2) + heat * 1.4) * (crouch > 0.5 ? 0.7 : 1) * (w.kind === "sniper" && !zoom ? 25 : 1);
    const hit = (head, killed, m) => { hm.className = "pg-hm on" + (killed ? " kill" : head ? " head" : ""); hmT = killed ? 0.35 : 0.12; play((t) => { click(t, head ? 3200 : 2400, 0.14); if (killed) { thump(t + 0.02, 880, 0.18, 0.06, "triangle"); thump(t + 0.09, 1320, 0.22, 0.05, "triangle"); } });
      if (killed && m) { const d = h("div", "", `<b>${esc(c.player.name)}</b> dropped ${esc(m.def ? m.def.name : m.name || "a player")}<small>${esc(wOf().name)}${head ? " · headshot" : ""}</small>`); feed.prepend(d); while (feed.childElementCount > 5) feed.lastChild.remove(); setTimeout(() => d.remove(), 4100); } };
    const reloadSound = (w) => play((t) => { const d = w.reload || 1.5; click(t + 0.05, 1600); click(t + d * 0.45, 900, 0.16); click(t + d * 0.85, 2000, 0.16); click(t + d * 0.92, 1300, 0.12); });

    // ---------- every frame ----------
    const update = (dt) => {
      const w = wOf(), gun = w.cls === "gun", moving = P.moving, sprint = keys.has("ShiftLeft") && moving > 0.9 && P.onGround && !zoom && !slide && crouch < 0.5;
      // recoil settles back once the trigger is released
      rec.since += dt; const back = rec.since > 0.09 ? Math.min(1, dt * 6.5) : Math.min(1, dt * 0.8); rec.tp -= rec.tp * back; rec.ty -= rec.ty * back; rec.p = lerp(rec.p, rec.tp, Math.min(1, dt * 28)); rec.y = lerp(rec.y, rec.ty, Math.min(1, dt * 28)); if (rec.since > 0.35) rec.n = 0;
      heat = Math.max(0, heat - dt * (rec.since > 0.15 ? 3 : 0.6));
      if (flashT > 0 && (flashT -= dt) <= 0 && flash) flash.visible = false; if (light) light.intensity *= Math.max(0, 1 - dt * 30);
      for (const s of shells) if (s.m.visible) { s.t += dt; s.vy -= 14 * dt; s.m.position.x += s.vx * dt; s.m.position.y += s.vy * dt; s.m.position.z += s.vz * dt; s.m.rotation.x += s.spin * dt; s.m.rotation.y += s.spin * 0.7 * dt; const g = world.ground(s.m.position.x, s.m.position.z, s.m.position.y + 0.5); if (s.m.position.y < g + 0.02) { s.m.position.y = g + 0.02; if (!s.bounced) { s.bounced = true; s.vy = 1.2; s.vx *= 0.4; s.vz *= 0.4; if (Math.hypot(s.m.position.x - P.x, s.m.position.z - P.z) < 8) play((t) => click(t, 4200 + Math.random() * 1500, 0.05)); } else { s.vx = s.vz = s.vy = 0; s.spin = 0; } } if (s.t > 2.2) s.m.visible = false; }
      if (hmT > 0 && (hmT -= dt) <= 0) hm.className = "pg-hm";
      // crouch and slide, first person only
      const cDown = first && (keys.has("KeyC") || keys.has("ControlRight"));
      if (cDown && !cWas && first && P.onGround && P.moving > 1.05 && !slide) { const l = Math.hypot(P.vx, P.vz) || 1; slide = { t: 0.8, dx: P.vx / l, dz: P.vz / l }; play((t) => burstNoise(t, 1800, 300, 0.5, 0.07)); }
      cWas = cDown; if (slide && ((slide.t -= dt) <= 0 || !P.onGround)) slide = null;
      crouch = lerp(crouch, cDown || slide ? 1 : 0, Math.min(1, dt * 12));
      // landing
      if (!P.onGround) vs.air = true; else if (vs.air) { vs.air = false; vs.land = 1; }
      vs.land = Math.max(0, vs.land - dt * 4);
      // view: aim down sights, sprint, bob, sway, strafe roll
      vs.ads = lerp(vs.ads, zoom && gun ? 1 : 0, Math.min(1, dt * 14)); vs.sprint = lerp(vs.sprint, sprint ? 1 : 0, Math.min(1, dt * 8));
      vs.t += dt * (sprint ? 13 : 9) * Math.min(1.3, moving); const dy = turn(0, fp.yaw - vs.ly, 1), dp = fp.pitch - vs.lp; vs.ly = fp.yaw; vs.lp = fp.pitch;
      vs.sx = lerp(vs.sx, clamp(dy * 1.2, -0.05, 0.05), Math.min(1, dt * 10)); vs.sy = lerp(vs.sy, clamp(-dp * 1.2, -0.04, 0.04), Math.min(1, dt * 10));
      const lat = P.vx * Math.cos(fp.yaw + Math.PI) - P.vz * Math.sin(fp.yaw + Math.PI); vs.roll = lerp(vs.roll, clamp(-lat * 0.006, -0.03, 0.03) + (slide ? 0.05 : 0), Math.min(1, dt * 6));
      fovAdd = lerp(fovAdd, sprint ? 6 : slide ? 10 : 0, Math.min(1, dt * 6));
      vs.kick = Math.max(0, vs.kick - dt * 9 * vs.kick - dt * 0.5);
      if (vm && first) {
        const ads = vs.ads * (gun ? 1 : 0), bobA = (1 - ads * 0.85) * Math.min(1.3, moving) * (P.onGround ? 1 : 0.2), bx = Math.sin(vs.t) * 0.012 * bobA, by = -Math.abs(Math.cos(vs.t)) * 0.016 * bobA;
        const rel = P.reload > 0 && gun ? Math.sin((1 - P.reload / Math.max(0.1, w.reload)) * Math.PI) : 0, a = !gun && P.swing > 0 ? Math.sin((1 - P.swing) * Math.PI) : 0, k = vs.kick;
        vm.position.set(lerp(0.36, 0, ads) + bx - vs.sx * (1 - ads * 0.7) + vs.sprint * 0.06, lerp(-0.34, -0.25, ads) + by + vs.sy * (1 - ads * 0.7) - rel * 0.2 - vs.sprint * 0.08 - vs.land * 0.05 - a * 0.08 - crouch * 0.02, lerp(-0.55, -0.4, ads) + k * 0.07 - a * 0.2);
        vm.rotation.set(0.2 * (1 - ads) - a * 1.2 + k * 0.1 - rel * 0.7 - vs.sprint * 0.35 + vs.sy * 0.9, Math.PI + vs.sprint * 0.55 - vs.sx * 1.1, rel * 0.55 + vs.sprint * 0.25 + Math.sin(vs.t) * 0.01 * bobA);
      }
      scope.className = "pg-scope" + (first && zoom && w.kind === "sniper" && vs.ads > 0.85 ? " on" : "");
      if (first) { cross.style.setProperty("--g", (gun ? 3 + spread(w) * 520 : 4).toFixed(1) + "px"); cross.classList.toggle("ads", vs.ads > 0.6 && gun); cross.style.opacity = vs.ads > 0.6 && gun && w.kind === "sniper" ? "0" : vs.sprint > 0.6 ? "0.25" : "1"; }
    };
    return { shot, kick, spread, hit, reloadSound, update, snd: { noise: burstNoise, thump, play },
      get p() { return rec.p; }, get y() { return rec.y; }, get roll() { return first ? vs.roll : 0; },
      get camY() { return first ? -crouch * 0.55 - vs.land * 0.08 + Math.abs(Math.sin(vs.t)) * 0.035 * Math.min(1.3, P.moving) * (P.onGround ? 1 : 0) * (1 - vs.ads) : 0; },
      get fovAdd() { return 0; }, get scoped() { return first && zoom && wOf().kind === "sniper" && vs.ads > 0.85; }, get slide() { return slide; }, get crouch() { return crouch; } };
  })();
