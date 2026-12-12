// @ts-nocheck
/* Fixer 2, from the owner's recordings of 27 Nov 2026 ("the weapon looks like a part of his hand"): on a figure rigged elsewhere the weapon was laid by the
   pose the arm happened to be in when the weapon arrived (mid stride, mid blow), so at rest it hung straight down the arm like a growth of it.
   It is laid by the figure's own rest pose now: whenever it is handed over, at rest its tip is ahead of the hand and it stands well off the forearm. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { loadEngine } from "./harness/engine-env.mjs";
import { planFor } from "./harness/see-world";
import { tick, key } from "./harness/torture-walker.mjs";
const quiet = async (f) => { const w0 = console.warn, e0 = console.error; console.warn = () => {}; console.error = () => {}; try { return await f(); } finally { console.warn = w0; console.error = e0; } };
describe("a weapon is held, not grown", () => {
  it("handed over at rest or mid stride, at rest it points ahead and off the forearm, the same both times", async () => { await quiet(async () => { const E = await loadEngine(), T = E.THREE || globalThis.THREE, w = await E.kit.blueprintWorld(planFor("a pirate cove with a lighthouse").bp, {}); await tick(40); const h = w.hero, def = { kind: "hammer", cls: "melee", color: new T.Color("#b03030") };
      const read = () => { const hand = h.parts && h.parts.handR, wp = hand && hand.children[hand.children.length - 1]; if (!hand || !wp || !hand.isBone) return null; h.group.updateWorldMatrix(true, true); const q = wp.getWorldQuaternion(new T.Quaternion()), b = new T.Vector3(0, 0, 1).applyQuaternion(q).normalize(), fw = new T.Vector3(0, 0, 1).applyQuaternion(h.group.getWorldQuaternion(new T.Quaternion())).normalize(), hp = hand.getWorldPosition(new T.Vector3()), ep = hand.parent.getWorldPosition(new T.Vector3()), d = hp.sub(ep).normalize(); return { ahead: +b.dot(fw).toFixed(2), along: +b.dot(d).toFixed(2), up: +b.y.toFixed(2) }; };
      h.setWeapon(def); await tick(50); const a = read();
      key("keydown", "KeyW"); key("keydown", "ShiftLeft"); await tick(23); h.setWeapon(def); key("keyup", "KeyW"); key("keyup", "ShiftLeft"); await tick(90); const b = read();
      key("keydown", "KeyW"); await tick(37); h.setWeapon(def); key("keyup", "KeyW"); await tick(90); const c = read();
      fs.mkdirSync("node_modules/.promis-harness/f2", { recursive: true }); fs.writeFileSync("node_modules/.promis-harness/f2/grip.json", JSON.stringify({ kind: h.kind, a, b, c }));
      if (a) { for (const r of [a, b, c]) { expect(r.ahead).toBeGreaterThan(0.45); expect(Math.abs(r.along)).toBeLessThan(0.8); } expect(Math.abs(a.ahead - b.ahead)).toBeLessThan(0.12); expect(Math.abs(a.ahead - c.ahead)).toBeLessThan(0.12); expect(Math.abs(a.along - b.along)).toBeLessThan(0.12); } }); }, 120000);
});
