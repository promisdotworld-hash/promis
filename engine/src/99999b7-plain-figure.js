/* ---------- a plain person of the place (front L1) ----------
   Until a world's own people are made, a person whose look the library cannot honestly give (a water seller in a canyon, a miller, a dock
   engineer) is drawn by the engine itself: a simple figure dressed as people of that place dress (a long robe and head wrap in a desert, a
   tunic and hood in an old village, a jumpsuit on a station, a kimono and sash in a temple town, a coat in a city, furs in the snow, a vest and
   bandana in a harbour), in quiet colours of its own, never an anime hero or a ninja standing in for a nomad. No model is recoloured: every
   part is the engine's own geometry. It walks with a swing of arms and legs at the pace it moves, breathes, turns its head and flinches. */
const PK_PLAIN_DRESS = {
  desert: { robe: ["#c9b28a", "#b07a4f", "#e6dcc6", "#8f6b4a"], sash: ["#9b3b2a", "#2f5d73", "#6b7a3a"], wrap: true, long: true },
  medieval: { robe: ["#6b5a3e", "#4f6b4a", "#7a4a3a", "#5a5f6b"], sash: ["#3b2a1e", "#8a6a3a"], hood: true },
  space: { robe: ["#d8dde3", "#5f6f80", "#e0a040", "#3f4a58"], sash: ["#2a2f36", "#c84a3a"], suit: true },
  japan: { robe: ["#2f3f5f", "#7a2f2f", "#d9cfc0", "#3f5a3f"], sash: ["#c8a24a", "#1e1e24", "#a83a3a"], long: true, knot: true },
  city: { robe: ["#2a2d33", "#4a3f5f", "#5f4a3a", "#2f4a4f"], sash: ["#d84a8a", "#3ad8c8", "#e0c040"], coat: true },
  snow: { robe: ["#6b5240", "#8a7a6a", "#4a4440", "#7a5f4a"], sash: ["#d8d0c4", "#a84a3a"], fur: true },
  harbour: { robe: ["#3f4f6b", "#e6e0d0", "#6b4a3a", "#2f5f5f"], sash: ["#b83a3a", "#d8b04a"], bandana: true },
  village: { robe: ["#7a6a4f", "#5a6b4f", "#8a5a4a", "#6b6a72"], sash: ["#4a3a2a", "#a0804a"] },
};
const PK_PLAIN_SKIN = ["#f1d1b5", "#d9a77f", "#b07a52", "#8a5a3a", "#6b4630"];
/** Which way people dress in a place, from its words. */
function pkPlainCulture(t) {
  const s = String(t || "").toLowerCase();
  if (/desert|dune|oasis|canyon|caravan|sand|mesa|nomad|bazaar|öken|kanjon/.test(s)) return "desert";
  if (/space|station|orbit|starship|moon|mars|colony|rymd|dock engineer|pilot/.test(s)) return "space";
  if (/samurai|ninja|shogun|temple|shrine|dojo|cherry|kimono|tempel/.test(s)) return "japan";
  if (/neon|cyber|city|street|metro|highway|courier|noodle|stad/.test(s)) return "city";
  if (/snow|ice|frost|winter|frozen|viking|fjord|arctic|tundra|snö|vinter/.test(s)) return "snow";
  if (/pirate|harbou?r|port|ship|sailor|fish|cove|sea\b|island|pirat|hamn/.test(s)) return "harbour";
  if (/medieval|castle|knight|kingdom|mill|keep|abbey|monk|medeltid/.test(s)) return "medieval";
  return "village";
}
function pkPlainFigure(o = {}) {
  const h = Math.max(1.2, Math.min(2.3, +o.height || 1.75)), k = PK_PLAIN_DRESS[o.culture] ? o.culture : pkPlainCulture(o.culture || o.words || ""), D = PK_PLAIN_DRESS[k];
  let seed = 0; for (const c of String(o.id || o.name || "p")) seed = (seed * 31 + c.charCodeAt(0)) >>> 0; const at = (l, i) => l[(seed >>> (i * 3)) % l.length];
  const mat = (c, r = 0.85) => new THREE.MeshStandardMaterial({ color: new THREE.Color(c), roughness: r, metalness: 0 });
  const robe = mat(at(D.robe, 0)), sash = mat(at(D.sash, 1)), skin = mat(at(PK_PLAIN_SKIN, 2), 0.7), dark = mat("#2a2420", 0.9), cloth2 = mat(at(D.robe, 4));
  const s = h / 1.75, group = new THREE.Group(), body = new THREE.Group(); group.add(body); body.scale.setScalar(s);
  const mesh = (g, m, x, y, z) => { const q = new THREE.Mesh(g, m); q.position.set(x, y, z); q.castShadow = true; q.receiveShadow = true; return q; };
  /* legs from the hip, each a pivot so it can swing */
  const legs = [-0.1, 0.1].map((x) => { const p = new THREE.Group(); p.position.set(x, 0.86, 0); const leg = mesh(new THREE.CylinderGeometry(0.075, 0.065, 0.8, 8), D.long || D.suit ? (D.suit ? robe : dark) : dark, 0, -0.42, 0); const foot = mesh(new THREE.BoxGeometry(0.11, 0.07, 0.22), dark, 0, -0.83, 0.04); p.add(leg, foot); body.add(p); return p; });
  /* the garment: a long robe or kimono to the shin, a tunic to the knee, a coat, a jumpsuit, furs */
  const len = D.long ? 0.95 : D.coat ? 0.78 : D.suit ? 0.62 : D.fur ? 0.8 : 0.66, bot = D.long ? 0.52 : 0.62;
  const torso = mesh(new THREE.CylinderGeometry(D.fur ? 0.22 : 0.17, D.long ? 0.3 : D.fur ? 0.27 : 0.22, len, 12), robe, 0, 1.5 - len / 2, 0); body.add(torso);
  const belt = mesh(new THREE.CylinderGeometry(0.205, 0.215, D.knot ? 0.12 : 0.06, 12), sash, 0, 1.06, 0); body.add(belt);
  if (D.knot) body.add(mesh(new THREE.BoxGeometry(0.16, 0.1, 0.08), sash, 0, 1.06, -0.2));
  if (D.coat) { const lap = mesh(new THREE.BoxGeometry(0.06, 0.5, 0.02), cloth2, 0, 1.25, 0.19); body.add(lap); }
  if (D.suit) body.add(mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.05, 10), sash, 0, 1.5, 0));
  if (D.fur) body.add(mesh(new THREE.TorusGeometry(0.17, 0.06, 6, 12), mat("#d8d0c4", 1), 0, 1.47, 0).rotateX(Math.PI / 2));
  /* arms from the shoulder */
  const arms = [-1, 1].map((sd) => { const p = new THREE.Group(); p.position.set(sd * 0.23, 1.44, 0); const arm = mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.56, 8), robe, 0, -0.28, 0); const hand = mesh(new THREE.SphereGeometry(0.055, 8, 6), skin, 0, -0.6, 0); p.add(arm, hand); p.rotation.z = sd * 0.08; body.add(p); return p; });
  /* the head: a face toward +z, then what the place puts on it */
  const headG = new THREE.Group(); headG.position.set(0, 1.62, 0); body.add(headG);
  headG.add(mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.09, 8), skin, 0, -0.07, 0), mesh(new THREE.SphereGeometry(0.115, 14, 10), skin, 0, 0.05, 0));
  for (const x of [-0.04, 0.04]) headG.add(mesh(new THREE.SphereGeometry(0.014, 6, 4), dark, x, 0.07, 0.105));
  if (D.wrap) { headG.add(mesh(new THREE.SphereGeometry(0.128, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), sash, 0, 0.06, -0.005)); headG.add(mesh(new THREE.BoxGeometry(0.06, 0.22, 0.03), sash, 0.09, -0.06, -0.08)); }
  else if (D.hood) headG.add(mesh(new THREE.SphereGeometry(0.14, 14, 10, Math.PI * 0.15, Math.PI * 1.7), cloth2, 0, 0.05, -0.02));
  else if (D.bandana) headG.add(mesh(new THREE.SphereGeometry(0.122, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.42), sash, 0, 0.06, 0));
  else if (D.fur) headG.add(mesh(new THREE.CylinderGeometry(0.12, 0.13, 0.12, 12), mat("#5a4636", 1), 0, 0.15, 0));
  else if (D.suit) headG.add(mesh(new THREE.SphereGeometry(0.12, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.45), dark, 0, 0.065, -0.01));
  else headG.add(mesh(new THREE.SphereGeometry(0.12, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.45), at([dark, mat("#6b4a2a"), mat("#a88a5a")], 5), 0, 0.07, -0.01));
  let ph = (seed % 100) / 16, t = 0, flinch = 0, look = 0, lookT = 2 + (seed % 5); const mo = typeof pkMotionPlayer === "function" ? pkMotionPlayer() : null, PF = { arms, legs, body }; /* front MOTION: the plain figure plays every motion too */
  return { group, plain: true, culture: k, height: h,
    /** speed in the same units the library's figures take (0 still, about 0.55 a walk) */
    animate(dt, speed, x) { t += dt; const v = Math.max(0, +speed || 0), sw = Math.min(1, v * 1.6); ph += dt * (2.2 + v * 7);
      const a = Math.sin(ph) * 0.55 * sw; legs[0].rotation.x = a; legs[1].rotation.x = -a; arms[0].rotation.x = -a * 0.8; arms[1].rotation.x = a * 0.8;
      body.position.y = Math.abs(Math.cos(ph)) * 0.035 * sw + Math.sin(t * 1.7) * 0.004; torso.scale.x = torso.scale.z = 1 + Math.sin(t * 1.7) * 0.012 * (1 - sw);
      if ((lookT -= dt) <= 0) { lookT = 2.5 + ((seed + t * 10) % 4); look = sw > 0.2 ? 0 : (((seed + Math.floor(t)) % 7) - 3) * 0.18; } headG.rotation.y += (look - headG.rotation.y) * Math.min(1, dt * 3);
      if (flinch > 0) { flinch = Math.max(0, flinch - dt); body.rotation.x = -Math.sin(flinch * 9) * 0.25 * flinch; } else body.rotation.x = 0;
      if (mo) { const ch = mo.step(dt, { state: (x && x.motionState) || (x && x.drive ? "drive" : null), gait: x && x.gait, steer: x && x.steer, air: !!(x && x.air), vy: (x && x.vy) || 0 }); this.motionNow = mo.cur; this.motionState = mo.state; this.motionCh = ch; pkMotionApplyPlain(PF, ch, 1, h); } },
    /** front MOTION: plays a named motion (engine/src/3m-motion.js); o.hitAt (seconds) lays its blow on the hit window */
    motion(name, o = {}) { return !!mo && mo.play(name, o); },
    act(name) { if (/hurt|hit/.test(String(name))) flinch = 0.5; else if (mo && typeof PK_MOTION !== "undefined" && PK_MOTION[name]) mo.play(name); },
  };
}
