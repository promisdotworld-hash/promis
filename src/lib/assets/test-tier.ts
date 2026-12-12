/**
 * TESTMODE: the test tier, for play-testing worlds live. A world still gets its OWN made models (its hero, its buildings and things, drawn in
 * its own style), so a tester sees what the world really looks like; only the makers are the cheapest Promis already uses:
 *   pictures: fal nano-banana (about 0.04 USD), never nano-banana-pro, gpt-image or Tripo's own picture;
 *   buildings and things: Trellis per piece, cut from sheets (about 0.02 USD each), the weapon and the signature thing on the sheet too;
 *   figures: Tripo v3.1 from the picture (0.30 USD, cheaper than Hunyuan3D at 0.375); the hero is rigged by Tripo (0.25 USD), other figures
 *   in house for nothing; when Tripo cannot make one (no credit), the figure stays one of Promis's own engine figures;
 *   one view per thing (never four), and a smaller first-world target, so fewer things of its own.
 * FALFIG (1 Dec 2026, Tripo had no credit; the owner topped up fal): in a test world figures are ALWAYS made at fal, whether or not Tripo has
 * credit, so a test never depends on Tripo: the picture by nano-banana (0.04), the hero by Hunyuan3D v3 (0.375), every other figure and creature
 * by Trellis (0.02), all rigged in house (no Tripo motion); a vehicle of the kit (the kart) is drawn alone and made by Trellis (0.06).
 * The cache is used as always. Only an admin's world can be made this way, and only when the admin asked for it (the switch in /admin, or
 * test: true on the creation request). Nobody else's world is ever touched by it.
 */
type Env = Record<string, string | undefined>;
export const TEST_WORLD_USD = 0.75;
export const TEST_FIGURE_DRAW = "fal-ai/nano-banana";

/** Whether an account is one of the deployment's admins (PROMIS_ADMIN_EMAILS, or PROMIS_ADMIN_WALLETS). No list set: nobody is. */
export function adminAccount(a: { email?: string | null; wallet?: string | null } | null | undefined, env: Env = process.env): boolean {
  if (!a) return false;
  const emails = (env.PROMIS_ADMIN_EMAILS ?? "").toLowerCase().split(/[\s,]+/).filter(Boolean), wallets = (env.PROMIS_ADMIN_WALLETS ?? "").toLowerCase().split(/[\s,]+/).filter(Boolean);
  return (!!a.email && emails.includes(a.email.toLowerCase())) || (!!a.wallet && wallets.includes(a.wallet.toLowerCase()));
}
/** The test tier applies only to an admin's world, and only when the admin asked: the request's own flag, or the switch in the settings. */
export function testTierWanted(o: { account: { email?: string | null; wallet?: string | null } | null | undefined; flag?: boolean | null; settings?: { testTier?: boolean } | null; env?: Env }): boolean {
  if (!adminAccount(o.account, o.env ?? process.env)) return false;
  return o.flag === true || (o.flag !== false && o.settings?.testTier === true);
}
/** The env a test-tier world is made with: the same pipeline, the cheapest makers. */
export function testEnv(env: Env = process.env): Env {
  return { ...env, PROMIS_TEST_TIER: "on", PROMIS_VIEWS: "one", PROMIS_FIGURE_PICTURE: "fal", PROMIS_FIGURE_DRAW: TEST_FIGURE_DRAW, PROMIS_FOE_RIG: "own", PROMIS_FIGURE_FALLBACK: "none", PROMIS_FIRST_WORLD_USD: String(TEST_WORLD_USD), PROMIS_FIGURE_MAKER: "fal", PROMIS_TRIPO_MOTION: "off", /* FALFIG: figures made at fal and rigged in house; Tripo is never asked in a test world */ PROMIS_TRIPO_MODEL: (env.PROMIS_TRIPO_MODEL ?? "").startsWith("P") ? "" : env.PROMIS_TRIPO_MODEL };
}
export const testTierOn = (env: Env = process.env) => env.PROMIS_TEST_TIER === "on";
