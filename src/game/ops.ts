import { z } from "zod";
import { Entity, GameSpec, parseSpec, type GameSpec as Spec } from "./spec";

/**
 * Changes to a game are small, typed operations on its spec, never a rewrite of the whole game.
 * Each operation is applied on its own and kept only if the spec is still valid afterwards, so one bad
 * instruction cannot break the systems the creator did not ask to change.
 */
export const Op = z.discriminatedUnion("op", [
  z.object({ op: z.literal("set"), path: z.string().max(80), value: z.unknown() }),
  z.object({ op: z.literal("add_entity"), entity: z.record(z.unknown()) }),
  z.object({ op: z.literal("update_entity"), id: z.string().max(40), changes: z.record(z.unknown()) }),
  z.object({ op: z.literal("remove_entity"), id: z.string().max(40) }),
  z.object({ op: z.literal("add_upgrade"), upgrade: z.record(z.unknown()) }),
  z.object({ op: z.literal("remove_upgrade"), id: z.string().max(40) }),
  z.object({ op: z.literal("add_ability"), ability: z.record(z.unknown()) }),
  z.object({ op: z.literal("remove_ability"), kind: z.string().max(20) }),
]);
export type Op = z.infer<typeof Op>;
export interface Applied { op: Op; ok: boolean; note: string }

/** Paths a "set" may touch. Whole sections can be replaced only through their own fields. */
const SETTABLE = /^(meta\.(title|tagline|seed)|mode|orientation|world\.(width|height|motif|layout|background|ground|accent|decor|gravity|obstacles\.(count|size|shape(\.(kind|color|accent|eyes))?))|player\.(name|size|speed|jump|health|start|shape(\.(kind|color|accent|eyes))?)|rules\.(goal|target|timeLimit|lives|scoreLabel|currency|difficultyRamp|bossEvery)|progression\.levels|ui\.(hud|font|startText|winText|loseText)|controls\.touch|audio\.(music|sfx)|monetization\.(rewarded|interstitial)|multiplayer\.(mode|maxPlayers))$/;

function setPath(obj: Record<string, unknown>, path: string, value: unknown) {
  const keys = path.split(".");
  let cur: Record<string, unknown> = obj;
  for (const k of keys.slice(0, -1)) { if (typeof cur[k] !== "object" || cur[k] === null) cur[k] = {}; cur = cur[k] as Record<string, unknown>; }
  cur[keys[keys.length - 1]] = value;
}
const getPath = (obj: unknown, path: string) => path.split(".").reduce<unknown>((o, k) => (o && typeof o === "object" ? (o as Record<string, unknown>)[k] : undefined), obj);

function applyOne(spec: Spec, op: Op): { next: Spec; note: string } {
  const s = structuredClone(spec) as unknown as Record<string, unknown> & Spec;
  switch (op.op) {
    case "set": {
      if (!SETTABLE.test(op.path)) throw new Error(`"${op.path}" cannot be changed directly`);
      const before = JSON.stringify(getPath(s, op.path));
      setPath(s, op.path, op.value);
      const next = parseSpec(s);
      const after = JSON.stringify(getPath(next, op.path));
      if (after === before) throw new Error(`"${op.path}" did not change (the value was out of range or the same)`);
      return { next, note: `${op.path} = ${after.slice(0, 60)}` };
    }
    case "add_entity": {
      const e = Entity.safeParse(op.entity); if (!e.success) throw new Error("the new object was not valid");
      if (s.entities.length >= 16) throw new Error("a game can hold 16 kinds of objects");
      let id = e.data.id, i = 2; while (s.entities.some((x) => x.id === id)) id = `${e.data.id}_${i++}`;
      s.entities.push({ ...e.data, id });
      return { next: parseSpec(s), note: `added ${e.data.name}` };
    }
    case "update_entity": {
      const i = s.entities.findIndex((x) => x.id === op.id); if (i < 0) throw new Error(`no object called "${op.id}"`);
      const merged = { ...s.entities[i], ...op.changes, id: s.entities[i].id, shape: { ...s.entities[i].shape, ...((op.changes.shape as object) ?? {}) } };
      const e = Entity.safeParse(merged); if (!e.success) throw new Error("the change made the object invalid");
      s.entities[i] = e.data;
      return { next: parseSpec(s), note: `changed ${e.data.name}` };
    }
    case "remove_entity": {
      const before = s.entities.length; s.entities = s.entities.filter((x) => x.id !== op.id);
      if (s.entities.length === before) throw new Error(`no object called "${op.id}"`);
      return { next: parseSpec(s), note: `removed ${op.id}` };
    }
    case "add_upgrade": {
      if (s.progression.upgrades.length >= 8) throw new Error("a game can hold 8 upgrades");
      s.progression.upgrades.push(op.upgrade as never);
      const next = parseSpec(s); if (next.progression.upgrades.length !== s.progression.upgrades.length) throw new Error("the upgrade was not valid");
      return { next, note: `added upgrade ${next.progression.upgrades.at(-1)!.name}` };
    }
    case "remove_upgrade": { s.progression.upgrades = s.progression.upgrades.filter((u) => u.id !== op.id); return { next: parseSpec(s), note: `removed upgrade ${op.id}` }; }
    case "add_ability": {
      const kind = (op.ability as { kind?: string }).kind;
      s.player.abilities = s.player.abilities.filter((a) => a.kind !== kind);
      s.player.abilities.push(op.ability as never);
      const next = parseSpec(s); if (!next.player.abilities.some((a) => a.kind === kind)) throw new Error("the ability was not valid");
      return { next, note: `player can now ${kind?.replace("_", " ")}` };
    }
    case "remove_ability": { s.player.abilities = s.player.abilities.filter((a) => a.kind !== op.kind); return { next: parseSpec(s), note: `removed ${op.kind}` }; }
  }
}

export function applyOps(spec: Spec, raw: unknown[]): { spec: Spec; applied: Applied[] } {
  let cur = parseSpec(spec);
  const applied: Applied[] = [];
  for (const r of raw.slice(0, 40)) {
    const p = Op.safeParse(r);
    if (!p.success) { applied.push({ op: r as Op, ok: false, note: "not a valid change" }); continue; }
    try { const { next, note } = applyOne(cur, p.data); GameSpec.parse(next); cur = next; applied.push({ op: p.data, ok: true, note }); }
    catch (e) { applied.push({ op: p.data, ok: false, note: (e as Error).message }); }
  }
  return { spec: cur, applied };
}
