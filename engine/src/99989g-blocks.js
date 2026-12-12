
/* ---------- toolbox blocks: first person, shooting, enemies, levels, insides (STAGE-B) ----------
   Not a template: blocks a game's own code combines freely (a shooter on a planet, a stealth game in a museum, a first person horror in a
   hospital, a heist in a castle). The level and interior stage presets (src/lib/stage/level.ts, interior.ts) are just one way of using them.
   Every block takes the running world (what kit.blueprintWorld resolves to: { bp, stage, scene, camera, ctl, phys, kit }) and plain data, and
   returns plain state a game can read and change. They hang on globalThis.Promis next to whatever else is there (never replacing it):

     const P = globalThis.Promis;
     P.camera.firstPerson(world);                                         // the eyes are the camera (mouse look, touch look)
     const plan = P.level.plan({ place: "an abandoned museum", seed: 4 }); // rooms, corridors, doors, cover, patrols, objective, as data
     P.interior.draw({ world, interior: plan.interior });                 // walls, floors, ceilings, lights, furniture by room role, solid
     const shooter = P.fps.enable({ world, weapon: { name: "dart gun", mag: 6, damage: 100 }, cover: plan.fps.cover, objective: plan.fps.objective });
     P.enemy.spawn(shooter, { x: 12, z: -4, patrol: [[12, -4], [20, -4]], kind: "rifle", culture: "city" });
     shooter.foes; shooter.hp; shooter.kills; shooter.won;                // read it, change it, end the game your own way

   Original content only. */

/** Installs the blocks on globalThis.Promis (merged into what is there). Called once when the engine loads. */
function pkBlocksInstall() {
  const G = typeof globalThis !== "undefined" ? globalThis : null; if (!G) return null;
  const P = (G.Promis && typeof G.Promis === "object") ? G.Promis : (G.Promis = {});
  const partsOf = (world) => { if (!world || !world.ctl) throw new Error("Promis blocks: pass the running world (what kit.blueprintWorld resolves to)"); return { kit: world.kit || (typeof kit !== "undefined" ? kit : null), ctl: world.ctl, bp: world.bp || {}, scene: world.scene, stage: world.stage, camera: world.camera, phys: world.phys, hero: world.hero }; };

  P.camera = Object.assign(P.camera || {}, {
    /**
     * The player's eyes become the camera: mouse look (with pointer lock on a click), the right side of a touch screen to look, the figure hidden.
     * @param {object} world the running world
     * @param {boolean} [on=true] false goes back to the third person camera behind the hero
     * @returns {string} the view now ("first" or "third")
     */
    firstPerson(world, on = true) { const c = partsOf(world).ctl; c.view = on ? "first" : "third"; return c.view; },
  });

  P.fps = Object.assign(P.fps || {}, {
    /**
     * Turns on first person shooting in a running world: the weapon in the hands (kick, muzzle flash, sway, aim down the sight with the right
     * button, reload dip), hitscan rounds that stop at the first wall and leave a mark, a magazine and a reserve (R reloads), cover pieces that
     * block, enemies, player health with a red flash when hit, a hit marker, a kill feed, and an objective that ends the level when taken.
     * @param {object} o
     * @param {object} o.world the running world
     * @param {{name?:string, mag?:number, reserve?:number, damage?:number, rpm?:number, reload?:number, range?:number}} [o.weapon] the gun: rounds per magazine, rounds in reserve, damage per hit (a head takes 2.2 times), rounds a minute, reload seconds, metres it reaches
     * @param {{id?:string, x:number, z:number, y?:number, patrol?:number[][], kind?:"rifle"|"heavy", hp?:number, culture?:string}[]} [o.enemies] foes to start with (more with Promis.enemy.spawn)
     * @param {{x:number, z:number, w:number, d:number, h:number}[]} [o.cover] solid cover pieces (low walls under 1.4 m are shot over)
     * @param {{x:number, z:number, name:string}} [o.objective] stand here with the foes near it down (or down every foe) to win; leave out for a game that ends its own way
     * @param {number} [o.health=100] the player's health
     * @param {string} [o.theme] "station" | "warehouse" | "castle" | "jungle" | "city": the colour of the cover and the kick of the weapon
     * @param {string} [o.foe] how the foes dress ("space", "city", "medieval", "village", "desert", "snow", "japan", "harbour")
     * @param {string} [o.coverColor] colour of the cover pieces
     * @param {object[]} [o.weapons] a second weapon (same fields as o.weapon): 1, 2 or Q swaps (STAGE-D)
     * @param {{x:number, z:number, mags?:number, back?:number}[]} [o.pickups] ammo boxes: walking over one adds mags (default 1.5) of every weapon's magazine to its reserve; back after `back` seconds (25)
     * @param {{rooms:{x:number,z:number,w:number,d:number}[]}} [o.nav] the area foes find their way in (default: round the foes, cover and objective); foes path round walls, furniture and cover
     * @param {(x:number, z:number) => boolean} [o.blocked] your own test of where a foe cannot stand (default: asked of the physics)
     * @returns {object} the shooter: { foes, hp, kills, deaths, won, shots, hits, gun, guns, slot, swap(i), pickups, fire(), reload(), spawn(enemy), step(dt), dispose() }
     */
    enable(o = {}) { const w = partsOf(o.world), F = { theme: o.theme || "warehouse", weapon: o.weapon || {}, weapons: o.weapons || [], pickups: o.pickups || [], nav: o.nav, blocked: o.blocked, navY: o.navY, enemies: o.enemies || [], cover: o.cover || [], objective: o.objective || null, health: o.health || 100, foe: o.foe || o.culture || "city", coverColor: o.coverColor };
      return pkFpsWorld({ ...w, fps: F }); },
    /** The cores, for a game that wants its own rules: pkFpsRay(ox,oy,oz, dx,dy,dz, foes, far), pkFpsGun(weapon), pkFpsCoverFor(fx,fz, tx,tz, cover, reach). */
    ray: pkFpsRay, gun: pkFpsGun, coverFor: pkFpsCoverFor,
  });

  P.enemy = Object.assign(P.enemy || {}, {
    /**
     * Puts one more foe into a running shooter: it walks its patrol, hears shots, runs to cover facing away from the player, peeks out and shoots.
     * @param {object} shooter what Promis.fps.enable returned (or world.fps in a level stage)
     * @param {{id?:string, x:number, z:number, y?:number, patrol?:number[][], kind?:"rifle"|"heavy", hp?:number, culture?:string}} e where it stands, the points it walks (in order, looped), a heavy is bigger and hits harder, its health, how it dresses
     * @returns {object} the foe's state: { id, x, z, hp, state ("patrol" | "fight"), dead, group }
     */
    spawn(shooter, e = {}) { if (!shooter || typeof shooter.spawn !== "function") throw new Error("Promis.enemy.spawn: pass the shooter Promis.fps.enable returned"); return shooter.spawn(e); },
  });

  P.level = Object.assign(P.level || {}, {
    /**
     * A shooter's level as data (the same plan the server's level stage makes): rooms and 4 m corridors on a grid, doors where they meet, cover
     * kept off the doors, patrols in the rooms, a start room and an objective room at the far end. Lay it with Promis.interior.draw and play it
     * with Promis.fps.enable, or change any of it first (more rooms, other names, your own foes).
     * @param {{place?:string, words?:string, seed?:number}} o the place in words (the theme is read off it: a space station, a warehouse, a castle, a jungle base, a city block) and a seed
     * @returns {{interior:object, fps:object, spawn:{x:number,y:number,z:number,yaw:number}, provides:string[]}}
     */
    plan(o = {}) { const r = PK_LEVEL_PLAN.buildLevel({ place: o.place || "", genre: "shooter" }, o.words || o.place || "", o.seed || 1); return { interior: r.parts.interior, fps: r.parts.fps, spawn: r.spawn, provides: r.provides }; },
    /** The theme a place's words read as: "station" | "warehouse" | "castle" | "jungle" | "city". */
    theme: (words) => PK_LEVEL_PLAN.levelTheme(words),
  });

  P.interior = Object.assign(P.interior || {}, {
    /**
     * The inside of one place as data (the same plan the server's interior stage makes): a hall with rooms off both sides, furnished by role
     * (kitchen, bedroom, ward, galley, throne room, classroom, gallery ...), on floors joined by a lift when the place has floors.
     * @param {{place?:string, words?:string, seed?:number}} o the place in words ("a haunted hospital", "a pirate ship", "a family house") and a seed
     * @returns {{interior:object, spawn:{x:number,y:number,z:number,yaw:number}, provides:string[]}}
     */
    plan(o = {}) { const r = PK_INTERIOR_PLAN.buildInterior({ place: o.place || "" }, o.words || o.place || "", o.seed || 1); return { interior: r.parts.interior, spawn: r.spawn, provides: r.provides }; },
    /**
     * Draws rooms into a running world and makes their walls solid: floors, ceilings, walls cut where a door stands, lights, and furniture by each
     * room's role (or name). Rooms on more than one deck are stacked with lifts between them.
     * @param {{world:object, interior:{kind:string, height:number, rooms:{id:string,x:number,z:number,w:number,d:number,name?:string,role?:string,deck?:number}[], doors:{x:number,z:number,along:"x"|"z",w:number,deck?:number}[], lifts?:{x:number,z:number,from:number,to:number}[], floor:string, wall:string, trim:string, light:string, extras?:object}, at?:{x?:number,y?:number,z?:number}, art?:string}} o
     *   interior: what Promis.level.plan or Promis.interior.plan give, or your own; at: where its middle stands in the world; art: the look ("toon", "anime", "real" ...)
     * @returns {object} the drawn group (its userData.walls are the solid walls, userData.lifts the lifts)
     */
    draw(o = {}) { const w = partsOf(o.world), I = o.interior; if (!I || !Array.isArray(I.rooms) || !I.rooms.length) throw new Error("Promis.interior.draw: pass an interior with rooms");
      const bp = { ...w.bp, mode: "interior", interior: { extras: { pipes: false, strips: false, hazard: false }, ...I }, props: [] }, art = o.art || (w.bp && w.bp.style && w.bp.style.art) || "real";
      const g = bpwRooms(w.scene, bp, art), at = o.at || {}; g.position.set(at.x || 0, at.y || 0, at.z || 0); w.scene.add(g); g.updateMatrixWorld(true);
      for (const wall of g.userData.walls || []) try { w.phys.add(wall); } catch (e) { /* a wall that cannot be made solid is still drawn */ }
      /* STAGE-D: the lifts it draws are ridden (they were drawn but stood still): moved to where the rooms stand and run with the world's clock */
      const L = (g.userData.lifts || []).map((l) => { const q = { ...l, x: l.x + (at.x || 0), z: l.z + (at.z || 0), y0: l.y0 + (at.y || 0), y1: l.y1 + (at.y || 0) }; if (l.mesh) { g.remove(l.mesh); w.scene.add(l.mesh); } return q; });
      if (L.length && typeof bpwLiftRun === "function" && w.stage && typeof w.stage.loop === "function") { g.userData.ride = bpwLiftRun(L, w.ctl); w.stage.loop(g.userData.ride); } g.userData.lifts = L;
      return g; },
  });
  return P;
}
try { pkBlocksInstall(); } catch (e) { /* a page without globalThis still plays its world */ }
