/* Made models are kept light: Tripo is asked for a face_limit by what is made (things 12k, figures 20k, the hero 30k), also when a figure's
   model is started later from its picture. Mocked fetch, no live calls. */
import { describe, it, expect } from "vitest";
import { startModelFromWords, startModel, startFigure, pollModel, FACES } from "@/lib/creation/fal3d";

const mock = () => { const bodies: { url: string; body: Record<string, unknown> }[] = []; const j = (x: unknown) => new Response(JSON.stringify(x), { status: 200, headers: { "content-type": "application/json" } });
  const f = (async (url: string, init?: RequestInit) => { const u = String(url); if (init?.method === "POST" && typeof init.body === "string") bodies.push({ url: u, body: JSON.parse(init.body) });
    if (u.endsWith("/files")) return j({ code: 0, data: { file_token: "ft" } }); if (u.includes("/generation/")) return j({ code: 0, data: { task_id: `t${bodies.length}` } });
    if (u.includes("/tasks/")) return j({ code: 0, data: { status: "success", output: { generated_image_url: "https://img.test/p.png" } } }); return new Response(new Uint8Array([1, 2, 3])); }) as typeof fetch;
  return { f, bodies }; };
const env = { TRIPO_API_KEY: "test" } as never;

describe("Tripo face_limit", () => {
  it("a thing or a building from words: 12k", async () => { const m = mock(); await startModelFromWords({ provider: "tripoV31" }, "a barrel", env, m.f); expect(m.bodies[0].body.face_limit).toBe(FACES.thing); expect(FACES.thing).toBe(12000); });
  it("a figure from a picture: 40k; the hero: 60k (CHAR-Q: the showcase heroes were made at 40k to 80k)", async () => { const m = mock(); await startModel({ provider: "tripoV31", figure: true }, "https://img.test/a.png", env, m.f); await startModel({ provider: "tripoV31", hero: true }, "https://img.test/a.png", env, m.f);
    expect(m.bodies.filter((b) => b.url.endsWith("/image-to-model")).map((b) => b.body.face_limit)).toEqual([40000, 60000]); });
  it("the hero drawn first, then made from the picture, keeps 30k", async () => { const m = mock(); const s = await startFigure({ provider: "tripoV31", hero: true }, "a hero", "a hero", env, m.f); expect(s.picture).toBe(true);
    const p = await pollModel(s.job, env, m.f); expect(p.done).toBe(false); expect(m.bodies.find((b) => b.url.endsWith("/image-to-model"))!.body.face_limit).toBe(60000); });
  it("an old picture job without faces makes a figure at 20k", async () => { const m = mock(); await pollModel(`tripoimg|t9|tripoV31|${Buffer.from("a cat").toString("base64url")}`, env, m.f); expect(m.bodies.find((b) => b.url.endsWith("/image-to-model"))!.body.face_limit).toBe(40000); });
});
