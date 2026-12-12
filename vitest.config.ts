import { defineConfig } from "vitest/config";
import path from "node:path";
export default defineConfig({ resolve: { alias: { "@": path.resolve(__dirname, "src") } }, test: { include: ["tests/*.test.ts"], setupFiles: ["tests/harness/tmp-once.ts"] /* front Q2: one unpacked browser for every run */ } });
