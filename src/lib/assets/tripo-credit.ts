/**
 * LIVE-FIX 4: Tripo out of credit, known once for every job. When Tripo answers that it has no credit, that is remembered for a few hours,
 * so the next plan does not set the hero's (or a foe's) Tripo money aside for a model that cannot be made: the money goes to the kit's own
 * things on the sheet, and the figure is played by one of Promis's own until Tripo has credit again. PROMIS_TRIPO_CREDIT=out says so by hand,
 * =ok ignores what was remembered.
 */
import { store } from "@/lib/store";
type Env = Record<string, string | undefined>;
const KEY = "providers/tripo-credit";
export const TRIPO_OUT_HOURS = 6;
/** Whether an error from Tripo says it has no credit (or no balance) left. */
export const noCredit = (message: string | null | undefined) => /enough credit|no credit|insufficient (credit|balance|funds)|out of credit|credit (is )?(exhausted|insufficient)|balance (is )?(too low|insufficient)/i.test(String(message ?? ""));
/** Remembers that Tripo has no credit, when the error says so. Never throws. */
export async function noteTripoError(message: string | null | undefined, now = Date.now()): Promise<boolean> { if (!noCredit(message)) return false; await store.putDoc(KEY, { at: now, why: String(message).slice(0, 200) }).catch(() => {}); return true; }
/** Whether Tripo is known to be out of credit now. */
export async function tripoOut(env: Env = process.env, now = Date.now()): Promise<boolean> {
  if (env.PROMIS_TRIPO_CREDIT === "out") return true; if (env.PROMIS_TRIPO_CREDIT === "ok") return false;
  const d = await store.getDoc<{ at?: number }>(KEY).catch(() => null); return !!d?.at && now - d.at < TRIPO_OUT_HOURS * 3600e3; }
/** Forgets it (a model was made by Tripo again). */
export async function tripoBack(): Promise<void> { const d = await store.getDoc<{ at?: number }>(KEY).catch(() => null); if (d?.at) await store.putDoc(KEY, { at: 0 }).catch(() => {}); }
