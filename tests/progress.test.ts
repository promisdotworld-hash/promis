import { describe, expect, it } from "vitest";
import { CHANGE_CAP, LEVELS, XP, badgesOf, levelOf, progressOf, questsOf, statsOf, xpOf } from "../src/lib/progress";

describe("creator progress", () => {
  it("a new account is a level 1 Dreamer with nothing done", () => {
    const p = progressOf(statsOf([], { named: false, welcomed: false }));
    expect(p.xp).toBe(0); expect(p.level).toBe(1); expect(p.title).toBe("Dreamer"); expect(p.next).toBe(LEVELS[1].at); expect(p.quests.every((q) => !q.done)).toBe(true);
  });
  it("counts only what was really built, changed and published", () => {
    const s = statsOf([{ current: 0 }, { current: 1 }, { current: 3, published: true }], { named: true, welcomed: true });
    expect(s).toMatchObject({ worlds: 3, built: 2, changes: 2, published: 1 });
    expect(xpOf(s)).toBe(2 * XP.built + 2 * XP.change + XP.published + XP.named + XP.welcomed);
  });
  it("caps the changes that count per world", () => { expect(statsOf([{ current: 400 }], { named: false, welcomed: false }).changes).toBe(CHANGE_CAP); });
  it("levels up exactly at each threshold and stops at the last", () => {
    for (let i = 1; i < LEVELS.length; i++) { expect(levelOf(LEVELS[i].at - 1).level).toBe(i); expect(levelOf(LEVELS[i].at).level).toBe(i + 1); }
    expect(levelOf(999999).next).toBeNull();
  });
  it("marks quests done from the stats and shows progress on the long one", () => {
    const q = questsOf(statsOf([{ current: 2 }, { current: 1 }], { named: true, welcomed: false }));
    expect(q.find((x) => x.id === "first")!.done).toBe(true); expect(q.find((x) => x.id === "change")!.done).toBe(true); expect(q.find((x) => x.id === "publish")!.done).toBe(false);
    expect(q.find((x) => x.id === "three")).toMatchObject({ done: false, have: 2, need: 3 });
  });
  it("earns badges only from what was done, and shows how far the rest are", () => {
    const b = badgesOf(statsOf([{ current: 4, published: true }, { current: 1 }], { named: false, welcomed: true }));
    const by = (id: string) => b.find((x) => x.id === id)!;
    expect(by("first").earned).toBe(true); expect(by("live").earned).toBe(true); expect(by("named").earned).toBe(false);
    expect(by("tinker")).toMatchObject({ earned: false, have: 3, need: 5 }); expect(by("trilogy")).toMatchObject({ earned: false, have: 2, need: 3 });
    expect(badgesOf(statsOf([], { named: false, welcomed: false })).some((x) => x.earned)).toBe(false);
  });
  it("counts creators brought through the program only when told how many paid", () => {
    expect(statsOf([], { named: false, welcomed: false }).referred).toBe(0);
    const s = statsOf([], { named: false, welcomed: false, referred: 3 });
    expect(xpOf(s)).toBe(3 * XP.referred); expect(badgesOf(s).find((b) => b.id === "recruit")!.earned).toBe(true); expect(badgesOf(s).find((b) => b.id === "crew")).toMatchObject({ earned: false, have: 3, need: 10 });
  });
});
