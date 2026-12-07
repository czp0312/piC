import { useEffect, useState } from "react";
import {
  ArrowUp,
  Box,
  Folder,
  FolderOpen,
  Laptop,
  Loader2,
  Plus,
  Server,
  Terminal,
  X,
} from "lucide-react";
import type { DirectoryEntry, RemoteDeviceProfile, WorkspaceEntry } from "@pic/protocol";
import { useAppStore } from "../../stores/appStore.js";

interface DiscoveredWsl {
  name: string;
  state: string;
  version: string;
  isDefault: boolean;
}

interface DiscoveredSsh {
  alias: string;
  hostName: string;
  user?: string;
  port?: number;
  identityFile?: string;
}

export function AddProjectModal() {
  const open = useAppStore((s) => s.addProjectModalOpen);
  const setOpen = useAppStore((s) => s.setAddProjectModalOpen);
  const msg = useAppStore((s) => s.messages);
  const remoteDevices = useAppStore((s) => s.remoteDevices);
  const rpc = useAppStore((s) => s.rpc);
  const refreshAll = useAppStore((s) => s.refreshAll);
  const selectWorkspace = useAppStore((s) => s.selectWorkspace);
  const pushToast = useAppStore((s) => s.pushToast);

  const [selectedDeviceId, setSelectedDeviceId] = useState<string>("local");
  const [wslDistros, setWslDistros] = useState<DiscoveredWsl[]>([]);
  const [sshHosts, setSshHosts] = useState<DiscoveredSsh[]>([]);
  const [dirPath, setDirPath] = useState<string>("");
  const [entries, setEntries] = useState<DirectoryEntry[]>([]);
  const [browsing, setBrowsing] = useState(false);
  const [browseError, setBrowseError] = useState<string | null>(null);
  const [projectName, setProjectName] = useState("");
  const [pinOnAdd, setPinOnAdd] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Quick-add remote device inline form
  const [showNewDevice, setShowNewDevice] = useState(false);
  const [newKind, setNewKind] = useState<"wsl" | "ssh" | "docker">("wsl");
  const [newName, setNewName] = useState("");
  const [newDistro, setNewDistro] = useState("Ubuntu");
  const [newHost, setNewHost] = useState("");
  const [newUser, setNewUser] = useState("");
  const [newPort, setNewPort] = useState("22");
  const [newKey, setNewKey] = useState("");
  const [newContainer, setNewContainer] = useState("");

  useEffect(() => {
    if (!open) return;
    setSelectedDeviceId("local");
    setShowNewDevice(false);
    setProjectName("");
    setBrowseError(null);
    void (async () => {
      const [wsl, ssh] = await Promise.all([
        rpc<DiscoveredWsl[]>("remote.discoverWsl").catch(() => []),
        rpc<DiscoveredSsh[]>("remote.discoverSsh").catch(() => []),
      ]);
      setWslDistros(wsl);
      setSshHosts(ssh);
      await loadDirectory("local", "");
    })();
  }, [open]);

  if (!open) return null;

  async function loadDirectory(deviceId: string, targetPath: string) {
    setBrowsing(true);
    setBrowseError(null);
    try {
      const res = await rpc<{ currentPath: string; entries: DirectoryEntry[] }>(
        "workspace.browseDirectory",
        {
          remoteDeviceId: deviceId === "local" ? undefined : deviceId,
          dirPath: targetPath || undefined,
        },
        15_000,
      );
      setDirPath(res.currentPath);
      setEntries(res.entries.filter((e) => e.isDirectory));
      if (!projectName) {
        const leaf = res.currentPath.replace(/\\/g, "/").split("/").filter(Boolean).pop();
        if (leaf) setProjectName(leaf);
      }
    } catch (err) {
      setBrowseError(err instanceof Error ? err.message : String(err));
      setEntries([]);
    } finally {
      setBrowsing(false);
    }
  }

  async function handleSelectDevice(deviceId: string) {
    setSelectedDeviceId(deviceId);
    setProjectName("");
    setDirPath(deviceId === "local" ? "" : "~");
    await loadDirectory(deviceId, deviceId === "local" ? "" : "~");
  }

  async function handleQuickSelectDiscoveredWsl(distro: DiscoveredWsl) {
    const existing = remoteDevices.find((d) => d.kind === "wsl" && d.distro === distro.name);
    if (existing) {
      await handleSelectDevice(existing.id);
      return;
    }
    const id = `wsl-${distro.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
    const profile: RemoteDeviceProfile = {
      id,
      name: distro.name,
      kind: "wsl",
      distro: distro.name,
      remotePiPath: "pi",
      remoteCwd: "~",
    };
    await rpc("remote.upsertDevice", { device: profile });
    await refreshAll();
    await handleSelectDevice(id);
  }

  async function handleQuickSelectDiscoveredSsh(host: DiscoveredSsh) {
    const existing = remoteDevices.find((d) => d.kind === "ssh" && d.host === host.hostName);
    if (existing) {
      await handleSelectDevice(existing.id);
      return;
    }
    const id = `ssh-${host.alias.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
    const profile: RemoteDeviceProfile = {
      id,
      name: host.alias,
      kind: "ssh",
      host: host.hostName,
      port: host.port ?? 22,
      username: host.user,
      identityFile: host.identityFile,
      remotePiPath: "pi",
      remoteCwd: "~",
    };
    await rpc("remote.upsertDevice", { device: profile });
    await refreshAll();
    await handleSelectDevice(id);
  }

  async function handleCreateInlineDevice() {
    const id = `${newKind}-${Date.now().toString(36)}`;
    let profile: RemoteDeviceProfile;
    if (newKind === "wsl") {
      profile = {
        id,
        name: newName.trim() || newDistro.trim(),
        kind: "wsl",
        distro: newDistro.trim(),
        remotePiPath: "pi",
        remoteCwd: "~",
      };
    } else if (newKind === "ssh") {
      profile = {
        id,
        name: newName.trim() || newHost.trim(),
        kind: "ssh",
        host: newHost.trim(),
        port: Number(newPort) || 22,
        username: newUser.trim() || undefined,
        identityFile: newKey.trim() || undefined,
        remotePiPath: "pi",
        remoteCwd: "~",
      };
    } else {
      profile = {
        id,
        name: newName.trim() || newContainer.trim(),
        kind: "docker",
        containerOrImage: newContainer.trim(),
        mode: "exec",
        workdir: "/workspace",
        mountHostCwd: true,
        remotePiPath: "pi",
      };
    }
    await rpc("remote.upsertDevice", { device: profile });
    await refreshAll();
    setShowNewDevice(false);
    pushToast(msg.addProject.deviceCreated, "info");
    await handleSelectDevice(id);
  }

  async function handlePickNativeFolder() {
    if (!window.picDesktop?.pickDirectory) return;
    const picked = await window.picDesktop.pickDirectory();
    if (picked) {
      setSelectedDeviceId("local");
      setDirPath(picked);
      const leaf = picked.replace(/\\/g, "/").split("/").filter(Boolean).pop();
      if (leaf) setProjectName(leaf);
      await loadDirectory("local", picked);
    }
  }

  async function handleSubmit() {
    if (!dirPath.trim()) return;
    setSubmitting(true);
    try {
      const dev = remoteDevices.find((d) => d.id === selectedDeviceId);
      const created = await rpc<WorkspaceEntry>("workspace.add", {
        path: dirPath.trim(),
        name: projectName.trim() || undefined,
        hostKind: dev ? dev.kind : "local",
        remoteDeviceId: dev ? dev.id : undefined,
        pinned: pinOnAdd,
      });
      await refreshAll();
      selectWorkspace(created.id);
      setOpen(false);
    } catch (err) {
      setBrowseError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  }

  const parentPath = (() => {
    const clean = dirPath.replace(/[/\\]+$/, "");
    if (!clean || clean === "/") return "/";
    const isWin = selectedDeviceId === "local" && /^[A-Za-z]:/.test(clean);
    if (isWin) {
      const idx = clean.lastIndexOf("\\");
      return idx <= 2 ? `${clean.slice(0, 2)}\\` : clean.slice(0, idx);
    }
    const idx = clean.lastIndexOf("/");
    return idx <= 0 ? "/" : clean.slice(0, idx);
  })();

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: "var(--scrim)" }}
      onClick={() => setOpen(false)}
    >
      <div
        className="flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl"
        style={{
          background: "var(--bg-overlay)",
          border: "1px solid var(--border-2)",
          boxShadow: "var(--shadow-modal)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-center justify-between px-5 py-3.5"
          style={{ borderBottom: "0.5px solid var(--border-1)" }}
        >
          <div>
            <h2 className="text-[15px] font-semibold" style={{ color: "var(--text-primary)" }}>
              {msg.addProject.title}
            </h2>
            <p className="text-[12px]" style={{ color: "var(--text-secondary)" }}>
              {msg.addProject.subtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="rounded-md p-1.5 hover:bg-[var(--hover-bg)]"
            style={{ color: "var(--text-secondary)" }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid min-h-[380px] flex-1 grid-cols-1 overflow-hidden md:grid-cols-[240px_1fr]">
          {/* Left Environment Column */}
          <div
            className="flex flex-col gap-2 overflow-y-auto p-3"
            style={{
              background: "var(--bg-sidebar)",
              borderRight: "0.5px solid var(--border-1)",
            }}
          >
            <div className="px-2 text-[11px] font-medium uppercase tracking-wide" style={{ color: "var(--text-tertiary)" }}>
              {msg.addProject.targetDevice}
            </div>

            <button
              type="button"
              onClick={() => void handleSelectDevice("local")}
              className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] transition-colors"
              style={{
                background: selectedDeviceId === "local" ? "var(--accent-tint)" : "transparent",
                color: selectedDeviceId === "local" ? "var(--accent)" : "var(--text-primary)",
              }}
            >
              <Laptop className="h-4 w-4 shrink-0" />
              <span className="truncate font-medium">{msg.addProject.localMachine}</span>
            </button>

            {remoteDevices.length > 0 && (
              <>
                <div className="mt-2 px-2 text-[11px] font-medium" style={{ color: "var(--text-tertiary)" }}>
                  {msg.addProject.savedDevices}
                </div>
                {remoteDevices.map((dev) => {
                  const Icon = dev.kind === "wsl" ? Terminal : dev.kind === "docker" ? Box : Server;
                  const active = selectedDeviceId === dev.id;
                  return (
                    <button
                      key={dev.id}
                      type="button"
                      onClick={() => void handleSelectDevice(dev.id)}
                      className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-[13px]"
                      style={{
                        background: active ? "var(--accent-tint)" : "transparent",
                        color: active ? "var(--accent)" : "var(--text-primary)",
                      }}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <Icon className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{dev.name}</span>
                      </span>
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{
                          background:
                            dev.runtime.status === "online"
                              ? "var(--status-online)"
                              : dev.runtime.status === "error"
                                ? "var(--status-error)"
                                : "var(--status-offline)",
                        }}
                      />
                    </button>
                  );
                })}
              </>
            )}

            {wslDistros.length > 0 && (
              <>
                <div className="mt-2 px-2 text-[11px] font-medium" style={{ color: "var(--text-tertiary)" }}>
                  {msg.addProject.discoveredWsl}
                </div>
                {wslDistros.map((d) => (
                  <button
                    key={d.name}
                    type="button"
                    onClick={() => void handleQuickSelectDiscoveredWsl(d)}
                    className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-[12px] hover:bg-[var(--hover-bg)]"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <Terminal className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{d.name}</span>
                    </span>
                    <span className="text-[10px] opacity-75">{d.state}</span>
                  </button>
                ))}
              </>
            )}

            {sshHosts.length > 0 && (
              <>
                <div className="mt-2 px-2 text-[11px] font-medium" style={{ color: "var(--text-tertiary)" }}>
                  {msg.addProject.discoveredSsh}
                </div>
                {sshHosts.map((h) => (
                  <button
                    key={h.alias}
                    type="button"
                    onClick={() => void handleQuickSelectDiscoveredSsh(h)}
                    className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[12px] hover:bg-[var(--hover-bg)]"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    <Server className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{h.alias}</span>
                  </button>
                ))}
              </>
            )}

            <button
              type="button"
              onClick={() => setShowNewDevice((v) => !v)}
              className="mt-auto flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-[12px] font-medium hover:bg-[var(--hover-bg)]"
              style={{ color: "var(--accent)", border: "0.5px dashed var(--border-2)" }}
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{msg.addProject.addNewDevice.replace(/^\+\s*/, "")}</span>
            </button>
          </div>

          {/* Right Browser or New Device Form */}
          <div className="flex flex-col overflow-hidden p-4">
            {showNewDevice ? (
              <div className="flex flex-col gap-3 overflow-y-auto">
                <div className="flex items-center gap-2">
                  {(["wsl", "ssh", "docker"] as const).map((k) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setNewKind(k)}
                      className="rounded-lg px-3 py-1.5 text-[12px] font-medium uppercase"
                      style={{
                        background: newKind === k ? "var(--accent)" : "var(--bg-surface-2)",
                        color: newKind === k ? "var(--accent-text)" : "var(--text-secondary)",
                      }}
                    >
                      {k}
                    </button>
                  ))}
                </div>

                <input
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Display name (e.g. Lab GPU Server)"
                  className="rounded-lg px-3 py-2 text-[13px] outline-none"
                  style={{
                    background: "var(--bg-input)",
                    border: "1px solid var(--border-2)",
                    color: "var(--text-primary)",
                  }}
                />

                {newKind === "wsl" && (
                  <input
                    value={newDistro}
                    onChange={(e) => setNewDistro(e.target.value)}
                    placeholder="WSL Distro name (e.g. Ubuntu-24.04)"
                    className="rounded-lg px-3 py-2 text-[13px] outline-none"
                    style={{
                      background: "var(--bg-input)",
                      border: "1px solid var(--border-2)",
                      color: "var(--text-primary)",
                    }}
                  />
                )}

                {newKind === "ssh" && (
                  <div className="grid grid-cols-2 gap-2.5">
                    <input
                      value={newHost}
                      onChange={(e) => setNewHost(e.target.value)}
                      placeholder="Host / IP"
                      className="col-span-2 rounded-lg px-3 py-2 text-[13px] outline-none"
                      style={{
                        background: "var(--bg-input)",
                        border: "1px solid var(--border-2)",
                        color: "var(--text-primary)",
                      }}
                    />
                    <input
                      value={newUser}
                      onChange={(e) => setNewUser(e.target.value)}
                      placeholder="Username"
                      className="rounded-lg px-3 py-2 text-[13px] outline-none"
                      style={{
                        background: "var(--bg-input)",
                        border: "1px solid var(--border-2)",
                        color: "var(--text-primary)",
                      }}
                    />
                    <input
                      value={newPort}
                      onChange={(e) => setNewPort(e.target.value)}
                      placeholder="Port (22)"
                      className="rounded-lg px-3 py-2 text-[13px] outline-none"
                      style={{
                        background: "var(--bg-input)",
                        border: "1px solid var(--border-2)",
                        color: "var(--text-primary)",
                      }}
                    />
                    <input
                      value={newKey}
                      onChange={(e) => setNewKey(e.target.value)}
                      placeholder="Identity key path (optional)"
                      className="col-span-2 rounded-lg px-3 py-2 text-[13px] outline-none"
                      style={{
                        background: "var(--bg-input)",
                        border: "1px solid var(--border-2)",
                        color: "var(--text-primary)",
                      }}
                    />
                  </div>
                )}

                {newKind === "docker" && (
                  <input
                    value={newContainer}
                    onChange={(e) => setNewContainer(e.target.value)}
                    placeholder="Running container name or ID"
                    className="rounded-lg px-3 py-2 text-[13px] outline-none"
                    style={{
                      background: "var(--bg-input)",
                      border: "1px solid var(--border-2)",
                      color: "var(--text-primary)",
                    }}
                  />
                )}

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowNewDevice(false)}
                    className="rounded-lg px-3 py-1.5 text-[13px]"
                    style={{ background: "var(--bg-surface-2)", color: "var(--text-secondary)" }}
                  >
                    {msg.common.cancel}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCreateInlineDevice()}
                    className="rounded-lg px-3.5 py-1.5 text-[13px] font-medium"
                    style={{ background: "var(--accent)", color: "var(--accent-text)" }}
                  >
                    {msg.settings.remote.saveDevice}
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void loadDirectory(selectedDeviceId, parentPath)}
                    title={msg.addProject.upFolder}
                    className="rounded-lg p-2 hover:bg-[var(--hover-bg)]"
                    style={{ border: "1px solid var(--border-1)", color: "var(--text-secondary)" }}
                  >
                    <ArrowUp className="h-4 w-4" />
                  </button>
                  <input
                    value={dirPath}
                    onChange={(e) => setDirPath(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") void loadDirectory(selectedDeviceId, dirPath);
                    }}
                    placeholder={msg.addProject.currentPath}
                    className="min-w-0 flex-1 rounded-lg px-3 py-1.5 font-mono text-[12px] outline-none"
                    style={{
                      background: "var(--bg-input)",
                      border: "1px solid var(--border-2)",
                      color: "var(--text-primary)",
                    }}
                  />
                  {selectedDeviceId === "local" && window.picDesktop?.pickDirectory && (
                    <button
                      type="button"
                      onClick={() => void handlePickNativeFolder()}
                      className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12px]"
                      style={{
                        background: "var(--bg-surface-2)",
                        border: "1px solid var(--border-1)",
                        color: "var(--text-primary)",
                      }}
                    >
                      <FolderOpen className="h-3.5 w-3.5" />
                      <span>{msg.addProject.browseFolder}</span>
                    </button>
                  )}
                </div>

                {browseError && (
                  <div
                    className="mt-2 rounded-lg px-3 py-2 text-[12px]"
                    style={{
                      background: "rgba(214,69,69,0.1)",
                      color: "var(--status-error)",
                      border: "1px solid var(--status-error)",
                    }}
                  >
                    {browseError}
                  </div>
                )}

                <div
                  className="mt-3 flex-1 overflow-y-auto rounded-xl p-1.5"
                  style={{ border: "1px solid var(--border-1)", background: "var(--bg-surface-1)" }}
                >
                  {browsing ? (
                    <div className="flex h-32 items-center justify-center gap-2 text-[13px]" style={{ color: "var(--text-secondary)" }}>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>{msg.common.loading}</span>
                    </div>
                  ) : entries.length === 0 ? (
                    <div className="flex h-32 items-center justify-center text-[12px]" style={{ color: "var(--text-tertiary)" }}>
                      {msg.addProject.emptyDir}
                    </div>
                  ) : (
                    entries.map((entry) => (
                      <button
                        key={entry.path}
                        type="button"
                        onClick={() => {
                          setProjectName(entry.name);
                          void loadDirectory(selectedDeviceId, entry.path);
                        }}
                        className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-[13px] hover:bg-[var(--hover-bg)]"
                        style={{ color: "var(--text-primary)" }}
                      >
                        <Folder className="h-4 w-4 shrink-0" style={{ color: "var(--accent)" }} />
                        <span className="truncate">{entry.name}</span>
                      </button>
                    ))
                  )}
                </div>

                <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-[1fr_auto] sm:items-center">
                  <input
                    value={projectName}
                    onChange={(e) => setProjectName(e.target.value)}
                    placeholder={msg.addProject.projectName}
                    className="rounded-lg px-3 py-2 text-[13px] outline-none"
                    style={{
                      background: "var(--bg-input)",
                      border: "1px solid var(--border-2)",
                      color: "var(--text-primary)",
                    }}
                  />
                  <label className="flex cursor-pointer items-center gap-2 text-[12px]" style={{ color: "var(--text-secondary)" }}>
                    <input
                      type="checkbox"
                      checked={pinOnAdd}
                      onChange={(e) => setPinOnAdd(e.target.checked)}
                    />
                    <span>{msg.addProject.pinOnAdd}</span>
                  </label>
                </div>

                <div className="mt-3 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="rounded-lg px-3.5 py-1.5 text-[13px]"
                    style={{ background: "var(--bg-surface-2)", color: "var(--text-secondary)" }}
                  >
                    {msg.common.cancel}
                  </button>
                  <button
                    type="button"
                    disabled={submitting || !dirPath.trim()}
                    onClick={() => void handleSubmit()}
                    className="rounded-lg px-4 py-1.5 text-[13px] font-medium disabled:opacity-50"
                    style={{ background: "var(--accent)", color: "var(--accent-text)" }}
                  >
                    {submitting ? msg.common.loading : msg.addProject.addButton}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
