/* CODER: the play API a game's own code is written against, on the server's side.
   The engine half is engine/src/99999k-play-api.js (pkPlayApi, pkRunPlay). This file holds the names (they must equal the engine's: a test
   holds them together), the reference given to the model, the static checks and the dry run: the code is compiled and played for some seconds
   against a stand-in G in a node:vm context with a time limit per frame, with scripted input, so a game that throws, never draws a HUD or has
   no way to end is caught before anyone sees it. */
import vm from "node:vm";

/** Every name of G, by namespace. "" is G itself. */
export const PLAY_API: Record<string, string[]> = {
  "": ["version", "kit", "world", "THREE", "state", "hero", "cam", "spawn", "enemy", "shoot", "fx", "time", "over", "enemies", "things", "ground", "dist", "dist2", "rand", "near", "room", "space", "cup", "input", "hud", "sound", "every", "after", "repeat", "win", "lose", "onWin", "onLose", "restart", "stop", "track", "fps", "level", "interior", "tower", "planet", "flight", "blast", "aura", "anim", "kits", "net"],
  hero: ["hp", "maxHp", "armor", "iframes", "speedMul", "jumpMul", "x", "y", "z", "onGround", "yaw", "pos", "forward", "place", "push", "launch", "hurt", "heal", "hold", "act", "model"],
  cam: ["mode", "distance", "fov", "shake", "yaw", "object"],
  spawn: ["box", "ball", "cylinder", "model", "light"],
  fx: ["burst", "shake", "flash", "slowmo", "hitStop", "beam", "glow"],
  fps: ["enable", "spawn", "shooter"],
  level: ["plan", "build"],
  interior: ["plan", "draw"],
  tower: ["build", "layout"],
  planet: ["build"],
  flight: ["enable"],
  blast: ["fire", "beam"],
  aura: ["charge"],
  anim: ["play", "define", "list"],
  input: ["down", "pressed", "axis", "mouse", "onKey", "onClick"],
  hud: ["text", "bar", "toast", "big", "clear", "screen"],
  net: ["online", "host", "id", "players", "shared", "send", "listen"],
  sound: ["play", "music"],
};

/** The reference the model writes against. Compact on purpose: every line is a promise the engine keeps. */
export const PLAY_REFERENCE = `PROMIS PLAY API (v1). Your code is the BODY of: async function play(G) { ... }. It runs once after the world is built.
World units are metres, y is up. The hero already exists, walks, runs, jumps (Space) and is followed by the camera; WASD or arrows move.
Register per-frame logic with G.every((dt, G) => {...}); never write while(true) or busy loops; no fetch, import, eval, parent, top, cookies.

G.state                         a plain object for your own game state (score, wave, phase...)
G.time / G.over                 seconds since start / null | "win" | "lose"
G.every(fn(dt,G)) -> off()      every frame
G.after(sec, fn) ; G.repeat(sec, fn) -> off()
G.win(msg) ; G.lose(msg) ; G.onWin(fn) ; G.onLose(fn) ; G.restart() ; G.stop()
G.rand(a=0,b=1) (seeded) ; G.dist(a,b) 3D ; G.dist2(a,b) flat ; G.near(a,b,r) ; G.ground(x,z) -> ground height
G.room(name) -> {name,x,z,y,floor,x0,x1,z0,z1} | null   a room or named place of the built world (y = its floor height); place things INSIDE it
G.space -> {rooms:[...], bounds:{x0,x1,z0,z1,floors}|null, inside(x,z)}   everything you place must be inside the bounds
G.race -> null, or the built-in kart race: {lap, laps, place, field, item, time, done, started, setLaps(n)}; when it exists, read laps, place and items from it and call G.race.setLaps(n) to match your rules: never count laps yourself and never draw a second lap or place counter; your HUD shows G.race's numbers. G.cup.list -> [{name, theme, index, spawn}] (a cup of circuits, one per world of the design); G.cup.current; G.cup.go(indexOrName, {laps}) moves the race to that circuit

G.hero: x y z (read) onGround yaw hp maxHp armor speedMul jumpMul
  pos() forward() -> {x,y,z} ; place(x,y?,z) ; push(vx,vy,vz) ; launch(vy) ; hurt(n, from?) ; heal(n)
  hold(ref, kind?) async: a weapon in his right hand: one of this world's own models, or Promis's own by name ("starneedle" wand, "sparkpistol", "boltcaster" rifle, "bramblebow", "emberlance" spear, "mallet", "potlobber" staff, "hexrepeater"); kind is "sword","bow","staff","wand","pistol","rifle","spear","hammer"; hold(null) empties the hand
  act(name): play a motion on the hero: "attack","cast","hurt","jump","dash","cheer","fall","down","revive","throw","block","kick","spin"
G.cam: mode("third"|"first"|"top"|"side"|"chase") ; distance(m) ; fov(deg) ; shake(0..1) ; yaw (get/set)
G.input: down(code) pressed(code) (only the frame it went down) axis() -> {x,z} in -1..1 ; mouse {down,right,dx,dy}
  onKey(fn(code, isDown)) ; onClick(fn(mouse)). Codes: KeyW KeyA KeyS KeyD KeyE KeyF KeyQ KeyR Space ShiftLeft Digit1..Digit9 ArrowUp...
G.spawn: box({x,z,y?,w,h,d,color,glow?,solid?,tag?,yaw?}) ball({x,z,y?,r,color,glow?,solid?,tag?}) cylinder({x,z,y?,r,h,color,solid?,tag?})
  model(ref,{x,z,y?,height,yaw?,solid?,tag?,color?}) async, ref = this world's own "assets/3d/<id>.glb", a "cc0:<id>" library model or "lib:nature/Pine_1"; a model still being made is stood in for by one of Promis's own of its kind (a chest, a stall, a lantern, a boat) and swaps itself in when ready; light({x,z,y?,color,power,range})
  each returns a Thing: x y z tag data alive ; move(x,y|null,z) spin(dy) scale(s) color(c) show(bool) remove()
G.things(tag?) -> live things
G.enemy({x,z,hp,speed,damage,brain:"chase"|"patrol"|"turret"|"flee"|"still",range,reach,fireEvery,color,h,r,model?,onDie(e),onHit(e,n)})
  -> Enemy (a Thing) with hp maxHp brain speed damage shoots(bool, set to true to shoot at range) ; hit(n, from?) ; remove()
  Enemies move, hurt the hero on touch and die by themselves. G.enemies() -> live enemies.
G.shoot({x?,y?,z?,dx?,dy?,dz?,speed,damage,color,r,life,from:"hero"|"enemy",onHit(e)}) a glowing shot; from the hero it flies where he faces
  unless a direction is given; it hits the first enemy (or the hero, for enemy shots).
G.hud: text(id, html, pos) bar(id, 0..1, pos, label, color) toast(msg, ms) big(msg, ms) clear(id) ; pos: tl tr bl br tc bc c
G.sound.play(name): hit zap whoosh coin pickup levelup hurt explode bell sting step creak pluck animal ; G.sound.music(name)
G.fx: burst(x,y,z,color,n) shake(a) flash(color, sec) slowmo(scale, sec) hitStop(sec=0.07) (freeze a beat when a blow lands)
  beam(a,b,{color,width?,life?,pulse?}) -> {move(a,b),color(c),show(on),remove()}: a laser or ray of light, a bright core in a soft glow, from point a to b ({x,y,z}); use it for every laser, ray or beam, never a thin box or a line
  glow(thingOrPoint,{color,size?,y?,pulse?}) -> {move(p),remove()}: a soft halo round a thing or a point (a coin's shine, a lamp, a pickup)
REAL OBJECTS ARE MODELS: a coin, a sack, a vault door, a desk, a machine, a car is G.spawn.model (this world's own models or a "cc0:<id>" library model), never a box, ball or cylinder; primitives are only for effects, markers, zones and invisible triggers
G.cam.mode(m) works in any world: "first" (eyes), "third", "chase" (close behind), "top", "side"; G.cam.mode() reads it.

TOOLBOX BLOCKS (combine freely; each steps itself; a missing block is reported, never thrown):
G.track({points:[{x,z}...] closed loop, theme:"meadow"|"city"|"jungle"|"desert"|"snow"|"space"|"lava"|"beach"|"mountain"|"candy" (the one each world of the design asks for; candy only for a world made of sweets), grandstands, clear, seed})
  e.g. G.track({ points: [{x:-40,z:0},{x:0,z:-30},{x:40,z:0},{x:0,z:30}], theme: "city" });  // grandstands, crowd and scenery round your loop
G.fps.enable({weapon:{name,mag,reserve,damage,rpm,reload,range}, enemies:[{x,z,patrol,kind:"rifle"|"heavy",hp}], cover:[{x,z,w,d,h}], objective:{x,z,name}, health, theme, foe})
  -> shooter {foes, hp, kills, won, gun, fire(), reload()}; G.fps.spawn({x,z,patrol,kind}) adds a guard; G.fps.shooter reads it.
  e.g. G.cam.mode("first"); const s = G.fps.enable({ weapon: { name: "arc pistol", mag: 8, damage: 34 }, enemies: [{ x: 10, z: 4, kind: "rifle" }] });
G.level.plan({place, words, seed}) -> {interior, fps, spawn} as data ; G.level.build({...}) plans AND draws it (rooms, corridors, doors, cover)
G.interior.plan({place:"a haunted hospital"|"a pirate ship"|..., seed}) -> {interior, spawn} ; G.interior.draw({interior, at:{x,z}}) draws rooms solid
  e.g. const lv = G.level.build({ place: "a flooded museum", seed: 3 }); G.hero.place(lv.spawn.x, null, lv.spawn.z);
G.tower.build({x,z,style:"brass"|"stone"|"brick"|"iron"|"wood", clock, platforms, vents, bridges}) -> {levels, top, floorOf(y)} gears turn, vents launch
  e.g. const t = G.tower.build({ style: "brass", clock: true }); G.every(() => G.hud.text("fl", "Floor " + (t.floorOf(G.hero.y) + 1), "tr"));
G.planet.build({ground:"dunes"|"craters"|"crystal"|"ice"|"lava", size, sky:{planet,moons,stars}, gravity}) -> {heightAt(x,z)}
  e.g. G.planet.build({ ground: "crystal", sky: { planet: "#ff9a5a", moons: 2, stars: true }, gravity: 12 });
G.net: players in one world (PVP, co-op). G.net.online() true when others can join; G.net.host() true for the one who decides (also when alone); G.net.id(); G.net.players() -> [{id,name,x,y,z,yaw}] of the OTHER players; G.net.shared(key[, value]) a small map every player sees (the host's write wins); G.net.send(type, data) to all; G.net.listen(type, fn(data, fromId)). Alone it still works: no players, you are the host.
  e.g. if (G.net.host()) G.net.shared("loot:vault", 3); G.net.listen("tag", (d, from) => { if (d.id === G.net.id()) G.hero.hurt(10); });
G.flight.enable({rise, dive, ceiling, hold}) hold jump in the air to fly ; -> {state:{flying}}
  e.g. const fl = G.flight.enable({ rise: 10 }); G.every(() => { if (fl && fl.state.flying) G.hud.text("fly", "Flying", "bc"); });
G.blast.fire({color, speed, size, charge:0..1, damage, range}) a ki ball from the hero where he faces, hits live enemies ; G.blast.beam({length, width, duration, damage})
  e.g. if (G.input.pressed("KeyF")) { G.blast.fire({ color: "#8ff", charge: 0.6, damage: 30 }); G.fx.shake(0.2); }
G.aura.charge({color, size}) -> {on(bool), level 0..1} a ki aura on the hero
  e.g. const au = G.aura.charge({ color: "#ffd54a" }); G.every(() => au && au.on(G.input.down("KeyQ")));
G.anim.list() -> clip names the hero can play (Idle_Loop, Jog_Fwd_Loop, Sprint_Loop, Roll, Jump_Start, Punch_Jab, Punch_Cross, Sword_Attack, Spell_Simple_Shoot, Hit_Chest, Death01, Dance_Loop, ...)
G.anim.play(name, {loop, layer:"whole"|"upper", speed}) -> true if played ; a one-shot move on top of walking, a loop replaces the gait
G.anim.define({name, dur:0.2..6, loop, layer, from:"Idle_Loop", keys:[{t:0..1, pose:{part:[x,y,z] degrees}}]}) -> {ok, errors} a new move made of key poses, then G.anim.play(name)
  parts: hips spine1 spine2 chest neck head shoulderL upperArmL lowerArmL handL shoulderR upperArmR lowerArmR handR upperLegL lowerLegL footL toesL upperLegR lowerLegR footR toesR ; turns about the body: x bows forward (a hanging arm swings back), y turns left, z rolls (a hanging left arm lifts out to the side)
  e.g. G.anim.define({ name: "kiCharge", dur: 1.2, layer: "upper", keys: [{ t: 0.5, pose: { upperArmL: [-40, 0, 30], upperArmR: [-40, 0, -30], chest: [-10, 0, 0] } }] }); if (G.input.pressed("KeyQ")) G.anim.play("kiCharge");
G.kits() -> the play blocks already running in this world (kart, arena, obby, fps, ...) and their name
Advanced: G.THREE, G.world (scene, camera, ctl, phys, bp, stage), G.kit. Prefer the calls above; anything you build with THREE must be added to G.world.scene.

Quality bar: a real game, not a demo. A clear goal shown on the HUD from second one, a way to win AND to lose, rising challenge,
feedback on every action (sound, burst, shake, toast), a score or progress bar, and controls explained on the HUD in one short line.`;

/** Static faults: things a game's code may never do, and size. */
export function staticFaults(code: string): string[] {
  const c = String(code || ""), out: string[] = [];
  if (!c.trim()) out.push("the code is empty: the answer was most likely cut off for length. Write a shorter, complete game: at most 260 lines, the code field first");
  if (c.length > 60000) out.push("the code is longer than 60000 characters");
  const BAN: [RegExp, string][] = [[/\bfetch\s*\(/, "fetch"], [/XMLHttpRequest|WebSocket|EventSource/, "network objects"], [/\beval\s*\(|new\s+Function\s*\(/, "eval"], [/\bimport\s*\(|^\s*import\s/m, "import"], [/document\.cookie|localStorage\s*\.\s*clear/, "cookies or storage wipe"], [/\b(parent|top|opener)\s*\./, "parent frames"], [/window\.open\s*\(|location\s*\.\s*(href|assign|replace)\s*=?/, "navigation"], [/while\s*\(\s*(true|1)\s*\)/, "while(true)"], [/\u2014/, "an em dash"]];
  for (const [re, name] of BAN) if (re.test(c)) out.push(`uses ${name}`);
  return out;
}

/** The stand-in G for the dry run, as source run inside the vm context. It has every name of PLAY_API and records what the game did. */
const STUB = `
const __rec = { hud: 0, text: [], win: 0, lose: 0, spawned: 0, enemies: 0, shots: 0, sounds: 0, every: 0, errors: [], prims: 0, models: 0, fx: 0 };
const __loops = [], __timers = []; let __clock = 0, __over = null; const __keys = new Set(), __edge = new Set();
const __guard = (fn, where) => (...a) => { try { return fn(...a); } catch (e) { __rec.errors.push(where + ": " + (e && e.message)); } };
let __seed = 7; const __rand = (a = 0, b = 1) => { __seed = (__seed * 1664525 + 1013904223) >>> 0; return a + (__seed / 4294967296) * (b - a); };
const __hero = { hp: 100, maxHp: 100, armor: 0, iframes: 0, speedMul: 1, jumpMul: 1, x: 0, y: 0, z: 0, onGround: true, yaw: 0,
  pos() { return { x: this.x, y: this.y, z: this.z }; }, forward() { return { x: Math.sin(this.yaw), y: 0, z: Math.cos(this.yaw) }; },
  place(x, y, z) { this.x = +x || 0; this.y = y == null ? 0 : +y; this.z = +z || 0; }, push() {}, launch() { this.onGround = false; },
  hurt(n) { this.hp = Math.max(0, this.hp - (+n || 0)); if (this.hp <= 0) G.lose(); }, heal(n) { this.hp = Math.min(this.maxHp, this.hp + (+n || 0)); }, hold() { return Promise.resolve(true); }, act() {}, model: null };
const __thing = (p = {}, tag) => { __rec.spawned++; const t = { x: +p.x || 0, y: +p.y || 0, z: +p.z || 0, tag: p.tag || tag || "", data: {}, alive: true, mesh: {},
  move(x, y, z) { t.x = +x || 0; if (y != null) t.y = +y; t.z = +z || 0; return t; }, spin() { return t; }, scale() { return t; }, color() { return t; }, show() { return t; }, remove() { t.alive = false; } }; return t; };
const __things = [], __enems = []; const __space = globalThis.__spaceIn || { rooms: [], bounds: null };
const G = { version: 1, kit: {}, world: { scene: { add() {}, remove() {} }, camera: {}, ctl: {}, phys: {}, bp: { spawn: { x: 0, z: 0 } }, stage: {} }, THREE: null, state: {}, hero: __hero,
  cam: { mode() {}, distance() {}, fov() {}, shake() {}, yaw: 0, object: null },
  spawn: { box(p) { const t = __thing(p); __things.push(t); if (!(p && p.glow)) __rec.prims++; return t; }, ball(p) { const t = __thing(p); __things.push(t); if (!(p && p.glow)) __rec.prims++; return t; }, cylinder(p) { const t = __thing(p); __things.push(t); if (!(p && p.glow)) __rec.prims++; return t; }, async model(r, p) { const t = __thing(p); __things.push(t); __rec.models++; return t; }, light(p) { return __thing(p); } },
  enemy(p = {}) { __rec.enemies++; const e = __thing(p, "enemy"); Object.assign(e, { hp: p.hp || 30, maxHp: p.hp || 30, brain: p.brain || "chase", speed: p.speed || 3, damage: p.damage == null ? 10 : p.damage, shoots: false, onDie: p.onDie ? __guard(p.onDie, "enemy.onDie") : null, onHit: p.onHit ? __guard(p.onHit, "enemy.onHit") : null });
    e.hit = (n) => { if (!e.alive) return; e.hp -= +n || 0; if (e.onHit) e.onHit(e, n); if (e.hp <= 0) { e.alive = false; if (e.onDie) e.onDie(e); } }; __enems.push(e); return e; },
  shoot(p = {}) { __rec.shots++; const near = __enems.find((e) => e.alive); if (near && __rand() < 0.5) { near.hit(p.damage == null ? 10 : p.damage); if (p.onHit) __guard(p.onHit, "shot.onHit")(near); } return { x: 0, y: 0, z: 0 }; },
  fx: { burst() {}, shake() {}, flash() {}, slowmo() {}, hitStop() {}, beam() { __rec.fx++; return { move() {}, color() {}, show() {}, remove() {}, alive: true }; }, glow() { __rec.fx++; return { move() {}, remove() {} }; } },
  track() { __rec.spawned++; return { userData: {} }; },
  cup: { list: [], current: 0, go() { return true; } },
  fps: { enable(o = {}) { __rec.enemies += (o.enemies || []).length; const sh = { foes: [], hp: o.health || 100, kills: 0, won: false, gun: { mag: 8 }, fire() { __rec.shots++; return true; }, reload() {} }; G.fps.shooter = sh; return sh; }, spawn(e = {}) { __rec.enemies++; return { x: e.x || 0, z: e.z || 0, hp: 100, state: "patrol", dead: false }; }, shooter: null },
  level: { plan() { return { interior: { rooms: [] }, fps: { cover: [], objective: { x: 20, z: 0, name: "the vault" } }, spawn: { x: 0, y: 0, z: 0, yaw: 0 } }; }, build(o) { return G.level.plan(o); } },
  interior: { plan() { return { interior: { rooms: [] }, spawn: { x: 0, y: 0, z: 0, yaw: 0 } }; }, draw() { return { userData: { walls: [] } }; } },
  tower: { build() { __rec.spawned++; return { levels: [{ y: 9 }, { y: 18 }, { y: 27 }, { y: 36 }], top: 45, floorOf: (y) => Math.max(0, Math.floor((+y || 0) / 9)), step() {}, remove() {} }; }, layout() { return {}; } },
  planet: { build() { return { heightAt: () => 0, step() {}, remove() {} }; } },
  flight: { enable() { return { state: { flying: false, takeoffs: 0 }, step() {}, land() {}, remove() {} }; } },
  blast: { fire(o = {}) { __rec.shots++; const near = __enems.find((e) => e.alive); if (near && __rand() < 0.5) near.hit(o.damage == null ? 40 : o.damage); return { alive: true }; }, beam(o = {}) { __rec.shots++; return { alive: true }; } },
  anim: { play(n) { return typeof n === "string" && n.length > 0; }, list() { return ["Idle_Loop", "Walk_Loop", "Jog_Fwd_Loop", "Sprint_Loop", "Roll", "Jump_Start", "Punch_Jab"]; },
    define(s) { const e = []; s = s || {}; if (!/^[A-Za-z][A-Za-z0-9 _-]{0,39}$/.test(String(s.name || ""))) e.push("name: 1 to 40 letters, digits, space, _ or -"); if (!(+s.dur >= 0.2 && +s.dur <= 6)) e.push("dur: 0.2 to 6 seconds"); if (!Array.isArray(s.keys) || s.keys.length < 1 || s.keys.length > 24) e.push("keys: 1 to 24"); if (e.length) __rec.errors.push("anim.define: " + e.join("; ")); return { ok: !e.length, errors: e }; } },
  aura: { charge() { const a = { level: 0, on(y) { a.level = y ? Math.min(1, a.level + 0.1) : 0; }, step() {}, remove() {} }; return a; } },
  kits() { return {}; },
  net: { online() { return false; }, host() { return true; }, id() { return "me"; }, players() { return []; }, shared(k, v) { return v; }, send() {}, listen() { return () => {}; } },
  get time() { return __clock; }, get over() { return __over; }, enemies: () => __enems.filter((e) => e.alive), things: (tag) => __things.filter((t) => t.alive && (!tag || t.tag === tag)),
  ground: () => 0, dist: (a, b) => Math.hypot((a.x || 0) - (b.x || 0), (a.y || 0) - (b.y || 0), (a.z || 0) - (b.z || 0)), dist2: (a, b) => Math.hypot((a.x || 0) - (b.x || 0), (a.z || 0) - (b.z || 0)), rand: __rand, near(a, b, r) { return G.dist2(a, b) <= r; }, room(n) { const q = String(n || '').toLowerCase(); return (__space.rooms || []).find((r) => String(r.name).toLowerCase() === q) || (__space.rooms || []).find((r) => String(r.name).toLowerCase().includes(q) || q.includes(String(r.name).toLowerCase())) || null; }, get space() { const b = __space.bounds; return { rooms: __space.rooms || [], bounds: b, inside: (x, z) => !b || (x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1) }; },
  input: { down: (c) => __keys.has(c), pressed: (c) => __edge.has(c), axis: () => ({ x: (__keys.has("KeyD") ? 1 : 0) - (__keys.has("KeyA") ? 1 : 0), z: (__keys.has("KeyW") ? 1 : 0) - (__keys.has("KeyS") ? 1 : 0) }), mouse: { x: 0, y: 0, dx: 0, dy: 0, down: false, right: false, locked: false }, onKey(fn) { __onKey.push(__guard(fn, "onKey")); }, onClick(fn) { __onClick.push(__guard(fn, "onClick")); } },
  hud: { text(id, html) { __rec.hud++; __rec.text.push(String(html).slice(0, 80)); }, bar() { __rec.hud++; }, toast() { __rec.hud++; }, big() { __rec.hud++; }, clear() {}, screen: async () => {} },
  sound: { play() { __rec.sounds++; }, music() {} },
  every(fn) { __rec.every++; const f = __guard(fn, "every"); __loops.push(f); return () => { const i = __loops.indexOf(f); if (i >= 0) __loops.splice(i, 1); }; },
  after(s, fn) { __timers.push({ at: __clock + (+s || 0), fn: __guard(fn, "after") }); },
  repeat(s, fn) { const t = { every: Math.max(0.05, +s || 1), at: __clock + Math.max(0.05, +s || 1), fn: __guard(fn, "repeat") }; __timers.push(t); return () => { t.dead = true; }; },
  win() { if (!__over) { __over = "win"; __rec.win++; } }, lose() { if (!__over) { __over = "lose"; __rec.lose++; if (__rec.loseAt == null) __rec.loseAt = __clock; } }, onWin() {}, onLose() {}, restart() { __over = null; __hero.hp = __hero.maxHp; }, stop() {} };
const __onKey = [], __onClick = [];
function __frame(dt, held, tap) { __clock += dt; for (const c of held) { if (!__keys.has(c)) { __keys.add(c); __edge.add(c); for (const f of __onKey) f(c, true); } } for (const c of [...__keys]) if (!held.includes(c)) { __keys.delete(c); for (const f of __onKey) f(c, false); }
  if (tap) { __edge.add(tap); for (const f of __onKey) { f(tap, true); f(tap, false); } G.input.mouse.down = true; for (const f of __onClick) f(G.input.mouse); } else G.input.mouse.down = false;
  __hero.x += Math.sin(__hero.yaw) * dt * (held.includes("KeyW") ? 5 : 0); __hero.z += Math.cos(__hero.yaw) * dt * (held.includes("KeyW") ? 5 : 0); if (__clock % 3 < dt) __hero.yaw += 1.2;
  for (const t of [...__timers]) { if (t.dead || __clock < t.at) continue; t.fn(G); if (t.every) t.at += t.every; else __timers.splice(__timers.indexOf(t), 1); }
  for (const f of [...__loops]) f(dt, G); __edge.clear(); }
`;

/** SURFACE: how many bare primitives (with no models beside them) make the code look like a block-out */
export const PRIM_LIMIT = 12;
export interface DryRun { ok: boolean; faults: string[]; /** FIX-CODER: things worth one polish round that never fail a working game (bare primitives) */ soft?: string[]; stats: { hud: number; every: number; spawned: number; enemies: number; shots: number; sounds: number; win: number; lose: number; seconds: number; hudText: string[] } }

/** Compiles and plays the code for `seconds` against the stand-in G. Never throws. */
/** FIXIN: the built world's rooms and walkable bounds, given to the dry run so the code can ask G.room and things placed outside are caught. */
export interface DrySpace { rooms: { name: string; x: number; z: number; y: number; floor: number; x0: number; x1: number; z0: number; z1: number }[]; bounds: { x0: number; x1: number; z0: number; z1: number; floors?: number[] } | null }
export async function dryRun(code: string, o: { seconds?: number; frameMs?: number; space?: DrySpace | null } = {}): Promise<DryRun> {
  const faults = staticFaults(code), seconds = o.seconds ?? 30, stats = { hud: 0, every: 0, spawned: 0, enemies: 0, shots: 0, sounds: 0, win: 0, lose: 0, seconds: 0, hudText: [] as string[] };
  if (faults.length) return { ok: false, faults, stats };
  const ctx = vm.createContext({ console: { log() {}, warn() {}, error() {} }, Math, JSON, Date, Promise, Array, Object, Number, String, Boolean, Map, Set, WeakMap, Symbol, Error, isFinite, parseFloat, parseInt, setTimeout: () => 0, clearTimeout() {} });
  (ctx as Record<string, unknown>).__spaceIn = o.space ? JSON.parse(JSON.stringify(o.space)) : null;
  try { vm.runInContext(STUB, ctx, { timeout: 500 }); } catch (e) { return { ok: false, faults: [`the stand-in failed: ${(e as Error).message}`], stats }; }
  const body = String(code).replace(/^\s*export\s+default\s+async\s+function\s*\w*\s*\(\s*G\s*\)\s*\{([\s\S]*)\}\s*;?\s*$/, "$1");
  (ctx as Record<string, unknown>).__src = body;
  try { vm.runInContext(`globalThis.__play = new (Object.getPrototypeOf(async function () {}).constructor)("G", __src);`, ctx, { timeout: 500 }); } catch (e) { return { ok: false, faults: [`syntax: ${(e as Error).message}`], stats }; }
  try { const p = vm.runInContext(`__play(G).then(() => "ok", (e) => "start: " + (e && e.stack ? String(e.stack).split("\\n").slice(0, 2).join(" ") : e))`, ctx, { timeout: 1500 }) as Promise<string>; const r = await Promise.race([p, new Promise<string>((res) => setTimeout(() => res("start: the start did not finish within 3 s (an await that never resolves?)"), 3000))]); if (r !== "ok") faults.push(r); } catch (e) { faults.push(`start: ${(e as Error).message}`); }
  const dt = (o.frameMs ?? 50) / 1000, n = Math.round(seconds / dt), script = (i: number): [string[], string | null] => { const t = i * dt, held = ["KeyW"]; if (t % 4 > 2) held.push("ShiftLeft"); if (t % 6 > 5) held.push("KeyD"); const taps = ["Space", "KeyE", "KeyF", "KeyQ", "Digit1", "KeyR"]; return [held, i % 9 === 0 ? taps[(i / 9) % taps.length] : null]; };
  try { for (let i = 0; i < n; i++) { const [held, tap] = script(i); (ctx as Record<string, unknown>).__h = held; (ctx as Record<string, unknown>).__t = tap; vm.runInContext(`__frame(${dt}, __h, __t)`, ctx, { timeout: 250 }); stats.seconds = +(i * dt).toFixed(2); const errs = vm.runInContext(`__rec.errors.length`, ctx) as number; if (errs >= 3) break; } }
  catch (e) { faults.push(`frame at ${stats.seconds}s: ${(e as Error).message.includes("timed out") ? "a frame took longer than 250 ms (a loop that never ends?)" : (e as Error).message}`); }
  const rec = JSON.parse(vm.runInContext(`JSON.stringify(__rec)`, ctx) as string) as { hud: number; text: string[]; win: number; lose: number; spawned: number; enemies: number; shots: number; sounds: number; every: number; errors: string[] };
  for (const e of rec.errors.slice(0, 5)) faults.push(`runtime: ${e}`);
  Object.assign(stats, { hud: rec.hud, every: rec.every, spawned: rec.spawned, enemies: rec.enemies, shots: rec.shots, sounds: rec.sounds, win: rec.win, lose: rec.lose, hudText: rec.text.slice(0, 6) });
  if (o.space?.bounds) { const b = o.space.bounds, m = 1.5; const pts = JSON.parse(vm.runInContext(`JSON.stringify(__things.map((t) => [t.x, t.z, t.tag]))`, ctx) as string) as [number, number, string][];
    const outP = pts.filter(([x, z]) => x < b.x0 - m || x > b.x1 + m || z < b.z0 - m || z > b.z1 + m);
    if (outP.length) faults.push(`${outP.length} of ${pts.length} things are placed outside the playable space (x ${b.x0} to ${b.x1}, z ${b.z0} to ${b.z1}), e.g. at ${outP.slice(0, 3).map(([x, z]) => `(${Math.round(x)}, ${Math.round(z)})`).join(", ")}: place them in the world's rooms with G.room(name) (its x0..x1, z0..z1 and floor y)`); }
  /* FIX-PLAY: live, "You were defeated" showed the moment Play began. A game that is lost in its first 5 s, before the player can act, is broken */
  { const at = (rec as { loseAt?: number | null }).loseAt; if (typeof at === "number" && at < 5) faults.push(`the game is lost ${at.toFixed(1)} s after the start, before the player can do anything: give the hero a safe start (no hazards, enemies or lose checks near the spawn in the first seconds; the engine also ignores damage and G.lose for the first 3 s)`); }
  /* SURFACE: live, coins were yellow balls, lasers cyan lines and the vault a purple cube. Real objects built from bare primitives while
     no model is used at all is a fault the repair round fixes (markers, zones and glowing effects do not count) */
  /* FIX-CODER: live on 37 a game that played was repaired round after round for its primitives until the rounds ran out and the world had no game.
     Primitives are a soft fault now: one polish round is asked for, and the working game is kept whatever that round gives */
  const soft: string[] = [];
  { const r2 = rec as { prims?: number; models?: number }; const pr = r2.prims ?? 0, md = r2.models ?? 0; if (pr >= PRIM_LIMIT && md * 3 < pr) soft.push(`${pr} things are bare boxes, balls or cylinders and only ${md} are models: real objects (coins, sacks, doors, machines, desks, vehicles) must be G.spawn.model with this world's own models or "cc0:<id>" library models; lasers and rays are G.fx.beam, shines are G.fx.glow; keep primitives for markers, zones and effects`); }
  if (!rec.hud) faults.push("no HUD: the game never shows its goal or progress");
  if (!/\bG\.(win|lose)\s*\(/.test(body)) faults.push("no way to end: the code never calls G.win or G.lose");
  if (!rec.every && !/G\.(repeat|after)\s*\(/.test(body)) faults.push("nothing runs over time: no G.every, G.repeat or G.after");
  return { ok: faults.length === 0, faults, soft, stats };
}

/** The engine's names and this file's must be the same (tests/coder-*.test.ts reads the engine file). */
export const playApiNames = (): string[] => Object.entries(PLAY_API).flatMap(([ns, names]) => names.map((n) => (ns ? `${ns}.${n}` : n)));
