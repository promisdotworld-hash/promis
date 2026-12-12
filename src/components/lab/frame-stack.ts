/* Fixer 6: the running world never blinks. A new version of the world (or the same world opened again) loads in a second frame that stays
   invisible until it says it has drawn its land; only then does it fade in over the old one, which is let go after the fade. Before this,
   each new version remounted the frame, so the screen showed the Lab's dark backdrop, then the bare staging stage (grey sky over green),
   then the world, again and again while a world was made (owner's recording of 29 Nov, frames 120 to 156). */
export type FrameLayer = { key: string; doc: string; shown: boolean; born: number; shownAt?: number };
export const FADE_MS = 450, HOLD_MAX_MS = 6000;

/** A new document for the frame: the first one shows at once, a later one waits hidden on top until it is ready. */
export function stackDoc(layers: FrameLayer[], key: string, doc: string, now: number): FrameLayer[] {
  if (!doc) return layers;
  const top = layers[layers.length - 1];
  if (top && top.key === key) return layers;
  const visible = layers.filter((l) => l.shown);
  const fresh: FrameLayer = { key, doc, shown: visible.length === 0, born: now, shownAt: visible.length === 0 ? now : undefined };
  /* only the newest shown layer is kept under a waiting one: a third version arriving while one waits replaces the waiting one */
  const keep = visible.length ? [visible[visible.length - 1]] : [];
  return [...keep, fresh];
}
/** A message from a frame: true when it means the world in it has drawn something of its own. */
export function saysReady(data: unknown): boolean {
  const d = data as { type?: string; event?: string } | null;
  if (!d || typeof d !== "object") return false;
  if (d.type === "promis-world-ready" || d.type === "promis-first-minute" || d.type === "promis-composer-ready") return true;
  return d.type === "promis-construct" && ["WORLD_INITIALIZED", "CREATE_TERRAIN_CHUNK", "SPECTATOR_READY", "CONSTRUCTION_DONE"].includes(String(d.event));
}
/** The waiting layer with this key has drawn: it is shown (it fades in over the one below). */
export function stackReady(layers: FrameLayer[], key: string, now: number): FrameLayer[] {
  return layers.map((l) => (l.key === key && !l.shown ? { ...l, shown: true, shownAt: now } : l));
}
/** Time passes: a layer that never says it is ready is shown after HOLD_MAX_MS; layers under a shown one are let go once it has faded in. */
export function stackTick(layers: FrameLayer[], now: number): FrameLayer[] {
  let out = layers.map((l) => (!l.shown && now - l.born >= HOLD_MAX_MS ? { ...l, shown: true, shownAt: now } : l));
  const top = [...out].reverse().find((l) => l.shown);
  if (top && top.shownAt !== undefined && now - top.shownAt >= FADE_MS) out = out.filter((l) => l === top || out.indexOf(l) > out.indexOf(top));
  return out;
}
/** What the screen shows: true when some layer is opaque (the Lab's backdrop is never seen between two worlds). */
export const covered = (layers: FrameLayer[]): boolean => layers.length === 0 || layers.some((l) => l.shown);
