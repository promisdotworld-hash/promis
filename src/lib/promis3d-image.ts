import { referencePrompt, STYLES, type Kind } from "@/lib/promis3d-style";

/** Draws the reference image for one object from a description. The key stays on the server. */
export const imageStatus = (env: Record<string, string | undefined> = process.env) => ({ connected: !!env.OPENAI_API_KEY, model: env.PROMIS_IMAGE_MODEL || "gpt-image-2.5-flare" });
export async function drawReference(subject: string, kind: Kind, o: { style?: string; env?: Record<string, string | undefined>; fetcher?: typeof fetch } = {}): Promise<{ ok: true; base64: string; mime: "image/png"; prompt: string; usage: { input: number; output: number } | null } | { ok: false; status: number; error: string }> {
  const env = o.env ?? process.env, st = imageStatus(env), style = STYLES[o.style ?? "dark-magic"];
  if (!st.connected) return { ok: false, status: 503, error: "Drawing from a description is not connected. Missing: OPENAI_API_KEY." };
  if (!style) return { ok: false, status: 400, error: "There is no style with that name." };
  if (subject.trim().length < 3) return { ok: false, status: 400, error: "Describe the object in a few words." };
  const prompt = referencePrompt(subject, kind, style);
  let r: Response;
  try { r = await (o.fetcher ?? fetch)("https://api.openai.com/v1/images/generations", { method: "POST", headers: { authorization: `Bearer ${env.OPENAI_API_KEY}`, "content-type": "application/json" }, body: JSON.stringify({ model: st.model, prompt, size: "1024x1024", quality: "medium", background: "transparent", output_format: "png", n: 1 }) }); }
  catch { return { ok: false, status: 502, error: "The image model could not be reached." }; }
  const j = (await r.json().catch(() => null)) as { data?: { b64_json?: string }[]; usage?: { input_tokens?: number; output_tokens?: number }; error?: { message?: string; code?: string } } | null;
  if (!r.ok || !j?.data?.[0]?.b64_json) return { ok: false, status: r.status === 400 ? 400 : 502, error: j?.error?.code === "moderation_blocked" || j?.error?.code === "content_policy_violation" ? "The image model would not draw that. Try describing it differently." : "The image model did not return an image." };
  return { ok: true, base64: j.data[0].b64_json, mime: "image/png", prompt, usage: j.usage ? { input: j.usage.input_tokens ?? 0, output: j.usage.output_tokens ?? 0 } : null };
}
