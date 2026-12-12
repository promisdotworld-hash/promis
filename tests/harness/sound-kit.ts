// @ts-nocheck
// front SOUND: a real kit world in node with the recorded Web Audio stand-in, and a way to hear what one frame of its sound plays.
import { planFor } from "./see-world";
import { KITS } from "@/lib/kits/index";
import { StubContext } from "./audio-stub.mjs";

export const PROMPTS = { kart: "a kart race through a candy kingdom", adventure: "an adventure in a green valley with ruins to explore", "anime-arena": "an anime fight between two rival warriors on a shattered moon", obby: "a rainbow obstacle course in the clouds", horde: "survive the zombie night in a neon city", western: "a frontier town in the wild west with my horse", farm: "grow magical pumpkins in a sleepy valley village", towers: "defend the crystal from goblins in a canyon", royale: "a 12-player battle royale on a toy island", moba: "a three-lane battle of mages in a jungle temple", dungeon: "a dwarven dungeon raid with a healer and a tank", horror: "a haunted mansion where we collect relics before it finds us" };

export async function kitSound(E, kit) {
  const prompt = PROMPTS[kit], K = KITS[kit]; let bp = planFor(prompt).bp; if (K && K.apply) { const r = K.apply(bp, prompt); bp = (r && r.bp) || r || bp; }
  globalThis.AudioContext = StubContext; globalThis.__pkSound = null; globalThis.__pkSoundWorld = null;
  const w = await E.kit.blueprintWorld(bp, {});
  const pre = !!(w.sound && w.sound.engine.started);
  globalThis.dispatchEvent({ type: "pointerdown", target: globalThis.document.body, preventDefault() {}, stopPropagation() {} });
  const eng = w.sound.engine, heard = [];
  const p0 = eng.play.bind(eng), h0 = eng.hold.bind(eng);
  eng.play = (n, o) => { heard.push(n); return p0(n, o); }; eng.hold = (n, o) => { heard.push("hold:" + n); return h0(n, o); };
  const step = (n = 1) => { heard.length = 0; for (let i = 0; i < n; i++) { eng.ctx.t += 1 / 60; w.sound.tick(1 / 60); } return [...heard]; };
  const cpu = (n = 300) => { const t0 = process.hrtime.bigint(); for (let i = 0; i < n; i++) { eng.ctx.t += 1 / 60; w.sound.tick(1 / 60); } return Number(process.hrtime.bigint() - t0) / 1e6 / n; };
  return { w, eng, step, cpu, pre, bp };
}
