// Claude (Subscription) runs Claude Code on the server's computer. An install without its own copy (the desktop app)
// downloads one the first time a person tests or uses the connection; this says so, shows the download, and offers
// Try again or installing Claude Code by hand when it fails. Nothing shows once Claude Code is ready.
import { HardDriveDownload } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useClaudeCodeStatus, useRetryClaudeCodeDownload } from "../../hooks/use-connections";
import { toastError } from "../../lib/error-text";
import { formatBytes } from "../../lib/format";
import { Button } from "../ui/Button";
import { Spinner } from "../ui/Spinner";

const INSTALL_COMMAND = "npm i -g @anthropic-ai/claude-code";

/** `active` while a test or message that may start the download is running, so its progress shows at once. */
export function ClaudeCodeNotice({ active = false }: { active?: boolean }) {
  const { t } = useTranslation();
  const { data } = useClaudeCodeStatus(true, active);
  const retry = useRetryClaudeCodeDownload();
  if (!data || data.state === "ready") return null;

  const install = <code className="rounded bg-[var(--secondary)] px-1 select-all break-all">{INSTALL_COMMAND}</code>;
  const percent = data.totalBytes > 0 ? Math.min(100, Math.floor((data.downloadedBytes / data.totalBytes) * 100)) : 0;

  return (
    <div
      className="flex flex-col gap-1.5 rounded-xl border border-[var(--border)] px-3 py-2.5 text-[0.6875rem]"
      data-component="ClaudeCodeNotice"
    >
      {data.state === "missing" && (
        <p className="flex items-start gap-1.5 text-[var(--foreground)]">
          <HardDriveDownload size="0.75rem" className="mt-px shrink-0" />
          <span>
            {data.sizeBytes
              ? t("connections.claudeCode.missing", { size: formatBytes(data.sizeBytes) })
              : t("connections.claudeCode.missingNoSize")}
          </span>
        </p>
      )}

      {data.state === "downloading" && (
        <>
          <div className="h-1.5 overflow-hidden rounded-full bg-[var(--secondary)]">
            <div
              role="progressbar"
              aria-label={t("connections.claudeCode.progressLabel")}
              aria-valuenow={percent}
              aria-valuemin={0}
              aria-valuemax={100}
              className="h-full rounded-full bg-[var(--primary)] transition-[width]"
              style={{ width: `${Math.max(percent, 4)}%` }}
            />
          </div>
          <span className="text-[var(--muted-foreground)]">
            {data.totalBytes > 0
              ? t("connections.claudeCode.downloading", {
                  done: formatBytes(data.downloadedBytes),
                  total: formatBytes(data.totalBytes),
                })
              : t("connections.claudeCode.starting")}
          </span>
        </>
      )}

      {data.state === "failed" && (
        <>
          <p role="alert" className="text-[var(--marinara-app-accent-static)]">
            {t("connections.claudeCode.failed", { error: data.error ?? "" })}
          </p>
          <div>
            <Button
              className="px-3"
              onClick={() =>
                retry.mutate(undefined, {
                  onError: (error) => toastError(error, t("connections.claudeCode.retryFailed")),
                })
              }
              disabled={retry.isPending}
            >
              {retry.isPending ? <Spinner size="sm" /> : <HardDriveDownload size="0.75rem" />}
              {t("connections.claudeCode.tryAgain")}
            </Button>
          </div>
          <p className="text-[var(--muted-foreground)]">
            {t("connections.claudeCode.installYourself")} {install}
          </p>
        </>
      )}

      {data.state === "unavailable" && (
        <>
          <p className="text-[var(--foreground)]">
            {t("connections.claudeCode.unavailable")} {install}
          </p>
          {data.error && <p className="text-[var(--muted-foreground)]">{data.error}</p>}
        </>
      )}
    </div>
  );
}
