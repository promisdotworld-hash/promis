/** What a person may read when something did not work: never a provider's name, an address, an account's state or a raw error. Promis is
    one product to the person using it; which service sits under a step is ours to know (the admin logs keep the raw text). */
const PROVIDERS = /\b(tripo(3d)?|fal(\.ai)?|anthropic|claude|openai|chatgpt|gpt-?[0-9a-z.]*|gemini|world ?labs|marble|meshy|hunyuan|trellis|replicate|elevenlabs|stability|midjourney|runway|vercel|neon|upstash|supabase)\b/gi;
export function publicError(msg: string | undefined | null): string {
  const m = String(msg ?? "").trim(); if (!m) return "a step did not finish";
  if (/balance|credit|billing|quota|locked|exhausted|payment|top it up|insufficient|rate.?limit|429|401|403|api key|unauthori[sz]ed/i.test(m)) return "a service Promis uses is busy right now";
  if (/timed? ?out|too long|deadline|aborted/i.test(m)) return "it took too long";
  const clean = m.replace(/https?:\/\/\S+/g, "").replace(/\b[\w.-]+\.(ai|com|io|dev|net|org)\b\S*/gi, "").replace(PROVIDERS, "a service").replace(/\s{2,}/g, " ").trim();
  return clean.length > 200 ? `${clean.slice(0, 197).trimEnd()}...` : clean || "a step did not finish";
}

/** A line any person may read (a build log, a chat answer): the same text with no provider's name, address or account state in it. */
export function scrubProviders(t: string): string { return String(t ?? "").replace(/https?:\/\/\S+/g, "").replace(/\b(the )?(AI|model) provider\b/gi, "a part of Promis").replace(/\b(invalid )?x-api-key\b|\b(invalid )?api[ -]?key\b/gi, "access").replace(/\bthe AI's\b/g, "Promis's").replace(/\bthe AI\b/g, "Promis").replace(/\b(40[13]|429|5\d\d)\b ?/g, "").replace(/\b(insufficient|exhausted) (credit|balance)\b|\bno balance left\b|\btop (it )?up\b[^.;)]*/gi, "a service was busy").replace(PROVIDERS, "Promis").replace(/\s{2,}/g, " ").trim(); }
