
/* ---------- the dungeon RPG / MMO-lite kit (front K11, kit 11) ----------
   Runs bp.dungeon (src/lib/kits/dungeon.ts): a quest hub on the land and a dungeon apart from it (rooms and corridors, packs of foes, two lesser
   bosses and a final boss whose fight changes at 66 and 33 percent). A party of four (a tank, a healer, two damage dealers): the player plays
   one role, bots play the others, humans replace bots in a shared world. Hotbar combat with tab-target, seven abilities per class, a global
   cooldown, a resource per class, threat; levels to 10 with a talent choice every second level; loot by rarity from bosses, gear slots that
   change stats, a vendor; quests: kill, collect, talk, escort. Original content only: classes, abilities, foes, items and names are Promis's own.
   pkDunSim is the dungeon as plain arithmetic (no three.js) so a test plays a whole run headless; pkDunBot thinks for a party member;
   pkDunPlay runs a scripted party; pkDunNet shares a run through the session (the host runs it); pkDunWorld draws and plays it in a world. */

const PK_DUN = { foeHp: 3, bossHp: 5, foeDmg: 2.4, gcd: 1.0, melee: 3.2, ranged: 24, aggro: 13, maxLvl: 10, reviveAfter: 3, restHp: 0.8, restMana: 0.55, speed: 6.2, mobSpeed: 4.6 };
/* the classes: Promis's own, one per role. kinds: strike (damage the target), dot (damage over time), aoe (all engaged foes near the target or
   self), chain (target and the next two), taunt, guard (self damage cut), rally (party damage cut), mendSelf, heal, hot, healAll, ward
   (absorb), refill (resource), dash (to the target), blink (away from foes), execute (big hit under 30 percent), kick (cancels the target's
   telegraphed attack), veil (halves own threat) */
const PK_DUN_CLASSES = {
  bulwark: { name: "Bulwark", role: "tank", res: "Grit", resMax: 100, resStart: 40, resRegen: 2, hp: 1350, hpLvl: 120, armor: 0.4, auto: { dmg: 34, rate: 1.5, range: 3.2 }, threatMul: 3,
    ab: [{ name: "Shield Bash", kind: "strike", cost: 12, cd: 4, dmg: 95, range: 3.2 }, { name: "Challenging Roar", kind: "taunt", cost: 0, cd: 8, range: 22 },
         { name: "Bastion", kind: "guard", cost: 0, cd: 30, cut: 0.5, dur: 6 }, { name: "Quake Stomp", kind: "aoe", cost: 20, cd: 6, dmg: 70, r: 7, self: true },
         { name: "Iron Cleave", kind: "strike", cost: 25, cd: 0, dmg: 120, range: 3.2 }, { name: "Hold the Line", kind: "rally", cost: 0, cd: 60, cut: 0.2, dur: 8 },
         { name: "Second Wind", kind: "mendSelf", cost: 0, cd: 45, pct: 0.25 }] },
  mender: { name: "Mender", role: "healer", res: "Lumen", resMax: 600, resStart: 600, resRegen: 10, hp: 820, hpLvl: 70, armor: 0.12, auto: null, threatMul: 1,
    ab: [{ name: "Mend", kind: "heal", cost: 28, cd: 0, heal: 210, range: 30 }, { name: "Renewing Light", kind: "hot", cost: 40, cd: 6, heal: 320, dur: 10, range: 30 },
         { name: "Radiant Wave", kind: "healAll", cost: 75, cd: 8, heal: 170 }, { name: "Dawnward", kind: "ward", cost: 50, cd: 12, absorb: 260, range: 30 },
         { name: "Sunlance", kind: "strike", cost: 10, cd: 0, dmg: 55, range: 24 }, { name: "Hope's Rise", kind: "heal", cost: 60, cd: 35, heal: 650, range: 30 },
         { name: "Lumen Tide", kind: "refill", cost: 0, cd: 60, amount: 220 }] },
  duskblade: { name: "Duskblade", role: "melee", res: "Edge", resMax: 100, resStart: 100, resRegen: 15, hp: 900, hpLvl: 75, armor: 0.2, auto: { dmg: 30, rate: 1.2, range: 3.2 }, threatMul: 1,
    ab: [{ name: "Quick Cut", kind: "strike", cost: 25, cd: 0, dmg: 78, range: 3.2 }, { name: "Bleeding Rake", kind: "dot", cost: 30, cd: 8, dmg: 240, dur: 8, range: 3.2 },
         { name: "Shadowstep", kind: "dash", cost: 0, cd: 15, range: 22 }, { name: "Flurry", kind: "strike", cost: 40, cd: 6, dmg: 150, range: 3.2 },
         { name: "Hamstring Kick", kind: "kick", cost: 15, cd: 12, range: 3.2 }, { name: "Veil", kind: "veil", cost: 0, cd: 30 },
         { name: "Final Edge", kind: "execute", cost: 35, cd: 0, dmg: 280, range: 3.2 }] },
  stormcaller: { name: "Stormcaller", role: "ranged", res: "Ember", resMax: 520, resStart: 520, resRegen: 11, hp: 860, hpLvl: 70, armor: 0.12, auto: null, threatMul: 1,
    ab: [{ name: "Spark Bolt", kind: "strike", cost: 18, cd: 0, dmg: 88, range: 24 }, { name: "Ember Brand", kind: "dot", cost: 30, cd: 8, dmg: 250, dur: 10, range: 24 },
         { name: "Chain Arc", kind: "chain", cost: 45, cd: 6, dmg: 80, range: 24 }, { name: "Frost Lance", kind: "strike", cost: 40, cd: 5, dmg: 150, range: 24 },
         { name: "Blink", kind: "blink", cost: 0, cd: 15, dist: 8 }, { name: "Inferno", kind: "aoe", cost: 80, cd: 20, dmg: 130, r: 8 },
         { name: "Mana Drift", kind: "refill", cost: 0, cd: 60, amount: 200 }] },
};
const PK_DUN_ROLE_CLASS = { tank: "bulwark", healer: "mender", melee: "duskblade", ranged: "stormcaller" };
const PK_DUN_ORDER = ["bulwark", "mender", "duskblade", "stormcaller"];
/* talents: a choice of two every second level (2, 4, 6, 8, 10); mods: hp, dmg, heal, threat, regen, cdr, armor */
const PK_DUN_TALENTS = {
  bulwark: [[{ name: "Stone Skin", mod: { armor: 0.05 } }, { name: "Loud Voice", mod: { threat: 0.2 } }], [{ name: "Broad Shoulders", mod: { hp: 0.1 } }, { name: "Heavy Hands", mod: { dmg: 0.1 } }], [{ name: "Steady Grit", mod: { regen: 0.3 } }, { name: "Quick Recovery", mod: { cdr: 0.1 } }], [{ name: "Unyielding", mod: { armor: 0.06 } }, { name: "Wall of Iron", mod: { hp: 0.12 } }], [{ name: "Thunderous", mod: { dmg: 0.12, threat: 0.1 } }, { name: "Last Bastion", mod: { hp: 0.15 } }]],
  mender: [[{ name: "Gentle Hands", mod: { heal: 0.08 } }, { name: "Deep Well", mod: { regen: 0.2 } }], [{ name: "Bright Spirit", mod: { heal: 0.1 } }, { name: "Quiet Mind", mod: { threat: -0.3 } }], [{ name: "Swift Prayer", mod: { cdr: 0.12 } }, { name: "Overflow", mod: { regen: 0.25 } }], [{ name: "Sturdy Faith", mod: { hp: 0.12 } }, { name: "Radiance", mod: { heal: 0.12 } }], [{ name: "Dawnbringer", mod: { heal: 0.15 } }, { name: "Endless Light", mod: { regen: 0.35 } }]],
  duskblade: [[{ name: "Keen Blades", mod: { dmg: 0.08 } }, { name: "Light Feet", mod: { regen: 0.15 } }], [{ name: "Cruel Edge", mod: { dmg: 0.1 } }, { name: "Slip Away", mod: { threat: -0.25 } }], [{ name: "Momentum", mod: { cdr: 0.12 } }, { name: "Hardy", mod: { hp: 0.1 } }], [{ name: "Twin Fangs", mod: { dmg: 0.12 } }, { name: "Endless Edge", mod: { regen: 0.25 } }], [{ name: "Deathmark", mod: { dmg: 0.15 } }, { name: "Shadow Calm", mod: { threat: -0.3, dmg: 0.05 } }]],
  stormcaller: [[{ name: "Kindling", mod: { dmg: 0.08 } }, { name: "Clear Thoughts", mod: { regen: 0.2 } }], [{ name: "Static Charge", mod: { dmg: 0.1 } }, { name: "Muffled Casting", mod: { threat: -0.25 } }], [{ name: "Quickened", mod: { cdr: 0.12 } }, { name: "Warded Robes", mod: { hp: 0.1, armor: 0.03 } }], [{ name: "Wildfire", mod: { dmg: 0.12 } }, { name: "Deep Ember", mod: { regen: 0.3 } }], [{ name: "Storm Heart", mod: { dmg: 0.15 } }, { name: "Calm Eye", mod: { threat: -0.3, dmg: 0.05 } }]],
};
const PK_DUN_FOES = { brute: { hp: 1700, dmg: 52, rate: 1.8, range: 3, speed: 4.4 }, skulker: { hp: 1300, dmg: 40, rate: 1.2, range: 3, speed: 5.2 }, caster: { hp: 1150, dmg: 58, rate: 2.4, range: 15, speed: 4.0 } };
const PK_DUN_DIFF = { easy: { hp: 0.75, dmg: 0.7 }, normal: { hp: 1, dmg: 1 }, hard: { hp: 1.25, dmg: 1.25 } };
const PK_DUN_RARITY = [{ id: "common", w: 50, mul: 1, color: "#d8d8d8" }, { id: "uncommon", w: 30, mul: 1.5, color: "#4fd86a" }, { id: "rare", w: 15, mul: 2.2, color: "#4a9cff" }, { id: "epic", w: 5, mul: 3.2, color: "#b86aff" }];
const PK_DUN_SLOTS = ["head", "chest", "legs", "weapon", "trinket"];
const PK_DUN_BASES = { head: ["hood", "helm", "circlet", "cowl"], chest: ["jerkin", "hauberk", "vestment", "coat"], legs: ["greaves", "leggings", "breeches", "kilt"], weapon: ["blade", "mace", "staff", "warhammer"], trinket: ["charm", "talisman", "lodestone", "pendant"] };
const PK_DUN_ADJ = { common: ["plain", "worn", "sturdy"], uncommon: ["tempered", "bright", "steady"], rare: ["runed", "gleaming", "starforged"], epic: ["kingsworn", "dawnbound", "everlit"] };
const pkDunNeed = (lvl) => 100 * lvl;

function pkDunRng(seed) { let s = (seed >>> 0) || 1; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** The dungeon run as plain arithmetic: heroes, foes and bosses, telegraphed attacks, threat, loot, quests. cfg: the plan's rooms, corridors,
    path, mobs, bosses, quests, difficulty, role (the human's), seed, humans (ids that are players). */
function pkDunSim(cfg = {}) {
  const rng = pkDunRng(cfg.seed || 1), D = PK_DUN_DIFF[cfg.difficulty] || PK_DUN_DIFF.normal, rooms = cfg.rooms || [], byRoom = {}; for (const r of rooms) byRoom[r.id] = r;
  const S = { t: 0, rooms, byRoom, path: cfg.path || rooms.map((r) => r.id), corridors: cfg.corridors || [], heroes: [], mobs: [], tele: [], events: [], bag: [], quests: [], relics: [], captive: null, cleared: false, mirror: !!cfg.mirror,
    leader: null, log: { casts: [], drops: [], attacks: [], phases: [], deaths: 0, wipes: 0, bossFight: {}, clearedAt: null, talents: [] }, difficulty: cfg.difficulty || "normal" };
  const humans = (cfg.humans || []).map(String), mine = PK_DUN_ROLE_CLASS[cfg.role] || "duskblade";
  const start = rooms[0] || { x: 0, z: 0 };
  PK_DUN_ORDER.forEach((cls, i) => { const C = PK_DUN_CLASSES[cls], h = { i, id: cls === mine && humans[0] ? humans[0] : "bot" + i, human: cls === mine && !!humans[0], cls, role: C.role, name: C.name,
      x: start.x + (i - 1.5) * 2, z: start.z, face: 0, lvl: 1, xp: 0, maxHp: C.hp, hp: C.hp, res: C.resStart, maxRes: C.resMax, resName: C.res, alive: true, deadT: 0, cd: C.ab.map(() => 0), gcd: 0, target: null,
      talents: [], pending: 0, gear: {}, gold: 0, buffs: { guard: 0, rally: 0, ward: 0 }, hots: [], atkCd: 0, combat: 0, potions: 1 }; S.heroes.push(h); });
  const mobOf = (m, boss) => { const B = boss ? null : PK_DUN_FOES[m.kind] || PK_DUN_FOES.brute; const hp = Math.round((boss ? m.hp * PK_DUN.bossHp : B.hp * (m.elite ? 1.6 : 1) * PK_DUN.foeHp) * D.hp);
    return { id: m.id, kind: boss ? (m.final ? "boss" : "mini") : m.kind, name: m.name, room: m.room, x: m.x, z: m.z, hx: m.x, hz: m.z, hp, maxHp: hp, dmg: (boss ? (m.final ? 88 : 72) : B.dmg * (m.elite ? 1.3 : 1)) * D.dmg * PK_DUN.foeDmg, rate: boss ? 2.0 : B.rate, range: boss ? 3.6 : B.range, speed: boss ? 3.8 : B.speed,
      alive: true, engaged: false, threat: {}, target: null, atkCd: 1, dots: [], boss: boss ? { final: !!m.final, phase: 1, slam: 9, fall: 7, whirl: 10, enrage: 1 } : null, elite: !!m.elite }; };
  for (const m of cfg.mobs || []) S.mobs.push(mobOf(m, false)); for (const b of cfg.bosses || []) S.mobs.push(mobOf(b, true));
  for (const q of cfg.quests || []) { S.quests.push({ id: q.id, verb: q.verb, title: q.title, target: q.target, n: q.n, have: 0, accepted: false, done: false, turned: false, reward: q.reward, giver: q.giver });
    if (q.verb === "collect") for (const p of q.spots || []) S.relics.push({ x: p.x, z: p.z, room: p.room, taken: false, q: q.id });
    if (q.verb === "escort") { const p = (q.spots || [])[0]; if (p) S.captive = { x: p.x, z: p.z, room: p.room, hp: 600, maxHp: 600, alive: true, found: false, safe: false, q: q.id }; } }
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  S.byId = (id) => S.heroes.find((h) => h.id === String(id)) || null;
  S.mob = (id) => S.mobs.find((m) => m.id === id) || null;
  S.me = () => S.heroes.find((h) => h.human) || S.heroes[PK_DUN_ORDER.indexOf(mine)];
  S.tank = () => S.heroes[0];
  /** stats with level, gear and talents */
  S.mod = (h, k) => h.talents.reduce((a, t) => a + ((t.mod && t.mod[k]) || 0), 0);
  S.gearSum = (h, k) => Object.values(h.gear).reduce((a, it) => a + ((it && it[k]) || 0), 0);
  S.power = (h) => (1 + 0.08 * (h.lvl - 1)) * (1 + S.gearSum(h, "power") / 100) * (1 + S.mod(h, "dmg"));
  S.healPow = (h) => (1 + 0.08 * (h.lvl - 1)) * (1 + S.gearSum(h, "spirit") / 120) * (1 + S.mod(h, "heal"));
  S.restat = (h) => { const C = PK_DUN_CLASSES[h.cls], was = h.maxHp; h.maxHp = Math.round((C.hp + C.hpLvl * (h.lvl - 1) + S.gearSum(h, "stam") * 10) * (1 + S.mod(h, "hp"))); if (h.alive) h.hp = Math.min(h.maxHp, h.hp + Math.max(0, h.maxHp - was)); };
  S.armor = (h) => Math.min(0.75, PK_DUN_CLASSES[h.cls].armor + S.mod(h, "armor") + (h.buffs.guard > 0 ? PK_DUN_CLASSES.bulwark.ab[2].cut : 0) + (h.buffs.rally > 0 ? 0.2 : 0));
  S.engaged = () => S.mobs.filter((m) => m.alive && m.engaged);
  S.inCombat = () => S.mobs.some((m) => m.alive && m.engaged);
  const addThreat = (m, h, v) => { m.threat[h.i] = (m.threat[h.i] || 0) + v * (1 + S.mod(h, "threat")); if (!m.engaged) engage(m); };
  const engage = (m) => { if (m.engaged || !m.alive) return; m.engaged = true; for (const o of S.mobs) if (o.alive && !o.engaged && o.room === m.room && !(o.boss && !m.boss && o.boss.final)) o.engaged = true; };
  const topOf = (m) => { let best = null, v = -1; for (const h of S.heroes) { if (!h.alive) continue; const t = m.threat[h.i] || 0; if (t > v) { v = t; best = h; } } return v > 0 ? best : null; };
  S.topOf = topOf;
  S.gainXp = (h, xp) => { if (h.lvl >= PK_DUN.maxLvl) return; h.xp += xp; while (h.lvl < PK_DUN.maxLvl && h.xp >= pkDunNeed(h.lvl)) { h.xp -= pkDunNeed(h.lvl); h.lvl++; if (h.lvl % 2 === 0) h.pending++; S.restat(h); h.hp = h.maxHp; } if (h.lvl >= PK_DUN.maxLvl) h.xp = 0; };
  /** a talent: pick 0 or 1 of the next tier (bots pick by their role) */
  S.pickTalent = (h, k) => { if (!h || h.pending <= 0) return false; const tier = h.talents.length, T = PK_DUN_TALENTS[h.cls][tier]; if (!T) return false; h.talents.push({ ...T[k ? 1 : 0], tier }); h.pending--; S.restat(h); S.log.talents.push({ h: h.i, tier, k: k ? 1 : 0 }); return true; };
  const hurtHero = (h, dmg, by) => { if (!h.alive) return 0; let d = dmg * (1 - S.armor(h)); if (h.buffs.ward > 0) { const a = Math.min(h.buffs.ward, d); h.buffs.ward -= a; d -= a; } h.hp -= d; h.combat = 3;
    if (h.cls === "bulwark") h.res = Math.min(h.maxRes, h.res + 6); if (h.hp <= 0) { h.hp = 0; h.alive = false; h.deadT = 0; S.log.deaths++; S.events.push({ t: S.t, k: "died", h: h.i }); } return d; };
  const healHero = (src, h, amt) => { if (!h || !h.alive) return 0; const v = Math.min(h.maxHp - h.hp, amt); h.hp += v; const eng = S.engaged(); for (const m of eng) addThreat(m, src, (v * 0.5) / Math.max(1, eng.length)); return v; };
  const dropLoot = (m) => { const n = m.boss ? (m.boss.final ? 2 : 1) : rng() < 0.18 ? 1 : 0; for (let k = 0; k < n; k++) { const it = S.roll(m.boss ? (m.boss.final ? 2 : 1) : 0, m.boss ? null : "junk"); S.bag.push(it); S.log.drops.push({ t: S.t, from: m.id, item: it }); if (S.lootHold && it.slot) { const b = S.bestFor(it); S.drops.push({ it, from: m.name || m.id, h: b.h ? b.h.i : -1, gain: b.gain, t: S.t }); } else S.give(it); } };
  /** an item: rarity by the table, raised by `floor` steps (bosses), a slot and stats; "junk" is a grey thing to sell */
  S.roll = (floor = 0, kind) => { if (kind === "junk") return { id: "j" + Math.floor(rng() * 1e6), name: ["a cracked lantern", "a bent spoon", "a frayed rope"][Math.floor(rng() * 3)], slot: null, rarity: "junk", stam: 0, power: 0, spirit: 0, value: 4 + Math.floor(rng() * 6) };
    let r = rng() * 100, k = 0; for (; k < PK_DUN_RARITY.length - 1; k++) { if (r < PK_DUN_RARITY[k].w) break; r -= PK_DUN_RARITY[k].w; } k = Math.min(PK_DUN_RARITY.length - 1, k + floor);
    const R = PK_DUN_RARITY[k], slot = PK_DUN_SLOTS[Math.floor(rng() * PK_DUN_SLOTS.length)], adj = PK_DUN_ADJ[R.id], base = PK_DUN_BASES[slot]; const lean = Math.floor(rng() * 3);
    const total = Math.round(10 * R.mul); return { id: "i" + Math.floor(rng() * 1e9), name: `${adj[Math.floor(rng() * adj.length)]} ${base[Math.floor(rng() * base.length)]}`, slot, rarity: R.id, stam: lean === 0 ? total : Math.round(total * 0.4), power: lean === 1 ? total : Math.round(total * 0.3), spirit: lean === 2 ? total : Math.round(total * 0.3), value: Math.round(8 * R.mul * R.mul) }; };
  const score = (h, it) => !it ? 0 : (h.role === "healer" ? it.spirit * 1.5 + it.stam * 0.6 + it.power * 0.3 : h.role === "tank" ? it.stam * 1.5 + it.power * 0.6 : it.power * 1.5 + it.stam * 0.5);
  /** gives a new item to the party member it helps most (an upgrade over what they wear), else to the bag to sell */
  /** POLISH-C: who an item helps most, and by how much (the loot window says it); lootHold makes drops wait in S.drops for the player's word */
  S.drops = []; S.lootHold = false;
  S.bestFor = (it) => { let h = null, gain = 0; if (it && it.slot) for (const q of S.heroes) { const g = score(q, it) - score(q, q.gear[it.slot]); if (g > gain) { gain = g; h = q; } } return { h, gain: Math.round(gain * 10) / 10 }; };
  /** takes a waiting drop: on the hero named (or the one it helps most), else into the bag */
  S.takeDrop = (k = 0, hi) => { const d = S.drops[k]; if (!d) return null; S.drops.splice(k, 1); const h = hi != null ? S.heroes[hi] : d.h >= 0 ? S.heroes[d.h] : null; if (h) { S.equip(h, d.it); return h; } return null; };
  S.bagDrop = (k = 0) => { const d = S.drops[k]; if (!d) return false; S.drops.splice(k, 1); if (!S.bag.includes(d.it)) S.bag.push(d.it); return true; };
  S.give = (it) => { if (!it.slot) return null; let best = null, gain = 0; for (const h of S.heroes) { const g = score(h, it) - score(h, h.gear[it.slot]); if (g > gain) { gain = g; best = h; } } if (best) { S.equip(best, it); return best; } return null; };
  S.equip = (h, it) => { if (!h || !it || !it.slot) return false; h.gear[it.slot] = it; S.restat(h); const k = S.bag.indexOf(it); if (k >= 0) S.bag.splice(k, 1); return true; };
  /** the vendor: sells the bag's junk and spare items for gold (to the human), sells healing draughts */
  S.sellAll = (h) => { let g = 0; for (const it of S.bag.slice()) { g += it.value; S.bag.splice(S.bag.indexOf(it), 1); } h.gold += g; return g; };
  S.buy = (h, what) => { if (what === "draught" && h.gold >= 25) { h.gold -= 25; h.potions++; return true; } return false; };
  S.drink = (h) => { if (!h.alive || h.potions <= 0) return false; h.potions--; h.hp = Math.min(h.maxHp, h.hp + h.maxHp * 0.4); return true; };
  /* quests */
  S.quest = (id) => S.quests.find((q) => q.id === id) || null;
  S.accept = (id) => { const q = S.quest(id); if (!q || q.accepted) return false; q.accepted = true; return true; };
  const progress = (verb, target, n = 1) => { for (const q of S.quests) if (q.accepted && !q.done && q.verb === verb && q.target === target) { q.have = Math.min(q.n, q.have + n); if (q.have >= q.n) { q.done = true; S.events.push({ t: S.t, k: "quest", q: q.id }); } } };
  S.talk = (npc) => { progress("talk", npc); return true; };
  S.turnIn = (id, h = S.me()) => { const q = S.quest(id); if (!q || !q.done || q.turned) return false; q.turned = true; for (const p of S.heroes) S.gainXp(p, q.reward.xp); h.gold += q.reward.gold; if (q.reward.gear) { const it = S.roll(1); S.bag.push(it); S.give(it); } return true; };
  /* abilities */
  const inRange = (h, m, r) => m && dist(h, m) <= r + 0.6;
  S.target = (h, id) => { const m = typeof id === "string" ? S.mob(id) : id; if (!m || !m.alive) return false; h.target = m.id; return true; };
  /** Tab: the next living foe within 30 m, nearest first, cycling */
  S.tab = (h) => { const near = S.mobs.filter((m) => m.alive && dist(h, m) < 30).sort((a, b) => dist(h, a) - dist(h, b)); if (!near.length) { h.target = null; return null; } const k = near.findIndex((m) => m.id === h.target); const m = near[(k + 1) % near.length]; h.target = m.id; return m; };
  S.cast = (h, slot, ally) => { if (!h || !h.alive) return false; const C = PK_DUN_CLASSES[h.cls], A = C.ab[slot]; if (!A || h.cd[slot] > 0 || h.gcd > 0 || h.res < A.cost) return false;
    const tm = h.target ? S.mob(h.target) : null, p = S.power(h), hp = S.healPow(h), cdr = 1 - Math.min(0.4, S.mod(h, "cdr")), TM = C.threatMul, friend = ally || null; let ok = true;
    const hit = (m, dmg) => { if (!m || !m.alive) return; m.hp -= dmg; addThreat(m, h, dmg * TM); if (m.hp <= 0) kill(m, h); };
    switch (A.kind) {
      case "strike": if (!inRange(h, tm, A.range) || !tm.alive) ok = false; else hit(tm, A.dmg * p); break;
      case "execute": if (!inRange(h, tm, A.range) || tm.hp > tm.maxHp * 0.3) ok = false; else hit(tm, A.dmg * p); break;
      case "dot": if (!inRange(h, tm, A.range)) ok = false; else { tm.dots = tm.dots.filter((d) => d.by !== h.i || d.name !== A.name); tm.dots.push({ by: h.i, name: A.name, left: A.dur, dps: (A.dmg * p) / A.dur }); addThreat(tm, h, 10 * TM); } break;
      case "aoe": { const at = A.self ? h : tm; if (!at) { ok = false; break; } const hits = S.mobs.filter((m) => m.alive && dist(at, m) <= A.r); if (!hits.length) { ok = false; break; } for (const m of hits) hit(m, A.dmg * p); } break;
      case "chain": { if (!inRange(h, tm, A.range)) { ok = false; break; } const rest = S.mobs.filter((m) => m.alive && m !== tm && dist(tm, m) < 8).sort((a, b) => dist(tm, a) - dist(tm, b)).slice(0, 2); hit(tm, A.dmg * p); for (const m of rest) hit(m, A.dmg * p * 0.8); } break;
      case "taunt": if (!tm || !inRange(h, tm, A.range)) ok = false; else { const top = Math.max(0, ...Object.values(tm.threat)); tm.threat[h.i] = top * 1.1 + 50; tm.target = h.i; engage(tm); } break;
      case "guard": h.buffs.guard = A.dur; break;
      case "rally": for (const q of S.heroes) if (q.alive) q.buffs.rally = A.dur; break;
      case "mendSelf": healHero(h, h, h.maxHp * A.pct); break;
      case "heal": { const f = friend || h; if (!f.alive || dist(h, f) > A.range) ok = false; else healHero(h, f, A.heal * hp); } break;
      case "hot": { const f = friend || h; if (!f.alive || dist(h, f) > A.range) ok = false; else f.hots = [...f.hots.filter((x) => x.name !== A.name), { name: A.name, by: h.i, left: A.dur, hps: (A.heal * hp) / A.dur }]; } break;
      case "healAll": for (const q of S.heroes) if (q.alive && dist(h, q) < 36) healHero(h, q, A.heal * hp); if (S.captive && S.captive.found && S.captive.alive) S.captive.hp = Math.min(S.captive.maxHp, S.captive.hp + A.heal * hp); break;
      case "ward": { const f = friend || h; if (!f.alive || dist(h, f) > A.range) ok = false; else f.buffs.ward = Math.max(f.buffs.ward, A.absorb * hp); } break;
      case "refill": h.res = Math.min(h.maxRes, h.res + A.amount); break;
      case "dash": if (!tm || dist(h, tm) > A.range) ok = false; else { const d = dist(h, tm) || 1; h.x = tm.x + (h.x - tm.x) / d * 1.8; h.z = tm.z + (h.z - tm.z) / d * 1.8; } break;
      case "blink": { const eng = S.engaged(); if (!eng.length) { ok = false; break; } let ax = 0, az = 0; for (const m of eng) { ax += h.x - m.x; az += h.z - m.z; } const L = Math.hypot(ax, az) || 1; h.x += ax / L * A.dist; h.z += az / L * A.dist; } break;
      case "kick": if (!inRange(h, tm, A.range)) ok = false; else { const before = S.tele.length; S.tele = S.tele.filter((T) => T.by !== tm.id || T.kicked === false); if (S.tele.length === before) addThreat(tm, h, 20); else S.events.push({ t: S.t, k: "kick", m: tm.id }); } break;
      case "veil": for (const m of S.mobs) if (m.threat[h.i]) m.threat[h.i] *= 0.5; break;
    }
    if (!ok) return false; h.res -= A.cost; h.cd[slot] = A.cd * cdr; h.gcd = PK_DUN.gcd; h.combat = 3; if (h.cls === "bulwark" && A.cost === 0 && A.kind === "taunt") h.res = Math.min(h.maxRes, h.res + 5);
    S.log.casts.push({ t: S.t, h: h.i, s: slot, name: A.name }); if (S.log.casts.length > 400) S.log.casts.shift(); return true; };
  const kill = (m, by) => { if (!m.alive) return; m.alive = false; m.hp = 0; S.tele = S.tele.filter((T) => T.by !== m.id); const xp = m.boss ? (m.boss.final ? 900 : 320) : m.elite ? 70 : 45; for (const h of S.heroes) if (h.alive) S.gainXp(h, xp);
    dropLoot(m); S.events.push({ t: S.t, k: "kill", m: m.id }); if (m.boss) { if (m.id === "mini0" || m.id === "mini1") progress("kill", m.id); if (m.boss.final) { S.cleared = true; S.log.clearedAt = S.t; if (S.captive && S.captive.found && S.captive.alive) { S.captive.safe = true; progress("escort", "captive"); } } }
    if (!m.boss) { const left = S.mobs.some((o) => o.alive && o.room === m.room && !o.boss); const r = S.byRoom[m.room]; if (!left && r && r.kind === "trash") progress("kill", "packs"); } };
  S.kill = kill;
  /* boss attacks: telegraphed circles that land after a warning; phase 2 (66 %) adds falling stones, phase 3 (33 %) a whirl round the boss and an enrage */
  const tele = (m, x, z, r, warn, dmg, kind) => { S.tele.push({ by: m.id, x, z, r, at: S.t + warn, dmg: dmg * D.dmg, kind, warn, kicked: kind === "slam" ? true : false }); S.events.push({ t: S.t, k: "tele", kind, m: m.id }); S.log.attacks.push({ t: S.t, kind, m: m.id, phase: m.boss ? m.boss.phase : 0 }); if (S.log.attacks.length > 600) S.log.attacks.shift(); };
  const bossThink = (m, dt) => { const B = m.boss, f = m.hp / m.maxHp;
    if (B.final) { const ph = f <= 0.33 ? 3 : f <= 0.66 ? 2 : 1; if (ph > B.phase) { B.phase = ph; S.log.phases.push({ phase: ph, t: S.t, pct: Math.round(f * 100) }); if (ph === 3) B.enrage = 1.3; B.fall = 2; B.whirl = 3; } }
    B.slam -= dt; if (B.slam <= 0) { const pool = S.heroes.filter((h) => h.alive && h.i !== (m.target ?? -1)); const v = pool.length ? pool[Math.floor(rng() * pool.length)] : S.heroes.find((h) => h.alive); if (v) tele(m, v.x, v.z, 4, 1.7, B.final ? 300 : 260, "slam"); B.slam = B.final ? 13 : 11; }
    if (B.final && B.phase >= 2) { B.fall -= dt; if (B.fall <= 0) { for (const h of S.heroes.filter((q) => q.alive).slice(0, 3)) tele(m, h.x, h.z, 3, 1.9, 240, "stones"); B.fall = 10; } }
    if (B.final && B.phase >= 3) { B.whirl -= dt; if (B.whirl <= 0) { tele(m, m.x, m.z, 8, 2.3, 320, "whirl"); B.whirl = 15; } } };
  S.step = (dt) => { if (S.mirror) { S.t += dt; return; } S.t += dt; if (S.inCombat()) { S.log.combat = (S.log.combat || 0) + dt; const lo = Math.min(...S.heroes.map((h) => h.hp / h.maxHp)); S.log.low = Math.min(S.log.low ?? 1, lo); }
    for (const h of S.heroes) { const C = PK_DUN_CLASSES[h.cls]; for (let k = 0; k < h.cd.length; k++) h.cd[k] = Math.max(0, h.cd[k] - dt); h.gcd = Math.max(0, h.gcd - dt); h.atkCd = Math.max(0, h.atkCd - dt); h.combat = Math.max(0, h.combat - dt);
      for (const b of ["guard", "rally"]) h.buffs[b] = Math.max(0, h.buffs[b] - dt);
      if (!h.alive) { h.deadT += dt; continue; }
      const regen = C.resRegen * (1 + S.mod(h, "regen")) * (h.cls === "bulwark" && !h.combat ? 4 : 1); h.res = Math.min(h.maxRes, h.res + regen * dt);
      for (const o of h.hots) { const v = Math.min(o.left, dt) * o.hps; o.left -= dt; healHero(S.heroes[o.by] || h, h, v); } h.hots = h.hots.filter((o) => o.left > 0);
      if (!S.inCombat()) h.hp = Math.min(h.maxHp, h.hp + h.maxHp * 0.06 * dt);
      /* the auto attack: melee classes strike their target when it is in reach */
      const tm = h.target ? S.mob(h.target) : null; if (C.auto && tm && tm.alive && dist(h, tm) <= C.auto.range + 0.6 && h.atkCd <= 0) { h.atkCd = C.auto.rate; tm.hp -= C.auto.dmg * S.power(h); addThreat(tm, h, C.auto.dmg * S.power(h) * C.threatMul); if (tm.hp <= 0) kill(tm, h); } }
    /* foes: engage when a hero comes near; walk to the hero with most threat, strike in reach; bosses think */
    for (const m of S.mobs) { if (!m.alive) continue;
      if (!m.engaged) { for (const h of S.heroes) if (h.alive && dist(h, m) < (m.boss ? 11 : PK_DUN.aggro)) { addThreat(m, h, 1); break; } if (!m.engaged) continue; }
      for (const d of m.dots) { const v = Math.min(d.left, dt) * d.dps; d.left -= dt; m.hp -= v; const by = S.heroes[d.by]; if (by) addThreat(m, by, v * PK_DUN_CLASSES[by.cls].threatMul); } m.dots = m.dots.filter((d) => d.left > 0); if (m.hp <= 0) { kill(m, null); continue; }
      let tgt = topOf(m); if (!tgt) { const c = S.captive; if (c && c.found && c.alive && !c.safe && dist(c, m) < 14) tgt = c; }
      if (!tgt) continue; m.target = tgt.i != null ? tgt.i : "captive";
      const d = dist(m, tgt), reach = m.range; if (d > reach) { const sp = m.speed * dt, k = Math.min(1, sp / d); m.x += (tgt.x - m.x) * k * (d - reach * 0.8) / d * (d / Math.max(d - reach * 0.8, 1e-6)) * 0 + (tgt.x - m.x) / d * Math.min(sp, d - reach * 0.8); m.z += (tgt.z - m.z) / d * Math.min(sp, d - reach * 0.8); }
      m.atkCd -= dt; if (d <= reach + 0.6 && m.atkCd <= 0) { m.atkCd = m.rate; const dmg = m.dmg * (m.boss ? m.boss.enrage : 1); if (tgt.i != null) hurtHero(tgt, dmg, m); else { tgt.hp -= dmg; if (tgt.hp <= 0) { tgt.hp = 0; tgt.alive = false; } } }
      if (m.boss) bossThink(m, dt);
      if (m.boss) { const F = S.log.bossFight[m.id] || (S.log.bossFight[m.id] = { t0: S.t, samples: 0, onTank: 0, offRun: 0, maxOff: 0, end: null }); F.samples++; if (m.target === 0) { F.onTank++; F.offRun = 0; } else { F.offRun += dt; F.maxOff = Math.max(F.maxOff, F.offRun); } } }
    for (const m of S.mobs) if (!m.alive && m.boss && S.log.bossFight[m.id] && S.log.bossFight[m.id].end == null) S.log.bossFight[m.id].end = S.t;
    /* telegraphs land */
    const keep = []; for (const T of S.tele) { if (S.t < T.at) { keep.push(T); continue; } for (const h of S.heroes) if (h.alive && Math.hypot(h.x - T.x, h.z - T.z) <= T.r) hurtHero(h, T.dmg, null); const c = S.captive; if (c && c.found && c.alive && Math.hypot(c.x - T.x, c.z - T.z) <= T.r) { c.hp -= T.dmg * 0.5; if (c.hp <= 0) { c.hp = 0; c.alive = false; } } S.events.push({ t: S.t, k: "land", kind: T.kind }); } S.tele = keep;
    /* the captive: found when a hero reaches it after its room's boss falls, then follows the party */
    const c = S.captive; if (c && c.alive && !c.safe) { const q = S.quest(c.q), roomBoss = S.mobs.find((m) => m.boss && m.room === c.room);
      if (!c.found && (!roomBoss || !roomBoss.alive) && (!q || q.accepted) && S.heroes.some((h) => h.alive && dist(h, c) < 4.5)) { c.found = true; S.events.push({ t: S.t, k: "found" }); }
      if (c.found) { const lead = S.leader || S.heroes.find((h) => h.alive); if (lead) { const d = dist(c, lead), want = 6; if (d > want) { const sp = 6 * dt; c.x += (lead.x - c.x) / d * Math.min(sp, d - want); c.z += (lead.z - c.z) / d * Math.min(sp, d - want); } }
        /* POLISH-C: the captive steps out of a telegraphed circle before it lands (on hard he used to stand in them and die) */
        for (const T of S.tele) { if (S.t >= T.at) continue; const dx = c.x - T.x, dz = c.z - T.z, dd = Math.hypot(dx, dz); if (dd < T.r + 1) { const ux = dd > 0.01 ? dx / dd : 1, uz = dd > 0.01 ? dz / dd : 0, st = Math.min(T.r + 1.2 - dd, 7 * dt); c.x += ux * st; c.z += uz * st; } } } }
    /* relics: picked up by walking over them */
    for (const r of S.relics) { if (r.taken) continue; const q = S.quest(r.q); if (q && !q.accepted) continue; if (S.heroes.some((h) => h.alive && Math.hypot(h.x - r.x, h.z - r.z) < 2.5)) { r.taken = true; progress("collect", "relic"); } }
    /* out of combat the fallen get up; if every hero is down (or one has stood alone for 12 s), the room's foes heal and the party starts again at the last cleared room */
    if (!S.inCombat()) { for (const h of S.heroes) if (!h.alive && h.deadT > PK_DUN.reviveAfter) { h.alive = true; h.hp = h.maxHp * 0.4; h.deadT = 0; for (const m of S.mobs) delete m.threat[h.i]; } }
    else { const up = S.heroes.filter((h) => h.alive).length; S.lowT = up <= 1 ? (S.lowT || 0) + dt : 0; }
    if (S.inCombat() && (S.heroes.every((h) => !h.alive) || S.lowT > 12)) { S.lowT = 0; S.log.wipes++; for (const m of S.engaged()) { m.engaged = false; m.hp = m.maxHp; m.threat = {}; m.x = m.hx; m.z = m.hz; m.dots = []; if (m.boss) Object.assign(m.boss, { phase: 1, slam: 9, fall: 7, whirl: 10, enrage: 1 }); } S.tele = []; const back = S.retreat ? S.retreat() : S.rooms[0]; for (const h of S.heroes) { h.alive = true; h.hp = h.maxHp * 0.5; h.x = back.x; h.z = back.z; } if (S.onWipe) S.onWipe(back); }
    if (S.events.length > 300) S.events.splice(0, S.events.length - 300); };
  S.claim = (id) => { id = String(id); const had = S.byId(id); if (had) return had; const free = S.heroes.filter((h) => !h.human).sort((a, b) => (a.role === "melee" || a.role === "ranged" ? 0 : 1) - (b.role === "melee" || b.role === "ranged" ? 0 : 1))[0]; if (!free) return null; free.id = id; free.human = true; return free; };
  S.release = (id) => { const h = S.byId(id); if (!h) return; h.human = false; h.id = "bot" + h.i; };
  return S;
}

/** Thinks for a party member: steps out of telegraphed circles; the tank takes every foe not on it (taunt) and builds threat; the healer
    heals the lowest (a big heal under 45 %, a wave when two or more are hurt, a heal over time and a ward on the tank); damage dealers hit the
    tank's target, hold back near the tank's threat, kick telegraphs, and keep their place (melee behind the foe, ranged 14 m off). Out of
    combat they follow the leader and rest until health and resource are back. */
function pkDunBot(S, h) {
  const C = PK_DUN_CLASSES[h.cls], dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const moveTo = (x, z, dt, stop = 0.3) => { const d = Math.hypot(x - h.x, z - h.z); if (d <= stop) return true; const sp = PK_DUN.speed * dt; h.x += (x - h.x) / d * Math.min(sp, d - stop); h.z += (z - h.z) / d * Math.min(sp, d - stop); h.face = Math.atan2(x - h.x, z - h.z); return false; };
  const slot = (name) => C.ab.findIndex((a) => a.name === name);
  const can = (k) => k >= 0 && h.cd[k] <= 0 && h.gcd <= 0 && h.res >= C.ab[k].cost;
  return (dt) => {
    if (!h.alive || h.human) return;
    if (h.pending > 0) S.pickTalent(h, h.role === "tank" ? 0 : h.role === "healer" ? 0 : (h.talents.length % 2));
    /* step out of any circle that is about to land */
    for (const T of S.tele) { const d = Math.hypot(h.x - T.x, h.z - T.z); if (d <= T.r + 0.8) { const L = d || 1, ax = d ? (h.x - T.x) / L : 1, az = d ? (h.z - T.z) / L : 0; moveTo(T.x + ax * (T.r + 2), T.z + az * (T.r + 2), dt, 0.1); return; } }
    const eng = S.engaged(), tank = S.tank();
    if (!eng.length) { const L = S.leader || tank; if (!L) return; const off = { 0: [0, 0], 1: [0, -8], 2: [-3, -4], 3: [3, -6] }[h.i] || [0, -4]; const lead = h.i === 0 && S.leader ? S.leader : L; if (h.i === 0 && S.leader) moveTo(lead.x, lead.z, dt, 0.5); else moveTo(L.x + off[0], L.z + off[1], dt, 1.5);
      if (h.role === "healer") { const low = S.heroes.filter((q) => q.alive && q.hp < q.maxHp * 0.7).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0]; if (low && can(0)) S.cast(h, 0, low); } return; }
    if (h.role === "tank") { /* a foe on someone else: taunt it, else bring it with the stomp; then hold the boss or the biggest foe */
      const loose = eng.find((m) => S.topOf(m) && S.topOf(m) !== h); const tk = slot("Challenging Roar");
      if (loose) { h.target = loose.id; if (can(tk) && dist(h, loose) < 22) { S.cast(h, tk); } }
      const main = eng.find((m) => m.boss) || loose || eng.slice().sort((a, b) => b.maxHp - a.maxHp)[0]; if (!loose) h.target = main.id; const tm = S.mob(h.target) || main;
      if (!moveTo(tm.x, tm.z, dt, 2.4)) return;
      if (h.hp < h.maxHp * 0.35 && can(slot("Bastion"))) return void S.cast(h, slot("Bastion")); if (h.hp < h.maxHp * 0.3 && can(slot("Second Wind"))) return void S.cast(h, slot("Second Wind"));
      if (tm.boss && tm.boss.phase >= 3 && can(slot("Hold the Line"))) return void S.cast(h, slot("Hold the Line"));
      if (eng.filter((m) => dist(h, m) < 7).length >= 2 && can(slot("Quake Stomp"))) return void S.cast(h, slot("Quake Stomp"));
      if (can(slot("Shield Bash"))) return void S.cast(h, slot("Shield Bash")); if (h.res > 55 && can(slot("Iron Cleave"))) return void S.cast(h, slot("Iron Cleave")); return; }
    if (h.role === "healer") { const stand = tank && tank.alive ? tank : h; const tm0 = tank && tank.target ? S.mob(tank.target) : eng[0]; const ax = tm0 ? stand.x - tm0.x : 0, az = tm0 ? stand.z - tm0.z : -1, L = Math.hypot(ax, az) || 1; moveTo(stand.x + ax / L * 9, stand.z + az / L * 9, dt, 1.5);
      const hurt = S.heroes.filter((q) => q.alive).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp), low = hurt[0], n70 = hurt.filter((q) => q.hp < q.maxHp * 0.7).length;
      if (h.res < h.maxRes * 0.2 && can(slot("Lumen Tide"))) return void S.cast(h, slot("Lumen Tide"));
      if (low && low.hp < low.maxHp * 0.45 && can(slot("Hope's Rise"))) return void S.cast(h, slot("Hope's Rise"), low);
      if (n70 >= 2 && can(slot("Radiant Wave"))) return void S.cast(h, slot("Radiant Wave"));
      if (low && low.hp < low.maxHp * 0.75 && can(slot("Mend"))) return void S.cast(h, slot("Mend"), low);
      if (tank && tank.alive && !tank.hots.length && can(slot("Renewing Light"))) return void S.cast(h, slot("Renewing Light"), tank);
      if (tank && tank.alive && tank.hp < tank.maxHp * 0.85 && tank.buffs.ward <= 0 && can(slot("Dawnward"))) return void S.cast(h, slot("Dawnward"), tank);
      if (h.res > h.maxRes * 0.7 && tank && tank.target) { h.target = tank.target; if (can(slot("Sunlance"))) S.cast(h, slot("Sunlance")); } return; }
    /* damage dealers */
    const tm = (tank && tank.target && S.mob(tank.target) && S.mob(tank.target).alive) ? S.mob(tank.target) : eng.find((m) => S.topOf(m) === tank) || eng[0]; h.target = tm.id;
    if (h.role === "melee") { const ax = tank ? tm.x - tank.x : 0, az = tank ? tm.z - tank.z : 1, L = Math.hypot(ax, az) || 1; if (!moveTo(tm.x + ax / L * 2, tm.z + az / L * 2, dt, 0.6)) return; }
    else { const d = dist(h, tm); if (d > 18 || d < 8) { const ax = h.x - tm.x, az = h.z - tm.z, L = Math.hypot(ax, az) || 1; moveTo(tm.x + ax / L * 14, tm.z + az / L * 14, dt, 1); if (d > 23) return; } }
    const mine = tm.threat[h.i] || 0, tk = tank ? tm.threat[tank.i] || 0 : 0;
    if (tank && tank.alive && mine > tk * 0.8 && !tm.boss === false) { if (can(slot("Veil"))) S.cast(h, slot("Veil")); return; }
    if (tank && tank.alive && mine > tk * 0.8) { if (can(slot("Veil"))) S.cast(h, slot("Veil")); return; }
    const pend = S.tele.find((T) => T.by === tm.id); if (pend && can(slot("Hamstring Kick"))) return void S.cast(h, slot("Hamstring Kick"));
    if (h.role === "melee") { if (tm.hp < tm.maxHp * 0.3 && can(slot("Final Edge"))) return void S.cast(h, slot("Final Edge")); if (!tm.dots.some((d) => d.by === h.i) && can(slot("Bleeding Rake"))) return void S.cast(h, slot("Bleeding Rake")); if (can(slot("Flurry"))) return void S.cast(h, slot("Flurry")); if (can(slot("Quick Cut"))) S.cast(h, slot("Quick Cut")); return; }
    if (h.res < h.maxRes * 0.15 && can(slot("Mana Drift"))) return void S.cast(h, slot("Mana Drift"));
    if (eng.length >= 4 && can(slot("Inferno"))) return void S.cast(h, slot("Inferno")); if (can(slot("Frost Lance"))) return void S.cast(h, slot("Frost Lance")); if (!tm.dots.some((d) => d.by === h.i) && can(slot("Ember Brand"))) return void S.cast(h, slot("Ember Brand"));
    if (eng.length >= 3 && can(slot("Chain Arc"))) return void S.cast(h, slot("Chain Arc")); if (can(slot("Spark Bolt"))) S.cast(h, slot("Spark Bolt"));
  };
}

/** The walking route through the dungeon: room after room along the path, with each side room visited from the room it opens off (in and
    back out), along the corridors' points. */
function pkDunRoute(cfg) { const rooms = cfg.rooms, by = {}; for (const r of rooms) by[r.id] = r; const cor = cfg.corridors || [], out = [];
  const seg = (a, b) => { const c = cor.find((q) => (q.a === a && q.b === b) || (q.a === b && q.b === a)); if (!c) return [[by[b].x, by[b].z]]; const p = c.a === a ? c.pts : c.pts.slice().reverse(); return p.slice(1); };
  const path = cfg.path || rooms.map((r) => r.id), visit = (room) => { const L = out[out.length - 1], r = by[room]; for (const q of cfg.quests || []) for (const p of (q.verb === "collect" || q.verb === "escort") ? q.spots || [] : []) if (p.room === room) L.pts.push([p.x, p.z], [r.x, r.z]); };
  out.push({ room: path[0], pts: [[by[path[0]].x, by[path[0]].z]] });
  for (let i = 1; i < path.length; i++) { out.push({ room: path[i], pts: seg(path[i - 1], path[i]) }); visit(path[i]); for (const c of cor) { const side = c.a === path[i] && by[c.b] && by[c.b].kind === "side" ? c.b : null; if (side) { out.push({ room: side, pts: seg(path[i], side) }); visit(side); out.push({ room: path[i], pts: seg(side, path[i]) }); } } }
  return out; }

/** Plays a whole run with a scripted party (every member a bot, the leader walking the route room by room, waiting while foes stand, resting
    between pulls), accepting every quest at the start and handing them in at the end. o.idle: hero indices whose bot does nothing (to show what a role is worth). Returns the sim. */
function pkDunPlay(cfg, o = {}) { const S = pkDunSim(cfg), bots = S.heroes.filter((h) => !(o.idle || []).includes(h.i)).map((h) => pkDunBot(S, h)), dt = o.dt || 0.1, max = o.max || 2400, route = pkDunRoute(cfg);
  for (const q of S.quests) S.accept(q.id); for (const q of S.quests) if (q.verb === "talk") S.talk(q.target);
  let leg = 0, pi = 0, lastRoom = route[0].room; S.leader = { x: route[0].pts[0][0], z: route[0].pts[0][1] }; S.retreat = () => S.byRoom[lastRoom] || S.rooms[0]; S.onWipe = (b) => { S.leader.x = b.x; S.leader.z = b.z; pi = 0; };
  while (!S.cleared && S.t < max) {
    const busy = S.inCombat(), rested = S.heroes.every((h) => h.alive && h.hp >= h.maxHp * PK_DUN.restHp && (h.maxRes < 150 || h.res >= h.maxRes * PK_DUN.restMana));
    if (!busy && rested && leg < route.length) { const L = route[leg], p = L.pts[pi], d = Math.hypot(p[0] - S.leader.x, p[1] - S.leader.z), sp = PK_DUN.speed * dt * 0.9;
      if (d <= sp) { S.leader.x = p[0]; S.leader.z = p[1]; pi++; if (pi >= L.pts.length) { lastRoom = L.room; leg++; pi = 0; } } else { S.leader.x += (p[0] - S.leader.x) / d * sp; S.leader.z += (p[1] - S.leader.z) / d * sp; } }
    for (const b of bots) b(dt); S.step(dt); if (o.onStep) o.onStep(S); }
  for (const q of S.quests) if (q.done) S.turnIn(q.id); return S; }

/** Shares a run through the session core: the host runs it and says how it stands 10 times a second; a guest sends where he walks and what he
    casts or targets, and plays back what the host says. A newcomer takes a bot's place (a damage dealer first). Message types ride in the field
    t, so the run's time is tm and no payload uses t. */
function pkDunNet(sim, session, me) { if (!sim || !session || !session.joined) return null; const S = session, num = (v) => (Number.isFinite(+v) ? +v : 0); let acc = 0, inAcc = 0; const host = () => !!S.host;
  S.on("dn:in", (d, p) => { if (!host() || !p) return; const h = sim.claim(p.id); if (!h || !h.alive) return; h.x = num(d.x); h.z = num(d.z); h.face = num(d.f); });
  S.on("dn:do", (d, p) => { if (!host() || !p || !d) return; const h = sim.byId(p.id); if (!h) return; if (d.k === "target" && typeof d.m === "string") sim.target(h, d.m); else if (d.k === "cast") { const s = Math.max(0, Math.min(6, num(d.s) | 0)), ally = d.a != null ? sim.heroes[num(d.a) | 0] : null; if (typeof d.m === "string") sim.target(h, d.m); sim.cast(h, s, ally); } else if (d.k === "talent") sim.pickTalent(h, num(d.c) | 0); else if (d.k === "accept" && typeof d.q === "string") sim.accept(d.q); else if (d.k === "talk" && typeof d.n === "string") sim.talk(d.n); });
  S.on("dn:s", (d) => { if (host() || !d || !Array.isArray(d.h)) return; sim.t = num(d.tm);
    for (const row of d.h.slice(0, 4)) { const h = sim.heroes[row[0] | 0]; if (!h) continue; h.id = String(row[1]).slice(0, 40); h.human = h.id !== "bot" + h.i; const mine = h.id === String(me); if (!mine || !row[5]) { h.x = num(row[2]); h.z = num(row[3]); } h.hp = num(row[4]); h.alive = !!row[5]; h.res = num(row[6]); h.lvl = row[7] | 0; h.target = row[8] ? String(row[8]) : null; h.cd = Array.isArray(row[9]) ? row[9].slice(0, 7).map(num) : h.cd; h.maxHp = num(row[10]) || h.maxHp; }
    if (Array.isArray(d.m)) d.m.forEach((row, i) => { const m = sim.mobs[i]; if (!m || !Array.isArray(row)) return; m.alive = !!row[0]; m.hp = num(row[1]); m.x = num(row[2]); m.z = num(row[3]); m.engaged = !!row[4]; if (m.boss) m.boss.phase = row[5] | 0 || m.boss.phase; });
    if (Array.isArray(d.T)) sim.tele = d.T.slice(0, 20).map((r) => ({ x: num(r[0]), z: num(r[1]), r: num(r[2]), at: num(r[3]), kind: String(r[4] || ""), by: "" }));
    if (Array.isArray(d.q)) d.q.forEach((r, i) => { const q = sim.quests[i]; if (q && Array.isArray(r)) { q.accepted = !!r[0]; q.have = r[1] | 0; q.done = !!r[2]; q.turned = !!r[3]; } });
    if (d.cl) sim.cleared = true; });
  const snap = () => ({ tm: +sim.t.toFixed(2), h: sim.heroes.map((q) => [q.i, q.id, +q.x.toFixed(2), +q.z.toFixed(2), Math.round(q.hp), q.alive ? 1 : 0, Math.round(q.res), q.lvl, q.target || 0, q.cd.map((c) => +c.toFixed(1)), q.maxHp]),
    m: sim.mobs.map((m) => [m.alive ? 1 : 0, Math.round(m.hp), +m.x.toFixed(1), +m.z.toFixed(1), m.engaged ? 1 : 0, m.boss ? m.boss.phase : 0]), T: sim.tele.map((T) => [+T.x.toFixed(1), +T.z.toFixed(1), T.r, +T.at.toFixed(2), T.kind]),
    q: sim.quests.map((q) => [q.accepted ? 1 : 0, q.have, q.done ? 1 : 0, q.turned ? 1 : 0]), cl: sim.cleared ? 1 : 0 });
  return { join(id) { if (host()) sim.claim(id); }, leave(id) { if (host()) sim.release(id); },
    act(k, d = {}) { const h = sim.byId(me); if (!h) return null; if (host()) { if (k === "cast") { if (d.m) sim.target(h, d.m); return sim.cast(h, d.s | 0, d.a != null ? sim.heroes[d.a | 0] : null); } if (k === "target") return sim.target(h, d.m); if (k === "talent") return sim.pickTalent(h, d.c | 0); if (k === "accept") return sim.accept(d.q); if (k === "talk") return sim.talk(d.n); return null; } S.toHost("dn:do", { k, ...d }); return true; },
    update(dt) { acc += dt; inAcc += dt; const h = sim.byId(me); if (!host() && h && inAcc >= 0.1) { inAcc = 0; S.toHost("dn:in", { x: +h.x.toFixed(2), z: +h.z.toFixed(2), f: +(h.face || 0).toFixed(2) }); } if (host() && acc >= 0.1) { acc = 0; if (S.peers().length) S.all("dn:s", snap()); } },
    get host() { return host(); } }; }

/** Draws and plays the run in a world: on the land the hub (the givers stand with their lines; F talks: takes a quest, hands it in, reads the
    board, sells to the vendor, learns a talent at the trainer) and the entrance (E goes in); inside, the dungeon's floor and walls stand apart
    from the land as solid boxes, the party (bots in the other roles, drawn as figures in their colour), the foes (instanced per kind), the
    bosses, the telegraphed circles, relics and the captive. Tab targets, 1 to 7 cast on the target, F at the exit portal or E leaves. */
function pkDunWorld(o = {}) {
  const { ctl, bp, scene, phys, stage, camera } = o, D0 = bp.dungeon; if (!D0 || !ctl) return null;
  const T3 = typeof THREE !== "undefined" && !!scene, body = ctl.body, yAt = (x, z) => (o.H ? o.H(x, z) : 0), O = D0.origin, toW = (x, z) => ({ x: O.x + x, z: O.z + z });
  const sessOf = () => { const A = o.getApi && o.getApi(), s = A && A.session; if (s && s.core && s.core.joined) return s.core; return o.session && o.session.joined ? o.session : null; };
  let meId = "me";
  const cfgOf = () => ({ rooms: D0.rooms, corridors: D0.corridors, path: D0.path, mobs: D0.mobs, bosses: D0.bosses, quests: D0.quests, difficulty: D0.difficulty, role: D0.role, seed: D0.seed, humans: [meId] });
  const W = { dungeon: D0, yAt, origin: O, sim: null, bots: [], inside: false, net: null, msg: "", msgT: 0, talentMode: false, drawn: { mobs: 0, draws: 0 }, meshes: [], route: null };
  const start = () => { W.sim = pkDunSim(cfgOf()); W.bots = W.sim.heroes.map((h) => pkDunBot(W.sim, h)); W.sim.retreat = () => W.sim.rooms[0]; W.sim.lootHold = true; /* POLISH-C: the loot window */ };
  start();
  const me = () => W.sim.byId(meId) || W.sim.me();
  W.attach = (session) => { if (W.net || !session) return W.net; const h0 = W.sim.byId(meId); meId = String(session.id); if (h0) h0.id = meId; if (!session.host) W.sim.mirror = true; W.net = pkDunNet(W.sim, session, meId); if (W.net && session.peers) for (const p of session.peers()) W.net.join(p.id);
    if (session.onPeers) session.onPeers((kind, p) => { if (!W.net || !p) return; if (kind === "join") W.net.join(p.id); else if (kind === "leave") W.net.leave(p.id); }); if (session.onHost) session.onHost((isHost) => { W.sim.mirror = !isHost; }); return W.net; };
  const mat = (c, e) => T3 ? new THREE.MeshStandardMaterial({ color: (typeof pksKitColor === "function" ? pksKitColor(c, bp) : c), roughness: 0.8, ...(e ? { emissive: e, emissiveIntensity: 0.6 } : {}) }) : null;
  const add = (m) => { scene.add(m); W.meshes.push(m); return m; };
  const L = D0.look;
  /* the dungeon apart from the land: solid floor and walls (no owner: an owner without a parent reads as gone to the physics) */
  for (const f of D0.floors) { const p = toW(f.x, f.z); if (phys && phys.add) phys.add(p.x, O.y - 1, p.z, f.w, 1, f.d); }
  for (const w of D0.walls) { const p = toW(w.x, w.z); if (phys && phys.add) phys.add(p.x, O.y, p.z, w.w, 5, w.d); }
  if (T3) { const box = new THREE.BoxGeometry(1, 1, 1), fl = add(new THREE.InstancedMesh(box, mat(L.floor), D0.floors.length)), wl = add(new THREE.InstancedMesh(box, mat(L.wall), D0.walls.length)), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), SC = new THREE.Vector3();
    D0.floors.forEach((f, i) => { const p = toW(f.x, f.z); V.set(p.x, O.y - 0.5, p.z); SC.set(f.w, 1, f.d); M.compose(V, Q, SC); fl.setMatrixAt(i, M); }); fl.receiveShadow = true;
    D0.walls.forEach((w, i) => { const p = toW(w.x, w.z); V.set(p.x, O.y + 2.5, p.z); SC.set(w.w, 5, w.d); M.compose(V, Q, SC); wl.setMatrixAt(i, M); }); wl.castShadow = true;
    /* torches in every room: a small glowing block on a wall side */
    const tq = add(new THREE.InstancedMesh(new THREE.BoxGeometry(0.4, 0.6, 0.4), mat(L.accent, L.accent), D0.rooms.length * 2)); D0.rooms.forEach((r, i) => { for (const s of [-1, 1]) { const p = toW(r.x + s * (r.w / 2 - 0.6), r.z); V.set(p.x, O.y + 2.6, p.z); SC.set(1, 1, 1); M.compose(V, Q, SC); tq.setMatrixAt(i * 2 + (s > 0 ? 1 : 0), M); } }); }
  /* the exit portal in the start room, the entrance on the land */
  const st = D0.rooms[0], exitAt = toW(st.x, st.z - st.d / 2 + 2.2);
  if (T3) { const ring = add(new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.25, 8, 24), mat(L.accent, L.accent))); ring.position.set(exitAt.x, O.y + 1.8, exitAt.z);
    const e = D0.entrance, ey = yAt(e.x, e.z), g = new THREE.Group(); for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.9, 4.2, 0.9), mat(L.wall)); p.position.set(s * 1.8, 2.1, 0); g.add(p); } const top = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.8, 1.1), mat(L.wall)); top.position.y = 4.4; g.add(top); const dark = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 4), new THREE.MeshBasicMaterial({ color: "#05060a" })); dark.position.set(0, 2, 0.05); g.add(dark); g.position.set(e.x, ey, e.z); add(g);
    const b = D0.hub.places.find((p) => p.role === "board"); if (b) { const bd = add(new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.2, 0.15), mat("#8a6a42"))); bd.position.set(b.x, yAt(b.x, b.z) + 1.4, b.z); } }
  /* the party, the foes, the bosses, circles, relics, the captive */
  const TINT = { bulwark: "#6a8ccf", mender: "#f0e6a0", duskblade: "#7a4ab8", stormcaller: "#e0603a" };
  W.heroMeshes = T3 ? W.sim.heroes.map((h) => { const g = add(new THREE.Mesh((typeof pksDressGeo === "function" && pksDressGeo("figure-" + ({ bulwark: "tank", mender: "healer", duskblade: "rogue", stormcaller: "mage" }[h.cls] || "fighter"), 2.1)) || new THREE.CapsuleGeometry(0.45, 1.2, 3, 8), mat(TINT[h.cls]))); if (typeof pksDressify === "function") pksDressify(g, pksStyleOf(bp)); g.castShadow = true; g.visible = false; return g; }) : [];
  const KINDS = ["brute", "skulker", "caster"], inst = T3 ? KINDS.map((k, i) => { const im = add(new THREE.InstancedMesh(((typeof pksDressGeo === "function" && pksDressGeo(["brute", "skeleton", "caster"][i], i === 0 ? 2.4 : i === 1 ? 1.8 : 1.6)) || (i === 2 ? new THREE.ConeGeometry(0.55, 1.6, 7) : new THREE.CapsuleGeometry(i === 0 ? 0.65 : 0.45, i === 0 ? 1.1 : 0.9, 3, 8))), mat(L.mob), 64)); im.count = 0; if (typeof pksDressify === "function") pksDressify(im, pksStyleOf(bp)); im.frustumCulled = false; im.castShadow = true; return im; }) : [];
  W.bossMeshes = T3 ? W.sim.mobs.filter((m) => m.boss).map((m) => { const s = m.boss.final ? 2.4 : 1.7, g = add(new THREE.Mesh((typeof pksDressGeo === "function" && pksDressGeo("brute", 2.4 * s)) || new THREE.CapsuleGeometry(0.6 * s, 1.2 * s, 4, 10), mat(L.mob, m.boss.final ? L.accent : null))); if (typeof pksDressify === "function") pksDressify(g, pksStyleOf(bp)); g.castShadow = true; g.userData.m = m; return g; }) : [];
  W.rings = T3 ? Array.from({ length: 12 }, () => { const m = add(new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#ff5a3a", transparent: true, opacity: 0.6, depthWrite: false }))); m.visible = false; return m; }) : [];
  W.relicMeshes = T3 ? W.sim.relics.map((r) => { const p = toW(r.x, r.z), m = add(new THREE.Mesh(new THREE.OctahedronGeometry(0.45), mat(L.accent, L.accent))); m.position.set(p.x, O.y + 0.9, p.z); return m; }) : [];
  W.captiveMesh = T3 && W.sim.captive ? add((typeof pksDressify === "function" ? pksDressify : (x) => x)(new THREE.Mesh((typeof pksDressGeo === "function" && pksDressGeo("villager", 1.9)) || new THREE.CapsuleGeometry(0.4, 1.1, 3, 8), mat("#c8b890")), pksStyleOf(bp))) : null;
  const M4 = T3 ? new THREE.Matrix4() : null, Q4 = T3 ? new THREE.Quaternion() : null, V4 = T3 ? new THREE.Vector3() : null, S4 = T3 ? new THREE.Vector3(1, 1, 1) : null;
  /* the screen */
  const Dc = typeof document !== "undefined" && document.body ? document : null; let hud = null;
  if (Dc) { hud = Dc.createElement("div"); hud.className = "pk-dun-hud"; hud.style.cssText = "position:fixed;left:50%;bottom:12px;transform:translateX(-50%);max-width:94vw;padding:6px 12px;border-radius:10px;background:rgba(10,12,20,.66);color:#fff;font:600 13px system-ui;z-index:30;pointer-events:none;text-align:center;white-space:pre-line"; Dc.body.appendChild(hud); }
  /* POLISH-C: the loot window: what dropped, its rarity and stats, who it helps; F takes the first (on that hero, or into the bag when it helps
     no one), G puts it in the bag, a click on a row's button does the same for that row */
  let lootEl = null; const RCOL = { common: "#e8e8e8", uncommon: "#5ee06a", rare: "#5aa8ff", epic: "#c47bff", legendary: "#ffb340" };
  if (Dc) { lootEl = Dc.createElement("div"); lootEl.className = "pk-dun-loot"; lootEl.style.cssText = "position:fixed;right:14px;top:34%;min-width:230px;max-width:46vw;padding:10px 12px;border-radius:12px;background:rgba(14,12,22,.86);color:#fff;font:600 13px system-ui;z-index:32;display:none"; Dc.body.appendChild(lootEl);
    lootEl.addEventListener && lootEl.addEventListener("click", (e) => { const b = e.target && e.target.closest ? e.target.closest("[data-k]") : null; if (!b) return; const k = +b.getAttribute("data-k"); if (b.getAttribute("data-do") === "bag") W.lootBag(k); else W.lootTake(k); }); }
  W.lootRows = () => W.sim.drops.map((d) => { const it = d.it, h = d.h >= 0 ? W.sim.heroes[d.h] : null; return { name: it.name, rarity: it.rarity, slot: it.slot, stats: `${it.stam ? "+" + it.stam + " stamina " : ""}${it.power ? "+" + it.power + " power " : ""}${it.spirit ? "+" + it.spirit + " spirit" : ""}`.trim(), from: d.from, for: h ? h.name : null, gain: d.gain }; });
  W.lootTake = (k = 0) => { const r = W.lootRows()[k]; const h = W.sim.takeDrop(k); if (r) say(h ? `${h.name} wears the ${r.name}.` : `The ${r.name} goes in the bag.`); drawLoot(); return h; };
  W.lootBag = (k = 0) => { const r = W.lootRows()[k]; const ok = W.sim.bagDrop(k); if (ok && r) say(`The ${r.name} goes in the bag.`); drawLoot(); return ok; };
  let lootKey = ""; const drawLoot = () => { if (!lootEl) return; const rows = W.lootRows(), key = rows.map((r) => r.name + r.for).join("|"); if (key === lootKey) return; lootKey = key; lootEl.style.display = rows.length ? "block" : "none"; if (!rows.length) { lootEl.innerHTML = ""; return; }
    const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
    lootEl.innerHTML = `<div style="opacity:.75;margin-bottom:6px">Loot · F take · G bag</div>` + rows.map((r, k) => `<div style="margin:6px 0;padding-top:6px;border-top:1px solid rgba(255,255,255,.12)"><div style="color:${RCOL[r.rarity] || "#fff"}">${esc(r.name)}</div><div style="opacity:.8;font-weight:500">${esc(r.rarity)} ${esc(r.slot)} · ${esc(r.stats)}</div><div style="opacity:.8;font-weight:500">${r.for ? `better for ${esc(r.for)} (+${r.gain})` : "no one needs it: sell it"}</div><button data-k="${k}" data-do="take" style="margin:4px 6px 0 0;padding:4px 10px;border-radius:8px;border:0;font:600 12px system-ui">${r.for ? "Equip on " + esc(r.for) : "Bag"}</button><button data-k="${k}" data-do="bag" style="margin-top:4px;padding:4px 10px;border-radius:8px;border:0;font:600 12px system-ui">Bag</button></div>`).join(""); };
  const say = (s) => { W.msg = s; W.msgT = 6; };
  const nearGiver = () => { const p = { x: body.x, z: body.z }; let best = null, d0 = 3.6; for (const g of D0.hub.givers) { const d = Math.hypot(g.x - p.x, g.z - p.z); if (d < d0) { d0 = d; best = g; } } return best; };
  const nearPlace = (role, r) => { const p = D0.hub.places.find((q) => q.role === role); return p && Math.hypot(p.x - body.x, p.z - body.z) < r ? p : null; };
  W.hudText = () => { const s = W.sim, h = me(), C = PK_DUN_CLASSES[h.cls], tm = h.target ? s.mob(h.target) : null, parts = [];
    parts.push(`${h.name} · lv ${h.lvl}${h.pending ? " (talent: T)" : ""} · ${Math.round(h.hp)}/${h.maxHp} hp · ${Math.round(h.res)} ${C.res} · ${h.gold} gold`);
    if (W.inside) { parts.push(tm ? `target: ${tm.name} ${Math.round(tm.hp)}/${tm.maxHp}${tm.boss && tm.boss.final ? ` · phase ${tm.boss.phase}` : ""}` : "Tab to target");
      parts.push(C.ab.map((A, k) => `${k + 1} ${A.name}${h.cd[k] > 0 ? ` ${Math.ceil(h.cd[k])}s` : ""}`).join(" · "));
      parts.push(s.heroes.filter((q) => q !== h).map((q) => `${q.name} ${q.alive ? Math.round((q.hp / q.maxHp) * 100) + "%" : "down"}`).join(" · ")); }
    const qs = s.quests.filter((q) => q.accepted && !q.turned).map((q) => `${q.title} ${q.have}/${q.n}${q.done ? " ✓" : ""}`); if (qs.length) parts.push(qs.join(" · "));
    if (W.talentMode && h.pending) { const T = PK_DUN_TALENTS[h.cls][h.talents.length]; if (T) parts.push(`talent: 1 ${T[0].name} · 2 ${T[1].name}`); }
    if (W.msgT > 0 && W.msg) parts.push(W.msg); if (!W.inside) { const g = nearGiver(); if (g) parts.push(`F talk to ${g.name}`); else if (Math.hypot(D0.entrance.x - body.x, D0.entrance.z - body.z) < 5) parts.push(`E enter ${D0.name}`); else if (nearPlace("board", 3.2)) parts.push(`F read ${D0.hub.places.find((p) => p.role === "board").name}`); else if (nearPlace("vendor", 7)) parts.push("F sell to the vendor"); }
    if (s.drops.length) { const r = W.lootRows()[0]; parts.push(`Loot: ${r.name} (${r.rarity})${r.for ? ` for ${r.for}` : ""} · F take · G bag${s.drops.length > 1 ? ` · ${s.drops.length - 1} more` : ""}`); }
    if (s.cleared) parts.push(`${D0.name} is cleared`); return parts.join("\n"); };
  W.enter = () => { W.inside = true; const p = toW(st.x, st.z + 2); ctl.place(p.x, O.y + 0.1, p.z, 0); body.vx = body.vy = body.vz = 0; W.sim.heroes.forEach((q, i) => { if (q === me()) return; q.x = st.x + (i - 1.5) * 2; q.z = st.z - 1; }); say(`${D0.name}. Stay together.`); };
  W.leave = () => { W.inside = false; const e = D0.entrance; ctl.place(e.x + 2.5, yAt(e.x + 2.5, e.z + 2.5) + 0.3, e.z + 2.5, 0); body.vx = body.vy = body.vz = 0; say("Back in the daylight."); };
  W.interact = () => { const s = W.sim, h = me();
    if (W.inside) { if (Math.hypot(body.x - exitAt.x, body.z - exitAt.z) < 3) return W.leave(); return; }
    const g = nearGiver(); if (g) { const q = s.quest(g.quest); if (!q) return; if (!q.accepted) { if (W.net && !W.net.host) W.net.act("accept", { q: q.id }); else s.accept(q.id); say(`${g.name}: ${q.title}.`); } else if (q.done && !q.turned) { s.turnIn(q.id, h); say(`${g.name}: It is done, then. Take this, and my thanks.`); } else say(`${g.name}: ${q.title}. Come back when it is done.`);
      for (const q2 of s.quests) if (q2.verb === "talk" && q2.target === "dun-trainer-talk" && q2.accepted && nearPlace("trainer", 7)) s.talk("dun-trainer-talk"); return; }
    if (nearPlace("trainer", 7)) { for (const q2 of s.quests) if (q2.verb === "talk" && q2.target === "dun-trainer-talk" && q2.accepted) s.talk("dun-trainer-talk"); W.talentMode = !!h.pending; say(h.pending ? "The drillmaster: choose with 1 or 2." : "The drillmaster: come back when you have grown."); return; }
    if (nearPlace("vendor", 7)) { const g2 = s.sellAll(h); if (h.gold >= 25 && h.potions < 3) s.buy(h, "draught"); say(g2 ? `Sold for ${g2} gold.` : "Nothing to sell."); return; }
    if (nearPlace("board", 3.2)) { say(s.quests.map((q) => `${q.title}${q.accepted ? " (taken)" : ""}`).join(" · ")); } };
  W.cast = (k) => { const h = me(); if (typeof pkMotionKit === "function") { const A0 = PK_DUN_CLASSES[h.cls] && PK_DUN_CLASSES[h.cls].ab[k]; pkMotionKit(ctl, "dungeon", (A0 && A0.kind) || k); } /* front MOTION: the hotbar cast read in the body */ if (W.net && !W.net.host) return W.net.act("cast", { s: k, m: h.target || undefined }); const C = PK_DUN_CLASSES[h.cls], A = C.ab[k]; let ally = null;
    if (A && ["heal", "hot", "ward"].includes(A.kind)) ally = W.sim.heroes.filter((q) => q.alive).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0]; return W.sim.cast(h, k, ally); };
  W.tab = () => { const h = me(); const m = W.sim.tab(h); if (m && W.net && !W.net.host) W.net.act("target", { m: m.id }); return m; };
  const SLOT = { Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3, Digit5: 4, Digit6: 5, Digit7: 6 };
  const onKey = (e) => { const c = e.code, h = me();
    if (c === "Tab" || c === "BracketRight" || c === "BracketLeft") { W.tab(); if (e.preventDefault) e.preventDefault(); return; } /* FEEL-A: ] and [ (a right-stick flick) target too */
    if (W.talentMode && (c === "Digit1" || c === "Digit2")) { if (W.net && !W.net.host) W.net.act("talent", { c: c === "Digit2" ? 1 : 0 }); else W.sim.pickTalent(h, c === "Digit2" ? 1 : 0); W.talentMode = !!h.pending; return; }
    if (c === "KeyT") { W.talentMode = !W.talentMode && !!h.pending; return; }
    if (c in SLOT && W.inside) { W.cast(SLOT[c]); return; }
    if (c === "KeyF" && W.sim.drops.length) { W.lootTake(0); return; } /* POLISH-C: the loot window takes F first */
    if (c === "KeyG" && W.sim.drops.length) { W.lootBag(0); return; }
    if (c === "KeyF") { W.interact(); return; }
    if (c === "KeyE") { if (!W.inside && Math.hypot(D0.entrance.x - body.x, D0.entrance.z - body.z) < 5) W.enter(); else if (W.inside && Math.hypot(body.x - exitAt.x, body.z - exitAt.z) < 3) W.leave(); return; }
    if (c === "KeyQ" && h.potions > 0) W.sim.drink(h); };
  if (typeof window !== "undefined" && window.addEventListener) window.addEventListener("keydown", onKey);
  W.step = (dt) => { dt = Math.min(0.05, dt || 0.016); const s = W.sim; if (!W.net) { const ses = sessOf(); if (ses) W.attach(ses); } W.msgT = Math.max(0, W.msgT - dt);
    const h = me();
    if (W.inside) { /* the player's body is the hero; a fall off the floor puts him back in the start room */
      if (body.y < O.y - 8) { const p = toW(st.x, st.z + 2); ctl.place(p.x, O.y + 0.1, p.z, 0); body.vx = body.vy = body.vz = 0; }
      if (h.alive) { h.x = body.x - O.x; h.z = body.z - O.z; h.face = ctl.yaw || 0; } s.leader = { x: h.x, z: h.z };
      if (!s.mirror) for (const b of W.bots) b(dt); s.step(dt); }
    if (W.net) W.net.update(dt);
    for (let k = s.drops.length - 1; k >= 0; k--) if (s.t - (s.drops[k].t || 0) > 30) W.lootTake(k); /* left alone half a minute, the party shares it out as before */
    if (hud) hud.textContent = W.hudText(); drawLoot();
    let n = 0; if (!T3) { for (const m of s.mobs) if (m.alive && !m.boss) n++; W.drawn.mobs = n; return; }
    s.heroes.forEach((q, i) => { const g = W.heroMeshes[i]; if (!g) return; g.visible = W.inside && q.alive && q !== h; const p = toW(q.x, q.z); g.position.set(p.x, O.y + 1.05, p.z); if (typeof pkActorSync === "function") pkActorSync(g, "dungeon", q, { attack: "strike", slot: (k) => { const A = typeof PK_DUN_CLASSES !== "undefined" && PK_DUN_CLASSES[q.cls] && PK_DUN_CLASSES[q.cls].ab[k]; return (A && A.kind) || "strike"; } }); });
    const cnt = [0, 0, 0]; for (const m of s.mobs) { if (!m.alive || m.boss) continue; const k = Math.max(0, KINDS.indexOf(m.kind)), p = toW(m.x, m.z); V4.set(p.x, O.y + 0.9, p.z); S4.setScalar(m.elite ? 1.3 : 1); M4.compose(V4, Q4, S4); if (cnt[k] < 64) inst[k].setMatrixAt(cnt[k]++, M4); n++; }
    for (let k = 0; k < 3; k++) { inst[k].count = cnt[k]; inst[k].instanceMatrix.needsUpdate = true; } W.drawn.mobs = n;
    for (const g of W.bossMeshes) { const m = g.userData.m; g.visible = m.alive; const p = toW(m.x, m.z); g.position.set(p.x, O.y + (m.boss.final ? 2.6 : 1.9), p.z); if (typeof pkActorSync === "function") pkActorSync(g, "dungeon", m, { attack: "strike", heavy: "hurtLight" }); } /* FEEL-A: a boss swings and flinches in its made body (a big foe never staggers back from one blow) */
    W.rings.forEach((r, i) => { const T = s.tele[i]; r.visible = !!T; if (!T) return; const p = toW(T.x, T.z); r.position.set(p.x, O.y + 0.08, p.z); r.scale.setScalar(T.r); r.material.opacity = 0.35 + 0.5 * Math.min(1, Math.max(0, 1 - (T.at - s.t) / Math.max(0.1, T.warn || 1.5))); });
    s.relics.forEach((r, i) => { const m = W.relicMeshes[i]; if (m) { m.visible = !r.taken; m.rotation.y += dt * 1.5; } });
    if (W.captiveMesh && s.captive) { const c = s.captive, p = toW(c.x, c.z); W.captiveMesh.visible = c.alive && !c.safe; W.captiveMesh.position.set(p.x, O.y + 0.95, p.z); }
    W.drawn.draws = 2 + 1 + 3 + W.heroMeshes.length + W.bossMeshes.length + W.rings.length + W.relicMeshes.length + (W.captiveMesh ? 1 : 0); };
  if (stage && stage.loop) stage.loop((dt) => W.step(dt));
  W.exitAt = exitAt; W.me = me;
  W.restart = () => { start(); W.inside = false; };
  W.remove = () => { if (hud) hud.remove(); if (lootEl) lootEl.remove(); if (typeof window !== "undefined" && window.removeEventListener) window.removeEventListener("keydown", onKey); };
  return W;
}
