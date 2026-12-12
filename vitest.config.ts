import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@crashcard/core": fileURLToPath(new URL("./packages/core/src/index.ts", import.meta.url))
    }
  },
  test: {
    environment: "node",
    include: ["packages/core/tests/**/*.test.ts", "apps/api/tests/**/*.test.ts"],
    clearMocks: true
  }
});
