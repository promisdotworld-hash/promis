/* ---------- a sword in the hand, and a great foe to raise it against ----------
   meleeFight is close combat for a hero on kit.controller: a chain of three cuts with the next one taken early if asked for, a heavy blow, a roll that
   cannot be struck, a guard that turns most of a blow, and stamina that all of it spends. Blows land in an arc in front, the world holds its breath when
   they do, and the hero turns to the nearest foe he is facing.
   bossFoe is one great enemy: it closes, picks an attack by distance, shows where the blow will fall before it falls, can be staggered, and grows worse
   at each third of its life. */
/* The move table. Every blow is data: startup (the wind-up before it can hurt), active (the window in which it hurts), recovery (the time
   after, which the next blow in a chain or a roll may cut short), what it does to whoever it reaches (stun, knock back, launch, spike down,
   break a guard) and where it chains. A game may change any number or add its own moves with o.moves; o.cuts and o.heavy (the older form)
   still work. The chains: light, light, light; light, light, heavy launches the foe and the hero follows him up; light in the air is a
   string of three that ends in a spike to the ground; light at a sprint is a dash strike; heavy alone breaks a guard. */
const MELEE_MOVES = {
  l1: { clip: "attack", alt: "punch", start: 0.11, active: 0.09, rec: 0.26, mult: 1, stun: 0.34, push: 1.6, lunge: 3, cost: 9, next: "l2", stop: 0.05 },
  l2: { clip: "attack2", alt: "punch2", start: 0.11, active: 0.09, rec: 0.28, mult: 1.1, stun: 0.36, push: 1.6, lunge: 3, cost: 9, next: "l3", heavyNext: "launcher", stop: 0.05 },
  l3: { clip: "attack3", alt: "hook", start: 0.15, active: 0.11, rec: 0.44, mult: 1.5, stun: 0.6, knock: 7, lunge: 4, cost: 11, next: "l1", heavyNext: "launcher", stop: 0.09, finisher: true },
  heavy: { clip: "heavy", start: 0.4, active: 0.12, rec: 0.5, mult: 2.6, stun: 0.8, knock: 8, lunge: 4.2, cost: 24, guardBreak: true, stop: 0.12, whole: true },
  launcher: { clip: "hook", alt: "attack3", start: 0.16, active: 0.12, rec: 0.36, mult: 1.5, stun: 1.4, launch: 12.5, lunge: 2, cost: 15, chase: true, stop: 0.1 },
  air1: { clip: "attack", alt: "punch", start: 0.07, active: 0.09, rec: 0.22, mult: 0.9, stun: 0.6, air: true, cost: 6, next: "air2", stop: 0.05, float: true },
  air2: { clip: "attack2", alt: "punch2", start: 0.07, active: 0.09, rec: 0.22, mult: 1, stun: 0.6, air: true, cost: 6, next: "air3", stop: 0.05, float: true },
  air3: { clip: "attack3", alt: "hook", start: 0.1, active: 0.12, rec: 0.32, mult: 1.7, stun: 0.9, spike: 20, knock: 3, air: true, cost: 8, stop: 0.12, float: true, dive: true, finisher: true },
  dash: { clip: "dash", alt: "attack3", start: 0.08, active: 0.18, rec: 0.32, mult: 1.4, stun: 0.5, knock: 6, lunge: 13, cost: 12, stop: 0.08, whole: true },
};

/* Bare hands fight with fists, never with a sword's moves: a jab, a cross, a hook that ends the string and a heavy hook wound up from the
   hips. A swing made for a blade, played with an empty hand, reads as a slap. Used when the hero holds no weapon (o.unarmed forces it). */
const MELEE_FISTS = {
  l1: { clip: "punch", start: 0.1, active: 0.08, rec: 0.24, whole: true },
  l2: { clip: "punch2", start: 0.13, active: 0.09, rec: 0.27, whole: true },
  l3: { clip: "hook", start: 0.16, active: 0.1, rec: 0.4, whole: true },
  heavy: { clip: "hook", start: 0.34, active: 0.12, rec: 0.46, whole: true },
  launcher: { clip: "hook", start: 0.15, active: 0.12, rec: 0.34, whole: true },
  air1: { clip: "punch" }, air2: { clip: "punch2" }, air3: { clip: "hook" },
  dash: { clip: "punch2", start: 0.08, active: 0.16, rec: 0.3, whole: true },
};
/* When each strike clip lands, in seconds from its start (where the striking hand reaches furthest, measured from the motion data). A blow
   plays its clip at the pace that puts that moment in the middle of the blow's active window, so what is seen to hit is what hurts. */
const MELEE_IMPACT = { punch: 0.21, punch2: 0.29, hook: 0.29, attack: 0.25, attack2: 0.25, attack3: 0.5, dash: 0.42, heavy: 0.5 };

/* What a blow does to a simple foe object { x, z, y, vx, vz, vy, stun, air }: the reaction half of the move table, so every game's foes
   stagger, fly back, rise into the air and fall the same way. kit.react.hit(foe, info, fromX, fromZ) when it is struck, kit.react.step(foe,
   dt, groundAt) every frame (returns true while the foe is in a reaction and should not act). */
const meleeReact = {
  hit(f, info = {}, fx, fz) { const dx = f.x - (fx ?? f.x), dz = f.z - (fz ?? f.z), d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d; f.vx = f.vx || 0; f.vz = f.vz || 0; f.vy = f.vy || 0;
    if (info.blocked) { f.vx += ux * 1.5; f.vz += uz * 1.5; return; }
    f.stun = Math.max(f.stun || 0, info.stun || 0.3); const k = info.knock || info.push || 0; f.vx += ux * k; f.vz += uz * k;
    if (info.launch) { f.vy = info.launch; f.air = true; } else if (info.spike && f.air) { f.vy = -info.spike; } else if (f.air) f.vy = Math.max(f.vy, 1.6); /* struck in the air, he hangs */
    if (info.broke) f.stun = Math.max(f.stun, 1.3); },
  step(f, dt, groundAt) { const g = groundAt ? groundAt(f.x, f.z) : 0; f.y = f.y ?? g; if (f.vx || f.vz) { f.x += f.vx * dt; f.z += f.vz * dt; const fr = f.air ? 0.8 : 9; const s = Math.max(0, 1 - fr * dt); f.vx *= s; f.vz *= s; if (Math.abs(f.vx) < 0.05) f.vx = 0; if (Math.abs(f.vz) < 0.05) f.vz = 0; }
    if (f.air || f.y > g + 0.02) { f.vy = (f.vy || 0) - (f.hang > 0 ? 6 : 26) * dt; f.y += f.vy * dt; if (f.y <= g) { const hard = f.vy < -12; f.y = g; f.vy = 0; f.air = false; f.landed = hard ? 1 : 0.5; if (hard) f.stun = Math.max(f.stun || 0, 0.9); } } else f.y = g;
    if (f.hang > 0) f.hang -= dt; if (f.stun > 0) f.stun -= dt; return f.stun > 0 || f.air; },
};

function meleeFight(o = {}) {
  const ctl = o.controller, inp = o.input; let hero = o.character; const stage = o.stage || null, cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const unarmed = o.unarmed ?? (!hero.weaponKind || hero.weaponType === "fists"); const MV = {}; for (const [k, v] of Object.entries(MELEE_MOVES)) MV[k] = { id: k, ...v, ...(unarmed ? MELEE_FISTS[k] || {} : {}), ...((o.moves || {})[k] || {}) }; for (const [k, v] of Object.entries(o.moves || {})) if (!MV[k]) MV[k] = { id: k, start: 0.12, active: 0.1, rec: 0.3, mult: 1, stun: 0.4, cost: 10, ...v };
  /* the older form: [clip, length, strength] for the three cuts and the heavy blow */
  if (o.cuts) o.cuts.slice(0, 3).forEach((c, i) => { const m = MV["l" + (i + 1)]; m.clip = c[0]; m.start = c[1] * 0.3; m.active = c[1] * 0.18; m.rec = c[1] * 0.52; m.mult = c[2]; });
  if (o.heavy) { MV.heavy.clip = o.heavy[0]; MV.heavy.start = o.heavy[1] * 0.38; MV.heavy.active = o.heavy[1] * 0.1; MV.heavy.rec = o.heavy[1] * 0.52; MV.heavy.mult = o.heavy[2]; }
  const reach = o.reach || 2.7, arc = o.arc || 2.1, dmg = o.damage || 18, maxSt = o.stamina || 100, keys = { light: "Mouse0", heavy: "KeyF", roll: "KeyC", block: "Mouse2", ...(o.keys || {}) };
  const clipFor = (mv) => (hero.clips && (hero.clips[mv.clip] || (mv.alt && hero.clips[mv.alt]))) ? (hero.clips[mv.clip] ? mv.clip : mv.alt) : mv.clip, pace = (name, len, mv) => { const c = hero.clips && hero.clips[name]; if (!c) return 1.2; const hit = MELEE_IMPACT[name]; if (mv && hit && mv.start != null) return cl(hit / (mv.start + mv.active * 0.5), 0.7, 2.2); return cl(c.duration / len, 0.8, 2.2); };
  const now = () => performance.now() / 1000;
  const m = { /** The figure that fights (a team swap). */ setCharacter(c) { hero = c; }, stamina: maxSt, maxStamina: maxSt, combo: 0, t: 0, len: 0, struck: false, heavy: false, want: false, rollT: 0, rollX: 0, rollZ: 0, blocking: false, hurtT: 0, busy: false, rolling: false, hits: 0, slow: 1, rest: 0,
    /** The move table in use (read it, or change a number while the game runs). */ moves: MV, /** The move being made, its phase ("startup" | "active" | "recovery") and the chain of hits that have landed without a long gap. */ move: null, phase: "", chain: 0, chainT: 0, launched: 0,
    /** A blow reaches the hero. Returns what gets through: nothing in a roll (or a parry: the guard raised in the last instant), a fifth through a guard held toward it, all of it otherwise. */
    take(amount, fromX, fromZ, info = {}) { if (m.rolling) return 0; const b = ctl.body, yaw = hero.group.rotation.y, toX = (fromX ?? b.x) - b.x, toZ = (fromZ ?? b.z) - b.z, d = Math.hypot(toX, toZ) || 1, facing = (Math.sin(yaw) * toX + Math.cos(yaw) * toZ) / d;
      if (m.blocking && facing > 0.2 && performance.now() - (m.blockAt || 0) < (o.parryWindow || 180) && !info.unblockable) { m.stamina = Math.min(maxSt, m.stamina + 12); if (stage) { stage.hitStop(0.22, 0.12); stage.shake(0.12, 0.2); if (stage.impactFrame) stage.impactFrame(0.05); } if (o.onParry) o.onParry(fromX, fromZ); m.parried = (m.parried || 0) + 1; return 0; }
      if (m.blocking && facing > 0.2 && m.stamina > 4 && !info.unblockable) { if (hero.flinch && fromX != null) hero.flinch(fromX, fromZ, 0.45); m.stamina = Math.max(0, m.stamina - amount * (info.guardBreak ? 2.2 : 0.6)); if (stage) stage.shake(0.08, 0.15); if (m.stamina <= 0) { m.blocking = false; m.hurtT = 0.9; if (hero.act) hero.act("knock", 1.2); if (o.onGuardBroken) o.onGuardBroken(); return amount * 0.5; } return amount * 0.2; }
      if (hero.flinch && fromX != null) hero.flinch(fromX, fromZ, amount > 20 || info.knock ? 1.5 : 0.9); m.hurtT = amount > 20 || info.knock ? 0.5 : 0.35; m.t = 0; m.len = 0; m.move = null; m.combo = 0; m.want = false; m.chain = 0; if (hero.act) hero.act(amount > 20 || info.knock ? "knock" : "hurt", 1.3); if (stage) stage.shake(0.2 + amount * 0.008, 0.3); return amount; },
    /** Call every frame in place of controller.update. Returns { swung, hit (how many foes), rolled }. */
    update(dt, opt = {}) { const frozen = !!opt.frozen, b = ctl.body, out = { swung: false, hit: 0, rolled: false }; m.rest = Math.max(0, m.rest - dt); m.hurtT = Math.max(0, m.hurtT - dt); m.chainT = Math.max(0, m.chainT - dt); if (m.chainT <= 0) m.chain = 0;
      const mv = m.move, attacking = !!mv && m.t < m.len, endActive = mv ? mv.start + mv.active : 0;
      if (!frozen && m.hurtT <= 0 && !ctl.climbing) { const light = inp.hit(keys.light), heavy = inp.hit(keys.heavy);
        /* a roll: from standing, or cutting short the recovery of a blow (never its wind-up or the blow itself) */
        if (inp.hit(keys.roll) && !m.rolling && m.stamina >= 18 && b.onGround && (!attacking || m.t >= endActive)) { const w = inp.walk(o.camera || ctl.camera || stage.camera), l = Math.hypot(w.x, w.z); m.rollX = l > 0.1 ? w.x / l : -Math.sin(hero.group.rotation.y); m.rollZ = l > 0.1 ? w.z / l : -Math.cos(hero.group.rotation.y); m.rollT = 0.55; m.stamina -= 18; m.rest = 0.8; m.t = m.len = 0; m.move = null; m.combo = 0; m.want = false; if (hero.act) hero.act("roll", pace("roll", 0.62)); out.rolled = true; }
        if ((light || heavy) && !m.rolling) { if (!attacking || m.t > (mv.start * 0.5)) m.want = heavy ? "heavy" : "light"; }
        /* the next blow begins once this one has struck (its cancel point), never earlier */
        if (m.want && !m.rolling && (!attacking || m.t >= endActive)) { const air = !b.onGround && !ctl.swimming, hv = m.want === "heavy", prev = attacking || (mv && m.t < m.len + 0.5) ? mv : null;
          let id; if (air) id = hv ? "air3" : prev && prev.air && prev.next ? prev.next : "air1"; else if (hv) id = prev && prev.heavyNext ? prev.heavyNext : "heavy"; else if (!prev && ctl.sprinting && (ctl.pace || 0) > (o.dashSpeed || 9)) id = "dash"; else id = prev && prev.next && !prev.air ? prev.next : "l1";
          const nx = MV[id]; if (nx && m.stamina >= nx.cost) { m.move = nx; m.t = 0; m.len = nx.start + nx.active + nx.rec; m.mult = nx.mult; m.heavy = !!(nx.guardBreak || nx.finisher || nx.launch || nx.spike); m.struck = false; m.hitSet = new Set(); m.combo = id === "l1" ? 1 : m.combo + 1; m.stamina -= nx.cost; m.rest = 0.9; m.phase = "startup";
            const clip = clipFor(nx); if (hero.act) hero.act(clip, pace(clip, m.len * 0.9, nx), nx.whole && b.onGround); out.swung = true; if (nx.air) b.vy = Math.max(b.vy, 1.5);
            /* he turns to the nearest foe he is roughly facing */ let best = null, bd = 5.5; for (const t of (o.targets ? o.targets() : [])) { if (t.alive === false || t.dead) continue; const dx = t.x - b.x, dz = t.z - b.z, d = Math.hypot(dx, dz) - (t.r || 0.5); if (air && t.y != null && Math.abs((t.y || 0) - b.y) > 4) continue; if (d < bd) { bd = d; best = t; } } m.face = best ? Math.atan2(best.x - b.x, best.z - b.z) : ctl.yaw; m.aim = best; } m.want = false; }
        { const was = m.blocking; m.blocking = inp.down(keys.block) && (!attacking || m.t >= endActive) && !m.rolling && m.stamina > 0 && b.onGround; if (m.blocking && attacking) { m.t = m.len = 0; m.move = null; m.want = false; m.phase = ""; } /* the guard, like the roll, may cut short the recovery of a blow */ if (m.blocking && !was) m.blockAt = performance.now(); } }
      m.rolling = m.rollT > 0; if (m.rolling) { m.rollT -= dt; const k = cl(m.rollT / 0.55), v = 11 * (0.35 + 0.65 * k); b.x += m.rollX * v * dt; b.z += m.rollZ * v * dt; hero.group.rotation.y = Math.atan2(m.rollX, m.rollZ); }
      if (mv && m.t < m.len) { m.t += dt; m.phase = m.t < mv.start ? "startup" : m.t < endActive ? "active" : "recovery"; if (m.face != null) { let d = m.face - hero.group.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); hero.group.rotation.y += d * Math.min(1, dt * 18); }
        const f = hero.group.rotation.y, fx = Math.sin(f), fz = Math.cos(f);
        /* the step into the blow, stopping short of the foe it is aimed at */ if (m.t < endActive && mv.lunge) { const A = m.aim, gap = A ? Math.hypot(A.x - b.x, A.z - b.z) - (A.r || 0.5) - 0.9 : 9; if (gap > 0) { const v = Math.min(mv.lunge * (1 - m.t / endActive * 0.6), gap / dt); b.x += fx * v * dt; b.z += fz * v * dt; } }
        if (mv.float && !b.onGround) b.vy = mv.dive && m.phase !== "startup" ? -22 : Math.max(b.vy, 0.35); /* the air string hangs in the air; its last blow dives */
        if (m.phase === "active" || (m.phase === "recovery" && !m.struck)) { m.struck = true; const R = reach * (mv.guardBreak ? 1.15 : mv.id === "dash" ? 1.2 : 1);
          for (const t of (o.targets ? o.targets() : [])) { if (t.alive === false || t.dead || m.hitSet.has(t)) continue; const dx = t.x - b.x, dz = t.z - b.z, d = Math.hypot(dx, dz); if (d - (t.r || 0.5) > R) continue; if (d > 0.3 && Math.acos(cl((dx * fx + dz * fz) / d, -1, 1)) > arc / 2) continue; if (t.y != null && Math.abs(t.y - b.y) > (mv.air ? 2.6 : 1.8) + (t.h ? t.h * 0.3 : 0)) continue;
            m.hitSet.add(t); let amount = Math.round(dmg * mv.mult * (m.power || 1) * (0.9 + Math.random() * 0.2)); /* m.power: gear, a buff, a level */ const info = { move: mv.id, stun: mv.stun, knock: mv.knock, push: mv.push, launch: mv.launch, spike: mv.spike, guardBreak: !!mv.guardBreak, heavy: m.heavy, dirX: fx, dirZ: fz };
            /* a guard: chip damage, unless the blow breaks it */ if (t.guarding) { if (mv.guardBreak) { t.guarding = false; info.broke = true; if (stage && stage.impactFrame) stage.impactFrame(0.04); if (o.onGuardBreak) o.onGuardBreak(t); } else { amount = Math.max(1, Math.round(amount * 0.15)); info.blocked = true; info.stun = 0; info.knock = 0; info.launch = 0; info.spike = 0; } }
            t.hurt(amount, b.x, b.z, m.heavy, info); out.hit++; if (o.onHit) o.onHit(t, amount, m.heavy, info);
            if (mv.chase && !info.blocked && o.chase !== false) { b.vy = (mv.launch || 12) * 0.92; m.launched = 1.2; } } /* the hero follows the foe he launched */
          if (out.hit) { if (stage) { stage.hitStop(mv.stop || 0.06); stage.shake(m.heavy ? 0.28 : 0.12, 0.22); } m.hits += out.hit; m.chain += out.hit; m.chainT = 1.4; if (o.onCombo && m.chain > 1) o.onCombo(m.chain); } } }
      else if (mv) { m.t += dt; m.phase = ""; if (m.t > m.len + 0.5) { m.combo = 0; m.len = 0; m.move = null; m.face = null; } }
      if (m.launched > 0) m.launched -= dt;
      const act = !!m.move && m.t < m.len; m.busy = act || m.rolling || m.hurtT > 0; m.slow = m.rolling ? 0 : act ? (m.phase === "recovery" ? 0.3 : 0.08) : m.blocking ? 0.4 : m.hurtT > 0 ? 0.2 : 1;
      if (m.blocking && hero.act && !m.blockOn) { hero.act("block", 1); m.blockOn = 0.5; } m.blockOn = Math.max(0, (m.blockOn || 0) - dt); if (!m.blocking) m.blockOn = 0;
      if (m.rest <= 0 && !m.blocking) m.stamina = Math.min(maxSt, m.stamina + dt * (o.regen || 26)); const yawKeep = hero.group.rotation.y;
      /* a raised guard turns toward the closest threat, so a block or a parry meets the blow wherever it comes from */
      let face = opt.face; if (m.blocking && face == null) { let best = null, bd = o.guardRange || 7; for (const t of (o.targets ? o.targets() : [])) { if (t.alive === false || t.dead) continue; const d = Math.hypot(t.x - b.x, t.z - b.z); if (d < bd) { bd = d; best = t; } } if (best) face = Math.atan2(best.x - b.x, best.z - b.z); }
      ctl.update(dt, { ...opt, face, speedScale: (opt.speedScale ?? 1) * m.slow }); if (act || m.rolling) hero.group.rotation.y = yawKeep; return out; } };
  return m;
}

function bossFoe(o = {}) {
  const ch = o.character, scene = o.scene, gnd = o.ground || (() => 0), stage = o.stage || null, cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), R = o.radius || 2;
  const ATT = o.attacks || [{ id: "slam", near: 0, far: 6.5, wind: 0.95, radius: 5.2, damage: 26, clip: "heavy", rest: 1.2 }, { id: "swipe", near: 0, far: 4.6, wind: 0.5, radius: 4.2, cone: 2.2, damage: 17, clip: "hook", rest: 0.7 }, { id: "charge", near: 9, far: 26, wind: 0.8, radius: 2.8, damage: 22, speed: 17, clip: "", rest: 1.5 }, { id: "throw", near: 10, far: 40, wind: 0.75, radius: 3.2, damage: 18, clip: "throw", rest: 1.1, phase: 2 }];
  /* where a blow will fall is drawn on the ground before it falls: a ring that fills */
  const ringMat = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { k: { value: 0 }, col: { value: new THREE.Color(o.warn || "#ff3b22") }, cone: { value: 7 } }, vertexShader: "varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }", fragmentShader: "uniform float k; uniform vec3 col; uniform float cone; varying vec2 vU; void main(){ vec2 p = vU * 2.0 - 1.0; float r = length(p); if (r > 1.0) discard; float a = abs(atan(p.x, p.y)); if (a > cone * 0.5) discard; float edge = smoothstep(0.9, 1.0, r), fill = step(r, k) * 0.34; gl_FragColor = vec4(col, max(edge * 0.9, fill) * (0.55 + 0.45 * k)); }" });
  const marks = []; const mark = (x, z, r, cone, yaw) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), ringMat()); m.scale.set(r, 1, r); m.position.set(x, gnd(x, z) + 0.12, z); m.rotation.y = yaw || 0; m.material.uniforms.cone.value = cone || 7; m.renderOrder = 2; scene.add(m); marks.push(m); return m; }, unmark = (m) => { scene.remove(m); m.geometry.dispose(); m.material.dispose(); const i = marks.indexOf(m); if (i >= 0) marks.splice(i, 1); };
  const rock = o.projectile || (() => { const g = new THREE.IcosahedronGeometry(0.8, 1), gp = g.attributes.position; for (let i = 0; i < gp.count; i++) { const x = gp.getX(i), y = gp.getY(i), z = gp.getZ(i), k = 0.82 + 0.36 * (((Math.sin(x * 12.9 + y * 78.2 + z * 37.7) * 43758.5) % 1 + 1) % 1); gp.setXYZ(i, x * k, y * k * 0.85, z * k); } g.computeVertexNormals(); const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: o.rock || "#6d6a66", roughness: 0.92, flatShading: true })); m.castShadow = true; return m; })(); /* what it throws: the game may hand it its own (projectile) */ rock.visible = false; scene.add(rock);
  const B = { x: o.x || 0, z: o.z || 0, y: 0, yaw: o.yaw || 0, r: R, hp: o.hp || 600, maxHp: o.hp || 600, name: o.name || "", phase: 1, state: "idle", t: 0, att: null, cool: 1.5, stagger: 0, open: false, dead: false, alive: true, seen: false, speed: o.speed || 3.4, mk: null, hitDone: false, tx: 0, tz: 0, rage: 0,
    /** A blow reaches it. Returns true when it falls. heavy blows stagger sooner; while staggered it takes half as much again. */
    hurt(amount, fromX, fromZ, heavy) { if (B.dead || B.state === "roar") return false; const a = amount * (B.open ? 1.5 : 1); B.hp = Math.max(0, B.hp - a); B.stagger += a * (heavy ? 1.8 : 1); B.seen = true; B.flash = 0.12; if (B.hp <= 0) { B.dead = true; B.alive = false; B.state = "dead"; B.t = 0; if (B.mk) { unmark(B.mk); B.mk = null; } rock.visible = false; ev.push({ t: "death" }); if (ch.act) ch.act("die", 0.8); if (stage) { stage.hitStop(0.9, 0.2); stage.shake(0.5, 0.8); } return true; }
      const need = 1 - (B.phase - 1) / 3; if (B.hp / B.maxHp <= need - 1 / 3 + 1e-6 && B.phase < 3) { B.phase++; B.state = "roar"; B.t = 0; B.stagger = 0; B.open = false; if (B.mk) { unmark(B.mk); B.mk = null; } rock.visible = false; ev.push({ t: "phase", n: B.phase }); if (stage) stage.shake(0.4, 1.1); }
      else if (B.stagger > B.maxHp * 0.13 && B.state !== "stagger") { B.state = "stagger"; B.t = 0; B.stagger = 0; B.open = true; if (B.mk) { unmark(B.mk); B.mk = null; } rock.visible = false; ev.push({ t: "stagger" }); if (ch.act) ch.act("knock", 0.7); } return false; },
    /** Every frame, with where the hero stands. Returns what happened: { t: "wind" | "strike" (with hit: true and damage when the hero is caught) | "phase" | "stagger" | "death" | "wake" }. */
    update(dt, hero) { const out = ev.splice(0); if (B.dead) { B.t += dt; B.flash = Math.max(0, (B.flash || 0) - dt); ch.animate(dt, 0, 0, 0, {}); place(); return out; } const dx = hero.x - B.x, dz = hero.z - B.z, d = Math.hypot(dx, dz), want = Math.atan2(dx, dz), fast = 1 + (B.phase - 1) * 0.16; B.t += dt; B.flash = Math.max(0, (B.flash || 0) - dt);
      const turn = (rate) => { let e = want - B.yaw; e = Math.atan2(Math.sin(e), Math.cos(e)); B.yaw += e * Math.min(1, dt * rate); }; let moving = 0;
      if (B.state === "idle") { if (d < (o.wake || 30) || B.seen) { B.state = "roar"; B.t = 0; out.push({ t: "wake" }); } }
      else if (B.state === "roar") { turn(3); if (B.t < dt * 1.5 && ch.act) ch.act("cast", 0.6, true); if (B.t > 1.6) { B.state = "hunt"; B.cool = 0.5; } }
      else if (B.state === "stagger") { if (B.t > 2.3) { B.state = "hunt"; B.open = false; B.cool = 0.6; } }
      else if (B.state === "hunt") { turn(4.5); B.cool -= dt; const reachD = d - R; if (B.cool <= 0) { const can = ATT.filter((a) => (a.phase || 1) <= B.phase && reachD >= a.near && reachD <= a.far && a !== B.last); const a = can.length ? can[Math.floor(Math.random() * can.length)] : null; if (a) { B.att = a; B.last = a; B.state = "wind"; B.t = 0; B.hitDone = false; B.tx = hero.x; B.tz = hero.z; B.cyaw = want;
              B.mk = a.id === "charge" ? null : a.id === "throw" ? mark(B.tx, B.tz, a.radius) : mark(B.x + Math.sin(B.yaw) * (a.cone ? 0 : 1.2), B.z + Math.cos(B.yaw) * (a.cone ? 0 : 1.2), a.radius + (a.cone ? R : 0), a.cone, B.yaw); out.push({ t: "wind", attack: a.id, x: B.tx, z: B.tz }); if (ch.act && a.id !== "charge") ch.act(a.clip, (a.id === "slam" ? 0.9 : 1.1) * fast, a.id === "slam"); } }
        if (B.state === "hunt" && reachD > 2.4) { const v = B.speed * fast; B.x += Math.sin(B.yaw) * v * dt; B.z += Math.cos(B.yaw) * v * dt; moving = 0.6; } }
      else if (B.state === "wind") { const a = B.att, W = a.wind / fast; if (a.id !== "throw" && a.id !== "charge" && B.t < W * 0.5) turn(2.5); if (a.id === "charge") turn(B.t < W ? 6 : 0.9); if (B.mk) B.mk.material.uniforms.k.value = cl(B.t / W);
        if (a.id === "throw") { rock.visible = true; const k = cl((B.t - W * 0.55) / (W * 0.75)); if (k <= 0) rock.position.set(B.x + Math.sin(B.yaw) * 1.2, B.y + (o.height || 5) * 0.9, B.z + Math.cos(B.yaw) * 1.2); else { const sx = B.x, sz = B.z, sy = B.y + (o.height || 5) * 0.9; rock.position.set(sx + (B.tx - sx) * k, sy + (gnd(B.tx, B.tz) - sy) * k + Math.sin(k * Math.PI) * 6, sz + (B.tz - sz) * k); rock.rotation.x += dt * 7; rock.rotation.z += dt * 5; } }
        if (a.id === "charge" && B.t >= W) { const v = a.speed * fast; B.x += Math.sin(B.yaw) * v * dt; B.z += Math.cos(B.yaw) * v * dt; moving = 1.4; if (!B.hitDone && d < R + a.radius * 0.6) { B.hitDone = true; out.push({ t: "strike", attack: a.id, hit: true, damage: a.damage, x: B.x, z: B.z }); if (stage) stage.shake(0.35, 0.3); } if (B.t > W + 1.25) { B.state = "hunt"; B.cool = a.rest / fast; } }
        const land = a.id === "throw" ? W * 1.3 : W; if (a.id !== "charge" && B.t >= land && !B.hitDone) { B.hitDone = true; const cx = a.id === "throw" ? B.tx : B.mk ? B.mk.position.x : B.x, cz = a.id === "throw" ? B.tz : B.mk ? B.mk.position.z : B.z, hd = Math.hypot(hero.x - cx, hero.z - cz); let caught = hd < (B.mk ? B.mk.scale.x : a.radius); if (caught && a.cone) { let e = Math.atan2(hero.x - B.x, hero.z - B.z) - B.yaw; e = Math.atan2(Math.sin(e), Math.cos(e)); caught = Math.abs(e) < a.cone / 2; }
          out.push({ t: "strike", attack: a.id, hit: caught, damage: caught ? a.damage : 0, x: cx, z: cz, radius: a.radius }); if (B.mk) { unmark(B.mk); B.mk = null; } rock.visible = false; if (stage) stage.shake(a.id === "slam" ? 0.5 : 0.25, 0.4); }
        if (a.id !== "charge" && B.t >= land + 0.45) { B.state = "hunt"; B.cool = a.rest / fast; } }
      if (o.leash) { const lx = B.x - o.leash.x, lz = B.z - o.leash.z, ld = Math.hypot(lx, lz); if (ld > o.leash.r) { B.x = o.leash.x + (lx / ld) * o.leash.r; B.z = o.leash.z + (lz / ld) * o.leash.r; } } /* it keeps to its own ground */ ch.animate(dt, moving, 0, 0, { speed: moving * B.speed * 1.6 }); place(); return out; } };
  const ev = [], place = () => { B.y = gnd(B.x, B.z); ch.group.position.set(B.x, B.y, B.z); ch.group.rotation.y = B.yaw; /* rage shows on it: it glows hotter with each third it loses, and flashes pale when struck */ const glow = (B.phase - 1) * 0.5 + (B.flash > 0 ? 1.4 : 0) + (B.open ? 0.01 : 0); if (glow !== B.rage) { B.rage = glow; ch.group.traverse((m) => { if (m.isMesh && m.material && m.material.emissive) { if (!m.userData.pkBoss) { m.material = m.material.clone(); m.userData.pkBoss = true; } m.material.emissive.set(B.flash > 0 ? "#fff1d8" : o.rageColor || "#ff4a1c"); m.material.emissiveIntensity = B.flash > 0 ? 0.16 : (B.phase - 1) * (o.rage ?? 0.07); /* a tint, never a repaint: the creature keeps its own colours */ } }); } };
  place(); return B;
}
