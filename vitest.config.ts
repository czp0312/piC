import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const rootDir = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      "@pic/protocol": path.resolve(rootDir, "packages/protocol/src/index.ts"),
      "@pic/client": path.resolve(rootDir, "packages/client/src/index.ts"),
    },
  },
  test: {
    include: ["packages/*/src/**/*.test.ts", "packages/*/src/**/*.test.tsx"],
    exclude: ["**/node_modules/**", "**/dist/**", "references/**"],
    testTimeout: 15000,
  },
});
