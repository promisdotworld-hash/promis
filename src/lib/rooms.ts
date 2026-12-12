import { store } from "./store";

/**
 * Game rooms: the meeting point for players of one published game.
 * The server never carries the game itself. It keeps who is in a room and passes the few connection messages
 * two browsers need to reach each other directly (WebRTC). After that the players talk peer to peer.
 * A room that fills up continues in the next one (world, world-2, world-3).
 */
export interface RoomDoc { peers: Record<string, { name: string; t: number }>; msgs: { to: string; from: string; d: string; t: number }[] }
export interface RoomRequest { room?: unknown; id?: unknown; name?: unknown; max?: unknown; send?: unknown; leave?: unknown }
const ALIVE = 30_000, KEEP = 40_000, MAX_MSGS = 300, MAX_SDP = 12_000, SHARDS = 30;
const ID = /^[a-f0-9]{12}$/, ROOM = /^[a-z0-9-]{1,24}$/;
const clean = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, max) : "");

/** One step for one player: stay present, hand over outgoing messages, take the ones waiting. Pure, so it can be tested. */
export function roomStep(doc: RoomDoc | null, me: { id: string; name: string }, send: { to: string; d: string }[], now: number, leave = false): { doc: RoomDoc; peers: { id: string; name: string }[]; msgs: { from: string; d: string }[] } {
  const peers: RoomDoc["peers"] = {}; for (const [k, v] of Object.entries(doc?.peers ?? {})) if (now - v.t < ALIVE && k !== me.id) peers[k] = v;
  let msgs = (doc?.msgs ?? []).filter((m) => now - m.t < KEEP);
  const mine = msgs.filter((m) => m.to === me.id); msgs = msgs.filter((m) => m.to !== me.id);
  if (leave) return { doc: { peers, msgs: msgs.filter((m) => m.from !== me.id) }, peers: [], msgs: [] };
  for (const s of send) if (peers[s.to]) msgs.push({ to: s.to, from: me.id, d: s.d, t: now });
  peers[me.id] = { name: me.name, t: now };
  return { doc: { peers, msgs: msgs.slice(-MAX_MSGS) }, peers: Object.entries(peers).filter(([k]) => k !== me.id).map(([id, v]) => ({ id, name: v.name })), msgs: mine.map((m) => ({ from: m.from, d: m.d })) };
}

/** The room of an engine world: its first place is "world", the next ones "place2", "place3" (the same names the engine asks for: pksRoom). Rooms are kept apart per project by the server, never by the name. */
export const worldRoom = (place = 1) => { const n = Math.max(1, Math.min(99, Math.floor(+place || 1))); return n === 1 ? "world" : `place${n}`; };
/** Whether a room name is an engine world's (with its continuations when one fills up: world-2, place3-4). */
export const isWorldRoom = (room: unknown) => typeof room === "string" && /^(world|place([2-9]|[1-9]\d))(-\d{1,2})?$/.test(room);
const key = (projectId: string, room: string) => `rooms/${projectId.replace(/[^a-zA-Z0-9_-]/g, "")}/${room}.json`;
export async function roomCall(projectId: string, body: RoomRequest): Promise<{ status: number; body: Record<string, unknown> }> {
  const id = clean(body.id, 12), base = clean(body.room, 24).toLowerCase(), name = clean(body.name, 24) || "Player";
  if (!ID.test(id) || !ROOM.test(base)) return { status: 400, body: { error: "Invalid room request" } };
  const max = Math.min(12, Math.max(2, Number(body.max) || 8)), now = Date.now();
  const send = (Array.isArray(body.send) ? body.send : []).slice(0, 12).map((s) => ({ to: clean((s as { to?: unknown })?.to, 12), d: typeof (s as { d?: unknown })?.d === "string" ? ((s as { d: string }).d) : "" })).filter((s) => ID.test(s.to) && s.d.length > 0 && s.d.length <= MAX_SDP);
  if (body.leave) { await store.mutateDoc<RoomDoc>(key(projectId, base), (d) => (d ? roomStep(d, { id, name }, [], now, true).doc : null)).catch(() => null); return { status: 200, body: { ok: true } }; }
  // The room asked for, or the first of its continuations with a free place (a player who is already inside stays where they are).
  const root = base.replace(/-\d+$/, "");
  for (let i = 0; i < SHARDS; i++) {
    const room = i === 0 ? base : `${root}-${i + 1}`; if (i > 0 && room === base) continue; if (!ROOM.test(room)) break;
    let out: ReturnType<typeof roomStep> | null = null;
    await store.mutateDoc<RoomDoc>(key(projectId, room), (d) => {
      const live = Object.entries(d?.peers ?? {}).filter(([k, v]) => now - v.t < ALIVE && k !== id).length;
      if (live >= max && !d?.peers?.[id]) return null; // full: leave it untouched and try the next one
      out = roomStep(d, { id, name }, send, now); return out.doc;
    });
    if (out) { const r = out as ReturnType<typeof roomStep>; return { status: 200, body: { room, peers: r.peers, msgs: r.msgs } }; }
  }
  return { status: 503, body: { error: "Every room is full right now" } };
}
