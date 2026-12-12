// @ts-nocheck
/* Fixer 6, from the owner's recording of 29 Nov 2026 (driving the kart race): "the car does not lift into the air, nothing happens when you drive
   over bumps; it also gets stuck". The drive mode glued the car to the land (its height eased to the ground each frame, no air at all) and
   bounced it back on every slope over 48 degrees or wall, so it stuck. Fails on the code before the fix: pkKartPhys did not exist, and the drive
   step had no air (y followed the ground). */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
const kart = () => new Function(fs.readFileSync("engine/src/99998k-kart.js", "utf8") + "; return { pkKartPhys };")();
const drive = (K, secs, cmd) => { for (let i = 0; i < secs * 60; i++) K.step(1 / 60, typeof cmd === "function" ? cmd(i / 60, K) : cmd); };

describe("a kart that drives like a kart", () => {
  it("takes real air off a crest at speed and lands", () => { const { pkKartPhys } = kart(); const hill = (x, z) => 4 * Math.exp(-(((z - 40) / 9) ** 2));
    const K = pkKartPhys({ ground: hill, x: 0, z: 0, yaw: 0, top: 27 }); drive(K, 1.5, { throttle: 1 }); let air = 0, maxAir = 0; for (let i = 0; i < 4 * 60; i++) { K.step(1 / 60, { throttle: 1 }); if (!K.grounded) { air += 1 / 60; maxAir = Math.max(maxAir, air); } else air = 0; }
    expect(maxAir).toBeGreaterThan(0.3); expect(K.grounded).toBe(true); expect(K.z).toBeGreaterThan(60);
    const old = fs.readFileSync("engine/src/99998m-play-mode.js", "utf8"); expect(old).toContain("if (M.move === \"drive\" && v.phys)"); });
  it("goes up and over a 0.4 m step without stopping or launching", () => { const { pkKartPhys } = kart(); const K = pkKartPhys({ ground: (x, z) => (z > 10 ? 0.4 : 0), top: 27 });
    let maxY = 0; drive(K, 3, (t, k) => { maxY = Math.max(maxY, k.y); return { throttle: 1 }; }); expect(K.z).toBeGreaterThan(25); expect(maxY).toBeLessThan(1.2); });
  it("climbs a 30 degree slope", () => { const { pkKartPhys } = kart(); const t30 = Math.tan(Math.PI / 6), K = pkKartPhys({ ground: (x, z) => Math.min(25, Math.max(0, (z - 5) * t30)), top: 27 });
    drive(K, 8, { throttle: 1 }); expect(K.y).toBeGreaterThan(20); expect(K.z).toBeGreaterThan(45); });
  it("slides along a wall met at an angle instead of stopping", () => { const { pkKartPhys } = kart(); const K = pkKartPhys({ ground: () => 0, blocked: (x, y, z, dx, dz, len) => x + dx * len > 5, yaw: 0.5, top: 27 });
    drive(K, 4, { throttle: 1 }); expect(K.x).toBeLessThan(5.3); expect(K.z).toBeGreaterThan(30); expect(Math.abs(K.v)).toBeGreaterThan(3); });
  it("a land wall too steep to climb is driven along, not into; a wedged kart backs out", () => { const { pkKartPhys } = kart(); const K = pkKartPhys({ ground: (x, z) => (x > 6 ? 8 : 0), yaw: 0.4, top: 27 });
    drive(K, 4, { throttle: 1 }); expect(K.x).toBeLessThan(6.5); expect(K.z).toBeGreaterThan(25);
    const W = pkKartPhys({ ground: () => 0, blocked: () => true, top: 27 }); drive(W, 3, { throttle: 1 }); expect(W.unstuck).toBeGreaterThan(0); });
  it("drift: a hop, sparks by tier, a boost when let go", () => { const { pkKartPhys } = kart(); const K = pkKartPhys({ ground: () => 0, top: 27 }); drive(K, 2, { throttle: 1 });
    let hopped = false, maxTier = 0; drive(K, 2.6, (t, k) => { if (!k.grounded) hopped = true; maxTier = Math.max(maxTier, k.tier); return { throttle: 1, steer: 1, drift: true }; });
    expect(hopped).toBe(true); expect(maxTier).toBeGreaterThanOrEqual(2); K.step(1 / 60, { throttle: 1, steer: 0, drift: false }); expect(K.boosts).toBe(1); expect(K.boostT).toBeGreaterThan(0.9); });
});
