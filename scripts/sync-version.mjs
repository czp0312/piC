#!/usr/bin/env node
/**
 * Keeps every workspace manifest in sync with the release tag.
 * Usage: node scripts/sync-version.mjs v0.2.0
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const raw = (process.argv[2] ?? "").trim();
const version = raw.replace(/^v/i, "");

if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(version)) {
  console.error(`Usage: node scripts/sync-version.mjs v1.2.3 (received: "${raw}")`);
  process.exit(1);
}

const manifests = [
  "package.json",
  "packages/protocol/package.json",
  "packages/client/package.json",
  "packages/daemon/package.json",
  "packages/web/package.json",
  "packages/desktop/package.json",
];

for (const manifest of manifests) {
  const file = path.join(root, manifest);
  const pkg = JSON.parse(fs.readFileSync(file, "utf8"));
  pkg.version = version;
  fs.writeFileSync(file, `${JSON.stringify(pkg, null, 2)}\n`);
  console.log(`${manifest} -> ${version}`);
}