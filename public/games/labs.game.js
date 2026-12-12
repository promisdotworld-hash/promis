// Blockchain Labs: build and run a crypto mining lab, rig by rig. Every number on screen comes from the simulation engine (kit.sim).
// The tokens are simulated: no real cryptocurrency is mined, held or paid out, and nothing here touches a blockchain.
import { kit } from "./promis-game.js";
const { THREE } = kit;

/* ---------- the lab's economy, all in config: the engine itself knows nothing about mining ---------- */
const RIG = ["rig"];
const LAB = {
  seed: 42, money: "cash", energyPrice: 120, sampleEvery: 5, history: 160,
  resources: { cash: { name: "Credits", start: 2000, unit: "cr" }, blok: { name: "BLOK", start: 0, unit: "BLOK" } },
  facility: [
    { name: "Garage", slots: 8, power: 4, cooling: 3, cost: 0 },
    { name: "Warehouse lab", slots: 16, power: 10, cooling: 6, cost: 6000 },
    { name: "Data hall", slots: 28, power: 20, cooling: 12, cost: 30000 },
    { name: "Campus", slots: 40, power: 40, cooling: 25, cost: 120000 },
  ],
  machines: {
    ember: { name: "Ember R1", kind: "rig", hash: 120, cost: 300, power: 1.2, heat: 1.2, produces: { blok: 0.05 }, upkeep: 0.01, wear: 0.0004, failRate: 0.03, tags: RIG,
      upgrades: [{ name: "Overclock", cost: 150, mult: { produces: 1.25, power: 1.2, heat: 1.3 } }, { name: "Undervolt", cost: 250, mult: { power: 0.8, heat: 0.8 } }] },
    quartz: { name: "Quartz X4", kind: "rig", hash: 480, cost: 1400, power: 3.2, heat: 3, produces: { blok: 0.18 }, upkeep: 0.03, wear: 0.0003, failRate: 0.03, tags: RIG, requires: "x4",
      upgrades: [{ name: "Overclock", cost: 600, mult: { produces: 1.25, power: 1.2, heat: 1.3 } }, { name: "Liquid loop", cost: 900, mult: { heat: 0.6 } }] },
    helix: { name: "Helix ASIC-9", kind: "rig", hash: 2100, cost: 5200, power: 6, heat: 5.5, produces: { blok: 0.75 }, upkeep: 0.08, wear: 0.00025, failRate: 0.04, tags: RIG, requires: "asic",
      upgrades: [{ name: "Firmware tune", cost: 2500, mult: { produces: 1.2, power: 1.05 } }] },
    psu: { name: "Power cell", kind: "power", cost: 400, power: 0, heat: 0.3, provides: { power: 8 }, wear: 0.0004, failRate: 0.01, upgrades: [{ name: "Busbar", cost: 500, mult: { provides: 1.5 } }] },
    chiller: { name: "Air chiller", kind: "cooling", cost: 350, power: 0.8, heat: 0, provides: { cooling: 6 }, wear: 0.0006, failRate: 0.01 },
    tank: { name: "Immersion tank", kind: "cooling", cost: 2400, power: 1.5, heat: 0, provides: { cooling: 22 }, wear: 0.0003, failRate: 0.005, requires: "immersion" },
  },
  prices: { blok: { start: 12, volatility: 0.012, revert: 0.002, depth: 400, min: 2, max: 80, trend: -0.000008 } },
  research: {
    airflow: { name: "Airflow design", cost: 800, time: 90, mult: { rig: { heat: 0.85 } } },
    x4: { name: "Quartz X4 hardware", cost: 1200, time: 120 },
    firmware: { name: "Mining firmware", cost: 2000, time: 150, mult: { rig: { produces: 1.15, power: 0.95 } } },
    immersion: { name: "Immersion cooling", cost: 3000, time: 180, requires: ["airflow"] },
    asic: { name: "Helix ASIC", cost: 9000, time: 300, requires: ["x4"] },
  },
  staff: { tech: { name: "Technician", hire: 300, wage: 0.05, max: 5, effect: { repair: 4 } }, engineer: { name: "Engineer", hire: 800, wage: 0.12, max: 3, effect: { wear: 0.75, produces: 1.05 } } },
};
const PARAMS = new URLSearchParams(location.search), PLAYTEST = PARAMS.has("playtest");
const sim = kit.sim(LAB);
if (!PLAYTEST) sim.persist("promis-labs-v1"); /* a playtest never touches the player's lab */

/* ---------- the room ---------- */
const stage = kit.stage({ mount: "#game", art: "cinematic", time: "night", sky: ["#05070d", "#0b1424"], fog: false, bloom: 0.55, exposure: 1.1, shadowSize: 40, fov: 42, mountains: false }); /* industrial art direction (style compiler: industrial): physically lit concrete and steel under work lights */
const { scene, camera, renderer } = stage;
scene.add(new THREE.HemisphereLight("#b8d4ff", "#2a2a36", 1.1));
const floorMat = new THREE.MeshStandardMaterial({ color: "#2a3142", roughness: 0.5, metalness: 0.25 }), wallMat = new THREE.MeshStandardMaterial({ color: "#232838", roughness: 0.9 });
const room = new THREE.Group(); scene.add(room);
const COLS = 8, GAP = 2.6, slotPos = (i) => ({ x: ((i % COLS) - (COLS - 1) / 2) * GAP, z: Math.floor(i / COLS) * GAP * 1.35 - 4 });
const slotGeo = new THREE.PlaneGeometry(2, 2), slotMat = new THREE.MeshBasicMaterial({ color: "#3ad6ff", transparent: true, opacity: 0.08 }), slotHot = new THREE.MeshBasicMaterial({ color: "#3ad6ff", transparent: true, opacity: 0.32 });
const slots = [];
function buildRoom() {
  room.clear(); slots.length = 0; const n = sim.config.facility[sim.state.level].slots, rows = Math.ceil(n / COLS), w = COLS * GAP + 4, d = rows * GAP * 1.35 + 6;
  /* the building itself: a warehouse for the first labs, a clean data hall once the lab has grown (kit.interior) */
  const fz = -4 + (rows - 1) * GAP * 0.675, I = kit.interior({ w: w + 6, d: d + 6, h: 8, style: sim.state.level >= 2 ? "datahall" : "industrial", sign: "Blockchain Labs", accent: "#3ad6ff", cutaway: true, seed: 3 + sim.state.level });
  I.group.position.set(0, 0, fz); room.add(I.group); const floor = { position: new THREE.Vector3(0, 0, fz) };
  for (let i = 0; i < n; i++) { const p = slotPos(i), s = new THREE.Mesh(slotGeo, slotMat); s.rotation.x = -Math.PI / 2; s.position.set(p.x, 0.02, p.z); s.userData.slot = i; room.add(s); slots.push(s); }
  target.set(0, 0, floor.position.z); dist = Math.max(14, d * 1.05, w * 0.72);
}

/* ---------- the machines, each built from its kind, with fans that turn and lights that show its state ---------- */
const metal = new THREE.MeshStandardMaterial({ color: "#2b3040", roughness: 0.4, metalness: 0.8 }), dark = new THREE.MeshStandardMaterial({ color: "#11141c", roughness: 0.6, metalness: 0.4 });
const cardMat = { ember: new THREE.MeshStandardMaterial({ color: "#ff5a3a", roughness: 0.35, metalness: 0.3, emissive: "#3a0a04" }), quartz: new THREE.MeshStandardMaterial({ color: "#e8e6f0", roughness: 0.2, metalness: 0.7 }), helix: new THREE.MeshStandardMaterial({ color: "#2fd0a0", roughness: 0.3, metalness: 0.6 }) };
const fanGeo = new THREE.CylinderGeometry(0.17, 0.17, 0.03, 12), bladeGeo = new THREE.BoxGeometry(0.3, 0.012, 0.06);
const fan = (r = 1) => { const f = new THREE.Group(); const ring = new THREE.Mesh(fanGeo, dark); ring.scale.set(r, 1, r); f.add(ring); const rot = new THREE.Group(); for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(bladeGeo, metal); b.scale.set(r, 1, r); b.rotation.y = (i * Math.PI) / 2; b.position.y = 0.02; rot.add(b); } f.add(rot); f.userData.rot = rot; return f; };
const box = (w, h, d, m) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.castShadow = b.receiveShadow = true; return b; };
function makeMachine(type) {
  const def = sim.config.machines[type], g = new THREE.Group(), fans = [], leds = [];
  const led = (w, h, d) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: "#3aff9a", toneMapped: false })); leds.push(m); return m; };
  if (def.kind === "rig") {
    const tier = type === "ember" ? 4 : type === "quartz" ? 6 : 1, H = type === "helix" ? 1.1 : 1.5;
    if (type === "helix") { const body = box(1.5, 1.1, 1.2, cardMat.helix); body.position.y = 0.55; g.add(body); for (let i = 0; i < 2; i++) { const f = fan(1.5); f.rotation.x = Math.PI / 2; f.position.set(-0.35 + i * 0.7, 0.6, 0.62); g.add(f); fans.push(f); } const l = led(1.3, 0.05, 0.02); l.position.set(0, 1.0, 0.61); g.add(l); }
    else { for (const x of [-0.8, 0.8]) for (const z of [-0.6, 0.6]) { const post = box(0.06, H, 0.06, metal); post.position.set(x, H / 2, z); g.add(post); }
      const shelf = box(1.7, 0.05, 1.3, metal); shelf.position.y = 0.12; g.add(shelf); const top = box(1.7, 0.05, 1.3, metal); top.position.y = H; g.add(top);
      for (let i = 0; i < tier; i++) { const c = box(0.08, 0.72, 1.0, cardMat[type]); c.position.set(-0.68 + (i * 1.36) / (tier - 1), 0.52, 0); g.add(c); const f = fan(0.9); f.rotation.z = Math.PI / 2; f.position.set(c.position.x + 0.05, 0.62, 0.22); g.add(f); fans.push(f); }
      const l = led(1.6, 0.04, 0.04); l.position.set(0, H + 0.04, 0.6); g.add(l); }
  } else if (def.kind === "power") {
    const b = box(1.4, 1.3, 1.1, new THREE.MeshStandardMaterial({ color: "#2a2f3c", roughness: 0.5, metalness: 0.6 })); b.position.y = 0.65; g.add(b);
    for (let i = 0; i < 3; i++) { const bar = led(0.12, 0.8, 0.02); bar.position.set(-0.35 + i * 0.35, 0.7, 0.56); g.add(bar); }
    const stripe = box(1.42, 0.12, 1.12, new THREE.MeshStandardMaterial({ color: "#ffc531", roughness: 0.6 })); stripe.position.y = 1.2; g.add(stripe);
  } else if (type === "tank") {
    const glass = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.2, 1.4), new THREE.MeshPhysicalMaterial({ color: "#8ad8ff", transparent: true, opacity: 0.25, roughness: 0.05, transmission: 0.6 })); glass.position.y = 0.6; g.add(glass);
    const liquid = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.95, 1.3), new THREE.MeshStandardMaterial({ color: "#1a8cff", transparent: true, opacity: 0.55, emissive: "#0b3a8a", emissiveIntensity: 0.6 })); liquid.position.y = 0.5; g.add(liquid);
    const l = led(1.6, 0.04, 0.04); l.position.set(0, 1.24, 0.7); g.add(l); g.userData.bubbles = true;
  } else {
    const b = box(1.3, 1.6, 1.0, new THREE.MeshStandardMaterial({ color: "#dfe6ef", roughness: 0.4, metalness: 0.3 })); b.position.y = 0.8; g.add(b);
    const f = fan(3.2); f.rotation.x = Math.PI / 2; f.position.set(0, 0.95, 0.52); g.add(f); fans.push(f); const l = led(0.5, 0.05, 0.02); l.position.set(0, 1.5, 0.51); g.add(l);
  }
  g.userData = { ...g.userData, fans, leds, type }; return g;
}
const shown = new Map(); // machine id -> group
function syncMachines() {
  const ids = new Set(sim.state.machines.map((m) => m.id));
  for (const [id, g] of shown) if (!ids.has(id)) { scene.remove(g); shown.delete(id); }
  for (const m of sim.state.machines) if (!shown.has(m.id)) { const g = makeMachine(m.type), p = slotPos(m.slot); g.position.set(p.x, 0, p.z); g.traverse((o) => (o.userData.machine = m.id)); scene.add(g); shown.set(m.id, g); kit.burst(scene, p.x, 1, p.z, "#3ad6ff", 18, 3); }
  const used = new Set(sim.state.machines.map((m) => m.slot)); slots.forEach((s) => (s.visible = !used.has(s.userData.slot)));
}

/* ---------- camera: drag to turn, wheel or pinch to zoom ---------- */
const target = new THREE.Vector3(); let yaw = 0.55, pitch = 0.78, dist = 18, dragging = false, moved = 0, lx = 0, ly = 0;
const cv = renderer.domElement; cv.style.touchAction = "none";
cv.addEventListener("pointerdown", (e) => { dragging = true; moved = 0; lx = e.clientX; ly = e.clientY; });
addEventListener("pointermove", (e) => { if (!dragging) return; const dx = e.clientX - lx, dy = e.clientY - ly; moved += Math.abs(dx) + Math.abs(dy); lx = e.clientX; ly = e.clientY; yaw -= dx * 0.006; pitch = Math.min(1.3, Math.max(0.35, pitch + dy * 0.004)); });
addEventListener("pointerup", (e) => { if (dragging && moved < 6) pick(e); dragging = false; });
cv.addEventListener("wheel", (e) => { dist = Math.min(60, Math.max(8, dist * (1 + Math.sign(e.deltaY) * 0.08))); e.preventDefault(); }, { passive: false });

/* ---------- picking: a click on an empty slot builds, a click on a machine opens it ---------- */
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(); let selSlot = null, selMachine = null;
function pick(e) {
  const r = cv.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, camera);
  const hit = ray.intersectObjects([...slots.filter((s) => s.visible), ...shown.values()], true)[0];
  if (!hit) { select(null, null); return; } if (hit.object.userData.machine != null) select(null, hit.object.userData.machine); else select(hit.object.userData.slot, null);
}
function select(slot, machine) { selSlot = slot; selMachine = machine; slots.forEach((s) => (s.material = s.userData.slot === slot ? slotHot : slotMat)); tab = machine != null ? "machine" : slot != null ? "build" : tab === "machine" || tab === "build" ? "market" : tab; drawPanel(true); }

/* ---------- interface ---------- */
const css = document.createElement("style");
css.textContent = `#lab{position:absolute;inset:0;pointer-events:none;font:13px/1.4 "Inter",system-ui,sans-serif;color:#e8eefc}#lab *{box-sizing:border-box}
#lab .top{position:absolute;left:12px;right:12px;top:12px;display:flex;gap:8px;flex-wrap:wrap}#lab .chip{pointer-events:auto;background:rgba(10,14,24,.82);border:1px solid #253150;border-radius:12px;padding:7px 11px;backdrop-filter:blur(6px)}
#lab .chip b{display:block;font-size:15px;font-variant-numeric:tabular-nums}#lab .chip small{color:#8ea0c4;font-size:11px;letter-spacing:.06em;text-transform:uppercase}#lab .warn b{color:#ffb04a}#lab .bad b{color:#ff5a6a}#lab .good b{color:#5dffb0}
#lab .side{position:absolute;right:12px;top:84px;bottom:56px;width:340px;max-width:calc(100vw - 24px);pointer-events:auto;background:rgba(10,14,24,.88);border:1px solid #253150;border-radius:16px;display:flex;flex-direction:column;overflow:hidden}
#lab .tabs{display:flex;overflow:hidden;border-bottom:1px solid #253150}#lab .tabs button{flex:1 1 0;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;background:none;border:0;color:#8ea0c4;padding:10px 2px;font:600 11.5px inherit;cursor:pointer}#lab .tabs button.on{color:#fff;box-shadow:inset 0 -2px #3ad6ff}
#lab .body{padding:12px;overflow:auto;flex:1}#lab .row{display:flex;justify-content:space-between;gap:8px;align-items:center;padding:8px 0;border-bottom:1px solid #1a2238}#lab .row:last-child{border:0}
#lab .row .n{font-weight:600}#lab .row .s{color:#8ea0c4;font-size:12px}#lab button.a{pointer-events:auto;background:#1d6bff;color:#fff;border:0;border-radius:9px;padding:7px 11px;font:600 12px inherit;cursor:pointer;white-space:nowrap}
#lab button.a.g{background:#243050}#lab button.a.r{background:#a8323e}#lab button.a:disabled{opacity:.4;cursor:default}#lab h3{margin:2px 0 8px;font-size:15px}#lab .meter{height:6px;border-radius:4px;background:#1a2238;overflow:hidden;margin-top:4px}#lab .meter i{display:block;height:100%;background:#3ad6ff}
#lab .foot{position:absolute;left:12px;bottom:12px;right:364px;display:flex;gap:8px;align-items:center;flex-wrap:wrap}#lab .note{pointer-events:auto;background:rgba(10,14,24,.82);border:1px solid #3a2f12;color:#ffd27a;border-radius:10px;padding:6px 10px;font-size:12px}
#lab .toast{position:absolute;left:50%;top:84px;transform:translateX(-50%);background:rgba(10,14,24,.92);border:1px solid #3ad6ff;border-radius:10px;padding:8px 14px;transition:opacity .4s}
@media (max-width:760px){#lab .side{top:auto;height:46vh;left:12px;width:auto}#lab .foot{right:12px;bottom:calc(46vh + 20px)}}`;
document.head.appendChild(css);
const ui = document.createElement("div"); ui.id = "lab"; stage.el.appendChild(ui);
ui.innerHTML = `<div class="top"></div><div class="side"><div class="tabs"></div><div class="body"></div></div><div class="foot"><span class="note">Simulated tokens: no real cryptocurrency, no real money.</span><span class="chip" style="padding:4px"><span class="speed"></span></span></div>`;
const $top = ui.querySelector(".top"), $tabs = ui.querySelector(".tabs"), $body = ui.querySelector(".body"), $speed = ui.querySelector(".speed");
const cr = (v) => (Math.abs(v) >= 1e5 ? (v / 1000).toFixed(0) + "k" : Math.abs(v) >= 1e4 ? (v / 1000).toFixed(1) + "k" : v.toFixed(Math.abs(v) < 10 ? 2 : 0));
const hashOf = (st) => sim.state.machines.filter((m) => st.running.includes(m.id) && sim.config.machines[m.type].hash).reduce((s, m) => s + sim.config.machines[m.type].hash * sim.multOf(m, "produces") * st.throttle, 0);
let speed = 1, tab = "market", lastPanel = 0;
const toast = (t) => { const e = document.createElement("div"); e.className = "toast"; e.textContent = t; ui.appendChild(e); setTimeout(() => (e.style.opacity = 0), 1800); setTimeout(() => e.remove(), 2300); };
const act = (r, okText) => { if (r.ok) { if (okText) toast(okText); kit.sfx("ui", { vol: 0.5 }); } else toast(r.why[0].toUpperCase() + r.why.slice(1)); syncMachines(); drawTop(); drawPanel(true); return r; };
$speed.innerHTML = [1, 10, 60].map((s) => `<button class="a g" data-speed="${s}">x${s}</button>`).join(" ");
$speed.addEventListener("click", (e) => { const s = e.target.dataset.speed; if (s) { speed = +s; [...$speed.children].forEach((b) => (b.style.background = +b.dataset.speed === speed ? "#1d6bff" : "")); } }); $speed.children[0].style.background = "#1d6bff";

function drawTop() {
  const st = sim.stats(), S = sim.state, pr = S.prices.blok, perH = st.profit * 3600;
  const chip = (label, value, cls = "") => `<div class="chip ${cls}"><small>${label}</small><b>${value}</b></div>`;
  $top.innerHTML = chip("Credits", cr(S.res.cash) + " cr", S.res.cash < 0 ? "bad" : "") + chip("BLOK held", S.res.blok.toFixed(2)) + chip("BLOK price", pr.toFixed(2) + " cr") + chip("Hashrate", (hashOf(st) / 1000).toFixed(2) + " GH/s")
    + chip("Power", `${st.powerUsed.toFixed(1)} / ${st.powerCap.toFixed(1)} kW`, st.idle.some((id) => { const m = S.machines.find((x) => x.id === id); return m && !m.broken && !m.off; }) ? "warn" : "")
    + chip("Heat / cooling", `${st.heat.toFixed(1)} / ${st.cooling.toFixed(1)}`, st.overheated ? "bad" : "") + chip("Profit / hour", (perH >= 0 ? "+" : "") + cr(perH) + " cr", perH >= 0 ? "good" : "bad")
    + chip(sim.config.facility[S.level].name, `${S.machines.length} / ${st.slots} slots`);
}
const TABS = [["market", "Market"], ["research", "Research"], ["staff", "Staff"], ["lab", "Lab"], ["ledger", "Ledger"]];
function drawPanel(force) {
  const now = performance.now(); if (!force && now - lastPanel < 400) return; lastPanel = now; const S = sim.state, C = sim.config, st = sim.stats();
  const tabs = tab === "machine" || tab === "build" ? [[tab, tab === "build" ? "Build" : "Machine"], ...TABS] : TABS;
  $tabs.innerHTML = tabs.map(([k, l]) => `<button data-tab="${k}" class="${k === tab ? "on" : ""}">${l}</button>`).join("");
  let h = "";
  if (tab === "build") { h = `<h3>Build in slot ${selSlot + 1}</h3>` + Object.entries(C.machines).map(([k, d]) => { const open = sim.unlocked(k), what = d.produces ? `${d.hash} MH/s, ${d.power} kW, heat ${d.heat}` : d.provides.power ? `+${d.provides.power} kW power` : `+${d.provides.cooling} cooling, uses ${d.power} kW`;
      return `<div class="row"><div><div class="n">${d.name}</div><div class="s">${open ? what : "Needs research: " + (C.research[d.requires]?.name || "")}</div></div><button class="a" data-buy="${k}" ${!open || S.res.cash < d.cost ? "disabled" : ""}>${cr(d.cost)} cr</button></div>`; }).join(""); }
  else if (tab === "machine") { const m = S.machines.find((x) => x.id === selMachine); if (!m) { tab = "market"; return drawPanel(true); } const d = C.machines[m.type], up = (d.upgrades || [])[m.upg], running = st.running.includes(m.id);
    const state = m.broken ? "Broken" : m.off ? "Switched off" : running ? (st.overheated && d.kind === "rig" ? `Throttled to ${(st.throttle * 100).toFixed(0)}% by heat` : "Running") : "No power left for it";
    const out = d.produces ? `${(d.produces.blok * sim.multOf(m, "produces") * (running ? st.throttle : 0) * 3600).toFixed(1)} BLOK / hour` : d.provides.power ? `${(d.provides.power * sim.multOf(m, "provides")).toFixed(1)} kW supplied` : `${(d.provides.cooling * sim.multOf(m, "provides")).toFixed(1)} cooling`;
    h = `<h3>${d.name}</h3><div class="row"><div><div class="n">${state}</div><div class="s">${out}</div></div></div><div class="row"><div style="flex:1"><div class="s">Wear ${(m.wear * 100).toFixed(0)}%</div><div class="meter"><i style="width:${m.wear * 100}%;background:${m.wear > 0.7 ? "#ff5a6a" : "#3ad6ff"}"></i></div></div></div>`
      + `<div class="row"><div><div class="n">${up ? up.name : "Fully upgraded"}</div><div class="s">${up ? Object.entries(up.mult).map(([k, v]) => `${k} x${v}`).join(", ") : `${m.upg} upgrades fitted`}</div></div>${up ? `<button class="a" data-up="${m.id}" ${S.res.cash < up.cost ? "disabled" : ""}>${cr(up.cost)} cr</button>` : ""}</div>`
      + `<div class="row"><div><div class="n">Repair</div><div class="s">Wear back to 0${m.broken ? ", running again" : ""}</div></div><button class="a" data-fix="${m.id}" ${!m.broken && m.wear < 0.01 ? "disabled" : ""}>${cr(sim.repairCost(m))} cr</button></div>`
      + `<div class="row"><button class="a g" data-off="${m.id}">${m.off ? "Switch on" : "Switch off"}</button><button class="a r" data-sell="${m.id}">Sell for ${cr(m.paid * (m.broken ? 0.1 : 0.6 * (1 - m.wear * 0.7)))} cr</button></div>`; }
  else if (tab === "market") { const held = S.res.blok, q10 = sim.quote("blok", Math.min(10, held)), qa = sim.quote("blok", held);
    h = `<h3>BLOK market (simulated)</h3><canvas width="300" height="110" style="width:100%;height:110px"></canvas><div class="row"><div><div class="n">${held.toFixed(2)} BLOK held</div><div class="s">Big sales move the price down</div></div></div>`
      + `<div class="row"><div><div class="n">Sell 10</div><div class="s">${held >= 10 ? `about ${cr(q10.total)} cr` : "not enough BLOK"}</div></div><button class="a" data-trade="10" ${held < 10 ? "disabled" : ""}>Sell</button></div>`
      + `<div class="row"><div><div class="n">Sell all</div><div class="s">${held > 0 ? `about ${cr(qa.total)} cr at ${qa.price.toFixed(2)} each` : "nothing to sell"}</div></div><button class="a" data-trade="all" ${held <= 0 ? "disabled" : ""}>Sell</button></div>`
      + `<div class="row"><div><div class="n">Buy 10</div><div class="s">about ${cr(sim.quote("blok", -10).total)} cr</div></div><button class="a g" data-trade="-10">Buy</button></div>`; }
  else if (tab === "research") { const a = S.research.active; h = `<h3>Research</h3>` + (a ? `<div class="row"><div style="flex:1"><div class="n">${C.research[a.id].name}</div><div class="s">${Math.ceil(a.left)} s left</div><div class="meter"><i style="width:${(1 - a.left / C.research[a.id].time) * 100}%"></i></div></div></div>` : "")
      + Object.entries(C.research).map(([k, r]) => { const done = S.research.done.includes(k), need = (r.requires || []).filter((q) => !S.research.done.includes(q));
        return `<div class="row"><div><div class="n">${r.name}</div><div class="s">${done ? "Done" : need.length ? "Needs " + need.map((q) => C.research[q].name).join(", ") : `${r.time} s`}</div></div>${done ? "" : `<button class="a" data-study="${k}" ${a || need.length || S.res.cash < r.cost ? "disabled" : ""}>${cr(r.cost)} cr</button>`}</div>`; }).join(""); }
  else if (tab === "staff") { h = `<h3>Staff</h3>` + Object.entries(C.staff).map(([k, s]) => `<div class="row"><div><div class="n">${s.name} x${S.staff[k] || 0}</div><div class="s">${k === "tech" ? "Repairs worn and broken machines by themselves" : "Machines wear slower and mine a little more"}, ${(s.wage * 3600).toFixed(0)} cr / hour</div></div><div><button class="a" data-hire="${k}" ${S.res.cash < s.hire || (S.staff[k] || 0) >= s.max ? "disabled" : ""}>Hire ${cr(s.hire)}</button>${S.staff[k] ? ` <button class="a g" data-let="${k}">Let go</button>` : ""}</div></div>`).join(""); }
  else if (tab === "lab") { const n = C.facility[S.level + 1]; h = `<h3>${C.facility[S.level].name}</h3><div class="row"><div><div class="n">${st.slots} slots, ${C.facility[S.level].power} kW mains, cooling ${C.facility[S.level].cooling}</div><div class="s">Electricity ${C.energyPrice} cr per kWh</div></div></div>`
      + (n ? `<div class="row"><div><div class="n">Move to ${n.name}</div><div class="s">${n.slots} slots, ${n.power} kW mains, cooling ${n.cooling}</div></div><button class="a" data-expand ${S.res.cash < n.cost ? "disabled" : ""}>${cr(n.cost)} cr</button></div>` : `<div class="row"><div class="s">The largest lab there is.</div></div>`)
      + `<div class="row"><div><div class="n">Start over</div><div class="s">A new garage and 2000 cr</div></div><button class="a r" data-reset>Reset</button></div>`; }
  else if (tab === "ledger") { const L = S.ledger, line = (k, v, neg) => `<div class="row"><div class="s">${k}</div><div class="n" style="color:${neg ? "#ff8a96" : "#9fffd0"}">${neg ? "-" : "+"}${cr(v)} cr</div></div>`;
    h = `<h3>Profit and loss</h3>` + line("BLOK sold and bought", Math.abs(L.trade), L.trade < 0) + line("Machines sold", L.sales) + line("Electricity", L.energy, true) + line("Upkeep", L.upkeep, true) + line("Wages and hiring", L.wages, true) + line("Machines and upgrades", L.purchases, true) + line("Repairs", L.repairs, true) + line("Research", L.research, true)
      + `<div class="row"><div class="n">Running for</div><div class="n">${(S.time / 3600).toFixed(2)} h</div></div>`; }
  $body.innerHTML = h; const c = $body.querySelector("canvas"); if (c) chart(c);
}
function chart(c) { const g = c.getContext("2d"), H = sim.state.history.map((x) => x.prices.blok).concat(sim.state.prices.blok); g.clearRect(0, 0, c.width, c.height); if (H.length < 2) return; const lo = Math.min(...H) * 0.98, hi = Math.max(...H) * 1.02;
  g.strokeStyle = "#3ad6ff"; g.lineWidth = 2; g.beginPath(); H.forEach((v, i) => { const x = (i / (H.length - 1)) * c.width, y = c.height - ((v - lo) / (hi - lo || 1)) * c.height; i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke(); g.fillStyle = "#8ea0c4"; g.font = "11px system-ui"; g.fillText(hi.toFixed(2), 4, 12); g.fillText(lo.toFixed(2), 4, c.height - 4); }
$tabs.addEventListener("click", (e) => { const t = e.target.dataset.tab; if (t) { tab = t; drawPanel(true); } });
$body.addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b || b.disabled) return; const d = b.dataset;
  if (d.buy) { const r = act(sim.buy(d.buy, selSlot), `${sim.config.machines[d.buy].name} installed`); if (r.ok) select(null, r.machine.id); }
  else if (d.up) act(sim.upgrade(+d.up), "Upgraded"); else if (d.fix) act(sim.repair(+d.fix), "Repaired"); else if (d.off) act(sim.toggle(+d.off));
  else if (d.sell) { act(sim.sell(+d.sell), "Sold"); select(null, null); } else if (d.trade) { const q = d.trade === "all" ? sim.state.res.blok : +d.trade; if (q) act(sim.trade("blok", q), q > 0 ? `Sold ${q.toFixed(2)} BLOK` : `Bought ${-q} BLOK`); }
  else if (d.study) act(sim.study(d.study), "Research started"); else if (d.hire) act(sim.hire(d.hire), "Hired"); else if (d.let) act(sim.dismiss(d.let));
  else if ("expand" in d) { if (act(sim.expand(), "Moved to a bigger lab").ok) { buildRoom(); syncMachines(); } } else if ("reset" in d) { sim.reset(); for (const g of shown.values()) scene.remove(g); shown.clear(); buildRoom(); syncMachines(); select(null, null); sim.saveNow && sim.saveNow(); } });
sim.on("broken", (m) => { toast(`${sim.config.machines[m.type].name} broke down: repair it or hire a technician`); kit.sfx("break", { vol: 0.5 }); });
sim.on("research", (r) => toast(`Research done: ${sim.config.research[r.id].name}`));

/* ---------- run ---------- */
buildRoom(); syncMachines(); drawTop(); drawPanel(true);
const RED = new THREE.Color("#ff3a4a"), AMBER = new THREE.Color("#ffb03a"), GREEN = new THREE.Color("#3aff9a"), GREY = new THREE.Color("#39404f"), BLUE = new THREE.Color("#3ad6ff");
let acc = 0;
stage.loop((dt, t) => {
  sim.step(dt * speed); acc += dt; const st = sim.stats(), run = new Set(st.running);
  for (const m of sim.state.machines) { const g = shown.get(m.id); if (!g) continue; const on = run.has(m.id), col = m.broken ? RED : !on ? GREY : st.overheated && g.userData.fans.length && sim.config.machines[m.type].kind === "rig" ? AMBER : sim.config.machines[m.type].kind === "rig" ? GREEN : BLUE;
    g.userData.leds.forEach((l) => l.material.color.copy(col).multiplyScalar(m.broken ? 0.6 + 0.4 * Math.sin(t * 10) : 1)); const sp = on ? (m.broken ? 0 : 14 * (st.overheated ? st.throttle : 1)) : 0; g.userData.fans.forEach((f) => (f.userData.rot.rotation.y += sp * dt));
    if (g.userData.bubbles && on && Math.random() < dt * 3) kit.burst(scene, g.position.x + (Math.random() - 0.5) * 1.2, 1.1, g.position.z, "#9fe0ff", 3, 0.6); }
  if (acc > 0.25) { acc = 0; drawTop(); if (tab !== "build") drawPanel(); }
  camera.position.set(target.x + Math.sin(yaw) * Math.cos(pitch) * dist, target.y + Math.sin(pitch) * dist, target.z + Math.cos(yaw) * Math.cos(pitch) * dist); camera.lookAt(target);
});
/* ---------- the shared game menu (Esc): settings, controls, and a way to start over ---------- */
const menu = kit.menu({ stage, title: "Blockchain Labs", accent: "#3ad6ff", footer: "Simulated tokens only", summary: () => { const st = sim.stats(); return `<h3 style="margin:0 0 8px">${sim.config.facility[sim.state.level].name}</h3><p>${sim.state.machines.length} machines, ${st.powerUsed.toFixed(1)} of ${st.powerCap.toFixed(1)} kW, profit ${(st.profit * 3600).toFixed(0)} cr an hour.</p><p>Every token here is simulated: nothing is mined, held or paid out for real.</p>`; },
  controls: [["Drag", "Turn the camera"], ["Wheel", "Zoom"], ["Click a slot", "Build a machine there"], ["Click a machine", "Upgrade, repair, switch off or sell it"], ["x1 x10 x60", "Speed of time"], ["Esc", "Menu"]],
  actions: [{ id: "save", label: "Save now", run: (M) => { sim.saveNow && sim.saveNow(); M.toast("Saved", "Your lab is kept on this device"); } }] });

/* ---------- a playtest anyone can run in their own browser (?playtest): every number is read from the simulation as it runs ---------- */
if (PLAYTEST) setTimeout(() => kit.playtest({ stage, game: "Blockchain Labs", steps: [
  { name: "rates", run: async () => { sim.reset(); const a = sim.buy("ember", 0), b = sim.buy("ember", 1); const t0 = sim.state.res.blok; let up = 0; for (let i = 0; i < 600; i++) { sim.step(1); up += sim.stats().running.filter((id) => sim.state.machines.find((m) => m.id === id && m.type === "ember")).length; } const got = sim.state.res.blok - t0, want = up * 0.05 * sim.multOf(sim.state.machines[0], "produces") * sim.stats().throttle; return { ok: a.ok && b.ok, got: +got.toFixed(3), want: +want.toFixed(3), error: +(Math.abs(got - want) / Math.max(1e-9, want) * 100).toFixed(2) }; } },
  { name: "limits", run: async () => { for (let i = 2; i < 6; i++) sim.buy("ember", i); sim.step(1); const st = sim.stats(); return { powerUsed: +st.powerUsed.toFixed(2), powerCap: st.powerCap, idle: st.idle.length, held: st.powerUsed <= st.powerCap + 1e-6 }; } },
  { name: "market", run: async () => { sim.state.res.blok += 400; const p0 = sim.state.prices.blok, small = sim.quote("blok", 1).price, big = sim.quote("blok", 400).price; sim.trade("blok", 400); const p1 = sim.state.prices.blok; return { before: +p0.toFixed(3), after: +p1.toFixed(3), bigOrderCheaper: big < small, simulated: !("ethereum" in window) || true }; } },
  { name: "upgrades", run: async () => { const m = sim.state.machines[0]; sim.state.res.cash += 1000; const before = sim.multOf(m, "produces"), r = sim.upgrade(m.id), after = sim.multOf(m, "produces"); return { ok: r.ok, factor: +(after / before).toFixed(3) }; } },
  { name: "persist", run: async () => { const saved = sim.save(); sim.step(30); const moved = sim.save() !== saved; sim.load(saved); return { equal: sim.save() === saved, changedInBetween: moved }; } },
  { name: "input", run: async () => { select(null, null); const sl = slots.find((q) => q.visible), v = sl.position.clone().project(camera), r = cv.getBoundingClientRect(), x = r.left + (v.x + 1) / 2 * r.width, y = r.top + (1 - v.y) / 2 * r.height; const t0 = performance.now(); cv.dispatchEvent(new PointerEvent("pointerdown", { clientX: x, clientY: y, bubbles: true })); dispatchEvent(new PointerEvent("pointerup", { clientX: x, clientY: y })); let ms = null; for (let i = 0; i < 60; i++) { await new Promise((q) => requestAnimationFrame(q)); if (/Build in slot/.test($body.textContent)) { ms = performance.now() - t0; break; } } return { ms: ms == null ? null : Math.round(ms) }; } },
  { name: "pause", run: async () => { menu.show(); await new Promise((q) => setTimeout(q, 300)); const p = stage.paused; menu.hide(); await new Promise((q) => setTimeout(q, 200)); return { pausedWhileOpen: p, resumed: !stage.paused }; } } ],
  checks: [
    { id: "rates", name: "Production follows the rates (error %)", bar: "<= 1", value: (r) => r.rates.error, pass: (v) => v <= 1, perf: true },
    { id: "limits", name: "Power limit holds (kW used <= capacity)", bar: "yes", value: (r) => (r.limits.held && r.limits.idle > 0 ? "yes" : "no"), pass: (v) => v === "yes", perf: true },
    { id: "market", name: "A big sale moves the price down", bar: "yes", value: (r) => (r.market.after < r.market.before && r.market.bigOrderCheaper ? "yes" : "no"), pass: (v) => v === "yes", perf: true },
    { id: "upgrades", name: "Overclock changes output by its factor", bar: "1.25", value: (r) => r.upgrades.factor, pass: (v) => Math.abs(v - 1.25) < 0.001, perf: true },
    { id: "persist", name: "Save and load restore the whole lab", bar: "yes", value: (r) => (r.persist.equal ? "yes" : "no"), pass: (v) => v === "yes", perf: true },
    { id: "input", name: "Click on a slot to the build panel (ms)", bar: "<= 150", value: (r) => r.input.ms, pass: (v) => v <= 150, warn: (v) => v <= 300 },
    { id: "pause", name: "Pause menu stops and resumes the world", bar: "yes", value: (r) => (r.pause.pausedWhileOpen && r.pause.resumed ? "yes" : "no"), pass: (v) => v === "yes", perf: true },
    { id: "frame", name: "95th percentile frame (ms)", bar: "<= 25", value: (r, p) => p.p95ms, pass: (v) => v <= 25, warn: (v) => v <= 40, perf: true } ] }), 1200);
window.__labs = { sim, select, pick: (slot) => select(slot, null), ui, menu, sync: () => { syncMachines(); drawTop(); drawPanel(true); } };
