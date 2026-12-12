// @ts-nocheck
/* FALFIG (1 Dec 2026): Tripo had no credit and the owner topped up fal. A test world makes its figures at fal and never asks Tripo: the
   hero by Hunyuan3D v3 from a nano-banana picture, other figures by Trellis, all rigged in house, and the kart drawn alone and made by Trellis.
   Normal worlds are unchanged. No real provider is called: fetch is mocked. */
import { describe, it, expect } from "vitest";
import { testEnv, testTierWanted, TEST_WORLD_USD } from "@/lib/assets/test-tier";
import { planAssets } from "@/lib/assets/plan";
import { pricesOf, makeUsd, TRIPO_USD } from "@/lib/visual/produce";
import { startFigure, pollModel, falFigures, FAL } from "@/lib/creation/fal3d";

const base = { FAL_KEY: "fal-test", PROMIS_ADMIN_EMAILS: "owner@example.com" };
const gens = [
  { id: "w-hero", kind3d: "character", hero: true },
  { id: "w-kit-kart-kart", kind3d: "vehicle" },
  { id: "w-kit-kart-racer", kind3d: "character" },
  ...["w-lolly", "w-gumdrop", "w-cane", "w-arch", "w-stand", "w-box"].map((id) => ({ id, kind3d: "prop" })),
];
function mockFal() { const calls: string[] = []; let n = 0; const f = async (url: string, init?: { method?: string }) => { calls.push(`${init?.method ?? "GET"} ${url}`);
    if (/tripo3d/.test(url)) throw new Error("Tripo must never be called in a test world");
    if (url.startsWith("https://queue.fal.run/")) { n++; return { ok: true, status: 200, json: async () => ({ request_id: `r${n}`, status_url: `https://fal.test/status/${n}`, response_url: `https://fal.test/response/${n}` }) }; }
    if (url.startsWith("https://fal.test/status/")) return { ok: true, json: async () => ({ status: "COMPLETED" }) };
    if (url.startsWith("https://fal.test/response/")) return { ok: true, json: async () => ({ images: [{ url: "https://fal.test/picture.png" }] }) };
    throw new Error("unexpected " + url); }; return { f, calls }; }

describe("FALFIG: test worlds make figures at fal", () => {
  it("the test tier asks fal for figures and turns Tripo's motion off; only an admin gets it", () => {
    const e = testEnv(base);
    expect(e.PROMIS_FIGURE_MAKER).toBe("fal"); expect(e.PROMIS_TRIPO_MOTION).toBe("off"); expect(falFigures(e)).toBe(true);
    expect(falFigures(base)).toBe(false);
    expect(testTierWanted({ account: { email: "someone@example.com" }, flag: true, env: base })).toBe(false);
    expect(testTierWanted({ account: { email: "owner@example.com" }, flag: true, env: base })).toBe(true);
  });

  it("the plan prices the hero at Hunyuan3D, other figures and the kart at Trellis, rigs in house, and stays under the test cap", () => {
    const ap = planAssets(gens, pricesOf(testEnv(base)), { targetUsd: TEST_WORLD_USD, noTripo: false, gameKit: "kart" }), L = (id) => ap.lines.find((l) => l.id === id);
    expect(L("w-hero")).toMatchObject({ how: "figure", model: 0.375, rig: 0 });
    expect(L("w-hero").usd).toBeCloseTo(0.415, 3);
    expect(L("w-kit-kart-kart")).toMatchObject({ how: "views", picture: 0.04, model: 0.02 });
    expect(L("w-kit-kart-racer")).toMatchObject({ how: "figure", model: 0.02, rig: 0 });
    expect(ap.sheet).not.toContain("w-kit-kart-kart");
    expect(ap.totalUsd).toBeLessThanOrEqual(TEST_WORLD_USD + 1e-9);
    expect(makeUsd("character", testEnv(base), "w-hero")).toBeCloseTo(0.415, 3);
    expect(makeUsd("character", testEnv(base), "w-kit-kart-racer")).toBeCloseTo(0.06, 3);
  });

  it("a normal world is planned as before (the hero by Tripo)", () => {
    const ap = planAssets(gens, pricesOf(base), { targetUsd: 1.2 }); expect(ap.lines.find((l) => l.id === "w-hero")?.model).toBeGreaterThanOrEqual(TRIPO_USD); /* CHAR-Q: Tripo's model plus its detailed texture */
  });

  it("the hero is drawn by nano-banana and made by Hunyuan3D, a foe by Trellis, and Tripo is never called", async () => {
    const e = testEnv(base);
    for (const [g, app, prov] of [[{ provider: "tripoV31", hero: true }, FAL.hunyuan3d, "hunyuan3d"], [{ provider: "tripoV31" }, FAL.trellis, "trellis"]]) {
      const { f, calls } = mockFal();
      const s = await startFigure(g, "a hero", "", e, f); expect(s.job.startsWith("falfig|")).toBe(true);
      expect(calls.some((c) => c.includes("queue.fal.run/fal-ai/nano-banana"))).toBe(true);
      const p = await pollModel(s.job, e, f); expect(p.done).toBe(false); expect(p.provider).toBe(prov);
      expect(calls.some((c) => c.includes(`queue.fal.run/${app}`))).toBe(true);
      expect(calls.some((c) => /tripo3d/.test(c))).toBe(false);
    }
  });
});
