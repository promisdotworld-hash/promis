import crypto from "node:crypto";
import { store } from "./store";

/**
 * Secrets vault. A project's API keys are encrypted at rest (AES-256-GCM, a fresh nonce per value) and are only ever
 * decrypted on the server at the moment a request needs them. No route returns a stored value: the Lab sees names and the last four characters.
 */
export interface SecretInfo { name: string; last4: string; updatedAt: string }
type Stored = { iv: string; tag: string; data: string; last4: string; updatedAt: string };
type Doc = Record<string, Stored>;
export const SECRET_NAME = /^[A-Z][A-Z0-9_]{1,39}$/;
const MAX_SECRETS = 20, MAX_VALUE = 4000;

/** The vault key. A dedicated PROMIS_VAULT_KEY is preferred; otherwise it is derived from the session secret, so the vault works on any deployment that has accounts. */
function key(): Buffer | null {
  const master = process.env.PROMIS_VAULT_KEY || process.env.PROMIS_SESSION_SECRET || (process.env.NODE_ENV !== "production" ? "dev-only-secret-not-for-production" : "");
  return master ? crypto.createHash("sha256").update(`promis-vault:v1:${master}`).digest() : null;
}
export const vaultAvailable = () => !!key();
const docKey = (projectId: string) => { if (!/^[a-z0-9_]{6,48}$/.test(projectId)) throw new Error("invalid id"); return `vault/${projectId}.json`; };

function seal(value: string, aad: string): Omit<Stored, "last4" | "updatedAt"> {
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv("aes-256-gcm", key()!, iv);
  c.setAAD(Buffer.from(aad)); // binds the ciphertext to its project and name: it cannot be moved to another slot
  const data = Buffer.concat([c.update(value, "utf8"), c.final()]);
  return { iv: iv.toString("base64"), tag: c.getAuthTag().toString("base64"), data: data.toString("base64") };
}
function open(s: Stored, aad: string): string | null {
  try {
    const d = crypto.createDecipheriv("aes-256-gcm", key()!, Buffer.from(s.iv, "base64"));
    d.setAAD(Buffer.from(aad)); d.setAuthTag(Buffer.from(s.tag, "base64"));
    return Buffer.concat([d.update(Buffer.from(s.data, "base64")), d.final()]).toString("utf8");
  } catch { return null; }
}

export const vault = {
  async list(projectId: string): Promise<SecretInfo[]> {
    const doc = (await store.getDoc<Doc>(docKey(projectId))) ?? {};
    return Object.entries(doc).map(([name, s]) => ({ name, last4: s.last4, updatedAt: s.updatedAt })).sort((a, b) => a.name.localeCompare(b.name));
  },
  async set(projectId: string, name: string, value: string): Promise<{ ok: true } | { ok: false; error: string }> {
    if (!vaultAvailable()) return { ok: false, error: "The vault is not configured on this deployment." };
    if (!SECRET_NAME.test(name)) return { ok: false, error: "Use capital letters, numbers and underscores, like OPENAI_API_KEY." };
    const v = value.trim();
    if (v.length < 8 || v.length > MAX_VALUE) return { ok: false, error: "That does not look like a key." };
    let problem: string | null = null;
    await store.mutateDoc<Doc>(docKey(projectId), (cur) => {
      const doc = cur ?? {};
      if (!doc[name] && Object.keys(doc).length >= MAX_SECRETS) { problem = `A project can hold ${MAX_SECRETS} secrets.`; return null; }
      doc[name] = { ...seal(v, `${projectId}:${name}`), last4: v.slice(-4), updatedAt: new Date().toISOString() };
      return doc;
    });
    return problem ? { ok: false, error: problem } : { ok: true };
  },
  async remove(projectId: string, name: string) { await store.mutateDoc<Doc>(docKey(projectId), (cur) => { if (!cur?.[name]) return null; delete cur[name]; return cur; }); },
  /** Server side only. Never pass the result to a response. */
  async reveal(projectId: string, name: string): Promise<string | null> {
    const s = (await store.getDoc<Doc>(docKey(projectId)))?.[name];
    return s && vaultAvailable() ? open(s, `${projectId}:${name}`) : null;
  },
};
