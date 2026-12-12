import { NextResponse } from "next/server";
import { store } from "@/lib/store";
import { isAdmin } from "@/lib/usage";
import { currentAccount } from "@/lib/accounts";

export const dynamic = "force-dynamic";
/* What crashed in a page, kept so it can be fixed: the last 100 errors, each short, with where and when. Nothing personal but the account id. */
const KEY = "ops/client-errors.json", MAX = 100;
type Entry = { at: string; path: string; message: string; stack: string; digest?: string; account?: string };
const cut = (v: unknown, n: number) => String(v ?? "").replace(/[\u0000-\u001f]+/g, " ").slice(0, n);

export async function POST(req: Request) {
  const len = Number(req.headers.get("content-length") || 0); if (len > 8000) return NextResponse.json({ ok: false }, { status: 413 });
  let b: Record<string, unknown> = {}; try { b = (await req.json()) as Record<string, unknown>; } catch { return NextResponse.json({ ok: false }, { status: 400 }); }
  const acc = await currentAccount().catch(() => null);
  const e: Entry = { at: new Date().toISOString(), path: cut(b.path, 160), message: cut(b.message, 400), stack: cut(b.stack, 2400), ...(b.digest ? { digest: cut(b.digest, 60) } : {}), ...(acc ? { account: acc.id } : {}) };
  if (!e.message) return NextResponse.json({ ok: false }, { status: 400 });
  console.warn(`[client-error] ${e.path} ${e.message} | ${e.stack.slice(0, 300)}`);
  const list = ((await store.getDoc<Entry[]>(KEY).catch(() => null)) ?? []).slice(-(MAX - 1)); list.push(e); await store.putDoc(KEY, list).catch(() => {});
  return NextResponse.json({ ok: true });
}
export async function GET() {
  if (!(await isAdmin()).ok) return NextResponse.json({ error: "not allowed" }, { status: 403 });
  return NextResponse.json({ errors: ((await store.getDoc<Entry[]>(KEY).catch(() => null)) ?? []).slice(-30).reverse() });
}
