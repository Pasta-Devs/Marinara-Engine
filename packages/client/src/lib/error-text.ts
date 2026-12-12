// ──────────────────────────────────────────────
// Error text: what a failure toast says (#10587)
// ──────────────────────────────────────────────
// The server marks failures it can explain with `{ code, params }` (packages/shared/src/types/app-errors.ts).
// This turns them into a localized sentence, offers the setting that fixes them, and never shows the bare
// "Internal Server Error" of an unexpected failure: the caller's own fallback says more.
import { readAppError, type AppErrorInfo } from "@marinara-engine/shared";
import { toast } from "sonner";
import { i18n } from "../localization/i18n";
import { ApiError } from "./api-client";
import { executeStateNavigation } from "./state-navigation";

export type DescribedError = {
  message: string;
  /** Set when a setting can fix it: the toast and banners offer an "Open setting" button. */
  openSetting?: () => void;
};

const GENERIC_SERVER_MESSAGES = new Set(["internal server error", "bad gateway", "service unavailable"]);

function duration(seconds: number): string {
  // 1,800 seconds reads worse than 30 minutes; below two minutes seconds are clearer.
  if (seconds >= 120 && seconds % 60 === 0) return i18n.t("errors.duration.minutes", { count: seconds / 60 });
  return i18n.t("errors.duration.seconds", { count: seconds });
}

function openRequestTimeouts() {
  executeStateNavigation({ kind: "settings", tab: "advanced", sectionId: "request-timeouts" });
}

function describeAppError(info: AppErrorInfo): DescribedError {
  switch (info.code) {
    case "generation_timeout":
      return {
        message: i18n.t(`errors.generationTimeout.${info.params.task}`, { duration: duration(info.params.seconds) }),
        ...(info.params.setting ? { openSetting: openRequestTimeouts } : {}),
      };
  }
}

/** What to tell the user about `error`: a known server code, else the server's own text, else `fallback`. */
export function describeError(error: unknown, fallback: string): DescribedError {
  if (error instanceof ApiError) {
    const info = readAppError(error.payload);
    if (info) return describeAppError(info);
    const message = error.message.trim();
    if (error.status >= 500 && (!message || GENERIC_SERVER_MESSAGES.has(message.toLowerCase()))) {
      return { message: fallback };
    }
    return { message: message || fallback };
  }
  if (error instanceof Error && error.message.trim()) return { message: error.message.trim() };
  return { message: fallback };
}

/** `toast.error` with the described message, plus an "Open setting" action when a setting can fix it. */
export function toastError(error: unknown, fallback: string): DescribedError {
  const described = describeError(error, fallback);
  toast.error(described.message, {
    ...(described.openSetting
      ? { action: { label: i18n.t("errors.openSetting"), onClick: described.openSetting } }
      : {}),
  });
  return described;
}
