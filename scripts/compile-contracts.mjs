// Compiles contracts/ with a pinned solc and writes the artifacts Promis deploys. Run: npm run contracts
import solc from "solc";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { createHash } from "node:crypto";

const TEMPLATES = ["PromisStaking", "PromisPay", "PromisPayEth", "PromisNFT", "PromisAirdrop", "PromisVesting"];
const MOCKS = ["MockToken", "ReentrantToken", "ReentrantPayToken", "GoodReceiver", "BadReceiver", "NoEth"];
const sources = Object.fromEntries([...TEMPLATES.map((n) => [`${n}.sol`, { content: readFileSync(`contracts/${n}.sol`, "utf8") }]), ["Mocks.sol", { content: readFileSync("contracts/test/Mocks.sol", "utf8") }]]);
// evmVersion paris: no PUSH0 or newer opcodes, so the bytecode runs on any current EVM chain including Robinhood Chain.
const input = { language: "Solidity", sources, settings: { optimizer: { enabled: true, runs: 200 }, evmVersion: "paris", metadata: { bytecodeHash: "none" }, outputSelection: { "*": { "*": ["abi", "evm.bytecode.object", "evm.deployedBytecode.object", "evm.deployedBytecode.immutableReferences"] } } } };
const out = JSON.parse(solc.compile(JSON.stringify(input)));
const errors = (out.errors ?? []).filter((e) => e.severity === "error");
for (const e of out.errors ?? []) console.log(e.severity.toUpperCase(), e.formattedMessage.split("\n").slice(0, 4).join("\n"));
if (errors.length) process.exit(1);
const pick = (file, name) => { const c = out.contracts[file][name]; return { abi: c.abi, bytecode: "0x" + c.evm.bytecode.object, deployedBytecode: "0x" + c.evm.deployedBytecode.object }; };
mkdirSync("src/contracts", { recursive: true });
for (const n of TEMPLATES) {
  const c = pick(`${n}.sol`, n), src = sources[`${n}.sol`].content;
  // A template must have no immutables: only then is the deployed code the same for everyone and checkable byte for byte.
  if (Object.keys(out.contracts[`${n}.sol`][n].evm.deployedBytecode.immutableReferences ?? {}).length) { console.error(`${n} uses immutables`); process.exit(1); }
  const size = (c.deployedBytecode.length - 2) / 2;
  if (size > 24576) { console.error(`${n} is ${size} bytes, over the contract size limit`); process.exit(1); }
  writeFileSync(`src/contracts/${n}.json`, JSON.stringify({ contract: n, compiler: solc.version(), settings: { optimizer: 200, evmVersion: "paris" }, sourceSha256: createHash("sha256").update(src).digest("hex"), ...c, source: src }, null, 1));
  console.log(n, size, "bytes runtime");
}
mkdirSync("contracts/test/artifacts", { recursive: true });
for (const n of MOCKS) writeFileSync(`contracts/test/artifacts/${n}.json`, JSON.stringify(pick("Mocks.sol", n)));
console.log("compiler", solc.version());
