import { describe, it, expect } from "vitest";
import fs from "node:fs";

/* Landscapes, the moving hour and flight. Seen and flown in a headless browser in the Emberwake proof (the Vale by day, at the golden hour
   and at night; a beacon lit by dragonfire through real mouse input after 37 frames); these keep the pieces in place. */
const kit = fs.readFileSync("engine/src/9-kit.js", "utf8"), cine = fs.readFileSync("engine/src/33-cinema.js", "utf8"), ew = fs.readFileSync("engine/kit-demos/emberwake.js", "utf8");
describe("landscapes", () => {
  it("land takes its own form, its own paint or a painted picture from above", () => {
    expect(kit).toContain('typeof o.shape === "function" ? (x, z) => o.shape(x, z, hBase(x, z)) : hBase'); expect(kit).toContain('typeof o.paint === "function"'); expect(kit).toContain("mat.map = o.map;");
  });
  it("one model is drawn at many spots as instances", () => { expect(kit).toContain("async function scatter(r, spots, o = {})"); expect(kit).toContain("new THREE.InstancedMesh(m.geometry, m.material, list.length)"); expect(kit).toContain("scatter, flyer, viewmodel,"); });
  it("the hour moves: sky, sun then moon, haze, mountains and light follow, and the sky's light on surfaces is made again", () => {
    expect(cine).toContain("const setDay = (k) =>"); expect(cine).toContain("tintRanges(rockC,"); expect(cine).toContain("if (Math.abs(k - envK) > 0.08) { envK = k; env();"); expect(cine).toContain("if (envRT) envRT.dispose();"); expect(kit).toContain("daylight(k) { if (cine) cine.setDay(k); }");
  });
});
describe("flight", () => {
  it("banks, gains speed in a dive, follows the land and slides round solids", () => {
    expect(kit).toContain("function flyer(o = {})"); expect(kit).toContain("- Math.sin(f.pitch) * base * 0.55"); expect(kit).toContain("Math.max(gnd(f.x, f.z), gnd(f.x + Fw.x * f.speed * 0.5, f.z + Fw.z * f.speed * 0.5)) + flo"); expect(kit).toContain("for (const s of o.solids || [])");
  });
});
describe("Emberwake", () => {
  it("is built from all of it, with seven beacons that bring the night", () => {
    for (const k of ['art: "cinematic"', "kit.flyer(", "kit.scatter(", "stage.daylight(", "stage.water(", "shape,", "map: paintLand()"]) expect(ew).toContain(k);
    expect(ew.match(/\["The [A-Z][^"]+", /g)!.length).toBe(7); expect(ew).toContain("wantHour = 0.86 - 0.79 * (lit / 7)");
  });
  it("the land is alive up close and from afar: turf weave near the eye, relief in the light, cloud shadows crossing it, crags on the rim", () => {
    expect(kit).toContain("const PK_TIME = { value: 0 };"); expect(kit).toContain("PK_TIME.value += dt;"); expect(kit).toContain("pkShade = { value: +o.cloudShadows || 0 }"); expect(kit).toContain("#include <normal_fragment_maps>");
    expect(ew).toContain("cloudShadows: 0.3"); expect(ew).toContain("the rim is crags and ridges");
  });
  it("no two trees are the same green: every instance may carry its own tint", () => { expect(kit).toContain('im.setColorAt(i, TC.set(sp.tint || "#ffffff"))'); expect(ew).toContain("tint: new THREE.Color("); });
  it("cloud banks hang in the world and take the colour of the hour", () => { expect(cine).toContain("const makePuffs = (p = {}) =>"); expect(cine).toContain("tintPuffs();"); expect(kit).toContain("clouds(o = {}) { if (cine) return cine.puffs({ toon: artName === \"anime\", ...o }); if (!plainSky)"); expect(ew).toContain("stage.clouds("); });
  it("water knows its depth: pale shallows, dark deeps, foam on every shore, a slow swell where ripples would shimmer", () => {
    expect(cine).toContain('const has = typeof w.depth === "function"'); expect(cine).toContain("float foam ="); expect(cine).toContain("nonPerturbedNormal, smoothstep(45.0, 260.0, wd)"); expect(kit).toContain("water(mesh, color = \"#2a7fb0\", tile = 20, w) { pkWaterAdd(mesh, w); if (cine) return cine.water(mesh, color, tile, w);"); expect(ew).toContain("depth: (x, z) => -H(x, z)");
  });
  it("the dragon has a body that can fly: a tail of six bones, a neck, two legs and wings that hinge at the shoulder, and no vertex is left without a bone", () => {
    const b = fs.readFileSync("public/games/emberwake/dragon.glb"), jl = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + jl).toString()), bin = b.subarray(20 + jl + 8), names = j.skins[0].joints.map((k: number) => j.nodes[k].name);
    for (const k of ["body", "wing_l", "tip_l", "wing_r", "tip_r", "head", "leg_l", "leg_r", "tail0", "tail5"]) expect(names, k).toContain(k);
    const prim = j.meshes[0].primitives[0], wa = j.accessors[prim.attributes.WEIGHTS_0], ja = j.accessors[prim.attributes.JOINTS_0], wo = j.bufferViews[wa.bufferView].byteOffset, jo = j.bufferViews[ja.bufferView].byteOffset, used = new Set<number>(); let worst = 0;
    for (let v = 0; v < wa.count; v++) { let sum = 0; for (let c = 0; c < 4; c++) { const w = bin.readFloatLE(wo + (v * 4 + c) * 4); sum += w; if (w > 0.3) used.add(bin.readUInt16LE(jo + (v * 4 + c) * 2)); } worst = Math.max(worst, Math.abs(sum - 1)); }
    expect(worst).toBeLessThan(1e-4); expect(used.size).toBeGreaterThanOrEqual(14); expect(j.accessors[j.skins[0].inverseBindMatrices].count).toBe(names.length);
    /* the tail no longer hangs on a wing: nothing low and behind her is weighted to one */
    const pa = j.accessors[prim.attributes.POSITION], pv = j.bufferViews[pa.bufferView], po = (pv.byteOffset || 0) + (pa.byteOffset || 0), st = pv.byteStride || 12; let wrong = 0;
    for (let v = 0; v < pa.count; v++) { const y = bin.readFloatLE(po + v * st + 4), z = bin.readFloatLE(po + v * st + 8); if (y < 0.3 && z < -0.1) for (let c = 0; c < 4; c++) if (bin.readFloatLE(wo + (v * 4 + c) * 4) > 0.05 && /wing|tip/.test(names[bin.readUInt16LE(jo + (v * 4 + c) * 2)])) wrong++; }
    expect(wrong).toBe(0);
    for (const k of ["tail_end"]) expect(names).toContain(k);
    for (const k of ['model: "./nextlevel/dragon-rigged.glb"', "kit.wings(dragon, {", "wings.update(dt, { air: f.air, pitch: f.attitude, roll: f.roll"]) expect(ew).toContain(k);
  });
  it("a winged creature is flown bone by bone, from standing on the ground to full flight", () => {
    const w = fs.readFileSync("engine/src/94-wings.js", "utf8");
    for (const k of ["function wingRig(ch, o = {})", "S.gliding = level && S.cyc % 7.5 > 3.9", "const dive = cl((-pitch - 0.12) / 0.6)", "her wings stay wide until her feet are down, then fold", "W.tail[i].quaternion.copy(q3).slerp(q2, air)", "she looks into her turns in the air", "mouth(pos, dir)", "seat() {"]) expect(w).toContain(k);
    expect(kit).toContain("wings: (ch, o) => wingRig(ch, o), flame: (o) => flameStream(o)");
  });
  it("a flyer has weight, can land where there is ground, stand, and take off again", () => {
    for (const k of ["f.heading += wrap(f.yaw - f.heading) * Math.min(1, dt * weight)", 'mode: "fly"', "canLand(x, z) {", "land() { if (f.mode !== \"fly\") return false;", "rise() { if (f.mode !== \"ground\") return false;", "the flare: nose up, wings wide and beating hard", 'f.mode = "ground"', "opt.aim (0..1)", "place(x, y, z, yaw = f.heading)"]) expect(kit).toContain(k);
    expect(kit).toContain("if (y < (o.water ?? 0) + 0.6) return false;");
  });
  it("fire pours as a jet that licks, thins and smokes, with sparks and its own light", () => {
    const w = fs.readFileSync("engine/src/94-wings.js", "utf8");
    for (const k of ["function flameStream(o = {})", "emit(pos, dir, base, dt, power = 1)", "THREE.AdditiveBlending", "uSmoke", "new THREE.PointLight("]) expect(w).toContain(k);
    expect(ew).toContain("kit.flame({ scene,"); expect(ew).toContain("flame.emit(mouth, mdir,"); expect(ew).not.toContain("PointsMaterial({ size: 5.5");
  });
  it("Emberwake lets the rider land her, step down, walk the Vale, light a beacon by hand and mount again", () => {
    for (const k of ['fly.mode === "ground" && input.hit("KeyE")', "walk.update(dt)", "wings.seat()", "<b>F</b> Land", "<b>E</b> Mount", "<b>E</b> Light the beacon", "kindle(byHand)", "kit.controller({ camera, physics: phys, input, character: rider"]) expect(ew).toContain(k);
  });
  it("a first-person weapon is held in two arms, drawn over the world, and moves like a held thing", () => {
    const v = fs.readFileSync("engine/src/96-viewmodel.js", "utf8"), rl = fs.readFileSync("engine/kit-demos/ridgeline.js", "utf8");
    for (const k of ["function viewRig(o = {})", "stage.overlay(scene, cam)", "the grip and the stock hang at the back: the muzzle is the other end", "fire(power = 1)", "reload(sec = 1.6)", "muzzleWorld(out = V())", "the kick is a spring", "the light of the world falls on the weapon"]) expect(v).toContain(k);
    for (const k of ["overlay(sc, cam) {", "renderer.clearDepth(); renderer.render(ov.scene, ov.camera);", "async function viewmodel(o = {})", 'get view() { return first ? "first" : "third"; }', "api.lookX = lk.x", "api.pace = Math.hypot(body.vx, body.vz)"]) expect(kit).toContain(k);
    for (const k of ['view: "first"', "await kit.viewmodel({ stage,", "vm.update(dt, { pace: ctl.pace", "vm.muzzleWorld(", "vm.reload(1.7)", 'input.hit("KeyV")']) expect(rl).toContain(k);
  });
  it("every kit.hud carries the interface of a finished game, and a menu with options that are remembered", () => {
    const w = fs.readFileSync("engine/src/97-hud.js", "utf8"), rl = fs.readFileSync("engine/kit-demos/ridgeline.js", "utf8");
    for (const k of ["objective(title", "stat(id, label, value)", "compass(cam, marks", "radar(cam, blips", "ammo(mag, reserve", "vitals(o = {})", "boss(name, v", "subtitle(who, line", "prompt(html)", "crosshair(o = {})", "hit(kill = false)", "hurt(cam, x, z", "feed(html", "place(name, sub", "speedo(v, o", "marker(id, cam, pos", "menu(o = {})", 'localStorage.setItem("pk-settings"', 'b.setAttribute("data-play", "")']) expect(w).toContain(k);
    expect(w).not.toMatch(/\u2014/); expect(kit).toContain("return Object.assign(api, hudWidgets(root, { volume }));"); expect(kit).toMatch(/quality\(q\) \{ (if \(q == null\) return qNow;|return qSet\(q\); \})/); expect(kit).toContain("if (q == null) return qNow;"); /* closer 8: front PERF moved the body into qSet (auto, high, low); asking with no level still answers the current one */ expect(kit).toContain("function volume(v)");
    for (const k of ["ui.menu({ title: \"Ridgeline\"", "ui.objective(", "ui.compass(camera", "ui.radar(camera", "ui.vitals(", "ui.ammo(mag, reserve", "ui.crosshair(", "ui.hit(true)", "ui.hurt(camera, e.x, e.z", "ui.subtitle(\"Vale\"", 'escape: "resume"']) expect(rl).toContain(k);
  });
  it("a sports car is drawn from its own lines, a road is graded into the land, and a car is driven on it with grip that can be lost", () => {
    const c = fs.readFileSync("engine/src/98-car.js", "utf8"), vp = fs.readFileSync("engine/kit-demos/vesper.js", "utf8");
    for (const k of ["function sportsCar(color", "a metal lacquer: the sky and the evening are in it", "the glow round her lamps", "wound to face the sky", "function roadRibbon(points, o = {})", "level(x, z, h, verge", "near(x, z, reach = 60)", "pilot(c, o2 = {})", "road.contain = (c, room = 0.95)", "function carDrive(o = {})", "held to what the tyres will give", "she holds a gear until well under its floor", "skid marks", "the engine is sung, not sampled"]) expect(c).toContain(k);
    expect(kit).toContain("road: (pts, o) => roadRibbon(pts, o), car: (o) => carDrive({ volume, ...o })"); expect(kit).toContain('if (kind === "sport" || kind === "coupe" || kind === "hyper") return sportsCar(');
    for (const k of ["kit.road(pts, {", "shape: (x, z) => road.level(x, z, hill(x, z))", 'kit.carModel(CAR,', "kit.car({ vehicle: v,", "road.pilot(r, {", "ui.speedo(car.kmh", "paths: [PATH]", "car.place(p.x, p.z, p.yaw)"]) expect(vp).toContain(k);
  });
  it("the weapon is held in real hands, and shows its own rounds on a lit glass that counts down", () => {
    const v = fs.readFileSync("engine/src/96-viewmodel.js", "utf8"), rl = fs.readFileSync("engine/kit-demos/ridgeline.js", "utf8");
    for (const k of ["const hand = (m, curls, thumbCurl = 0.5)", "for (let f = 0; f < 4; f++)", "forearm = (wrist, elbow) =>", "the right hand: palm on the right of the grip", "count(n, max, label) { showCount(n, max, label); }", "const low = max ? n <= max * 0.25 : n <= 3", "o.display !== false"]) expect(v).toContain(k);
    expect(rl).toContain("vm.count(mag, MAG,");
  });
  it("flat models can be given a weathered surface, in the world's own space, instanced copies included", () => {
    const sf = fs.readFileSync("engine/src/99-surface.js", "utf8");
    for (const k of ["function surfaceDetail(obj, o = {})", "#ifdef USE_INSTANCING", "grime that has run down the walls", "sdMoss", "m.isSkinnedMesh"]) expect(sf).toContain(k);
    expect(kit).toContain("surface: (obj, o) => surfaceDetail(obj, o)"); expect(ew).toContain("kit.surface(m, {"); expect(fs.readFileSync("engine/kit-demos/ridgeline.js", "utf8")).toContain("kit.surface(m, { moss: 0.8");
  });
  it("has a sword fight with weight: a chain, a heavy blow, a roll that cannot be struck, a guard, and the world holding its breath", () => {
    const ml = fs.readFileSync("engine/src/991-melee.js", "utf8");
    for (const k of ["function meleeFight(o = {})", "if (o.cuts) o.cuts.slice(0, 3)", "if (m.rolling) return 0;", "return amount * 0.2;", "m.want = heavy ? \"heavy\" : \"light\"", "stage.hitStop(mv.stop || 0.06)", "the next blow begins once this one has struck", "!ctl.climbing"]) expect(ml).toContain(k);
    for (const k of ["hitStop(sec = 0.07, scale = 0.04)", "shake(amount = 0.25, sec = 0.3)", "the shake is only in the picture", "melee: (o) => meleeFight(o),", "boss: (o) => bossFoe(o), mount: (o) => mountRide(o)"]) expect(kit).toContain(k);
    expect(fs.readFileSync("engine/src/97-hud.js", "utf8")).toContain("number(cam, pos, text, o = {})");
    expect(fs.readFileSync("engine/src/3-characters.js", "utf8")).toContain("act(name, speed = 1, whole)");
  });
  it("has a boss that shows its blows, staggers, keeps to its ground and grows worse by thirds", () => {
    const ml = fs.readFileSync("engine/src/991-melee.js", "utf8");
    for (const k of ["function bossFoe(o = {})", 'id: "slam"', 'id: "swipe"', 'id: "charge"', 'id: "throw"', "phase: 2 }", "where a blow will fall is drawn on the ground before it falls", 'ev.push({ t: "phase", n: B.phase })', 'ev.push({ t: "stagger" })', "B.open ? 1.5 : 1", "it keeps to its own ground", "a tint, never a repaint", "o.projectile ||"]) expect(ml).toContain(k);
  });
  it("lets a hero ride a beast and climb a ledge", () => {
    const mt = fs.readFileSync("engine/src/992-mount.js", "utf8");
    for (const k of ["function mountRide(o = {})", "where its back is", "mount() {", "dismount() {", "what is too steep ahead", "M.lean", "o.legs ?? 0.3", "Returns true while the rider is up", "astride: each limb bone is turned so that it points where a rider's would", "S reins it in, and backs it up once it has stopped", "the camera comes round behind it as it runs", "it turns in an arc, not on the spot", "pelvis.matrixWorld", "two skeletons are known"]) expect(mt).toContain(k);
    const cr = fs.readFileSync("engine/src/98-car.js", "utf8"); for (const k of ["assist = o.assist ?? 2.2", "give = mu * G * down * assist", "dt * (st ? 13 : 15)"]) expect(cr).toContain(k); /* a car that turns in like a racing game, not like a road car on a keyboard */
    for (const k of ["const reachUp = o.climb === false ? 0 : o.climb === true || o.climb == null ? 2.3 : +o.climb || 0", "on a ledge: up by the arms, then over the lip and onto his feet", "top - body.y <= reachUp && top - here > 1.2", "climbing: false"]) expect(kit).toContain(k);
  });
  it("Cairnfall is ride, climb, then a duel, on the kit's own systems and models that exist", () => {
    const cf = fs.readFileSync("engine/kit-demos/cairnfall.js", "utf8");
    for (const k of ["kit.mount({", "climb: true", "kit.melee({", "kit.boss({", "ui.boss(", "ui.number(camera,", "sword.take(e.damage, boss.x, boss.z)", "if (!riding) sword.update(dt)", "phys.add(x, base, z, 3.2, hgt + 0.7, 3.2)"]) expect(cf).toContain(k);
    for (const m of cf.matchAll(/"\.\/((?:spirebreak|shattermoon)\/[a-z/-]+\.glb)"/g)) expect(fs.existsSync("public/games/" + m[1]), m[1]).toBe(true);
    expect(fs.existsSync("public/games/cairnfall.html")).toBe(true);
    const docs = fs.readFileSync("src/lib/engine.ts", "utf8"); for (const k of ["A SWORD FIGHT AND A BOSS", "kit.melee({", "kit.boss({", "CLIMBING: kit.controller({ ..., climb: true })", "RIDING: const ride = kit.mount({", "stage.hitStop(sec, scale)"]) expect(docs).toContain(k);
  });
  it("drives a sculpted car whose wheels were cut free, and plays a generated hero", () => {
    const cr = fs.readFileSync("engine/src/98-car.js", "utf8"), vp = fs.readFileSync("engine/kit-demos/vesper.js", "utf8"), cf = fs.readFileSync("engine/kit-demos/cairnfall.js", "utf8"), sp = fs.readFileSync("scripts/split-wheels.py", "utf8");
    for (const k of ["function carFromModel(root, o = {})", '["wheel_fl", "wheel_fr", "wheel_rl", "wheel_rr"]', "spin.attach(p)", "a tyre is rubber whatever colour the generator let bleed onto it", "pkHue", "pkRp"]) expect(cr).toContain(k);
    expect(kit).toContain("carModel: async (r, o = {}) => carFromModel(await model(r, { height: o.height || 1.12 }), o)");
    for (const k of ["triangles that bridged a wheel and the body", "one size for all four", '"wheel_" + name']) expect(sp).toContain(k);
    expect(vp).toContain('kit.carModel(CAR, { height: 1.1, hue, repaint: "#c8440f" })'); expect(cf).toContain('model: "./nextlevel/thorn.glb"');
    for (const f of ["hypercar-split.glb", "thorn.glb", "tide.glb", "cog.glb", "dragon.glb"]) expect(fs.existsSync("public/games/nextlevel/" + f), f).toBe(true);
    const gh = fs.readFileSync("scripts/gen-hq.mjs", "utf8"); for (const k of ['a.engine === "tripo"', "/generation/image-to-model", "/account/balance", "async function liftAlbedo(buf, gamma)", "--pictures"]) expect(gh).toContain(k);
    expect(fs.readFileSync("scripts/rig-figure.mjs", "utf8")).toContain("!opt.armAt");
  });
  it("the new dragon, sculpted by Tripo and rigged here, has wings, a neck, four legs and a tail of bones, and every vertex has its bones", () => {
    const b = fs.readFileSync("public/games/nextlevel/dragon-rigged.glb"), jl = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + jl).toString()), bin = b.subarray(20 + jl + 8), names = j.skins[0].joints.map((k: number) => j.nodes[k].name);
    for (const k of ["body", "wing_l", "tip_l", "wing_r", "tip_r", "head", "leg_l", "leg_r", "hind_l", "hind_r", "tail0", "tail5", "tail_end"]) expect(names, k).toContain(k);
    const prim = j.meshes[0].primitives[0], wa = j.accessors[prim.attributes.WEIGHTS_0], ja = j.accessors[prim.attributes.JOINTS_0], wo = j.bufferViews[wa.bufferView].byteOffset, jo = j.bufferViews[ja.bufferView].byteOffset, used = new Set<number>(); let worst = 0;
    for (let v = 0; v < wa.count; v++) { let sum = 0; for (let c = 0; c < 4; c++) { const w = bin.readFloatLE(wo + (v * 4 + c) * 4); sum += w; if (w > 0.3) used.add(bin.readUInt16LE(jo + (v * 4 + c) * 2)); } worst = Math.max(worst, Math.abs(sum - 1)); }
    expect(worst).toBeLessThan(1e-4); expect(used.size).toBeGreaterThanOrEqual(15); expect(j.accessors[j.skins[0].inverseBindMatrices].count).toBe(names.length);
    const rw = fs.readFileSync("scripts/rig-wyrm.py", "utf8"); for (const k of ["each wing is measured as it came", "stretched triangles", "the sheet trails level once she has tipped forward"]) expect(rw).toContain(k);
    const wg = fs.readFileSync("engine/src/94-wings.js", "utf8"); for (const k of ['B("hind_l"), B("hind_r")', "(o.neck ?? -0.9) * air"]) expect(wg).toContain(k);
    expect(ew).toContain("kit.wings(dragon, { tilt: 0.3, neck: 0.12,");
  });
  it("uses only models that are in the repository", () => {
    for (const m of ew.matchAll(/(SM|SB|SS) \+ "([a-z/-]+\.glb)"/g)) { const dir = { SM: "public/games/shattermoon/", SB: "public/games/spirebreak/env/", SS: "public/games/spellshot/" }[m[1] as "SM"]; expect(fs.existsSync(dir + m[2]), dir + m[2]).toBe(true); }
    for (const m of ew.matchAll(/"\.\/((?:spirebreak|shattermoon|spellshot|emberwake)\/[a-z/-]+\.glb)"/g)) expect(fs.existsSync("public/games/" + m[1]), m[1]).toBe(true);
  });
});
