/* DETEMPLATE: a live check (not a test) of the critic's claims and the chat on two designs, with the real model. Prints what it read.
 *   set -a; . ./.env.local; set +a; node_modules/.bin/vite-node --config vitest.config.ts scripts/detemplate-live.ts */
import anime0 from "../tests/fixtures/visual-anime.json";
import { VisualAnalysis } from "@/lib/visual/schema";
import { lockFrom } from "@/lib/visual/style-lock";
import { blueprintFrom } from "@/lib/visual/blueprint";
import { reviewWorld } from "@/lib/review";
import { agentOps } from "@/lib/creation/world-agent";
import type { ModelCall } from "@/lib/anthropic";

const A = VisualAnalysis.parse(anime0);
const designs = [
  { words: "Ett äventyr bland molnen. Du är Puff, en liten fluffig molnvarelse som kan regna på saker. Flytande molnöar i solnedgång med regnbågsbroar.", chat: "gör det gulligare och lägg till massa fordon",
    gdd: { title: "Puff och Solstrålarna", lines: ["Title: Puff och Solstrålarna", "Pitch: A small cloud creature rescues stolen sunbeams across floating cloud islands.", "World: floating, about 300 m, sunset, clear. Cloud islands joined by rainbow bridges", "Space Sun Isle: rescue the first sunbeam. Looks: soft cloud, warm light", "Space Windmill Village: help the cloud folk water their gardens. Looks: windmills, small cloud houses", "Space Storm Peak: the boss fight. Looks: dark cloud, lightning", "Landmarks: rainbow bridge; giant windmill", "Hero Puff: a small round fluffy cloud with big eyes; blows gusts and rains on things", "Enemy Storm cloud: dark, angry; throws lightning", "Art: palette peach, rose, gold, sky blue; materials soft cloud, painted wood; shapes round and puffy; lighting warm sunset; feel a gentle picture book"] } },
  { words: "katter som rånar en bank i en neonstad i regnet, PvP om bytet", chat: "vart är bilarna?",
    gdd: { title: "Kattkassan", lines: ["Title: Kattkassan", "Pitch: Cat thieves race rival crews to crack a bank vault in a rainy neon city.", "World: open, about 300 m, night, rain. A neon city block with a bank in the middle", "Space Bank Hall: sneak past lasers. Looks: marble, crystal chandeliers", "Space Vault: crack the lock. Looks: round steel door", "Space Back Alley: the getaway car waits. Looks: puddles, neon signs", "Landmarks: bank tower; getaway car", "Hero Miso: a slim black cat with a glowing eye mask", "Enemy Rival crew: other cats; steal your loot", "Art: palette black, pink, cyan; materials wet asphalt, marble, steel; shapes tall and sharp; lighting neon night; feel neo-noir"] } },
];

async function main() {
  const sink: ModelCall[] = [];
  for (const d of designs) {
    const bp = blueprintFrom(A, lockFrom(A, { prompt: "x" }), { prompt: "x", tier: "standard" }) as unknown as Record<string, unknown>; bp.gdd = d.gdd;
    const { review } = await reviewWorld({ words: d.words, bp: bp as never, model: true, sink });
    console.log(`\n=== ${d.gdd.title}\nCRITIC: ${review.line}\nclaims: ${review.verdicts.map((v) => `${v.claim.kind}:${v.claim.text}=${v.state}`).join(" | ")}`);
    const r = await agentOps(d.chat, bp as never, [], null, { sink });
    console.log(`CHAT "${d.chat}": answer: ${r.answer}\nops: ${JSON.stringify(r.ops).slice(0, 600)}`);
  }
  const usd = sink.reduce((t, c) => t + ((c as { usd?: number }).usd ?? 0), 0);
  console.log(`\ncalls: ${sink.length}, usd (metered): ${usd.toFixed(4)}`);
}
main().catch((e) => { console.error("FAILED", e?.message ?? e); process.exit(1); });
