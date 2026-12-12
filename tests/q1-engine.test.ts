// @ts-nocheck
// Front Q, round 1: the first-minute checks the engine runs on what it drew, before the loader lifts. Fails on the old engine (no report).
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { loadEngine } from "./harness/engine-env.mjs";
import { worldBrief } from "@/lib/creation/vision";
import { firstMinuteGate } from "@/lib/quality/first-minute";
import { planFor } from "./harness/see-world";

type AnyBp = Record<string, any>;
const canyon = JSON.parse(readFileSync("tests/fixtures/live-canyon-vision.json", "utf8")), brief = worldBrief(canyon.message, canyon.vision);
const quiet = async <T,>(f: () => Promise<T>) => { const w0 = console.warn, e0 = console.error; console.warn = () => {}; console.error = () => {}; try { return await f(); } finally { console.warn = w0; console.error = e0; } };

describe("front Q: the engine's first-minute checks on the drawn world", () => {
  it("a built world carries its report before it is shown, with the place's sound chosen by the gate", async () => {
    const bp = firstMinuteGate(JSON.parse(JSON.stringify(planFor(brief).bp)), brief).bp as AnyBp;
    const E: any = await loadEngine(), w: any = await quiet(() => E.kit.blueprintWorld(bp, {}));
    const rep = w.firstMinute(); expect(rep).toBeTruthy(); expect(rep.at).toBe("built");
    for (const k of ["size", "facade", "cards", "water", "swim"]) expect(rep.checks[k]).toBeTruthy();
    expect(w.ambience && w.ambience.kind).toBe("river");
  }, 120000);
  it("a crate drawn four metres tall is brought to its size, uniformly; a house drawn as a flat facade stands as a plain block", async () => {
    const bp = JSON.parse(JSON.stringify(planFor("a medieval market town by a river").bp)) as AnyBp;
    const E: any = await loadEngine(), w: any = await quiet(() => E.kit.blueprintWorld(bp, {}));
    const house = bp.structures.find((s: AnyBp) => /house|cottage|home|hut|inn|shop|hall/.test(`${s.kind} ${s.family} ${s.role ?? ""} ${s.note ?? ""}`) && w.objects.get(s.id));
    expect(house).toBeTruthy(); const old = w.objects.get(house.id), card = new THREE.Mesh(new THREE.BoxGeometry(8, 7, 1.2), new THREE.MeshStandardMaterial()); card.position.copy(old.position); old.parent.remove(old); w.scene.add(card); w.objects.set(house.id, card);
    const crate = { id: "q-crate", kind: "prop", family: "crate", x: bp.spawn.x + 6, z: bp.spawn.z + 6, provenance: "t", asset: { route: "none" } }; bp.props.push(crate); const box = new THREE.Mesh(new THREE.BoxGeometry(4, 4, 4), new THREE.MeshStandardMaterial()); box.position.set(crate.x, 2, crate.z); w.scene.add(box); w.objects.set("q-crate", box);
    const rep = w.firstMinuteCheck({});
    expect(rep.checks.facade.pass).toBe(false); expect(w.objects.get(house.id).userData.massing).toBe(true);
    expect(rep.checks.size.pass).toBe(false); const s = new THREE.Vector3(); new THREE.Box3().setFromObject(w.objects.get("q-crate")).getSize(s); expect(s.y).toBeLessThanOrEqual(1.41); expect(Math.abs(s.x - s.y)).toBeLessThan(0.01);
    const again = w.firstMinuteCheck({}); expect(again.checks.facade.pass).toBe(true); expect(again.checks.size.pass).toBe(true);
  }, 120000);
  it("over the first frames the watch sees a hero whose body is stretched", async () => {
    const bp = planFor("a desert canyon with a river").bp as AnyBp, E: any = await loadEngine(), w: any = await quiet(() => E.kit.blueprintWorld(bp, {}));
    const done = new Promise<any>((r) => w.firstMinuteWatch({ frames: 40 }, r)); setTimeout(() => { const g = w.hero && w.hero.group; if (g) g.scale.y *= 1.4; }, 5);
    const rep = await done; expect(rep.checks.body.pass).toBe(false); expect(rep.checks.body.faults[0]).toMatch(/height changed/);
  }, 120000);
});
