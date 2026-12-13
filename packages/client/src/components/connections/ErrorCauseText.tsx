// A failed try's reason: one plain sentence for a cause people can act on, with the server's own words under Details
// (QC panel 8 V-69). Text that names no known cause is shown as it is.
import { useTranslation } from "react-i18next";
import { CONNECTION_ERROR_CAUSE_KEY, connectionErrorCause } from "../../lib/connection-error-cause";

export function ErrorCauseText({ raw }: { raw: string }) {
  const { t } = useTranslation();
  const cause = connectionErrorCause(raw);
  if (!cause) return <>{raw}</>;
  return (
    <>
      <span>{t(CONNECTION_ERROR_CAUSE_KEY[cause])}</span>
      <details className="mt-1 text-xs text-[var(--muted-foreground)]">
        <summary className="cursor-pointer select-none">{t("connections.error.details")}</summary>
        <pre className="mt-1 whitespace-pre-wrap break-words font-mono text-[0.6875rem]">{raw}</pre>
      </details>
    </>
  );
}
