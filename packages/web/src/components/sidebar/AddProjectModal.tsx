import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowUp,
  Box,
  Check,
  ChevronDown,
  Folder,
  FolderOpen,
  FolderPlus,
  Laptop,
  Loader2,
  Plus,
  RefreshCw,
  Server,
  Terminal,
  X,
} from "lucide-react";
import type { DirectoryEntry, RemoteDeviceProfile, WorkspaceEntry } from "@pic/protocol";
import { useAppStore, type RemoteDeviceWithStatus } from "../../stores/appStore.js";
import { ToggleSwitch } from "../common/BrandMark.js";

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

type ModalView = "form" | "browse" | "add-device";

function renderDeviceIcon(kind?: string) {
  if (kind === "wsl") return Terminal;
  if (kind === "ssh") return Server;
  if (kind === "docker") return Box;
  return Laptop;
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

  const [view, setView] = useState<ModalView>("form");
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>("local");
  const [deviceMenuOpen, setDeviceMenuOpen] = useState(false);
  const [wslDistros, setWslDistros] = useState<DiscoveredWsl[]>([]);
  const [sshHosts, setSshHosts] = useState<DiscoveredSsh[]>([]);

  const [dirPath, setDirPath] = useState<string>("");
  const [browsePathInput, setBrowsePathInput] = useState<string>("");
  const [entries, setEntries] = useState<DirectoryEntry[]>([]);
  const [browsing, setBrowsing] = useState(false);
  const [browseError, setBrowseError] = useState<string | null>(null);
  const [testingDevice, setTestingDevice] = useState(false);

  const [projectName, setProjectName] = useState("");
  const [nameEdited, setNameEdited] = useState(false);
  const [pinOnAdd, setPinOnAdd] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Add remote device inline view state
  const [newKind, setNewKind] = useState<"wsl" | "ssh" | "docker">("wsl");
  const [newName, setNewName] = useState("");
  const [newDistro, setNewDistro] = useState("Ubuntu");
  const [newHost, setNewHost] = useState("");
  const [newUser, setNewUser] = useState("");
  const [newPort, setNewPort] = useState("22");
  const [newKey, setNewKey] = useState("");
  const [newContainer, setNewContainer] = useState("");
  const [creatingDevice, setCreatingDevice] = useState(false);

  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    setView("form");
    setSelectedDeviceId("local");
    setDeviceMenuOpen(false);
    setDirPath("");
    setBrowsePathInput("");
    setEntries([]);
    setProjectName("");
    setNameEdited(false);
    setPinOnAdd(false);
    setBrowseError(null);
    void (async () => {
      const [wsl, ssh] = await Promise.all([
        rpc<DiscoveredWsl[]>("remote.discoverWsl").catch(() => []),
        rpc<DiscoveredSsh[]>("remote.discoverSsh").catch(() => []),
      ]);
      setWslDistros(wsl);
      setSshHosts(ssh);
    })();
  }, [open, rpc]);

  useEffect(() => {
    if (!deviceMenuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDeviceMenuOpen(false);
      }
    };
    const onResize = () => setDeviceMenuOpen(false);
    window.addEventListener("mousedown", onDown);
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("resize", onResize);
    };
  }, [deviceMenuOpen]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      if (deviceMenuOpen) {
        setDeviceMenuOpen(false);
      } else if (view !== "form") {
        setView("form");
      } else {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, setOpen, deviceMenuOpen, view]);

  if (!open) return null;

  const selectedDevice = remoteDevices.find((d) => d.id === selectedDeviceId);

  const applyLeafNameIfNeeded = (pathValue: string) => {
    if (nameEdited) return;
    const leaf = pathValue.replace(/\\/g, "/").split("/").filter(Boolean).pop();
    if (leaf) setProjectName(leaf);
  };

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
      setBrowsePathInput(res.currentPath);
      setEntries(res.entries.filter((e) => e.isDirectory));
    } catch (err) {
      setBrowseError(err instanceof Error ? err.message : String(err));
      setEntries([]);
    } finally {
      setBrowsing(false);
    }
  }

  function handleSelectSavedOrLocal(deviceId: string) {
    setDeviceMenuOpen(false);
    setSelectedDeviceId(deviceId);
    setDirPath("");
    setBrowseError(null);
    if (!nameEdited) setProjectName("");
  }

  async function handleQuickSelectDiscoveredWsl(distro: DiscoveredWsl) {
    setDeviceMenuOpen(false);
    const existing = remoteDevices.find((d) => d.kind === "wsl" && d.distro === distro.name);
    if (existing) {
      handleSelectSavedOrLocal(existing.id);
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
    handleSelectSavedOrLocal(id);
    void rpc("remote.testConnection", { deviceId: id }).catch(() => undefined);
  }

  async function handleQuickSelectDiscoveredSsh(host: DiscoveredSsh) {
    setDeviceMenuOpen(false);
    const existing = remoteDevices.find((d) => d.kind === "ssh" && d.host === host.hostName);
    if (existing) {
      handleSelectSavedOrLocal(existing.id);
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
    handleSelectSavedOrLocal(id);
    void rpc("remote.testConnection", { deviceId: id }).catch(() => undefined);
  }

  async function handleOpenBrowser() {
    setView("browse");
    const initialPath = dirPath || (selectedDeviceId === "local" ? "" : "~");
    await loadDirectory(selectedDeviceId, initialPath);
  }

  async function handlePickNativeFolder() {
    if (!window.picDesktop?.pickDirectory) {
      await handleOpenBrowser();
      return;
    }
    const picked = await window.picDesktop.pickDirectory();
    if (picked) {
      setSelectedDeviceId("local");
      setDirPath(picked);
      applyLeafNameIfNeeded(picked);
    }
  }

  async function handleEmptyCardClick() {
    if (selectedDeviceId === "local" && window.picDesktop?.pickDirectory) {
      await handlePickNativeFolder();
      return;
    }
    await handleOpenBrowser();
  }

  async function handleTestSelectedDevice() {
    if (!selectedDevice) return;
    setTestingDevice(true);
    try {
      await rpc("remote.testConnection", { deviceId: selectedDevice.id });
    } finally {
      setTestingDevice(false);
    }
  }

  async function handleCreateInlineDevice() {
    setCreatingDevice(true);
    try {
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
      setSelectedDeviceId(id);
      setDirPath("");
      setView("form");
      pushToast(msg.addProject.deviceCreated, "info");
      void rpc("remote.testConnection", { deviceId: id }).catch(() => undefined);
    } finally {
      setCreatingDevice(false);
    }
  }

  async function handleSubmit() {
    if (!dirPath.trim()) return;
    setSubmitting(true);
    setBrowseError(null);
    try {
      const created = await rpc<WorkspaceEntry>("workspace.add", {
        path: dirPath.trim(),
        name: projectName.trim() || undefined,
        hostKind: selectedDevice ? selectedDevice.kind : "local",
        remoteDeviceId: selectedDevice ? selectedDevice.id : undefined,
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
    const clean = browsePathInput.replace(/[/\\]+$/, "");
    if (!clean || clean === "/") return "/";
    const isWin = selectedDeviceId === "local" && /^[A-Za-z]:/.test(clean);
    if (isWin) {
      const idx = clean.lastIndexOf("\\");
      return idx <= 2 ? `${clean.slice(0, 2)}\\` : clean.slice(0, idx);
    }
    const idx = clean.lastIndexOf("/");
    return idx <= 0 ? "/" : clean.slice(0, idx);
  })();

  const statusMeta = (dev?: RemoteDeviceWithStatus) => {
    if (!dev) {
      return {
        color: "var(--status-online)",
        label: msg.addProject.localReady,
      };
    }
    const st = dev.runtime.status;
    if (st === "online") return { color: "var(--status-online)", label: msg.sidebar.statusOnline };
    if (st === "connecting" || testingDevice) {
      return { color: "var(--status-connecting)", label: msg.sidebar.statusConnecting };
    }
    if (st === "error") return { color: "var(--status-error)", label: msg.sidebar.statusError };
    return { color: "var(--status-offline)", label: msg.sidebar.statusOffline };
  };

  const ActiveDevIcon = renderDeviceIcon(selectedDevice?.kind);
  const activeMeta = statusMeta(selectedDevice);

  return (
    <div
      className="pic-backdrop-enter fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-[3px]"
      style={{ background: "var(--scrim)" }}
      onClick={() => setOpen(false)}
    >
      <div
        className="macos-glass pic-modal-enter flex w-full max-w-[500px] flex-col overflow-hidden rounded-[20px]"
        style={{
          background: "var(--bg-overlay)",
          border: "1px solid var(--border-2)",
          boxShadow: "var(--shadow-modal)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between px-5 py-4"
          style={{ borderBottom: "0.5px solid var(--border-1)" }}
        >
          <div className="flex items-center gap-2.5">
            {view !== "form" && (
              <button
                type="button"
                onClick={() => setView("form")}
                title={msg.addProject.back}
                className="flex h-7 w-7 items-center justify-center rounded-full transition-colors hover:bg-[var(--hover-bg)]"
                style={{ color: "var(--text-secondary)" }}
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
            )}
            <div>
              <h2 className="text-[15px] font-semibold" style={{ color: "var(--text-primary)" }}>
                {view === "browse"
                  ? msg.addProject.selectFolderTitle
                  : view === "add-device"
                    ? msg.addProject.newDeviceTitle
                    : msg.addProject.title}
              </h2>
              {view === "form" && (
                <p className="mt-0.5 text-[12px]" style={{ color: "var(--text-secondary)" }}>
                  {msg.addProject.subtitle}
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setOpen(false)}
            className="rounded-full p-1.5 transition-colors hover:bg-[var(--hover-bg)]"
            style={{ color: "var(--text-secondary)" }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* View 1: ZCode Single-Column Project Form */}
        {view === "form" && (
          <>
            <div className="space-y-4 p-5 text-[13px]">
              {/* Project Name */}
              <div>
                <label
                  className="mb-1.5 block text-[12px] font-medium"
                  style={{ color: "var(--text-secondary)" }}
                >
                  {msg.addProject.projectName}
                </label>
                <input
                  value={projectName}
                  onChange={(e) => {
                    setNameEdited(true);
                    setProjectName(e.target.value);
                  }}
                  placeholder={msg.addProject.namePlaceholder}
                  className="w-full rounded-[12px] px-3.5 py-2 text-[13px] outline-none transition-shadow focus:shadow-[var(--focus-halo)]"
                  style={{
                    background: "var(--bg-input)",
                    border: "1px solid var(--border-2)",
                    color: "var(--text-primary)",
                  }}
                />
              </div>

              {/* Target Device Dropdown (ZCode style) */}
              <div ref={dropdownRef} className="relative">
                <label
                  className="mb-1.5 block text-[12px] font-medium"
                  style={{ color: "var(--text-secondary)" }}
                >
                  {msg.addProject.targetDevice}
                </label>

                <button
                  type="button"
                  onClick={() => setDeviceMenuOpen((v) => !v)}
                  className="flex w-full items-center justify-between gap-2 rounded-[12px] px-3.5 py-2.5 text-left transition-colors hover:bg-[var(--hover-bg)]"
                  style={{
                    background: "var(--bg-input)",
                    border: "1px solid var(--border-2)",
                    color: "var(--text-primary)",
                  }}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <span
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
                      style={{
                        background: selectedDevice ? "var(--pi-blue-tint)" : "var(--bg-surface-2)",
                        color: selectedDevice ? "var(--pi-blue-strong)" : "var(--text-secondary)",
                      }}
                    >
                      <ActiveDevIcon className="h-3.5 w-3.5" />
                    </span>
                    <span className="min-w-0 truncate font-medium">
                      {selectedDevice ? selectedDevice.name : msg.addProject.localMachine}
                    </span>
                  </span>

                  <span className="flex shrink-0 items-center gap-2">
                    <span className="flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px]" style={{ background: "var(--bg-surface-2)" }}>
                      <span className="h-1.5 w-1.5 rounded-full" style={{ background: activeMeta.color }} />
                      <span style={{ color: "var(--text-secondary)" }}>{activeMeta.label}</span>
                    </span>
                    <ChevronDown className="h-4 w-4 opacity-60" />
                  </span>
                </button>

                {selectedDevice && (
                  <div className="mt-1.5 flex items-center justify-between px-1 text-[11px]">
                    <span style={{ color: "var(--text-tertiary)" }}>
                      {selectedDevice.kind.toUpperCase()}
                      {selectedDevice.kind === "ssh" && selectedDevice.host
                        ? ` · ${selectedDevice.host}`
                        : selectedDevice.kind === "wsl" && selectedDevice.distro
                          ? ` · ${selectedDevice.distro}`
                          : ""}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleTestSelectedDevice()}
                      className="inline-flex items-center gap-1 font-medium hover:underline"
                      style={{ color: "var(--pi-blue-strong)" }}
                    >
                      <RefreshCw className={`h-3 w-3 ${testingDevice ? "animate-spin" : ""}`} />
                      <span>{msg.addProject.connectNow}</span>
                    </button>
                  </div>
                )}

                {deviceMenuOpen && (
                  <div
                    className="macos-glass pic-popover-enter absolute right-0 left-0 z-30 mt-1.5 max-h-64 overflow-y-auto rounded-[16px] p-1.5"
                    style={{
                      background: "var(--bg-overlay)",
                      border: "1px solid var(--border-2)",
                      boxShadow: "var(--shadow-popover)",
                    }}
                  >
                    {/* Local option */}
                    <button
                      type="button"
                      onClick={() => handleSelectSavedOrLocal("local")}
                      className="flex w-full items-center justify-between rounded-[10px] px-2.5 py-2 text-left text-[12.5px] hover:bg-[var(--hover-bg)]"
                      style={{
                        background: selectedDeviceId === "local" ? "var(--accent-tint)" : undefined,
                      }}
                    >
                      <span className="flex items-center gap-2">
                        <Laptop className="h-3.5 w-3.5" style={{ color: "var(--text-secondary)" }} />
                        <span className="font-medium">{msg.addProject.localMachine}</span>
                      </span>
                      {selectedDeviceId === "local" && (
                        <Check className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
                      )}
                    </button>

                    {/* Saved Remote Devices */}
                    {remoteDevices.length > 0 && (
                      <div className="mt-1.5">
                        <div
                          className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider"
                          style={{ color: "var(--text-tertiary)" }}
                        >
                          {msg.addProject.savedDevices}
                        </div>
                        {remoteDevices.map((dev) => {
                          const DevIcon = renderDeviceIcon(dev.kind);
                          const st = statusMeta(dev);
                          const active = selectedDeviceId === dev.id;
                          return (
                            <button
                              key={dev.id}
                              type="button"
                              onClick={() => handleSelectSavedOrLocal(dev.id)}
                              className="flex w-full items-center justify-between rounded-[10px] px-2.5 py-2 text-left text-[12.5px] hover:bg-[var(--hover-bg)]"
                              style={{
                                background: active ? "var(--accent-tint)" : undefined,
                              }}
                            >
                              <span className="flex min-w-0 items-center gap-2">
                                <DevIcon className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--pi-blue)" }} />
                                <span className="truncate font-medium">{dev.name}</span>
                              </span>
                              <span className="flex shrink-0 items-center gap-1.5 text-[11px]" style={{ color: "var(--text-tertiary)" }}>
                                <span className="h-1.5 w-1.5 rounded-full" style={{ background: st.color }} />
                                <span>{st.label}</span>
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* Auto-discovered WSL */}
                    {wslDistros.length > 0 && (
                      <div className="mt-1.5">
                        <div
                          className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider"
                          style={{ color: "var(--text-tertiary)" }}
                        >
                          {msg.addProject.discoveredWsl}
                        </div>
                        {wslDistros.map((d) => (
                          <button
                            key={d.name}
                            type="button"
                            onClick={() => void handleQuickSelectDiscoveredWsl(d)}
                            className="flex w-full items-center justify-between rounded-[10px] px-2.5 py-1.5 text-left text-[12px] hover:bg-[var(--hover-bg)]"
                          >
                            <span className="flex items-center gap-2">
                              <Terminal className="h-3.5 w-3.5" style={{ color: "var(--pi-blue)" }} />
                              <span>{d.name}</span>
                            </span>
                            <span className="text-[10px]" style={{ color: "var(--text-tertiary)" }}>
                              {d.state}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Auto-discovered SSH */}
                    {sshHosts.length > 0 && (
                      <div className="mt-1.5">
                        <div
                          className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider"
                          style={{ color: "var(--text-tertiary)" }}
                        >
                          {msg.addProject.discoveredSsh}
                        </div>
                        {sshHosts.map((h) => (
                          <button
                            key={h.alias}
                            type="button"
                            onClick={() => void handleQuickSelectDiscoveredSsh(h)}
                            className="flex w-full items-center justify-between rounded-[10px] px-2.5 py-1.5 text-left text-[12px] hover:bg-[var(--hover-bg)]"
                          >
                            <span className="flex items-center gap-2">
                              <Server className="h-3.5 w-3.5" style={{ color: "var(--pi-blue)" }} />
                              <span>{h.alias}</span>
                            </span>
                            <span className="truncate font-mono text-[10px]" style={{ color: "var(--text-tertiary)" }}>
                              {h.hostName}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}

                    <div className="my-1" style={{ borderTop: "0.5px solid var(--divider)" }} />
                    <button
                      type="button"
                      onClick={() => {
                        setDeviceMenuOpen(false);
                        setView("add-device");
                      }}
                      className="flex w-full items-center gap-2 rounded-[10px] px-2.5 py-2 text-left text-[12.5px] font-medium hover:bg-[var(--hover-bg)]"
                      style={{ color: "var(--accent)" }}
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>{msg.addProject.addNewDevice}</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Project Folder Section (ZCode empty dashed card / selected row) */}
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="text-[12px] font-medium" style={{ color: "var(--text-secondary)" }}>
                    {msg.addProject.projectFolder}
                  </label>
                  <button
                    type="button"
                    onClick={() => void handleOpenBrowser()}
                    className="text-[11px] font-medium hover:underline"
                    style={{ color: "var(--pi-blue-strong)" }}
                  >
                    {msg.addProject.browseModal}
                  </button>
                </div>

                {!dirPath.trim() ? (
                  <button
                    type="button"
                    onClick={() => void handleEmptyCardClick()}
                    className="group flex min-h-[124px] w-full flex-col items-center justify-center gap-2 rounded-[16px] p-4 text-center transition-colors hover:bg-[var(--hover-bg)]"
                    style={{
                      background: "var(--bg-surface-2)",
                      border: "1.5px dashed var(--border-2)",
                    }}
                  >
                    <span
                      className="flex h-11 w-11 items-center justify-center rounded-full transition-transform group-hover:scale-105"
                      style={{
                        background: "var(--pi-blue-tint)",
                        color: "var(--pi-blue-strong)",
                      }}
                    >
                      <FolderPlus className="h-5 w-5" />
                    </span>
                    <div className="text-[13px] font-medium" style={{ color: "var(--text-primary)" }}>
                      {msg.addProject.emptyFolderCardTitle}
                    </div>
                    <div className="text-[11px]" style={{ color: "var(--text-tertiary)" }}>
                      {msg.addProject.emptyFolderCardHint}
                    </div>
                  </button>
                ) : (
                  <div
                    className="flex items-center justify-between gap-2.5 rounded-[14px] p-3"
                    style={{
                      background: "var(--bg-surface-1)",
                      border: "1px solid var(--border-1)",
                    }}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl"
                        style={{
                          background: selectedDevice ? "var(--pi-blue-tint)" : "var(--pi-gold-tint)",
                          color: selectedDevice ? "var(--pi-blue-strong)" : "var(--pi-gold-ink)",
                        }}
                      >
                        <FolderOpen className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="truncate font-mono text-[12px] font-medium" style={{ color: "var(--text-primary)" }}>
                          {dirPath}
                        </div>
                        <div className="text-[11px]" style={{ color: "var(--text-tertiary)" }}>
                          {selectedDevice ? selectedDevice.name : msg.addProject.localMachine}
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => void handleOpenBrowser()}
                        className="macos-pill-btn px-2.5 py-1 text-[11px] font-medium hover:bg-[var(--hover-bg)]"
                        style={{ border: "1px solid var(--border-2)", color: "var(--text-secondary)" }}
                      >
                        {msg.addProject.browseModal}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDirPath("")}
                        className="rounded-full p-1 opacity-65 hover:bg-[var(--hover-bg)] hover:opacity-100"
                        style={{ color: "var(--text-secondary)" }}
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {browseError && (
                <div
                  className="rounded-xl px-3 py-2 text-[12px]"
                  style={{ background: "rgba(217,83,79,0.12)", color: "var(--status-error)" }}
                >
                  {browseError}
                </div>
              )}

              {/* Pin toggle row */}
              <div
                className="flex items-center justify-between rounded-[12px] px-3 py-2"
                style={{ background: "var(--bg-surface-2)" }}
              >
                <span className="text-[12.5px] font-medium" style={{ color: "var(--text-primary)" }}>
                  {msg.addProject.pinOnAdd}
                </span>
                <ToggleSwitch checked={pinOnAdd} onChange={setPinOnAdd} label={msg.addProject.pinOnAdd} />
              </div>
            </div>

            {/* Form Footer */}
            <div
              className="flex items-center justify-end gap-2 px-5 py-3.5"
              style={{ borderTop: "0.5px solid var(--border-1)", background: "var(--bg-surface-2)" }}
            >
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="macos-pill-btn px-4 py-1.5 text-[12.5px] font-medium hover:bg-[var(--hover-bg)]"
                style={{ color: "var(--text-secondary)" }}
              >
                {msg.common.cancel}
              </button>
              <button
                type="button"
                disabled={!dirPath.trim() || submitting}
                onClick={() => void handleSubmit()}
                className="macos-pill-btn flex items-center gap-1.5 px-4 py-1.5 text-[12.5px] font-medium disabled:opacity-40"
                style={{ background: "var(--accent)", color: "var(--accent-text)" }}
              >
                {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>{msg.addProject.addButton}</span>
              </button>
            </div>
          </>
        )}

        {/* View 2: Inline Directory Browser */}
        {view === "browse" && (
          <>
            <div className="space-y-3 p-4">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  title={msg.addProject.upFolder}
                  onClick={() => void loadDirectory(selectedDeviceId, parentPath)}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl hover:bg-[var(--hover-bg)]"
                  style={{ border: "1px solid var(--border-2)" }}
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </button>
                {selectedDeviceId !== "local" && (
                  <>
                    <button
                      type="button"
                      title={msg.addProject.homeShortcut}
                      onClick={() => void loadDirectory(selectedDeviceId, "~")}
                      className="macos-pill-btn shrink-0 px-2.5 py-1.5 font-mono text-[11.5px] font-medium hover:bg-[var(--hover-bg)]"
                      style={{ border: "1px solid var(--border-2)", color: "var(--pi-blue-strong)" }}
                    >
                      ~
                    </button>
                    <button
                      type="button"
                      title={msg.addProject.rootShortcut}
                      onClick={() => void loadDirectory(selectedDeviceId, "/")}
                      className="macos-pill-btn shrink-0 px-2.5 py-1.5 font-mono text-[11.5px] font-medium hover:bg-[var(--hover-bg)]"
                      style={{ border: "1px solid var(--border-2)", color: "var(--text-secondary)" }}
                    >
                      /
                    </button>
                  </>
                )}
                <input
                  value={browsePathInput}
                  onChange={(e) => setBrowsePathInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      void loadDirectory(selectedDeviceId, browsePathInput);
                    }
                  }}
                  placeholder="/path/to/project"
                  className="min-w-0 flex-1 rounded-xl px-3 py-1.5 font-mono text-[12px] outline-none"
                  style={{
                    background: "var(--bg-input)",
                    border: "1px solid var(--border-2)",
                    color: "var(--text-primary)",
                  }}
                />
                <button
                  type="button"
                  onClick={() => void loadDirectory(selectedDeviceId, browsePathInput)}
                  className="macos-pill-btn px-3 py-1.5 text-[12px] font-medium hover:bg-[var(--hover-bg)]"
                  style={{ border: "1px solid var(--border-2)", color: "var(--text-primary)" }}
                >
                  {msg.addProject.go}
                </button>
                {selectedDeviceId === "local" && window.picDesktop?.pickDirectory && (
                  <button
                    type="button"
                    onClick={async () => {
                      const picked = await window.picDesktop?.pickDirectory();
                      if (picked) {
                        setDirPath(picked);
                        applyLeafNameIfNeeded(picked);
                        setView("form");
                      }
                    }}
                    className="macos-pill-btn shrink-0 px-3 py-1.5 text-[12px] hover:bg-[var(--hover-bg)]"
                    style={{ border: "1px solid var(--border-2)", color: "var(--text-secondary)" }}
                  >
                    {msg.addProject.browseFolder}
                  </button>
                )}
              </div>

              <div
                className="h-64 overflow-y-auto rounded-[14px] p-1.5"
                style={{ background: "var(--bg-surface-1)", border: "1px solid var(--border-1)" }}
              >
                {browsing ? (
                  <div className="flex h-full items-center justify-center gap-2 text-[12px]" style={{ color: "var(--text-secondary)" }}>
                    <Loader2 className="h-4 w-4 animate-spin" style={{ color: "var(--accent)" }} />
                    <span>{msg.common.loading}</span>
                  </div>
                ) : browseError ? (
                  <div className="p-4 text-[12px]" style={{ color: "var(--status-error)" }}>
                    {browseError}
                  </div>
                ) : entries.length === 0 ? (
                  <div className="flex h-full items-center justify-center text-[12px]" style={{ color: "var(--text-tertiary)" }}>
                    {msg.addProject.emptyDir}
                  </div>
                ) : (
                  <div className="space-y-0.5">
                    {entries.map((entry) => (
                      <button
                        key={entry.path}
                        type="button"
                        onClick={() => void loadDirectory(selectedDeviceId, entry.path)}
                        className="flex w-full items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-left text-[12.5px] transition-colors hover:bg-[var(--hover-bg)]"
                      >
                        <Folder className="h-4 w-4 shrink-0" style={{ color: "var(--pi-blue)" }} />
                        <span className="truncate font-medium">{entry.name}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div
              className="flex items-center justify-between gap-3 px-5 py-3.5"
              style={{ borderTop: "0.5px solid var(--border-1)", background: "var(--bg-surface-2)" }}
            >
              <span className="min-w-0 flex-1 truncate font-mono text-[11px]" style={{ color: "var(--text-secondary)" }}>
                {browsePathInput || "—"}
              </span>
              <button
                type="button"
                disabled={!browsePathInput.trim()}
                onClick={() => {
                  const chosen = browsePathInput.trim();
                  setDirPath(chosen);
                  applyLeafNameIfNeeded(chosen);
                  setView("form");
                }}
                className="macos-pill-btn shrink-0 px-4 py-1.5 text-[12.5px] font-medium disabled:opacity-40"
                style={{ background: "var(--accent)", color: "var(--accent-text)" }}
              >
                {msg.addProject.useThisFolder}
              </button>
            </div>
          </>
        )}

        {/* View 3: Inline Add Remote Device */}
        {view === "add-device" && (
          <>
            <div className="space-y-3.5 p-5 text-[12.5px]">
              {/* Kind segmented pill */}
              <div
                className="grid grid-cols-3 gap-1 rounded-full p-1"
                style={{ background: "var(--bg-surface-2)", border: "1px solid var(--border-1)" }}
              >
                {(["wsl", "ssh", "docker"] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setNewKind(k)}
                    className="rounded-full py-1.5 text-[12px] font-semibold uppercase transition-all"
                    style={{
                      background: newKind === k ? "var(--bg-surface-1)" : "transparent",
                      color: newKind === k ? "var(--accent)" : "var(--text-secondary)",
                      boxShadow: newKind === k ? "0 1px 2px rgba(0,0,0,0.06)" : undefined,
                    }}
                  >
                    {k}
                  </button>
                ))}
              </div>

              <input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder={`${msg.settings.remote.displayName} (${msg.settings.remote.displayNamePlaceholder})`}
                className="w-full rounded-[12px] px-3.5 py-2 outline-none"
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
                  placeholder={`${msg.settings.remote.wslDistro} (Ubuntu-22.04)`}
                  className="w-full rounded-[12px] px-3.5 py-2 outline-none"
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
                    placeholder={msg.settings.remote.hostIp}
                    className="col-span-2 rounded-[12px] px-3.5 py-2 outline-none"
                    style={{
                      background: "var(--bg-input)",
                      border: "1px solid var(--border-2)",
                      color: "var(--text-primary)",
                    }}
                  />
                  <input
                    value={newUser}
                    onChange={(e) => setNewUser(e.target.value)}
                    placeholder={msg.settings.remote.username}
                    className="rounded-[12px] px-3.5 py-2 outline-none"
                    style={{
                      background: "var(--bg-input)",
                      border: "1px solid var(--border-2)",
                      color: "var(--text-primary)",
                    }}
                  />
                  <input
                    value={newPort}
                    onChange={(e) => setNewPort(e.target.value)}
                    placeholder={`${msg.settings.remote.port} (22)`}
                    className="rounded-[12px] px-3.5 py-2 outline-none"
                    style={{
                      background: "var(--bg-input)",
                      border: "1px solid var(--border-2)",
                      color: "var(--text-primary)",
                    }}
                  />
                  <input
                    value={newKey}
                    onChange={(e) => setNewKey(e.target.value)}
                    placeholder={msg.settings.remote.keyPath}
                    className="col-span-2 rounded-[12px] px-3.5 py-2 outline-none"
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
                  placeholder={msg.settings.remote.containerName}
                  className="w-full rounded-[12px] px-3.5 py-2 outline-none"
                  style={{
                    background: "var(--bg-input)",
                    border: "1px solid var(--border-2)",
                    color: "var(--text-primary)",
                  }}
                />
              )}
            </div>

            <div
              className="flex items-center justify-end gap-2 px-5 py-3.5"
              style={{ borderTop: "0.5px solid var(--border-1)", background: "var(--bg-surface-2)" }}
            >
              <button
                type="button"
                onClick={() => setView("form")}
                className="macos-pill-btn px-4 py-1.5 text-[12.5px] font-medium hover:bg-[var(--hover-bg)]"
                style={{ color: "var(--text-secondary)" }}
              >
                {msg.common.cancel}
              </button>
              <button
                type="button"
                disabled={creatingDevice}
                onClick={() => void handleCreateInlineDevice()}
                className="macos-pill-btn flex items-center gap-1.5 px-4 py-1.5 text-[12.5px] font-medium disabled:opacity-40"
                style={{ background: "var(--accent)", color: "var(--accent-text)" }}
              >
                {creatingDevice && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>{msg.common.save}</span>
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
