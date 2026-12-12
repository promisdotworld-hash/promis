import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { auditGame } from "@/lib/game-audit";

const shell = (cfg: string) => ({ "assets/js/game.js": `import { createGame } from "./promis-game.js";\ncreateGame(${cfg});`, "play.html": "<html><body><button data-play>Play</button></body></html>" });
describe("the audit sees the systems that make a world worth exploring", () => {
  const flat = auditGame(shell(`{ world: { landmarks: [] }, quests: { a: { kill: { monster: "x", count: 3 } } }, npcs: [{ name: "A", lines: ["hi"] }], skills: { s: { kind: "strike" } } }`), null)!;
  const rich = auditGame(shell(`{ world: { landmarks: [], wells: [{ x: 1, z: 2, radius: 2.4, color: "#fff" }], dungeons: [{ name: "D", rooms: 3, monsters: ["a"], boss: "b", puzzle: "levers" }] },
    quests: { a: { kill: { monster: "x" } }, b: { collect: { item: "y" } }, c: { kill: { monster: "x" } }, d: { reach: { at: "z" } }, e: { kill: {} }, f: { collect: {} }, g: { kill: {} }, h: { kill: {} } },
    npcs: [{ lines: ["a"] }, { lines: ["b"] }, { lines: ["c"] }], monsters: { b: { boss: true }, c: { boss: true } }, skills: { s: { kind: "float" }, t: { kind: "grapple" } } }`), null)!;
  it("names what a plain world lacks", () => {
    const gaps = flat.gaps.join(" | ");
    expect(gaps).toMatch(/no dungeon/); expect(gaps).toMatch(/no puzzle/); expect(gaps).toMatch(/no way up|only walking/);
    expect(flat.facts.dungeons).toBe(0); expect(flat.facts.quests).toBe(1);
  });
  it("scores a world with dungeons, puzzles, wells, traversal, bosses and quests higher", () => {
    expect(rich.facts).toMatchObject({ dungeons: 1, puzzles: 1, traversal: 2, bosses: 2, people: 3, quests: 8 });
    for (const id of ["world", "missions", "feel"] as const) expect(rich.areas.find((a) => a.id === id)!.score, id).toBeGreaterThan(flat.areas.find((a) => a.id === id)!.score);
    expect(rich.gaps.join(" ")).not.toMatch(/no dungeon|no puzzle|no way up/);
  });
  it("reads a real generated game without failing", () => {
    if (!fs.existsSync("tests/fixtures-pellora.game.js.txt")) return;
    const a = auditGame({ "assets/js/game.js": fs.readFileSync("tests/fixtures-pellora.game.js.txt", "utf8"), "play.html": "<button data-play>" }, null)!;
    expect(a.engine).toBe("template"); expect(a.score).toBeGreaterThan(20); expect(a.facts.quests as number).toBeGreaterThan(3);
  });
});

describe("models on their way are not a gap", () => {
  const list = Array.from({ length: 22 }, (_, i) => ({ id: `m${i}`, kind: i % 2 ? "creature" : "building", subject: `a hand painted thing number ${i} of the moon world` }));
  const src = `/* PROMIS_3D ${JSON.stringify({ style: { name: "Moon", world: "a shattered moon of floating islands" }, models: list })} */\nimport { createGame } from "./promis-game.js";\ncreateGame({ world: { landmarks: [] } });`;
  it("counts models Promis is making as coming, not as missing", () => {
    const files = { "assets/js/game.js": src, "play.html": "<html><body></body></html>" };
    const now = auditGame(files, null, 2, 20), later = auditGame(files, null, 2, 0);
    expect(now!.facts.models).toBe(22);
    const look = (a: typeof now) => a!.areas.find((x) => x.id === "look")!;
    expect(look(now).notes.join(" ")).toMatch(/being made right now/); expect(look(now).notes.join(" ")).not.toMatch(/not made/);
    expect(look(later).notes.join(" ")).toMatch(/not made/); expect(now!.facts.modelsComing).toBe(20);
  });
});
