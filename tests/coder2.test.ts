// @ts-nocheck
/* CODER2: the toolbox blocks as calls on G, the camera's kind in any world, live errors from the player's browser to one repair, the game's
   own title for an unnamed project, and a coder prompt that asks for creativity and juice. The model is mocked (no paid calls). */
import { describe, it, expect } from "vitest";
import { loadEngine } from "./harness/engine-env.mjs";
import { planFor } from "./harness/see-world";
import { tick } from "./harness/torture-walker.mjs";
import { PLAY_API, PLAY_REFERENCE, dryRun } from "@/lib/creation/play-api";
import { CODER_SYSTEM, autoNamed, cleanLive, liveRepairUser, repairFromLive } from "@/lib/creation/coder";
import { collectPlayError, panelLine } from "@/components/lab/game-code";
import { nameFrom } from "@/lib/fallback";

const BLOCKS = ["track", "fps", "level", "interior", "tower", "planet", "flight", "blast", "aura", "kits"];

describe("CODER2: blocks on G", () => {
  it("PLAY_API names every block, and the reference shows an example of each", () => {
    for (const b of BLOCKS) expect(PLAY_API[""]).toContain(b);
    expect(PLAY_API.fx).toContain("hitStop");
    for (const b of ["G.track(", "G.fps.enable(", "G.level.build(", "G.interior.plan(", "G.tower.build(", "G.planet.build(", "G.flight.enable(", "G.blast.fire(", "G.aura.charge(", "G.kits()"]) expect(PLAY_REFERENCE).toContain(b);
    expect(PLAY_REFERENCE).toMatch(/e\.g\. .*G\.tower\.build/);
  });

  it("the engine's G calls the real blocks with the world filled in, steps them, and a missing block is reported, not thrown", async () => {
    const E = await loadEngine(), w = await E.kit.blueprintWorld(planFor("a quiet meadow with a few trees").bp, {}); await tick(4);
    globalThis.__pkPlayErrors = [];
    const G = globalThis.pkPlayApi(E.kit, w, {});
    for (const b of BLOCKS) expect(b in G).toBe(true);
    const fl = G.flight.enable({ rise: 10 }); expect(fl && fl.state).toBeTruthy();
    const t = G.tower.build({ style: "brass", clock: true, x: 60, z: 60 }); expect(t && Array.isArray(t.levels)).toBe(true); expect(t.levels.length).toBeGreaterThanOrEqual(4);
    const foe = G.enemy({ x: G.hero.x + Math.sin(G.hero.yaw) * 4, z: G.hero.z + Math.cos(G.hero.yaw) * 4, hp: 50, brain: "still", damage: 0 }); const hp0 = foe.hp;
    const shot = G.blast.fire({ damage: 30, speed: 30 }); expect(shot).toBeTruthy();
    await tick(40);
    expect(foe.hp).toBeLessThan(hp0); /* the ki ball found a live enemy of the game's own */
    const au = G.aura.charge({ color: "#ffd54a" }); expect(au && typeof au.on).toBe("function"); au.on(true); await tick(20); expect(au.level).toBeGreaterThan(0); /* stepped by G */
    const k = G.kits(); expect(typeof k).toBe("object");
    const keep = globalThis.Promis.planet; delete globalThis.Promis.planet; const none = G.planet.build({ ground: "ice" }); globalThis.Promis.planet = keep;
    expect(none).toBe(null); expect(globalThis.__pkPlayErrors.some((e) => /planet/.test(e.where))).toBe(true);
  }, 150000);

  it("a game that uses the blocks passes the dry run", async () => {
    const code = `G.hud.text("goal", "Climb the tower. Space jump, F ki blast, Q charge.", "tc");
const t = G.tower.build({ style: "brass", clock: true }); const fl = G.flight.enable({ rise: 8 }); const au = G.aura.charge({});
G.planet.build({ ground: "crystal", sky: { planet: true } }); G.track({ points: [{x:-40,z:0},{x:0,z:-30},{x:40,z:0},{x:0,z:30}], theme: "city" });
const lv = G.level.plan({ place: "a museum", seed: 2 }); G.interior.plan({ place: "a pirate ship" }); G.cam.mode("chase");
for (let i = 0; i < 4; i++) G.enemy({ x: 10 + i * 3, z: 5, hp: 20, onDie: () => { G.state.k = (G.state.k || 0) + 1; G.fx.hitStop(0.06); } });
G.every(() => { if (au) au.on(G.input.down("KeyQ")); if (G.input.pressed("KeyF")) { G.blast.fire({ damage: 25 }); G.fx.shake(0.2); G.sound.play("zap"); }
  G.hud.bar("fl", t.floorOf(G.hero.y) / 4, "tr", "Floor"); if ((G.state.k || 0) >= 4) G.win("The tower is yours"); });
G.after(180, () => G.lose("The clock struck twelve"));`;
    const r = await dryRun(code, { seconds: 20 }); expect(r.faults).toEqual([]); expect(r.ok).toBe(true);
  }, 60000);
});

describe("CODER2: the camera in any world", () => {
  it("first, third, chase, top and side all take, top and side move the camera over and beside the hero", async () => {
    const E = await loadEngine(), w = await E.kit.blueprintWorld(planFor("a quiet meadow with a few trees").bp, {}); await tick(4);
    globalThis.__pkPlayErrors = [];
    const G = globalThis.pkPlayApi(E.kit, w, {}), b = w.ctl.body;
    expect(G.cam.mode("first")).toBe("third"); await tick(4); expect(w.ctl.view).toBe("third"); /* 12 Dec 2026: no first person view, asked for it gives the view from behind */
    expect(G.cam.mode("third")).toBe("third"); await tick(4); expect(w.ctl.view).toBe("third");
    G.cam.mode("top"); await tick(40); const c = w.camera.position; expect(c.y - b.y).toBeGreaterThan(8); expect(Math.hypot(c.x - b.x, c.z - b.z)).toBeLessThan(30);
    G.cam.mode("side"); await tick(40); const s = w.camera.position; expect(Math.abs(s.y - b.y)).toBeLessThan(6); expect(Math.abs(s.z - b.z)).toBeGreaterThan(6);
    expect(G.cam.mode("chase")).toBe("chase"); expect(G.cam.mode()).toBe("chase");
    G.cam.mode("sideways"); expect(globalThis.__pkPlayErrors.some((e) => /unknown camera mode/.test(e.msg))).toBe(true); expect(G.cam.mode()).toBe("chase");
  }, 150000);
});

describe("CODER2: live errors and one repair", () => {
  it("the Lab keeps each reported error once and says it plainly", () => {
    let l = []; l = collectPlayError(l, { type: "something-else" }); expect(l).toEqual([]);
    l = collectPlayError(l, { type: "promis-play-error", kind: "runtime", where: "every", message: "TypeError: x is undefined\n at ..." });
    l = collectPlayError(l, { type: "promis-play-error", kind: "runtime", where: "every", message: "TypeError: x is undefined\n at ..." });
    expect(l.length).toBe(1); expect(l[0].n).toBe(2); expect(panelLine(l)).toMatch(/2 errors in the game's code\. Latest \(every\): TypeError: x is undefined/);
  });

  it("the live repair sends the browser's errors to the model, keeps a fix that plays clean and refuses one that does not", async () => {
    const errs = cleanLive([{ kind: "runtime", where: "every", message: "TypeError: Cannot read properties of undefined (reading 'x')" }, { kind: "runtime", where: "every", message: "TypeError: Cannot read properties of undefined (reading 'x')" }, { nope: 1 }]);
    expect(errs.length).toBe(1);
    const seen = []; const good = `G.hud.text("g","Reach the beacon. WASD move.","tc"); G.every(() => { if (G.time > 5) G.win("Lit"); }); G.after(99, () => G.lose("Dark"));`;
    const st = await repairFromLive("G.every(() => G.state.o.x);", errs, { sink: [], write: async (sys, user) => { seen.push(user); return { title: "Beacon", design: "d", controls: ["WASD"], code: good }; } });
    expect(seen[0]).toContain("real player's browser"); expect(seen[0]).toContain("reading 'x'"); expect(seen[0]).toContain("G.every(() => G.state.o.x);");
    expect(st.ok).toBe(true); expect(st.code).toBe(good);
    const bad = await repairFromLive("G.every(() => 1);", errs, { sink: [], write: async () => ({ title: "x", design: "d", controls: [], code: "G.every(() => {});" }) });
    expect(bad.ok).toBe(false); expect(bad.faults.join(" ")).toMatch(/no HUD|no way to end/);
    expect(liveRepairUser("c", errs)).not.toMatch(/\u2014/);
  });
});

describe("CODER2: the title and the prompt", () => {
  it("the game's title names a project only when the creator never named it", () => {
    const p1 = "a steampunk city built inside a giant clock tower";
    expect(autoNamed(nameFrom(p1), p1)).toBe(true);
    expect(autoNamed("Brass Ascent", p1)).toBe(false); /* renamed by the creator */
    const p2 = 'a racing game called Neon Drift on a rooftop circuit'; expect(autoNamed(nameFrom(p2), p2)).toBe(false);
    const p3 = '"Lantern Hollow" a cosy village at night'; expect(autoNamed(nameFrom(p3), p3)).toBe(false);
    const p4 = "# SKYFORGE\na floating forge"; expect(autoNamed(nameFrom(p4), p4)).toBe(false);
  });

  it("the coder is asked for its own mechanic, juice, a clear first 30 seconds, a win and a lose", () => {
    for (const w of ["mechanic of its own", "research notes", "screen shake", "hit stop", "G.fx.hitStop", "particles", "sound cue", "FIRST 30 SECONDS", "WIN", "LOSE", "G.cam.mode", "Combine the toolbox blocks"]) expect(CODER_SYSTEM).toContain(w);
    expect(CODER_SYSTEM).not.toMatch(/\u2014/);
  });
});
