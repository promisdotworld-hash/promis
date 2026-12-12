// @ts-nocheck
/* Fixer 8 (restart), from the owner's recording of 30 Nov 2026: the hero floated up a pine and stood on its crown. Three worlds with trees:
   no grown tree has ground on its top, and running and jumping at the trees never leaves the hero standing higher than a jump above the
   land. Also: the step into a blow never carries the hero into a wall (the lunge moved the body without asking the land). */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { loadEngine } from "./harness/engine-env.mjs";
import { planFor } from "./harness/see-world";
import { tick, key } from "./harness/torture-walker.mjs";
const quiet = async (f) => { const w0 = console.warn, e0 = console.error; console.warn = () => {}; console.error = () => {}; try { return await f(); } finally { console.warn = w0; console.error = e0; } };
const out = (n, d) => { fs.mkdirSync("node_modules/.promis-harness/f8", { recursive: true }); fs.writeFileSync("node_modules/.promis-harness/f8/" + n + ".json", JSON.stringify(d)); };
const WORLDS = ["a village on the back of a giant whale", "a medieval walled town", "a ninja village in a bamboo forest"];
describe("trees are trunks, never stairs or floors", () => {
  for (const s of WORLDS) it("running and jumping at the trees of " + s + " never stands the hero on a crown", async () => { await quiet(async () => {
    const E = await loadEngine(), w = await E.kit.blueprintWorld(planFor(s).bp, {}); await tick(40); const b = w.ctl.body;
    const trunks = []; for (let dx = -50; dx <= 50; dx += 2.5) for (let dz = -50; dz <= 50; dz += 2.5) for (const q of w.phys.solidsAt(b.x + dx, b.z + dz, 0.05)) { if (!q.noTop) continue; const c = [(q.min[0] + q.max[0]) / 2, (q.min[2] + q.max[2]) / 2]; if (!trunks.some((t) => Math.hypot(t[0] - c[0], t[1] - c[1]) < 1)) trunks.push(c); }
    let worst = 0, tried = 0, crown = 0; for (const t of trunks.slice(0, 6)) { tried++; const gy = w.phys.groundAt(t[0] - 3, t[1], 1e4); w.ctl.place(t[0] - 3, gy + 0.05, t[1], Math.PI / 2); await tick(4);
      key("keydown", "KeyW"); for (let k = 0; k < 4; k++) { key("keydown", "Space"); await tick(6); key("keyup", "Space"); await tick(24, 1000 / 60, () => { if (!b.onGround) return; const g = w.phys.groundAt(b.x, b.z, b.y + 0.3); worst = Math.max(worst, b.y - g); for (const q of w.phys.solidsAt(b.x, b.z, 0.05)) if (q.noTop && Math.abs(q.max[1] - b.y) < 0.35) crown++; }); } key("keyup", "KeyW"); await tick(30); }
    out("trees-" + s.split(" ").slice(-2).join("-"), { trunks: trunks.length, tried, worst, crown }); expect(crown).toBe(0); if (tried) expect(worst).toBeLessThan(0.6); }); }, 150000);
  it("the step into a blow stops at a wall", async () => { await quiet(async () => {
    const E = await loadEngine(), T = E.THREE || globalThis.THREE, bp = planFor("a medieval walled town").bp, s0 = bp.spawn || { x: 0, z: 0 }; bp.life = { ...(bp.life || {}), foes: [{ id: "f8w", name: "brute", kind: "melee", count: 1, x: s0.x + 40, z: s0.z + 40, r: 2, hp: 400 }] };
    const w = await E.kit.blueprintWorld(bp, {}); await tick(60); const L = w.life; const b = w.ctl.body, yaw = w.hero && w.hero.group ? w.hero.group.rotation.y : 0, fx = Math.sin(yaw), fz = Math.cos(yaw);
    const grp = new T.Group(); w.scene.add(grp); const gy = w.phys.groundAt(b.x + fx * 0.7, b.z + fz * 0.7, b.y + 3); const wx = b.x + fx * 0.75, wz = b.z + fz * 0.75; w.phys.add(wx, gy, wz, Math.abs(fz) > 0.5 ? 4 : 0.2, 3, Math.abs(fz) > 0.5 ? 0.2 : 4, grp);
    const d0 = (wx - b.x) * fx + (wz - b.z) * fz; for (let i = 0; i < 3; i++) { L.strike(); await tick(30); } const d1 = (wx - b.x) * fx + (wz - b.z) * fz; out("lunge-wall", { d0, d1 }); expect(d1).toBeGreaterThan(0.6); }); }, 120000);
});
