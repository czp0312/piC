import { describe, expect, it } from "vitest";
import { checkPiHealth } from "./cli-locator.js";

describe("cli-locator", () => {
  it("detects installed pi CLI on this machine cleanly", async () => {
    const status = await checkPiHealth();
    expect(status.installed).toBe(true);
    expect(status.version).toMatch(/^\d+\.\d+\.\d+/);
    expect(status.cliScriptPath || status.binaryPath).toBeTruthy();
  });
});
