import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { checkPiHealth } from "./cli-locator.js";

const tempDirs: string[] = [];
function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pic-cli-locator-test-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    fs.rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

describe("cli-locator", () => {
  it("resolves a custom pi CLI script and reads its version cleanly", async () => {
    const dir = makeTempDir();
    const fakeCli = path.join(dir, "fake-pi.mjs");
    fs.writeFileSync(fakeCli, 'console.log("0.99.0");\n', "utf8");

    const status = await checkPiHealth({
      customBinaryPath: fakeCli,
      agentDir: path.join(dir, "agent"),
    });
    expect(status.installed).toBe(true);
    expect(status.version).toBe("0.99.0");
    expect(status.cliScriptPath).toBe(fakeCli);
  });

  it("reports uninstalled cleanly when custom pi binary is missing", async () => {
    const dir = makeTempDir();
    const missingCli = path.join(dir, "does-not-exist.mjs");

    const status = await checkPiHealth({
      customBinaryPath: missingCli,
      agentDir: path.join(dir, "agent"),
    });
    expect(status.installed).toBe(false);
    expect(status.error).toBeTruthy();
  });
});
