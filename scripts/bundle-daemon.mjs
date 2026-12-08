#!/usr/bin/env node
/**
 * Bundles the local daemon into a single ESM file for the Electron package.
 *
 * The daemon normally relies on the pnpm workspace (`@pic/*`, `ws`, `zod`,
 * `qrcode`). A packaged app only ships `resources/daemon-dist`, so every
 * runtime dependency must live inside one file.
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

await build({
  entryPoints: [path.join(root, "packages/daemon/src/index.ts")],
  outfile: path.join(root, "packages/daemon/dist-bundle/index.js"),
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  sourcemap: false,
  // Optional native accelerators of `ws`; the daemon works without them.
  external: ["bufferutil", "utf-8-validate"],
  // CommonJS dependencies bundled into ESM call `require()` at runtime.
  // Provide a real `require` so node builtins (events, fs, ...) resolve.
  banner: {
    js: [
      "import { createRequire as __picCreateRequire } from 'node:module';",
      "const require = __picCreateRequire(import.meta.url);",
    ].join("\n"),
  },
  logLevel: "info",
});