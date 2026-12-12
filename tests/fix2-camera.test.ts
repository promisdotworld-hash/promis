// @ts-nocheck
/* Fixer 2, from the owner's recordings of 27 Nov 2026 (frames 90 and 92 of the first: the screen filled by a plank, then by the hero's own fist):
   the camera took any cover overhead (a gallery, a deck, a canopy) for a hill in the way and came in to 0.7 m, and with its back to a wall it
   showed the inside of the hero. Fails on the code before the fix: under a deck 5 m up the camera sat 0.7 m from the head, and the figure was
   always drawn. */
import { describe, it, expect } from "vitest";
import { loadEngine } from "./harness/engine-env.mjs";
import { planFor } from "./harness/see-world";
import { tick } from "./harness/torture-walker.mjs";
const quiet = async (f) => { const w0 = console.warn, e0 = console.error; console.warn = () => {}; console.error = () => {}; try { return await f(); } finally { console.warn = w0; console.error = e0; } };
describe("the camera keeps its place", () => {
  it("a deck overhead does not pull the camera in, and a wall at the hero's back hides the figure instead of showing its inside", async () => { await quiet(async () => { const E = await loadEngine(), w = await E.kit.blueprintWorld(planFor("a pirate cove with a lighthouse").bp, {}); await tick(40); const T = E.THREE || globalThis.THREE, b = w.ctl.body, cam = w.camera, head = () => new T.Vector3(b.x, b.y + 1.45, b.z), far = () => cam.position.distanceTo(head());
      const d0 = far(); expect(d0).toBeGreaterThan(2.5); expect(w.hero.group.visible).toBe(true);
      const deck = new T.Mesh(new T.BoxGeometry(40, 0.3, 40), new T.MeshBasicMaterial()); deck.userData.walkable = true; deck.name = "deck"; deck.position.set(b.x, b.y + 5, b.z); w.scene.add(deck); w.phys.add(deck); await tick(40);
      expect(far()).toBeGreaterThan(d0 * 0.8); expect(w.hero.group.visible).toBe(true);
      const dir = cam.position.clone().sub(head()); dir.y = 0; dir.normalize(); const wall = new T.Mesh(new T.BoxGeometry(5, 8, 5), new T.MeshBasicMaterial()); wall.position.set(b.x + dir.x * 3.3, b.y + 2, b.z + dir.z * 3.3); w.scene.add(wall); w.phys.add(wall); await tick(30);
      expect(far()).toBeLessThan(1.3); /* the camera is between the hero and the wall */ expect(cam.position.distanceTo(wall.position)).toBeGreaterThan(2.4); /* and never inside the wall */ expect(w.hero.group.visible).toBe(false);
      w.phys.remove ? w.phys.remove(wall) : null; }); }, 120000);
});
