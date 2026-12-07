import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { PiConfigManager } from "./pi-config.js";

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pic-config-test-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    fs.rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

describe("PiConfigManager", () => {
  it("merges settings without clobbering unknown fields and masks secrets in auth.json", () => {
    const agentDir = makeTempDir();
    fs.writeFileSync(
      path.join(agentDir, "settings.json"),
      JSON.stringify({ defaultProvider: "anthropic", customExtensionKey: { keep: 1 } }),
      "utf8",
    );

    const cfg = new PiConfigManager(agentDir);
    const updated = cfg.updateSettings("user", { defaultModel: "claude-sonnet-4-5" });
    expect(updated.defaultProvider).toBe("anthropic");
    expect(updated.defaultModel).toBe("claude-sonnet-4-5");
    expect((updated as Record<string, unknown>).customExtensionKey).toEqual({ keep: 1 });

    cfg.setAuthApiKey("deepseek", "sk-secret-value-123456");
    const statuses = cfg.getAuthStatuses();
    const ds = statuses.find((s) => s.id === "deepseek");
    expect(ds?.ready).toBe(true);
    expect(ds?.maskedKey).toBe("sk-s••••3456");
    expect(ds?.maskedKey).not.toContain("secret-value");

    cfg.removeAuthCredential("deepseek");
    const afterRemove = cfg.getAuthStatuses().find((s) => s.id === "deepseek");
    expect(afterRemove?.hasStoredCredential).toBe(false);
  });
});
