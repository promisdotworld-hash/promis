
/* ---------- the cozy farm (front K7, kit 7) ----------
   A homestead in the spirit of the gentle farming and village games, with original content only: till plots, plant seeds, water, crops that
   grow through four stages over real minutes (a turnip is ripe in 40 s when watered, so the first harvest comes well inside three minutes),
   harvest, sell at the shop or the shipping box, buy seeds and upgrades (more plots, a sprinkler, a better hoe, a bigger can), rare mutated
   crops to collect (earn-only), chickens and a cow to feed and gather eggs and milk from, neighbours with hearts, gifts and a request board,
   decoration on a grid round the house saved per player, and a soft daily reset by the clock or by sleeping. No fail state, no forced night.
   The cores (pkCropBook, pkFarmState, pkFarmAnimal, pkNeighbours, pkDecor, pkFarmDay) are plain functions with no three.js in them, so a test
   loads this file alone. */

const PK_CROPS = {
  turnip: { grow: 40, seed: 2, sell: 8, color: "#e8e0f0", top: "#5aa04a" },
  carrot: { grow: 70, seed: 4, sell: 15, color: "#f08a2a", top: "#4f9a3a" },
  pumpkin: { grow: 140, seed: 10, sell: 38, color: "#e8902a", top: "#3f7a2a" },
  glowberry: { grow: 170, seed: 14, sell: 52, color: "#9a6af0", top: "#2f8a5a" },
};
/* POLISH-B: the shop's daily stock of each seed; it runs out and is full again each morning */
const PK_STOCK = { turnip: 12, carrot: 10, pumpkin: 5, glowberry: 3 };
const PK_MUTATIONS = [{ id: "golden", chance: 0.06, mult: 5 }, { id: "rainbow", chance: 0.04, mult: 3 }];
const PK_UPGRADES = { plots: { cost: 60, says: "four more plots" }, hoe: { cost: 80, says: "a sturdy hoe that tills three plots in a row" }, can: { cost: 70, says: "a big can that waters three plots at once" }, sprinkler: { cost: 120, says: "a sprinkler that waters the field every morning" } };
const PK_DECOR = { fence: { cost: 2, w: 1, d: 1 }, bench: { cost: 6, w: 2, d: 1 }, lamp: { cost: 5, w: 1, d: 1 }, flowerpot: { cost: 3, w: 1, d: 1 }, scarecrow: { cost: 8, w: 1, d: 1 } };
const PK_PRODUCE = { chicken: { item: "egg", every: 60, sell: 6 }, cow: { item: "milk", every: 90, sell: 12 } };
const pkFarmRng = (seed) => { let s = (seed >>> 0) || 1; return () => ((s = (Math.imul(s ^ (s >>> 15), 2246822519) + 1) >>> 0) / 4294967296); };

/** The crop book: what grows, how long, what it costs and fetches. */
function pkCropBook() { return PK_CROPS; }

/** The farm's state: plots (tilled, crop, growth 0..1, watered today, mutation), the bag, coin, upgrades and the collection of mutations.
    Crops never wither and coin never goes below zero: there is no way to lose. */
function pkFarmState(o = {}) {
  const R = pkFarmRng(o.seed || 7);
  const F = { coin: o.coin ?? 20, bag: {}, seeds: { turnip: 6 }, upgrades: {}, collection: {}, sold: 0, harvested: 0, plots: (o.plots || []).map((p) => ({ id: p.id, x: p.x, z: p.z, open: !!p.open, tilled: false, crop: null, growth: 0, watered: false, stage: 0 })) };
  const plot = (id) => F.plots.find((p) => p.id === id);
  const row = (p, n) => { const open = F.plots.filter((q) => q.open), i = open.indexOf(p); return open.slice(i, i + n).filter(Boolean); };
  F.till = (id) => { const p = plot(id); if (!p || !p.open || p.crop) return false; const many = F.upgrades.hoe ? row(p, 3) : [p]; let n = 0; for (const q of many) if (!q.crop && !q.tilled) { q.tilled = true; n++; } return n > 0 || p.tilled; };
  F.plant = (id, crop = "turnip") => { const p = plot(id); if (!p || !p.tilled || p.crop || !PK_CROPS[crop] || !(F.seeds[crop] > 0)) return false; F.seeds[crop]--; p.crop = crop; p.growth = 0; p.stage = 0; return true; };
  F.water = (id) => { const p = plot(id); if (!p || !p.crop) return false; const many = F.upgrades.can ? row(p, 3) : [p]; for (const q of many) if (q.crop) q.watered = true; return true; };
  F.step = (dt) => { for (const p of F.plots) if (p.crop && p.growth < 1) { p.growth = Math.min(1, p.growth + (dt * (p.watered ? 1 : 0.4)) / PK_CROPS[p.crop].grow); p.stage = p.growth >= 1 ? 3 : p.growth >= 0.6 ? 2 : p.growth >= 0.2 ? 1 : 0; } };
  F.ripe = (id) => { const p = plot(id); return !!(p && p.crop && p.growth >= 1); };
  F.harvest = (id) => { const p = plot(id); if (!p || !p.crop || p.growth < 1) return null; let mut = null; const r = R(); let acc = 0; for (const m of PK_MUTATIONS) { acc += m.chance; if (r < acc) { mut = m; break; } }
    const key = mut ? `${mut.id} ${p.crop}` : p.crop, worth = PK_CROPS[p.crop].sell * (mut ? mut.mult : 1); F.bag[key] = (F.bag[key] || 0) + 1; if (mut) F.collection[key] = (F.collection[key] || 0) + 1; F.harvested++;
    const got = { crop: p.crop, mutation: mut ? mut.id : null, key, worth }; p.crop = null; p.growth = 0; p.stage = 0; p.watered = false; p.tilled = true; return got; };
  F.worthOf = (key) => { const parts = String(key).split(" "), crop = parts[parts.length - 1], mut = parts.length > 1 ? PK_MUTATIONS.find((m) => m.id === parts[0]) : null; if (PK_CROPS[crop]) return PK_CROPS[crop].sell * (mut ? mut.mult : 1); const pr = Object.values(PK_PRODUCE).find((q) => q.item === key); return pr ? pr.sell : 0; };
  F.sell = (keys) => { let sum = 0; for (const k of Object.keys(F.bag)) { if (keys && !keys.includes(k)) continue; sum += F.worthOf(k) * F.bag[k]; delete F.bag[k]; } F.coin += sum; F.sold += sum; return sum; };
  F.take = (key, n = 1) => { if ((F.bag[key] || 0) < n) return false; F.bag[key] -= n; if (!F.bag[key]) delete F.bag[key]; return true; };
  F.stock = { ...PK_STOCK }; F.restock = () => { F.stock = { ...PK_STOCK }; return F.stock; };
  F.buySeed = (crop, n = 1) => { const c = PK_CROPS[crop]; if (!c || F.coin < c.seed * n || (F.stock[crop] ?? 0) < n) return false; F.coin -= c.seed * n; F.stock[crop] -= n; F.seeds[crop] = (F.seeds[crop] || 0) + n; return true; };
  F.upgrade = (kind) => { const u = PK_UPGRADES[kind]; if (!u || F.upgrades[kind] || F.coin < u.cost) return false; if (kind === "plots" && !F.plots.some((p) => !p.open)) return false; F.coin -= u.cost; F.upgrades[kind] = true;
    if (kind === "plots") { let n = 0; for (const p of F.plots) if (!p.open && n < 4) { p.open = true; n++; } F.upgrades.plots = false; F.plotsBought = (F.plotsBought || 0) + 1; } return true; };
  F.morning = () => { for (const p of F.plots) p.watered = !!(F.upgrades.sprinkler && p.crop); F.restock(); };
  return F;
}

/** A farm animal: fed once a day, it gives its produce every so often while fed (a hen an egg a minute, the cow milk every ninety seconds). */
function pkFarmAnimal(o = {}) {
  const P = PK_PRODUCE[o.kind] || PK_PRODUCE.chicken;
  const A = { id: o.id, kind: o.kind || "chicken", fed: false, timer: 0, ready: false, made: 0,
    feed() { if (A.fed) return false; A.fed = true; return true; },
    step(dt) { if (!A.fed || A.ready) return; A.timer += dt; if (A.timer >= P.every) { A.ready = true; A.timer = 0; } },
    collect() { if (!A.ready) return null; A.ready = false; A.made++; return P.item; },
    morning() { A.fed = false; } };
  return A;
}

/** The neighbours: hearts 0 to 10, one gift a day each (a liked thing gives two hearts, anything else one), lines that warm with the hearts,
    and a request board with three small tasks a day (bring some of a crop or produce), each paying coin and a heart. */
function pkNeighbours(o = {}) {
  const R = pkFarmRng((o.seed || 3) + 17), list = (o.list || []).map((n) => ({ ...n }));
  const N = { list, hearts: {}, gifted: {}, requests: [], day: 0, done: 0 };
  for (const n of list) N.hearts[n.id] = 0;
  N.tier = (id) => { const h = N.hearts[id] || 0; return h >= 7 ? "close" : h >= 3 ? "friend" : "new"; };
  N.said = {};
  N.line = (id) => { const n = list.find((q) => q.id === id); if (!n) return ""; const first = String(n.name || "").split(" ")[0], t = N.tier(id);
    if (Array.isArray(n.lines) && n.lines.length) { /* POLISH-B: their own lines (the world's voice), going on through them; a warmer tier starts further in */ const L = n.lines, k = N.said[id] ?? (t === "close" ? Math.min(2, L.length - 1) : t === "friend" ? Math.min(1, L.length - 1) : 0); N.said[id] = k + 1; return `${first}: "${L[k % L.length]}"`; }
    return t === "close" ? `${first} beams: "You're family to this village now. Come by for supper."` : t === "friend" ? `${first} waves: "Your field's looking grand. Saved you a seat at the market."` : `${first} nods: "Morning. Still settling in?"`; };
  N.gift = (id, key, farm) => { const n = list.find((q) => q.id === id); if (!n || N.gifted[id] || !farm || !farm.take(key, 1)) return 0; N.gifted[id] = true; const crop = String(key).split(" ").pop(), liked = (n.likes || []).includes(crop) || (n.likes || []).includes(key); const d = liked ? 2 : 1; N.hearts[id] = Math.min(10, (N.hearts[id] || 0) + d); return d; };
  N.post = (pool = ["turnip", "carrot", "egg", "milk", "pumpkin"]) => { N.requests = []; for (let i = 0; i < 3 && list.length; i++) { const n = list[Math.floor(R() * list.length)], what = pool[Math.floor(R() * Math.min(pool.length, 3 + N.day))], count = what === "pumpkin" ? 1 : 1 + Math.floor(R() * 3); N.requests.push({ id: `req-${N.day}-${i}`, from: n.id, name: n.name, what, count, pay: count * 10 + 8, done: false }); } return N.requests; };
  N.complete = (rid, farm) => { const r = N.requests.find((q) => q.id === rid); if (!r || r.done || !farm) return false; const keys = Object.keys(farm.bag).filter((k) => k === r.what || k.endsWith(" " + r.what)); let have = keys.reduce((s, k) => s + farm.bag[k], 0); if (have < r.count) return false;
    let need = r.count; for (const k of keys) { const t = Math.min(need, farm.bag[k]); farm.take(k, t); need -= t; if (!need) break; } r.done = true; farm.coin += r.pay; N.hearts[r.from] = Math.min(10, (N.hearts[r.from] || 0) + 1); N.done++; return true; };
  N.morning = () => { N.day++; N.gifted = {}; N.post(); };
  N.post();
  return N;
}

/** Decoration on a grid round the house: place, turn and take away fences, benches, lamps, flowerpots and scarecrows; not on the house, the
    plots or each other; saved per player per world (localStorage where there is one, else a store kept for the page). */
function pkDecor(o = {}) {
  const key = o.key || "promis-farm:decor", cx = o.x || 0, cz = o.z || 0, r = o.r || 13, blocked = o.blocked || (() => false);
  const store = (() => { try { if (typeof localStorage !== "undefined" && localStorage) { localStorage.getItem("__pk"); return localStorage; } } catch (e) {} const g = globalThis; g.__pkFarmStore = g.__pkFarmStore || new Map(); return { getItem: (k) => (g.__pkFarmStore.has(k) ? g.__pkFarmStore.get(k) : null), setItem: (k, v) => g.__pkFarmStore.set(k, String(v)), removeItem: (k) => g.__pkFarmStore.delete(k) }; })();
  const D = { items: [], n: 0, key };
  const cellsOf = (it) => { const w = PK_DECOR[it.kind].w, d = PK_DECOR[it.kind].d, rot = (it.rot || 0) % 2, W = rot ? d : w, H = rot ? w : d, out = []; for (let i = 0; i < W; i++) for (let j = 0; j < H; j++) out.push([it.gx + i, it.gz + j]); return out; };
  const fits = (it, skip) => cellsOf(it).every(([gx, gz]) => { const x = cx + gx, z = cz + gz; if (Math.hypot(gx, gz) > r) return false; if (blocked(x, z)) return false; return !D.items.some((q) => q !== skip && cellsOf(q).some(([a, b]) => a === gx && b === gz)); });
  D.place = (kind, gx, gz, rot = 0) => { if (!PK_DECOR[kind]) return null; const it = { id: `d${++D.n}`, kind, gx: Math.round(gx), gz: Math.round(gz), rot: ((rot % 4) + 4) % 4 }; if (!fits(it)) return null; D.items.push(it); D.save(); return it; };
  D.rotate = (id) => { const it = D.items.find((q) => q.id === id); if (!it) return false; const was = it.rot; it.rot = (it.rot + 1) % 4; if (!fits(it, it)) { it.rot = was; return false; } D.save(); return true; };
  D.remove = (id) => { const i = D.items.findIndex((q) => q.id === id); if (i < 0) return false; D.items.splice(i, 1); D.save(); return true; };
  D.at = (it) => ({ x: cx + it.gx, z: cz + it.gz, yaw: (it.rot || 0) * (Math.PI / 2) });
  D.save = () => { try { store.setItem(key, JSON.stringify({ items: D.items, n: D.n })); return true; } catch (e) { return false; } };
  D.load = () => { try { const s = store.getItem(key); if (!s) return false; const j = JSON.parse(s); D.items = (j.items || []).filter((q) => PK_DECOR[q.kind]); D.n = j.n || D.items.length; return true; } catch (e) { return false; } };
  D.load();
  return D;
}

/** The day: a soft reset every `length` seconds of play (ten minutes by default) or when the farmer sleeps; it never makes the sky dark. */
function pkFarmDay(o = {}) { const Y = { t: 0, day: 1, length: o.length || 600, hooks: [], step(dt) { Y.t += dt; if (Y.t >= Y.length) { Y.t -= Y.length; Y.next(); } }, next() { Y.day++; for (const h of Y.hooks) { try { h(Y.day); } catch (e) {} } return Y.day; }, sleep() { Y.t = 0; return Y.next(); }, on(f) { Y.hooks.push(f); } }; return Y; }

/* ---------- in a world ---------- */
function pkFarmWorld(o = {}) {
  const { ctl, bp, scene, H } = o, P = bp.farm; if (!P || !ctl) return null;
  const T3 = typeof THREE !== "undefined" && !!scene, body = ctl.body, seed = (P.seed >>> 0) || 1;
  const player = (typeof globalThis !== "undefined" && globalThis.__pkPlayerId) || "local";
  const inPlot = (x, z) => P.plots.some((p) => Math.abs(p.x - x) < P.cell / 2 + 0.2 && Math.abs(p.z - z) < P.cell / 2 + 0.2);
  const inHouse = (x, z) => Math.hypot(x - P.house.x, z - P.house.z) < P.house.r + 0.5 || Math.hypot(x - P.barn.x, z - P.barn.z) < P.barn.r + 0.5 || Math.hypot(x - P.pond.x, z - P.pond.z) < P.pond.r + 0.5;
  const W = { plan: P, farm: pkFarmState({ seed, coin: P.coin, plots: P.plots }), day: pkFarmDay({ length: P.dayLength }), animals: P.animals.map((a) => pkFarmAnimal(a)),
    folk: pkNeighbours({ seed, list: P.neighbours }), decor: pkDecor({ key: `promis-farm:${bp.id || seed}:${player}`, x: Math.round(P.decor.x), z: Math.round(P.decor.z), r: P.decor.r, blocked: (x, z) => inPlot(x, z) || inHouse(x, z) }),
    hand: "turnip", clock: 0, events: [], paused: false };
  const ev = (kind, d = {}) => { W.events.push({ kind, t: W.clock, ...d }); if (W.events.length > 200) W.events.shift(); if (typeof pkMotionKit === "function") pkMotionKit(ctl, "farm", kind); }; /* front MOTION: each farm action read in the hero's body */
  W.day.on(() => { W.farm.morning(); for (const a of W.animals) a.morning(); W.folk.morning(); ev("morning", { day: W.day.day }); });
  const near = (x, z, r) => Math.hypot(x - body.x, z - body.z) <= r;
  const meshes = { plots: new Map(), crops: new Map(), animals: new Map(), decor: new Map() };
  /* the scene: tilled soil tiles, crop sprouts that grow, a pond, a shipping box, simple living animals, decoration */
  const mat = (c, rough = 0.9) => new THREE.MeshStandardMaterial({ color: (typeof pksKitColor === "function" ? pksKitColor(c, bp) : c), roughness: rough });
  if (T3) {
    try {
      for (const p of W.farm.plots) { const m = new THREE.Mesh(new THREE.BoxGeometry(P.cell - 0.25, 0.12, P.cell - 0.25), mat(p.open ? "#7a5636" : "#5f7a3a")); m.position.set(p.x, (H ? H(p.x, p.z) : 0) + 0.05, p.z); scene.add(m); meshes.plots.set(p.id, m); }
      const pond = new THREE.Mesh(new THREE.CylinderGeometry(P.pond.r, P.pond.r, 0.1, 24), new THREE.MeshStandardMaterial({ color: "#4a8ab0", roughness: 0.2, metalness: 0.1, transparent: true, opacity: 0.85 })); pond.position.set(P.pond.x, (H ? H(P.pond.x, P.pond.z) : 0) + 0.04, P.pond.z); scene.add(pond);
      const box = new THREE.Group(), wood = mat("#9a6a3a"); const b0 = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.8, 0.8), wood); b0.position.y = 0.4; box.add(b0); const lid = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.12, 0.9), mat("#7a4a2a")); lid.position.y = 0.86; box.add(lid); box.position.set(P.box.x, H ? H(P.box.x, P.box.z) : 0, P.box.z); scene.add(box);
      for (const a of W.animals) { const g = new THREE.Group(), cow = a.kind === "cow", s = cow ? 1.4 : 0.45, c = cow ? "#f2efe6" : "#f6f1e4"; const torso = new THREE.Mesh(new THREE.BoxGeometry(s * 0.7, s * 0.6, s * 1.2), mat(c)); torso.position.y = s * 0.75; g.add(torso);
        const head = new THREE.Mesh(new THREE.BoxGeometry(s * 0.45, s * 0.45, s * 0.45), mat(cow ? "#e8e2d6" : "#f6f1e4")); head.position.set(0, s * 1.0, s * 0.72); g.add(head); if (!cow) { const comb = new THREE.Mesh(new THREE.BoxGeometry(s * 0.1, s * 0.18, s * 0.25), mat("#d8402a")); comb.position.set(0, s * 1.3, s * 0.72); g.add(comb); } else { const spot = new THREE.Mesh(new THREE.BoxGeometry(s * 0.72, s * 0.3, s * 0.4), mat("#3a3230")); spot.position.set(0, s * 0.85, -s * 0.1); g.add(spot); }
        for (const [lx, lz] of [[-0.22, 0.4], [0.22, 0.4], [-0.22, -0.4], [0.22, -0.4]]) { if (!cow && lz < 0) continue; const leg = new THREE.Mesh(new THREE.BoxGeometry(s * 0.14, s * 0.5, s * 0.14), mat(cow ? "#e8e2d6" : "#e8a030")); leg.position.set(lx * s, s * 0.25, lz * s); g.add(leg); }
        const pl = P.animals.find((q) => q.id === a.id); g.position.set(pl.x, H ? H(pl.x, pl.z) : 0, pl.z); g.userData.home = [pl.x, pl.z]; g.userData.kitCast = "farm-" + a.kind; /* front LOOK2 */ scene.add(g); let life = null; if (typeof pkCreatureLife === "function") { try { life = pkCreatureLife(g, { legs: cow }); } catch (e) { life = null; } } meshes.animals.set(a.id, { g, life }); }
    } catch (e) { /* the farm still plays without its meshes */ }
  }
  const cropMesh = (p) => { if (!T3) return; const old = meshes.crops.get(p.id); if (old) { scene.remove(old); meshes.crops.delete(p.id); } if (!p.crop) return; const C = PK_CROPS[p.crop], g = new THREE.Group(), s = [0.25, 0.5, 0.8, 1.0][p.stage];
    const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.35 * s, 0.7 * s, 6), mat(C.top)); leaf.position.y = 0.35 * s + 0.1; g.add(leaf); if (p.stage >= 2) { const fruit = new THREE.Mesh(new THREE.SphereGeometry(p.crop === "pumpkin" ? 0.5 * s : 0.25 * s, 10, 8), mat(C.color, 0.6)); fruit.position.y = 0.2; g.add(fruit); }
    g.position.set(p.x, (H ? H(p.x, p.z) : 0) + 0.1, p.z); g.userData.stage = p.stage; scene.add(g); meshes.crops.set(p.id, g); };
  const decorMesh = (it) => { if (!T3) return; const D = PK_DECOR[it.kind], at = W.decor.at(it), g = new THREE.Group(), wood = mat("#a0703a");
    if (it.kind === "fence") { for (const dx of [-0.45, 0.45]) { const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1, 0.12), wood); post.position.set(dx, 0.5, 0); g.add(post); } const rail = new THREE.Mesh(new THREE.BoxGeometry(1, 0.1, 0.06), wood); rail.position.y = 0.7; g.add(rail); }
    else if (it.kind === "bench") { const seat = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.12, 0.5), wood); seat.position.y = 0.45; g.add(seat); const back = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.5, 0.08), wood); back.position.set(0, 0.75, -0.22); g.add(back); }
    else if (it.kind === "lamp") { const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.8, 6), mat("#3a3a3a")); pole.position.y = 0.9; g.add(pole); const glow = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), new THREE.MeshStandardMaterial({ color: "#ffe6a0", emissive: "#ffcf6a", emissiveIntensity: 0.6 })); glow.position.y = 1.85; g.add(glow); }
    else if (it.kind === "flowerpot") { const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.18, 0.35, 10), mat("#b85a3a")); pot.position.y = 0.18; g.add(pot); const fl = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), mat("#e85a8a")); fl.position.y = 0.5; g.add(fl); }
    else { const pole = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.6, 0.1), wood); pole.position.y = 0.8; g.add(pole); const arms = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.1, 0.1), wood); arms.position.y = 1.2; g.add(arms); const hat = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.35, 8), mat("#c8a050")); hat.position.y = 1.75; g.add(hat); }
    const off = D.w > 1 ? 0.5 : 0; g.position.set(at.x + (it.rot % 2 ? 0 : off), H ? H(at.x, at.z) : 0, at.z + (it.rot % 2 ? off : 0)); g.rotation.y = at.yaw; scene.add(g); meshes.decor.set(it.id, g); };
  for (const it of W.decor.items) decorMesh(it);
  const plotMesh = (p) => { const m = meshes.plots.get(p.id); if (m && m.material && m.material.color) m.material.color.set(!p.open ? "#5f7a3a" : p.tilled ? (p.watered ? "#4a3220" : "#7a5636") : "#8a6a44"); };
  /* actions, each needing the farmer close by (the box, the shop, the plot, the animal, the neighbour) */
  const plotAt = (id) => W.farm.plots.find((p) => p.id === id);
  const closeTo = (p, r = 3.2) => !!p && near(p.x, p.z, r);
  W.till = (id) => { const p = plotAt(id); if (!closeTo(p)) return false; const ok = W.farm.till(id); if (ok) { for (const q of W.farm.plots) plotMesh(q); ev("till", { id }); } return ok; };
  W.plant = (id, crop = W.hand) => { const p = plotAt(id); if (!closeTo(p)) return false; const ok = W.farm.plant(id, crop); if (ok) { cropMesh(p); ev("plant", { id, crop }); } return ok; };
  W.water = (id) => { const p = plotAt(id); if (!closeTo(p)) return false; const ok = W.farm.water(id); if (ok) { for (const q of W.farm.plots) plotMesh(q); ev("water", { id }); } return ok; };
  W.harvest = (id) => { const p = plotAt(id); if (!closeTo(p)) return null; const got = W.farm.harvest(id); if (got) { cropMesh(p); plotMesh(p); ev("harvest", got); } return got; };
  W.act = () => { const p = W.farm.plots.filter((q) => q.open).sort((a, b) => Math.hypot(a.x - body.x, a.z - body.z) - Math.hypot(b.x - body.x, b.z - body.z))[0]; if (!closeTo(p)) return null;
    if (p.crop && p.growth >= 1) return W.harvest(p.id); if (p.crop && !p.watered) return W.water(p.id); if (!p.tilled) return W.till(p.id); if (!p.crop) return W.plant(p.id); return null; };
  const atShop = () => near(P.shop.x, P.shop.z, P.shop.r + 6), atBox = () => near(P.box.x, P.box.z, 3.5);
  W.sell = () => { if (!atShop() && !atBox()) return 0; const sum = W.farm.sell(); if (sum) ev("sold", { coin: sum }); return sum; };
  W.buySeed = (crop, n = 1) => atShop() && W.farm.buySeed(crop, n);
  W.upgrade = (kind) => { if (!atShop()) return false; const ok = W.farm.upgrade(kind); if (ok) { for (const q of W.farm.plots) plotMesh(q); ev("upgrade", { kind }); } return ok; };
  const animalNear = (id) => { const pl = P.animals.find((q) => q.id === id), m = meshes.animals.get(id), x = m ? m.g.position.x : pl.x, z = m ? m.g.position.z : pl.z; return near(x, z, 3); };
  W.where = (id) => { const pl = P.animals.find((q) => q.id === id), m = meshes.animals.get(id); return pl ? { x: m ? m.g.position.x : pl.x, z: m ? m.g.position.z : pl.z } : null; };
  /* FEEL-A2: what an animal does plays on its made model (fed, giving its produce, ready again) */
  const animalAct = (id, n) => { const m = meshes.animals.get(id); return m && typeof pkKitAct === "function" ? pkKitAct(m.g, "farm", n) : null; };
  W.feed = (id) => { const a = W.animals.find((q) => q.id === id); if (!a || !animalNear(id)) return false; const ok = a.feed(); if (ok) { ev("feed", { id }); animalAct(id, "emote"); } return ok; };
  W.collect = (id) => { const a = W.animals.find((q) => q.id === id); if (!a || !animalNear(id)) return null; const item = a.collect(); if (item) { W.farm.bag[item] = (W.farm.bag[item] || 0) + 1; ev("collect", { id, item }); animalAct(id, "emote"); } return item; };
  const folkAt = (id) => { try { const a = o.getApi && o.getApi(), L = a && a.life, list = L && (L.npcs || (L.more && L.more.npcs)); const n = list && list.find((q) => String(q.id || (q.n && q.n.id)) === id); const g = n && (n.group || (n.ch && n.ch.group) || n.g); if (g && g.position) return { x: g.position.x, z: g.position.z }; } catch (e) {} const nb = P.neighbours.find((q) => q.id === id); return nb ? { x: nb.home[0], z: nb.home[1] } : null; };
  W.gift = (id, key) => { const at = folkAt(id); if (!at || !near(at.x, at.z, 4)) return 0; const d = W.folk.gift(id, key, W.farm); if (d) ev("gift", { id, key, hearts: W.folk.hearts[id] }); return d; };
  W.line = (id) => W.folk.line(id);
  W.complete = (rid) => { const ok = W.folk.complete(rid, W.farm); if (ok) ev("request-done", { id: rid }); return ok; };
  W.place = (kind, gx, gz, rot = 0) => { const it = W.decor.place(kind, gx, gz, rot); if (it) { decorMesh(it); ev("decor", { kind }); } return it; };
  W.turn = (id) => { const ok = W.decor.rotate(id); if (ok && T3) { const m = meshes.decor.get(id); if (m) { scene.remove(m); meshes.decor.delete(id); } decorMesh(W.decor.items.find((q) => q.id === id)); } return ok; };
  W.unplace = (id) => { const ok = W.decor.remove(id); if (ok && T3) { const m = meshes.decor.get(id); if (m) { scene.remove(m); meshes.decor.delete(id); } } return ok; };
  W.sleep = () => (near(P.bed.x, P.bed.z, P.house.r + 4) ? W.day.sleep() : 0);
  /* the hud: coin, the seed in hand, the day, the board */
  let hud = null; if (typeof document !== "undefined" && document.body) { try { hud = document.createElement("div"); hud.className = "pk-kit-status"; hud.style.cssText = "position:fixed;left:16px;bottom:96px;font:600 13px system-ui;color:#fff;text-shadow:0 1px 2px #000;pointer-events:none;z-index:6;max-width:46vw"; document.body.appendChild(hud); } catch (e) { hud = null; } }
  /* keys: F tend the plot in front (till, plant, water, harvest), 1 to 4 pick the seed, V sell (box or shop), B buy one of the seed in hand at the shop (POLISH-B), K feed or gather the animal near you, G give the nearest neighbour your first crop, X place a fence, Z sleep in the house */
  const SEEDS = Object.keys(PK_CROPS);
  if (typeof addEventListener === "function") addEventListener("keydown", (e) => { if (W.paused) return; const c = e.code;
    if (c === "KeyF") W.act(); else if (/^Digit[1-4]$/.test(c)) W.hand = SEEDS[+c.slice(5) - 1]; else if (c === "KeyV") W.sell(); else if (c === "KeyB") { if (W.buySeed(W.hand, 1)) ev("bought", { crop: W.hand }); } else if (c === "KeyZ") W.sleep();
    else if (c === "KeyK") { for (const a of W.animals) { if (!animalNear(a.id)) continue; if (!W.collect(a.id)) W.feed(a.id); break; } }
    else if (c === "KeyG") { const key = Object.keys(W.farm.bag)[0]; if (key) for (const nb of P.neighbours) if (W.gift(nb.id, key)) break; }
    else if (c === "KeyX") W.place("fence", Math.round(body.x - Math.round(P.decor.x)), Math.round(body.z - Math.round(P.decor.z))); });
  W.update = (dt0) => {
    if (W.paused || globalThis.__pkPlayHud) return; /* LF9: a game whose own code runs is that game: the farm under it does not tick */ const dt = Math.max(0, dt0 || 0); W.clock += dt; W.day.step(dt);
    const before = W.farm.plots.map((p) => p.stage); W.farm.step(dt); W.farm.plots.forEach((p, i) => { if (p.stage !== before[i]) cropMesh(p); });
    for (const a of W.animals) { const was = a.ready; a.step(dt); if (a.ready && !was) animalAct(a.id, "emote"); } /* FEEL-A2: an animal shows its produce is ready */
    for (const [, m] of meshes.animals) { if (m.life && m.life.tick) { try { m.life.tick(Math.min(0.1, dt), { group: m.g, hero: { x: body.x, z: body.z }, home: m.g.userData.home, ground: H || null }); } catch (e) {} } }
    if (hud) { const ripe = W.farm.plots.filter((p) => p.crop && p.growth >= 1).length, req = W.folk.requests.filter((r) => !r.done).map((r) => `${r.name.split(" ")[0]}: ${r.count} ${r.what}`).join(", ");
      hud.textContent = `Day ${W.day.day}   Coin ${W.farm.coin}   Seed: ${W.hand} (${W.farm.seeds[W.hand] || 0}, shop ${W.farm.stock[W.hand] ?? 0})   Ripe ${ripe}${req ? `   Board: ${req}` : ""}`; } };
  if (o.stage && o.stage.loop) o.stage.loop((dt) => W.update(Math.min(0.1, dt || 0.016)));
  return W;
}
