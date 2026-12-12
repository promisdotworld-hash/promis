// Starts a local hardhat chain, runs the contract tests against it, then stops it.
import { spawn, spawnSync } from "node:child_process";
spawnSync("node", ["scripts/compile-contracts.mjs"], { stdio: "inherit" });
const node = spawn("npx", ["hardhat", "node", "--port", "8545"], { stdio: ["ignore", "pipe", "inherit"], detached: true, env: { ...process.env, HARDHAT_DISABLE_TELEMETRY_PROMPT: "true" } });
await new Promise((ok, no) => { const t = setTimeout(() => no(new Error("hardhat node did not start")), 60000); node.stdout.on("data", (d) => { if (String(d).includes("Started HTTP")) { clearTimeout(t); ok(); } }); });
const r = spawnSync("npx", ["vitest", "run", "--config", "vitest.contracts.config.ts"], { stdio: "inherit" });
try { process.kill(-node.pid); } catch {}
process.exit(r.status ?? 1);
