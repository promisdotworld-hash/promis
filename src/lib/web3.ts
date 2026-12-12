/**
 * Promis is a Web2 game platform. The Web3 features it was first built with (token launch, contracts, wallet sign up, paying credits
 * onchain) are switched off and hidden, not deleted yet: setting NEXT_PUBLIC_PROMIS_WEB3=on brings them back while the migration is
 * verified (see docs/web2-migration.md). Read on the server and in the browser.
 */
export const WEB3 = process.env.NEXT_PUBLIC_PROMIS_WEB3 === "on";
/** Paying for credits onchain ($PROMIS with half burned, or a stablecoin) and the wallet sign in it needs, on their own switch:
    NEXT_PUBLIC_PROMIS_PAY=on brings back only that, while Promis stays a game platform. */
export const PAY = WEB3 || process.env.NEXT_PUBLIC_PROMIS_PAY === "on";
export const web3Off = () => Response.json({ error: "This feature is no longer part of Promis." }, { status: 410 });
