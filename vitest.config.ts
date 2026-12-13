import { defineConfig } from "vitest/config";
import path from "node:path";
import { testDatabaseUrl } from "./tests/support/database-url";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
      // Next.js marks server files with `import "server-only"`; tests run them directly.
      "server-only": path.resolve(__dirname, "tests/support/server-only.ts"),
    },
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    globalSetup: ["tests/support/global-setup.ts"],
    env: {
      DATABASE_URL: testDatabaseUrl(),
      SESSION_SECRET: "test-session-secret-at-least-32-characters-long",
      AI_PROVIDER: "mock",
    },
    fileParallelism: false,
    testTimeout: 20000,
    coverage: { provider: "v8", include: ["src/lib/**", "src/server/**"] },
  },
});
