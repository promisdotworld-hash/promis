import { defineChain, parseAbi } from "viem";

/** Robinhood Chain mainnet. Values from the official network docs; the RPC can be overridden for production traffic. */
export const RPC_URL = process.env.NEXT_PUBLIC_PROMIS_RPC_URL || "https://rpc.mainnet.chain.robinhood.com";
export const EXPLORER = "https://robinhoodchain.blockscout.com";
/** the server's own node: PROMIS_RPC_URL (a private endpoint with its key, e.g. Alchemy) is read only on the server, never sent to a browser
    (it has no NEXT_PUBLIC_ prefix); without it the server uses the public node */
export const serverRpc = () => (typeof window === "undefined" && (process.env.PROMIS_RPC_URL || "").trim()) || RPC_URL;
export const privateRpc = () => typeof window === "undefined" && !!(process.env.PROMIS_RPC_URL || "").trim();
export const robinhood = defineChain({
  id: 4663, name: "Robinhood Chain",
  nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
  rpcUrls: { default: { http: [RPC_URL] } },
  blockExplorers: { default: { name: "Blockscout", url: EXPLORER } },
});
export const explorerAddress = (a: string) => `${EXPLORER}/address/${a}`;
export const explorerTx = (h: string) => `${EXPLORER}/tx/${h}`;
export const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

/**
 * Pons V2 on Robinhood Chain (docs.ponsfamily.com/docs/v2). Promis never holds funds or keys:
 * the creator's own wallet calls the Pons factory directly. Read calls below were verified against mainnet.
 */
export const PONS = {
  factory: "0x7eD598BcEf8bd9Edd8C97A195C6d13f40801EC7e",
  site: "https://www.ponsfamily.com/launchpad",
  docs: "https://docs.ponsfamily.com/docs/v2",
  supply: "1,000,000,000",
} as const;

export const ponsAbi = parseAbi([
  "struct Socials { string twitter; string telegram; string discord; string website; string farcaster; }",
  "struct TokenParams { string name; string symbol; string logo; string description; Socials socials; address creatorFeeRecipient; uint16 creatorTaxBps; bool buybackEnabled; bytes32 expectedEconomics; bytes32 salt; }",
  "function launchToken(TokenParams params, uint256 launchConfigId, address pairToken) payable returns (address token, address curve)",
  "function previewLaunchEconomics(uint256 launchConfigId, address pairToken) view returns (bytes32)",
  "function launchFee() view returns (uint256)",
  "function launchConfigCount() view returns (uint256)",
  "function maxCreatorTaxBps() view returns (uint256)",
  "function canLaunch(address) view returns (bool)",
  "event TokenLaunched(address indexed token, address indexed curve, address indexed deployer, address pairToken, uint256 launchConfigId, uint256 graduationThreshold)",
]);

export const curveAbi = parseAbi([
  "function getReserves() view returns (uint256 quoteReserve, uint256 tokenReserve)",
  "function realQuoteReserve() view returns (uint256)",
  "function graduationThreshold() view returns (uint256)",
  "function graduated() view returns (bool)",
]);

export interface ProjectToken { address: string; curve: string; deployer: string; txHash: string; name: string; symbol: string; launchedAt: string }
