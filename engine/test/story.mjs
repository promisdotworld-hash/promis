// The story film: the camera rests at each act's place and flies between them; the hero waits where it is heading.
export default async ({ p, shot, sleep }) => {
  await sleep(30000); // the library models arrive
  const info = async () => p.evaluate(() => ({ s: game.story(), cam: [game.camera.position.x, game.camera.position.y, game.camera.position.z].map((v) => +v.toFixed(1)), hero: [game.player.x, game.player.z].map((v) => +v.toFixed(1)) }));
  const out = [];
  for (const [i, pr] of [0, 0.65, 1, 3].entries()) { await p.evaluate((x) => { game.story(x); for (let k = 0; k < 70; k++) game.step(0.05); }, pr); await sleep(2500); await shot("story" + i); out.push(await info()); }
  console.log("STORY " + JSON.stringify(out));
};
