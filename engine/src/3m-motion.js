/* front MOTION (30 Nov 2026): every action a figure takes reads in motion, on any body.
   A motion is a short set of poses over time on abstract channels (how far the chest bends, how far each arm is raised forward or out,
   each elbow, hip and knee), not on the bones of one rig. The same motion then moves a made hero rigged by the model maker or Mixamo, a hero
   rigged here, an engine plain figure (pivots for arms and legs) and a figurine with no limbs at all, each by its own applier. Where the
   figure has a clip for the action (Promis's own motion library, scripts/motion-lib-data.mjs: the model maker presets bought once and clips made
   from words, Promis's own), the clip plays and the channels add only the accent the clip lacks. Channels are turned in world axes about
   the figure's facing, so a joint whose local axes differ between rigs (Mixamo's and the model maker's do) still bends the right way.
   Timing: a strike reaches its contact pose at contact * dur seconds of its own time; motion(name, { hitAt }) scales the play speed so
   that moment falls on the game's hit window. Jumps: pkJumpPhase reads the vertical speed (take-off, rise, apex, fall, land soft or hard). */
const PK_MO_CH = ["chestF", "chestTurn", "chestSide", "headF", "armFL", "armFR", "armOutL", "armOutR", "elbowL", "elbowR", "hipFL", "hipFR", "kneeL", "kneeR", "drop", "roll", "lie"];
const pkMoK = (u, c) => [u, c]; /* a key: at u (0..1 of the motion) these channels hold */
/* name: { dur (s), keys, contact (u of the hit, strikes), loop, clips (library names to try first), accent (how much of the channels to add over a clip: 0 none, 1 all), whole (the legs too) } */
const PK_MOTION = {
  strike1: { dur: 0.5, contact: 0.42, clips: ["Attack", "Punch"], accent: 0.35, keys: [pkMoK(0, {}), pkMoK(0.3, { chestTurn: -0.55, armFR: 0.5, armOutR: 1.0, elbowR: 0.9 }), pkMoK(0.42, { chestTurn: 0.45, armFR: 1.3, armOutR: 0.2, elbowR: 0.15, chestF: 0.12 }), pkMoK(0.65, { chestTurn: 0.6, armFR: 1.0, armOutR: -0.35, elbowR: 0.3 }), pkMoK(1, {})] },
  strike2: { dur: 0.5, contact: 0.42, clips: ["Attack2", "Kick"], accent: 0.35, keys: [pkMoK(0, {}), pkMoK(0.3, { chestTurn: 0.5, armFR: 0.9, armOutR: -0.4, elbowR: 1.2 }), pkMoK(0.42, { chestTurn: -0.5, armFR: 1.2, armOutR: 0.9, elbowR: 0.2, chestF: 0.1 }), pkMoK(0.7, { chestTurn: -0.55, armFR: 0.8, armOutR: 1.1, elbowR: 0.3 }), pkMoK(1, {})] },
  strike3: { dur: 0.65, contact: 0.5, clips: ["Heavy", "Attack"], accent: 0.35, whole: true, keys: [pkMoK(0, {}), pkMoK(0.35, { armFR: 2.7, armFL: 2.2, elbowR: 0.5, elbowL: 0.6, chestF: -0.25, kneeL: 0.2, kneeR: 0.2 }), pkMoK(0.5, { armFR: 0.9, armFL: 0.8, elbowR: 0.1, chestF: 0.55, kneeL: 0.6, kneeR: 0.6, hipFL: 0.5, drop: 0.08 }), pkMoK(0.75, { armFR: 0.7, chestF: 0.4, kneeL: 0.4, kneeR: 0.4, drop: 0.05 }), pkMoK(1, {})] },
  heavy: { dur: 0.85, contact: 0.55, clips: ["Heavy"], accent: 0.3, whole: true, keys: [pkMoK(0, {}), pkMoK(0.4, { armFR: 2.9, armFL: 2.6, chestF: -0.35, chestTurn: -0.3, kneeL: 0.3, kneeR: 0.3 }), pkMoK(0.55, { armFR: 0.6, armFL: 0.6, chestF: 0.7, kneeL: 0.9, kneeR: 0.9, hipFL: 0.8, drop: 0.12 }), pkMoK(0.8, { armFR: 0.5, chestF: 0.5, kneeL: 0.6, kneeR: 0.6, drop: 0.08 }), pkMoK(1, {})] },
  launcher: { dur: 0.6, contact: 0.45, clips: ["Lunge"], accent: 0.8, whole: true, keys: [pkMoK(0, {}), pkMoK(0.3, { armFR: -0.3, armOutR: 0.3, chestF: 0.45, kneeL: 0.9, kneeR: 0.9, hipFL: 0.7, hipFR: 0.4, drop: 0.12 }), pkMoK(0.45, { armFR: 2.6, elbowR: 0.1, chestF: -0.3, kneeL: 0.1, kneeR: 0.1, drop: -0.04 }), pkMoK(0.75, { armFR: 2.8, chestF: -0.2 }), pkMoK(1, {})] },
  airStrike: { dur: 0.45, contact: 0.5, clips: [], accent: 1, whole: true, keys: [pkMoK(0, { kneeL: 0.9, kneeR: 0.9, hipFL: 0.8, hipFR: 0.8 }), pkMoK(0.3, { armFR: 2.6, chestF: -0.2, kneeL: 1.2, kneeR: 1.2, hipFL: 1.0, hipFR: 1.0 }), pkMoK(0.5, { armFR: 0.4, chestF: 0.6, kneeL: 0.6, kneeR: 0.6, hipFL: 0.5, hipFR: 0.5 }), pkMoK(1, { kneeL: 0.6, kneeR: 0.6 })] },
  charge: { dur: 1.2, loop: true, clips: ["Channel"], accent: 0.6, whole: true, keys: [pkMoK(0, { chestF: 0.35, armFL: 0.7, armFR: 0.7, armOutL: -0.3, armOutR: -0.3, elbowL: 1.6, elbowR: 1.6, kneeL: 0.7, kneeR: 0.7, hipFL: 0.5, hipFR: 0.5, drop: 0.1 }), pkMoK(0.5, { chestF: 0.42, armFL: 0.75, armFR: 0.75, armOutL: -0.35, armOutR: -0.35, elbowL: 1.7, elbowR: 1.7, kneeL: 0.8, kneeR: 0.8, hipFL: 0.55, hipFR: 0.55, drop: 0.12 }), pkMoK(1, { chestF: 0.35, armFL: 0.7, armFR: 0.7, armOutL: -0.3, armOutR: -0.3, elbowL: 1.6, elbowR: 1.6, kneeL: 0.7, kneeR: 0.7, hipFL: 0.5, hipFR: 0.5, drop: 0.1 })] },
  castPoint: { dur: 0.6, contact: 0.5, clips: ["Cast_Fireball", "Cast"], accent: 0.3, keys: [pkMoK(0, {}), pkMoK(0.35, { armFR: 0.8, elbowR: 1.4, chestTurn: -0.25 }), pkMoK(0.5, { armFR: 1.55, elbowR: 0.05, chestTurn: 0.1, chestF: 0.1 }), pkMoK(0.8, { armFR: 1.45, elbowR: 0.1 }), pkMoK(1, {})] },
  castArea: { dur: 0.8, contact: 0.6, clips: ["Cast_Ice"], accent: 0.5, whole: true, keys: [pkMoK(0, {}), pkMoK(0.4, { armFL: 2.8, armFR: 2.8, chestF: -0.3, armOutL: 0.2, armOutR: 0.2 }), pkMoK(0.6, { armFL: 0.5, armFR: 0.5, armOutL: 0.6, armOutR: 0.6, chestF: 0.5, kneeL: 0.6, kneeR: 0.6, drop: 0.08 }), pkMoK(1, {})] },
  castBeam: { dur: 1.0, loop: true, clips: ["Channel"], accent: 0.9, keys: [pkMoK(0, { armFL: 1.5, armFR: 1.5, armOutL: -0.15, armOutR: -0.15, elbowL: 0.1, elbowR: 0.1, chestF: 0.2, kneeL: 0.3, kneeR: 0.3 }), pkMoK(0.5, { armFL: 1.55, armFR: 1.55, armOutL: -0.18, armOutR: -0.18, chestF: 0.24, kneeL: 0.32, kneeR: 0.32 }), pkMoK(1, { armFL: 1.5, armFR: 1.5, armOutL: -0.15, armOutR: -0.15, elbowL: 0.1, elbowR: 0.1, chestF: 0.2, kneeL: 0.3, kneeR: 0.3 })] },
  block: { dur: 0.6, loop: true, clips: ["Block"], accent: 0.2, keys: [pkMoK(0, { armFL: 1.2, armFR: 1.2, elbowL: 1.6, elbowR: 1.6, armOutL: -0.3, armOutR: -0.3, chestF: 0.15, kneeL: 0.3, kneeR: 0.3 }), pkMoK(1, { armFL: 1.2, armFR: 1.2, elbowL: 1.6, elbowR: 1.6, armOutL: -0.3, armOutR: -0.3, chestF: 0.15, kneeL: 0.3, kneeR: 0.3 })] },
  parry: { dur: 0.35, contact: 0.3, clips: ["Block"], accent: 0.6, keys: [pkMoK(0, {}), pkMoK(0.3, { armFR: 1.6, armOutR: 0.6, elbowR: 0.6, chestTurn: 0.4 }), pkMoK(0.6, { armFR: 1.2, armOutR: 1.0, elbowR: 0.3, chestTurn: 0.5 }), pkMoK(1, {})] },
  dodge: { dur: 0.5, clips: ["Roll"], accent: 0, whole: true, keys: [pkMoK(0, {}), pkMoK(0.2, { chestF: 0.9, kneeL: 1.6, kneeR: 1.6, hipFL: 1.4, hipFR: 1.4, armFL: 1.0, armFR: 1.0, drop: 0.3, roll: 1.2 }), pkMoK(0.6, { chestF: 1.0, kneeL: 1.8, kneeR: 1.8, hipFL: 1.5, hipFR: 1.5, drop: 0.35, roll: 5.0 }), pkMoK(0.85, { chestF: 0.4, kneeL: 0.8, kneeR: 0.8, drop: 0.12, roll: 6.28 }), pkMoK(1, { roll: 6.28 })] },
  hurtLight: { dur: 0.35, clips: ["Hurt"], accent: 0.3, keys: [pkMoK(0, {}), pkMoK(0.25, { chestF: -0.3, headF: -0.3, armOutL: 0.3, armOutR: 0.3 }), pkMoK(1, {})] },
  hurtHeavy: { dur: 0.6, clips: ["Hurt"], accent: 0.6, whole: true, keys: [pkMoK(0, {}), pkMoK(0.25, { chestF: -0.6, headF: -0.4, armOutL: 0.7, armOutR: 0.7, armFL: 0.5, armFR: 0.5, kneeL: 0.4, kneeR: 0.4, drop: 0.05 }), pkMoK(1, {})] },
  knockback: { dur: 0.9, clips: ["Hurt"], accent: 1, whole: true, keys: [pkMoK(0, {}), pkMoK(0.2, { chestF: -0.7, headF: -0.5, armOutL: 1.0, armOutR: 1.0, armFL: 0.9, armFR: 0.9, hipFL: 0.6, hipFR: 0.3, lie: 0.5 }), pkMoK(0.6, { chestF: -0.3, kneeL: 1.0, kneeR: 1.2, hipFL: 1.0, hipFR: 1.1, drop: 0.25, lie: 0.15 }), pkMoK(1, {})] },
  down: { dur: 0.8, hold: true, clips: [], accent: 1, whole: true, keys: [pkMoK(0, {}), pkMoK(0.5, { chestF: -0.3, kneeL: 1.0, kneeR: 1.0, hipFL: 0.8, hipFR: 0.8, drop: 0.3, lie: 0.6 }), pkMoK(1, { armOutL: 1.2, armOutR: 1.2, lie: 1.0, drop: 0.45 })] },
  revive: { dur: 1.0, clips: [], accent: 1, whole: true, keys: [pkMoK(0, { armOutL: 1.2, armOutR: 1.2, lie: 1.0, drop: 0.45 }), pkMoK(0.45, { chestF: 0.5, kneeL: 1.6, kneeR: 1.6, hipFL: 1.4, hipFR: 1.4, drop: 0.35, lie: 0.2 }), pkMoK(1, {})] },
  emote: { dur: 1.6, clips: ["Wave", "Victory", "Greet"], accent: 0, keys: [pkMoK(0, {}), pkMoK(0.2, { armFR: 2.6, armOutR: 0.6, elbowR: 0.5 }), pkMoK(0.4, { armFR: 2.6, armOutR: 1.0, elbowR: 0.2 }), pkMoK(0.6, { armFR: 2.6, armOutR: 0.6, elbowR: 0.5 }), pkMoK(0.8, { armFR: 2.6, armOutR: 1.0, elbowR: 0.2 }), pkMoK(1, {})] },
  throw: { dur: 0.6, contact: 0.5, clips: ["Throw"], accent: 0.3, keys: [pkMoK(0, {}), pkMoK(0.35, { armFR: 2.4, armOutR: 0.8, elbowR: 1.4, chestTurn: -0.5, chestF: -0.2 }), pkMoK(0.5, { armFR: 1.3, armOutR: 0.1, elbowR: 0.1, chestTurn: 0.4, chestF: 0.3 }), pkMoK(1, {})] },
  pickup: { dur: 0.8, contact: 0.5, clips: [], accent: 1, whole: true, keys: [pkMoK(0, {}), pkMoK(0.5, { chestF: 0.9, headF: 0.3, armFR: 1.2, armFL: 0.8, kneeL: 0.9, kneeR: 0.9, hipFL: 0.6, hipFR: 0.6, drop: 0.12 }), pkMoK(1, {})] },
  open: { dur: 0.8, contact: 0.5, clips: [], accent: 1, keys: [pkMoK(0, {}), pkMoK(0.35, { armFL: 1.4, armFR: 1.4, elbowL: 0.2, elbowR: 0.2, chestF: 0.25 }), pkMoK(0.6, { armFL: 1.1, armFR: 1.1, elbowL: 1.0, elbowR: 1.0, chestF: -0.1 }), pkMoK(1, {})] },
  use: { dur: 0.5, contact: 0.45, clips: [], accent: 1, keys: [pkMoK(0, {}), pkMoK(0.45, { armFR: 1.25, elbowR: 0.3, chestF: 0.15 }), pkMoK(1, {})] },
  hoe: { dur: 0.75, contact: 0.6, clips: [], accent: 1, whole: true, keys: [pkMoK(0, {}), pkMoK(0.35, { armFL: 2.4, armFR: 2.5, elbowL: 0.6, elbowR: 0.5, chestF: -0.25 }), pkMoK(0.6, { armFL: 0.8, armFR: 0.8, elbowL: 0.2, elbowR: 0.2, chestF: 0.75, kneeL: 0.5, kneeR: 0.4, drop: 0.06 }), pkMoK(1, {})] },
  water: { dur: 1.0, contact: 0.5, clips: [], accent: 1, keys: [pkMoK(0, {}), pkMoK(0.3, { armFR: 1.1, elbowR: 0.6, chestF: 0.3, chestSide: 0.15 }), pkMoK(0.7, { armFR: 1.2, elbowR: 0.4, chestF: 0.35, chestSide: 0.2 }), pkMoK(1, {})] },
  harvest: { dur: 0.8, contact: 0.55, clips: [], accent: 1, whole: true, keys: [pkMoK(0, {}), pkMoK(0.4, { chestF: 1.0, armFL: 1.4, armFR: 1.4, kneeL: 0.7, kneeR: 0.7, hipFL: 0.5, hipFR: 0.5, drop: 0.1 }), pkMoK(0.55, { chestF: 0.5, armFL: 1.8, armFR: 1.8, elbowL: 1.0, elbowR: 1.0 }), pkMoK(1, {})] },
  aimBow: { dur: 1.0, loop: true, clips: [], accent: 1, keys: [pkMoK(0, { armFL: 1.55, armOutL: 0.15, elbowL: 0.05, armFR: 1.4, armOutR: -0.5, elbowR: 2.0, chestTurn: -0.35 }), pkMoK(1, { armFL: 1.55, armOutL: 0.15, elbowL: 0.05, armFR: 1.4, armOutR: -0.5, elbowR: 2.0, chestTurn: -0.35 })] },
  fireBow: { dur: 0.3, contact: 0.1, clips: [], accent: 1, keys: [pkMoK(0, { armFL: 1.55, armFR: 1.4, armOutR: -0.5, elbowR: 2.0, chestTurn: -0.35 }), pkMoK(0.15, { armFL: 1.6, armFR: 1.3, armOutR: 0.4, elbowR: 0.6, chestTurn: -0.3 }), pkMoK(1, {})] },
  aimGun: { dur: 1.0, loop: true, clips: ["Shoot"], accent: 0.5, keys: [pkMoK(0, { armFL: 1.45, armFR: 1.5, armOutL: -0.25, armOutR: -0.1, elbowL: 0.35, elbowR: 0.05 }), pkMoK(1, { armFL: 1.45, armFR: 1.5, armOutL: -0.25, armOutR: -0.1, elbowL: 0.35, elbowR: 0.05 })] },
  fireGun: { dur: 0.2, contact: 0.05, clips: ["Shoot"], accent: 0.6, keys: [pkMoK(0, { armFL: 1.45, armFR: 1.5, armOutL: -0.25, elbowL: 0.35 }), pkMoK(0.2, { armFL: 1.65, armFR: 1.75, armOutL: -0.25, elbowL: 0.45, chestF: -0.08 }), pkMoK(1, { armFL: 1.45, armFR: 1.5, armOutL: -0.25, elbowL: 0.35 })] },
  takeoff: { dur: 0.18, clips: [], accent: 1, whole: true, keys: [pkMoK(0, {}), pkMoK(0.5, { kneeL: 0.7, kneeR: 0.7, hipFL: 0.5, hipFR: 0.5, chestF: 0.1, armFL: -0.4, armFR: -0.4, drop: 0.08 }), pkMoK(1, { armFL: 0.9, armFR: 0.9, kneeL: 0.2, kneeR: 0.2 })] },
  landSoft: { dur: 0.22, clips: [], accent: 1, whole: true, keys: [pkMoK(0, { kneeL: 0.3, kneeR: 0.3 }), pkMoK(0.35, { kneeL: 0.6, kneeR: 0.6, hipFL: 0.45, hipFR: 0.45, chestF: 0.08, drop: 0.06 }), pkMoK(1, {})] },
  landHard: { dur: 0.45, clips: [], accent: 1, whole: true, keys: [pkMoK(0, { kneeL: 0.4, kneeR: 0.4 }), pkMoK(0.25, { kneeL: 1.5, kneeR: 1.5, hipFL: 1.2, hipFR: 1.2, chestF: 0.3, armFL: 0.5, armFR: 0.5, armOutL: 0.5, armOutR: 0.5, drop: 0.2 }), pkMoK(1, {})] },
  ledgeUp: { dur: 0.7, clips: ["Climb"], accent: 0.6, whole: true, keys: [pkMoK(0, { armFL: 2.8, armFR: 2.8, elbowL: 0.2, elbowR: 0.2 }), pkMoK(0.45, { armFL: 1.2, armFR: 1.2, elbowL: 1.6, elbowR: 1.6, hipFL: 1.4, kneeL: 1.6, chestF: 0.5 }), pkMoK(0.8, { armFL: 0.3, armFR: 0.3, hipFL: 0.9, kneeL: 1.0, chestF: 0.4 }), pkMoK(1, {})] },
};
/* Continuous states: a pose held while the state lasts, with a little life in it. t is time in the state, x the frame's state (gait, steer). */
const PK_MO_STATE = {
  glide: (t) => ({ armOutL: 1.35, armOutR: 1.35, armFL: 0.15 + Math.sin(t * 2.2) * 0.05, armFR: 0.15 - Math.sin(t * 2.2) * 0.05, hipFL: -0.25, hipFR: -0.2, kneeL: 0.25, kneeR: 0.3, chestF: 0.35 }),
  ride: (t, x) => { const g = Math.min(1, (x && x.gait) || 0), b = Math.sin(t * (4 + g * 8)) * (0.04 + g * 0.1); return { hipFL: 1.25, hipFR: 1.25, armOutL: 0, kneeL: 1.4, kneeR: 1.4, legOut: 0.35, armFL: 0.75, armFR: 0.75, elbowL: 0.9, elbowR: 0.9, chestF: 0.12 + g * 0.18 + b, drop: 0 }; },
  drive: (t, x) => { const s = Math.max(-1, Math.min(1, (x && x.steer) || 0)); return { hipFL: 1.4, hipFR: 1.4, kneeL: 1.35, kneeR: 1.35, armFL: 1.0, armFR: 1.0, elbowL: 0.65, elbowR: 0.65, armOutL: -0.2 + s * 0.15, armOutR: -0.2 - s * 0.15, chestTurn: s * 0.18, chestF: 0.1 }; },
  steer: (t, x) => { const s = Math.max(-1, Math.min(1, (x && x.steer) || 0)); return { armOutL: s * 0.15, armOutR: -s * 0.15, chestTurn: s * 0.18, chestSide: s * 0.06 }; }, /* the turn of the wheel alone, over a seated clip */
  rideLean: (t, x) => { const g = Math.min(1, (x && x.gait) || 0); return { chestF: g * 0.18 + Math.sin(t * (4 + g * 8)) * (0.03 + g * 0.08) }; }, /* the rider's lean and bob by gait, over a seated clip */
  carry1: () => ({ armFR: 0.55, elbowR: 1.35, armOutR: -0.15 }),
  carry2: (t) => ({ armFL: 0.95, armFR: 0.95, elbowL: 0.55, elbowR: 0.55, armOutL: -0.15, armOutR: -0.15, chestF: -0.08 + Math.sin(t * 6) * 0.02 }),
  hide: (t) => ({ kneeL: 1.75, kneeR: 1.75, hipFL: 1.45, hipFR: 1.45, chestF: 0.55, headF: 0.3, armFL: 0.6, armFR: 0.6, elbowL: 1.3, elbowR: 1.3, drop: 0.32 + Math.sin(t * 1.4) * 0.005 }),
  climbSide: (t) => { const s = Math.sin(t * 5); return { armFL: 2.3, armFR: 2.3, armOutL: 0.4 + s * 0.35, armOutR: 0.4 - s * 0.35, elbowL: 0.5, elbowR: 0.5, hipFL: 0.4 + s * 0.2, hipFR: 0.4 - s * 0.2, kneeL: 0.6, kneeR: 0.6 }; },
  rise: () => ({ armFL: 0.8, armFR: 0.8, kneeL: 0.5, kneeR: 0.7, hipFL: 0.5, hipFR: 0.65 }),
  apex: () => ({ armFL: 0.55, armFR: 0.55, armOutL: 0.35, armOutR: 0.35, kneeL: 0.85, kneeR: 0.85, hipFL: 0.75, hipFR: 0.75 }),
  fall: (t) => ({ armFL: 0.6 + Math.sin(t * 7) * 0.05, armFR: 0.6 - Math.sin(t * 7) * 0.05, armOutL: 0.8, armOutR: 0.8, kneeL: 0.35, kneeR: 0.5, hipFL: 0.25, hipFR: 0.35 }),
};
/* What each kit's actions play. A kit calls ctl.motion(kitAction) and gets the motion here; every entry is a motion that is not standing still. */
const PK_MO_KIT = {
  "anime-arena": { L1: "strike1", L2: "strike2", L3: "strike3", L4: "strike3", launch: "launcher", heavy: "heavy", air: "airStrike", charge: "charge", shot: "castPoint", beam: "castBeam", dash: "dodge", blink: "dodge", dodge: "dodge", parry: "parry", perfect: "parry", hurt: "hurtLight", knock: "knockback", ult: "castArea", overdrive: "charge", transform: "charge", win: "emote" },
  adventure: { climbSide: "climbSide", ledge: "ledgeUp", glide: "glide", fire: "castPoint", open: "open", push: "use", turn: "use", pickup: "pickup" },
  western: { ride: "ride", whistle: "emote", brush: "use", feed: "use", aim: "aimGun", shot: "fireGun", pelt: "harvest", rest: "hide", sold: "use" },
  farm: { till: "hoe", plant: "pickup", water: "water", harvest: "harvest", collect: "pickup", sold: "use", feed: "use", gift: "use", decor: "use", upgrade: "use" },
  royale: { shoot: "fireGun", aim: "aimGun", build: "use", gather: "strike1", use: "use", sel: "use", down: "down", revive: "revive" },
  moba: { "0": "castPoint", "1": "castArea", "2": "castPoint", "3": "castBeam", attack: "strike1" },
  dungeon: { strike: "strike1", kick: "strike2", execute: "heavy", aoe: "castArea", chain: "castPoint", dot: "castPoint", heal: "castArea", hot: "castPoint", guard: "block", ward: "block", taunt: "emote", rally: "emote", refill: "use", blink: "dodge", dash: "dodge", veil: "castArea" },
  horror: { hide: "hide", carry: "carry1", carryHeavy: "carry2", pick: "pickup", drop: "use", extract: "use", revive: "revive", ping: "emote", emote: "emote", down: "down" },
  kart: { drive: "drive" },
  obby: { checkpoint: "emote", finish: "emote", bounce: "takeoff", knock: "knockback", respawn: "landSoft" }, /* closer 9 */
  horde: { hurt: "hurtLight", level: "emote", down: "down", won: "emote" }, /* closer 9 */
  towers: { build: "use", upgrade: "use", sell: "use", target: "use", call: "emote" }, /* closer 9 */
};
const PK_MO_RATE = 27; /* rad/s: the fastest a joint is shown to turn (a strike at three times its speed stays under it) */
const pkMoSmooth = (a) => a * a * (3 - 2 * a);
/** The channels of a motion at u (0..1), smoothly between its keys. */
function pkMotionAt(name, u) {
  const m = PK_MOTION[name]; if (!m) return {}; const ks = m.keys; if (m.loop) u = ((u % 1) + 1) % 1; else u = Math.max(0, Math.min(1, u));
  let i = 0; while (i < ks.length - 2 && ks[i + 1][0] < u) i++; const [ua, a] = ks[i], [ub, b] = ks[Math.min(ks.length - 1, i + 1)], k = ub > ua ? pkMoSmooth(Math.max(0, Math.min(1, (u - ua) / (ub - ua)))) : 1, out = {};
  for (const c of PK_MO_CH) { const va = a[c] || 0, vb = b[c] || 0; if (va || vb) out[c] = va + (vb - va) * k; } return out;
}
/** Seconds into the motion when the blow lands, at play speed 1. */
const pkMotionContact = (name) => { const m = PK_MOTION[name]; return m && m.contact != null ? m.contact * m.dur : null; };
/** The play speed that puts a motion's contact on the game's hit window (hitAt seconds after the press). */
const pkMotionSpeed = (name, hitAt) => { const c = pkMotionContact(name); return c && hitAt > 0 ? Math.max(0.4, Math.min(4, c / hitAt)) : 1; };
/** The phase of a jump from the frame: just left the ground, rising, near the top, falling, or the landing (soft or hard by the speed of impact). */
function pkJumpPhase(o) { if (o.landed) return o.impact > 12 ? "landHard" : "landSoft"; if (!o.air) return null; if (o.airT != null && o.airT < 0.12 && o.vy > 1) return "takeoff"; return o.vy > 2.2 ? "rise" : o.vy < -2.2 ? "fall" : "apex"; }
/** The motion a kit action plays. */
const pkMotionForKit = (kit, action) => (PK_MO_KIT[kit] && PK_MO_KIT[kit][action]) || (PK_MOTION[action] || PK_MO_STATE[action] ? action : null);
/* ---------- the joints of any rig ---------- */
const PK_MO_ROLE = [["hips", /hips|pelvis/], ["chest", /chest|spine_?0?[23]$|spine2|upperchest|^torso$/], ["spine", /spine_?0?1?$|^spine$|spine1|^abdomen$/], ["neck", /neck/], ["head", /head(?!.*(end|top))/], ["fa", /forearm|lowerarm|elbow/], ["ua", /upper_?arm|^arm$|(?<!fore|lower)arm$/], ["hand", /hand$|^fist$/], ["sh", /shin|calf|lowerleg|knee|(?<!up|upper|thigh)leg$/], ["th", /thigh|up_?leg|upperleg/], ["ft", /foot$|ankle/]];
/** The figure's joints found by name, whatever rig it carries (Mixamo "mixamorig:LeftForeArm", the model maker or engine "forearm_l", "L_Forearm"). */
function pkMotionJoints(root) {
  const J = {}; root.traverse((b) => { if (!b.isBone) return; const raw = String(b.name).replace(/\s+/g, ""), glued = /[a-z]([LR])$/.exec(raw); /* FIX-STANDIN: a side letter glued to the end ("UpperArmL", "FootR", library) */
    let n = (glued ? raw.slice(0, -1) : raw).toLowerCase().replace(/^mixamorig\d*[:_]?/, ""); const L = (glued && glued[1] === "L") || /left|(^|[_.\-])l([_.\-]|$)|_l$|\.l$/.test(n), R = (glued && glued[1] === "R") || /right|(^|[_.\-])r([_.\-]|$)|_r$|\.r$/.test(n);
    n = n.replace(/left|right/g, "").replace(/(^|[_.\-])[lr]([_.\-]|$)/g, "$1$2").replace(/[_.\-]+$/g, "").replace(/^[_.\-]+/g, "");
    for (const [role, re] of PK_MO_ROLE) if (re.test(n)) { const key = /^(ua|fa|hand|th|sh|ft)$/.test(role) ? role + (L ? "L" : R ? "R" : "") : role; if ((L || R || !/^(ua|fa|hand|th|sh|ft)$/.test(role)) && !J[key]) J[key] = b; break; } });
  return J;
}
const _moQ = new THREE.Quaternion(), _moQ2 = new THREE.Quaternion(), _moV = new THREE.Vector3(), _moF = new THREE.Vector3(), _moS = new THREE.Vector3(), _moU = new THREE.Vector3(0, 1, 0);
/** Turns a bone by ang about a world axis (in its parent's space), on top of the pose the clips gave it. */
function pkMoTurn(b, axis, ang) { if (!b || !ang) return; const p = b.parent; if (!p) return; p.getWorldQuaternion(_moQ2); _moV.copy(axis).applyQuaternion(_moQ2.invert()).normalize(); b.quaternion.premultiply(_moQ.setFromAxisAngle(_moV, ang)); }
/** Lays channels (weighted by w) on a rigged figure. face: the figure's group (its facing and height). */
function pkMotionApplyBones(J, ch, w, face) {
  if (!w || !face) return; face.updateWorldMatrix(true, true); face.getWorldQuaternion(_moQ2); _moF.set(0, 0, 1).applyQuaternion(_moQ2); _moF.y = 0; _moF.normalize(); _moS.set(_moF.z, 0, -_moF.x); /* _moS: the figure's left */
  const g = (k) => (ch[k] || 0) * w;
  const bend = g("chestF"); if (J.spine) { J.spine.updateWorldMatrix(true, false); pkMoTurn(J.spine, _moS, bend * 0.5); } if (J.chest) { J.chest.updateWorldMatrix(true, false); pkMoTurn(J.chest, _moS, bend * 0.5); pkMoTurn(J.chest, _moU, g("chestTurn")); pkMoTurn(J.chest, _moF, -g("chestSide")); } else if (J.spine) { pkMoTurn(J.spine, _moU, g("chestTurn")); }
  if (J.head) { J.head.updateWorldMatrix(true, false); pkMoTurn(J.head, _moS, g("headF")); }
  for (const s of ["L", "R"]) { const sg = s === "L" ? 1 : -1;
    const ua = J["ua" + s], fa = J["fa" + s], th = J["th" + s], sh = J["sh" + s];
    if (ua) { ua.updateWorldMatrix(true, false); pkMoTurn(ua, _moS, -g("armF" + s)); pkMoTurn(ua, _moF, sg * g("armOut" + s)); }
    if (fa) { fa.updateWorldMatrix(true, false); pkMoTurn(fa, _moS, -g("elbow" + s)); }
    if (th) { th.updateWorldMatrix(true, false); pkMoTurn(th, _moS, -g("hipF" + s)); if (ch.legOut) pkMoTurn(th, _moF, sg * ch.legOut * w); }
    if (sh) { sh.updateWorldMatrix(true, false); pkMoTurn(sh, _moS, g("knee" + s)); } }
}
/** The whole-body part of a motion (a roll, lying down, the hips sinking) as offsets for the figure's inner group: rx about its side, dy up; h is its height. */
function pkMotionRoot(ch, w, h) { const H = h || 1.8, roll = (ch.roll || 0) * w, lie = (ch.lie || 0) * w, drop = (ch.drop || 0) * w; return { rx: roll - lie * Math.PI / 2, dy: -drop * H + lie * 0.12 * H + (roll ? Math.abs(Math.sin(roll / 2)) * 0.25 * H : 0) }; }
const _moX = new THREE.Vector3(1, 0, 0), _moWS = new THREE.Vector3();
/** One figure's motion: its player, its joints (J), the group the whole body turns and sinks by (root, whose parent's +z is the figure's
    front) and its height. Whatever a frame changes is saved and put back at the start of the next (pkMotionUndo), so nothing adds up
    and the figure's own walk, clips and poses always start from their own pose. */
const pkMotionRig = (J, root, h) => ({ p: pkMotionPlayer(), J: J || {}, root, h: h || 1.8, saved: [] });
function pkMotionUndo(M) { if (!M) return; for (let i = M.saved.length - 1; i >= 0; i--) { const [o, q, p] = M.saved[i]; o.quaternion.copy(q); if (p) o.position.copy(p); } M.saved.length = 0; }
/** Steps the motion and lays this frame's pose on the figure; x as pkMotionPlayer().step takes it. face: the group that faces the way the figure looks. */
function pkMotionFrame(M, dt, x, face) {
  const ch = M.p.step(dt, x), js = Object.values(M.J).filter(Boolean), limbs = js.length >= 4; for (const b of js) M.saved.push([b, b.quaternion.clone(), null]);
  if (limbs) pkMotionApplyBones(M.J, ch, 1, face);
  if (M.root) { M.saved.push([M.root, M.root.quaternion.clone(), M.root.position.clone()]); const r = pkMotionRoot(ch, 1, M.h), lean = limbs ? 0 : (ch.chestF || 0) * 0.55 + (ch.headF || 0) * 0.2, turn = limbs ? 0 : (ch.chestTurn || 0) * 0.6;
    if (r.rx + lean) M.root.quaternion.premultiply(_moQ.setFromAxisAngle(_moX, r.rx + lean)); if (turn) M.root.quaternion.premultiply(_moQ.setFromAxisAngle(_moU, turn));
    if (r.dy) { const ps = M.root.parent ? M.root.parent.getWorldScale(_moWS).y || 1 : 1; M.root.position.y += r.dy / ps; } }
  /* no pop on any joint: whatever set this frame's pose (a clip cut short by the next, a pose of the engine, a motion), no joint turns
     faster than PK_MO_RATE from where it was shown last frame; it catches up over the next frames instead of jumping */
  /* a stride that is only a clip playing on (run, sprint) is not a pop: its legs may turn as fast as the clip turns them, or a planted foot would lag
     behind the body and slide (our own heroes' sprint slid 2.3 m/s under this cap) */
  if (M.prev) { const cap = PK_MO_RATE * Math.max(1, (x && x.rateK) || 1) * Math.min(0.05, Math.max(1 / 240, dt)); for (const b of js) { const q0 = M.prev.get(b); if (q0 && q0.angleTo(b.quaternion) > cap) b.quaternion.copy(_moQ.copy(q0).rotateTowards(b.quaternion, cap)); } } else M.prev = new Map();
  for (const b of js) { const q0 = M.prev.get(b); if (q0) q0.copy(b.quaternion); else M.prev.set(b, b.quaternion.clone()); }
  return ch;
}
/** Lays channels on an engine plain figure (pivots for arms and legs, a body group). Its walk sets the swing each frame; the rest
    angles out to the side and the body's turn are set here from what they were at rest, so nothing adds up over frames. */
function pkMotionApplyPlain(P, ch, w, h) {
  if (!P) return; const g = (k) => (ch[k] || 0) * w, H = h || 1.75;
  if (P.arms) { if (!P._rz) P._rz = P.arms.map((a) => a.rotation.z); P.arms[0].rotation.x -= g("armFR") + g("elbowR") * 0.35; P.arms[1].rotation.x -= g("armFL") + g("elbowL") * 0.35; P.arms[0].rotation.z = P._rz[0] - g("armOutR"); P.arms[1].rotation.z = P._rz[1] + g("armOutL"); }
  if (P.legs) { P.legs[0].rotation.x -= g("hipFR") - g("kneeR") * 0.3; P.legs[1].rotation.x -= g("hipFL") - g("kneeL") * 0.3; }
  if (P.body) { const r = pkMotionRoot(ch, w, H); P.body.rotation.x += g("chestF") * 0.6 + r.rx; P.body.rotation.y = g("chestTurn"); P.body.position.y += r.dy; }
}
/** A motion player for one figure: plays a named motion (with its clip if the figure has one) and the states the frame asks for, and
    blends them in and out so no pose jumps between two frames. clipPlay(names, speed, whole) plays a clip if the figure has one and says so. */
function pkMotionPlayer() {
  const P = { cur: null, t: 0, speed: 1, w: 0, accent: 1, state: null, st: 0, sw: 0, prevState: null, last: {}, jump: null, jt: 0, wasAir: false, airT: 0, vyPeak: 0,
    /** starts a motion; o.hitAt puts its contact on the hit window, o.speed overrides */
    play(name, o = {}, clipPlay) { const m = PK_MOTION[name]; if (!m) return false; const sp = o.speed || (o.hitAt ? pkMotionSpeed(name, o.hitAt) : 1); let clip = false; if (clipPlay && m.clips && m.clips.length) clip = !!clipPlay(m.clips, sp, !!m.whole, m.dur);
      P.cur = name; P.t = 0; P.speed = sp; P.accent = clip ? (m.accent ?? 0.3) : 1; P.clip = clip; return true; },
    stop() { P.cur = null; },
    /** this frame's channels and their weight; x: { state, gait, steer, air, vy, landed, impact } */
    step(dt, x = {}) {
      /* jumps by vertical speed */ const air = !!x.air; if (air) P.airT += dt; else P.airT = 0; if (air) P.vyPeak = Math.min(P.vyPeak, x.vy || 0);
      let jp = null; if (!air && P.wasAir) { jp = pkJumpPhase({ landed: true, impact: -P.vyPeak }); P.vyPeak = 0; if (!P.cur || !PK_MOTION[P.cur] || PK_MOTION[P.cur].loop) { P.play(jp); if (x.jumpClips) P.accent = 0.4; } } else if (air && !x.state) jp = pkJumpPhase({ air: true, vy: x.vy || 0, airT: P.airT }); if (air && !P.wasAir && jp === "takeoff" && !P.cur) { P.play("takeoff"); if (x.jumpClips) P.accent = 0.4; } P.wasAir = air;
      const want = x.state || (air && jp && PK_MO_STATE[jp] ? jp : null);
      if (want !== P.state) { P.prevState = P.state; P.state = want; P.st = 0; } P.st += dt;
      const fadeS = 0.14; P.sw = want ? Math.min(1, P.sw + dt / fadeS) : Math.max(0, P.sw - dt / fadeS);
      let ch = {}; const sname = P.state || P.prevState; if (sname && PK_MO_STATE[sname]) { const s = PK_MO_STATE[sname](P.st, x); const sw = P.sw * (x.stateW ?? 1); for (const k in s) ch[k] = (s[k] || 0) * sw; }
      if (P.cur) { const m = PK_MOTION[P.cur]; P.t += dt * P.speed; const u = P.t / m.dur; if (!m.loop && !m.hold && u >= 1) P.cur = null; else { const a = pkMotionAt(P.cur, m.hold ? Math.min(1, u) : u), fi = Math.min(1, (P.t / m.dur) / 0.12), fo = m.loop || m.hold ? 1 : Math.min(1, (1 - u) / 0.12), w = Math.min(fi, fo) * P.accent; for (const k in a) ch[k] = (ch[k] || 0) * (1 - w) + a[k] * w; if (a.roll && P.accent > 0) ch.roll = a.roll; } }
      /* no pop: each channel moves at most so far in one frame */ const lim = Math.max(0.08, dt * 14); for (const k of PK_MO_CH.concat(["legOut"])) { const v = ch[k] || 0, l = P.last[k] || 0; if (k === "roll") { P.last[k] = v; continue; } const d = Math.max(-lim, Math.min(lim, v - l)); ch[k] = l + d; P.last[k] = ch[k]; }
      return ch; },
    /** seconds of the current motion and whether it has reached its blow */
    get hitNow() { const m = P.cur && PK_MOTION[P.cur]; return !!(m && m.contact != null && P.t >= m.contact * m.dur); },
  };
  return P;
}
/** front MOTION: a kit's action played on the hero through its controller (ctl.motion), named as the kit names it (PK_MO_KIT). A state
    (glide, ride, hide, carry) is held instead, until pkMotionHold lets it go. Returns the motion played, or null; ctl.lastMotion keeps it. */
function pkMotionKit(ctl, kit, action, o) { try { const n = pkMotionForKit(kit, String(action)); if (!n || !ctl) return null; ctl.lastMotion = n; ctl.motionLog = (ctl.motionLog || []).slice(-30).concat([[kit, String(action), n]]); if (PK_MO_STATE[n] && !PK_MOTION[n]) { ctl.motionState = n; return n; } if (ctl.motion) ctl.motion(n, o); return n; } catch (e) { return null; } }
/** front MOTION: holds a kit's state on the hero while on is true, and lets go of it (only it) when on turns false. */
function pkMotionHold(ctl, kit, action, on) { if (!ctl) return; const n = pkMotionForKit(kit, action) || action; if (on) { if (ctl.motionState !== n) pkMotionKit(ctl, kit, action); } else if (ctl.motionState === n) ctl.motionState = null; }
