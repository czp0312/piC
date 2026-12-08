function trimTrailingZero(num: number): string {
  const fixed = num >= 100 ? num.toFixed(0) : num.toFixed(1);
  return fixed.endsWith(".0") ? fixed.slice(0, -2) : fixed;
}

/**
 * Format large numeric values into compact human-readable units (1, K, M, B).
 */
export function formatCompactNumber(value: number): string {
  if (!Number.isFinite(value)) return "0";
  const sign = value < 0 ? "-" : "";
  const abs = Math.abs(value);

  if (abs >= 1_000_000_000) {
    return `${sign}${trimTrailingZero(abs / 1_000_000_000)}B`;
  }
  if (abs >= 1_000_000) {
    return `${sign}${trimTrailingZero(abs / 1_000_000)}M`;
  }
  if (abs >= 1_000) {
    return `${sign}${trimTrailingZero(abs / 1_000)}K`;
  }
  return `${sign}${Math.round(abs)}`;
}

/**
 * Format tooltip / detail readouts with both compact scale and exact grouped count.
 */
export function formatExactWithCompact(value: number): string {
  if (!Number.isFinite(value)) return "0";
  const rounded = Math.round(value);
  if (Math.abs(rounded) >= 1_000) {
    return `${formatCompactNumber(rounded)} (${rounded.toLocaleString()})`;
  }
  return rounded.toLocaleString();
}

/**
 * Format Node.js process.platform / process.arch into a human-readable OS label.
 */
export function formatPlatformLabel(platform?: string, arch?: string): string {
  const osName =
    platform === "win32"
      ? "Windows"
      : platform === "darwin"
        ? "macOS"
        : platform === "linux"
          ? "Linux"
          : platform || "Web";
  return arch ? `${osName} ${arch}` : osName;
}
