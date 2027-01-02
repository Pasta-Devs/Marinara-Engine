// Error text: what a failure toast says (#10587)
// The server marks failures it can explain with `{ code, params }` (packages/shared/src/types/app-errors.ts).
// This turns them into a localized sentence, offers the setting that fixes them, and never shows the bare
// "Internal Server Error" of an unexpected failure: the caller's own fallback says more.
import { readAppError, type AppErrorInfo } from "@marinara-engine/shared";
import { toast } from "sonner";
import { i18n } from "../localization/i18n";
import { ApiError } from "./api-client";
import { askProviderPermission } from "../stores/provider-permission.store";
import { executeStateNavigation } from "./state-navigation";

export type DescribedError = {
  message: string;
  /** Set when a setting can fix it: the toast and banners offer an "Open setting" button. */
  openSetting?: () => void;
  /** What that button says, when it is not "Open setting". */
  openLabel?: string;
};

// The status lines of a 5xx with nothing more to say; an empty 5xx's ApiError carries its status text.
const GENERIC_SERVER_MESSAGES = new Set([
  "internal server error",
  "bad gateway",
  "service unavailable",
  "gateway timeout",
]);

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
    case "catalog_unreachable":
      return { message: i18n.t("errors.catalogUnreachable") };
    case "text_exceeds_context":
      return { message: i18n.t("errors.textExceedsContext") };
    case "generation_timeout":
      return {
        message: i18n.t(`errors.generationTimeout.${info.params.task}`, { duration: duration(info.params.seconds) }),
        ...(info.params.setting ? { openSetting: openRequestTimeouts } : {}),
      };
    case "provider_permission": {
      const { host } = info.params;
      return {
        message: i18n.t("errors.providerPermission", { host }),
        openSetting: () => askProviderPermission(host),
        openLabel: i18n.t("connections.permission.allow"),
      };
    }
  }
}

/** What to tell the user about `error`: a known server code, else the server's own text, else `fallback`. */
export function describeError(error: unknown, fallback: string): DescribedError {
  const info = error instanceof ApiError ? readAppError(error.payload) : null;
  if (info) return describeAppError(info);
  // A bare status line says less than the fallback, also when a service turned the response into a plain Error.
  const message = error instanceof Error ? error.message.trim() : "";
  if (!message || GENERIC_SERVER_MESSAGES.has(message.toLowerCase())) return { message: fallback };
  return { message };
}

/** Whether a test failed only because its provider waits for the person's permission. The question then comes back. */
export function askAfterPermissionRefusal(error: unknown): boolean {
  const info = error instanceof ApiError ? readAppError(error.payload) : null;
  if (info?.code !== "provider_permission") return false;
  askProviderPermission(info.params.host);
  return true;
}

/**
 * The toast button that fixes a described error, or nothing. `beforeOpenSetting` runs first: a caller in a modal
 * closes it there, so its focus trap doesn't hold the keyboard.
 */
export function errorAction({ openSetting, openLabel }: DescribedError, beforeOpenSetting?: () => void) {
  if (!openSetting) return {};
  return {
    action: {
      label: openLabel ?? i18n.t("errors.openSetting"),
      onClick: () => {
        beforeOpenSetting?.();
        openSetting();
      },
    },
  };
}

/** `toast.error` with the described message, plus a button when a setting can fix it. */
export function toastError(error: unknown, fallback: string, beforeOpenSetting?: () => void): DescribedError {
  const described = describeError(error, fallback);
  toast.error(described.message, errorAction(described, beforeOpenSetting));
  return described;
}
