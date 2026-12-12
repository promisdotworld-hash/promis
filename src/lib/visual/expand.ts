import { growFormat, landAt } from "./format";
import type { Blueprint } from "./blueprint";

/** The widths a world grows through, each "larger" one step: Kaizen's valley is the last. */
export const WORLD_SIZES = [240, 384, 614, 900] as const;
export const nextSize = (size: number) => WORLD_SIZES.find((w) => w > size * 1.25) ?? 900;

/**
 * A world made larger, never made again: everything it has stays where it is (its places, buildings, plants, paths, water, its hero and its
 * first play, its look and colours), and the new plan, made for the larger land, only adds what lies beyond it. The sea and the far
 * mountains move out with the edge; a lake, a pond or a river of the old world stays.
 */
export function expandWorld(old: Blueprint, fresh: Blueprint): { bp: Blueprint; added: { structures: number; props: number; plants: number; regions: number } } {
  const size = Math.max(old.size, fresh.size), F0 = old.terrain.format, grown = F0 ? growFormat(F0, old.size / 2, size / 2, old.seed) : null;
  const r0 = (old.size / 2) * 1.04, tag = `x${(old.n ?? 1) + 1}-`, out = (x: number, z: number) => grown ? !landAt(F0!, old.size / 2, x, z) && landAt(grown.f, size / 2, x, z) && Math.hypot(x, z) > 8 : Math.hypot(x, z) > r0;
  /* the world keeps its form as it grows: the old land, and the new land of the same kind beyond it (more islands with bridges, the canyon running on) */
  if (grown) fresh = { ...fresh, structures: fresh.structures.filter((s) => !/^fb\d/.test(s.id)), paths: fresh.paths.filter((p) => !/^p-isle/.test(p.id)) };
  const links = grown ? grown.links.flatMap((l, k) => [{ id: `${tag}fb${k + 1}`, kind: "bridge", family: "bridge", x: l.at[0], z: l.at[1], yaw: l.yaw, size: Math.round((l.span / 1.6) * 100) / 100, span: l.span, colors: { wall: old.palette.wall, roof: old.palette.roof, trim: old.palette.wood }, asset: { route: "procedural", builder: "bridge" }, provenance: "expansion" }]) as Blueprint["structures"] : [];
  const linkPaths = grown ? grown.links.map((l, k) => ({ id: `${tag}p-isle${k + 1}`, points: [l.from, l.to, l.end], width: 3, provenance: "expansion" })) as Blueprint["paths"] : [];
  const structures = [...fresh.structures.filter((s) => out(s.x, s.z)).map((s) => ({ ...s, id: tag + s.id })), ...links];
  const props = fresh.props.filter((p) => out(p.x, p.z)).map((p) => ({ ...p, id: tag + p.id }));
  const vegetation = [...old.vegetation, ...fresh.vegetation.map((v) => ({ ...v, family: tag + v.family, spots: v.spots.filter(([x, z]) => out(x, z)) })).filter((v) => v.spots.length)];
  const regions = [...old.regions, ...fresh.regions.filter((r) => out(r.x, r.z)).map((r) => ({ ...r, id: tag + r.id }))];
  const paths = [...old.paths, ...(grown ? [] : fresh.paths.filter((p) => p.points.some(([x, z]) => out(x, z))).map((p) => ({ ...p, id: tag + p.id }))), ...linkPaths];
  const families = [...(old.families ?? []), ...(fresh.families ?? []).filter((f) => !(old.families ?? []).some((o) => o.id === f.id))];
  /* the skyline stands at the new edge; the old world's named landmarks stay */
  const landmarks = [...old.landmarks.filter((l) => l.family !== "skyline"), ...fresh.landmarks.filter((l) => l.family === "skyline" || out(l.x, l.z)).map((l) => ({ ...l, id: tag + l.id }))];
  const water = grown ? (old.water?.kind === "sea" ? { ...old.water, r: size / 2 } : old.water) : old.water && old.water.kind !== "sea" ? old.water : fresh.water ?? old.water;
  const bp: Blueprint = { ...fresh, n: (old.n ?? 1) + 1, seed: old.seed, size, style: old.style, palette: old.palette, terrain: grown ? { ...old.terrain, format: grown.f } : { ...fresh.terrain, colors: old.terrain.colors }, effects: old.effects,
    hero: old.hero, spawn: old.spawn, play: old.play, skyline: old.skyline ?? fresh.skyline, motion: old.motion ?? fresh.motion, place: old.place, places: old.places, name: old.name,
    structures: [...old.structures, ...structures], props: [...old.props, ...props], vegetation, regions, paths, families, landmarks, water } as Blueprint;
  return { bp, added: { structures: structures.length, props: props.length, plants: vegetation.slice(old.vegetation.length).reduce((t, v) => t + v.spots.length, 0), regions: regions.length - old.regions.length } };
}
