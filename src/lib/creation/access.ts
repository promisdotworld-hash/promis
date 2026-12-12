import { getSettings } from "@/lib/settings";
import { isAdmin } from "@/lib/usage";
/** The Creation Director is behind the "creation" switch in /admin: off, the Promis team only, or every account. Rolling back is switching it off. */
export async function creationOpen(): Promise<{ ok: boolean; why?: string }> {
  const s = await getSettings(); if (s.creation === "all") return { ok: true }; if (s.creation === "off") return { ok: false, why: "The Creation Director is switched off." };
  return (await isAdmin()).ok ? { ok: true } : { ok: false, why: "The Creation Director is open to the Promis team only for now." };
}
