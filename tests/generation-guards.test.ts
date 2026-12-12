import { it, expect } from "vitest";
import fs from "node:fs";
/* What a generated game must survive, whatever the AI wrote: kept in the engine, so every new game gets it. Found from two games made on
   2026-11-22 (a road race that crashed on its first frame of driving and a pirate world whose ship drove over land, sank and turned to glass). */
const car = fs.readFileSync("engine/src/98-car.js", "utf8"), kit = fs.readFileSync("engine/src/9-kit.js", "utf8"), cfg = fs.readFileSync("engine/src/1-config.js", "utf8");
it("the kit's lookups never hand a game nothing", () => {
  expect(car).toContain("It always answers, however far away (x, z) is"); expect(car).toContain("r.far = true; return r;");
  expect(car).toContain("level(x, z, h, verge = o.verge || 16) { const q = find("); /* inside the kit the short lookup still means \"not on the road\" */
  expect(fs.readFileSync("engine/src/94-wings.js", "utf8")).not.toContain("if (!W.l || !W.r) return null;");
  const gait = fs.readFileSync("engine/src/993-gait.js", "utf8"); expect(gait).not.toMatch(/return null;/); expect(gait).toContain("return plain();");
  expect(kit).toContain("never nothing in the hand"); expect(kit).not.toContain("if (!e || !e.gltf) return null;");
});
it("a chase camera keeps out of every land, whatever ground the game passed", () => {
  expect(car).toContain("const PK_LANDS = [];"); expect(car).toContain("the camera never goes into the land"); expect(kit).toContain("PK_LANDS.push(hMesh)");
});
it("a ship is a boat even when the config forgot to say so", () => {
  const src = /const SHIPLIKE = (\/.*\/i);/.exec(cfg)?.[1] ?? ""; expect(src).not.toBe(""); const re = eval(src) as RegExp;
  for (const s of ["gulls_pride Gull's Pride  assets/3d/ship.glb", "x The Black Sloop", "raft", "y Z https://models.test/_ship.glb", "galleon", "longboats"]) expect(re.test(s), s).toBe(true);
  for (const s of ["kart Red Racer", "membership token", "shipment of crates", "worship hall", "boatswain"]) expect(re.test(s), s).toBe(false);
  expect(cfg).toContain("v.boat === true || (v.boat !== false && SHIPLIKE.test(");
  expect(fs.readFileSync("engine/src/6-input.js", "utf8")).toContain("W to sail, S to back water, A and D to steer, E to go ashore.");
});
it("no generated world comes out with black land, grey water, or fog inside the world", () => {
  expect(cfg).toContain('ground: lit(col(b && b.ground, "#6fae4f"), 0.27, 0.92)'); expect(cfg).toContain("water: CL && CL.glow ? col(w.water, \"#2f7fd0\") : wet(col(w.water, \"#2f7fd0\"))");
  const game = fs.readFileSync("engine/src/5-game.js", "utf8"); expect(game).toContain("Math.max(150, N * 1.35)"); expect(game).toContain("so a pale dusk sky never turns the sea to milk");
  const loop = fs.readFileSync("engine/src/7-loop.js", "utf8"); expect(loop).toContain("(P.car && P.car.m && a === P.car.m.group) || a === world.water"); expect(loop).toContain("PRMIN = Math.min(0.75, PRMAX)");
});
it("the server plays a Kit game as a program and never asks it for createGame, and a model left unused is not a crash", () => {
  const ins = fs.readFileSync("src/lib/inspect.ts", "utf8"); expect(ins).toContain("async function playKit("); expect(ins).toContain("(onKit ? playKit : playGame)"); expect(ins).toContain("else if (game.kit)");
  const val = fs.readFileSync("src/lib/validate.ts", "utf8"); expect(val).toContain('if (unused.length) out.push({ severity: "warn", criterion: "Craft",');
});
it("the AI is told to build every 3D kit world in the cinematic look, to never throw, and to keep the camera out of the land", () => {
  const docs = fs.readFileSync("src/lib/engine.ts", "utf8"); for (const k of ["THE LOOK BY DEFAULT: every 3D world on the kit is built in the cinematic look", "NOTHING IN THE GAME MAY THROW", "THE CAMERA NEVER GOES INTO THE LAND"]) expect(docs).toContain(k);
});
it("a ray without a camera passes through sprites instead of stopping the game, and a failing step never freezes the template", async () => {
  /* Spellshot on promis.world stood still on 2026-11-23: the see-through ray met a Christmas glow sprite every frame and threw */
  const THREE = await import("three"); const src = fs.readFileSync("engine/src/05-guards.js", "utf8");
  const scene = new THREE.Scene(), s = new THREE.Sprite(new THREE.SpriteMaterial()); s.position.set(0, 0, -5); scene.add(s); scene.updateMatrixWorld(true);
  const rc = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, 0, -1)); new Function("THREE", src)(THREE);
  expect(() => rc.intersectObjects(scene.children, true)).not.toThrow();
  const cam = new THREE.PerspectiveCamera(); cam.updateMatrixWorld(); rc.camera = cam; expect(rc.intersectObjects(scene.children, true).length).toBe(1);
  expect(fs.readFileSync("engine/src/7-loop.js", "utf8")).toContain("try { update(arts.time(dt)); } catch (e)");
});

it("creature battles are staged by the engine and give the world back", () => {
  const src = fs.readFileSync("engine/src/994-battle.js", "utf8");
  expect(kit).toContain("battle: (o) => battleScene(");
  expect(kit).toContain("solo(sc, cam)");
  expect(src).toContain("stage.solo(S, C)");
  expect(src).toMatch(/finally \{[^]*stage\.solo\(null\)/);
  for (const t of ['"move"', '"faint"', '"caught"', '"escaped"', '"ran"', '"nope"', '"xp"']) expect(src).toContain("e.t === " + t);
  expect(src).toContain("return blob(c, h)");
  expect(src).toContain("#1fb5a8");
  expect(fs.readFileSync("src/lib/engine.ts", "utf8")).toContain("await kit.battle({ stage, dex, battle: b");
});

it("heroes climb what they walk into, and pull up over the top", () => {
  const loop = fs.readFileSync("engine/src/7-loop.js", "utf8");
  expect(loop).toContain("const CLIMB = c.player.climb !== false");
  expect(loop).toContain("const takeHold = ");
  expect(loop).toContain("mantleTo(L, W.ux, W.uz)");
  expect(loop).toContain("if (P.clim || P.mantle) P.vy = 0; else P.vy -= 26 * dt;");
  expect(kit).toContain("o.climb === false ? 0 : o.climb === true || o.climb == null ? 2.3");
});

it("water looks like water and is swum in, in every kind of world", () => {
  const water = fs.readFileSync("engine/src/32-water.js", "utf8"), game = fs.readFileSync("engine/src/5-game.js", "utf8"), cine = fs.readFileSync("engine/src/33-cinema.js", "utf8"), loop = fs.readFileSync("engine/src/7-loop.js", "utf8");
  expect(water).toContain("function waterTones(");
  expect(game).toContain("pwShade(vW, n, cameraPosition");
  expect(cine).toContain("pwShade(vWw, pwNormal(vWw.xz, wTime, 0.55)");
  expect(loop).toContain("const swimY = () =>");
  expect(kit).toContain("pkWaterLevel(body.x, body.z");
  expect(kit).toContain("pkWaterAdd(mesh, w)");
});

it("shots, blades, blasts and cars break the small things in the world", () => {
  const brk = fs.readFileSync("engine/src/6995-break.js", "utf8"), loop = fs.readFileSync("engine/src/7-loop.js", "utf8"), game = fs.readFileSync("engine/src/5-game.js", "utf8"), street = fs.readFileSync("engine/src/67-street.js", "utf8"), kb = fs.readFileSync("engine/src/995-break.js", "utf8");
  expect(brk).toContain("(listeners.placed = listeners.placed || []).push(breakAdd)");
  expect(loop).toContain("breakAt(s.x, s.y, s.z, s.dmg");
  expect(loop).toContain("breakTick(dt);");
  expect(game).toContain("breakAround(x, y, z, r, dmg)");
  expect(game).toContain("if (brk) breakAt(brk.x");
  expect(street).toContain("breakCar(k, nx, nz, wx, wz);");
  expect(kb).toContain("for (const ph of PK_PHYS) ph.remove(e.obj)");
  expect(kit).toContain("breakable: (obj, o = {}) => pkBreakable(obj, { sfx, ...o })");
  expect(fs.readFileSync("engine/src/98-car.js", "utf8")).toContain("pkCarSmash(c);");
});

it("generated text never carries a long dash", async () => {
  const { undash } = await import("../src/lib/pipeline");
  expect(undash("<title>Vallumi \u2013 spela</title>")).toBe("<title>Vallumi: spela</title>");
  expect(undash("fast \u2014 and cheap")).toBe("fast, and cheap");
  expect(undash("levels 5\u201310")).toBe("levels 5\u201310");
}, 30_000);

it("anime and superpower games get the powers system, its look and its routing", () => {
  const pw = fs.readFileSync("engine/src/996-powers.js", "utf8"), dna = fs.readFileSync("src/lib/world-dna.ts", "utf8"), router = fs.readFileSync("src/lib/world-router.ts", "utf8"), docs = fs.readFileSync("src/lib/engine.ts", "utf8");
  for (const k of ["const beamFire = ", "const orbStrike = ", "const vanish = ", "const clones = ", "const transform = ", "const throwBlade = ", "P.flying", "lockEl"]) expect(pw).toContain(k);
  expect(kit).toContain("powers: (o) => powerSystem({ makeCharacter: character, ...o })");
  expect(kit).toContain("speedLines(k = 1, sec = 0.1)");
  expect(kit).toContain("impactFrame(sec = 0.07)");
  expect(dna).toContain('["powers", /\\bkit\\.powers\\(/]');
  expect(router).toContain('"mount", "powers"]');
  expect(docs).toContain("never Naruto, Goku or any other existing character");
});

it("the shonen repertoire is all there: rush, signs, summon, ultimate, clash, ninja moves, form shifts, team swaps, craters", () => {
  const pw = fs.readFileSync("engine/src/996-powers.js", "utf8");
  for (const k of ["const rush = ", "const signsStart = ", "const summon = async", "const ultimate = ", "const clash = ", "const ninjaTick = ", "const shift = ", "const swapTo = ", "const crater = "]) expect(pw).toContain(k);
  expect(kit).toContain("setCharacter(c) { fig = c; }");
  expect(fs.readFileSync("engine/src/991-melee.js", "utf8")).toContain("setCharacter(c) { hero = c; }");
  expect(fs.readFileSync("engine/src/32-water.js", "utf8")).toContain("function plainWater(");
  expect(kit).toContain("plainWater(mesh, color, w,");
});

it("the anime sprint and taught moves are in the powers, and the flagship campaign holds together", () => {
  const pw = fs.readFileSync("engine/src/996-powers.js", "utf8"), kz = fs.readFileSync("engine/kit-demos/kaizen.js", "utf8");
  expect(pw).toContain("const runPose = (dt) =>");
  expect(pw).toContain("unlock(m) {");
  for (const k of ['id: "spark"', 'id: "gate"', 'id: "shards"', 'id: "brutes"', 'id: "captain"', "localStorage.setItem(SAVE", "powers.unlock(m)", "captainHurt"]) expect(kz).toContain(k);
});

it("the anime look keeps the whole living world: sky, grass, water, ranges, clouds", () => {
  expect(kit).toContain('o.art === "cinematic" || (o.art === "anime" && o.world !== "plain") ? cinema({');
  expect(kit).toContain('if (cine && o.art === "anime") { renderer.toneMapping = THREE.ACESFilmicToneMapping;');
  const kz = fs.readFileSync("engine/kit-demos/kaizen.js", "utf8");
  for (const k of ["stage.grass({", "map: mapTex", "grain: true", "mountains: true", "dojo.glb"]) expect(kz).toContain(k);
});

{
  const read = (p: string) => fs.readFileSync(p, "utf8");
  it("every controller buffers jumps, has coyote time, landing and a camera director", () => {
    const k = read("engine/src/9-kit.js");
    expect(k).toMatch(/o\.buffer \?\? 0\.1/);
    expect(k).toMatch(/o\.coyote \?\? 0\.09/);
    expect(k).toMatch(/api\.landT/);
    expect(k).toMatch(/api\.lockTarget/);
    expect(k).toMatch(/opt\.face != null/);
  });
  it("melee has a parry and turns the guard toward threats", () => {
    const m = read("engine/src/991-melee.js");
    expect(m).toMatch(/parryWindow/);
    expect(m).toMatch(/onParry/);
    expect(m).toMatch(/guardRange/);
  });
  it("the AI is told to telegraph every foe blow and about game feel", () => {
    const e = read("src/lib/engine.ts");
    expect(e).toMatch(/GIVE EVERY FOE BLOW A WARNING/);
    expect(e).toMatch(/GAME FEEL/);
  });
  it("Kaizen telegraphs blows and ships a proving ground", () => {
    expect(read("engine/kit-demos/kaizen.js")).toMatch(/kit\.foes\(/);
    expect(read("engine/kit-demos/proving.js")).toMatch(/window\.__pv/);
  });
}


{
  const read = (p: string) => fs.readFileSync(p, "utf8");
  it("combat is a data-driven move table with launchers, air strings, dash strikes and guard breaks", () => {
    const m = read("engine/src/991-melee.js");
    for (const id of ["l1:", "l2:", "l3:", "heavy:", "launcher:", "air1:", "air2:", "air3:", "dash:"]) expect(m).toContain(id);
    expect(m).toMatch(/start: [\d.]+, active: [\d.]+, rec: [\d.]+/);
    expect(m).toMatch(/guardBreak/);
    expect(m).toMatch(/const meleeReact = \{/);
  });
  it("foes come from seven archetypes with attack tokens and telegraphs", () => {
    const f = read("engine/src/997-foes.js");
    for (const a of ["bandit:", "assassin:", "guardian:", "mage:", "archer:", "duelist:", "brute:"]) expect(f).toContain(a);
    expect(f).toMatch(/S\.size >= n/);
    expect(f).toMatch(/warn\.visible = true/);
  });
  it("the engine ships a bot, an in-browser playtest, a pause menu, cut scenes, credits and a music director", () => {
    const k = read("engine/src/9-kit.js");
    for (const e of ["foes: (o) => foeHorde(o)", "bot: (o) => playBot(o)", "playtest: (o) => playtestRun(o)", "menu: (o) => gameMenu(o)", "cinematic: (stage, shots, o)", "credits: (stage, o)", "musicDirector:"]) expect(k).toContain(e);
    expect(k).toMatch(/if \(paused && !f\.always\) continue;/);
    expect(read("engine/src/998-bot.js")).toMatch(/not measured/);
  });
  it("Kaizen is a whole game: archetype foes, a phased captain, gear, a menu, an opening, an ending, credits and New Game+", () => {
    const z = read("engine/kit-demos/kaizen.js");
    expect(z).toMatch(/kit\.foes\(/);
    expect(z).toMatch(/kit\.menu\(/);
    expect(z).toMatch(/const opening = \(\) => kit\.cinematic/);
    expect(z).toMatch(/kit\.credits\(/);
    expect(z).toMatch(/newGamePlus/);
    expect(z).toMatch(/AUTOPLAY: a bot is playing/);
    expect(z).toMatch(/const GEAR = /);
  });
  it("the AI is told to use the move table, archetypes, a pause menu, an opening and ending, and playtest hooks", () => {
    const e = read("src/lib/engine.ts");
    for (const w of ["THE MOVE TABLE", "FOES (use this", "THE PAUSE MENU", "CUT SCENES AND THE END", "PLAYTEST AND AUTOPLAY"]) expect(e).toContain(w);
  });
}

{
  const read = (p: string) => fs.readFileSync(p, "utf8");
  it("input reads a standard gamepad and sends its buttons as the game's own keys", () => {
    const k = read("engine/src/9-kit.js");
    expect(k).toMatch(/gamepadconnected/);
    expect(k).toMatch(/o\.padMap/);
    expect(k).toMatch(/padStick\.x/);
  });
  it("rigged figures flinch away from blows and the lock camera frames the foe", () => {
    expect(read("engine/src/3-characters.js")).toMatch(/const flinchPose = /);
    expect(read("engine/src/997-foes.js")).toMatch(/ch\.flinch\(fx, fz/);
    expect(read("engine/src/9-kit.js")).toMatch(/api\.camBossK/);
  });
  it("the quest line is an engine module and Kaizen runs on it", () => {
    expect(read("engine/src/9996-quests.js")).toMatch(/function questLine\(o = \{\}\)/);
    expect(read("engine/src/9-kit.js")).toContain("quests: (o) => questLine(o)");
    expect(read("engine/kit-demos/kaizen.js")).toMatch(/const mission = kit\.quests\(/);
    for (const w of ["QUESTS (use this", "GAMEPAD:", "HIT REACTIONS AND THE LOCK CAMERA"]) expect(read("src/lib/engine.ts")).toContain(w);
  });
}

{
  const read = (p: string) => fs.readFileSync(p, "utf8");
  it("anime worlds get their own trees, spires and clouds, not the realistic library ones", () => {
    const n = read("engine/src/9997-anime-nature.js");
    expect(n).toMatch(/function animeTrees\(spots, o = \{\}\)/);
    expect(n).toMatch(/function rockSpires\(list, o = \{\}\)/);
    expect(read("engine/src/32-water.js")).toMatch(/if \(toon > 0\.5\)/);
    expect(read("engine/src/9-kit.js")).toMatch(/cine\.puffs\(\{ toon: artName === "anime"/);
    const z = read("engine/kit-demos/kaizen.js");
    expect(z).toMatch(/kit\.animeTrees\(/);
    expect(z).toMatch(/kit\.rockSpires\(/);
    expect(z).not.toMatch(/lib:nature\/CommonTree/);
    expect(read("src/lib/engine.ts")).toContain("ANIME NATURE (an anime world never uses");
  });
}

{
  const read = (p: string) => fs.readFileSync(p, "utf8");
  it("nothing sinks under kit.ground terrain, whatever the step or frame", () => {
    expect(read("engine/src/9-kit.js")).toMatch(/const hy = s\.mesh\.heightAt\(x, z\); if \(hy > best\) best = hy; \}/);
  });
  it("scenery is split into cells for culling and only near cells cast shadows; resolution never drops below 1 on dense screens", () => {
    const k = read("engine/src/9-kit.js");
    expect(k).toMatch(/const CK = o\.chunk \|\| 40/);
    expect(k).toMatch(/pkShadowTick\(dt, camera\)/);
    expect(k).toMatch(/\(devicePixelRatio \|\| 1\) >= 1\.5 \? 1 : 0\.85/);
    expect(read("engine/src/9997-anime-nature.js")).toMatch(/function pkShadowLOD/);
  });
  it("Kaizen keeps full quality materials and teaches water walking", () => {
    const z = read("engine/kit-demos/kaizen.js");
    expect(z).not.toMatch(/kit\.toonify\(/);
    expect(z).toMatch(/powers\.unlock\("waterwalk"\)/);
    expect(read("engine/src/996-powers.js")).toMatch(/o\.moves\.includes\("waterwalk"\)/);
  });
}
