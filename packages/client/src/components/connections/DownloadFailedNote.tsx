// ──────────────────────────────────────────────
// DownloadFailedNote — one way to say a model download did not finish, on every built-in model's page (Sidecar,
// Voice, embeddings): what happened in plain words, Retry, and the raw error as a detail for support.
// ──────────────────────────────────────────────
import { RefreshCw } from "lucide-react";
import { useTranslation } from "react-i18next";
import { downloadFailureKind } from "../../lib/download-failure";

export function DownloadFailedNote({
  error,
  onRetry,
  retrying = false,
}: {
  /** The server's own message ("fetch failed", "ENOSPC …"); shown as a detail under the plain sentence. */
  error?: string | null;
  onRetry?: () => void;
  retrying?: boolean;
}) {
  const { t } = useTranslation();
  const kind = downloadFailureKind(error);
  const detail = error?.trim();
  return (
    <div
      role="alert"
      data-download-failed={kind}
      className="mari-device-warn rounded-lg border border-[var(--marinara-app-accent-static)]/20 bg-[var(--marinara-app-accent-static)]/5 p-2.5 text-[0.6875rem]"
    >
      <div className="font-medium text-[var(--marinara-app-accent-static)]">
        {t("connections.device.downloadFailed.title")}
      </div>
      <div className="mt-1 text-[var(--foreground)]">{t(`connections.device.downloadFailed.${kind}`)}</div>
      {detail && (
        <div className="mt-1 text-[var(--muted-foreground)] [overflow-wrap:anywhere]">
          {t("connections.device.downloadFailed.details", { error: detail })}
        </div>
      )}
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          disabled={retrying}
          className="mari-chrome-control mt-2 px-2.5"
          data-download-retry
        >
          <RefreshCw size="0.75rem" aria-hidden />
          {t("connections.device.retry")}
        </button>
      )}
    </div>
  );
}
