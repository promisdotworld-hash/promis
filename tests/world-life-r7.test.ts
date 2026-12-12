/* Round seven, from the creator's own drive through a night storm: a car that does not stutter, wheels that stand clear, a blow with a real
   trail, a night that reads, and a beacon and pickups worth looking at. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import * as THREE from "three";

const src = (f: string) => fs.readFileSync(f, "utf8");
const fn = (file: string, name: string) => { const s = src(file), i = s.indexOf(`function ${name}(`); let d = 0, j = s.indexOf("{", i); for (let k = j; k < s.length; k++) { if (s[k] === "{") d++; else if (s[k] === "}") { d--; if (d === 0) return s.slice(i, k + 1); } } return ""; };

describe("round seven of a world's life", () => {
  it("a car owns the camera while it is driven: the walking controller never writes it, and the solids are looked up in a grid round the car", () => {
    const k = src("engine/src/9-kit.js"), w = src("engine/src/99999b-world-life.js");
    expect(k).toMatch(/if \(api\.camOwned\) \{/); expect(k).toMatch(/o\.dynamicFov !== false && !api\.camOwned/);
    expect(w).toMatch(/ctl\.camOwned = true; ctl\.pinned = true;/); expect(w).toMatch(/ctl\.camOwned = false; ctl\.pinned = false; if \(k\.lamp\)/); expect(w).toMatch(/nearSolids\(k,/); expect(w).toMatch(/smoothH/);
  });
  it("the jeep's and the truck's wheels stand clear under fenders that are the top half of a ring; at night a driven car lights the road", () => {
    const v = src("engine/src/31-vehicles.js"); expect(v).toMatch(/CylinderGeometry\(0\.56, 0\.56, 0\.4, 18, 1, true, 0, Math\.PI\)/); expect(v).toMatch(/wheel\(1\.0, 0\.46, 1\.22/); expect(v).toMatch(/wheel\(1\.12, 0\.5, 1\.6/);
    /* the fender's half ring is the upper half once laid along the axle */
    const f = new THREE.CylinderGeometry(0.56, 0.56, 0.4, 18, 1, true, 0, Math.PI).rotateZ(Math.PI / 2); f.computeBoundingBox(); expect(f.boundingBox!.min.y).toBeGreaterThan(-0.01);
    expect(src("engine/src/99999b-world-life.js")).toMatch(/new THREE\.SpotLight\("#fff1d0"/);
  });
  it("a blow leaves a thin trail of light that fades behind the blade, and sparks where it lands; the flat white crescent is gone", () => {
    const fp = src("engine/src/99991-first-play.js"); expect(fp).not.toMatch(/RingGeometry\(1\.1, 1\.9/); expect(fp).toMatch(/pkTrail\(scene/); expect(fp).toMatch(/stage\.hitStop\(0\.06, 0\.05\)/);
    const g: Record<string, unknown> = { THREE }; const make = new Function("THREE", `${src("engine/src/99990b-trail.js")}; return { pkTrail, pkSpark };`)(THREE) as { pkTrail: (s: THREE.Scene, o?: object) => { start: (a: object, y: number) => void; update: (dt: number) => void; mesh: THREE.Mesh }; pkSpark: (s: THREE.Scene, at: object) => { update: (dt: number) => boolean } };
    const sc = new THREE.Scene(), tr = make.pkTrail(sc); tr.start({ x: 0, y: 0, z: 0 }, 0); for (let i = 0; i < 6; i++) tr.update(1 / 60); expect(tr.mesh.visible).toBe(true);
    const P = tr.mesh.geometry.attributes.position as THREE.BufferAttribute; let w = 0; for (let i = 0; i < 6; i++) w = Math.max(w, Math.hypot(P.getX(i * 2) - P.getX(i * 2 + 1), P.getZ(i * 2) - P.getZ(i * 2 + 1))); expect(w).toBeLessThan(0.8); /* a ribbon, not a crescent two metres wide */
    for (let i = 0; i < 40; i++) tr.update(1 / 60); expect(tr.mesh.visible).toBe(false);
    const sp = make.pkSpark(sc, { x: 0, y: 1, z: 0 }); let alive = true, n = 0; while (alive && n < 60) { alive = sp.update(1 / 60); n++; } expect(n).toBeLessThan(20); void g;
  });
  it("a night reads: a bright cool moon, a lighter sky light and a lifted exposure; a life's night is 0.1, and a day can turn (env.cycle)", () => {
    const c = src("engine/src/33-cinema.js"); expect(c).toMatch(/o\.sun\.intensity = moon \? 1\.05 \* \(1 - k \/ 0\.3\) \+ 0\.3/); expect(c).toMatch(/o\.hemi\.intensity = 0\.5 \+ 0\.45 \* k/); expect(c).toMatch(/0\.25 \* U\.night\.value/);
    const w = src("engine/src/99999b-world-life.js"); expect(w).toMatch(/night: 0\.1 \}/); expect(w).toMatch(/env\.cycle > 0/); expect(w).toMatch(/stepDay\(dt\); stepCycle\(dt\);/);
  });
  it("pickups are drawn by what they are (a chest on the ground, a coin, a heart, a gem) on a soft ground ring; the beacon is a slim fading shaft with a small diamond", () => {
    const w = src("engine/src/99999b-world-life.js"), make = new Function("THREE", `${fn("engine/src/99999b-world-life.js", "pkwlMerge")}; ${fn("engine/src/99999b-world-life.js", "pkwlPickupShape")}; return pkwlPickupShape;`)(THREE) as (n: string, h?: boolean) => { geo: THREE.BufferGeometry; spin: boolean };
    const chest = make("treasure chest"), coin = make("gold doubloons"), gem = make("ship clues"), heart = make("rum", true);
    expect(chest.spin).toBe(false); expect(coin.spin).toBe(true); expect(heart.spin).toBe(true); expect(chest.geo.attributes.color).toBeTruthy(); chest.geo.computeBoundingBox(); expect(chest.geo.boundingBox!.max.x - chest.geo.boundingBox!.min.x).toBeLessThan(0.8); void gem;
    expect(w).toMatch(/PlaneGeometry\(0\.7, 26\)/); expect(w).toMatch(/OctahedronGeometry\(0\.22\)/); expect(w).not.toMatch(/CylinderGeometry\(0\.35, 0\.35, 40/); expect(src("engine/src/99991-first-play.js")).toMatch(/glow\(accent, hC \* 1\.1\)/);
  });
});
