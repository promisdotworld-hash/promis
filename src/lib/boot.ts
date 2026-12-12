/** Real boot milestones. The loader's progress is driven by these, not by a timer alone. */
export type Milestone = "fonts" | "renderer" | "entity" | "page";
type Detail = { name: Milestone; info?: string };
const done = new Map<Milestone, string | undefined>();
const subs = new Set<(d: Detail) => void>();
export const boot = {
  mark(name: Milestone, info?: string) { if (done.has(name)) return; done.set(name, info); subs.forEach((f) => f({ name, info })); },
  on(f: (d: Detail) => void) { subs.add(f); done.forEach((info, name) => f({ name, info })); return () => { subs.delete(f); }; },
};
