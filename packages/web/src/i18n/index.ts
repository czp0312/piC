import type { LocalePreference } from "@pic/protocol";
import { enUS, type TranslationDict } from "./en-US.js";
import { zhCN } from "./zh-CN.js";

export type { TranslationDict };

export function resolveLocale(pref: LocalePreference): "zh-CN" | "en-US" {
  if (pref === "zh-CN" || pref === "en-US") return pref;
  const nav =
    (typeof window !== "undefined" && window.picDesktop?.locale) ||
    (typeof navigator !== "undefined" ? navigator.language : "en-US");
  return nav.toLowerCase().startsWith("zh") ? "zh-CN" : "en-US";
}

export function getMessages(locale: "zh-CN" | "en-US"): TranslationDict {
  return locale === "zh-CN" ? zhCN : enUS;
}

export function formatMsg(template: string, vars?: Record<string, string | number>): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (_, key: string) =>
    vars[key] !== undefined ? String(vars[key]) : `{${key}}`,
  );
}
