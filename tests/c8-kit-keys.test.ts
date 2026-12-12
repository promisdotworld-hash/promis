// @ts-nocheck
/* Closer 8: while a kit claims a key, the world's own action on that key stands down (K11 found F at a quest giver also opened the world's
   talk, and E near a building could enter it). The claim list comes from each kit's keys. Fails on the code before it: the world's E and F
   always fired beside the kit's own keys. */
import { describe, it, expect } from "vitest";
import { applyKit, keysOf, KITS } from "@/lib/kits";
import { loadEngine } from "./harness/engine-env.mjs";
import { planFor } from "./harness/see-world";
import { tick } from "./harness/torture-walker.mjs";

const quiet = async (f) => { const w0 = console.warn, e0 = console.error; console.warn = () => {}; console.error = () => {}; try { return await f(); } finally { console.warn = w0; console.error = e0; } };
const press = async (c) => { for (const type of ["keydown", "keyup"]) globalThis.dispatchEvent({ type, code: c, key: c, target: globalThis.document.body, preventDefault() {}, stopPropagation() {} }); await tick(2); };
async function nearNpcPressE(words, kit) {
  const bp = applyKit(planFor(words).bp, words); expect(bp.kit).toBe("dungeon");
  if (!kit) { delete bp.kit; delete bp.kitKeys; delete bp.dungeon; } /* the same world and people, played with no kit */
  const E = await loadEngine(), w = await E.kit.blueprintWorld(bp, {}); await tick(10);
  const life = w.life, npc = life && life.npcs && life.npcs.find((p) => p && p.body && p.n && p.n.name); expect(npc, "the world has a person").toBeTruthy();
  npc.goal = null; npc.wait = 99; w.ctl.place(npc.body.x + 1.2, npc.body.y + 0.4, npc.body.z, 0); await tick(6);
  const before = (life.progress().talked || []).includes(npc.n.name); await press("KeyE");
  return { w, E, talked: (life.progress().talked || []).includes(npc.n.name), before };
}

describe("closer 8: a kit's keys are the kit's alone", () => {
  it("the claim list: letters, letter groups, digit ranges and codes, never the walking keys", async () => {
    const E = await loadEngine();
    const words = "a dwarven dungeon raid with a healer and a tank", bp = applyKit(planFor(words).bp, words), w = await quiet(() => E.kit.blueprintWorld(bp, {})); await tick(4);
    const c = globalThis.__pkKitClaims; expect(c).toBeTruthy();
    for (const k of ["KeyE", "KeyF", "Tab", "Digit1", "Digit2"]) expect(c.has(k), k).toBe(true);
    for (const k of ["KeyW", "KeyA", "KeyS", "KeyD", "Space"]) expect(c.has(k), k).toBe(false);
    for (const id of Object.keys(KITS)) expect(keysOf(id).length, id).toBeGreaterThan(0);
  });

  it("in a dungeon world, E beside a person does not open the world's talk; in a world with no kit it still does", async () => { await quiet(async () => {
    const kit = await nearNpcPressE("a dwarven dungeon raid with a healer and a tank", "dungeon");
    expect(kit.before).toBe(false); expect(kit.talked).toBe(false);
    const plain = await nearNpcPressE("a dwarven dungeon raid with a healer and a tank", null);
    expect(globalThis.__pkKitClaims == null).toBe(true); expect(plain.talked).toBe(true);
  }); }, 120000);
});
