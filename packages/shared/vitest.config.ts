import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    setupFiles: ["./test/env.ts"],
    // Database tests share one database: run files one at a time.
    fileParallelism: false,
  },
});
