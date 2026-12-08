import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  detectHostEnvironment,
  detectPiCandidates,
  detectShellCandidates,
  detectWorkspaceCandidates,
} from "./environment.js";

const tempDirs: string[] = [];
function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pic-env-test-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    fs.rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

describe("host environment detection", () => {
  it("detects existing local workspaces, parent folders, and custom pi script candidates", async () => {
    const root = makeTempDir();
    const projectA = path.join(root, "alpha");
    const projectB = path.join(root, "beta");
    const fakePi = path.join(root, "fake-pi.mjs");
    fs.mkdirSync(projectA, { recursive: true });
    fs.mkdirSync(projectB, { recursive: true });
    fs.writeFileSync(fakePi, 'console.log("2.3.4");\n', "utf8");

    const wsList = [
      {
        id: "w1",
        name: "Alpha",
        path: projectA,
        hostKind: "local" as const,
        pinned: false,
        archived: false,
        trusted: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      {
        id: "w2",
        name: "Beta",
        path: projectB,
        hostKind: "local" as const,
        pinned: false,
        archived: false,
        trusted: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ];

    const wsCandidates = detectWorkspaceCandidates(wsList);
    expect(wsCandidates.some((c) => c.value === path.resolve(root))).toBe(true);
    expect(wsCandidates.some((c) => c.value === path.resolve(projectA))).toBe(true);

    const piCandidates = await detectPiCandidates({ customPiPath: fakePi, agentDir: path.join(root, "agent") });
    const matched = piCandidates.find((c) => c.value === fakePi);
    expect(matched).toBeTruthy();
    expect(matched?.version).toBe("2.3.4");
    expect(matched?.label).toContain("2.3.4");
  });

  it("detects at least one real shell and matching command presets on this host", async () => {
    const shells = await detectShellCandidates();
    expect(shells.length).toBeGreaterThanOrEqual(1);
    for (const s of shells) {
      expect(fs.existsSync(s.value)).toBe(true);
    }

    const env = await detectHostEnvironment();
    expect(env.platform).toBe(process.platform);
    expect(env.shellCandidates.length).toBeGreaterThanOrEqual(1);
    expect(env.shellPrefixPresets.length).toBeGreaterThanOrEqual(1);
  });
});
