// @ts-nocheck
/* Front K11: kit 11, the dungeon RPG / MMO-lite, the plan. A quest hub found by the relation solver's land (an inn, a trainer, a vendor and a
   quest board on the town's own buildings or added beside them, 3 to 5 quest givers who speak with L1's shape of lines), a dungeon entrance on
   walkable ground, and a dungeon interior apart from the land: rooms joined by corridors you can walk end to end, walls that never block a
   corridor, packs of foes, two lesser bosses and a final boss, and quests of all four kinds (kill, collect, talk, escort). The kit is picked
   from the brief's kit or from words like "dungeon raid", "tank and healer", "quest hub", "MMO", never from a place noun alone.
   Fails on the code before it: there was no dungeon kit. */
import { describe, it, expect } from "vitest";
import { planFor } from "./harness/see-world";
import { makeDungeon, onFloor, DUNGEON, dunRole } from "@/lib/kits/dungeon";
import { pickKit, applyKit, KITS } from "@/lib/kits";

const SENT = ["a dwarven dungeon raid with a healer and a tank", "en dvärgräd i en grotta med helare och tank", "a quest hub town at the edge of a cursed forest"];
const planOf = (w) => makeDungeon(planFor(w).bp, w);

/** every floor cell reachable from the start room on a 1 m grid (4-neighbour steps on the floor) */
const reach = (D) => { const xs = D.floors.flatMap((f) => [f.x - f.w / 2, f.x + f.w / 2]), zs = D.floors.flatMap((f) => [f.z - f.d / 2, f.z + f.d / 2]);
  const x0 = Math.floor(Math.min(...xs)), x1 = Math.ceil(Math.max(...xs)), z0 = Math.floor(Math.min(...zs)), z1 = Math.ceil(Math.max(...zs)), W = x1 - x0 + 1, seen = new Uint8Array(W * (z1 - z0 + 1));
  const s = D.rooms[0], q = [[Math.round(s.x), Math.round(s.z)]]; seen[(q[0][1] - z0) * W + q[0][0] - x0] = 1;
  while (q.length) { const [x, z] = q.pop(); for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, nz = z + dz; if (nx < x0 || nx > x1 || nz < z0 || nz > z1) continue; const k = (nz - z0) * W + nx - x0; if (seen[k] || !onFloor(D, nx, nz)) continue; seen[k] = 1; q.push([nx, nz]); } }
  return (x, z) => { const k = (Math.round(z) - z0) * W + Math.round(x) - x0; return !!seen[k]; }; };
const inBox = (b, x, z) => Math.abs(x - b.x) < b.w / 2 && Math.abs(z - b.z) < b.d / 2;

describe("front K11: the dungeon plan", () => {
  for (const w of SENT) it(`a quest hub and a dungeon: ${w}`, () => {
    const { dungeon: D, bp } = planOf(w);
    /* the hub: inn, trainer, vendor (on the town's buildings, which carry the role), a quest board, 3 to 5 givers in bp.life with lines */
    for (const role of ["inn", "trainer", "vendor", "board"]) expect(D.hub.places.filter((p) => p.role === role).length, role).toBe(1);
    for (const role of ["inn", "trainer", "vendor"]) { const p = D.hub.places.find((q) => q.role === role); const s = bp.structures.find((q) => q.id === p.id); expect(s, role).toBeTruthy(); expect(s.role).toBe(role); }
    expect(D.hub.givers.length).toBeGreaterThanOrEqual(3); expect(D.hub.givers.length).toBeLessThanOrEqual(5);
    for (const g of D.hub.givers) { const n = bp.life.npcs.find((q) => q.id === g.id); expect(n, g.id).toBeTruthy(); expect(n.lines.length).toBeGreaterThanOrEqual(2); expect(n.greet).toMatch(/\w/); expect(n.done).toMatch(/\w/); expect(n.gives).toBe(true);
      expect(Math.hypot(g.x - D.hub.cx, g.z - D.hub.cz)).toBeLessThan(30); }
    expect(new Set(D.hub.givers.map((g) => g.name)).size).toBe(D.hub.givers.length);
    /* the entrance: on the land, inside it, apart from the hub */
    const e = D.entrance, half = (bp.size || 300) / 2; expect(Math.abs(e.x)).toBeLessThan(half); expect(Math.abs(e.z)).toBeLessThan(half); expect(Math.hypot(e.x - D.hub.cx, e.z - D.hub.cz)).toBeGreaterThan(20);
    /* the interior: apart from the land; a start room, two lesser bosses, a final boss in the boss room, packs in the trash rooms */
    expect(D.origin.x).toBeGreaterThan(half + 100);
    expect(D.rooms[0].kind).toBe("start"); expect(D.rooms.filter((r) => r.kind === "mini").length).toBe(2); expect(D.rooms.filter((r) => r.kind === "boss").length).toBe(1);
    expect(D.bosses.filter((b) => !b.final).length).toBe(2); expect(D.bosses.filter((b) => b.final).length).toBe(1);
    expect(D.bosses.find((b) => b.final).room).toBe(D.rooms.find((r) => r.kind === "boss").id);
    for (const r of D.rooms.filter((q) => q.kind === "trash")) expect(D.mobs.filter((m) => m.room === r.id).length, r.id).toBeGreaterThanOrEqual(3);
    /* walkable end to end: every room's centre, every foe and boss, every corridor point is on the floor reachable from the start */
    const ok = reach(D); for (const r of D.rooms) expect(ok(r.x, r.z), r.id).toBe(true); for (const m of [...D.mobs, ...D.bosses]) expect(ok(m.x, m.z), m.id).toBe(true);
    for (const c of D.corridors) for (let i = 1; i < c.pts.length; i++) { const [ax, az] = c.pts[i - 1], [bx, bz] = c.pts[i]; for (let t = 0; t <= 1; t += 0.05) { const x = ax + (bx - ax) * t, z = az + (bz - az) * t; expect(ok(x, z), `${c.a}-${c.b}`).toBe(true); expect(D.walls.some((b) => inBox(b, x, z)), `wall on ${c.a}-${c.b}`).toBe(false); } }
    /* walls close it in: a step off the floor's edge meets a wall */
    for (const r of D.rooms) for (const [x, z] of [[r.x, r.z - r.d / 2 - 0.5], [r.x - r.w / 2 - 0.5, r.z]]) if (!onFloor(D, x, z)) expect(D.walls.some((b) => Math.abs(x - b.x) <= b.w / 2 + 0.01 && Math.abs(z - b.z) <= b.d / 2 + 0.01), `${r.id} edge`).toBe(true);
    /* quests: kill, collect and escort always, talk when there are four or more givers; their spots lie on the floor */
    const verbs = new Set(D.quests.map((q) => q.verb)); for (const v of ["kill", "collect", "escort"]) expect(verbs.has(v), v).toBe(true); if (D.quests.length >= 4) expect(verbs.has("talk")).toBe(true);
    for (const q of D.quests) { expect(q.reward.xp).toBeGreaterThan(0); expect(q.reward.gold).toBeGreaterThan(0); for (const p of q.spots || []) expect(ok(p.x, p.z), q.id).toBe(true); }
    expect(D.quests.some((q) => q.reward.gear)).toBe(true);
  });

  it("all four quest kinds across sentences, names that are Promis's own, roles from the words", () => {
    const all = new Set(); for (const w of [...SENT, "an mmo quest hub in a frozen glacier town", "a crypt dungeon crawl for a party of four"]) for (const q of planOf(w).dungeon.quests) all.add(q.verb);
    expect([...all].sort()).toEqual(["collect", "escort", "kill", "talk"]);
    expect(dunRole("I want to be the healer")).toBe("healer"); expect(dunRole("I am the tank in a dungeon raid")).toBe("tank"); expect(dunRole("a dungeon raid")).toBe("melee");
    const names = SENT.flatMap((w) => { const D = planOf(w).dungeon; return [D.name, ...D.bosses.map((b) => b.name), ...D.mobs.map((m) => m.name)]; }).join(" ");
    expect(names).not.toMatch(/\b(warcraft|azeroth|orgrimmar|stormwind|deadmines|ragnaros|arthas|onyxia|murloc|kobold|defias|van ?cleef)\b/i);
  });

  it("the kit is picked from the brief or the words, never from a place noun alone, and lays the run on the plan", () => {
    expect(KITS.dungeon.id).toBe("dungeon"); expect(KITS.dungeon.space).toBe("rooms");
    for (const w of [...SENT, "an MMO-lite with classes and talents", "a dungeon crawl with a tank and a healer", "ett uppdragsnav vid en förbannad skog"]) expect(pickKit(w)?.id, w).toBe("dungeon");
    expect(pickKit("a quiet village", { brief: { kit: "dungeon" } })?.id).toBe("dungeon");
    for (const w of ["a dungeon", "a cave by the sea", "a dark crypt", "a dwarven mountain hall", "en grotta"]) expect(pickKit(w)?.id ?? null, w).not.toBe("dungeon");
    const w = SENT[0], bp = applyKit(planFor(w).bp, w); expect(bp.kit).toBe("dungeon"); expect(bp.dungeon.rooms.length).toBeGreaterThan(8);
    const b = bp.dungeon.hub.places.find((p) => p.role === "board"); expect(Math.hypot(bp.spawn.x - b.x, bp.spawn.z - b.z)).toBeLessThan(4);
    expect(DUNGEON.feel.map((f) => f.id)).toEqual(["threat", "healer", "phases", "clear", "loot"]);
  });
});
