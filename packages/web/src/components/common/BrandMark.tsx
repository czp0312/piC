import type { ReactNode } from "react";
import { X } from "lucide-react";
import { useAppStore } from "../../stores/appStore.js";

export function BrandStarburst({ size = 18 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <path
        d="M12 2L13.9 8.9L20.5 6.2L15.6 11.4L22 14.5L15 15.3L16.8 22L12 16.6L7.2 22L9 15.3L2 14.5L8.4 11.4L3.5 6.2L10.1 8.9L12 2Z"
        fill="var(--accent)"
      />
    </svg>
  );
}

export function ToggleSwitch({
  checked,
  onChange,
  disabled = false,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  label?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="relative inline-flex h-[20px] w-[36px] shrink-0 cursor-pointer items-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-50"
      style={{
        backgroundColor: checked ? "var(--accent)" : "var(--border-2)",
      }}
    >
      <span
        className="inline-block h-[16px] w-[16px] rounded-full bg-white shadow-sm transition-transform"
        style={{
          transform: checked ? "translateX(18px)" : "translateX(2px)",
        }}
      />
    </button>
  );
}

export function SettingsCard({
  title,
  description,
  actions,
  children,
}: {
  title?: string;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div
      className="rounded-xl p-4"
      style={{
        background: "var(--bg-surface-1)",
        border: "1px solid var(--border-1)",
      }}
    >
      {(title || actions) && (
        <div className="mb-3 flex items-start justify-between gap-3">
          <div>
            {title && (
              <h3 className="text-[14px] font-semibold" style={{ color: "var(--text-primary)" }}>
                {title}
              </h3>
            )}
            {description && (
              <p className="mt-0.5 text-[12px]" style={{ color: "var(--text-secondary)" }}>
                {description}
              </p>
            )}
          </div>
          {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
        </div>
      )}
      {children}
    </div>
  );
}

export function SettingsRow({
  label,
  description,
  children,
}: {
  label: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <div
      className="flex flex-wrap items-center justify-between gap-4 py-3 first:pt-1 last:pb-1"
      style={{ borderTop: "0.5px solid var(--divider)" }}
    >
      <div className="min-w-0 flex-1">
        <div className="text-[13px] font-medium" style={{ color: "var(--text-primary)" }}>
          {label}
        </div>
        {description && (
          <div className="mt-0.5 text-[12px]" style={{ color: "var(--text-secondary)" }}>
            {description}
          </div>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-2">{children}</div>
    </div>
  );
}

export function ToastContainer() {
  const toasts = useAppStore((s) => s.toasts);
  const dismiss = useAppStore((s) => s.dismissToast);
  if (toasts.length === 0) return null;

  return (
    <div className="pointer-events-none fixed right-4 bottom-4 z-50 flex flex-col gap-2">
      {toasts.map((t) => (
        <div
          key={t.id}
          className="pointer-events-auto flex max-w-sm items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-[13px] shadow-lg"
          style={{
            background: "var(--bg-overlay)",
            border: `1px solid ${
              t.notifyType === "error"
                ? "var(--status-error)"
                : t.notifyType === "warning"
                  ? "var(--status-connecting)"
                  : "var(--border-2)"
            }`,
            boxShadow: "var(--shadow-popover)",
            color: "var(--text-primary)",
          }}
        >
          <span className="flex-1">{t.message}</span>
          <button
            type="button"
            onClick={() => dismiss(t.id)}
            className="rounded p-0.5 opacity-60 hover:opacity-100"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
