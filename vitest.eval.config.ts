import { defineConfig } from "vitest/config";
import path from "node:path";

// T-002: the AI eval harness. `npm run eval` scores the golden sets in evals/golden with the
// provider in AI_PROVIDER (mock by default) and fails when a mark in evals/thresholds.json is missed.
export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
      "server-only": path.resolve(__dirname, "tests/support/server-only.ts"),
    },
  },
  test: {
    environment: "node",
    include: ["evals/**/*.eval.ts"],
    env: { AI_PROVIDER: process.env.AI_PROVIDER ?? "mock" },
    testTimeout: 600_000,
  },
});
