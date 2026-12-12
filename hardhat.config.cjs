// Only used to run a local chain for the contract tests (npm run test:contracts). Compilation is done by scripts/compile-contracts.mjs.
module.exports = { solidity: "0.8.28", networks: { hardhat: { chainId: 31337 } } };
