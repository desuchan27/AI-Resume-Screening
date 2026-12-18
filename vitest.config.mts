import path from "node:path";
import { defineConfig } from "vitest/config";

const src = path.resolve(import.meta.dirname, "src");

export default defineConfig({
  resolve: {
    alias: [
      { find: /^@\//, replacement: `${src}/` },
      // The real package throws outside Next's server bundle; tests import server modules directly.
      {
        find: "server-only",
        replacement: path.resolve(import.meta.dirname, "tests/support/empty-module.ts"),
      },
    ],
  },
  test: {
    environment: "node",
    restoreMocks: true,
    setupFiles: ["tests/setup-env.ts"],
    projects: [
      {
        extends: true,
        test: { name: "unit", include: ["src/**/*.test.ts"] },
      },
      {
        extends: true,
        test: {
          name: "integration",
          include: ["tests/integration/**/*.test.ts"],
          setupFiles: ["tests/support/database.ts"],
          // Each file builds its own in-process Postgres and runs every migration on it.
          testTimeout: 30_000,
          hookTimeout: 60_000,
        },
      },
    ],
    coverage: {
      provider: "v8",
      include: ["src/server/**", "src/lib/**"],
      exclude: ["**/*.test.ts"],
      reporter: ["text-summary", "html"],
      thresholds: { lines: 70 },
    },
  },
});
