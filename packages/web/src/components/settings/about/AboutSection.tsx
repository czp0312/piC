import { useState } from "react";
import { BookOpen, Check, Copy, ExternalLink, GitBranch, Users } from "lucide-react";
import { formatPlatformLabel } from "../../../lib/format.js";
import { useAppStore } from "../../../stores/appStore.js";
import { BrandStarburst, SettingsCard } from "../../common/BrandMark.js";
import { UpdatesCard } from "../basics/UpdatesCard.js";

export function AboutSection() {
  const msg = useAppStore((s) => s.messages);
  const serverInfo = useAppStore((s) => s.serverInfo);
  const appSettings = useAppStore((s) => s.appSettings);
  const [copied, setCopied] = useState(false);

  const diagText = JSON.stringify(
    {
      client: "piC",
      version: serverInfo?.version ?? "0.1.0",
      serverId: serverInfo?.serverId,
      platform: serverInfo?.platform,
      arch: serverInfo?.arch,
      hostname: serverInfo?.hostname,
      piStatus: serverInfo?.piStatus,
    },
    null,
    2,
  );

  return (
    <div className="space-y-4">
      <SettingsCard>
        <div className="flex items-center gap-3.5 py-2">
          <div
            className="flex h-12 w-12 items-center justify-center rounded-2xl"
            style={{ background: "var(--accent-tint)" }}
          >
            <BrandStarburst size={26} />
          </div>
          <div>
            <h2 className="text-[18px] font-semibold">
              {msg.settings.about.title} · v{serverInfo?.version ?? "0.1.0"}
            </h2>
            <p className="text-[13px]" style={{ color: "var(--text-secondary)" }}>
              {msg.settings.about.desc}
            </p>
          </div>
        </div>
      </SettingsCard>

      <UpdatesCard />

      <SettingsCard
        title={msg.settings.about.diagnostics}
        actions={
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard.writeText(diagText);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
            className="flex items-center gap-1 rounded-lg px-2.5 py-1 text-[12px]"
            style={{ border: "1px solid var(--border-2)" }}
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copied ? msg.common.copied : msg.common.copy}</span>
          </button>
        }
      >
        <div className="grid grid-cols-1 gap-2 text-[12px] sm:grid-cols-2">
          {[
            [msg.settings.about.piCliVersion, serverInfo?.piStatus.version ?? msg.settings.about.notFound],
            [msg.settings.about.daemonServerId, serverInfo?.serverId ?? "—"],
            [
              msg.settings.about.platform,
              `${formatPlatformLabel(serverInfo?.platform, serverInfo?.arch)}${serverInfo?.hostname ? ` (${serverInfo.hostname})` : ""}`,
            ],
            [msg.settings.about.agentDir, serverInfo?.piStatus.agentDir ?? "—"],
          ].map(([k, v]) => (
            <div
              key={k}
              className="rounded-xl px-3 py-2"
              style={{ background: "var(--bg-surface-2)" }}
            >
              <div className="text-[11px]" style={{ color: "var(--text-tertiary)" }}>
                {k}
              </div>
              <div className="mt-0.5 truncate font-mono font-medium">{v}</div>
            </div>
          ))}
        </div>
      </SettingsCard>

      <SettingsCard title={msg.settings.about.linksTitle}>
        <div className="space-y-2 text-[13px]">
          <a
            href={appSettings.aboutLinks.githubUrl}
            target="_blank"
            rel="noreferrer"
            className="flex items-center justify-between rounded-xl px-3.5 py-2.5 hover:bg-[var(--hover-bg)]"
            style={{ background: "var(--bg-surface-2)", border: "0.5px solid var(--border-1)" }}
          >
            <span className="flex items-center gap-2.5 font-medium">
              <GitBranch className="h-4 w-4" style={{ color: "var(--accent)" }} />
              <span>{msg.settings.about.github}</span>
            </span>
            <ExternalLink className="h-3.5 w-3.5" style={{ color: "var(--text-tertiary)" }} />
          </a>

          <a
            href={appSettings.aboutLinks.docsUrl}
            target="_blank"
            rel="noreferrer"
            className="flex items-center justify-between rounded-xl px-3.5 py-2.5 hover:bg-[var(--hover-bg)]"
            style={{ background: "var(--bg-surface-2)", border: "0.5px solid var(--border-1)" }}
          >
            <span className="flex items-center gap-2.5 font-medium">
              <BookOpen className="h-4 w-4" style={{ color: "var(--accent)" }} />
              <span>{msg.settings.about.docs}</span>
            </span>
            <ExternalLink className="h-3.5 w-3.5" style={{ color: "var(--text-tertiary)" }} />
          </a>

          {appSettings.aboutLinks.communityLinks.map((link) => (
            <a
              key={link.url + link.label}
              href={link.url}
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-between rounded-xl px-3.5 py-2.5 hover:bg-[var(--hover-bg)]"
              style={{ background: "var(--bg-surface-2)", border: "0.5px solid var(--border-1)" }}
            >
              <span className="flex items-center gap-2.5 font-medium">
                <Users className="h-4 w-4" style={{ color: "var(--text-secondary)" }} />
                <span>{link.label}</span>
              </span>
              <ExternalLink className="h-3.5 w-3.5" style={{ color: "var(--text-tertiary)" }} />
            </a>
          ))}
        </div>

        <p className="mt-4 text-[12px]" style={{ color: "var(--text-tertiary)" }}>
          {msg.settings.about.license}
        </p>
      </SettingsCard>
    </div>
  );
}
