import { useEffect, useState } from "react";
import { Box, FolderPlus, Plus, RefreshCw, Server, Terminal, Trash2 } from "lucide-react";
import type { RemoteDeviceProfile, RemoteDeviceRuntimeStatus } from "@pic/protocol";
import { formatMsg } from "../../../i18n/index.js";
import { useAppStore } from "../../../stores/appStore.js";
import { SettingsCard } from "../../common/BrandMark.js";
import { SegmentedControl } from "../../common/SegmentedControl.js";

export function RemoteDevicesSection() {
  const msg = useAppStore((s) => s.messages);
  const remoteDevices = useAppStore((s) => s.remoteDevices);
  const rpc = useAppStore((s) => s.rpc);
  const refreshAll = useAppStore((s) => s.refreshAll);
  const setAddProjectModalOpen = useAppStore((s) => s.setAddProjectModalOpen);
  const pushToast = useAppStore((s) => s.pushToast);

  const [tab, setTab] = useState<"ssh" | "wsl" | "docker">("wsl");
  const [wslList, setWslList] = useState<Array<{ name: string; state: string; version: string }>>([]);
  const [sshHosts, setSshHosts] = useState<Array<{ alias: string; hostName: string; user?: string; port?: number }>>([]);
  const [dockerInfo, setDockerInfo] = useState<{
    available: boolean;
    containers: Array<{ id: string; name: string; image: string; status: string }>;
  }>({ available: false, containers: [] });

  // Form
  const [showAddForm, setShowAddForm] = useState(false);
  const [formError, setFormError] = useState("");
  const [name, setName] = useState("");
  const [host, setHost] = useState("");
  const [user, setUser] = useState("");
  const [port, setPort] = useState("22");
  const [identityFile, setIdentityFile] = useState("");
  const [distro, setDistro] = useState("Ubuntu");
  const [container, setContainer] = useState("");
  const [remotePiPath, setRemotePiPath] = useState("pi");
  const [testingId, setTestingId] = useState<string | null>(null);

  async function runDiscovery() {
    const [wsl, ssh, docker] = await Promise.all([
      rpc<Array<{ name: string; state: string; version: string }>>("remote.discoverWsl").catch(() => []),
      rpc<Array<{ alias: string; hostName: string; user?: string; port?: number }>>("remote.discoverSsh").catch(() => []),
      rpc<{ available: boolean; containers: Array<{ id: string; name: string; image: string; status: string }> }>("remote.discoverDocker").catch(() => ({
        available: false,
        containers: [],
      })),
    ]);
    setWslList(wsl);
    setSshHosts(ssh);
    setDockerInfo(docker);
  }

  useEffect(() => {
    void runDiscovery();
  }, []);

  async function saveDevice() {
    const id = `${tab}-${Date.now().toString(36)}`;
    let profile: RemoteDeviceProfile;
    if (tab === "wsl") {
      if (!distro.trim()) {
        setFormError(msg.settings.remote.errDistro);
        return;
      }
      profile = {
        id,
        name: name.trim() || distro.trim(),
        kind: "wsl",
        distro: distro.trim(),
        remotePiPath: remotePiPath.trim() || "pi",
        remoteCwd: "~",
      };
    } else if (tab === "ssh") {
      if (!host.trim()) {
        setFormError(msg.settings.remote.errHost);
        return;
      }
      profile = {
        id,
        name: name.trim() || host.trim(),
        kind: "ssh",
        host: host.trim(),
        port: Number(port) || 22,
        username: user.trim() || undefined,
        identityFile: identityFile.trim() || undefined,
        remotePiPath: remotePiPath.trim() || "pi",
        remoteCwd: "~",
      };
    } else {
      if (!container.trim()) {
        setFormError(msg.settings.remote.errContainer);
        return;
      }
      profile = {
        id,
        name: name.trim() || container.trim(),
        kind: "docker",
        containerOrImage: container.trim(),
        mode: "exec",
        workdir: "/workspace",
        mountHostCwd: true,
        remotePiPath: remotePiPath.trim() || "pi",
      };
    }
    setFormError("");
    await rpc("remote.upsertDevice", { device: profile });
    await refreshAll();
    setName("");
    setHost("");
    setContainer("");
    setShowAddForm(false);
    pushToast(msg.common.saved, "info");
  }

  async function handleTest(deviceId: string) {
    setTestingId(deviceId);
    try {
      const res = await rpc<RemoteDeviceRuntimeStatus>("remote.testConnection", { deviceId });
      pushToast(
        res.status === "online"
          ? formatMsg(msg.settings.remote.connectedToast, { version: res.piVersion || "ready" })
          : res.error || msg.settings.remote.connectFailed,
        res.status === "online" ? "info" : "error",
      );
    } finally {
      setTestingId(null);
    }
  }

  const filteredDevices = remoteDevices.filter((d) => d.kind === tab);

  return (
    <div className="space-y-4">
      <SettingsCard
        title={msg.settings.sections.remote}
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setFormError("");
                setShowAddForm((v) => !v);
              }}
              className="macos-pill-btn flex items-center gap-1 px-3 py-1 text-[12px]"
              style={{ border: "1px solid var(--border-2)" }}
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{msg.settings.remote.newDevice}</span>
            </button>
            <button
              type="button"
              onClick={() => setAddProjectModalOpen(true)}
              className="macos-pill-btn flex items-center gap-1.5 px-3 py-1 text-[12px] font-medium"
              style={{ background: "var(--accent)", color: "var(--accent-text)" }}
            >
              <FolderPlus className="h-3.5 w-3.5" />
              <span>{msg.settings.remote.addToSidebar}</span>
            </button>
          </div>
        }
      >
        <div className="mb-4">
          <SegmentedControl<"wsl" | "ssh" | "docker">
            value={tab}
            onChange={setTab}
            rounded="full"
            options={[
              {
                value: "wsl",
                label: (
                  <span className="inline-flex items-center gap-1.5">
                    <Terminal className="h-3.5 w-3.5" />
                    <span>{msg.settings.remote.wslTab}</span>
                  </span>
                ),
              },
              {
                value: "ssh",
                label: (
                  <span className="inline-flex items-center gap-1.5">
                    <Server className="h-3.5 w-3.5" />
                    <span>{msg.settings.remote.sshTab}</span>
                  </span>
                ),
              },
              {
                value: "docker",
                label: (
                  <span className="inline-flex items-center gap-1.5">
                    <Box className="h-3.5 w-3.5" />
                    <span>{msg.settings.remote.dockerTab}</span>
                  </span>
                ),
              },
            ]}
          />
        </div>

        {/* Collapsible Add Form */}
        {showAddForm && (
          <div
            className="pic-popover-enter mb-4 space-y-3 rounded-2xl p-4 text-[12px]"
            style={{ background: "var(--bg-surface-2)", border: "1px solid var(--border-2)" }}
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-medium" style={{ color: "var(--text-secondary)" }}>
                  {msg.settings.remote.displayName}
                </label>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={msg.settings.remote.displayNamePlaceholder}
                  className="w-full rounded-xl px-3 py-2 outline-none"
                  style={{
                    background: "var(--bg-input)",
                    border: "1px solid var(--border-2)",
                    color: "var(--text-primary)",
                  }}
                />
              </div>

              <div>
                <label className="mb-1 block font-medium" style={{ color: "var(--text-secondary)" }}>
                  {msg.settings.remote.remotePiPath}
                </label>
                <input
                  value={remotePiPath}
                  onChange={(e) => setRemotePiPath(e.target.value)}
                  placeholder="pi"
                  className="w-full rounded-xl px-3 py-2 font-mono outline-none"
                  style={{
                    background: "var(--bg-input)",
                    border: "1px solid var(--border-2)",
                    color: "var(--text-primary)",
                  }}
                />
              </div>

              {tab === "wsl" && (
                <div className="sm:col-span-2">
                  <label className="mb-1 block font-medium" style={{ color: "var(--text-secondary)" }}>
                    {msg.settings.remote.wslDistro}
                  </label>
                  <input
                    value={distro}
                    onChange={(e) => setDistro(e.target.value)}
                    placeholder="Ubuntu-22.04"
                    className="w-full rounded-xl px-3 py-2 outline-none"
                    style={{
                      background: "var(--bg-input)",
                      border: "1px solid var(--border-2)",
                      color: "var(--text-primary)",
                    }}
                  />
                </div>
              )}

              {tab === "ssh" && (
                <>
                  <div>
                    <label className="mb-1 block font-medium" style={{ color: "var(--text-secondary)" }}>
                      {msg.settings.remote.hostIp}
                    </label>
                    <input
                      value={host}
                      onChange={(e) => setHost(e.target.value)}
                      placeholder="10.0.0.8"
                      className="w-full rounded-xl px-3 py-2 outline-none"
                      style={{
                        background: "var(--bg-input)",
                        border: "1px solid var(--border-2)",
                        color: "var(--text-primary)",
                      }}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-medium" style={{ color: "var(--text-secondary)" }}>
                      {msg.settings.remote.username}
                    </label>
                    <input
                      value={user}
                      onChange={(e) => setUser(e.target.value)}
                      placeholder="alice"
                      className="w-full rounded-xl px-3 py-2 outline-none"
                      style={{
                        background: "var(--bg-input)",
                        border: "1px solid var(--border-2)",
                        color: "var(--text-primary)",
                      }}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-medium" style={{ color: "var(--text-secondary)" }}>
                      {msg.settings.remote.port}
                    </label>
                    <input
                      value={port}
                      onChange={(e) => setPort(e.target.value)}
                      placeholder="22"
                      className="w-full rounded-xl px-3 py-2 outline-none"
                      style={{
                        background: "var(--bg-input)",
                        border: "1px solid var(--border-2)",
                        color: "var(--text-primary)",
                      }}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-medium" style={{ color: "var(--text-secondary)" }}>
                      {msg.settings.remote.keyPath}
                    </label>
                    <input
                      value={identityFile}
                      onChange={(e) => setIdentityFile(e.target.value)}
                      placeholder={msg.settings.remote.keyPathPlaceholder}
                      className="w-full rounded-xl px-3 py-2 font-mono outline-none"
                      style={{
                        background: "var(--bg-input)",
                        border: "1px solid var(--border-2)",
                        color: "var(--text-primary)",
                      }}
                    />
                  </div>
                </>
              )}

              {tab === "docker" && (
                <div className="sm:col-span-2">
                  <label className="mb-1 block font-medium" style={{ color: "var(--text-secondary)" }}>
                    {msg.settings.remote.containerName}
                  </label>
                  <input
                    value={container}
                    onChange={(e) => setContainer(e.target.value)}
                    placeholder="dev-container"
                    className="w-full rounded-xl px-3 py-2 outline-none"
                    style={{
                      background: "var(--bg-input)",
                      border: "1px solid var(--border-2)",
                      color: "var(--text-primary)",
                    }}
                  />
                </div>
              )}
            </div>

            {formError && (
              <div className="text-[12px]" style={{ color: "var(--status-error)" }}>
                {formError}
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="macos-pill-btn px-4 py-1.5"
                style={{ background: "var(--bg-overlay)", color: "var(--text-secondary)" }}
              >
                {msg.common.cancel}
              </button>
              <button
                type="button"
                onClick={() => void saveDevice()}
                className="macos-pill-btn px-4 py-1.5 font-medium"
                style={{ background: "var(--accent)", color: "var(--accent-text)" }}
              >
                {msg.settings.remote.saveDevice}
              </button>
            </div>
          </div>
        )}

        {/* Saved Devices for Active Kind */}
        <div className="space-y-2">
          {filteredDevices.map((dev) => (
            <div
              key={dev.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-[12px]"
              style={{ background: "var(--bg-surface-2)", border: "0.5px solid var(--border-1)" }}
            >
              <div className="flex items-center gap-2">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{
                    background:
                      dev.runtime.status === "online"
                        ? "var(--status-online)"
                        : dev.runtime.status === "error"
                          ? "var(--status-error)"
                          : "var(--status-offline)",
                  }}
                />
                <span className="font-semibold">{dev.name}</span>
                <span className="font-mono text-[11px]" style={{ color: "var(--text-tertiary)" }}>
                  {dev.kind === "wsl"
                    ? dev.distro
                    : dev.kind === "ssh"
                      ? `${dev.username || ""}@${dev.host}:${dev.port}`
                      : dev.containerOrImage}
                </span>
                {dev.runtime.piVersion && (
                  <span className="rounded px-1.5 py-0.5 text-[10px]" style={{ background: "var(--accent-tint)", color: "var(--accent)" }}>
                    pi {dev.runtime.piVersion}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleTest(dev.id)}
                  className="flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px]"
                  style={{ background: "var(--bg-overlay)", border: "1px solid var(--border-2)" }}
                >
                  <RefreshCw className={`h-3 w-3 ${testingId === dev.id ? "animate-spin" : ""}`} />
                  <span>{msg.settings.remote.testConnection}</span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await rpc("remote.removeDevice", { deviceId: dev.id });
                    await refreshAll();
                  }}
                  className="rounded p-1.5"
                  style={{ color: "var(--status-error)" }}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Discovered Section */}
        <div className="mt-4 pt-3" style={{ borderTop: "0.5px solid var(--divider)" }}>
          <div className="mb-2 flex items-center justify-between text-[12px]">
            <span className="font-medium" style={{ color: "var(--text-secondary)" }}>
              {formatMsg(msg.settings.remote.autoDiscovered, { kind: tab.toUpperCase() })}
            </span>
            <button
              type="button"
              onClick={() => void runDiscovery()}
              className="flex items-center gap-1 text-[11px] hover:underline"
              style={{ color: "var(--accent)" }}
            >
              <RefreshCw className="h-3 w-3" />
              <span>{msg.common.refresh}</span>
            </button>
          </div>

          {tab === "wsl" && (
            <div className="flex flex-wrap gap-2">
              {wslList.length === 0 ? (
                <span className="text-[12px]" style={{ color: "var(--text-tertiary)" }}>
                  {msg.settings.remote.noWsl}
                </span>
              ) : (
                wslList.map((d) => (
                  <button
                    key={d.name}
                    type="button"
                    onClick={() => {
                      setDistro(d.name);
                      setName(d.name);
                    }}
                    className="rounded-lg px-3 py-1.5 text-[12px]"
                    style={{
                      background: "var(--bg-surface-2)",
                      border: "0.5px solid var(--border-2)",
                    }}
                  >
                    {d.name} ({d.state}, WSL{d.version})
                  </button>
                ))
              )}
            </div>
          )}

          {tab === "ssh" && (
            <div className="flex flex-wrap gap-2">
              {sshHosts.length === 0 ? (
                <span className="text-[12px]" style={{ color: "var(--text-tertiary)" }}>
                  {msg.settings.remote.noSsh}
                </span>
              ) : (
                sshHosts.map((h) => (
                  <button
                    key={h.alias}
                    type="button"
                    onClick={() => {
                      setName(h.alias);
                      setHost(h.hostName);
                      setUser(h.user || "");
                      setPort(String(h.port || 22));
                    }}
                    className="rounded-lg px-3 py-1.5 text-[12px]"
                    style={{
                      background: "var(--bg-surface-2)",
                      border: "0.5px solid var(--border-2)",
                    }}
                  >
                    {h.alias} ({h.hostName})
                  </button>
                ))
              )}
            </div>
          )}

          {tab === "docker" && (
            <div className="flex flex-wrap gap-2">
              {!dockerInfo.available ? (
                <span className="text-[12px]" style={{ color: "var(--text-tertiary)" }}>
                  {msg.settings.remote.dockerUnavailable}
                </span>
              ) : dockerInfo.containers.length === 0 ? (
                <span className="text-[12px]" style={{ color: "var(--text-tertiary)" }}>
                  {msg.settings.remote.noContainers}
                </span>
              ) : (
                dockerInfo.containers.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setName(c.name);
                      setContainer(c.name);
                    }}
                    className="rounded-lg px-3 py-1.5 text-[12px]"
                    style={{
                      background: "var(--bg-surface-2)",
                      border: "0.5px solid var(--border-2)",
                    }}
                  >
                    {c.name} ({c.image})
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      </SettingsCard>
    </div>
  );
}
