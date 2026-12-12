import { describe, it, expect } from "vitest";
import { auditGame } from "@/lib/game-audit";

const thin = `import { kit } from "./promis-game.js"; const { THREE } = kit;
const island = new THREE.Mesh(new THREE.CylinderGeometry(14, 16, 4, 32)); const t1 = new THREE.Mesh(new THREE.ConeGeometry(1, 3)); const t2 = new THREE.Mesh(new THREE.ConeGeometry(1, 3));
const p1 = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 3)); const p2 = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1)); const p3 = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1)); const p4 = new THREE.Mesh(new THREE.SphereGeometry(1)); const p5 = new THREE.Mesh(new THREE.SphereGeometry(1));`;
const rich = `/* PROMIS_3D {"style":{"world":"a stormy archipelago of pirate islands at dusk"},"models":[${["hero:character", "crab:creature", "kraken:creature", "ghost:character", "ship:vehicle", "fort:building", "tavern:building", "palm:nature", "rock:nature", "chest:prop", "cannon:prop", "lighthouse:building"].map((x) => { const [id, kind] = x.split(":"); return `{"id":"${id}","kind":"${kind}","subject":"a detailed ${id} for the pirate world"${id === "hero" ? ',"hero":true' : ""}}`; }).join(",")}]} */
import { kit } from "./promis-game.js"; const { THREE } = kit;
const regions = [{ id: "harbor" }, { id: "jungle" }, { id: "volcano" }]; const zone = 1; const area = 2; const island = 3; const ground = kit.ground({ size: 240 });
const quests = ["find the map", "free the crew", "steal the key", "sink the frigate", "reach the volcano", "face the boss"]; const mission = 1; const objective = 2; const goal = 3; const task = 4;
const boss = { phases: 3 }; const enemyTypes = 4; let xp = 0, level = 1; const shop = {}; const upgrade = 1; const unlock = 1; const loot = 1; const gear = 1;
kit.model("assets/3d/palm.glb"); kit.model("assets/3d/fort.glb"); kit.character({ model: "assets/3d/hero.glb" }); kit.sfx("coin"); kit.music("adventure"); kit.burst(); localStorage.setItem("s", "1");
await kit.hud(el).screen({ title: "Isles" }); // game over and restart
`;

describe("game audit", () => {
  it("flags a thin game built from plain shapes, small and without missions", () => {
    const a = auditGame({ "assets/js/game.js": thin, "play.html": "<div id=game></div>" }, null)!;
    expect(a.engine).toBe("kit"); expect(a.score).toBeLessThan(35);
    expect(a.gaps.join(" ")).toMatch(/plain shapes|no 3D models/); expect(a.gaps.join(" ")).toMatch(/missions/);
  });
  it("scores a rich game well and reads its own models", () => {
    const a = auditGame({ "assets/js/game.js": rich, "play.html": "<div id=game></div>" }, null, 12)!;
    expect(a.facts.models).toBe(12); expect(a.facts.hero).toBe(true);
    expect(a.score).toBeGreaterThan(70); expect(a.areas.find((x) => x.id === "look")!.score).toBeGreaterThanOrEqual(80);
  });
  it("returns nothing for a project without a game", () => { expect(auditGame({ "index.html": "<h1>x</h1>" }, null)).toBeNull(); });
});
