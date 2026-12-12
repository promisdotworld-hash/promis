/* A stand-in for Tripo's text to model (Promis does not use fal any more): every model is asked for, made at once, and served as the given file. */
export function tripoMock(u: string, init: RequestInit | undefined, glb: Uint8Array | Buffer, seen: string[] = []): Response | null {
  const j = (v: unknown) => new Response(JSON.stringify(v), { status: 200, headers: { "content-type": "application/json" } });
  if (u.endsWith("/v3/generation/text-to-model") && init?.method === "POST") { seen.push(String(init.body ?? "")); return j({ code: 0, data: { task_id: `tw${seen.length}` } }); }
  if (/\/v3\/tasks\/tw\d+$/.test(u)) return j({ code: 0, data: { status: "success", output: { model_url: "https://cdn.tripo.test/m.glb" } } });
  if (u === "https://cdn.tripo.test/m.glb") return new Response(new Uint8Array(glb));
  return null;
}
