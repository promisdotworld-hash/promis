// @ts-nocheck
/* FEEL-B, MOBA weak pairs: POLISH-C left ember+shade (10 of 40), ember+grove (11) and tide+grove (12) losing about three of four 3v3 bot
   matches. Bots now take lanes by role (like meets like), so a team's chance no longer hangs on its pick order, and tide and gale got a little
   more. The weak pairs now win 40 to 60 percent over the same 40 matches POLISH-C used; the full 15-pair table (16 to 24 of 40) is in docs/loop/FB.md. */
import { describe, it, expect } from "vitest";
import fs from "fs";
import { planFor } from "./harness/see-world";
import { makeMoba } from "@/lib/kits/moba";

const K = () => new Function(`${fs.readFileSync("engine/src/99990m-moba.js", "utf8")}\nreturn { pkMobaPlay, pkMobaSim, PK_MOBA_HERO_IDS };`)();
const cfgOf = (w: string, o = {}) => { const M = makeMoba(planFor(w).bp, w).moba; return { lanes: M.lanes, bases: M.bases, towers: M.towers, camps: M.camps, team: M.team, difficulty: "normal", ...o }; };
const W = "a three-lane battle of mages in a jungle temple";

describe("FEEL-B: MOBA weak pairs", () => {
  it("bots take lanes by role, so pick order does not move a hero's lane; a human keeps his own", () => {
    const E = K(); if (!E.pkMobaSim) return expect(E.pkMobaSim).toBeTruthy();
    const a = E.pkMobaSim(cfgOf(W, { team: 3, seed: 3, picks: ["gale", "ember", "warden", "shade", "tide", "grove"] }));
    const b = E.pkMobaSim(cfgOf(W, { team: 3, seed: 3, picks: ["warden", "gale", "ember", "grove", "shade", "tide"] }));
    const lanes = (S) => Object.fromEntries(S.heroes.map((h) => [h.kind, h.lane]));
    expect(lanes(a)).toEqual(lanes(b));
    expect(lanes(a).warden).toBe(0); expect(lanes(a).ember).toBe(1); expect(lanes(a).gale).toBe(2);
    const h = E.pkMobaSim(cfgOf(W, { team: 3, seed: 3, humans: ["p1"], picks: ["gale", "ember", "warden", "shade", "tide", "grove"] }));
    const me = h.heroes.find((q) => q.human); expect(me.kind).toBe("gale"); expect(me.lane).toBe(0);
    expect(h.heroes.filter((q) => q.team === 0).map((q) => q.lane).sort()).toEqual([0, 1, 2]);
  });

  it("ember+shade, ember+grove and tide+grove each win 40 to 60 percent over 40 bot matches", () => {
    const E = K(), ids = E.PK_MOBA_HERO_IDS, base = cfgOf(W);
    for (const [a, b] of [["ember", "shade"], ["ember", "grove"], ["tide", "grove"]]) { const i = ids.indexOf(a), j = ids.indexOf(b), rest = ids.filter((q: string) => q !== a && q !== b); let wa = 0;
      for (let s = 1; s <= 40; s++) { const c = rest[(s * 7 + i + j) % 4], foes = rest.filter((q: string) => q !== c), mine = [a, b, c], sw = s % 2;
        const S = E.pkMobaPlay({ ...base, team: 3, seed: s * 13 + i * 5 + j, picks: sw ? [...foes, ...mine] : [...mine, ...foes] }, { max: 1200 }); expect(S.over).toBe(true); if (S.winner === sw) wa++; }
      expect(wa / 40, `${a}+${b} won ${wa} of 40`).toBeGreaterThanOrEqual(0.4); expect(wa / 40, `${a}+${b} won ${wa} of 40`).toBeLessThanOrEqual(0.6); }
  }, 150000);
});
