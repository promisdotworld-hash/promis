/* Fixer M. One notice at a time: the Lab's notice chain (vision waiting, failed step, review, kit, hero) never stands beside
   a start error, a first-minute fault or the critic's notice. The owner saw two notices over each other in the sci-fi colony. */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { noticeLines } from "@/components/lab/notice-text";
const src = fs.readFileSync("src/components/lab/Creator.tsx", "utf8");
describe("fixer M: one notice at a time, in plain words", () => {
  it("the notice chain waits while an error, a first-minute fault or the critic speaks", () => {
    const at = src.indexOf("<Notice text={`Your vision is waiting:");
    expect(at).toBeGreaterThan(0);
    const head = src.slice(Math.max(0, at - 160), at);
    expect(head).toMatch(/frameErr \|\| firstLeft \|\| critic\.notice \? null :/);
  });
  it("a fault line shown to the creator has no internal ids and is not repeated", () => {
    const shown = new Set<string>();
    const a = noticeLines(["8 of 8 animals stand still: f-sand-skitter-7, f-sand-skitter-6, f-sand-skitter-1."], shown);
    expect(a.join(" ")).not.toMatch(/skitter-\d/);
    a.forEach((l) => shown.add(l));
    expect(noticeLines(["8 of 8 animals stand still: f-sand-skitter-7, f-sand-skitter-6, f-sand-skitter-1."], shown)).toEqual([]);
  });
});
