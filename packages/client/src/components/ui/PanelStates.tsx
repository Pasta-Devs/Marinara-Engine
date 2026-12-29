import { AlertTriangle } from "lucide-react";
import { useTranslation as useUiTranslation } from "react-i18next";
import { Spinner } from "./Spinner";
import { Button } from "./Button";

export function PanelListSkeleton({ rows = 8 }: { rows?: number }) {
  const { t: localizeUi } = useUiTranslation();
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={localizeUi("ui.ui.panelstates.loading")}
      className="flex flex-col gap-2 py-2"
    >
      {/* Shaped like a list row (picture, name, details), so nothing jumps when the rows arrive. */}
      {Array.from({ length: rows }, (_, index) => (
        <div
          key={index}
          aria-hidden="true"
          className="flex h-13 items-center gap-2 rounded-(--mp-radius-surface) bg-(--mp-surface) px-2"
        >
          <span className="shimmer h-9 w-9 shrink-0 rounded-(--mp-radius-control)" />
          <span className="flex min-w-0 flex-1 flex-col gap-1.5">
            <span className="shimmer h-3 rounded" style={{ width: `${[58, 44, 66, 38][index % 4]}%` }} />
            <span className="shimmer h-2.5 rounded" style={{ width: `${[80, 72, 62, 86][index % 4]}%` }} />
          </span>
        </div>
      ))}
    </div>
  );
}

export function PanelErrorState({
  message,
  onRetry,
  retrying = false,
}: {
  message: string;
  onRetry?: () => void;
  retrying?: boolean;
}) {
  const { t: localizeUi } = useUiTranslation();
  return (
    <div role="alert" className="flex flex-col items-center gap-2 px-3 py-8 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-(--mp-radius-surface) bg-[var(--destructive)]/10">
        <AlertTriangle size="1.25rem" className="text-[var(--destructive)]" aria-hidden="true" />
      </div>
      <p className="text-xs text-[var(--muted-foreground)]">{message}</p>
      {onRetry && (
        <Button
          onClick={onRetry}
          disabled={retrying}
          size="compact"
          className="mt-1 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {retrying ? <Spinner size="sm" aria-hidden="true" /> : null}
          {localizeUi(retrying ? "ui.ui.panelstates.retrying" : "ui.panels.connectionspanel.retry")}
        </Button>
      )}
    </div>
  );
}
