/** A large change split into phases: what is left of it after a build. */
export type PhasePlan = { goal: string; total: number; done: number; rest: string[] };
/**
 * The plan after a build: a phase moves the plan on (and ends it after the last one), a new large change starts a plan, any other
 * request by the creator ends it, and automatic fixes leave it as it was.
 */
export function afterBuild(current: PhasePlan | null | undefined, ran: PhasePlan | null, phases: string[] | undefined, instruction: string | null, auto: boolean): PhasePlan | null | undefined {
  if (ran) return ran.rest.length > 1 ? { ...ran, done: ran.done + 1, rest: ran.rest.slice(1) } : null;
  if (auto) return current;
  if (phases?.length && instruction) return { goal: instruction.slice(0, 600), total: phases.length + 1, done: 1, rest: phases };
  return null;
}
