// @ts-nocheck
/* POLISH-C, MOBA balance: over 40 bot matches (3v3, the pair plus a third against the other three, sides swapped every match), the line-ups
   that were most lopsided (ember+gale won 33 of 40, warden+gale 30, shade+grove 3) stay between 35 and 65 percent; and two even heroes in a
   duel no longer back off from each other all match (shade v grove farmed nothing before). The full 15-pair table is in docs/loop/PC.md. */
import { describe, it, expect } from "vitest";
import fs from "fs";
import { planFor } from "./harness/see-world";
import { makeMoba } from "@/lib/kits/moba";

const K = () => new Function(`${fs.readFileSync("engine/src/99990m-moba.js", "utf8")}\nreturn { pkMobaPlay, PK_MOBA_HERO_IDS };`)();
const cfgOf = (w: string, o = {}) => { const M = makeMoba(planFor(w).bp, w).moba; return { lanes: M.lanes, bases: M.bases, towers: M.towers, camps: M.camps, team: M.team, difficulty: "normal", ...o }; };

describe("POLISH-C: MOBA balance", () => {
  it("no tested hero pair wins more than 65 percent (or under 35) over 40 bot matches", () => {
    const E = K(), ids = E.PK_MOBA_HERO_IDS, base = cfgOf("a three-lane battle of mages in a jungle temple");
    for (const [a, b] of [["ember", "gale"], ["warden", "gale"], ["shade", "grove"]]) { const i = ids.indexOf(a), j = ids.indexOf(b), rest = ids.filter((q: string) => q !== a && q !== b); let wa = 0;
      for (let s = 1; s <= 40; s++) { const c = rest[(s * 7 + i + j) % 4], foes = rest.filter((q: string) => q !== c), mine = [a, b, c], sw = s % 2;
        const S = E.pkMobaPlay({ ...base, team: 3, seed: s * 13 + i * 5 + j, picks: sw ? [...foes, ...mine] : [...mine, ...foes] }, { max: 1200 }); expect(S.over).toBe(true); if (S.winner === sw) wa++; }
      expect(wa / 40, `${a}+${b} won ${wa} of 40`).toBeLessThanOrEqual(0.65); expect(wa / 40, `${a}+${b} won ${wa} of 40`).toBeGreaterThanOrEqual(0.35); }
  }, 120000);

  it("in a duel, two even close fighters farm the lane instead of backing off from each other", () => {
    const E = K(); const S = E.pkMobaPlay(cfgOf("a 1v1 lane duel in a sky citadel", { team: 1, seed: 1, picks: ["shade", "grove"] }), { max: 1200 });
    for (const h of S.heroes) expect(h.cs, h.kind).toBeGreaterThan(10);
  }, 60000);
});
