// Ember Spire: climb a tower of floating stones before the lava catches you. Written only with the Promis Kit: its own world, camera,
// rules and interface, nothing of the ready-made game styles.
import { kit } from "./promis-game.js";
const { THREE } = kit;
const stage = kit.stage({ mount: "#game", art: "ink", time: "dusk", sky: ["#2a0f2e", "#ff7a3a"], fogNear: 40, fogFar: 160, bloom: 0.9, shadowSize: 18 });
const { scene, camera } = stage, ui = kit.hud(stage.el, { font: "'Trebuchet MS', system-ui, sans-serif", accent: "#ffb23a", panel: "rgba(40,10,20,.7)" }), input = kit.input({ el: stage.el, buttons: ["Space"], labels: ["Jump"] });
const phys = kit.physics({ gravity: 30 }), rnd = ((s) => () => ((s = (s * 16807) % 2147483647) / 2147483647))(Date.now() % 100000 + 7);

/* the spire: a dark stone pillar with glowing seams, rising out of a lava lake */
const stone = new THREE.MeshStandardMaterial({ color: "#3a2f36", roughness: 0.9 }), seam = new THREE.MeshBasicMaterial({ color: "#ff6a1a", toneMapped: false });
const pillar = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 6.4, 260, 18, 26), stone); pillar.position.y = 120; pillar.castShadow = pillar.receiveShadow = true; scene.add(pillar); phys.add(0, -10, 0, 9.6, 270, 9.6);
for (let i = 0; i < 60; i++) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2 + rnd() * 5, 0.18), seam), a = rnd() * Math.PI * 2, y = rnd() * 240; s.position.set(Math.sin(a) * 5.4, y, Math.cos(a) * 5.4); s.rotation.y = a; scene.add(s); }
const lavaMat = new THREE.ShaderMaterial({ uniforms: { t: { value: 0 } }, fog: false, vertexShader: "varying vec2 vP; void main(){ vP = (modelMatrix * vec4(position,1.0)).xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
  fragmentShader: "uniform float t; varying vec2 vP; float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); } void main(){ float v = n(vP * 0.15 + t * 0.2) * 0.6 + n(vP * 0.5 - t * 0.35) * 0.4; vec3 c = mix(vec3(0.6,0.06,0.0), vec3(1.6,0.7,0.1), smoothstep(0.35, 0.8, v)); gl_FragColor = vec4(c, 1.0); }" });
const lava = new THREE.Mesh(new THREE.CircleGeometry(160, 48).rotateX(-Math.PI / 2), lavaMat); scene.add(lava);
const glow = new THREE.PointLight("#ff6a1a", 60, 40, 1.6); scene.add(glow);

/* the climb: stones spiralling up the spire; some sway, some crumble when stood on, some throw you up */
const plats = [], gems = [], gemGeo = new THREE.OctahedronGeometry(0.35), gemMat = new THREE.MeshBasicMaterial({ color: "#5af0ff", toneMapped: false });
const slab = (kind) => new THREE.MeshStandardMaterial({ color: kind === "spring" ? "#3aa86a" : kind === "crumble" ? "#8a6a4a" : kind === "sway" ? "#6a5a8a" : "#7a6a6a", roughness: 0.85 });
let a = 0, y = 0.5;
for (let i = 0; i < 140; i++) { const kind = i < 4 ? "stone" : ["stone", "stone", "sway", "crumble", "stone", "spring"][(rnd() * 6) | 0], r = 8.4 + rnd() * 1.4, m = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.2, 0.6, 14), slab(kind));
  m.castShadow = m.receiveShadow = true; m.position.set(Math.sin(a) * r, y, Math.cos(a) * r); scene.add(m); const p = { m, kind, a, r, y, t: 0, gone: 0, box: phys.add(m) }; plats.push(p);
  if (rnd() < 0.35) { const g = new THREE.Mesh(gemGeo, gemMat); g.position.set(m.position.x, y + 1.2, m.position.z); scene.add(g); gems.push({ g, p, got: false }); }
  a += 0.38 + rnd() * 0.22; y += 1.5 + rnd() * 0.9; }
const top = y;

/* the climber */
const hero = await kit.character({ model: "lib:outfits/Male_Ranger", height: 1.75, color: "#c8402a" });
scene.add(hero.group); const me = phys.body(plats[0].m.position.x, 1, plats[0].m.position.z, 0.35, 1.75);
let lavaY = -12, best = +(localStorage.getItem("spire-best") || 0), gemsGot = 0, alive = false, camA = 0;
const reset = () => { const p0 = plats[0]; Object.assign(me, { x: p0.m.position.x, y: 1.2, z: p0.m.position.z, vx: 0, vy: 0, vz: 0 }); lavaY = -12; gemsGot = 0; for (const g of gems) { g.got = false; g.g.visible = true; } for (const p of plats) { p.gone = 0; p.t = 0; p.m.visible = true; p.m.position.y = p.y; p.box = phys.add(p.m); } phys.clear(); phys.add(0, -10, 0, 9.6, 270, 9.6); for (const p of plats) p.box = phys.add(p.m); };

stage.loop((dt, t) => { lavaMat.uniforms.t.value = t;
  for (const p of plats) { if (p.kind === "sway") { const aa = p.a + Math.sin(t * 1.3 + p.y) * 0.18; p.m.position.x = Math.sin(aa) * p.r; p.m.position.z = Math.cos(aa) * p.r; } if (p.kind === "crumble" && p.t > 0) { p.t += dt; p.m.position.x += (Math.random() - 0.5) * 0.05; if (p.t > 0.7) { p.gone = 3; p.t = 0; p.m.visible = false; } } if (p.gone > 0) { p.gone -= dt; if (p.gone <= 0) { p.m.visible = true; p.m.position.y = p.y; } } }
  phys.clear(); phys.add(0, -10, 0, 9.6, 270, 9.6); for (const p of plats) if (p.m.visible) phys.add(p.m);
  if (alive) { const ax = input.axis(), ca = Math.atan2(camera.position.x - me.x, camera.position.z - me.z), fx = -Math.sin(ca), fz = -Math.cos(ca), rx = Math.cos(ca), rz = -Math.sin(ca), sp = input.down("ShiftLeft") ? 8 : 6;
    const was = me.onGround; phys.move(me, dt, (fx * ax.z + rx * ax.x) * sp, (fz * ax.z + rz * ax.x) * sp, input.down("Space"), { jump: 11 }); if (!was && me.onGround) kit.sfx("step_soft", { vol: 0.4 });
    if (input.hit("Space") && me.vy > 10) kit.sfx("cloth", { vol: 0.35 });
    for (const p of plats) if (p.m.visible && me.onGround && Math.hypot(me.x - p.m.position.x, me.z - p.m.position.z) < 1.6 && Math.abs(me.y - (p.m.position.y + 0.3)) < 0.2) { if (p.kind === "crumble" && !p.t) p.t = 0.01; if (p.kind === "spring") { me.vy = 19; me.onGround = false; kit.sfx("heal", { vol: 0.5 }); kit.burst(scene, me.x, me.y, me.z, "#5aff9a", 14, 5); } }
    for (const g of gems) if (!g.got && Math.hypot(me.x - g.g.position.x, me.y + 1 - g.g.position.y, me.z - g.g.position.z) < 1.2) { g.got = true; g.g.visible = false; gemsGot++; kit.sfx("gem", { vol: 0.6 }); kit.burst(scene, g.g.position.x, g.g.position.y, g.g.position.z, "#5af0ff"); }
    lavaY += dt * (0.55 + Math.max(0, me.y - lavaY - 25) * 0.04 + me.y * 0.004); /* the lava never lets you rest, and hurries when you get far ahead */
    if (me.y < lavaY + 0.2) end(false); if (me.y > top - 1) end(true);
    best = Math.max(best, me.y); }
  for (const g of gems) g.g.rotation.y += dt * 2;
  lava.position.y = lavaY; glow.position.set(me.x * 0.3, lavaY + 4, me.z * 0.3);
  hero.group.position.set(me.x, me.y, me.z); hero.group.rotation.y = me.yaw; hero.animate(dt, alive ? Math.hypot(me.vx, me.vz) / 6 : 0, 0, 0, { air: !me.onGround, speed: Math.hypot(me.vx, me.vz) });
  kit.cam.orbit(camera, { x: me.x, y: me.y, z: me.z }, { center: { x: 0, z: 0 }, dist: 9, height: 3.4, smooth: 0.08 }); stage.focus(new THREE.Vector3(me.x, me.y, me.z));
  const gap = me.y - lavaY;
  ui.text("h", `<b style="font-size:34px">${Math.max(0, me.y).toFixed(0)}<small> m</small></b><br><small>best ${best.toFixed(0)} m · top ${top.toFixed(0)} m</small>`, "tl");
  ui.text("g", `◆ ${gemsGot}`, "tr"); ui.bar("lava", Math.min(1, gap / 30), "bc", gap < 8 ? "THE LAVA IS RISING" : "Lava below", gap < 8 ? "#ff3a1a" : "#ffb23a");
  input.end(); });

async function end(won) { if (!alive) return; alive = false; localStorage.setItem("spire-best", String(Math.round(best))); kit.sfx(won ? "chest" : "explode", { vol: 0.6 }); if (!won) kit.burst(scene, me.x, me.y + 1, me.z, "#ff6a1a", 40, 7);
  await ui.screen({ title: won ? "You reached the top" : "Swallowed by lava", text: `${Math.max(0, me.y).toFixed(0)} m climbed · ${gemsGot} gems · best ${best.toFixed(0)} m`, button: "Climb again", background: "radial-gradient(circle, rgba(60,10,20,.5), rgba(20,0,10,.85))" }); reset(); alive = true; }

kit.music("action", 0.3);
await ui.screen({ title: "EMBER SPIRE", text: "The lava is rising. Climb the floating stones before it reaches you.", html: `<p style="font-size:15px;opacity:.75">WASD or the stick to move · Space to jump · Shift to run<br>Green stones throw you up · brown ones crumble · purple ones sway</p>`, button: "Start climbing", background: "radial-gradient(circle at 50% 70%, rgba(255,110,40,.35), rgba(30,5,20,.92))" });
alive = true;
