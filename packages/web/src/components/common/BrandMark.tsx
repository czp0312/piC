import type { ReactNode } from "react";
import { X } from "lucide-react";
import { useAppStore } from "../../stores/appStore.js";

/**
 * Official Pi geometric modular mark sampled from pi's drafting-grid icon:
 * Coral (#f09082), Cerulean Blue (#4d9abf), and Marigold Gold (#f1be58) on a 4x4 grid.
 */
export function BrandPiLogo({
  size = 20,
  badge = false,
}: {
  size?: number;
  badge?: boolean;
}) {
  const glyph = (
    <svg
      width={badge ? Math.round(size * 0.62) : size}
      height={badge ? Math.round(size * 0.62) : size}
      viewBox="0 0 36 36"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      {/* Coral top L-bridge: (0,0)-(2,0)-(2,1) */}
      <path
        d="M3.2 2H24.8C25.4627 2 26 2.53726 26 3.2V16.8C26 17.4627 25.4627 18 24.8 18H19.2C18.5373 18 18 17.4627 18 16.8V10H3.2C2.53726 10 2 9.46274 2 8.8V3.2C2 2.53726 2.53726 2 3.2 2Z"
        fill="var(--pi-coral)"
      />
      {/* Cerulean Blue left stem + middle cross-arm */}
      <path
        d="M3.2 10H8.8C9.46274 10 10 10.5373 10 11.2V18H16.8C17.4627 18 18 18.5373 18 19.2V24.8C18 25.4627 17.4627 26 16.8 26H10V32.8C10 33.4627 9.46274 34 8.8 34H3.2C2.53726 34 2 33.4627 2 32.8V11.2C2 10.5373 2.53726 10 3.2 10Z"
        fill="var(--pi-blue)"
      />
      {/* Marigold Gold right leg: (3,2)-(3,3) */}
      <rect x="26" y="18" width="8" height="16" rx="1.2" fill="var(--pi-gold)" />
    </svg>
  );

  if (!badge) return glyph;

  return (
    <span
      className="inline-flex shrink-0 items-center justify-center shadow-sm"
      style={{
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.28),
        background: "var(--pi-paper)",
        border: "1px solid var(--border-2)",
        backgroundImage:
          "linear-gradient(to right, rgba(128,120,112,0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(128,120,112,0.08) 1px, transparent 1px)",
        backgroundSize: `${Math.max(6, Math.round(size / 5))}px ${Math.max(6, Math.round(size / 5))}px`,
      }}
    >
      {glyph}
    </span>
  );
}

/** Backwards-compatible alias used across header/chat home screens */
export function BrandStarburst({ size = 18 }: { size?: number }) {
  return <BrandPiLogo size={size} />;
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
      className="pic-pressable relative inline-flex h-[22px] w-[38px] shrink-0 cursor-pointer items-center rounded-full disabled:cursor-not-allowed disabled:opacity-50"
      style={{
        backgroundColor: checked ? "var(--accent)" : "var(--border-2)",
        boxShadow: "inset 0 1px 2px rgba(0,0,0,0.08)",
        transition:
          "background-color var(--dur-micro, 140ms) var(--ease-out, cubic-bezier(0.22, 1, 0.36, 1)), transform var(--dur-micro, 140ms) var(--ease-out, cubic-bezier(0.22, 1, 0.36, 1))",
      }}
    >
      <span
        className="inline-block h-[18px] w-[18px] rounded-full bg-white shadow-sm"
        style={{
          transform: checked ? "translate3d(18px, 0, 0)" : "translate3d(2px, 0, 0)",
          transition:
            "transform var(--dur-control, 190ms) var(--ease-out, cubic-bezier(0.22, 1, 0.36, 1))",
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
      className="rounded-[16px] p-4"
      style={{
        background: "var(--bg-surface-1)",
        border: "1px solid var(--border-1)",
        boxShadow: "var(--shadow-card)",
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
    <div className="pointer-events-none fixed right-5 bottom-5 z-50 flex flex-col gap-2">
      {toasts.map((t) => (
        <div
          key={t.id}
          className="macos-glass pic-toast-enter pointer-events-auto flex max-w-sm items-center gap-2.5 rounded-2xl px-4 py-2.5 text-[13px]"
          style={{
            background: "var(--bg-overlay)",
            border: `1px solid ${
              t.notifyType === "error"
                ? "var(--status-error)"
                : t.notifyType === "warning"
                  ? "var(--pi-gold)"
                  : "var(--border-2)"
            }`,
            boxShadow: "var(--shadow-popover)",
            color: "var(--text-primary)",
          }}
        >
          <span
            className="h-2 w-2 shrink-0 rounded-full"
            style={{
              background:
                t.notifyType === "error"
                  ? "var(--status-error)"
                  : t.notifyType === "warning"
                    ? "var(--pi-gold)"
                    : "var(--pi-blue)",
            }}
          />
          <span className="flex-1">{t.message}</span>
          <button
            type="button"
            onClick={() => dismiss(t.id)}
            className="rounded-full p-1 opacity-60 transition-opacity hover:opacity-100"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
