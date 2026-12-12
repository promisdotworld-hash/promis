// @ts-nocheck
/* NEXT-A, MOBA duels: in a one-lane 1v1 the ranged heroes won most duels (Gale about 90 percent, Warden about 21, ranged 69 percent of all
   duels). In a duel only, close fighters now take less from every hit and heal a little faster, and each hero has a small duel scale
   (PK_MOBA_DUEL). Every hero now wins 40 to 60 percent of its duels and close fighters win about half. Three lanes are untouched. */
import { describe, it, expect } from "vitest";
import fs from "fs";
import { planFor } from "./harness/see-world";
import { makeMoba } from "@/lib/kits/moba";

const K = () => new Function(`${fs.readFileSync("engine/src/99990m-moba.js", "utf8")}\nreturn { pkMobaPlay, pkMobaSim, PK_MOBA_HEROES, PK_MOBA_HERO_IDS };`)();
const W = "a 1v1 lane duel in a sky citadel";

describe("NEXT-A: MOBA duels are not won by range", () => {
  it("every hero wins 38 to 62 percent of its duels, close fighters about half", () => {
    const E = K(), ids = E.PK_MOBA_HERO_IDS, M = makeMoba(planFor(W).bp, W).moba;
    const base = { lanes: M.lanes, bases: M.bases, towers: M.towers, camps: M.camps, team: 1, difficulty: "normal" }; const N = 16, wins = {};
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) for (let s = 1; s <= N; s++) { const sw = s % 2;
      const S = E.pkMobaPlay({ ...base, seed: 9001 + s * 17 + i * 3 + j, picks: sw ? [ids[j], ids[i]] : [ids[i], ids[j]] }, { max: 1200 }); expect(S.over).toBe(true);
      const w = S.winner === sw ? ids[i] : ids[j]; wins[w] = (wins[w] || 0) + 1; }
    const per = N * (ids.length - 1);
    for (const id of ids) { const r = (wins[id] || 0) / per; expect(r, `${id} won ${wins[id] || 0} of ${per}: ${JSON.stringify(wins)}`).toBeGreaterThanOrEqual(0.38); expect(r, `${id} won ${wins[id] || 0} of ${per}: ${JSON.stringify(wins)}`).toBeLessThanOrEqual(0.62); }
    const melee = ids.filter((q) => E.PK_MOBA_HEROES[q].range < 4), mw = melee.reduce((a, q) => a + (wins[q] || 0), 0) / (melee.length * per);
    expect(mw, JSON.stringify(wins)).toBeGreaterThanOrEqual(0.42); expect(mw).toBeLessThanOrEqual(0.58);
  }, 120000);

  it("the duel scale is for duels only: three lanes see the plain numbers", () => {
    const E = K(), W3 = "a three-lane battle of mages in a jungle temple", M = makeMoba(planFor(W3).bp, W3).moba;
    const cfg = { lanes: M.lanes, bases: M.bases, towers: M.towers, camps: M.camps, difficulty: "normal", seed: 2 };
    const S3 = E.pkMobaSim({ ...cfg, team: 3, picks: ["warden", "gale", "ember", "shade", "grove", "tide"] });
    for (const h of S3.heroes) { const st = S3.stat(h); expect(st.hp).toBe(E.PK_MOBA_HEROES[h.kind].hp); expect(st.guard).toBe(0); }
    const M1 = makeMoba(planFor(W).bp, W).moba, c1 = { lanes: M1.lanes, bases: M1.bases, towers: M1.towers, camps: M1.camps, difficulty: "normal", seed: 2, team: 1, picks: ["warden", "gale"] };
    const S1 = E.pkMobaSim(c1), w1 = S1.heroes.find((h) => h.kind === "warden"); expect(S1.stat(w1).guard).toBeGreaterThan(0.1);
    const S0 = E.pkMobaSim({ ...c1, duelTune: false }), w0 = S0.heroes.find((h) => h.kind === "warden"); expect(S0.stat(w0).guard).toBe(0); expect(S0.stat(w0).hp).toBe(E.PK_MOBA_HEROES.warden.hp);
  });
});
