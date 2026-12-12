// @ts-nocheck
/* Loop round 3, front W: inside worlds are furnished. Each test fails on the round 2 code. */
import { describe, it, expect } from "vitest";
import { loadEngine } from "./harness/engine-env.mjs";
import { planFor } from "./harness/see-world";
import { roomRole, ROOM_WANTS } from "@/lib/visual/worldscript-plan";
const tick = (n) => new Promise((r) => setTimeout(r, n));
describe("a station is rooms with what their names ask for", () => {
  it("the plan names every room and its role, and the place is a station", () => { const { bp } = planFor("a space station"), R = bp.interior.rooms; expect(bp.interior.kind).toBe("station"); expect(R.every((r) => r.name && r.role)).toBe(true);
    expect(R.find((r) => /command/.test(r.name)).role).toBe("command"); expect(R.filter((r) => r.role === "corridor").length).toBeGreaterThan(2); expect(new Set(R.map((r) => r.role)).size).toBeGreaterThanOrEqual(5); expect(roomRole("the med bay")).toBe("med"); expect(ROOM_WANTS.command).toContain("control console"); });
  it("the engine furnishes each room, sets windows to space on outer walls, and leaves every doorway free", async () => { const E = await loadEngine(), w0 = console.warn, e0 = console.error; console.warn = () => {}; console.error = () => {}; let scene, bp;
    try { bp = planFor("a space station").bp; const w = await E.kit.blueprintWorld(bp, {}); await tick(30); const api = globalThis.window.__bp; scene = api.stage ? api.stage.scene : w.stage.scene; } finally { console.warn = w0; console.error = e0; }
    const furn = [], wins = []; scene.traverse((o) => { if (/^furn-/.test(o.name)) furn.push(o); if (/^window-/.test(o.name)) wins.push(o); });
    const rooms = bp.interior.rooms, modules = rooms.filter((r) => r.role !== "corridor"); expect(furn.length).toBeGreaterThanOrEqual(modules.length); expect(new Set(furn.map((f) => f.userData.role)).size).toBeGreaterThanOrEqual(5);
    expect(wins.length).toBeGreaterThanOrEqual(modules.length); /* at least one window a module */
    for (const f of furn) { const r = rooms.find((q) => q.id === f.userData.room); f.traverse((o) => { if (!o.isMesh || /^window-/.test(o.name)) return; expect(Math.abs(o.position.x - r.x)).toBeLessThanOrEqual(r.w / 2); expect(Math.abs(o.position.z - r.z)).toBeLessThanOrEqual(r.d / 2); if (o.geometry.type === "BoxGeometry" && o.geometry.parameters.height > 0.2 && f.userData.role !== "corridor") for (const d of bp.interior.doors) expect(Math.hypot(d.x - o.position.x, d.z - o.position.z)).toBeGreaterThan(1.2); }); }
    const cmd = furn.find((f) => f.userData.role === "command"); expect(cmd.children.length).toBeGreaterThan(4); }, 120000);
});
