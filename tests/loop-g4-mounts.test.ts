// @ts-nocheck
/* Loop round 4, front G: anything can be ridden through one path. A camel, a donkey, a cart or the world's own beast is a ground mount
   (ride kind "horse" with mount set); a desert gets camels where no kind was named; the engine shows it by its name and it carries the hero. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { lockFrom } from "@/lib/visual/style-lock";
import { blueprintFrom } from "@/lib/visual/blueprint";
import { VisualAnalysis } from "@/lib/visual/schema";
import { mountAsked, opsByRules, fitRides, applyOps } from "@/lib/creation/world-agent";
import { loadEngine, advance, now, FakeRenderer } from "./harness/engine-env.mjs";

const plan = (prompt) => { const a = JSON.parse(fs.readFileSync("tests/fixtures/visual-anime.json", "utf8")); Object.assign(a.environment, { terrain: "valley", water: "lake" }); const v = VisualAnalysis.parse(a), lock = lockFrom(v, { prompt }); return blueprintFrom(v, lock, { prompt, tier: "standard", gameplay: true }); };
const flush = () => new Promise((r) => setTimeout(r, 0));
const tick = async (n, dt = 50) => { const R = FakeRenderer.last; for (let i = 0; i < n; i++) { advance(dt); R.loopFn(now()); if (i % 10 === 9) await flush(); } };
const key = (type, code) => globalThis.dispatchEvent({ type, code, key: code, target: document.body, preventDefault() {}, stopPropagation() {} });

describe("anything can be ridden", () => {
  it("the words name the mount: one the engine can shape is free, any other creature is asked of the kit; no ride verb, no mount", () => {
    expect(mountAsked("give me a camel to ride")).toEqual({ mount: "camel" }); expect(mountAsked("I want to ride a giant lizard")).toEqual({ mount: "giant lizard", make: "a giant lizard with a saddle" }); expect(mountAsked("jag vill rida en kamel")).toEqual({ mount: "camel" });
    expect(mountAsked("a camel walks past the well")).toBeNull(); expect(mountAsked("add a horse")).toBeNull();
    const r = opsByRules("add a camel to ride"), ride = r.ops.find((o) => o.op === "ride_add"); expect(ride).toMatchObject({ kind: "horse", mount: "camel" }); expect(r.ops.some((o) => o.op === "vehicle_add")).toBe(false);
    const cart = opsByRules("a cart to ride through the village").ops.find((o) => o.op === "ride_add"); expect(cart).toMatchObject({ kind: "horse", mount: "cart" }); });

  it("vehicles asked without a kind are camels in a desert, horses in a medieval town, never a car in either", () => {
    const car = [{ op: "vehicle_add", kind: "car", count: 2, near: "player" }];
    expect(fitRides(car, "add some vehicles", "desert oasis caravan bazaar the well")).toEqual([{ op: "ride_add", kind: "horse", mount: "camel", count: 2, near: "player" }]);
    const med = fitRides(car, "add some vehicles", "medieval walled town market square church"); expect(med[0]).toMatchObject({ op: "ride_add", kind: "horse" }); expect(med[0].mount).toBeUndefined(); });

  it("the plan keeps the mount's name, and a creature with no shape of its own is to be made as a model", () => { const bp = plan("a caravan town in the dunes");
    const a = applyOps(bp, [], [{ op: "ride_add", kind: "horse", mount: "Camel", near: "player" }, { op: "ride_add", mount: "giant lizard", make: "a giant lizard with a saddle", near: "player" }]); const rides = a.bp.life.rides; expect(rides.length).toBe(2);
    expect(rides[0]).toMatchObject({ kind: "horse", mount: "camel" }); expect(rides[0].asset).toBeUndefined(); expect(rides[1]).toMatchObject({ kind: "horse", mount: "giant lizard" }); expect(rides[1].asset.route).toBe("generate"); expect(String(rides[1].asset.prompt || rides[1].asset.want || JSON.stringify(rides[1].asset))).toMatch(/giant lizard/); });

  it("in the world: the camel is shown by its name, has its hump, and carries the hero", async () => { const E = await loadEngine(), warn = console.warn; console.warn = () => {};
    try { const bp = plan("a caravan town in the dunes"), s0 = bp.spawn; bp.life = { rides: [{ id: "ride1", kind: "horse", mount: "camel", x: s0.x + 6, z: s0.z + 4 }, { id: "ride2", kind: "horse", x: s0.x - 8, z: s0.z + 4 }] };
      const w = await E.kit.blueprintWorld(bp, {}); await tick(20); await flush(); const more = w.life.more, camel = more.rides.find((k) => k.r.id === "ride1"), horse = more.rides.find((k) => k.r.id === "ride2"), H = (x, z) => w.land.heightAt(x, z);
      expect(camel.v.group.userData.mount).toBe("camel"); let nc = 0, nh = 0; camel.v.group.traverse((q) => { if (q.isMesh) nc++; }); horse.v.group.traverse((q) => { if (q.isMesh) nh++; }); expect(nc, "a hump more than the horse").toBe(nh + 1); expect(camel.v.group.scale.y).toBeGreaterThan(horse.v.group.scale.y);
      const g = camel.v.group; w.ctl.place(g.position.x + 1.5, H(g.position.x + 1.5, g.position.z) + 0.3, g.position.z, 0); await tick(3); expect(more.hint(w.ctl.body)).toBe("E to ride the camel"); const x0 = g.position.x, z0 = g.position.z;
      key("keydown", "KeyE"); key("keyup", "KeyE"); await tick(3); expect(more.riding).toBe(camel); key("keydown", "KeyW"); await tick(60); key("keyup", "KeyW"); expect(Math.hypot(g.position.x - x0, g.position.z - z0), "it walks with the hero on it").toBeGreaterThan(2); expect(Math.hypot(w.ctl.body.x - g.position.x, w.ctl.body.z - g.position.z)).toBeLessThan(1);
      key("keydown", "KeyE"); key("keyup", "KeyE"); await tick(3); expect(more.riding).toBeFalsy();
    } finally { console.warn = warn; for (const k in globalThis.__pkListeners) globalThis.__pkListeners[k].length = 0; } }, 90000);
});
