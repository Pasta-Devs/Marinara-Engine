// Claude (Subscription) runs Claude Code on the server's computer. An install without its own copy (the desktop app)
// downloads one the first time a person tests or uses the connection; this says so, shows the download, and offers
// Try again or installing Claude Code by hand when it fails. In the desktop app, on its own computer, it also offers
// to sign in to Claude when Claude Code has no login. Nothing shows once Claude Code is ready and signed in.
import { HardDriveDownload, LogIn } from "lucide-react";
import { useTranslation } from "react-i18next";
import { showsClaudeSignIn } from "@marinara-engine/shared";
import {
  isSigningInToClaude,
  useClaudeCodeStatus,
  useClaudeSignIn,
  useRetryClaudeCodeDownload,
} from "../../hooks/use-connections";
import { toastError } from "../../lib/error-text";
import { formatBytes } from "../../lib/format";
import { Button } from "../ui/Button";
import { Spinner } from "../ui/Spinner";

const INSTALL_COMMAND = "npm i -g @anthropic-ai/claude-code";

/**
 * `active` while a test or message that may start the download is running, so its progress shows at once.
 * `connectionHasKey`: the connection carries its own key, so it needs no login and is never offered to sign in.
 */
export function ClaudeCodeNotice({
  active = false,
  connectionHasKey = false,
}: {
  active?: boolean;
  connectionHasKey?: boolean;
}) {
  const { t } = useTranslation();
  const { data } = useClaudeCodeStatus(true, active);
  const retry = useRetryClaudeCodeDownload();
  const signIn = useClaudeSignIn(data);
  const offerSignIn = showsClaudeSignIn(data, connectionHasKey);
  if (!data || (data.state === "ready" && !offerSignIn)) return null;

  const install = <code className="rounded bg-[var(--secondary)] px-1 select-all break-all">{INSTALL_COMMAND}</code>;
  const percent = data.totalBytes > 0 ? Math.min(100, Math.floor((data.downloadedBytes / data.totalBytes) * 100)) : 0;
  const signingIn = isSigningInToClaude(data);
  const signInFailed = data.signIn?.state === "failed" && data.state !== "failed";
  const startSignIn = () =>
    signIn.start.mutate(undefined, {
      onError: (error) => toastError(error, t("connections.claudeCode.signIn.startFailed")),
    });
  const cancelSignIn = (
    <Button
      className="px-3"
      onClick={() =>
        signIn.cancel.mutate(undefined, {
          onError: (error) => toastError(error, t("connections.claudeCode.signIn.cancelFailed")),
        })
      }
      disabled={signIn.cancel.isPending}
    >
      {t("connections.claudeCode.signIn.cancel")}
    </Button>
  );

  return (
    <div
      className="flex flex-col gap-1.5 rounded-xl border border-[var(--border)] px-3 py-2.5 text-[0.6875rem]"
      data-component="ClaudeCodeNotice"
    >
      {data.state === "missing" && !signingIn && (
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

      {offerSignIn && data.signIn && (
        <div className="flex flex-col gap-1.5" aria-live="polite">
          {data.signIn.state === "starting" && (
            <>
              <p className="flex items-start gap-1.5 text-[var(--foreground)]">
                <Spinner size="sm" />
                <span>{t("connections.claudeCode.signIn.starting")}</span>
              </p>
              <div>{cancelSignIn}</div>
            </>
          )}
          {data.signIn.state === "waiting" && (
            <>
              <p className="flex items-start gap-1.5 text-[var(--foreground)]">
                <Spinner size="sm" />
                <span>{t("connections.claudeCode.signIn.waiting")}</span>
              </p>
              <div>{cancelSignIn}</div>
            </>
          )}
          {/* A failed download already says why above. */}
          {signInFailed && (
            <p role="alert" className="break-words text-[var(--marinara-app-accent-static)]">
              {t("connections.claudeCode.signIn.failed", { error: data.signIn.error ?? "" })}
            </p>
          )}
          {!signingIn && (
            <>
              {!signInFailed && (
                <p className="flex items-start gap-1.5 text-[var(--foreground)]">
                  <LogIn size="0.75rem" className="mt-px shrink-0" />
                  <span>
                    {data.signIn.account === "signed_out"
                      ? t("connections.claudeCode.signIn.signedOut")
                      : t("connections.claudeCode.signIn.unknown")}
                  </span>
                </p>
              )}
              <div>
                <Button className="px-3" onClick={startSignIn} disabled={signIn.start.isPending}>
                  {signIn.start.isPending ? <Spinner size="sm" /> : <LogIn size="0.75rem" />}
                  {signInFailed
                    ? t("connections.claudeCode.signIn.tryAgain")
                    : t("connections.claudeCode.signIn.button")}
                </Button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
