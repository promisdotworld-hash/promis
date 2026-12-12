import { it, expect } from "vitest";
import { validateFiles } from "@/lib/validate";
import { fallbackDna } from "@/lib/fallback";
import { ProjectDNA } from "@/lib/dna";
it("accepts a game written on the Kit (own title screen, no createGame)", () => {
  const d = fallbackDna("A stealth game"); const dna = ProjectDNA.parse({ ...d, technical: { ...d.technical, kind: "game", gameStyle: "free" } });
  const files: Record<string, string> = { "index.html": '<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width"><title>x</title></head><body><main><h1>X</h1><p>A stealth game in an alternate history, with a courier, a plank and a long night ahead.</p><a href="play.html">Play</a></main></body></html>', "play.html": '<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width"><title>x</title></head><body><div id="game"></div><script type="module" src="assets/js/game.js"></script></body></html>', "assets/js/promis-game.js": "export const kit = {};", "assets/js/game.js": 'import { kit } from "./promis-game.js";\nconst { THREE } = kit;\n' };
  const errs = validateFiles(files, dna).filter((f) => f.severity === "error" && /data-play|createGame/.test(f.message));
  expect(errs).toEqual([]);
  files["assets/js/game.js"] = 'import { nothing } from "./x.js";';
  expect(validateFiles(files, dna).some((f) => /createGame/.test(f.message))).toBe(true);
});
