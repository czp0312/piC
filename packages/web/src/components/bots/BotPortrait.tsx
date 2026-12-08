import type { BotPortrait as BotPortraitKind } from "@pic/protocol";

const PATHS: Record<BotPortraitKind, string> = {
  bean: "M12 3.5C17.2 3.5 20.5 6.8 20.5 11.8C20.5 16.9 17.1 20.5 12 20.5C6.9 20.5 3.5 16.9 3.5 11.8C3.5 6.8 6.8 3.5 12 3.5Z",
  square: "M5 3.5H19C19.83 3.5 20.5 4.17 20.5 5V19C20.5 19.83 19.83 20.5 19 20.5H5C4.17 20.5 3.5 19.83 3.5 19V5C3.5 4.17 4.17 3.5 5 3.5Z",
  cushion: "M12 3C18 3 21 5.5 21 12C21 18.5 18 21 12 21C6 21 3 18.5 3 12C3 5.5 6 3 12 3Z",
  bun: "M4 15.5C4 9.2 7.5 4.5 12 4.5C16.5 4.5 20 9.2 20 15.5C20 18.2 17.5 19.8 12 19.8C6.5 19.8 4 18.2 4 15.5Z",
  diamond: "M12 2.8L21.2 12L12 21.2L2.8 12L12 2.8Z",
  arch: "M4.5 19.5V11C4.5 6.86 7.86 3.5 12 3.5C16.14 3.5 19.5 6.86 19.5 11V19.5H4.5Z",
  riverStone: "M5 10.5C5 6.4 8.4 4 13 4C17.5 4 20 7.2 20 12C20 16.8 16.2 20 11 20C6.6 20 5 15.6 5 10.5Z",
  pudding: "M6.5 6H17.5L20 18.5C20 19.6 18.5 20.5 12 20.5C5.5 20.5 4 19.6 4 18.5L6.5 6Z",
};

export function BotPortrait({
  portrait = "bean",
  color = "#83CBAC",
  size = 28,
  active = false,
  running = false,
}: {
  portrait?: BotPortraitKind;
  color?: string;
  size?: number;
  active?: boolean;
  running?: boolean;
}) {
  const d = PATHS[portrait] ?? PATHS.bean;

  return (
    <span
      className="relative inline-flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <path d={d} fill={color} fillOpacity={0.9} />
        <circle cx="9.6" cy="11.2" r="1.15" fill="#1b1a18" />
        <circle cx="14.4" cy="11.2" r="1.15" fill="#1b1a18" />
        <path
          d="M10.1 14.3C11.1 15.2 12.9 15.2 13.9 14.3"
          stroke="#1b1a18"
          strokeWidth="1.3"
          strokeLinecap="round"
        />
      </svg>
      {(running || active) && (
        <span
          className={`absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-[var(--bg-sidebar)] ${
            running ? "animate-pulse" : ""
          }`}
          style={{ background: running ? "var(--accent)" : "var(--status-online)" }}
        />
      )}
    </span>
  );
}
