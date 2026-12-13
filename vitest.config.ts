import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  esbuild: { jsx: "automatic" },
  resolve: {
    alias: {
      "server-only": fileURLToPath(new URL("./test/stubs/server-only.ts", import.meta.url)),
      "@": fileURLToPath(new URL("./", import.meta.url)),
    },
  },
  test: { include: ["test/**/*.test.{ts,tsx}"], testTimeout: 20_000, environment: "node", env: { TRUST_PROXY: "1", TRACK_MEMORY: "1" } },
});
