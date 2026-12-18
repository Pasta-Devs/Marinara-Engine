import { i18n } from "../localization/engine-i18n";

/** The UI language, so numbers and dates read like the text around them. The browser's until it has loaded. */
export function uiLocale(): string | undefined {
  return i18n.resolvedLanguage ?? i18n.language;
}

let numberFormat: { locale: string | undefined; format: Intl.NumberFormat } | undefined;

/** A number in the UI language (e.g. "1,234"). One formatter serves every call until the language changes. */
export function formatNumber(value: number): string {
  const locale = uiLocale();
  if (!numberFormat || numberFormat.locale !== locale) numberFormat = { locale, format: new Intl.NumberFormat(locale) };
  return numberFormat.format.format(value);
}

/** Format a byte count as a human-readable string (e.g. "1.5 MB"). */
export function formatBytes(bytes?: number): string {
  if (bytes == null) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
}

/** Format an ISO timestamp as a short absolute date (e.g. "May 10, 2026"). */
export function formatDate(iso?: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return d.toLocaleDateString(uiLocale(), { year: "numeric", month: "short", day: "numeric" });
}

/** A timestamp's clock time (e.g. "09:41"), or "" when the value is not a date. */
export function formatClockTime(value: unknown): string {
  if (typeof value !== "string") return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString(uiLocale(), { hour: "2-digit", minute: "2-digit" });
}

/** A timestamp's day and clock time (e.g. "May 10, 09:41"), or "" when the value is not a date. */
export function formatShortDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString(uiLocale(), { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}
