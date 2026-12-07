import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { ConfigStore } from "../config-store.js";
import {
  RemoteDevicesService,
  buildRemotePiSpawnSpec,
  buildRemoteShellExecArgs,
  decodePossiblyUtf16Buffer,
  parseSshConfigText,
  parseWslListOutput,
} from "./remote-devices.js";
import { WorkspaceService } from "./workspace.js";

const tempDirs: string[] = [];
function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pic-remote-test-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    fs.rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

describe("RemoteDevicesService & unified sidebar workspaces", () => {
  it("decodes UTF-16LE wsl --list -v output cleanly", () => {
    const sample =
      "  NAME              STATE           VERSION\r\n* Ubuntu-24.04      Running         2\r\n  Debian            Stopped         2\r\n";
    const utf16 = Buffer.from("\uFEFF" + sample, "utf16le");
    const parsed = parseWslListOutput(decodePossiblyUtf16Buffer(utf16));
    expect(parsed).toEqual([
      { name: "Ubuntu-24.04", state: "Running", version: "2", isDefault: true },
      { name: "Debian", state: "Stopped", version: "2", isDefault: false },
    ]);
  });

  it("parses ~/.ssh/config hosts and builds WSL/SSH/Docker Pi RPC spawn specs", () => {
    const hosts = parseSshConfigText(`
Host gpu-box
  HostName 10.0.0.8
  User alice
  Port 2222
  IdentityFile ~/.ssh/id_ed25519

Host *
  ServerAliveInterval 60
`);
    expect(hosts).toEqual([
      {
        alias: "gpu-box",
        hostName: "10.0.0.8",
        user: "alice",
        port: 2222,
        identityFile: "~/.ssh/id_ed25519",
      },
    ]);

    const wslShellSpec = buildRemoteShellExecArgs(
      { id: "d1", name: "Ubuntu", kind: "wsl", distro: "Ubuntu-24.04", remotePiPath: "pi", remoteCwd: "~" },
      "cd && pwd",
    );
    expect(wslShellSpec.command).toBe("wsl.exe");
    expect(wslShellSpec.args.slice(0, 6)).toEqual(["-d", "Ubuntu-24.04", "--cd", "~", "--", "sh"]);

    const wslSpec = buildRemotePiSpawnSpec(
      { id: "d1", name: "Ubuntu", kind: "wsl", distro: "Ubuntu-24.04", remotePiPath: "pi", remoteCwd: "~" },
      "/home/user/repo",
      ["--mode", "rpc"],
    );
    expect(wslSpec.command).toBe("wsl.exe");
    expect(wslSpec.args.slice(0, 6)).toEqual(["-d", "Ubuntu-24.04", "--cd", "~", "--", "sh"]);
    expect(wslSpec.args[7]).toContain("'/home/user/repo'");
    expect(wslSpec.args[7]).toContain("'--mode' 'rpc'");

    const root = makeTempDir();
    const store = new ConfigStore(path.join(root, "pic-data"));
    const remote = new RemoteDevicesService(store);
    remote.upsertDevice({
      id: "wsl-ubuntu",
      name: "Ubuntu-24.04",
      kind: "wsl",
      distro: "Ubuntu-24.04",
      remotePiPath: "pi",
      remoteCwd: "~",
    });

    const workspaces = new WorkspaceService(store, remote);
    const localFolder = path.join(root, "local-proj");
    fs.mkdirSync(localFolder);

    const wLocal = workspaces.addWorkspace({ path: localFolder });
    const wRemote = workspaces.addWorkspace({
      path: "/home/dev/my-wsl-repo",
      hostKind: "wsl",
      remoteDeviceId: "wsl-ubuntu",
      pinned: true,
    });

    expect(wLocal.hostKind).toBe("local");
    expect(wRemote.hostKind).toBe("wsl");
    expect(wRemote.deviceLabel).toBe("Ubuntu-24.04");
    expect(workspaces.listWorkspaces()[0]?.id).toBe(wRemote.id);
  });
});
