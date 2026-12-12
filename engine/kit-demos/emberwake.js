// Emberwake: ride a dragon over the Vale and light its seven beacons before the dark. Every beacon you light brings the night closer,
// until the whole valley glows under the stars. Written with the Promis Kit: the cinematic look with a moving hour, shaped and painted
// land, instanced forests, kit.flyer for the dragon, and models made for earlier Promis worlds.
import { kit } from "./promis-game.js";
const { THREE } = kit;
const stage = kit.stage({ mount: "#game", art: "cinematic", time: "day", sunDir: [-0.62, 0.55, 0.56], far: 3200, fogDensity: 0.00095, shadowSize: 120, fov: 62, bloom: 0.7, birds: true, clouds: 0.42 });
const { scene, camera } = stage, input = kit.input({ el: stage.el, lock: true, buttons: ["Mouse0", "Space"], labels: ["Fire", "Climb"] });
const ui = kit.hud(stage.el, { font: "'Cinzel', Georgia, serif", accent: "#ffb347", panel: "rgba(14,10,8,.55)" });
{ const l = document.createElement("link"); l.rel = "stylesheet"; l.href = "https://fonts.googleapis.com/css2?family=Cinzel:wght@500;700&display=swap"; document.head.appendChild(l); }
let seed = 4242; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), sm = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const vh = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
const vn = (x, z) => { const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz, ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz); return (vh(ix, iz) * (1 - ux) + vh(ix + 1, iz) * ux) * (1 - uz) + (vh(ix, iz + 1) * (1 - ux) + vh(ix + 1, iz + 1) * ux) * uz; };
const fbm = (x, z) => vn(x, z) * 0.55 + vn(x * 2.1 + 9, z * 2.1 + 4) * 0.3 + vn(x * 4.3 + 2, z * 4.3 + 7) * 0.15;

/* ---------- the Vale: a lake, a keep on its hill, a village on the shore, a ring of mountains ---------- */
const SIZE = 1500, LAKE = { x: -40, z: 160, r: 150 }, HILL = { x: 175, z: -95, h: 46 }, TOWN = { x: -62, z: -14, h: 6.5 }, MILL = { x: -165, z: -48 }, GROVE = { x: -250, z: -175 }, LIGHT = { x: 128, z: 214 };
const shape = (x, z, b) => { const r = Math.hypot(x, z), a = Math.atan2(z, x); let h = 10 + b + (fbm(x / 130, z / 130) - 0.5) * 16;
  h += Math.pow(sm(330, 720, r), 1.5) * 300 * (0.72 + 0.28 * Math.sin(a * 5 + 1.3) * Math.sin(a * 3 - 0.4));
  { const rg = 1 - Math.abs(2 * fbm(x / 85 + 3, z / 85 + 8) - 1), rg2 = 1 - Math.abs(2 * vn(x / 31 + 7, z / 31 + 2) - 1); h += sm(370, 540, r) * (rg * rg * 78 + rg2 * rg2 * 16); } /* the rim is crags and ridges, not round hills */
  const dl = Math.hypot(x - LAKE.x, (z - LAKE.z) * 1.2), kl = 1 - sm(LAKE.r * 0.62, LAKE.r, dl); h = h * (1 - kl) - 8 * kl;
  const dh = Math.hypot(x - HILL.x, z - HILL.z), kh = 1 - sm(36, 135, dh); h = Math.max(h, h * (1 - kh) + HILL.h * kh);
  const dt = Math.hypot(x - TOWN.x, z - TOWN.z), kt = 1 - sm(58, 96, dt); h = h * (1 - kt) + TOWN.h * kt;
  const dm = Math.hypot(x - MILL.x, z - MILL.z), km = 1 - sm(10, 46, dm); h = Math.max(h, h * (1 - km) + 20 * km);
  const dg = Math.hypot(x - GROVE.x, z - GROVE.z), kg = 1 - sm(40, 80, dg); h = h * (1 - kg) + 14 * kg;
  const dk = Math.hypot(x - LIGHT.x, z - LIGHT.z), kk = 1 - sm(10, 30, dk); h = Math.max(h, h * (1 - kk) + 9 * kk);
  return h; };
const ROADS = [[[TOWN.x, TOWN.z], [10, -40], [80, -70], [130, -40], [150, -62], [HILL.x - 8, HILL.z + 30]], [[TOWN.x, TOWN.z], [-110, -30], [MILL.x, MILL.z + 14]], [[TOWN.x, TOWN.z], [-58, 30]], [[-110, -30], [-170, -110], [GROVE.x + 30, GROVE.z + 20]], [[10, -40], [60, 60], [110, 150], [LIGHT.x - 6, LIGHT.z - 14]]];
const FIELDS = [[20, 20, 62, 40, 0.3, 0], [-10, -90, 70, 44, -0.2, 1], [-140, 30, 54, 60, 0.5, 2], [70, -150, 80, 46, 0.1, 0], [-200, -20, 50, 40, -0.4, 1], [95, 40, 46, 56, 0.9, 2]];
const roadDist = (x, z) => { let best = 1e9; for (const R of ROADS) for (let i = 0; i < R.length - 1; i++) { const [ax, az] = R[i], [bx, bz] = R[i + 1], dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)); best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t)); } return best; };
const inField = (x, z, pad = 0) => FIELDS.some(([fx, fz, w, d, a]) => { const c = Math.cos(a), s = Math.sin(a), lx = (x - fx) * c + (z - fz) * s, lz = -(x - fx) * s + (z - fz) * c; return Math.abs(lx) < w / 2 + pad && Math.abs(lz) < d / 2 + pad; });
const forest = (x, z) => fbm(x / 95 + 40, z / 95 + 12);

/* a picture of the whole Vale from above, painted once: meadows, flower drifts, forest floor, rock, snow, sand, fields and roads */
let H = () => 0;
const paintLand = () => { const N = 1024, hs = new Float32Array(N * N), cv = document.createElement("canvas"); cv.width = cv.height = N; const g = cv.getContext("2d"), img = g.createImageData(N, N), d = img.data, px = SIZE / N;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) hs[j * N + i] = H((i + 0.5) * px - SIZE / 2, (j + 0.5) * px - SIZE / 2);
  const mix = (o, c, k) => { o[0] += (c[0] - o[0]) * k; o[1] += (c[1] - o[1]) * k; o[2] += (c[2] - o[2]) * k; }, c = [0, 0, 0];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = (i + 0.5) * px - SIZE / 2, z = (j + 0.5) * px - SIZE / 2, y = hs[j * N + i], sl = Math.hypot(hs[j * N + Math.min(N - 1, i + 1)] - y, hs[Math.min(N - 1, j + 1) * N + i] - y) / px;
    const n = fbm(x / 60, z / 60), n2 = fbm(x / 14 + 5, z / 14 + 3); c[0] = 74 + n * 40; c[1] = 142 + n * 34; c[2] = 44 + n * 22; /* meadow */
    mix(c, [176, 168, 62], sm(0.6, 0.75, fbm(x / 45 + 80, z / 45)) * 0.55); mix(c, [150, 110, 160], sm(0.64, 0.74, fbm(x / 38 + 11, z / 38 + 60)) * 0.4); /* drifts of yellow and violet flowers */
    mix(c, [38, 84, 40], sm(0.47, 0.56, forest(x, z)) * 0.75); /* under the trees */
    { const strata = 0.92 + 0.09 * Math.sin(y * 0.33 + n * 9) + 0.06 * Math.sin(y * 1.1 + n2 * 7), rk = sm(0.45, 0.78, sl) * 0.9; mix(c, [134 * strata, 118 * strata, 96 * strata], rk); mix(c, [88, 80, 72], sm(0.85, 1.3, sl) * 0.6); mix(c, [70, 104, 52], sm(110, 170, y) * (1 - rk) * 0.5); } /* banded rock where it is steep, thin alpine grass on the shoulders */ /* rock where it is steep */
    mix(c, [238, 242, 248], sm(160, 215, y + n2 * 40) * (1 - sm(0.9, 1.4, sl) * 0.6)); /* snow high up */
    mix(c, [214, 196, 140], sm(2.4, 0.6, y)); mix(c, [120, 150, 130], sm(0.2, -3, y)); /* sand at the shore, weed under water */
    const k = (j * N + i) * 4, sh = 0.9 + n2 * 0.2; d[k] = c[0] * sh; d[k + 1] = c[1] * sh; d[k + 2] = c[2] * sh; d[k + 3] = 255; }
  g.putImageData(img, 0, 0);
  const BIG = (navigator.deviceMemory || 8) <= 4 || matchMedia("(pointer: coarse)").matches ? 2048 : 4096, big = document.createElement("canvas"); big.width = big.height = BIG; const b = big.getContext("2d"), S = BIG / SIZE, P = (x, z) => [(x + SIZE / 2) * S, (z + SIZE / 2) * S]; b.imageSmoothingQuality = "high"; b.drawImage(cv, 0, 0, BIG, BIG);
  for (const [fx, fz, w, dd, a, kind] of FIELDS) { b.save(); const [cx, cy] = P(fx, fz); b.translate(cx, cy); b.rotate(a); const W = w * S, D = dd * S, cols = [["#c9b458", "#b89f44"], ["#6da33a", "#5c9230"], ["#a8843f", "#96743a"]][kind]; const row = 1.5 * S; for (let r = 0; r < D; r += row) { b.fillStyle = cols[Math.round(r / row) % 2]; b.fillRect(-W / 2, -D / 2 + r, W, row + 0.5); } b.strokeStyle = "rgba(60,50,30,.55)"; b.lineWidth = 0.8 * S; b.strokeRect(-W / 2, -D / 2, W, D); b.restore(); }
  b.lineCap = b.lineJoin = "round"; for (const [col, wd] of [["rgba(96,78,52,.5)", 6.6], ["#b79c70", 4.4], ["#c9b084", 2.2]]) { b.strokeStyle = col; b.lineWidth = wd * S; for (const R of ROADS) { b.beginPath(); R.forEach(([x, z], i) => { const [u, v] = P(x, z); i ? b.lineTo(u, v) : b.moveTo(u, v); }); b.stroke(); } }
  { const [u, v] = P(TOWN.x, TOWN.z), gr = b.createRadialGradient(u, v, 3 * S, u, v, 25 * S); gr.addColorStop(0, "#b9ad98"); gr.addColorStop(0.7, "#a89c86"); gr.addColorStop(1, "rgba(168,156,134,0)"); b.fillStyle = gr; b.beginPath(); b.arc(u, v, 25 * S, 0, 7); b.fill(); }
  { const [u, v] = P(HILL.x, HILL.z), gr = b.createRadialGradient(u, v, 7 * S, u, v, 38 * S); gr.addColorStop(0, "#9b958a"); gr.addColorStop(0.8, "#8f897e"); gr.addColorStop(1, "rgba(143,137,126,0)"); b.fillStyle = gr; b.beginPath(); b.arc(u, v, 38 * S, 0, 7); b.fill(); }
  const tex = new THREE.CanvasTexture(big); tex.generateMipmaps = true; return tex; };
/* the land is made in two steps: its form first (so the painter can read its height), then the mesh with the picture on it */
const probe = kit.ground({ size: 10, segments: 1, relief: 6, seed: 3, shape }); H = probe.heightAt;
const land = kit.ground({ size: SIZE, segments: 300, relief: 6, seed: 3, shape, flatShading: false, grain: true, cloudShadows: 0.3, map: paintLand() }); scene.add(land); H = land.heightAt;
{ const w = new THREE.Mesh(new THREE.PlaneGeometry(SIZE, SIZE).rotateX(-Math.PI / 2)); w.position.y = 0; stage.water(w, "#236fae", 220, { depth: (x, z) => -H(x, z), size: SIZE, res: 768, shallow: "#5fd0c2" }); w.material.normalScale.set(0.16, 0.16); w.material.roughness = 0.12; scene.add(w); }

/* ---------- forests, rocks and everything built ---------- */
const spots = { pine: [[], [], []], leaf: [[], []], rock: [[], [], []] }, clear = (x, z) => Math.hypot(x - TOWN.x, z - TOWN.z) > 84 && Math.hypot(x - HILL.x, z - HILL.z) > 62 && Math.hypot(x - GROVE.x, z - GROVE.z) > 44 && Math.hypot(x - MILL.x, z - MILL.z) > 20 && roadDist(x, z) > 7 && !inField(x, z, 4);
for (let gz = -640; gz < 640; gz += 12) for (let gx = -640; gx < 640; gx += 12) { const x = gx + rnd() * 11, z = gz + rnd() * 11, y = H(x, z); if (y < 1.6 || y > 170 || !clear(x, z)) continue; const sl = Math.hypot(H(x + 2, z) - y, H(x, z + 2) - y) / 2, f = forest(x, z);
  if (sl > 0.62) { if (rnd() < 0.05 && Math.hypot(x, z) < 330) spots.rock[(rnd() * 3) | 0].push({ x, y: y - 1.2, z, ry: rnd() * 6.28, s: 1.6 + rnd() * 3.4 }); continue; }
  if (f > 0.53 + rnd() * 0.05) spots.pine[(rnd() * 3) | 0].push({ x, y: y - 0.3, z, ry: rnd() * 6.28, s: 0.75 + rnd() * 0.7, tint: new THREE.Color(0.74 + rnd() * 0.34, 0.84 + rnd() * 0.26, 0.66 + rnd() * 0.3) }); else if (f > 0.36 && rnd() < 0.09) spots.leaf[(rnd() * 2) | 0].push({ x, y: y - 0.3, z, ry: rnd() * 6.28, s: 0.8 + rnd() * 0.6, tint: rnd() < 0.16 ? new THREE.Color(1.35, 0.95, 0.5) : rnd() < 0.08 ? new THREE.Color(1.3, 0.7, 0.45) : new THREE.Color(0.85 + rnd() * 0.25, 0.9 + rnd() * 0.2, 0.75 + rnd() * 0.25) }); else if (rnd() < 0.012) spots.rock[(rnd() * 3) | 0].push({ x, y: y - 0.4, z, ry: rnd() * 6.28, s: 0.5 + rnd() }); }
const forests = await Promise.all([...spots.pine.map((s, i) => kit.scatter(`lib:nature/Pine_${i + 1}_LOD`, s, { height: 16 })), ...spots.leaf.map((s, i) => kit.scatter(`lib:nature/CommonTree_${i + 2}_LOD`, s, { height: 12 })), ...spots.rock.map((s, i) => kit.scatter(`lib:nature/Rock_Medium_${i + 1}`, s, { height: 3.2 }))]); forests.forEach((f) => scene.add(f));
const solids = [], put = async (ref, x, z, height, ry = 0, o = {}) => { const m = await kit.model(ref, { height }); m.position.set(x, (o.y ?? H(x, z)) - (o.sink ?? 0.25), z); m.rotation.y = ry; kit.surface(m, { scale: 0.6, strength: 0.75, moss: 0.3, grime: 0.8 }); scene.add(m); if (o.solid) solids.push({ x, z, r: o.solid, top: m.position.y + height, bottom: o.bottom }); return m; };
const SM = "./shattermoon/", SB = "./spirebreak/env/", SS = "./spellshot/", face = (x, z, tx, tz) => Math.atan2(tx - x, tz - z), built = [];
/* the village round its fountain */
built.push(put(SM + "fountain.glb", TOWN.x, TOWN.z, 5), put(SM + "bell-frame.glb", TOWN.x + 15, TOWN.z - 12, 8, 0.6), put(SM + "clock-gate.glb", TOWN.x + 44, TOWN.z - 20, 13, face(TOWN.x + 44, TOWN.z - 20, TOWN.x, TOWN.z)));
for (const [ref, dx, dz, hgt] of [["tavern", -30, -6, 15], ["general-store", 24, 14, 12], ["blacksmith", 30, -34, 11], ["potion-shop", -6, -34, 12.5], ["cottage", -24, 26, 10], ["cottage", 6, 34, 9.5], ["cottage", -48, -32, 10], ["cottage", -52, 10, 9], ["cottage", 44, 6, 9.5], ["cottage", 14, -52, 10], ["cottage", -30, -54, 9]]) built.push(put(SM + ref + ".glb", TOWN.x + dx, TOWN.z + dz, hgt, face(TOWN.x + dx, TOWN.z + dz, TOWN.x, TOWN.z), { solid: hgt * 0.45 }));
for (let i = 0; i < 5; i++) { const a = i * 1.257 + 0.5; built.push(put(SM + "market-stall.glb", TOWN.x + Math.cos(a) * 13, TOWN.z + Math.sin(a) * 13, 4.6, face(Math.cos(a), Math.sin(a), 0, 0))); }
built.push(put(SS + "maps/cabin.glb", TOWN.x - 70, TOWN.z - 4, 9, 1.2), put(SS + "world/dock.glb", -58, 40, 6.5, Math.PI, { y: 0.4, sink: 0 }), put(SS + "maps/boat.glb", -44, 78, 5, 0.7, { y: 0.2, sink: 0.4 }), put(SS + "maps/boat.glb", 30, 150, 5, 2.2, { y: 0.2, sink: 0.4 }));
built.push(put(SM + "windmill.glb", MILL.x, MILL.z, 24, 0.9, { solid: 7 }));
/* the keep on its hill */
built.push(put(SS + "world/keep.glb", HILL.x, HILL.z - 4, 34, Math.PI, { solid: 15 }), put(SS + "world/gatehouse.glb", HILL.x - 6, HILL.z + 30, 15, 0, { solid: 7 }));
for (const [dx, dz] of [[-27, -24], [27, -24], [-27, 22], [27, 22]]) built.push(put(SB + "tower-blue.glb", HILL.x + dx, HILL.z + dz, 27, 0, { solid: 5 }));
for (const [dx, dz, ry] of [[0, -27, Math.PI / 2], [-29, -1, 0], [29, -1, 0]]) built.push(put(SB + "wall.glb", HILL.x + dx, HILL.z + dz, 8.5, ry));
/* the lighthouse, the crystal grove, old stones in the meadows */
const lighthouse = await put(SS + "maps/lighthouse.glb", LIGHT.x, LIGHT.z, 36, 0, { solid: 5 });
built.push(put(SM + "moon-shrine.glb", GROVE.x, GROVE.z, 13, 0.4, { solid: 5 }));
const crystals = []; for (let i = 0; i < 11; i++) { const a = i * 0.571 + rnd(), r = 16 + rnd() * 22, x = GROVE.x + Math.cos(a) * r, z = GROVE.z + Math.sin(a) * r; crystals.push(put(SM + (i % 3 ? "crystals" : "crystals-lite") + ".glb", x, z, 5 + rnd() * 9, rnd() * 6.28, { sink: 0.6 })); }
for (const [dx, dz] of [[-26, 18], [24, 22], [4, -30]]) built.push(put(SB + "spire-blue.glb", GROVE.x + dx, GROVE.z + dz, 22, rnd() * 6, { solid: 5 }));
for (const [x, z, hgt, ry] of [[40, -230, 30, 0.5], [-250, 110, 30, 1.2], [300, 90, 32, -0.6]]) built.push(put(SM + "stone-arch.glb", x, z, hgt, ry));
for (const [x, z] of [[90, 100], [-120, -200], [240, -230], [-300, 0]]) built.push(put(SS + "maps/ruinarch.glb", x, z, 14, rnd() * 6), put(SS + "maps/obelisk.glb", x + 14, z + 6, 11, rnd() * 6));
/* islands that never came down */
const ISLES = [[70, 122, 30], [-215, 104, 70], [270, 138, 170], [-70, 146, -310]];
for (const [x, y, z] of ISLES) { built.push(put(SM + "island.glb", x, z, 44, rnd() * 6, { y: y - 34, sink: 0 }), put(SM + "tree-tall.glb", x + 6, z - 4, 13, rnd() * 6, { y: y + 2.5, sink: 0 }), put(SB + "pillar.glb", x - 7, z + 5, 9, 0, { y: y + 2.5, sink: 0 })); solids.push({ x, z, r: 19, top: y + 10, bottom: y - 34 }); }
await Promise.all(built); const crystalMeshes = await Promise.all(crystals);
stage.clouds({ count: 30, height: 300, band: 170, spread: 1150 });
/* the people of the village, out by the fountain and the stalls */
const folk = []; for (const [model, dx, dz] of [["lib:outfits/Male_Peasant", 6, 5], ["lib:outfits/Female_Peasant", -7, 3], ["lib:outfits/Male_Ranger", 11, -9], ["lib:outfits/Female_Ranger", -4, -11], ["lib:outfits/Female_Peasant", 16, 9], ["lib:outfits/Male_Peasant", -14, -4]]) { const c = await kit.character({ model, height: 1.8 }); c.group.position.set(TOWN.x + dx, H(TOWN.x + dx, TOWN.z + dz), TOWN.z + dz); c.group.rotation.y = face(dx, dz, 0, 0); scene.add(c.group); folk.push(c); }

/* ---------- light you can see: glows, pillars, flames, the lighthouse beam ---------- */
const glowTex = (() => { const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d"), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.25, "rgba(255,255,255,.55)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();
const glow = (x, y, z, color, size) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false, fog: false })); s.position.set(x, y, z); s.scale.setScalar(size); s.userData.size = size; scene.add(s); return s; };
const nightGlows = []; /* things that only shine after dark: lanterns, windows, crystals */
const lanternSpots = []; for (let i = 0; i < 9; i++) { const a = i * 0.698, r = i % 2 ? 22 : 30; lanternSpots.push({ x: TOWN.x + Math.cos(a) * r, z: TOWN.z + Math.sin(a) * r }); } for (const R of ROADS.slice(0, 2)) for (let i = 1; i < R.length; i++) lanternSpots.push({ x: R[i][0] + 4, z: R[i][1] + 3 });
scene.add(await kit.scatter(SM + "lantern.glb", lanternSpots.map((s) => ({ x: s.x, y: H(s.x, s.z) - 0.1, z: s.z, ry: rnd() * 6 })), { height: 4 }));
for (const s of lanternSpots) nightGlows.push(glow(s.x, H(s.x, s.z) + 3.3, s.z, "#ffb85c", 4.2));
for (const [dx, dz] of [[-30, -6], [24, 14], [30, -34], [-6, -34], [-24, 26], [6, 34], [-48, -32], [-52, 10], [44, 6], [14, -52], [-30, -54]]) nightGlows.push(glow(TOWN.x + dx * 0.86, TOWN.h + 3.2, TOWN.z + dz * 0.86, "#ffa040", 5.5));
for (const [dx, dz] of [[-27, -24], [27, -24], [-27, 22], [27, 22], [0, 0]]) nightGlows.push(glow(HILL.x + dx, HILL.h + (dx || dz ? 20 : 26), HILL.z + dz, "#ffb060", 8));
const crystalGlows = crystalMeshes.map((m) => { m.traverse((o) => { if (o.isMesh && o.material && "emissive" in o.material) { o.material = o.material.clone(); o.material.emissive = new THREE.Color("#3fd0ff"); o.material.emissiveMap = o.material.map; o.material.emissiveIntensity = 0; m.userData.mat = o.material; } }); return glow(m.position.x, m.position.y + 5, m.position.z, "#4fd8ff", 16); });
const townLights = [[TOWN.x, TOWN.h + 6, TOWN.z, 70], [TOWN.x - 30, TOWN.h + 5, TOWN.z - 6, 46], [HILL.x, HILL.h + 10, HILL.z + 16, 80], [GROVE.x, 22, GROVE.z, 70]].map(([x, y, z, d], i) => { const l = new THREE.PointLight(i === 3 ? "#58d6ff" : "#ffa552", 0, d, 1.5); l.position.set(x, y, z); scene.add(l); return l; });
const beam = new THREE.Group(); { const g = new THREE.ConeGeometry(9, 230, 20, 14, true).translate(0, -115, 0); { const p = g.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const k = Math.pow(Math.max(0, 1 + p.getY(i) / 230), 2.2); c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = k; } g.setAttribute("color", new THREE.BufferAttribute(c, 3)); } /* the beam thins to nothing as it leaves the lamp */ g.rotateZ(Math.PI / 2); const m = new THREE.MeshBasicMaterial({ color: "#fff3c4", vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false }); for (const s of [0, Math.PI]) { const c = new THREE.Mesh(g, m); c.rotation.y = s; beam.add(c); } beam.userData.mat = m; beam.position.set(LIGHT.x, H(LIGHT.x, LIGHT.z) + 31, LIGHT.z); scene.add(beam); }
const lampGlow = glow(LIGHT.x, H(LIGHT.x, LIGHT.z) + 31, LIGHT.z, "#fff0b8", 0.01);

/* ---------- the seven beacons ---------- */
const BEACONS = [["The Village Fire", TOWN.x + 15, TOWN.z + 16, null], ["The Keep", HILL.x - 6, HILL.z + 46, null], ["The Old Mill", MILL.x + 16, MILL.z + 8, null], ["The Crystal Grove", GROVE.x + 14, GROVE.z - 12, null], ["The Lighthouse", LIGHT.x - 14, LIGHT.z - 8, null], ["The Low Isle", ISLES[1][0] - 3, ISLES[1][2] - 6, ISLES[1][1] + 2.5], ["The High Isle", ISLES[3][0] - 2, ISLES[3][2] + 8, ISLES[3][1] + 2.5]];
const flameTex = (() => { const c = document.createElement("canvas"); c.width = 64; c.height = 128; const g = c.getContext("2d"), gr = g.createRadialGradient(32, 92, 2, 32, 76, 60); gr.addColorStop(0, "rgba(255,255,230,1)"); gr.addColorStop(0.3, "rgba(255,190,70,.9)"); gr.addColorStop(0.65, "rgba(255,90,20,.45)"); gr.addColorStop(1, "rgba(255,40,0,0)"); g.fillStyle = gr; g.beginPath(); g.ellipse(32, 74, 26, 54, 0, 0, 7); g.fill(); return new THREE.CanvasTexture(c); })();
const beacons = []; for (const [name, x, z, yy] of BEACONS) { const y = yy ?? H(x, z); await put(SB + "brazier.glb", x, z, 7.5, 0, { y, sink: 0.2 });
  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 420, 10, 1, true).translate(0, 210, 0), new THREE.MeshBasicMaterial({ color: "#9fd8ff", transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false })); pillar.position.set(x, y + 6, z); scene.add(pillar);
  const flame = new THREE.Sprite(new THREE.SpriteMaterial({ map: flameTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false, opacity: 0 })); flame.position.set(x, y + 11, z); flame.scale.set(9, 16, 1); scene.add(flame);
  const light = new THREE.PointLight("#ff9a3c", 0, 150, 1.4); light.position.set(x, y + 11, z); scene.add(light);
  beacons.push({ name, x, y: y + 8, z, lit: false, heat: 0, k: 0, pillar, flame, light, halo: glow(x, y + 11, z, "#ff9c40", 0.01), mark: null }); }

/* ---------- rings of ember to ride between them ---------- */
const rings = [[-250, 86, -270], [-170, 60, -170], [-110, 34, -70], [20, 40, -40], [110, 74, -70], [80, 46, 110], [0, 118, 60], [-150, 110, 80], [-120, 130, -200], [200, 120, 120]].map(([x, y, z], i, all) => { const n = all[(i + 1) % all.length], m = new THREE.Mesh(new THREE.TorusGeometry(8, 0.55, 10, 40), new THREE.MeshBasicMaterial({ color: "#ffc45a", transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false })); m.position.set(x, Math.max(y, H(x, z) + 16), z); m.lookAt(n[0], n[1], n[2]); scene.add(m); return { m, cool: 0 }; });

/* ---------- the dragon and her rider ---------- */
const dragon = await kit.character({ model: "./nextlevel/dragon-rigged.glb", height: 9 }), /* the ember drake: our own design, sculpted and textured for Promis, given wings, neck, legs and tail of bones by scripts/rig-wyrm.py */ rider = await kit.character({ model: "lib:outfits/Male_Ranger", height: 2.0 }); /* green and leather: he must read against her red hide */
/* kit.wings flies her bone by bone and keeps the rider in his seat; kit.flyer gives her weight in the turn, the stoop, the landing and the leap back into the air */
const wings = kit.wings(dragon, { tilt: 0.3, neck: 0.12, offset: [0, -2.6, -1.2], rider: rider.group, seatFlight: [0, 5.82, 1.25], seatGround: [0, 5.82, 1.25], mouthY: 0.3, mouthZ: 0.27 }); let riding = true, firing = false;
const mount = { group: new THREE.Group(), animate: (dt, m, s, c, x) => { dragon.animate(dt, 0, 0, 0, {}); if (riding) rider.animate(dt, 0, 0, 0, { drive: true }); const f = x.fly; wings.update(dt, { air: f.air, pitch: f.attitude, roll: f.roll, speed: f.speed, cruise: 24, brake: f.brake, effort: f.effort, nod: firing ? 0.1 : 0 }); } };
mount.group.add(dragon.group); scene.add(mount.group);
const fly = kit.flyer({ camera, input, character: mount, x: -330, y: 120, z: -350, yaw: Math.atan2(330, 350), speed: 24, fast: 44, slow: 12, ground: H, floor: 4, ceiling: 250, dist: 19, camHeight: 5.6, aimSide: 5, aimLift: 8.5, solids, water: 0,
  onLandAsk: (ok) => { if (ok) say("THE OLD KEEPER", "Easy. Let her find the ground.", 3); else say("THE OLD KEEPER", "No ground to set her down on there. Find a meadow."); },
  onLand: () => { kit.sfx("explode", { vol: 0.25, rate: 0.5 }); kit.burst(scene, fly.x, fly.y + 0.4, fly.z, "#c9b48a", 40, 9); }, onRise: () => {} });
/* on foot: the rider walks the Vale himself, and the dragon waits where she was left */
const phys = kit.physics({ gravity: 26 }); phys.add(land); for (const q of solids) if (q.bottom == null) { const gy = H(q.x, q.z); phys.add(q.x, gy - 1, q.z, q.r * 1.5, q.top - gy + 1, q.r * 1.5); }
const walk = kit.controller({ camera, physics: phys, input, character: rider, x: 0, y: 0, z: 0, view: "third", dist: 5.2, pitch: 0.2, speed: 5.2, sprint: 1.6 });
const emberLight = new THREE.PointLight("#ff8a4a", 0, 46, 1.6); mount.group.add(emberLight); emberLight.position.set(0, 3, 2); /* the dragon carries her own glow after dark */
const herd = []; for (let i = 0; i < 7; i++) { const b = await kit.character({ model: "./spirebreak/boar.glb", height: 1.7 }); scene.add(b.group); herd.push({ b, ph: i * 0.19 + rnd() * 0.05, off: (rnd() - 0.5) * 9 }); }

/* ---------- dragonfire ---------- */
const flame = kit.flame({ scene, count: 900, size: 1.3, speed: 124, drag: 0.5, life: 1.05, rate: 640, spread: 0.05, reach: 110, lightPower: 1500, gain: 1.0 }); /* long and narrow, so it reads as a jet from behind her as well as from the side */
const mouth = new THREE.Vector3(), mdir = new THREE.Vector3(), tmp = new THREE.Vector3();

/* ---------- words on the screen ---------- */
const css = document.createElement("style"); css.textContent = `#ew{position:absolute;inset:0;pointer-events:none;font-family:'Cinzel',Georgia,serif;color:#fff3dc;text-shadow:0 2px 10px rgba(0,0,0,.7)}
#ew .obj{position:absolute;left:22px;top:18px;padding:10px 16px 12px;background:linear-gradient(90deg,rgba(16,10,6,.62),rgba(16,10,6,0));border-left:2px solid #ffb347}#ew .obj small{display:block;font-size:11px;letter-spacing:.28em;color:#ffb347}#ew .obj b{font-size:20px;letter-spacing:.06em}#ew .pips{margin-top:6px;display:flex;gap:6px}#ew .pips i{width:15px;height:15px;transform:rotate(45deg);border:1.5px solid #ffcf87;background:rgba(0,0,0,.35)}#ew .pips i.on{background:#ffb347;box-shadow:0 0 12px #ff8a1c}
#ew .sub{position:absolute;left:50%;bottom:9%;transform:translateX(-50%);max-width:min(720px,84vw);text-align:center;font-size:19px;letter-spacing:.04em;opacity:0;transition:opacity .8s}#ew .sub small{display:block;font-size:11px;letter-spacing:.3em;color:#ffb347;margin-bottom:4px}
#ew .mk{position:absolute;transform:translate(-50%,-50%);text-align:center;font-size:11px;letter-spacing:.14em;white-space:nowrap}#ew .mk i{display:block;margin:0 auto 5px;width:13px;height:13px;transform:rotate(45deg);border:1.5px solid #bfe6ff;background:rgba(120,200,255,.25);box-shadow:0 0 10px rgba(140,210,255,.8)}
#ew .key{position:absolute;left:50%;bottom:20%;transform:translateX(-50%);padding:9px 18px;background:rgba(16,10,6,.55);border:1px solid rgba(255,179,71,.5);border-radius:4px;font-size:14px;letter-spacing:.12em;opacity:0;transition:opacity .35s;white-space:nowrap}#ew .key b{display:inline-block;min-width:22px;padding:2px 7px;margin-right:6px;border:1px solid #ffcf87;border-radius:3px;color:#ffcf87;text-align:center}
#ew .dial{position:absolute;right:22px;bottom:18px;text-align:right;font-size:11px;letter-spacing:.24em;color:#ffcf87}#ew .dial b{display:block;font-size:26px;letter-spacing:.04em;color:#fff3dc}`; document.head.appendChild(css);
const hud = document.createElement("div"); hud.id = "ew"; hud.innerHTML = `<div class="obj"><small>THE VALE OF EMBERWAKE</small><b>Light the seven beacons</b><div class="pips">${"<i></i>".repeat(7)}</div></div><div class="sub"></div><div class="key"></div><div class="dial"><span></span><b></b></div>`; stage.el.appendChild(hud);
const pips = [...hud.querySelectorAll(".pips i")], subEl = hud.querySelector(".sub"), keyEl = hud.querySelector(".key"), dial = hud.querySelector(".dial"); for (const b of beacons) { b.mark = document.createElement("div"); b.mark.className = "mk"; hud.appendChild(b.mark); }
let subT = 0; const say = (who, text, secs = 5.5) => { subEl.innerHTML = `<small>${who}</small>${text}`; subEl.style.opacity = 1; subT = secs; };
const LINES = ["One fire. The Vale remembers.", "Two. They will see it from the passes.", "Three. The sun is going, rider. Fly.", "Four. The grove answers in its own light.", "Five. Dusk. Hold your course.", "Six. One more, before the dark has it all.", "Seven. Look down. That is what you kept alive."];

/* ---------- the flight ---------- */
const kindle = (b) => { if (b.lit) return; b.lit = true; lit++; pips[lit - 1].classList.add("on"); wantHour = 0.86 - 0.79 * (lit / 7); kit.sfx("explode", { vol: 0.5, rate: 0.7 }); kit.sfx("chest", { vol: 0.6 }); kit.burst(scene, b.x, b.y + 3, b.z, "#ffb347", 60, 22); say(b.name.toUpperCase(), LINES[lit - 1], 6.5); b.pillar.material.color.set("#ffc866"); if (lit === 7) setTimeout(() => say("EMBERWAKE", "All seven burn. The night is yours to fly."), 7000); };
const here = new THREE.Vector3(); let ask = "", asked = "";
let started = false, lit = 0, hour = 0.86, wantHour = 0.86, boost = 0, t = 0, fireT = 0, edgeT = 0; stage.daylight(hour);
ui.screen({ title: "Emberwake", text: "The seven beacons of the Vale have gone cold, and the sun is going. Take the dragon up and light them all.", html: "<p style='opacity:.85;letter-spacing:.06em'>Mouse to steer · W spur · S rein in · Space climb · Hold click to breathe fire · F land, then E to walk</p>", button: "Take wing" }).then(() => { started = true; kit.music("adventure", 0.3); say("THE OLD KEEPER", "Seven fires kept this valley through every night. Start with the village, below the lake."); });
stage.loop((dt) => { t += dt;
  /* in the saddle or on foot */
  if (riding) { fly.update(dt, { frozen: !started, aim: firing ? 1 : 0 }); stage.focus(mount.group.position); here.set(fly.x, fly.y, fly.z);
    if (started && fly.mode === "ground" && input.hit("KeyE")) { riding = false; wings.riding = false; scene.add(rider.group); rider.group.rotation.set(0, 0, 0); const sx = fly.x - Math.cos(fly.heading) * 7 + Math.sin(fly.heading) * 4, sz = fly.z + Math.sin(fly.heading) * 7 + Math.cos(fly.heading) * 4; walk.place(sx, H(sx, sz) + 0.3, sz, fly.heading); /* he steps down on her left, clear of her tail */ kit.sfx("step", { vol: 0.5 }); say("THE OLD KEEPER", "She will wait for you. Walk where you like.", 4); } }
  else { fly.update(dt, { frozen: true, noCamera: true }); walk.update(dt); const b = walk.body; here.set(b.x, b.y, b.z); stage.focus(here);
    /* she is not walked through */ { const dx = b.x - fly.x, dz = b.z - fly.z, d = Math.hypot(dx, dz); if (d < 3.4) { b.x = fly.x + (dx / (d || 1)) * 3.4; b.z = fly.z + (dz / (d || 1)) * 3.4; } }
    const byHand = beacons.find((q) => !q.lit && Math.hypot(q.x - b.x, q.z - b.z) < 9 && Math.abs(q.y - b.y) < 14), nearHer = Math.hypot(b.x - fly.x, b.z - fly.z) < 9;
    if (input.hit("KeyE")) { if (byHand) kindle(byHand); else if (nearHer) { riding = true; wings.seat(); fly.camYaw = walk.yaw; kit.sfx("step", { vol: 0.5 }); } }
    ask = byHand ? "<b>E</b> Light the beacon" : nearHer ? "<b>E</b> Mount" : ""; }
  if (riding) ask = !started ? "" : fly.mode === "ground" ? "<b>E</b> Dismount &nbsp;·&nbsp; <b>Space</b> Take wing" : fly.mode === "fly" && fly.y - H(fly.x, fly.z) < 45 && fly.canLand(fly.x + Math.sin(fly.heading) * 30, fly.z + Math.cos(fly.heading) * 30) ? "<b>F</b> Land" : "";
  if (ask !== asked) { asked = ask; keyEl.innerHTML = ask; keyEl.style.opacity = ask ? 1 : 0; }
  if (globalThis.__ewCam) globalThis.__ewCam(camera, mount.group);
  /* the hour follows the fires: every beacon lit lets the evening come */
  hour += (wantHour - hour) * Math.min(1, dt * 0.22); stage.daylight(hour); const nk = clamp((0.42 - hour) / 0.3);
  for (const g of nightGlows) g.scale.setScalar(Math.max(0.01, g.userData.size * nk * (0.9 + 0.1 * Math.sin(t * 5 + g.position.x)))); townLights.forEach((l, i) => (l.intensity = nk * (i === 3 ? 260 : 320))); emberLight.intensity = nk * 90;
  crystalMeshes.forEach((m, i) => { if (m.userData.mat) m.userData.mat.emissiveIntensity = 0.15 + nk * 1.6; crystalGlows[i].scale.setScalar(Math.max(0.01, (6 + nk * 12) * (0.9 + 0.1 * Math.sin(t * 2 + i)))); });
  if (Math.hypot(here.x - TOWN.x, here.z - TOWN.z) < 220) for (const c of folk) c.animate(dt, 0, 0, 0, {});
  /* the herd keeps to its meadow */
  for (const h of herd) { const a = t * 0.085 + h.ph, x = 60 + Math.cos(a) * (78 + h.off), z = -130 + Math.sin(a) * (34 + h.off * 0.5), b = h.b.group; b.position.set(x, H(x, z), z); b.rotation.y = Math.atan2(-Math.sin(a) * 78, Math.cos(a) * 34); h.b.animate(dt, 1.2, 0, 0, {}); }
  /* dragonfire: it pours from her mouth along her flight, and carries her own speed with it */
  firing = started && riding && fly.mode !== "rise" && input.down("Mouse0");
  if (firing && wings.mouth(mouth, mdir)) { mdir.multiplyScalar(0.25).addScaledVector(fly.forward, 1); mdir.y -= fly.mode === "ground" ? 0 : 0.06; mdir.normalize(); flame.emit(mouth, mdir, tmp.copy(fly.forward).multiplyScalar(fly.speed), dt, 1); if ((fireT -= dt) <= 0) { fireT = 0.26; kit.sfx("fire", { vol: 0.4, rate: 0.75 + rnd() * 0.3 }); } }
  flame.update(dt, camera, stage.renderer);
  /* beacons: fire within reach and roughly ahead lights one */
  const near = beacons.filter((b) => !b.lit).sort((p, q) => Math.hypot(p.x - here.x, p.z - here.z) - Math.hypot(q.x - here.x, q.z - here.z))[0];
  for (const [i, b] of beacons.entries()) { tmp.set(b.x - here.x, b.y - here.y, b.z - here.z); const d = tmp.length(), ahead = tmp.normalize().dot(fly.forward);
    if (!b.lit && firing && d < 58 && ahead > 0.82) { b.heat += dt; if (b.heat > 0.45) kindle(b); } else if (!b.lit) b.heat = Math.max(0, b.heat - dt);
    b.k += ((b.lit ? 1 : 0) - b.k) * Math.min(1, dt * 2.5); const fl = 0.85 + 0.15 * Math.sin(t * 13 + i) + 0.08 * Math.sin(t * 31 + i * 2); b.flame.material.opacity = b.k; b.flame.scale.set(9 * fl * b.k + 0.01, 16 * fl * b.k + 0.01, 1); b.light.intensity = b.k * (500 + nk * 900) * fl; b.halo.scale.setScalar(Math.max(0.01, b.k * (18 + nk * 16) * fl)); b.pillar.material.opacity = b.lit ? 0.1 + nk * 0.2 : (b === near ? 0.24 : 0.1) + 0.04 * Math.sin(t * 2 + i);
    /* a marker on the screen for every beacon still cold */
    if (b.lit || !started) { b.mark.style.display = "none"; continue; } tmp.set(b.x, b.y + 16, b.z).project(camera); const behind = tmp.z > 1, sx = clamp((behind ? -tmp.x : tmp.x) * 0.5 + 0.5, 0.04, 0.96), sy = clamp(behind ? 0.94 : -tmp.y * 0.5 + 0.5, 0.08, 0.94); b.mark.style.display = "block"; b.mark.style.left = sx * 100 + "%"; b.mark.style.top = sy * 100 + "%"; b.mark.innerHTML = b === near ? `<i></i>${b.name}<br>${Math.round(d)} m` : `<i></i>${Math.round(d)} m`; b.mark.style.opacity = b === near ? 1 : 0.6; }
  /* the lighthouse wakes with its beacon */
  { const on = beacons[4].k; beam.rotation.y = t * 0.5; beam.userData.mat.opacity = on * (0.02 + nk * 0.07); lampGlow.scale.setScalar(Math.max(0.01, on * (14 + nk * 22))); }
  /* ember rings spur the dragon on */
  for (const r of rings) { r.cool = Math.max(0, r.cool - dt); r.m.material.opacity = r.cool > 0 ? 0.12 : 0.6 + 0.25 * Math.sin(t * 3 + r.m.position.x); r.m.rotation.z += dt * 0.4; if (riding && fly.mode === "fly" && !r.cool && r.m.position.distanceTo(mount.group.position) < 8.5) { r.cool = 14; boost = 2.6; kit.sfx("gem", { vol: 0.6 }); kit.burst(scene, fly.x, fly.y, fly.z, "#ffc45a", 26, 14); } }
  if (boost > 0) { boost -= dt; if (fly.mode === "fly") fly.speed = Math.max(fly.speed, 52); }
  /* the mountains turn her back */
  if (fly.mode === "fly" && Math.hypot(fly.x, fly.z) > 590) { const home = Math.atan2(-fly.x, -fly.z); fly.yaw += Math.atan2(Math.sin(home - fly.yaw), Math.cos(home - fly.yaw)) * Math.min(1, dt * 1.6); if ((edgeT -= dt) <= 0) { edgeT = 9; say("THE OLD KEEPER", "The passes are closed. The Vale is behind you."); } } else edgeT = Math.max(0, edgeT - dt);
  if (subT > 0 && (subT -= dt) <= 0) subEl.style.opacity = 0;
  dial.firstChild.textContent = !riding ? "ON FOOT" : fly.mode === "ground" ? "ON THE GROUND" : `${Math.round(fly.y - H(fly.x, fly.z))} M OVER THE LAND`; dial.lastChild.textContent = !riding ? `${Math.round(Math.hypot(here.x - fly.x, here.z - fly.z))} m to her` : `${Math.round(fly.speed * 3.6)} km/h`;
});
window.__ew = { wings, walk, flame, get riding() { return riding; }, counts: { pines: spots.pine.map((s) => s.length), leaf: spots.leaf.map((s) => s.length), rocks: spots.rock.map((s) => s.length) }, fly, beacons, stage, mount, dragon, rider, THREE, H, start: () => (started = true), light: (i) => { const b = beacons[i]; if (!b.lit) { b.lit = true; lit++; pips[lit - 1].classList.add("on"); wantHour = 0.86 - 0.79 * (lit / 7); b.pillar.material.color.set("#ffc866"); } }, setHour: (k) => { hour = wantHour = k; } };
