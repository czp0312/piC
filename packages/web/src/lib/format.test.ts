import { describe, expect, it } from "vitest";
import { formatCompactNumber, formatExactWithCompact, formatPlatformLabel } from "./format.js";

describe("formatCompactNumber", () => {
  it("formats integers and small numbers directly", () => {
    expect(formatCompactNumber(0)).toBe("0");
    expect(formatCompactNumber(42)).toBe("42");
    expect(formatCompactNumber(999)).toBe("999");
  });

  it("formats thousands (K), millions (M), and billions (B)", () => {
    expect(formatCompactNumber(1000)).toBe("1K");
    expect(formatCompactNumber(1550)).toBe("1.6K");
    expect(formatCompactNumber(50_000_000)).toBe("50M");
    expect(formatCompactNumber(200_000_000)).toBe("200M");
    expect(formatCompactNumber(1_250_000_000)).toBe("1.3B");
    expect(formatCompactNumber(2_000_000_000)).toBe("2B");
  });

  it("handles negatives and non-finite inputs safely", () => {
    expect(formatCompactNumber(-2_500_000)).toBe("-2.5M");
    expect(formatCompactNumber(Number.NaN)).toBe("0");
    expect(formatCompactNumber(Number.POSITIVE_INFINITY)).toBe("0");
  });
});

describe("formatExactWithCompact", () => {
  it("includes both compact unit and exact number above 1000", () => {
    expect(formatExactWithCompact(500)).toBe("500");
    expect(formatExactWithCompact(150_000_000)).toMatch(/^150M \(/);
  });
});

describe("formatPlatformLabel", () => {
  it("maps Node.js process.platform constants to human-readable OS and architecture", () => {
    expect(formatPlatformLabel("win32", "x64")).toBe("Windows x64");
    expect(formatPlatformLabel("darwin", "arm64")).toBe("macOS arm64");
    expect(formatPlatformLabel("linux", "x64")).toBe("Linux x64");
    expect(formatPlatformLabel("win32")).toBe("Windows");
    expect(formatPlatformLabel(undefined, undefined)).toBe("Web");
  });
});
