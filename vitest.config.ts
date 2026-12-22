import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["packages/*/test/**/*.test.ts", "eval/test/**/*.test.ts"],
    // the database tests share one Postgres with a 256 MB limit
    fileParallelism: false,
    testTimeout: 20000,
    hookTimeout: 60000,
  },
});
