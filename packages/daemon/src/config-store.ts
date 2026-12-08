import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { generateKeypair } from "@pic/client";
import {
  AppSettingsSchema,
  BotProfileSchema,
  HookRuleSchema,
  PermissionModeSchema,
  RemoteDeviceProfileSchema,
  ScheduledRunRecordSchema,
  ScheduledTaskSchema,
  ShortcutBindingSchema,
  SubagentProfileSchema,
  WorkflowModeSchema,
  WorkspaceEntrySchema,
  type AppSettings,
  type BotProfile,
  type HookRule,
  type PermissionMode,
  type RemoteDeviceProfile,
  type ScheduledRunRecord,
  type ScheduledTask,
  type ShortcutBinding,
  type SubagentProfile,
  type WorkflowMode,
  type WorkspaceEntry,
} from "@pic/protocol";
import { readJsonFileSafe, writeJsonFileAtomic } from "./pi/pi-config.js";

export interface DaemonIdentity {
  serverId: string;
  publicKeyB64: string;
  secretKeyB64: string;
  createdAt: string;
}

export interface MobileAuthRecord {
  passwordHash?: string;
  passwordSalt?: string;
  pairingToken: string;
}

export const DEFAULT_SHORTCUTS: ShortcutBinding[] = [
  { commandId: "session.new", labelKey: "shortcuts.newSession", keys: "Mod+N", defaultKeys: "Mod+N", scope: "global" },
  { commandId: "palette.open", labelKey: "shortcuts.commandPalette", keys: "Mod+K", defaultKeys: "Mod+K", scope: "global" },
  { commandId: "settings.open", labelKey: "shortcuts.openSettings", keys: "Mod+,", defaultKeys: "Mod+,", scope: "global" },
  { commandId: "sidebar.toggle", labelKey: "shortcuts.toggleSidebar", keys: "Mod+B", defaultKeys: "Mod+B", scope: "navigation" },
  { commandId: "sidepane.toggle", labelKey: "shortcuts.toggleSidePane", keys: "Mod+Shift+B", defaultKeys: "Mod+Shift+B", scope: "navigation" },
  { commandId: "terminal.toggle", labelKey: "shortcuts.toggleTerminal", keys: "Mod+`", defaultKeys: "Mod+`", scope: "navigation" },
  { commandId: "chat.abort", labelKey: "shortcuts.abortRun", keys: "Escape", defaultKeys: "Escape", scope: "chat" },
  { commandId: "chat.focusInput", labelKey: "shortcuts.focusComposer", keys: "Mod+L", defaultKeys: "Mod+L", scope: "chat" },
];

export const DEFAULT_SUBAGENTS: SubagentProfile[] = [
  {
    id: "builtin-explorer",
    name: "Explore",
    description: "Fast read-only repository explorer for searching files, symbols, and architecture.",
    scope: "user",
    tools: ["read", "grep", "find", "ls"],
    systemPrompt: "You are a read-only exploration subagent. Inspect files and report exact file paths and findings concisely without editing files.",
    includeAgentsMd: true,
    color: "#3783f0",
  },
  {
    id: "builtin-reviewer",
    name: "Code Reviewer",
    description: "Focused code reviewer checking correctness, security, edge cases, and tests.",
    scope: "user",
    tools: ["read", "grep", "find", "ls", "bash"],
    systemPrompt: "You are a rigorous code review subagent. Inspect diffs, check tests, and highlight high-impact issues with file and line references.",
    includeAgentsMd: true,
    color: "#8a6ee2",
  },
];

export function resolvePicDataDir(override?: string): string {
  const dir = override?.trim() || process.env.PIC_DATA_DIR?.trim();
  if (dir) return path.resolve(dir);
  return path.join(os.homedir(), ".pic");
}

function hashPasswordScrypt(password: string, saltHex: string): string {
  return crypto.scryptSync(password, saltHex, 32).toString("hex");
}

export class ConfigStore {
  readonly dataDir: string;
  readonly sessionLocalToken: string;

  constructor(dataDirOverride?: string) {
    this.dataDir = resolvePicDataDir(dataDirOverride);
    fs.mkdirSync(this.dataDir, { recursive: true });
    this.sessionLocalToken = crypto.randomBytes(24).toString("hex");
  }

  getOrCreateIdentity(): DaemonIdentity {
    const file = path.join(this.dataDir, "daemon-identity.json");
    const existing = readJsonFileSafe<Partial<DaemonIdentity>>(file, {});
    if (existing.serverId && existing.publicKeyB64 && existing.secretKeyB64) {
      return existing as DaemonIdentity;
    }
    const kp = generateKeypair();
    const identity: DaemonIdentity = {
      serverId: `srv_${crypto.randomBytes(12).toString("hex")}`,
      publicKeyB64: kp.publicKeyB64,
      secretKeyB64: kp.secretKeyB64,
      createdAt: new Date().toISOString(),
    };
    writeJsonFileAtomic(file, identity);
    return identity;
  }

  private getMobileAuthRecord(): MobileAuthRecord {
    const file = path.join(this.dataDir, "mobile-auth.json");
    const existing = readJsonFileSafe<Partial<MobileAuthRecord>>(file, {});
    if (existing.pairingToken) {
      return existing as MobileAuthRecord;
    }
    const created: MobileAuthRecord = {
      pairingToken: crypto.randomBytes(16).toString("hex"),
    };
    writeJsonFileAtomic(file, created);
    return created;
  }

  getMobilePairingToken(): string {
    return this.getMobileAuthRecord().pairingToken;
  }

  rotateMobilePairingToken(): string {
    const file = path.join(this.dataDir, "mobile-auth.json");
    const rec = this.getMobileAuthRecord();
    rec.pairingToken = crypto.randomBytes(16).toString("hex");
    writeJsonFileAtomic(file, rec);
    return rec.pairingToken;
  }

  setMobilePassword(password: string | null): AppSettings {
    const file = path.join(this.dataDir, "mobile-auth.json");
    const rec = this.getMobileAuthRecord();
    if (!password) {
      delete rec.passwordHash;
      delete rec.passwordSalt;
    } else {
      const salt = crypto.randomBytes(16).toString("hex");
      rec.passwordSalt = salt;
      rec.passwordHash = hashPasswordScrypt(password, salt);
    }
    writeJsonFileAtomic(file, rec);
    const current = this.getAppSettings();
    return this.updateAppSettings({
      mobileAccess: { ...current.mobileAccess, hasPassword: Boolean(password) },
    });
  }

  verifyAuth(auth?: { token?: string; password?: string }): { ok: boolean; reason?: string } {
    if (auth?.token && auth.token === this.sessionLocalToken) {
      return { ok: true };
    }
    const rec = this.getMobileAuthRecord();
    if (auth?.token && auth.token === rec.pairingToken) {
      return { ok: true };
    }
    const settings = this.getAppSettings();
    if (rec.passwordHash && rec.passwordSalt) {
      if (!auth?.password) {
        return { ok: false, reason: "Password required" };
      }
      const computed = Buffer.from(hashPasswordScrypt(auth.password, rec.passwordSalt), "hex");
      const expected = Buffer.from(rec.passwordHash, "hex");
      if (computed.length === expected.length && crypto.timingSafeEqual(computed, expected)) {
        return { ok: true };
      }
      return { ok: false, reason: "Invalid password" };
    }
    if (!settings.mobileAccess.requirePassword) {
      return { ok: true };
    }
    return { ok: false, reason: "Missing or invalid credentials" };
  }

  getAppSettings(): AppSettings {
    const raw = readJsonFileSafe<unknown>(path.join(this.dataDir, "app-settings.json"), {});
    const parsed = AppSettingsSchema.safeParse(raw);
    const rec = this.getMobileAuthRecord();
    const base = parsed.success ? parsed.data : AppSettingsSchema.parse({});
    return {
      ...base,
      mobileAccess: {
        ...base.mobileAccess,
        hasPassword: Boolean(rec.passwordHash),
      },
    };
  }

  updateAppSettings(patch: Partial<AppSettings>): AppSettings {
    const current = this.getAppSettings();
    const merged = AppSettingsSchema.parse({
      ...current,
      ...patch,
      builtinPlugins: patch.builtinPlugins
        ? { ...current.builtinPlugins, ...patch.builtinPlugins }
        : current.builtinPlugins,
      modelRoles: patch.modelRoles
        ? { ...current.modelRoles, ...patch.modelRoles }
        : current.modelRoles,
      browserControl: patch.browserControl
        ? { ...current.browserControl, ...patch.browserControl }
        : current.browserControl,
      computerControl: patch.computerControl
        ? { ...current.computerControl, ...patch.computerControl }
        : current.computerControl,
      mobileAccess: patch.mobileAccess
        ? { ...current.mobileAccess, ...patch.mobileAccess }
        : current.mobileAccess,
      aboutLinks: patch.aboutLinks
        ? { ...current.aboutLinks, ...patch.aboutLinks }
        : current.aboutLinks,
      updates: patch.updates
        ? { ...current.updates, ...patch.updates }
        : current.updates,
    });
    writeJsonFileAtomic(path.join(this.dataDir, "app-settings.json"), merged);
    return merged;
  }

  getWorkspaces(): WorkspaceEntry[] {
    const raw = readJsonFileSafe<unknown[]>(path.join(this.dataDir, "workspaces.json"), []);
    return raw
      .map((item) => WorkspaceEntrySchema.safeParse(item))
      .filter((r): r is { success: true; data: WorkspaceEntry } => r.success)
      .map((r) => r.data);
  }

  saveWorkspaces(workspaces: WorkspaceEntry[]): WorkspaceEntry[] {
    const validated = workspaces.map((w) => WorkspaceEntrySchema.parse(w));
    writeJsonFileAtomic(path.join(this.dataDir, "workspaces.json"), validated);
    return validated;
  }

  getRemoteDevices(): RemoteDeviceProfile[] {
    const raw = readJsonFileSafe<unknown[]>(path.join(this.dataDir, "remote-devices.json"), []);
    return raw
      .map((item) => RemoteDeviceProfileSchema.safeParse(item))
      .filter((r): r is { success: true; data: RemoteDeviceProfile } => r.success)
      .map((r) => r.data);
  }

  saveRemoteDevices(devices: RemoteDeviceProfile[]): RemoteDeviceProfile[] {
    const validated = devices.map((d) => RemoteDeviceProfileSchema.parse(d));
    writeJsonFileAtomic(path.join(this.dataDir, "remote-devices.json"), validated);
    return validated;
  }

  getShortcuts(): ShortcutBinding[] {
    const raw = readJsonFileSafe<unknown[] | null>(path.join(this.dataDir, "shortcuts.json"), null);
    if (!raw) return DEFAULT_SHORTCUTS.map((s) => ({ ...s }));
    const parsed = raw
      .map((item) => ShortcutBindingSchema.safeParse(item))
      .filter((r): r is { success: true; data: ShortcutBinding } => r.success)
      .map((r) => r.data);
    const byId = new Map(parsed.map((s) => [s.commandId, s]));
    return DEFAULT_SHORTCUTS.map((def) => byId.get(def.commandId) ?? { ...def });
  }

  saveShortcuts(shortcuts: ShortcutBinding[]): ShortcutBinding[] {
    const validated = shortcuts.map((s) => ShortcutBindingSchema.parse(s));
    writeJsonFileAtomic(path.join(this.dataDir, "shortcuts.json"), validated);
    return validated;
  }

  getSubagents(): SubagentProfile[] {
    const raw = readJsonFileSafe<unknown[] | null>(path.join(this.dataDir, "subagents.json"), null);
    if (!raw) return DEFAULT_SUBAGENTS.map((s) => ({ ...s }));
    return raw
      .map((item) => SubagentProfileSchema.safeParse(item))
      .filter((r): r is { success: true; data: SubagentProfile } => r.success)
      .map((r) => r.data);
  }

  saveSubagents(subagents: SubagentProfile[]): SubagentProfile[] {
    const validated = subagents.map((s) => SubagentProfileSchema.parse(s));
    writeJsonFileAtomic(path.join(this.dataDir, "subagents.json"), validated);
    return validated;
  }

  getHookRules(): HookRule[] {
    const raw = readJsonFileSafe<unknown[]>(path.join(this.dataDir, "hooks-rules.json"), []);
    return raw
      .map((item) => HookRuleSchema.safeParse(item))
      .filter((r): r is { success: true; data: HookRule } => r.success)
      .map((r) => r.data);
  }

  saveHookRules(rules: HookRule[]): HookRule[] {
    const validated = rules.map((r) => HookRuleSchema.parse(r));
    writeJsonFileAtomic(path.join(this.dataDir, "hooks-rules.json"), validated);
    return validated;
  }

  getScratchpadDir(): string {
    const dir = path.join(this.dataDir, "scratch");
    fs.mkdirSync(dir, { recursive: true });
    return dir;
  }

  getArchivedSessionIds(): string[] {
    const raw = readJsonFileSafe<unknown[]>(
      path.join(this.dataDir, "archived-sessions.json"),
      [],
    );
    return Array.isArray(raw) ? raw.filter((v): v is string => typeof v === "string") : [];
  }

  saveArchivedSessionIds(ids: string[]): string[] {
    const deduped = Array.from(new Set(ids.filter(Boolean)));
    writeJsonFileAtomic(path.join(this.dataDir, "archived-sessions.json"), deduped);
    return deduped;
  }

  setSessionArchived(sessionId: string, archived: boolean): string[] {
    const current = new Set(this.getArchivedSessionIds());
    if (archived) {
      current.add(sessionId);
    } else {
      current.delete(sessionId);
    }
    return this.saveArchivedSessionIds(Array.from(current));
  }

  getPinnedSessionIds(): string[] {
    const raw = readJsonFileSafe<unknown[]>(
      path.join(this.dataDir, "pinned-sessions.json"),
      [],
    );
    return Array.isArray(raw) ? raw.filter((v): v is string => typeof v === "string") : [];
  }

  savePinnedSessionIds(ids: string[]): string[] {
    const deduped = Array.from(new Set(ids.filter(Boolean)));
    writeJsonFileAtomic(path.join(this.dataDir, "pinned-sessions.json"), deduped);
    return deduped;
  }

  setSessionPinned(sessionId: string, pinned: boolean): string[] {
    const current = new Set(this.getPinnedSessionIds());
    if (pinned) {
      current.add(sessionId);
    } else {
      current.delete(sessionId);
    }
    return this.savePinnedSessionIds(Array.from(current));
  }

  removeSessionMetadata(sessionId: string): void {
    this.setSessionArchived(sessionId, false);
    this.setSessionPinned(sessionId, false);
    const allModes = this.getSessionModes();
    if (allModes[sessionId]) {
      delete allModes[sessionId];
      writeJsonFileAtomic(this.getSessionModesPath(), allModes);
    }
  }

  getScheduledTasks(): ScheduledTask[] {
    const raw = readJsonFileSafe<unknown[]>(path.join(this.dataDir, "scheduled-tasks.json"), []);
    return Array.isArray(raw)
      ? raw
          .map((item) => ScheduledTaskSchema.safeParse(item))
          .filter((r): r is { success: true; data: ScheduledTask } => r.success)
          .map((r) => r.data)
      : [];
  }

  saveScheduledTasks(tasks: ScheduledTask[]): ScheduledTask[] {
    const validated = tasks.map((t) => ScheduledTaskSchema.parse(t));
    writeJsonFileAtomic(path.join(this.dataDir, "scheduled-tasks.json"), validated);
    return validated;
  }

  getScheduledRuns(): ScheduledRunRecord[] {
    const raw = readJsonFileSafe<unknown[]>(path.join(this.dataDir, "scheduled-runs.json"), []);
    return Array.isArray(raw)
      ? raw
          .map((item) => ScheduledRunRecordSchema.safeParse(item))
          .filter((r): r is { success: true; data: ScheduledRunRecord } => r.success)
          .map((r) => r.data)
      : [];
  }

  saveScheduledRuns(runs: ScheduledRunRecord[]): ScheduledRunRecord[] {
    const validated = runs.slice(0, 200).map((r) => ScheduledRunRecordSchema.parse(r));
    writeJsonFileAtomic(path.join(this.dataDir, "scheduled-runs.json"), validated);
    return validated;
  }

  getBotsPath(): string {
    return path.join(this.dataDir, "bots.json");
  }

  getBots(): BotProfile[] {
    const file = this.getBotsPath();
    if (!fs.existsSync(file)) {
      const now = new Date().toISOString();
      const defaultAlly = BotProfileSchema.parse({
        id: "primary",
        name: "Ally",
        role: "You are Ally, a thoughtful personal AI assistant. Adapt to the user's preferences, remember key project conventions, and verify work carefully.",
        portrait: "bean",
        color: "#83CBAC",
        delegationNote: "General personal assistant for daily tasks, notes, and coding follow-ups.",
        primary: true,
        memoryEnabled: true,
        memories: [],
        skills: [],
        createdAt: now,
        updatedAt: now,
      });
      writeJsonFileAtomic(file, [defaultAlly]);
      return [defaultAlly];
    }
    const raw = readJsonFileSafe<unknown[]>(file, []);
    return Array.isArray(raw)
      ? raw
          .map((item) => BotProfileSchema.safeParse(item))
          .filter((r): r is { success: true; data: BotProfile } => r.success)
          .map((r) => r.data)
      : [];
  }

  saveBots(bots: BotProfile[]): BotProfile[] {
    const validated = bots.map((b) => BotProfileSchema.parse(b));
    writeJsonFileAtomic(path.join(this.dataDir, "bots.json"), validated);
    return validated;
  }

  getSessionModesPath(): string {
    return path.join(this.dataDir, "session-modes.json");
  }

  getSessionModes(): Record<string, { permissionMode: PermissionMode; workflowMode: WorkflowMode }> {
    const raw = readJsonFileSafe<Record<string, unknown>>(this.getSessionModesPath(), {});
    const result: Record<string, { permissionMode: PermissionMode; workflowMode: WorkflowMode }> = {};
    for (const [sid, val] of Object.entries(raw)) {
      if (!val || typeof val !== "object") continue;
      const obj = val as Record<string, unknown>;
      const perm = PermissionModeSchema.safeParse(obj.permissionMode);
      const wf = WorkflowModeSchema.safeParse(obj.workflowMode);
      result[sid] = {
        permissionMode: perm.success ? perm.data : "auto",
        workflowMode: wf.success ? wf.data : "default",
      };
    }
    return result;
  }

  getSessionMode(sessionId: string): { permissionMode: PermissionMode; workflowMode: WorkflowMode } | undefined {
    return this.getSessionModes()[sessionId];
  }

  saveSessionMode(
    sessionId: string,
    patch: { permissionMode?: PermissionMode; workflowMode?: WorkflowMode },
  ): { permissionMode: PermissionMode; workflowMode: WorkflowMode } {
    const all = this.getSessionModes();
    const settings = this.getAppSettings();
    const prev = all[sessionId] ?? {
      permissionMode: settings.defaultPermissionMode ?? "auto",
      workflowMode: settings.defaultWorkflowMode ?? "default",
    };
    const next = {
      permissionMode: patch.permissionMode ?? prev.permissionMode,
      workflowMode: patch.workflowMode ?? prev.workflowMode,
    };
    all[sessionId] = next;
    writeJsonFileAtomic(this.getSessionModesPath(), all);
    return next;
  }

  removeSessionMode(sessionId: string): void {
    const all = this.getSessionModes();
    if (all[sessionId]) {
      delete all[sessionId];
      writeJsonFileAtomic(this.getSessionModesPath(), all);
    }
  }
}
