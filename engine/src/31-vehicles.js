/* Vehicles built in the engine, for games that ask for a kind of vehicle and have no model of their own: a kart, a formula car, a
   dune buggy, a muscle car, a hover racer and a motorbike. They cost nothing to make, take the game's colours and drive like any other
   car. Each faces +z, sits on the ground at y 0, and names its wheels front first so the front ones steer. */
function vehicleKind(kind, color) {
  const g = new THREE.Group(), wheels = [], paint = new THREE.MeshStandardMaterial({ color, roughness: 0.38, metalness: 0.05 }), trim = new THREE.MeshStandardMaterial({ color: "#1c1e24", roughness: 0.7 }),
    chrome = new THREE.MeshStandardMaterial({ color: "#d4d8de", roughness: 0.25, metalness: 0.1 }), glass = new THREE.MeshStandardMaterial({ color: "#1d2a38", roughness: 0.15, transparent: true, opacity: 0.85 }),
    rubber = new THREE.MeshStandardMaterial({ color: "#16171a", roughness: 0.92 }), accent = new THREE.MeshStandardMaterial({ color: "#f4f4f2", roughness: 0.4 }),
    lamp = new THREE.MeshBasicMaterial({ color: "#fff3c4", toneMapped: false }), tail = new THREE.MeshBasicMaterial({ color: "#ff3b3b", toneMapped: false });
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.scale.set(sx, sy, sz); m.castShadow = true; g.add(m); return m; };
  const box = (w, h, d, x, y, z, mat, rx = 0) => add(new THREE.BoxGeometry(w, h, d), mat, x, y, z, rx);
  const pill = (r, len, x, y, z, mat, sx = 1, sy = 1, sz = 1) => add(new THREE.CapsuleGeometry(r, len, 6, 14), mat, x, y, z, Math.PI / 2, 0, 0, sx, sy, sz); /* a capsule lying along the car */
  const rod = (r, len, x, y, z, rx, ry, rz, mat) => add(new THREE.CylinderGeometry(r, r, len, 8), mat, x, y, z, rx, ry, rz);
  const wheel = (x, y, z, r, w, knobby) => { const hub = new THREE.Group(); hub.position.set(x, y, z); const t = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 20), rubber); t.rotation.z = Math.PI / 2; t.castShadow = true; hub.add(t);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.62, r * 0.62, w * 1.04, 14), chrome); rim.rotation.z = Math.PI / 2; hub.add(rim); const cap = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.22, r * 0.22, w * 1.1, 8), accent); cap.rotation.z = Math.PI / 2; hub.add(cap);
    if (knobby) for (let i = 0; i < 10; i++) { const k = new THREE.Mesh(new THREE.BoxGeometry(w * 1.02, r * 0.16, r * 0.22), rubber), a = (i / 10) * Math.PI * 2; k.position.set(0, Math.cos(a) * r, Math.sin(a) * r); k.rotation.x = -a; hub.add(k); }
    g.add(hub); wheels.push(hub); return hub; };
  const lights = (y, zf, zb, xs) => { for (const sx of [xs, -xs]) { box(0.22, 0.1, 0.04, sx, y, zf, lamp); box(0.22, 0.08, 0.04, sx, y, zb, tail); } };
  if (kind === "kart") {
    box(1.25, 0.1, 2.0, 0, 0.22, 0, trim); pill(0.16, 1.5, 0.62, 0.32, 0, paint, 1, 1, 1); pill(0.16, 1.5, -0.62, 0.32, 0, paint); box(1.1, 0.16, 0.3, 0, 0.3, 1.05, paint); box(1.3, 0.12, 0.22, 0, 0.26, -1.06, trim);
    box(0.5, 0.5, 0.12, 0, 0.55, -0.32, paint, -0.25); box(0.5, 0.12, 0.42, 0, 0.36, -0.1, trim); add(new THREE.TorusGeometry(0.15, 0.025, 6, 16), trim, 0, 0.62, 0.32, -1.0); rod(0.025, 0.4, 0, 0.47, 0.42, -0.7, 0, 0, trim);
    box(0.42, 0.3, 0.36, 0, 0.42, -0.78, chrome); rod(0.05, 0.3, 0.16, 0.4, -1.0, Math.PI / 2, 0, 0, chrome); wheel(0.68, 0.24, 0.72, 0.24, 0.2); wheel(-0.68, 0.24, 0.72, 0.24, 0.2); wheel(0.7, 0.27, -0.72, 0.27, 0.3); wheel(-0.7, 0.27, -0.72, 0.27, 0.3);
  } else if (kind === "formula") {
    pill(0.32, 2.6, 0, 0.42, 0.1, paint, 0.85, 0.7, 1); add(new THREE.ConeGeometry(0.22, 1.0, 12), paint, 0, 0.34, 1.95, Math.PI / 2, 0, 0, 1, 1, 0.6); box(1.9, 0.05, 0.42, 0, 0.18, 2.25, accent); box(0.06, 0.2, 0.42, 0.95, 0.24, 2.25, accent); box(0.06, 0.2, 0.42, -0.95, 0.24, 2.25, accent);
    pill(0.22, 1.1, 0.5, 0.36, -0.35, paint, 1, 0.8, 1); pill(0.22, 1.1, -0.5, 0.36, -0.35, paint, 1, 0.8, 1); box(0.36, 0.08, 0.6, 0, 0.62, 0.05, trim); add(new THREE.TorusGeometry(0.3, 0.035, 6, 20, Math.PI), trim, 0, 0.66, 0.15, -0.35);
    box(1.4, 0.06, 0.4, 0, 1.02, -1.55, accent); rod(0.04, 0.5, 0.35, 0.78, -1.5, 0, 0, 0, trim); rod(0.04, 0.5, -0.35, 0.78, -1.5, 0, 0, 0, trim); box(0.06, 0.32, 0.45, 0.7, 0.92, -1.55, accent); box(0.06, 0.32, 0.45, -0.7, 0.92, -1.55, accent);
    wheel(0.9, 0.34, 1.35, 0.34, 0.32); wheel(-0.9, 0.34, 1.35, 0.34, 0.32); wheel(0.92, 0.38, -1.15, 0.38, 0.44); wheel(-0.92, 0.38, -1.15, 0.38, 0.44); box(0.3, 0.06, 0.04, 0, 0.36, -1.92, tail);
  } else if (kind === "buggy") {
    box(1.5, 0.2, 2.6, 0, 0.7, 0, trim); box(1.4, 0.3, 1.0, 0, 0.92, 1.0, paint); box(1.3, 0.25, 0.7, 0, 0.9, -1.0, paint); box(0.5, 0.4, 0.5, 0, 0.98, -0.25, trim);
    for (const sx of [0.66, -0.66]) { rod(0.05, 1.1, sx, 1.4, 0.35, 0.35, 0, 0, chrome); rod(0.05, 1.1, sx, 1.4, -0.65, -0.35, 0, 0, chrome); rod(0.05, 0.9, sx, 1.88, -0.15, Math.PI / 2, 0, 0, chrome); }
    rod(0.05, 1.32, 0, 1.88, 0.3, 0, 0, Math.PI / 2, chrome); rod(0.05, 1.32, 0, 1.88, -0.6, 0, 0, Math.PI / 2, chrome); box(1.0, 0.12, 0.14, 0, 1.96, 0.3, trim); for (const sx of [0.3, 0.1, -0.1, -0.3]) box(0.14, 0.12, 0.06, sx, 1.96, 0.38, lamp);
    const spare = wheel(0, 1.1, -1.45, 0.38, 0.26, true); wheels.pop(); spare.rotation.y = Math.PI / 2; wheel(0.92, 0.48, 0.95, 0.48, 0.4, true); wheel(-0.92, 0.48, 0.95, 0.48, 0.4, true); wheel(0.92, 0.48, -0.95, 0.48, 0.4, true); wheel(-0.92, 0.48, -0.95, 0.48, 0.4, true);
  } else if (kind === "truck") { /* a boxy pickup truck: a tall cab, a flat bed with sides, big wheels */
    box(1.7, 0.3, 5.0, 0, 0.72, 0, trim); box(1.9, 0.6, 1.5, 0, 1.15, 1.75, paint); box(1.9, 0.9, 1.5, 0, 1.6, 0.55, paint); for (const sx of [1, -1]) for (const z of [1.6, -1.45]) { const f = add(new THREE.CylinderGeometry(0.6, 0.6, 0.44, 18, 1, true, 0, Math.PI), paint, sx * 1.12, 0.52, z, 0, 0, Math.PI / 2); f.material.side = THREE.DoubleSide; } /* the wheels stand clear of the body under their fenders */ box(1.85, 0.5, 0.06, 0, 1.75, 1.31, glass, -0.12); box(0.06, 0.45, 1.1, 0.99, 1.7, 0.55, glass); box(0.06, 0.45, 1.1, -0.99, 1.7, 0.55, glass);
    box(2.0, 0.12, 2.1, 0, 0.88, -1.2, paint); box(0.08, 0.5, 2.1, 0.96, 1.15, -1.2, paint); box(0.08, 0.5, 2.1, -0.96, 1.15, -1.2, paint); box(2.0, 0.5, 0.08, 0, 1.15, -2.25, paint); box(2.04, 0.2, 0.2, 0, 0.62, 2.55, chrome); box(1.2, 0.3, 0.06, 0, 1.12, 2.52, trim);
    lights(1.0, 2.53, -2.3, 0.78); wheel(1.12, 0.5, 1.6, 0.5, 0.38); wheel(-1.12, 0.5, 1.6, 0.5, 0.38); wheel(1.12, 0.5, -1.45, 0.5, 0.38); wheel(-1.12, 0.5, -1.45, 0.5, 0.38);
  } else if (kind === "jeep") { /* an open jeep: a narrow tub between four big wheels standing clear of it under round-topped fenders, low doors, a roll bar, the spare upright on the tail */
    box(1.56, 0.5, 3.4, 0, 0.88, 0, paint); box(1.5, 0.26, 1.15, 0, 1.2, 1.2, paint, -0.05); box(1.52, 0.04, 0.04, 0, 1.33, 1.78, trim); box(1.0, 0.18, 0.05, 0, 1.06, 1.72, trim); /* the hood and the grille */
    box(1.5, 0.48, 0.05, 0, 1.55, 0.6, glass, -0.2); box(1.55, 0.06, 0.06, 0, 1.79, 0.56, trim);
    for (const sx of [0.74, -0.74]) rod(0.045, 0.85, sx, 1.55, -0.4, 0, 0, 0, chrome); rod(0.045, 1.48, 0, 1.97, -0.4, 0, 0, Math.PI / 2, chrome);
    box(0.48, 0.32, 0.5, 0.38, 1.27, -0.2, trim); box(0.48, 0.32, 0.5, -0.38, 1.27, -0.2, trim); box(1.24, 0.32, 0.5, 0, 1.27, -1.05, trim);
    for (const sx of [1, -1]) for (const z of [1.22, -1.18]) { const f = add(new THREE.CylinderGeometry(0.56, 0.56, 0.4, 18, 1, true, 0, Math.PI), paint, sx * 1.0, 0.5, z, 0, 0, Math.PI / 2); f.material = paint; f.material.side = THREE.DoubleSide; } /* fenders: half rings over each wheel */
    box(1.7, 0.1, 3.5, 0, 0.6, 0, trim); lights(0.95, 1.74, -1.72, 0.58);
    const sp = wheel(0, 1.0, -1.93, 0.42, 0.26, true); wheels.pop(); sp.rotation.y = Math.PI / 2; box(0.2, 0.2, 0.12, 0, 1.0, -1.76, trim); /* the spare on its bracket, against the tail */
    wheel(1.0, 0.46, 1.22, 0.46, 0.34, true); wheel(-1.0, 0.46, 1.22, 0.46, 0.34, true); wheel(1.0, 0.46, -1.18, 0.46, 0.34, true); wheel(-1.0, 0.46, -1.18, 0.46, 0.34, true);
  } else if (kind === "hover") {
    pill(0.45, 2.4, 0, 0.75, 0, paint, 1.4, 0.55, 1); pill(0.28, 0.9, 0, 1.0, -0.1, glass, 1, 0.8, 1); box(2.0, 0.06, 0.6, 0, 0.66, -1.2, accent); box(0.06, 0.5, 0.6, 0.98, 0.86, -1.25, accent); box(0.06, 0.5, 0.6, -0.98, 0.86, -1.25, accent);
    const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).offsetHSL(0.45, 0.2, 0.25), toneMapped: false }); for (const [x, z] of [[0.6, 0.9], [-0.6, 0.9], [0.6, -0.9], [-0.6, -0.9]]) { const p = add(new THREE.CylinderGeometry(0.28, 0.34, 0.12, 16), trim, x, 0.42, z); const r = new THREE.Mesh(new THREE.CircleGeometry(0.24, 16), glow); r.rotation.x = Math.PI / 2; r.position.y = -0.07; p.add(r); }
    box(0.5, 0.12, 0.05, 0, 0.72, 1.62, lamp); box(0.9, 0.08, 0.05, 0, 0.8, -1.55, glow);
  } else if (kind === "bike") {
    pill(0.17, 0.7, 0, 0.92, 0.18, paint, 1, 1, 1); box(0.32, 0.12, 0.6, 0, 0.98, -0.36, trim); rod(0.05, 1.1, 0, 0.75, 0.55, 0.45, 0, 0, chrome); rod(0.04, 0.7, 0, 1.2, 0.72, 0, 0, Math.PI / 2, trim);
    box(0.3, 0.3, 0.5, 0, 0.6, 0.05, chrome); rod(0.045, 1.0, 0, 0.55, -0.45, Math.PI / 2 - 0.25, 0, 0, chrome); box(0.18, 0.08, 0.05, 0, 1.02, 0.92, lamp); box(0.14, 0.06, 0.04, 0, 0.9, -0.82, tail);
    wheel(0, 0.36, 0.92, 0.36, 0.13); wheel(0, 0.38, -0.82, 0.38, 0.17);
  } else { /* the muscle car */
    box(1.84, 0.45, 4.2, 0, 0.62, 0, paint); box(1.8, 0.22, 1.6, 0, 0.92, 1.2, paint, -0.05); box(1.6, 0.45, 1.9, 0, 1.08, -0.3, glass); box(1.62, 0.07, 1.7, 0, 1.33, -0.35, paint);
    box(0.28, 0.02, 4.22, 0.2, 0.86, 0, accent); box(0.28, 0.02, 4.22, -0.2, 0.86, 0, accent); box(1.7, 0.06, 0.32, 0, 1.06, -2.0, trim); rod(0.03, 0.22, 0.6, 0.94, -1.95, 0, 0, 0, trim); rod(0.03, 0.22, -0.6, 0.94, -1.95, 0, 0, 0, trim);
    box(1.9, 0.14, 4.3, 0, 0.34, 0, trim); box(0.6, 0.16, 0.5, 0, 0.98, 1.25, trim); lights(0.66, 2.11, -2.11, 0.62); wheel(0.92, 0.36, 1.35, 0.36, 0.3); wheel(-0.92, 0.36, 1.35, 0.36, 0.3); wheel(0.94, 0.4, -1.35, 0.4, 0.38); wheel(-0.94, 0.4, -1.35, 0.4, 0.38);
  }
  return { group: g, wheels, hover: kind === "hover" };
}
const VEHICLE_KINDS = ["kart", "formula", "buggy", "muscle", "hover", "bike", "truck", "jeep"];
